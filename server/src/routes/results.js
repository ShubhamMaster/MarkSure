import { Router } from 'express';
import { z } from 'zod';
import { query, tx } from '../db/pool.js';
import { ah, parse, badRequest, conflict, notFound } from '../lib/http.js';
import { requireRole } from '../lib/auth.js';
import { audit } from '../lib/audit.js';
import { processSession, approveSession, publishSession } from '../services/results.js';

const r = Router();
const COE = ['COE', 'ADMIN'];

// ---------------- Exam sessions ----------------
r.get('/sessions', requireRole('COE', 'ADMIN', 'HOD', 'FACULTY'), ah(async (_req, res) => {
  const { rows } = await query(
    `SELECT es.*, sc.code AS scheme_code, p.name AS programme,
            (SELECT COUNT(DISTINCT student_id)::int FROM enrolments e WHERE e.session_id = es.id) AS students,
            (SELECT COUNT(*)::int FROM anomaly_flags f WHERE f.session_id = es.id AND f.resolution IS NULL AND f.severity <> 'INFO') AS open_flags,
            (SELECT row_to_json(pr) FROM (SELECT id, created_at, duration_ms, summary->'counts' AS counts, summary->'passPct' AS pass_pct
                                            FROM processing_runs WHERE session_id = es.id ORDER BY id DESC LIMIT 1) pr) AS last_run
       FROM exam_sessions es JOIN schemes sc ON sc.id = es.scheme_id JOIN programmes p ON p.id = sc.programme_id
      ORDER BY es.start_date DESC`,
  );
  res.json(rows);
}));

r.post('/sessions', requireRole(...COE), ah(async (req, res) => {
  const b = parse(z.object({
    code: z.string().trim().min(3).toUpperCase(), name: z.string().trim().min(3), schemeId: z.number().int(), semesterNo: z.number().int().min(1),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), enrolStudents: z.boolean().default(true),
  }), req.body);
  const out = await tx(async (db) => {
    const { rows } = await db.query(
      `INSERT INTO exam_sessions (code, name, scheme_id, semester_no, start_date, end_date, status) VALUES ($1,$2,$3,$4,$5,$6,'MARKS_ENTRY')
       ON CONFLICT (code) DO NOTHING RETURNING *`,
      [b.code, b.name, b.schemeId, b.semesterNo, b.startDate, b.endDate || null],
    );
    if (!rows.length) throw conflict('Session code already exists');
    const s = rows[0];
    let enrolled = 0;
    if (b.enrolStudents) {
      // Regular students of this scheme in this semester + backlog courses of this semester from earlier attempts
      const ins = await db.query(
        `INSERT INTO enrolments (session_id, student_id, course_id, attempt_type, seat_no)
         SELECT $1, st.id, c.id, 'REGULAR', $3 || '-' || st.prn FROM students st JOIN courses c ON c.scheme_id = st.scheme_id AND c.semester_no = $2
          WHERE st.scheme_id = $4 AND st.status = 'ACTIVE' AND st.current_semester = $2
         ON CONFLICT DO NOTHING`,
        [s.id, b.semesterNo, b.code, b.schemeId],
      );
      enrolled = ins.rowCount;
      await createScripts(db, s.id);
    }
    await audit(db, { actor: req.user, entity: 'exam_session', entityId: s.id, action: 'CREATED', after: { ...b, enrolled } });
    return { ...s, enrolled };
  });
  res.status(201).json(out);
}));

/** Create coded answer scripts for OSM components and allocate examiners round-robin (conflict-free random dummy numbers). */
export async function createScripts(db, sessionId) {
  await db.query(
    `WITH ex AS (SELECT id, ROW_NUMBER() OVER (ORDER BY id) - 1 AS k, COUNT(*) OVER () AS n FROM users WHERE role = 'EXAMINER' AND is_active),
          todo AS (SELECT e.id AS enrolment_id, ac.id AS component_id, ROW_NUMBER() OVER (PARTITION BY e.course_id ORDER BY random()) - 1 AS rn
                     FROM enrolments e JOIN assessment_components ac ON ac.course_id = e.course_id AND ac.entry_mode = 'OSM'
                    WHERE e.session_id = $1 AND NOT EXISTS (SELECT 1 FROM answer_scripts a WHERE a.enrolment_id = e.id))
     INSERT INTO answer_scripts (enrolment_id, component_id, barcode, dummy_no, examiner_id)
     SELECT t.enrolment_id, t.component_id, 'BC' || $1 || LPAD(t.enrolment_id::text, 7, '0'),
            'D' || UPPER(SUBSTRING(md5(random()::text || t.enrolment_id::text) FOR 8)),
            (SELECT id FROM ex WHERE ex.k = t.rn % ex.n)
       FROM todo t`,
    [sessionId],
  );
}

