import { Router } from 'express';
import { z } from 'zod';
import { query, tx } from '../db/pool.js';
import { ah, parse, badRequest, conflict, forbidden, notFound, clientIp } from '../lib/http.js';
import { requireRole } from '../lib/auth.js';
import { audit } from '../lib/audit.js';
import { notifyRole, notify } from '../lib/notify.js';

const r = Router();

/** Marks sheets visible to the user: faculty -> own courses; HoD -> own department; CoE/Admin -> all. */
r.get('/sheets', requireRole('FACULTY', 'HOD', 'COE', 'ADMIN'), ah(async (req, res) => {
  const u = req.user;
  const { rows } = await query(
    `SELECT es.id AS session_id, es.code AS session_code, es.name AS session_name, es.status AS session_status,
            c.id AS course_id, c.code AS course_code, c.title AS course_title, uf.full_name AS faculty, uf.id AS faculty_id,
            ac.id AS component_id, ac.code AS component_code, ac.name AS component_name, ac.max_marks,
            COALESCE(ms.state, 'DRAFT') AS state, ms.submitted_at, ms.approved_at, ms.remarks,
            COUNT(e.id)::int AS students, COUNT(cm.id) FILTER (WHERE cm.marks IS NOT NULL OR cm.is_absent)::int AS entered
       FROM exam_sessions es
       JOIN courses c ON c.scheme_id = es.scheme_id AND c.semester_no = es.semester_no
       JOIN assessment_components ac ON ac.course_id = c.id AND ac.entry_mode = 'FACULTY'
       LEFT JOIN users uf ON uf.id = c.faculty_id
       LEFT JOIN marks_sheets ms ON ms.session_id = es.id AND ms.course_id = c.id AND ms.component_id = ac.id
       LEFT JOIN enrolments e ON e.session_id = es.id AND e.course_id = c.id
       LEFT JOIN component_marks cm ON cm.enrolment_id = e.id AND cm.component_id = ac.id
      WHERE es.status <> 'PUBLISHED'
        AND ($1 IN ('COE','ADMIN') OR ($1 = 'FACULTY' AND c.faculty_id = $2) OR ($1 = 'HOD' AND uf.department_id = $3))
      GROUP BY es.id, c.id, uf.full_name, uf.id, ac.id, ms.state, ms.submitted_at, ms.approved_at, ms.remarks
      ORDER BY es.start_date DESC, c.code, ac.sort_order`,
    [u.role, u.id, u.department_id],
  );
  res.json(rows);
}));

async function loadSheetContext(db, { sessionId, courseId, componentId }, user) {
  const ctx = (await db.query(
    `SELECT es.status AS session_status, es.name AS session_name, c.code, c.title, c.faculty_id, uf.department_id AS faculty_dept,
            ac.code AS component_code, ac.name AS component_name, ac.max_marks, ac.entry_mode, COALESCE(ms.state, 'DRAFT') AS state, ms.remarks
       FROM exam_sessions es JOIN courses c ON c.id = $2 JOIN assessment_components ac ON ac.id = $3 AND ac.course_id = c.id
       LEFT JOIN users uf ON uf.id = c.faculty_id
       LEFT JOIN marks_sheets ms ON ms.session_id = es.id AND ms.course_id = c.id AND ms.component_id = ac.id
      WHERE es.id = $1`,
    [sessionId, courseId, componentId],
  )).rows[0];
  if (!ctx) throw notFound('Marks sheet not found');
  const allowed = ['COE', 'ADMIN'].includes(user.role) || (user.role === 'FACULTY' && ctx.faculty_id === user.id)
    || (user.role === 'HOD' && ctx.faculty_dept === user.department_id);
  if (!allowed) throw forbidden();
  return ctx;
}

const sheetKey = z.object({ sessionId: z.coerce.number().int(), courseId: z.coerce.number().int(), componentId: z.coerce.number().int() });

