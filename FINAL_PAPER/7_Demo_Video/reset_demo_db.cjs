// Drops the throw-away demo database used by make_demo.py (default: marksure_video_demo_tmp).
// Usage: node reset_demo_db.cjs [dbname]   (uses DB_HOST/DB_PORT/DB_USER/DB_PASSWORD from the project's server/.env)
const path = require('path');
const root = process.env.MARKSURE_SERVER || 'E:/Final Year Projects/Lokesh Patil/server';
const { createRequire } = require('module');
const req = createRequire(path.join(root, 'package.json'));
req('dotenv').config({ path: path.join(root, '.env') });
const { Client } = req('pg');
const db = process.argv[2] || 'marksure_video_demo_tmp';
if (!/^marksure_[a-z0-9_]*tmp$/.test(db)) { console.error('refusing to drop', db); process.exit(1); }
(async () => {
  const c = new Client({ host: process.env.DB_HOST, port: +process.env.DB_PORT, user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: 'postgres' });
  await c.connect();
  await c.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1', [db]);
  await c.query(`DROP DATABASE IF EXISTS "${db}"`);
  console.log('dropped', db);
  await c.end();
})().catch((e) => { console.error(e.message); process.exit(1); });
