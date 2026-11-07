import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query, tx } from '../db/pool.js';
import { ah, parse, badRequest, conflict, notFound } from '../lib/http.js';
import { requireRole } from '../lib/auth.js';
import { audit } from '../lib/audit.js';

const r = Router();
const STAFF = ['ADMIN', 'COE', 'HOD'];

// ---------------- Users ----------------
r.get('/users', requireRole('ADMIN', 'COE'), ah(async (req, res) => {
  const { role, q } = req.query;
  const { rows } = await query(
    `SELECT u.id, u.username, u.full_name, u.email, u.phone, u.role, u.is_active, u.last_login_at, d.code AS department
       FROM users u LEFT JOIN departments d ON d.id = u.department_id
      WHERE ($1::text IS NULL OR u.role = $1) AND ($2::text IS NULL OR u.username ILIKE '%'||$2||'%' OR u.full_name ILIKE '%'||$2||'%')
      ORDER BY u.role, u.username LIMIT 500`,
    [role || null, q || null],
  );
  res.json(rows);
}));

r.post('/users', requireRole('ADMIN'), ah(async (req, res) => {
  const b = parse(z.object({
    username: z.string().trim().min(3).max(40).regex(/^[A-Za-z0-9._-]+$/, 'Letters, digits, . _ - only'),
    fullName: z.string().trim().min(2),
    email: z.string().email().optional().or(z.literal('')),
    phone: z.string().optional(),
    role: z.enum(['ADMIN', 'COE', 'HOD', 'FACULTY', 'EXAMINER']),
    departmentId: z.number().int().optional().nullable(),
    password: z.string().min(8),
  }), req.body);
  const exists = await query('SELECT 1 FROM users WHERE lower(username) = lower($1)', [b.username]);
  if (exists.rowCount) throw conflict('Username already exists');
  const hash = await bcrypt.hash(b.password, 10);
  const user = await tx(async (db) => {
    const { rows } = await db.query(
      `INSERT INTO users (username, full_name, email, phone, role, department_id, password_hash) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id, username, role`,
      [b.username, b.fullName, b.email || null, b.phone || null, b.role, b.departmentId || null, hash],
    );
    await audit(db, { actor: req.user, entity: 'user', entityId: rows[0].id, action: 'CREATED', after: { username: b.username, role: b.role } });
    return rows[0];
  });
  res.status(201).json(user);
}));

r.patch('/users/:id', requireRole('ADMIN'), ah(async (req, res) => {
  const b = parse(z.object({ isActive: z.boolean().optional(), resetPassword: z.string().min(8).optional() }), req.body);
  if (Number(req.params.id) === req.user.id && b.isActive === false) throw badRequest('You cannot deactivate yourself');
  await tx(async (db) => {
    const before = (await db.query('SELECT id, is_active FROM users WHERE id = $1', [req.params.id])).rows[0];
    if (!before) throw notFound();
    if (b.isActive !== undefined) await db.query('UPDATE users SET is_active = $2 WHERE id = $1', [req.params.id, b.isActive]);
    if (b.resetPassword) await db.query('UPDATE users SET password_hash = $2, failed_logins = 0, locked_until = NULL WHERE id = $1', [req.params.id, await bcrypt.hash(b.resetPassword, 10)]);
    await audit(db, { actor: req.user, entity: 'user', entityId: req.params.id, action: 'UPDATED', before, after: { isActive: b.isActive, passwordReset: !!b.resetPassword } });
  });
  res.json({ ok: true });
}));

// ---------------- Masters ----------------
r.get('/departments', requireRole(...STAFF), ah(async (_req, res) => {
  res.json((await query('SELECT * FROM departments ORDER BY code')).rows);
}));
r.post('/departments', requireRole('ADMIN'), ah(async (req, res) => {
  const b = parse(z.object({ code: z.string().trim().min(2).max(10).toUpperCase(), name: z.string().trim().min(3) }), req.body);
  const row = await tx(async (db) => {
    const { rows } = await db.query('INSERT INTO departments (code, name) VALUES ($1,$2) ON CONFLICT (code) DO NOTHING RETURNING *', [b.code, b.name]);
    if (!rows.length) throw conflict('Department code exists');
    await audit(db, { actor: req.user, entity: 'department', entityId: rows[0].id, action: 'CREATED', after: b });
    return rows[0];
  });
  res.status(201).json(row);
}));

r.get('/programmes', requireRole(...STAFF), ah(async (_req, res) => {
  res.json((await query(
    `SELECT p.*, d.code AS department, (SELECT COUNT(*)::int FROM students s WHERE s.programme_id = p.id) AS students,
            (SELECT json_agg(json_build_object('id', sc.id, 'code', sc.code, 'name', sc.name, 'policyCode', sc.policy_code)) FROM schemes sc WHERE sc.programme_id = p.id) AS schemes
       FROM programmes p JOIN departments d ON d.id = p.department_id ORDER BY p.code`,
  )).rows);
}));
r.post('/programmes', requireRole('ADMIN'), ah(async (req, res) => {
  const b = parse(z.object({
    code: z.string().trim().min(2).toUpperCase(), name: z.string().trim().min(3), departmentId: z.number().int(),
    level: z.enum(['UG', 'PG', 'DIPLOMA', 'PHD']).default('UG'), durationSemesters: z.number().int().min(1).max(12), totalCredits: z.number().int().min(1),
    schemeCode: z.string().trim().min(2), policyCode: z.string().trim().min(2),
  }), req.body);
  const row = await tx(async (db) => {
    const { rows } = await db.query(
      `INSERT INTO programmes (code, name, department_id, level, duration_semesters, total_credits) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (code) DO NOTHING RETURNING *`,
      [b.code, b.name, b.departmentId, b.level, b.durationSemesters, b.totalCredits],
    );
    if (!rows.length) throw conflict('Programme code exists');
    await db.query('INSERT INTO schemes (code, name, programme_id, policy_code) VALUES ($1,$2,$3,$4) ON CONFLICT (code) DO NOTHING', [b.schemeCode, `${b.name} (${b.schemeCode})`, rows[0].id, b.policyCode]);
    await audit(db, { actor: req.user, entity: 'programme', entityId: rows[0].id, action: 'CREATED', after: b });
    return rows[0];
  });
  res.status(201).json(row);
}));

