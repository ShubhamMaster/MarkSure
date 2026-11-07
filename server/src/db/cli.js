// `npm run db:setup` — create database, apply migrations, seed missing data, then exit.
import { setupDatabase } from './setup.js';
import { pool } from './pool.js';

try {
  await setupDatabase();
  await pool.end();
  process.exit(0);
} catch (err) {
  console.error(`\n[db] SETUP FAILED: ${err.message}\n`);
  await pool.end().catch(() => {});
  process.exit(1);
}