r.patch('/sessions/:id', requireRole(...COE), ah(async (req, res) => {
  const b = parse(z.object({
    photocopyWindowEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    revaluationWindowEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    name: z.string().min(3).optional(),
  }), req.body);
  await tx(async (db) => {
    const before = (await db.query('SELECT * FROM exam_sessions WHERE id = $1', [req.params.id])).rows[0];
    if (!before) throw notFound();
    await db.query(
      `UPDATE exam_sessions SET photocopy_window_end = COALESCE($2, photocopy_window_end), revaluation_window_end = COALESCE($3, revaluation_window_end),
              name = COALESCE($4, name) WHERE id = $1`,
      [req.params.id, b.photocopyWindowEnd ?? null, b.revaluationWindowEnd ?? null, b.name ?? null],
    );
    await audit(db, { actor: req.user, entity: 'exam_session', entityId: req.params.id, action: 'UPDATED', before: { photocopy: before.photocopy_window_end, reval: before.revaluation_window_end }, after: b });
  });
  res.json({ ok: true });
}));

// ---------------- Processing → scrutiny → approval → publication ----------------
r.post('/process', requireRole(...COE), ah(async (req, res) => {
  const { sessionId } = parse(z.object({ sessionId: z.number().int() }), req.body);
  res.json(await tx((db) => processSession(db, sessionId, req.user)));
}));

r.get('/checks', requireRole(...COE), ah(async (req, res) => {
  const sessionId = Number(req.query.sessionId);
  const flags = (await query(
    `SELECT f.*, u.full_name AS resolved_by_name FROM anomaly_flags f LEFT JOIN users u ON u.id = f.resolved_by
      WHERE f.session_id = $1 ORDER BY CASE f.severity WHEN 'BLOCKER' THEN 0 WHEN 'WARNING' THEN 1 ELSE 2 END, ABS(COALESCE(f.score, 0)) DESC`,
    [sessionId],
  )).rows;
  const run = (await query('SELECT * FROM processing_runs WHERE session_id = $1 ORDER BY id DESC LIMIT 1', [sessionId])).rows[0] || null;
  const approvals = (await query('SELECT a.*, u.full_name FROM approvals a LEFT JOIN users u ON u.id = a.actor_id WHERE session_id = $1 ORDER BY id', [sessionId])).rows;
  res.json({ flags, run, approvals });
}));

r.post('/flags/:id/resolve', requireRole(...COE), ah(async (req, res) => {
  const b = parse(z.object({ resolution: z.enum(['VALID', 'WILL_CORRECT']), note: z.string().trim().min(3, 'Please explain your decision') }), req.body);
  await tx(async (db) => {
    const f = (await db.query('SELECT * FROM anomaly_flags WHERE id = $1', [req.params.id])).rows[0];
    if (!f) throw notFound();
    if (f.severity === 'BLOCKER') throw badRequest('Blockers cannot be waived — fix the data and re-process');
    await db.query('UPDATE anomaly_flags SET resolution = $2, resolution_note = $3, resolved_by = $4, resolved_at = now() WHERE id = $1', [f.id, b.resolution === 'VALID' ? 'VALID' : null, b.note, req.user.id]);
    await audit(db, { actor: req.user, entity: 'anomaly_flag', entityId: f.id, action: `FLAG_${b.resolution}`, after: { check: f.check_code, ref: f.entity_ref }, reason: b.note });
  });
  res.json({ ok: true });
}));

r.post('/approve', requireRole('COE'), ah(async (req, res) => {
  const b = parse(z.object({ sessionId: z.number().int(), comment: z.string().max(500).optional() }), req.body);
  res.json(await tx((db) => approveSession(db, b.sessionId, req.user, b.comment)));
}));

r.post('/publish', requireRole('COE'), ah(async (req, res) => {
  const { sessionId } = parse(z.object({ sessionId: z.number().int() }), req.body);
  res.json(await tx((db) => publishSession(db, sessionId, req.user)));
}));

/** Tabulation register for a session (CoE/HoD view). */
r.get('/register', requireRole('COE', 'ADMIN', 'HOD'), ah(async (req, res) => {
  const sessionId = Number(req.query.sessionId);
  const students = (await query(
    `SELECT sr.id, s.prn, s.full_name, sr.sgpa, sr.cgpa, sr.result_status, sr.class_award, sr.total_grace, sr.failed_courses, sr.version, sr.publish_status,
            (SELECT json_agg(json_build_object('code', c.code, 'grade', cr.grade, 'total', cr.final_total, 'grace', cr.grace, 'status', cr.status) ORDER BY c.code)
               FROM enrolments e JOIN course_results cr ON cr.enrolment_id = e.id AND cr.is_current JOIN courses c ON c.id = e.course_id
              WHERE e.session_id = sr.session_id AND e.student_id = sr.student_id) AS courses
       FROM semester_results sr JOIN students s ON s.id = sr.student_id
      WHERE sr.session_id = $1 AND sr.is_current ORDER BY s.prn`,
    [sessionId],
  )).rows;
  res.json(students);
}));

export default r;
