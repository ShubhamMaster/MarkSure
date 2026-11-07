import { query, tx } from '../db/pool.js';
import { trainLogistic, predict, evaluateModel, splitTrainTest } from '../engine/risk.js';
import { audit } from '../lib/audit.js';
import { badRequest } from '../lib/http.js';

const featureSql = (where) => `
  WITH internal AS (
    SELECT e.id AS enrolment_id, e.session_id, e.student_id, e.attendance_pct,
           100.0 * SUM(cm.marks) FILTER (WHERE NOT ac.is_external) / NULLIF(SUM(ac.max_marks) FILTER (WHERE NOT ac.is_external), 0) AS internal_pct
      FROM enrolments e JOIN assessment_components ac ON ac.course_id = e.course_id
      LEFT JOIN component_marks cm ON cm.enrolment_id = e.id AND cm.component_id = ac.id
     GROUP BY e.id)
  SELECT i.enrolment_id, i.attendance_pct::float AS attendance, i.internal_pct::float AS "internalPct",
         AVG(i.internal_pct) OVER (PARTITION BY i.session_id, i.student_id)::float AS "avgInternalPct",
         cr.passed
    FROM internal i JOIN exam_sessions es ON es.id = i.session_id
    LEFT JOIN course_results cr ON cr.enrolment_id = i.enrolment_id AND cr.is_current
   WHERE ${where}`;

/**
 * Early-warning model: train on PUBLISHED sessions (label = course failed), evaluate on a hold-out split,
 * then score the given (unpublished) session using only data available before the end-semester exam.
 */
export async function runRiskModel(sessionId, actor) {
  const history = (await query(featureSql(`es.status = 'PUBLISHED' AND cr.status NOT IN ('RLE','AB') AND i.internal_pct IS NOT NULL AND i.attendance_pct IS NOT NULL`))).rows
    .map((x) => ({ ...x, label: x.passed ? 0 : 1 }));
  if (history.length < 30) throw badRequest('Not enough published history to train the model (need at least 30 course results)');
  if (!history.some((h) => h.label === 1)) throw badRequest('History has no failed courses — cannot learn risk');
  const { train, test } = splitTrainTest(history);
  const metrics = evaluateModel(trainLogistic(train), test);
  const model = trainLogistic(history);
  const current = (await query(featureSql(`es.id = $1 AND i.internal_pct IS NOT NULL AND i.attendance_pct IS NOT NULL`), [sessionId])).rows;
  const version = `logreg-${new Date().toISOString().slice(0, 10)}-n${history.length}`;
  await tx(async (db) => {
    for (const row of current) {
      const p = predict(model, row);
      await db.query(
        `INSERT INTO risk_predictions (session_id, enrolment_id, probability, risk_band, factors, model_version) VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (enrolment_id) DO UPDATE SET probability = $3, risk_band = $4, factors = $5, model_version = $6, created_at = now()`,
        [sessionId, row.enrolment_id, p.probability.toFixed(4), p.band, JSON.stringify(p.factors), version],
      );
    }
    const info = { version, metrics, weights: model.weights.map((w) => Math.round(w * 1000) / 1000), features: model.features, trainedOn: history.length, positives: model.positives, testSize: test.length };
    await db.query(`INSERT INTO app_settings (key, value) VALUES ('risk_model', $1) ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = now()`, [JSON.stringify(info)]);
    await audit(db, { actor, entity: 'risk_model', entityId: version, action: 'TRAINED_AND_SCORED', after: { metrics, scored: current.length } });
  });
  return { version, metrics, scored: current.length };
}
