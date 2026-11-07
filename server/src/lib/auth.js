import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { query } from '../db/pool.js';
import { HttpError, forbidden } from './http.js';

export function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role, username: user.username }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}

/** Verifies the bearer token and re-checks the account is still active (deactivation takes effect immediately). */
export async function requireAuth(req, _res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw new HttpError(401, 'Please sign in');
    let payload;
    try {
      payload = jwt.verify(token, config.jwtSecret);
    } catch {
      throw new HttpError(401, 'Session expired, please sign in again');
    }
    const { rows } = await query(
      `SELECT u.id, u.username, u.full_name, u.role, u.department_id, u.is_active, s.id AS student_id
         FROM users u LEFT JOIN students s ON s.user_id = u.id WHERE u.id = $1`,
      [payload.sub],
    );
    const user = rows[0];
    if (!user || !user.is_active) throw new HttpError(401, 'Account is disabled');
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export const requireRole = (...roles) => (req, _res, next) => {
  if (!req.user || !roles.includes(req.user.role)) return next(forbidden());
  return next();
};

/** For student routes: attaches { id, user } of the logged-in student. */
export function studentOf(req) {
  if (req.user.role !== 'STUDENT' || !req.user.student_id) throw forbidden('Student account required');
  return { id: req.user.student_id, user: req.user };
}
