import { Router } from 'express';
import { z } from 'zod';
import { query, tx } from '../db/pool.js';
import { ah, parse, notFound, forbidden } from '../lib/http.js';
import { requireAuth, studentOf } from '../lib/auth.js';
import { streamMarksheetPdf, streamScanCopyPdf } from '../services/documents.js';
import { getCatalogue, createRequest, payRequest, getRequestDetail, cancelRequest } from '../services/postResult.js';

const r = Router();

r.get('/dashboard', ah(async (req, res) => {
  const st = studentOf(req);
  const profile = (await query(
    `SELECT s.*, p.name AS programme, p.total_credits FROM students s JOIN programmes p ON p.id = s.programme_id WHERE s.id = $1`,
    [st.id],
  )).rows[0];
  const semesters = (await query(
    `SELECT sr.semester_no, sr.sgpa, sr.cgpa, sr.result_status, sr.credits_earned, sr.credits_registered, es.name AS session_name
       FROM semester_results sr JOIN exam_sessions es ON es.id = sr.session_id
      WHERE sr.student_id = $1 AND sr.is_current AND sr.publish_status = 'PUBLISHED' ORDER BY es.start_date`,
    [st.id],
  )).rows;
  const backlogs = (await query(
    `SELECT DISTINCT ON (c.id) c.code, c.title, es.name AS session_name FROM course_results cr
       JOIN enrolments e ON e.id = cr.enrolment_id JOIN courses c ON c.id = e.course_id JOIN exam_sessions es ON es.id = e.session_id
       JOIN semester_results sr ON sr.session_id = e.session_id AND sr.student_id = e.student_id AND sr.is_current AND sr.publish_status = 'PUBLISHED'
      WHERE e.student_id = $1 AND cr.is_current AND NOT cr.passed AND cr.status <> 'RLE'
        AND NOT EXISTS (SELECT 1 FROM enrolments e2 JOIN course_results cr2 ON cr2.enrolment_id = e2.id AND cr2.is_current AND cr2.passed
                         WHERE e2.student_id = e.student_id AND e2.course_id = e.course_id)
      ORDER BY c.id`,
    [st.id],
  )).rows;
  const risks = (await query(
    `SELECT rp.probability, rp.risk_band, rp.factors, c.code, c.title FROM risk_predictions rp JOIN enrolments e ON e.id = rp.enrolment_id
       JOIN courses c ON c.id = e.course_id JOIN exam_sessions es ON es.id = e.session_id
      WHERE e.student_id = $1 AND es.status <> 'PUBLISHED' AND rp.risk_band <> 'LOW' ORDER BY rp.probability DESC`,
    [st.id],
  )).rows;
  const openRequests = (await query(`SELECT COUNT(*)::int AS n FROM service_requests WHERE student_id = $1 AND state NOT IN ('COMPLETED','CANCELLED')`, [st.id])).rows[0].n;
  const notices = (await query(`SELECT * FROM notices WHERE audience IN ('ALL','STUDENT') ORDER BY created_at DESC LIMIT 5`)).rows;
  const creditsEarned = semesters.reduce((s, x) => s + Number(x.credits_earned || 0), 0);
  res.json({ profile, semesters, backlogs, risks, openRequests, notices, creditsEarned, cgpa: semesters.at(-1)?.cgpa ?? null });
}));

r.get('/results', ah(async (req, res) => {
  const st = studentOf(req);
  const sems = (await query(
    `SELECT sr.*, es.name AS session_name, es.code AS session_code, es.published_at,
            (SELECT json_build_object('docNo', d.doc_no, 'version', d.version, 'issuedAt', d.issued_at) FROM documents d
              WHERE d.semester_result_id = sr.id AND d.status = 'VALID' ORDER BY d.version DESC LIMIT 1) AS document,
            (SELECT json_agg(json_build_object('code', c.code, 'title', c.title, 'credits', cr.credits, 'internal', cr.internal, 'external', cr.external,
                     'grace', cr.grace, 'total', cr.final_total, 'max', cr.max_total, 'grade', cr.grade, 'gp', cr.grade_point, 'status', cr.status,
                     'earned', cr.credits_earned, 'version', cr.version, 'remarks', cr.remarks, 'attempt', e.attempt_type) ORDER BY c.code)
               FROM enrolments e JOIN course_results cr ON cr.enrolment_id = e.id AND cr.is_current JOIN courses c ON c.id = e.course_id
              WHERE e.session_id = sr.session_id AND e.student_id = sr.student_id) AS courses
       FROM semester_results sr JOIN exam_sessions es ON es.id = sr.session_id
      WHERE sr.student_id = $1 AND sr.is_current AND sr.publish_status = 'PUBLISHED' ORDER BY es.start_date DESC`,
    [st.id],
  )).rows;
  // Class averages per course (anonymised) for comparison charts
  const avgs = (await query(
    `SELECT c.code, ROUND(AVG(cr.percentage), 1) AS avg_pct FROM course_results cr JOIN enrolments e ON e.id = cr.enrolment_id JOIN courses c ON c.id = e.course_id
      WHERE cr.is_current AND cr.status <> 'RLE' AND e.session_id IN (SELECT session_id FROM enrolments WHERE student_id = $1) GROUP BY c.code`,
    [st.id],
  )).rows;
  res.json({ semesters: sems, classAverages: Object.fromEntries(avgs.map((a) => [a.code, a.avg_pct])) });
}));

