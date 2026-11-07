import pg from 'pg';
import { config } from '../config.js';

// numeric -> JS number, bigint -> JS number, date -> 'YYYY-MM-DD' string (no timezone shift)
pg.types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));
pg.types.setTypeParser(20, (v) => (v === null ? null : parseInt(v, 10)));
pg.types.setTypeParser(1082, (v) => v);

const { adminDatabase, ...connection } = config.db;

export const pool = new pg.Pool({ ...connection, max: 20, idleTimeoutMillis: 30000 });

pool.on('error', (err) => console.error('[db] idle client error:', err.message));

export const query = (text, params) => pool.query(text, params);

/** Run fn(client) inside a transaction. */
export async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
