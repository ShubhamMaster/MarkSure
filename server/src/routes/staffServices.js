import { Router } from 'express';
import { z } from 'zod';
import { query, tx } from '../db/pool.js';
import { ah, parse } from '../lib/http.js';
import { requireRole } from '../lib/auth.js';
import { getRequestDetail, reassignItem } from '../services/postResult.js';

/** Exam-section / CoE view of all post-result service requests. */
const r = Router();
r.use(requireRole('COE', 'ADMIN'));

r.get('/requests', ah(async (req, res) => {
  const { state, type } = req.query;
  const { rows } = await query(
    `SELECT r.id, r.request_no, r.type, r.state, r.amount, r.sla_due_at, r.created_at, r.completed_at, s.prn, s.full_name, es.name AS session_name,
            (r.state NOT IN ('COMPLETED','CANCELLED') AND r.sla_due_at < now()) AS sla_breached,
            (SELECT string_agg(c.code, ', ' ORDER BY c.code) FROM service_request_items i JOIN enrolments e ON e.id = i.enrolment_id JOIN courses c ON c.id = e.course_id WHERE i.request_id = r.id) AS courses
       FROM service_requests r JOIN students s ON s.id = r.student_id JOIN exam_sessions es ON es.id = r.session_id
      WHERE ($1::text IS NULL OR r.state = $1) AND ($2::text IS NULL OR r.type = $2)
      ORDER BY (r.state IN ('COMPLETED','CANCELLED')), r.sla_due_at NULLS LAST LIMIT 500`,
    [state || null, type || null],
  );
  res.json(rows);
}));

r.get('/requests/:id', ah(async (req, res) => {
  const d = await getRequestDetail({ query }, Number(req.params.id));
  const examiners = (await query(
    `SELECT i.id AS item_id, u1.full_name AS revaluer1, u2.full_name AS revaluer2, u3.full_name AS revaluer3, uo.full_name AS original_examiner
       FROM service_request_items i JOIN answer_scripts a ON a.enrolment_id = i.enrolment_id
       LEFT JOIN users u1 ON u1.id = i.revaluer1_id LEFT JOIN users u2 ON u2.id = i.revaluer2_id LEFT JOIN users u3 ON u3.id = i.revaluer3_id
       LEFT JOIN users uo ON uo.id = a.examiner_id WHERE i.request_id = $1`,
    [req.params.id],
  )).rows;
  res.json({ ...d, examiners });
}));

r.post('/items/:id/reassign', ah(async (req, res) => {
  const b = parse(z.object({ examinerId: z.number().int() }), req.body);
  await tx((db) => reassignItem(db, Number(req.params.id), b.examinerId, req.user));
  res.json({ ok: true });
}));

r.get('/stats', ah(async (_req, res) => {
  const byType = (await query(
    `SELECT r.type, COUNT(DISTINCT r.id)::int AS requests, COUNT(i.id)::int AS items,
            COUNT(i.id) FILTER (WHERE i.decision IN ('INCREASED','DECREASED'))::int AS changed,
            ROUND(AVG(EXTRACT(EPOCH FROM (r.completed_at - r.created_at)) / 86400.0) FILTER (WHERE r.completed_at IS NOT NULL), 2) AS avg_days,
            COUNT(DISTINCT r.id) FILTER (WHERE r.state NOT IN ('COMPLETED','CANCELLED') AND r.sla_due_at < now())::int AS sla_breached
       FROM service_requests r LEFT JOIN service_request_items i ON i.request_id = r.id
      WHERE r.state <> 'CANCELLED' GROUP BY r.type ORDER BY r.type`,
  )).rows;
  const byExaminer = (await query(
    `SELECT u.full_name AS examiner, COUNT(*)::int AS revalued, COUNT(*) FILTER (WHERE i.decision IN ('INCREASED','DECREASED'))::int AS changed
       FROM service_request_items i JOIN answer_scripts a ON a.enrolment_id = i.enrolment_id JOIN users u ON u.id = a.examiner_id
      WHERE i.state = 'DECIDED' AND i.decision IS NOT NULL GROUP BY u.full_name ORDER BY changed DESC`,
  )).rows;
  res.json({ byType, byExaminer });
}));

export default r;