r.get('/documents', ah(async (req, res) => {
  const st = studentOf(req);
  const { rows } = await query(
    `SELECT d.id, d.doc_no, d.doc_type, d.version, d.status, d.issued_at, d.doc_hash, es.name AS session_name,
            (SELECT COUNT(*)::int FROM verification_logs v WHERE v.document_id = d.id) AS verifications
       FROM documents d LEFT JOIN exam_sessions es ON es.id = d.session_id WHERE d.student_id = $1 ORDER BY d.issued_at DESC`,
    [st.id],
  );
  res.json(rows);
}));

r.get('/documents/:docNo/verifications', ah(async (req, res) => {
  const st = studentOf(req);
  const { rows } = await query(
    `SELECT v.result, v.ip, v.user_agent, v.created_at FROM verification_logs v JOIN documents d ON d.id = v.document_id
      WHERE d.doc_no = $1 AND d.student_id = $2 ORDER BY v.id DESC LIMIT 100`,
    [req.params.docNo, st.id],
  );
  res.json(rows);
}));

// ---------------- Post-result services ----------------
r.get('/services/catalogue', ah(async (req, res) => res.json(await getCatalogue({ query }, studentOf(req).id))));

r.post('/services/requests', ah(async (req, res) => {
  const st = studentOf(req);
  const b = parse(z.object({
    sessionId: z.number().int(),
    type: z.enum(['PHOTOCOPY', 'RETOTAL', 'REVALUATION', 'QUESTION_REVAL']),
    items: z.array(z.object({ enrolmentId: z.number().int(), questions: z.array(z.string()).optional(), reason: z.string().max(300).optional() })).min(1).max(10),
  }), req.body);
  res.status(201).json(await tx((db) => createRequest(db, st, b)));
}));

r.get('/services/requests', ah(async (req, res) => {
  const st = studentOf(req);
  const { rows } = await query(
    `SELECT r.id, r.request_no, r.type, r.state, r.amount, r.sla_due_at, r.created_at, r.completed_at, r.payment_id, es.name AS session_name,
            (SELECT string_agg(c.code, ', ' ORDER BY c.code) FROM service_request_items i JOIN enrolments e ON e.id = i.enrolment_id JOIN courses c ON c.id = e.course_id WHERE i.request_id = r.id) AS courses
       FROM service_requests r JOIN exam_sessions es ON es.id = r.session_id WHERE r.student_id = $1 ORDER BY r.id DESC`,
    [st.id],
  );
  res.json(rows);
}));

r.get('/services/requests/:id', ah(async (req, res) => {
  const st = studentOf(req);
  const d = await getRequestDetail({ query }, Number(req.params.id));
  if (d.student_id !== st.id) throw notFound();
  // Students see the outcome, not individual revaluers' marks
  d.items = d.items.map(({ reval1_marks: _a, reval2_marks: _b, reval3_marks: _c, ...it }) => it);
  res.json(d);
}));

r.post('/services/requests/:id/cancel', ah(async (req, res) => {
  await tx((db) => cancelRequest(db, Number(req.params.id), studentOf(req)));
  res.json({ ok: true });
}));

r.post('/payments/:id/pay', ah(async (req, res) => {
  const b = parse(z.object({ method: z.enum(['UPI', 'CARD', 'NETBANKING']).default('UPI') }), req.body || {});
  res.json(await tx((db) => payRequest(db, Number(req.params.id), studentOf(req), b.method)));
}));

r.get('/services/items/:itemId/copy.pdf', ah(async (req, res) => {
  const st = studentOf(req);
  const item = (await query(
    `SELECT i.state, r.student_id, r.type, a.dummy_no, a.barcode, a.pages, a.question_marks, c.code AS course_code, c.title AS course_title,
            c.paper_questions, ac.max_marks, s.prn
       FROM service_request_items i JOIN service_requests r ON r.id = i.request_id JOIN enrolments e ON e.id = i.enrolment_id
       JOIN courses c ON c.id = e.course_id JOIN answer_scripts a ON a.enrolment_id = e.id JOIN assessment_components ac ON ac.id = a.component_id
       JOIN students s ON s.id = r.student_id WHERE i.id = $1`,
    [req.params.itemId],
  )).rows[0];
  if (!item || item.student_id !== st.id) throw notFound();
  if (item.type !== 'PHOTOCOPY' || item.state !== 'COPY_ISSUED') throw forbidden('Scan copy is not issued for this item');
  await streamScanCopyPdf({ query }, item, res);
}));

export default r;

/** Document PDF download — student (own), CoE/Admin (any). The client fetches it with the Authorization header (no token in URLs). */
export const documentPdf = Router();
documentPdf.get('/:docNo.pdf', requireAuth, ah(async (req, res) => {
  const doc = (await query('SELECT * FROM documents WHERE doc_no = $1', [req.params.docNo])).rows[0];
  if (!doc) throw notFound('Document not found');
  if (req.user.role === 'STUDENT' && doc.student_id !== req.user.student_id) throw notFound('Document not found');
  if (!['STUDENT', 'COE', 'ADMIN'].includes(req.user.role)) throw forbidden();
  await streamMarksheetPdf({ query }, doc, res);
}));