r.get('/sheet', requireRole('FACULTY', 'HOD', 'COE', 'ADMIN'), ah(async (req, res) => {
  const key = parse(sheetKey, req.query);
  const ctx = await loadSheetContext({ query }, key, req.user);
  const { rows } = await query(
    `SELECT e.id AS enrolment_id, s.prn, s.full_name, e.seat_no, e.attendance_pct, e.attempt_type, cm.marks, COALESCE(cm.is_absent, FALSE) AS is_absent
       FROM enrolments e JOIN students s ON s.id = e.student_id
       LEFT JOIN component_marks cm ON cm.enrolment_id = e.id AND cm.component_id = $3
      WHERE e.session_id = $1 AND e.course_id = $2 ORDER BY s.prn`,
    [key.sessionId, key.courseId, key.componentId],
  );
  res.json({ ...ctx, ...key, rows, editable: req.user.role === 'FACULTY' && ctx.state === 'DRAFT' && ctx.entry_mode === 'FACULTY' && ['MARKS_ENTRY', 'PROCESSED'].includes(ctx.session_status) });
}));

r.put('/sheet', requireRole('FACULTY'), ah(async (req, res) => {
  const b = parse(sheetKey.extend({
    entries: z.array(z.object({ enrolmentId: z.number().int(), marks: z.number().min(0).nullable(), isAbsent: z.boolean().default(false) })).min(1),
  }), req.body);
  const result = await tx(async (db) => {
    const ctx = await loadSheetContext(db, b, req.user);
    if (ctx.entry_mode !== 'FACULTY') throw badRequest('This component is evaluated on screen (OSM)');
    if (ctx.state !== 'DRAFT') throw conflict(`Sheet is ${ctx.state}; ask the CoE to unlock it`);
    if (!['MARKS_ENTRY', 'PROCESSED'].includes(ctx.session_status)) throw conflict('Marks entry is closed for this session');
    const valid = new Set((await db.query('SELECT id FROM enrolments WHERE session_id = $1 AND course_id = $2', [b.sessionId, b.courseId])).rows.map((x) => x.id));
    const changes = [];
    for (const e of b.entries) {
      if (!valid.has(e.enrolmentId)) throw badRequest('Student not enrolled in this course');
      if (!e.isAbsent && e.marks !== null && e.marks > ctx.max_marks) throw badRequest(`Marks cannot exceed ${ctx.max_marks}`);
      if (!e.isAbsent && e.marks !== null && Math.round(e.marks * 2) !== e.marks * 2) throw badRequest('Use whole or half marks');
      const marks = e.isAbsent ? null : e.marks;
      const before = (await db.query('SELECT marks, is_absent FROM component_marks WHERE enrolment_id = $1 AND component_id = $2', [e.enrolmentId, b.componentId])).rows[0];
      if (before && Number(before.marks) === Number(marks) && before.is_absent === e.isAbsent && (before.marks === null) === (marks === null)) continue;
      await db.query(
        `INSERT INTO component_marks (enrolment_id, component_id, marks, is_absent, entered_by) VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (enrolment_id, component_id) DO UPDATE SET marks = $3, is_absent = $4, entered_by = $5, updated_at = now()`,
        [e.enrolmentId, b.componentId, marks, e.isAbsent, req.user.id],
      );
      changes.push({ enrolmentId: e.enrolmentId, from: before ? (before.is_absent ? 'AB' : before.marks) : null, to: e.isAbsent ? 'AB' : marks });
    }
    await db.query(
      `INSERT INTO marks_sheets (session_id, course_id, component_id, state) VALUES ($1,$2,$3,'DRAFT') ON CONFLICT (session_id, course_id, component_id) DO NOTHING`,
      [b.sessionId, b.courseId, b.componentId],
    );
    if (changes.length) {
      await audit(db, { actor: req.user, entity: 'marks_sheet', entityId: `${b.sessionId}/${ctx.code}/${ctx.component_code}`, action: 'MARKS_SAVED', after: { changes }, ip: clientIp(req) });
      if (ctx.session_status === 'PROCESSED') await db.query(`UPDATE exam_sessions SET status = 'MARKS_ENTRY' WHERE id = $1`, [b.sessionId]);
    }
    return { saved: changes.length };
  });
  res.json(result);
}));

