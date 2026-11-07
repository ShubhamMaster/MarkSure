import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';

/** Deterministic JSON: object keys sorted recursively. Used for every hash so the same data always hashes the same. */
export function stableStringify(value) {
  if (value === null || value === undefined) return 'null';
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (typeof value === 'object') {
    return `{${Object.keys(value)
      .filter((k) => value[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

/** Round-trip through JSON so what we hash is exactly what PostgreSQL JSONB will return. */
export const toPlainJson = (v) => (v === undefined || v === null ? null : JSON.parse(JSON.stringify(v)));

export const sha256 = (input) => crypto.createHash('sha256').update(input).digest('hex');

export const randomCode = (bytes = 4) => crypto.randomBytes(bytes).toString('hex').toUpperCase();

// ---------------------------------------------------------------------------
// Ed25519 document-signing key. The PRIVATE key lives only on disk (SIGNING_KEY_DIR),
// never in the database, so a database administrator cannot forge marksheets.
// The PUBLIC key is stored in signing_keys so old documents stay verifiable.
// ---------------------------------------------------------------------------
let activeKey = null; // { kid, privateKey, publicKeyPem }
const publicKeyCache = new Map();

export async function ensureSigningKey(db, log = console.log) {
  const dir = config.signingKeyDir;
  fs.mkdirSync(dir, { recursive: true });
  const privPath = path.join(dir, 'signing-ed25519.pem');
  const kidPath = path.join(dir, 'signing-ed25519.kid');

  if (!fs.existsSync(privPath) || !fs.existsSync(kidPath)) {
    const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
    const kid = `K${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${randomCode(3)}`;
    fs.writeFileSync(privPath, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
    fs.writeFileSync(kidPath, kid);
    log(`[keys] generated new Ed25519 signing key ${kid} in ${dir}`);
  }
  const privatePem = fs.readFileSync(privPath, 'utf8');
  const kid = fs.readFileSync(kidPath, 'utf8').trim();
  const privateKey = crypto.createPrivateKey(privatePem);
  const publicKeyPem = crypto.createPublicKey(privateKey).export({ type: 'spki', format: 'pem' });

  await db.query(`UPDATE signing_keys SET active = FALSE WHERE kid <> $1 AND active`, [kid]);
  await db.query(
    `INSERT INTO signing_keys (kid, public_key, active) VALUES ($1, $2, TRUE)
     ON CONFLICT (kid) DO UPDATE SET active = TRUE`,
    [kid, publicKeyPem],
  );
  activeKey = { kid, privateKey, publicKeyPem };
  return activeKey;
}

export function signHash(hashHex) {
  if (!activeKey) throw new Error('Signing key not loaded');
  const signature = crypto.sign(null, Buffer.from(hashHex, 'hex'), activeKey.privateKey).toString('base64url');
  return { signature, kid: activeKey.kid };
}

export async function verifySignature(db, kid, hashHex, signature) {
  let pem = publicKeyCache.get(kid);
  if (!pem) {
    const { rows } = await db.query('SELECT public_key FROM signing_keys WHERE kid = $1', [kid]);
    if (!rows.length) return false;
    pem = rows[0].public_key;
    publicKeyCache.set(kid, pem);
  }
  try {
    return crypto.verify(null, Buffer.from(hashHex, 'hex'), crypto.createPublicKey(pem), Buffer.from(signature, 'base64url'));
  } catch {
    return false;
  }
}
