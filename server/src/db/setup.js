/**
 * Automatic database setup — runs during `npm run build`, `npm run db:setup` and on every server start.
 *
 *  1. CREATE DATABASE if it does not exist (connects to DB_ADMIN_DATABASE, normally "postgres").
 *  2. Apply every pending migration in src/db/migrations (tracked in schema_migrations).
 *     Already-applied migrations are skipped, so each new build/deploy only adds what is new.
 *  3. Ensure secrets (JWT secret) and the document-signing key exist.
 *  4. Seed demo data — every insert is "insert if missing", existing rows are left untouched.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { config } from '../config.js';
import { pool } from './pool.js';
import { ensureSigningKey, sha256 } from '../lib/crypto.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.join(__dirname, 'migrations');
const LOCK_ID = 727_001; // advisory lock so two servers never migrate at the same time

function friendlyDbError(err) {
  if (/client password must be a string/i.test(err.message)) {
    return `DB_PASSWORD is empty. Open server/.env, set DB_PASSWORD=<your PostgreSQL password> and SAVE the file.`;
  }
  if (err.code === '28P01') return `PostgreSQL rejected the password for user "${config.db.user}". Set DB_PASSWORD in server/.env`;
  if (err.code === 'ECONNREFUSED') return `Cannot reach PostgreSQL at ${config.db.host}:${config.db.port}. Is the PostgreSQL service running?`;
  if (err.code === '3D000') return `Admin database "${config.db.adminDatabase}" does not exist. Set DB_ADMIN_DATABASE in server/.env`;
  if (err.code === '42501') return `User "${config.db.user}" is not allowed to create databases. Create "${config.db.database}" manually or use a superuser.`;
  return err.message;
}

export async function ensureDatabase(log = console.log) {
  const name = config.db.database;
  if (!/^[A-Za-z0-9_]+$/.test(name)) throw new Error(`Invalid DB_NAME "${name}" (letters, digits and _ only)`);
  const { adminDatabase, ...conn } = config.db;
  const admin = new pg.Client({ ...conn, database: adminDatabase });
  try {
    await admin.connect();
    const { rowCount } = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (rowCount === 0) {
      await admin.query(`CREATE DATABASE "${name}" ENCODING 'UTF8'`);
      log(`[db] created database "${name}"`);
    } else {
      log(`[db] database "${name}" already exists`);
    }
  } catch (err) {
    // 42P04 = database already exists (race between two processes) — fine.
    if (err.code !== '42P04') throw new Error(friendlyDbError(err));
  } finally {
    await admin.end().catch(() => {});
  }
}

export async function runMigrations(log = console.log) {
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_ID]);
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      version     TEXT PRIMARY KEY,
      name        TEXT NOT NULL,
      checksum    TEXT NOT NULL,
      applied_at  TIMESTAMPTZ NOT NULL DEFAULT now()
    )`);
    const applied = new Map((await client.query('SELECT version, checksum FROM schema_migrations')).rows.map((r) => [r.version, r.checksum]));
    const files = fs.readdirSync(MIGRATIONS_DIR).filter((f) => /^\d+_.+\.sql$/.test(f)).sort();
    let count = 0;
    for (const file of files) {
      const version = file.split('_')[0];
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
      const checksum = sha256(sql);
      if (applied.has(version)) {
        if (applied.get(version) !== checksum) {
          log(`[db] WARNING: migration ${file} changed after it was applied. Put schema changes in a NEW migration file instead.`);
        }
        continue;
      }
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (version, name, checksum) VALUES ($1, $2, $3)', [version, file, checksum]);
        await client.query('COMMIT');
        count += 1;
        log(`[db] applied migration ${file}`);
      } catch (err) {
        await client.query('ROLLBACK');
        throw new Error(`Migration ${file} failed: ${err.message}`);
      }
    }
    log(count ? `[db] ${count} migration(s) applied` : '[db] schema is up to date');
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_ID]).catch(() => {});
    client.release();
  }
}

export async function ensureSecrets(log = console.log) {
  if (!config.jwtSecret) {
    const { rows } = await pool.query(`SELECT value FROM app_settings WHERE key = 'jwt_secret'`);
    if (rows.length) {
      config.jwtSecret = rows[0].value;
    } else {
      const secret = crypto.randomBytes(48).toString('base64url');
      await pool.query(`INSERT INTO app_settings (key, value) VALUES ('jwt_secret', $1) ON CONFLICT (key) DO NOTHING`, [JSON.stringify(secret)]);
      config.jwtSecret = (await pool.query(`SELECT value FROM app_settings WHERE key = 'jwt_secret'`)).rows[0].value;
      log('[db] generated JWT secret (stored in app_settings)');
    }
  }
  await ensureSigningKey(pool, log);
}

export async function setupDatabase({ seed = config.seedDemo, log = console.log } = {}) {
  const started = Date.now();
  await ensureDatabase(log);
  try {
    await runMigrations(log);
  } catch (err) {
    throw new Error(friendlyDbError(err));
  }
  await ensureSecrets(log);
  if (seed) {
    const { seedDatabase } = await import('./seed.js');
    await seedDatabase(log);
  }
  log(`[db] setup finished in ${Date.now() - started} ms`);
}
