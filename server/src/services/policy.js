import { DEFAULT_POLICY } from '../engine/defaultPolicy.js';
import { notFound } from '../lib/http.js';

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

/** Deep-merge a stored policy over the defaults so older policies keep working when new keys are added. */
export function withDefaults(rules, defaults = DEFAULT_POLICY) {
  const out = { ...defaults };
  for (const [k, v] of Object.entries(rules || {})) {
    out[k] = isObj(v) && isObj(defaults[k]) ? withDefaults(v, defaults[k]) : v;
  }
  return out;
}

export async function getActivePolicy(db, code) {
  const { rows } = await db.query(
    `SELECT id, code, version, name, rules FROM policies WHERE code = $1 AND status = 'ACTIVE' ORDER BY version DESC LIMIT 1`,
    [code],
  );
  if (!rows.length) throw notFound(`No ACTIVE policy found for "${code}"`);
  return { ...rows[0], rules: withDefaults(rows[0].rules) };
}

export async function getSessionPolicy(db, sessionId) {
  const { rows } = await db.query(
    `SELECT sc.policy_code FROM exam_sessions es JOIN schemes sc ON sc.id = es.scheme_id WHERE es.id = $1`,
    [sessionId],
  );
  if (!rows.length) throw notFound('Exam session not found');
  return getActivePolicy(db, rows[0].policy_code);
}
