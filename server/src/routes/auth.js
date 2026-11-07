import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query, tx } from '../db/pool.js';
import { ah, parse, HttpError, clientIp } from '../lib/http.js';
import { signToken, requireAuth } from '../lib/auth.js';
import { audit } from '../lib/audit.js';

const r = Router();
const MAX_FAILS = 5;
const LOCK_MINUTES = 15;

r.post('/login', ah(async (req, res) => {
  const { username, password } = parse(z.object({ username: z.string().trim().min(1), password: z.string().min(1) }), req.body);
  const { rows } = await query('SELECT * FROM users WHERE lower(username) = lower($1)', [username]);
  const user = rows[0];
  if (!user || !user.is_active) throw new HttpError(401, 'Invalid username or password');
  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    throw new HttpError(423, `Account locked after ${MAX_FAILS} failed attempts. Try again after ${new Date(user.locked_until).toLocaleTimeString('en-IN')}.`);
  }
  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) {
    const fails = user.failed_logins + 1;
    const lock = fails >= MAX_FAILS;
    await query(
      `UPDATE users SET failed_logins = $2, locked_until = CASE WHEN $3 THEN now() + make_interval(mins => $4) ELSE NULL END WHERE id = $1`,
      [user.id, lock ? 0 : fails, lock, LOCK_MINUTES],
    );
    throw new HttpError(401, 'Invalid username or password');
  }
  await tx(async (db) => {
    await db.query('UPDATE users SET failed_logins = 0, locked_until = NULL, last_login_at = now() WHERE id = $1', [user.id]);
    await audit(db, { actor: user, entity: 'user', entityId: user.id, action: 'LOGIN', ip: clientIp(req) });
  });
  res.json({ token: signToken(user), user: publicUser(user) });
}));

r.get('/me', requireAuth, ah(async (req, res) => {
  const { rows } = await query(
    `SELECT u.*, s.id AS student_id, s.prn, s.current_semester, p.name AS programme, d.name AS department
       FROM users u LEFT JOIN students s ON s.user_id = u.id LEFT JOIN programmes p ON p.id = s.programme_id
       LEFT JOIN departments d ON d.id = u.department_id WHERE u.id = $1`,
    [req.user.id],
  );
  const uni = (await query(`SELECT value FROM app_settings WHERE key = 'university'`)).rows[0]?.value;
  res.json({ user: publicUser(rows[0]), university: uni });
}));

r.post('/change-password', requireAuth, ah(async (req, res) => {
  const body = parse(z.object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(8, 'At least 8 characters').regex(/[A-Z]/, 'Needs an uppercase letter').regex(/[0-9]/, 'Needs a digit'),
  }), req.body);
  const { rows } = await query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
  if (!(await bcrypt.compare(body.currentPassword, rows[0].password_hash))) throw new HttpError(400, 'Current password is incorrect');
  const hash = await bcrypt.hash(body.newPassword, 10);
  await tx(async (db) => {
    await db.query('UPDATE users SET password_hash = $2 WHERE id = $1', [req.user.id, hash]);
    await audit(db, { actor: req.user, entity: 'user', entityId: req.user.id, action: 'PASSWORD_CHANGED', ip: clientIp(req) });
  });
  res.json({ ok: true });
}));

export function publicUser(u) {
  return {
    id: u.id, username: u.username, fullName: u.full_name, role: u.role, email: u.email, phone: u.phone,
    studentId: u.student_id ?? null, prn: u.prn ?? null, programme: u.programme ?? null, department: u.department ?? null,
    currentSemester: u.current_semester ?? null, lastLoginAt: u.last_login_at,
  };
}

export default r;
