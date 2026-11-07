import { Router } from 'express';
import { z } from 'zod';
import { query, tx } from '../db/pool.js';
import { ah, parse, notFound } from '../lib/http.js';
import { requireRole, studentOf } from '../lib/auth.js';
import { audit, verifyLedger } from '../lib/audit.js';
import { notifyRole, notifyStudent } from '../lib/notify.js';
import { randomCode } from '../lib/crypto.js';

const r = Router();

// ---------------- Notifications ----------------
r.get('/notifications', ah(async (req, res) => {
  const { rows } = await query('SELECT * FROM notifications WHERE user_id = $1 ORDER BY id DESC LIMIT 30', [req.user.id]);
  const unread = (await query('SELECT COUNT(*)::int AS n FROM notifications WHERE user_id = $1 AND NOT is_read', [req.user.id])).rows[0].n;
  res.json({ items: rows, unread });
}));
r.post('/notifications/read-all', ah(async (req, res) => {
  await query('UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND NOT is_read', [req.user.id]);
  res.json({ ok: true });
}));

// ---------------- Notices ----------------
r.get('/notices', ah(async (req, res) => {
  const aud = req.user.role === 'STUDENT' ? ['ALL', 'STUDENT'] : ['ALL', 'STAFF', 'STUDENT'];
  res.json((await query('SELECT n.*, u.full_name AS author FROM notices n LEFT JOIN users u ON u.id = n.created_by WHERE audience = ANY($1) ORDER BY created_at DESC LIMIT 50', [aud])).rows);
}));
r.post('/notices', requireRole('COE', 'ADMIN'), ah(async (req, res) => {
  const b = parse(z.object({ title: z.string().trim().min(3).max(150), body: z.string().trim().min(3).max(4000), audience: z.enum(['ALL', 'STUDENT', 'STAFF']) }), req.body);
  const row = await tx(async (db) => {
    const { rows } = await db.query('INSERT INTO notices (title, body, audience, created_by) VALUES ($1,$2,$3,$4) RETURNING *', [b.title, b.body, b.audience, req.user.id]);
    await audit(db, { actor: req.user, entity: 'notice', entityId: rows[0].id, action: 'PUBLISHED', after: b });
    return rows[0];
  });
  res.status(201).json(row);
}));

