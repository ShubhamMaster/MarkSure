import { sha256, stableStringify, toPlainJson } from './crypto.js';

const GENESIS = '0'.repeat(64);
const LEDGER_LOCK = 727_002;

export function ledgerHash(row) {
  return sha256(
    [
      row.prev_hash,
      new Date(row.ts).toISOString(),
      row.actor_id ?? '',
      row.entity,
      row.entity_id ?? '',
      row.action,
      stableStringify(row.before_data ?? null),
      stableStringify(row.after_data ?? null),
      row.reason ?? '',
    ].join('|'),
  );
}

/**
 * Append an entry to the hash-chained audit ledger.
 * Must be called with a client that is inside a transaction (the advisory lock is transaction-scoped),
 * so the ledger entry commits or rolls back together with the change it describes.
 */
export async function audit(client, { actor, entity, entityId, action, before = null, after = null, reason = null, ip = null }) {
  await client.query('SELECT pg_advisory_xact_lock($1)', [LEDGER_LOCK]);
  const last = await client.query('SELECT hash FROM audit_ledger ORDER BY id DESC LIMIT 1');
  const row = {
    ts: new Date(),
    actor_id: actor?.id ?? null,
    actor_role: actor?.role ?? 'SYSTEM',
    entity,
    entity_id: entityId == null ? null : String(entityId),
    action,
    before_data: toPlainJson(before),
    after_data: toPlainJson(after),
    reason,
    ip,
    prev_hash: last.rows[0]?.hash ?? GENESIS,
  };
  row.hash = ledgerHash(row);
  await client.query(
    `INSERT INTO audit_ledger (ts, actor_id, actor_role, entity, entity_id, action, before_data, after_data, reason, ip, prev_hash, hash)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [row.ts, row.actor_id, row.actor_role, row.entity, row.entity_id, row.action,
      row.before_data === null ? null : JSON.stringify(row.before_data),
      row.after_data === null ? null : JSON.stringify(row.after_data),
      row.reason, row.ip, row.prev_hash, row.hash],
  );
  return row.hash;
}

/** Walk the whole chain and report the first entry whose hash or link is broken. */
export async function verifyLedger(db) {
  const started = Date.now();
  const { rows } = await db.query('SELECT * FROM audit_ledger ORDER BY id ASC');
  let prev = GENESIS;
  for (const r of rows) {
    if (r.prev_hash !== prev) {
      return { ok: false, checked: rows.length, brokenAtId: r.id, problem: 'prev_hash does not link to the previous entry', ms: Date.now() - started };
    }
    if (ledgerHash(r) !== r.hash) {
      return { ok: false, checked: rows.length, brokenAtId: r.id, problem: 'entry content was modified (hash mismatch)', ms: Date.now() - started };
    }
    prev = r.hash;
  }
  return { ok: true, checked: rows.length, headHash: prev, ms: Date.now() - started };
}