async function transition(req, res, { from, to, roles, action, needComplete = false, reasonRequired = false }) {
  const b = parse(sheetKey.extend({ remarks: z.string().max(500).optional() }), req.body);
  if (!roles.includes(req.user.role)) throw forbidden();
  if (reasonRequired && !b.remarks?.trim()) throw badRequest('Please give a reason');
  await tx(async (db) => {
    const ctx = await loadSheetContext(db, b, req.user);
    if (!from.includes(ctx.state)) throw conflict(`Sheet is ${ctx.state}`);
    if (ctx.session_status === 'PUBLISHED' || ctx.session_status === 'APPROVED') throw conflict(`Session is ${ctx.session_status}`);
    if (needComplete) {
      const missing = (await db.query(
        `SELECT COUNT(*)::int AS n FROM enrolments e LEFT JOIN component_marks cm ON cm.enrolment_id = e.id AND cm.component_id = $3
          WHERE e.session_id = $1 AND e.course_id = $2 AND (cm.id IS NULL OR (cm.marks IS NULL AND NOT cm.is_absent))`,
        [b.sessionId, b.courseId, b.componentId],
      )).rows[0].n;
      if (missing) throw conflict(`${missing} student(s) have no marks. Enter marks or mark them absent.`);
    }
    const stamp = to === 'SUBMITTED' ? ', submitted_by = $6, submitted_at = now()' : to === 'LOCKED' ? ', approved_by = $6, approved_at = now()' : '';
    await db.query(
      `INSERT INTO marks_sheets (session_id, course_id, component_id, state) VALUES ($1,$2,$3,'DRAFT') ON CONFLICT DO NOTHING`,
      [b.sessionId, b.courseId, b.componentId],
    );
    const params = [b.sessionId, b.courseId, b.componentId, to, b.remarks || null];
    if (stamp) params.push(req.user.id);
    await db.query(
      `UPDATE marks_sheets SET state = $4, remarks = $5 ${stamp} WHERE session_id = $1 AND course_id = $2 AND component_id = $3`,
      params,
    );
    if (to === 'DRAFT' && ctx.session_status === 'PROCESSED') await db.query(`UPDATE exam_sessions SET status = 'MARKS_ENTRY' WHERE id = $1`, [b.sessionId]);
    await audit(db, { actor: req.user, entity: 'marks_sheet', entityId: `${b.sessionId}/${ctx.code}/${ctx.component_code}`, action, before: { state: ctx.state }, after: { state: to }, reason: b.remarks || null, ip: clientIp(req) });
    const label = `${ctx.code} ${ctx.component_code} (${ctx.session_name})`;
    if (to === 'SUBMITTED') await notifyRole(db, 'HOD', `Marks submitted for approval: ${label}`, null, '/staff/marks');
    else if (ctx.faculty_id) await notify(db, ctx.faculty_id, `Marks sheet ${to === 'LOCKED' ? 'approved' : 'returned'}: ${label}`, b.remarks || null, '/staff/marks');
  });
  res.json({ ok: true });
}

r.post('/sheet/submit', requireRole('FACULTY'), ah((req, res) => transition(req, res, { from: ['DRAFT'], to: 'SUBMITTED', roles: ['FACULTY'], action: 'MARKS_SUBMITTED', needComplete: true })));
r.post('/sheet/approve', requireRole('HOD', 'COE'), ah((req, res) => transition(req, res, { from: ['SUBMITTED'], to: 'LOCKED', roles: ['HOD', 'COE'], action: 'MARKS_APPROVED' })));
r.post('/sheet/reject', requireRole('HOD', 'COE'), ah((req, res) => transition(req, res, { from: ['SUBMITTED'], to: 'DRAFT', roles: ['HOD', 'COE'], action: 'MARKS_RETURNED', reasonRequired: true })));
r.post('/sheet/unlock', requireRole('COE'), ah((req, res) => transition(req, res, { from: ['LOCKED'], to: 'DRAFT', roles: ['COE'], action: 'MARKS_UNLOCKED', reasonRequired: true })));

export default r;
