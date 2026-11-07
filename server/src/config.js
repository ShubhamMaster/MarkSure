import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const SERVER_ROOT = path.resolve(__dirname, '..');

dotenv.config({ path: path.join(SERVER_ROOT, '.env') });

const bool = (v, def) => (v === undefined || v === '' ? def : ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase()));

const port = Number(process.env.PORT || 5000);

export const config = {
  env: process.env.NODE_ENV || 'development',
  port,
  publicBaseUrl: (process.env.PUBLIC_BASE_URL || `http://localhost:${port}`).replace(/\/$/, ''),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'marksure',
    adminDatabase: process.env.DB_ADMIN_DATABASE || 'postgres',
    ssl: bool(process.env.DB_SSL, false) ? { rejectUnauthorized: false } : false,
  },
  jwtSecret: process.env.JWT_SECRET || '', // filled from DB at boot if empty
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  signingKeyDir: path.resolve(SERVER_ROOT, process.env.SIGNING_KEY_DIR || './keys'),
  autoMigrate: bool(process.env.AUTO_MIGRATE, true),
  seedDemo: bool(process.env.SEED_DEMO_DATA, true),
};
