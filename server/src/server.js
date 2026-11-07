import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { config, SERVER_ROOT } from './config.js';
import { setupDatabase, ensureSecrets } from './db/setup.js';
import { pool } from './db/pool.js';
import { requireAuth } from './lib/auth.js';
import { errorHandler } from './lib/http.js';
import authRoutes from './routes/auth.js';
import adminRoutes from './routes/admin.js';
import marksRoutes from './routes/marks.js';
import evaluationRoutes from './routes/evaluation.js';
import resultsRoutes from './routes/results.js';
import studentRoutes, { documentPdf } from './routes/student.js';
import staffServicesRoutes from './routes/staffServices.js';
import verifyRoutes from './routes/verify.js';
import policyRoutes from './routes/policies.js';
import analyticsRoutes from './routes/analytics.js';
import miscRoutes from './routes/misc.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"], imgSrc: ["'self'", 'data:', 'blob:'], styleSrc: ["'self'", "'unsafe-inline'"],
        scriptSrc: ["'self'"], connectSrc: ["'self'"], frameSrc: ["'self'", 'blob:'], objectSrc: ["'self'", 'blob:'],
      },
    },
  }));
  app.use(cors({ origin: config.clientOrigin, credentials: false }));
  app.use(compression());
  app.use(express.json({ limit: '1mb' }));
  if (config.env !== 'test') app.use(morgan('dev'));

  app.get('/api/health', async (_req, res) => {
    const db = await pool.query('SELECT 1').then(() => 'up').catch(() => 'down');
    res.json({ status: 'ok', db, time: new Date().toISOString() });
  });

  app.use('/api/auth/login', rateLimit({ windowMs: 15 * 60_000, limit: 30, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many login attempts, try again later' } }));
  app.use('/api/auth', authRoutes);
  app.use('/api/verify', verifyRoutes);
  app.use('/api/documents', documentPdf);

  const api = express.Router();
  api.use(requireAuth);
  api.use('/admin', adminRoutes);
  api.use('/marks', marksRoutes);
  api.use('/evaluation', evaluationRoutes);
  api.use('/results', resultsRoutes);
  api.use('/student', studentRoutes);
  api.use('/staff/services', staffServicesRoutes);
  api.use('/policies', policyRoutes);
  api.use('/analytics', analyticsRoutes);
  api.use('/', miscRoutes);
  app.use('/api', api);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'API route not found' }));

  // Serve the built React app (npm run build) with SPA fallback
  const dist = path.resolve(SERVER_ROOT, '../client/dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist, { maxAge: '1h', index: false }));
    app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  } else {
    app.get('/', (_req, res) => res.send('MarkSure API is running. Build the client with "npm run build" or run "npm run dev".'));
  }
  app.use(errorHandler);
  return app;
}

async function main() {
  try {
    if (config.autoMigrate) await setupDatabase();
    else await ensureSecrets();
  } catch (err) {
    console.error(`\n[startup] Database setup failed: ${err.message}\n`);
    process.exit(1);
  }
  const app = createApp();
  app.listen(config.port, () => {
    console.log(`\n  MarkSure server ready on http://localhost:${config.port}`);
    console.log(`  Database: ${config.db.user}@${config.db.host}:${config.db.port}/${config.db.database}\n`);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(SERVER_ROOT, 'src/server.js')) main();
