import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { query } from '../db/pool.js';
import { ah, clientIp } from '../lib/http.js';
import { verifyDocument } from '../services/documents.js';

/** PUBLIC third-party verification (no login). Every check is logged and visible to the student. */
const r = Router();
r.use(rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false }));

r.get('/:docNo', ah(async (req, res) => {
  const docNo = String(req.params.docNo).trim().toUpperCase().slice(0, 40);
  const result = await verifyDocument({ query }, docNo);
  await query('INSERT INTO verification_logs (document_id, doc_no, result, ip, user_agent) VALUES ($1,$2,$3,$4,$5)', [
    result.documentId ?? null, docNo, result.status, clientIp(req), String(req.headers['user-agent'] || '').slice(0, 200),
  ]);
  if (result.holder?.prn) result.holder.prn = result.holder.prn.replace(/.(?=.{3})/g, (c, i) => (i < 4 ? c : '•')); // partial masking
  delete result.documentId;
  res.json(result);
}));

export default r;
