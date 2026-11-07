/** In-app notifications. (Email/SMS adapters can be plugged in here later.) */
export async function notify(db, userId, title, body = null, link = null) {
  if (!userId) return;
  await db.query('INSERT INTO notifications (user_id, title, body, link) VALUES ($1,$2,$3,$4)', [userId, title, body, link]);
}

export async function notifyStudent(db, studentId, title, body = null, link = null) {
  const { rows } = await db.query('SELECT user_id FROM students WHERE id = $1', [studentId]);
  if (rows[0]?.user_id) await notify(db, rows[0].user_id, title, body, link);
}

export async function notifyRole(db, role, title, body = null, link = null) {
  await db.query(
    `INSERT INTO notifications (user_id, title, body, link)
     SELECT id, $2, $3, $4 FROM users WHERE role = $1 AND is_active`,
    [role, title, body, link],
  );
}