// ---------------- Grievances ----------------
r.get('/grievances', ah(async (req, res) => {
  const isStudent = req.user.role === 'STUDENT';
  const { rows } = await query(
    `SELECT g.*, s.prn, s.full_name, u.full_name AS responder FROM grievances g JOIN students s ON s.id = g.student_id LEFT JOIN users u ON u.id = g.responded_by
      WHERE ($1::int IS NULL OR g.student_id = $1) ORDER BY (g.status IN ('RESOLVED','CLOSED')), g.id DESC LIMIT 300`,
    [isStudent ? studentOf(req).id : null],
  );
  if (!isStudent && !['COE', 'ADMIN'].includes(req.user.role)) return res.json([]);
  res.json(rows);
}));
r.post('/grievances', ah(async (req, res) => {
  const st = studentOf(req);
  const b = parse(z.object({
    category: z.enum(['MARKS_MISSING', 'WRONG_DETAILS', 'RESULT_ERROR', 'PAYMENT', 'REVALUATION_DELAY', 'OTHER']),
    subject: z.string().trim().min(5).max(150), description: z.string().trim().min(10).max(2000),
  }), req.body);
  const row = await tx(async (db) => {
    const { rows } = await db.query(
      `INSERT INTO grievances (ticket_no, student_id, category, subject, description) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [`GR-${randomCode(4)}`, st.id, b.category, b.subject, b.description],
    );
    await notifyRole(db, 'COE', `New grievance ${rows[0].ticket_no}`, b.subject, '/staff/grievances');
    await audit(db, { actor: req.user, entity: 'grievance', entityId: rows[0].ticket_no, action: 'CREATED', after: b });
    return rows[0];
  });
  res.status(201).json(row);
}));
r.patch('/grievances/:id', requireRole('COE', 'ADMIN'), ah(async (req, res) => {
  const b = parse(z.object({ status: z.enum(['IN_PROGRESS', 'RESOLVED', 'CLOSED']), response: z.string().trim().min(3).max(2000) }), req.body);
  await tx(async (db) => {
    const g = (await db.query('SELECT * FROM grievances WHERE id = $1', [req.params.id])).rows[0];
    if (!g) throw notFound();
    await db.query('UPDATE grievances SET status = $2, response = $3, responded_by = $4, updated_at = now() WHERE id = $1', [g.id, b.status, b.response, req.user.id]);
    await notifyStudent(db, g.student_id, `Grievance ${g.ticket_no}: ${b.status.replace('_', ' ').toLowerCase()}`, b.response, '/student/grievances');
    await audit(db, { actor: req.user, entity: 'grievance', entityId: g.ticket_no, action: 'RESPONDED', before: { status: g.status }, after: b });
  });
  res.json({ ok: true });
}));

// ---------------- Audit ledger ----------------
r.get('/audit', requireRole('ADMIN', 'COE'), ah(async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 100, 500);
  const before = req.query.before ? Number(req.query.before) : null;
  const { entity, action } = req.query;
  const { rows } = await query(
    `SELECT a.id, a.ts, a.actor_role, u.username AS actor, a.entity, a.entity_id, a.action, a.before_data, a.after_data, a.reason, a.ip, a.prev_hash, a.hash
       FROM audit_ledger a LEFT JOIN users u ON u.id = a.actor_id
      WHERE ($1::bigint IS NULL OR a.id < $1) AND ($2::text IS NULL OR a.entity = $2) AND ($3::text IS NULL OR a.action ILIKE '%'||$3||'%')
      ORDER BY a.id DESC LIMIT $4`,
    [before, entity || null, action || null, limit],
  );
  const total = (await query('SELECT COUNT(*)::int AS n FROM audit_ledger')).rows[0].n;
  res.json({ items: rows, total });
}));
r.post('/audit/verify', requireRole('ADMIN', 'COE'), ah(async (_req, res) => {
  res.json(await verifyLedger({ query }));
}));

// ---------------- CoE dashboard ----------------
r.get('/dashboard/staff', requireRole('COE', 'ADMIN', 'HOD'), ah(async (_req, res) => {
  const one = async (sql) => (await query(sql)).rows[0];
  const kpi = {
    students: (await one('SELECT COUNT(*)::int AS n FROM students')).n,
    sessions: (await query(`SELECT id, code, name, status FROM exam_sessions ORDER BY start_date DESC`)).rows,
    openRequests: (await one(`SELECT COUNT(*)::int AS n FROM service_requests WHERE state IN ('SUBMITTED','IN_PROGRESS')`)).n,
    slaBreached: (await one(`SELECT COUNT(*)::int AS n FROM service_requests WHERE state IN ('SUBMITTED','IN_PROGRESS') AND sla_due_at < now()`)).n,
    pendingSheets: (await one(`SELECT COUNT(*)::int AS n FROM marks_sheets WHERE state = 'SUBMITTED'`)).n,
    openGrievances: (await one(`SELECT COUNT(*)::int AS n FROM grievances WHERE status IN ('OPEN','IN_PROGRESS')`)).n,
    openFlags: (await one(`SELECT COUNT(*)::int AS n FROM anomaly_flags WHERE resolution IS NULL AND severity <> 'INFO'`)).n,
    documents: (await one(`SELECT COUNT(*)::int AS n FROM documents WHERE status = 'VALID'`)).n,
    verifications: (await one(`SELECT COUNT(*)::int AS n FROM verification_logs`)).n,
    collections: (await one(`SELECT COALESCE(SUM(amount), 0)::float AS n FROM payments WHERE status = 'SUCCESS'`)).n,
    refunds: (await one(`SELECT COALESCE(SUM(amount), 0)::float AS n FROM refunds`)).n,
    ledgerEntries: (await one('SELECT COUNT(*)::int AS n FROM audit_ledger')).n,
  };
  res.json(kpi);
}));

export default r;
