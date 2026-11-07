import { Router } from 'express';
import { z } from 'zod';
import { query, tx } from '../db/pool.js';
import { ah, parse, badRequest, conflict, notFound } from '../lib/http.js';
import { requireRole } from '../lib/auth.js';
import { audit } from '../lib/audit.js';
import { withDefaults } from '../services/policy.js';
import { processSession } from '../services/results.js';

/** Ordinance-as-Configuration: versioned policies, what-if simulator, activation. */
const r = Router();
r.use(requireRole('COE', 'ADMIN'));

const gradeSchema = z.object({ grade: z.string().min(1), minPct: z.number().min(0).max(100), gp: z.number().min(0).max(10), label: z.string().optional() });
const rulesSchema = z.object({
  gradeScale: z.array(gradeSchema).min(2),
  grading: z.object({ mode: z.enum(['ABSOLUTE', 'RELATIVE']) }).passthrough(),
  passing: z.object({ totalMinPct: z.number().min(0).max(100) }),
  grace: z.object({ enabled: z.boolean(), maxPerCourse: z.number().min(0), maxPerSemester: z.number().min(0), maxCourses: z.number().int().min(0), components: z.array(z.string()) }).passthrough(),
  atkt: z.object({ maxFailedCourses: z.number().int().min(0) }),
  revaluation: z.object({
    mode: z.enum(['SINGLE', 'DOUBLE']), acceptIfChangePctOfMaxGreaterThan: z.number().min(0).max(100),
    thirdExaminerIfRevaluersDifferPct: z.number().min(0).max(100), seniorReferralIfIncreasePct: z.number().min(0).max(100),
    allowDecrease: z.enum(['NEVER', 'IF_ABOVE_THRESHOLD']),
  }).passthrough(),
}).passthrough();

r.get('/', ah(async (_req, res) => {
  res.json((await query(
    `SELECT p.id, p.code, p.version, p.name, p.status, p.effective_from, p.created_at, u.full_name AS created_by,
            (SELECT string_agg(sc.code, ', ') FROM schemes sc WHERE sc.policy_code = p.code) AS schemes
       FROM policies p LEFT JOIN users u ON u.id = p.created_by ORDER BY p.code, p.version DESC`,
  )).rows);
}));

r.get('/:id', ah(async (req, res) => {
  const p = (await query('SELECT * FROM policies WHERE id = $1', [req.params.id])).rows[0];
  if (!p) throw notFound();
  res.json({ ...p, rules: withDefaults(p.rules) });
}));

/** Create a new DRAFT version from edited rules. */
r.post('/', requireRole('COE'), ah(async (req, res) => {
  const b = parse(z.object({ code: z.string().min(2), name: z.string().min(3), rules: rulesSchema, effectiveFrom: z.string().optional() }), req.body);
  const out = await tx(async (db) => {
    const v = (await db.query('SELECT COALESCE(MAX(version), 0) + 1 AS v FROM policies WHERE code = $1', [b.code])).rows[0].v;
    const { rows } = await db.query(
      `INSERT INTO policies (code, version, name, rules, status, effective_from, created_by) VALUES ($1,$2,$3,$4,'DRAFT',$5,$6) RETURNING id, code, version`,
      [b.code, v, b.name, JSON.stringify(b.rules), b.effectiveFrom || null, req.user.id],
    );
    await audit(db, { actor: req.user, entity: 'policy', entityId: `${b.code}@${v}`, action: 'DRAFT_CREATED', after: b.rules });
    return rows[0];
  });
  res.status(201).json(out);
}));

/** What-if simulator: run a policy version on a session WITHOUT saving, compare with the active policy. */
r.post('/:id/simulate', ah(async (req, res) => {
  const { sessionId } = parse(z.object({ sessionId: z.number().int() }), req.body);
  const p = (await query('SELECT * FROM policies WHERE id = $1', [req.params.id])).rows[0];
  if (!p) throw notFound();
  const sc = (await query('SELECT sc.policy_code FROM exam_sessions es JOIN schemes sc ON sc.id = es.scheme_id WHERE es.id = $1', [sessionId])).rows[0];
  if (!sc) throw notFound('Session not found');
  if (sc.policy_code !== p.code) throw badRequest(`Session uses policy ${sc.policy_code}, not ${p.code}`);
  const client = { query };
  const base = await processSession(client, sessionId, req.user, { dryRun: true });
  const sim = await processSession(client, sessionId, req.user, { dryRun: true, policyOverride: { rules: p.rules, version: p.version } });
  const baseMap = new Map(base.computed.map((s) => [s.studentId, s.semester]));
  const changed = sim.computed
    .map((s) => ({ prn: s.prn, name: s.name, before: baseMap.get(s.studentId), after: s.semester }))
    .filter((x) => x.before.resultStatus !== x.after.resultStatus || x.before.sgpa !== x.after.sgpa)
    .map((x) => ({ prn: x.prn, name: x.name, sgpaBefore: x.before.sgpa, sgpaAfter: x.after.sgpa, statusBefore: x.before.resultStatus, statusAfter: x.after.resultStatus }));
  res.json({ active: { policy: base.policy, summary: base.summary }, simulated: { policy: sim.policy, summary: sim.summary }, changedStudents: changed.length, changes: changed.slice(0, 200) });
}));

r.post('/:id/activate', requireRole('COE'), ah(async (req, res) => {
  await tx(async (db) => {
    const p = (await db.query('SELECT * FROM policies WHERE id = $1', [req.params.id])).rows[0];
    if (!p) throw notFound();
    if (p.status === 'ACTIVE') throw conflict('Already active');
    const prev = (await db.query(`UPDATE policies SET status = 'RETIRED' WHERE code = $1 AND status = 'ACTIVE' RETURNING version`, [p.code])).rows[0];
    await db.query(`UPDATE policies SET status = 'ACTIVE', effective_from = COALESCE(effective_from, CURRENT_DATE) WHERE id = $1`, [p.id]);
    await audit(db, { actor: req.user, entity: 'policy', entityId: `${p.code}@${p.version}`, action: 'ACTIVATED', before: prev ? { activeVersion: prev.version } : null, after: { activeVersion: p.version } });
  });
  res.json({ ok: true });
}));

export default r;
