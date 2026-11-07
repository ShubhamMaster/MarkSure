import { Router } from 'express';
import { query } from '../db/pool.js';
import { ah } from '../lib/http.js';
import { requireRole } from '../lib/auth.js';
import { runRiskModel } from '../services/risk.js';

const r = Router();

r.get('/overview', requireRole('COE', 'ADMIN', 'HOD'), ah(async (req, res) => {
  const sessionId = Number(req.query.sessionId);
  const status = (await query(
    `SELECT result_status AS status, COUNT(*)::int AS n FROM semester_results WHERE session_id = $1 AND is_current GROUP BY result_status`,
    [sessionId],
  )).rows;
  const courses = (await query(
    `SELECT c.code, c.title, COUNT(*) FILTER (WHERE cr.status <> 'RLE')::int AS appeared, COUNT(*) FILTER (WHERE cr.passed)::int AS passed,
            ROUND(100.0 * COUNT(*) FILTER (WHERE cr.passed) / NULLIF(COUNT(*) FILTER (WHERE cr.status <> 'RLE'), 0), 1) AS pass_pct,
            ROUND(AVG(cr.percentage), 1) AS avg_pct, ROUND(AVG(cr.internal), 1) AS avg_internal, ROUND(AVG(cr.external), 1) AS avg_external,
            ROUND(CORR(cr.internal, cr.external)::numeric, 2) AS int_ext_corr
       FROM course_results cr JOIN enrolments e ON e.id = cr.enrolment_id JOIN courses c ON c.id = e.course_id
      WHERE e.session_id = $1 AND cr.is_current GROUP BY c.code, c.title ORDER BY c.code`,
    [sessionId],
  )).rows;
  const grades = (await query(
    `SELECT cr.grade, COUNT(*)::int AS n FROM course_results cr JOIN enrolments e ON e.id = cr.enrolment_id
      WHERE e.session_id = $1 AND cr.is_current AND cr.grade IS NOT NULL GROUP BY cr.grade`,
    [sessionId],
  )).rows;
  const sgpaDist = (await query(
    `SELECT FLOOR(sgpa)::int AS bucket, COUNT(*)::int AS n FROM semester_results WHERE session_id = $1 AND is_current AND sgpa IS NOT NULL GROUP BY 1 ORDER BY 1`,
    [sessionId],
  )).rows;
  const toppers = (await query(
    `SELECT s.prn, s.full_name, sr.sgpa, sr.cgpa FROM semester_results sr JOIN students s ON s.id = sr.student_id
      WHERE sr.session_id = $1 AND sr.is_current AND sr.result_status = 'PASS' ORDER BY sr.sgpa DESC, sr.cgpa DESC LIMIT 5`,
    [sessionId],
  )).rows;
  const run = (await query(`SELECT summary->'examinerStats' AS examiner_stats FROM processing_runs WHERE session_id = $1 ORDER BY id DESC LIMIT 1`, [sessionId])).rows[0];
  const trend = (await query(
    `SELECT es.code, es.name, ROUND(100.0 * COUNT(*) FILTER (WHERE sr.result_status = 'PASS') / NULLIF(COUNT(*), 0), 1) AS pass_pct, ROUND(AVG(sr.sgpa), 2) AS avg_sgpa
       FROM semester_results sr JOIN exam_sessions es ON es.id = sr.session_id WHERE sr.is_current GROUP BY es.id ORDER BY es.start_date`,
  )).rows;
  res.json({ status, courses, grades, sgpaDist, toppers, examinerStats: run?.examiner_stats || [], trend });
}));

/** Train the early-warning model on published history and score the given session. */
r.post('/risk/run', requireRole('COE', 'ADMIN'), ah(async (req, res) => {
  res.json(await runRiskModel(Number(req.body.sessionId), req.user));
}));

r.get('/risk', requireRole('COE', 'ADMIN', 'HOD', 'FACULTY'), ah(async (req, res) => {
  const sessionId = Number(req.query.sessionId);
  const model = (await query(`SELECT value FROM app_settings WHERE key = 'risk_model'`)).rows[0]?.value || null;
  const { rows } = await query(
    `SELECT rp.probability, rp.risk_band, rp.factors, s.prn, s.full_name, c.code, c.title, e.attendance_pct
       FROM risk_predictions rp JOIN enrolments e ON e.id = rp.enrolment_id JOIN students s ON s.id = e.student_id JOIN courses c ON c.id = e.course_id
      WHERE rp.session_id = $1 AND ($2 <> 'FACULTY' OR c.faculty_id = $3)
      ORDER BY rp.probability DESC LIMIT 300`,
    [sessionId, req.user.role, req.user.id],
  );
  res.json({ model, predictions: rows });
}));

export default r;