r.get('/courses', requireRole(...STAFF, 'FACULTY'), ah(async (req, res) => {
  res.json((await query(
    `SELECT c.*, sc.code AS scheme, u.full_name AS faculty,
            (SELECT json_agg(json_build_object('id', ac.id, 'code', ac.code, 'name', ac.name, 'maxMarks', ac.max_marks, 'minPassPct', ac.min_pass_pct,
                     'isExternal', ac.is_external, 'entryMode', ac.entry_mode) ORDER BY ac.sort_order) FROM assessment_components ac WHERE ac.course_id = c.id) AS components
       FROM courses c JOIN schemes sc ON sc.id = c.scheme_id LEFT JOIN users u ON u.id = c.faculty_id
      WHERE ($1::int IS NULL OR c.scheme_id = $1) ORDER BY c.semester_no, c.code`,
    [req.query.schemeId ? Number(req.query.schemeId) : null],
  )).rows);
}));

const componentSchema = z.object({
  code: z.string().trim().min(2).max(10).toUpperCase(), name: z.string().trim().min(2), maxMarks: z.number().positive(),
  minPassPct: z.number().min(0).max(100), isExternal: z.boolean(), entryMode: z.enum(['FACULTY', 'OSM']),
});
r.post('/courses', requireRole('ADMIN', 'COE'), ah(async (req, res) => {
  const b = parse(z.object({
    code: z.string().trim().min(3).toUpperCase(), title: z.string().trim().min(3), credits: z.number().min(0).max(30),
    courseType: z.enum(['THEORY', 'PRACTICAL', 'PROJECT', 'AUDIT']), category: z.string().default('CORE'),
    schemeId: z.number().int(), semesterNo: z.number().int().min(1).max(12), facultyId: z.number().int().nullable().optional(),
    questions: z.array(z.object({ q: z.string(), max: z.number().positive() })).default([]),
    components: z.array(componentSchema).min(1),
  }), req.body);
  const osm = b.components.find((c) => c.entryMode === 'OSM');
  if (osm && b.questions.length && Math.abs(b.questions.reduce((s, q) => s + q.max, 0) - osm.maxMarks) > 0.001) {
    throw badRequest('Sum of question marks must equal the OSM component maximum');
  }
  const row = await tx(async (db) => {
    const { rows } = await db.query(
      `INSERT INTO courses (code, title, credits, course_type, category, scheme_id, semester_no, faculty_id, paper_questions)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (code) DO NOTHING RETURNING *`,
      [b.code, b.title, b.credits, b.courseType, b.category, b.schemeId, b.semesterNo, b.facultyId || null, JSON.stringify(b.questions)],
    );
    if (!rows.length) throw conflict('Course code exists');
    for (const [i, c] of b.components.entries()) {
      await db.query(
        `INSERT INTO assessment_components (course_id, code, name, max_marks, min_pass_pct, is_external, entry_mode, sort_order) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [rows[0].id, c.code, c.name, c.maxMarks, c.minPassPct, c.isExternal, c.entryMode, i + 1],
      );
    }
    await audit(db, { actor: req.user, entity: 'course', entityId: rows[0].id, action: 'CREATED', after: b });
    return rows[0];
  });
  res.status(201).json(row);
}));

r.get('/students', requireRole(...STAFF, 'FACULTY'), ah(async (req, res) => {
  const { q } = req.query;
  res.json((await query(
    `SELECT s.id, s.prn, s.full_name, s.email, s.phone, s.current_semester, s.division, s.status, s.abc_id, p.code AS programme,
            (SELECT cgpa FROM semester_results sr WHERE sr.student_id = s.id AND sr.is_current AND sr.publish_status = 'PUBLISHED' ORDER BY semester_no DESC LIMIT 1) AS cgpa
       FROM students s JOIN programmes p ON p.id = s.programme_id
      WHERE ($1::text IS NULL OR s.prn ILIKE '%'||$1||'%' OR s.full_name ILIKE '%'||$1||'%') ORDER BY s.prn LIMIT 500`,
    [q || null],
  )).rows);
}));

// ---------------- Settings ----------------
r.get('/settings/university', requireRole('ADMIN', 'COE'), ah(async (_req, res) => {
  res.json((await query(`SELECT value FROM app_settings WHERE key = 'university'`)).rows[0]?.value || {});
}));
r.put('/settings/university', requireRole('ADMIN'), ah(async (req, res) => {
  const b = parse(z.object({ name: z.string().min(3), shortName: z.string().min(2), address: z.string().default(''), controllerName: z.string().min(3) }), req.body);
  await tx(async (db) => {
    const before = (await db.query(`SELECT value FROM app_settings WHERE key = 'university'`)).rows[0]?.value;
    await db.query(`INSERT INTO app_settings (key, value) VALUES ('university', $1) ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = now()`, [JSON.stringify(b)]);
    await audit(db, { actor: req.user, entity: 'app_settings', entityId: 'university', action: 'UPDATED', before, after: b });
  });
  res.json(b);
}));

export default r;
