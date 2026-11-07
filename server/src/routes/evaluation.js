import { Router } from 'express';
import { z } from 'zod';
import { query, tx } from '../db/pool.js';
import { ah, parse, conflict, forbidden, notFound, round2 } from '../lib/http.js';
import { requireRole } from '../lib/auth.js';
import { audit } from '../lib/audit.js';
import { revaluationQueue, getRevaluationItem, submitRevaluation, validateQuestionMarks } from '../services/postResult.js';

const r = Router();

// ---------------- On-Screen Marking (original evaluation) ----------------
r.get('/queue', requireRole('EXAMINER'), ah(async (req, res) => {
  const { rows } = await query(
    `SELECT a.id, a.dummy_no, a.total, a.evaluated_at, c.code, c.title, es.name AS session_name, es.status AS session_status, ac.max_marks
       FROM answer_scripts a JOIN enrolments e ON e.id = a.enrolment_id JOIN courses c ON c.id = e.course_id
       JOIN exam_sessions es ON es.id = e.session_id JOIN assessment_components ac ON ac.id = a.component_id
      WHERE a.examiner_id = $1 AND es.status IN ('MARKS_ENTRY','PROCESSED')
      ORDER BY (a.total IS NOT NULL), c.code, a.dummy_no`,
    [req.user.id],
  );
  const reval = await revaluationQueue({ query }, req.user.id);
  res.json({ scripts: rows, revaluation: reval });
}));

r.get('/scripts/:id', requireRole('EXAMINER'), ah(async (req, res) => {
  const { rows } = await query(
    `SELECT a.id, a.dummy_no, a.question_marks, a.total, a.pages, a.examiner_id, c.code, c.title, c.paper_questions, ac.max_marks, es.status AS session_status
       FROM answer_scripts a JOIN enrolments e ON e.id = a.enrolment_id JOIN courses c ON c.id = e.course_id
       JOIN assessment_components ac ON ac.id = a.component_id JOIN exam_sessions es ON es.id = e.session_id WHERE a.id = $1`,
    [req.params.id],
  );
  const s = rows[0];
  if (!s) throw notFound();
  if (s.examiner_id !== req.user.id) throw forbidden('Script not assigned to you');
  const { examiner_id: _x, ...safe } = s; // never reveal student identity — only the dummy number
  res.json(safe);
}));

r.post('/scripts/:id', requireRole('EXAMINER'), ah(async (req, res) => {
  const b = parse(z.object({ questionMarks: z.record(z.union([z.number(), z.null()])), durationSec: z.number().int().min(0).optional(), allPagesSeen: z.literal(true, { errorMap: () => ({ message: 'Confirm that every page has been seen' }) }) }), req.body);
  const out = await tx(async (db) => {
    const s = (await db.query(
      `SELECT a.*, c.paper_questions, c.code, es.status AS session_status, es.id AS session_id FROM answer_scripts a JOIN enrolments e ON e.id = a.enrolment_id
         JOIN courses c ON c.id = e.course_id JOIN exam_sessions es ON es.id = e.session_id WHERE a.id = $1 FOR UPDATE OF a`,
      [req.params.id],
    )).rows[0];
    if (!s) throw notFound();
    if (s.examiner_id !== req.user.id) throw forbidden('Script not assigned to you');
    if (!['MARKS_ENTRY', 'PROCESSED'].includes(s.session_status)) throw conflict('Evaluation is closed for this session');
    const marks = validateQuestionMarks(s.paper_questions, b.questionMarks);
    const total = round2(Object.values(marks).reduce((x, y) => x + y, 0)); // auto-totalling: no addition errors
    await db.query('UPDATE answer_scripts SET question_marks = $2, total = $3, evaluated_at = now(), duration_sec = $4 WHERE id = $1', [s.id, JSON.stringify(marks), total, b.durationSec ?? null]);
    await db.query(
      `INSERT INTO component_marks (enrolment_id, component_id, marks, is_absent, entered_by) VALUES ($1,$2,$3,FALSE,$4)
       ON CONFLICT (enrolment_id, component_id) DO UPDATE SET marks = $3, is_absent = FALSE, entered_by = $4, updated_at = now()`,
      [s.enrolment_id, s.component_id, total, req.user.id],
    );
    if (s.session_status === 'PROCESSED') await db.query(`UPDATE exam_sessions SET status = 'MARKS_ENTRY' WHERE id = $1`, [s.session_id]);
    await audit(db, { actor: req.user, entity: 'answer_script', entityId: s.dummy_no, action: s.total === null ? 'EVALUATED' : 'RE_EVALUATED', before: s.total === null ? null : { total: s.total, questionMarks: s.question_marks }, after: { total, questionMarks: marks } });
    return { total };
  });
  res.json(out);
}));

// ---------------- Revaluation (blind) ----------------
r.get('/revaluation/:itemId', requireRole('EXAMINER'), ah(async (req, res) => {
  res.json(await getRevaluationItem({ query }, req.user.id, req.params.itemId));
}));

r.post('/revaluation/:itemId', requireRole('EXAMINER'), ah(async (req, res) => {
  const b = parse(z.object({ questionMarks: z.record(z.union([z.number(), z.null()])), durationSec: z.number().int().min(0).optional(), allPagesSeen: z.literal(true, { errorMap: () => ({ message: 'Confirm that every page has been seen' }) }) }), req.body);
  res.json(await tx((db) => submitRevaluation(db, req.user, Number(req.params.itemId), b.questionMarks, b.durationSec)));
}));

// ---------------- CoE: evaluation progress ----------------
r.get('/progress', requireRole('COE', 'ADMIN'), ah(async (req, res) => {
  const sessionId = Number(req.query.sessionId);
  const { rows } = await query(
    `SELECT c.code, u.full_name AS examiner, COUNT(*)::int AS assigned, COUNT(a.total)::int AS evaluated,
            ROUND(AVG(a.total / ac.max_marks * 100), 1) AS mean_pct, ROUND(AVG(a.duration_sec) / 60.0, 1) AS avg_minutes
       FROM answer_scripts a JOIN enrolments e ON e.id = a.enrolment_id JOIN courses c ON c.id = e.course_id
       JOIN assessment_components ac ON ac.id = a.component_id LEFT JOIN users u ON u.id = a.examiner_id
      WHERE e.session_id = $1 GROUP BY c.code, u.full_name ORDER BY c.code, u.full_name`,
    [sessionId],
  );
  res.json(rows);
}));

export default r;
