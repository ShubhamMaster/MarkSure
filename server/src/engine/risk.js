/**
 * Explainable early-warning model: L2-regularised logistic regression trained with gradient descent.
 * For a linear model with standardised features, the contribution of feature i is w_i * z_i, which is
 * exactly its SHAP value (relative to the training-set average) — so explanations are faithful.
 */
export const FEATURES = [
  { key: 'attendance', label: 'Attendance %' },
  { key: 'internalPct', label: 'Internal assessment %' },
  { key: 'avgInternalPct', label: 'Average internal % across courses' },
];

const sigmoid = (z) => 1 / (1 + Math.exp(-z));

export function trainLogistic(rows, { epochs = 800, lr = 0.1, l2 = 0.01 } = {}) {
  const X = rows.map((r) => FEATURES.map((f) => r[f.key] ?? 0));
  const y = rows.map((r) => r.label);
  const d = FEATURES.length;
  const means = Array.from({ length: d }, (_, j) => X.reduce((s, x) => s + x[j], 0) / X.length);
  const sds = Array.from({ length: d }, (_, j) => Math.sqrt(X.reduce((s, x) => s + (x[j] - means[j]) ** 2, 0) / X.length) || 1);
  const Z = X.map((x) => x.map((v, j) => (v - means[j]) / sds[j]));

  // Class weighting so the minority "at-risk" class is not ignored
  const pos = y.filter((v) => v === 1).length || 1;
  const neg = y.length - pos || 1;
  const wPos = y.length / (2 * pos);
  const wNeg = y.length / (2 * neg);

  let w = new Array(d).fill(0);
  let b = 0;
  for (let e = 0; e < epochs; e += 1) {
    const gw = new Array(d).fill(0);
    let gb = 0;
    for (let i = 0; i < Z.length; i += 1) {
      const p = sigmoid(Z[i].reduce((s, v, j) => s + v * w[j], b));
      const err = (p - y[i]) * (y[i] === 1 ? wPos : wNeg);
      for (let j = 0; j < d; j += 1) gw[j] += err * Z[i][j];
      gb += err;
    }
    w = w.map((wj, j) => wj - lr * (gw[j] / Z.length + l2 * wj));
    b -= lr * (gb / Z.length);
  }
  return { weights: w, bias: b, means, sds, features: FEATURES.map((f) => f.key), trainedOn: rows.length, positives: pos };
}

export function predict(model, row) {
  const z = model.features.map((k, j) => ((row[k] ?? model.means[j]) - model.means[j]) / model.sds[j]);
  const logit = z.reduce((s, v, j) => s + v * model.weights[j], model.bias);
  const probability = sigmoid(logit);
  const factors = model.features
    .map((k, j) => ({ feature: k, label: FEATURES[j].label, value: row[k], contribution: Math.round(z[j] * model.weights[j] * 1000) / 1000 }))
    .sort((a, b) => b.contribution - a.contribution);
  const band = probability >= 0.6 ? 'HIGH' : probability >= 0.35 ? 'MEDIUM' : 'LOW';
  return { probability, band, factors };
}

/** Hold-out evaluation metrics (accuracy, precision, recall, F1, ROC-AUC) — reported in the analytics page and paper. */
export function evaluateModel(model, rows) {
  let tp = 0; let fp = 0; let tn = 0; let fn = 0;
  const scored = rows.map((r) => ({ p: predict(model, r).probability, y: r.label }));
  for (const s of scored) {
    const yhat = s.p >= 0.5 ? 1 : 0;
    if (yhat === 1 && s.y === 1) tp += 1;
    else if (yhat === 1) fp += 1;
    else if (s.y === 1) fn += 1;
    else tn += 1;
  }
  const precision = tp + fp ? tp / (tp + fp) : 0;
  const recall = tp + fn ? tp / (tp + fn) : 0;
  const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
  // ROC-AUC via rank statistic
  const posS = scored.filter((s) => s.y === 1).map((s) => s.p);
  const negS = scored.filter((s) => s.y === 0).map((s) => s.p);
  let auc = null;
  if (posS.length && negS.length) {
    let wins = 0;
    for (const p of posS) for (const n of negS) wins += p > n ? 1 : p === n ? 0.5 : 0;
    auc = wins / (posS.length * negS.length);
  }
  const r3 = (x) => (x === null ? null : Math.round(x * 1000) / 1000);
  return { n: rows.length, tp, fp, tn, fn, accuracy: r3((tp + tn) / (rows.length || 1)), precision: r3(precision), recall: r3(recall), f1: r3(f1), auc: r3(auc) };
}

/** Deterministic split helper so metrics are reproducible. */
export function splitTrainTest(rows, testRatio = 0.25) {
  const train = [];
  const test = [];
  rows.forEach((r, i) => ((i % Math.round(1 / testRatio) === 0 ? test : train).push(r)));
  return { train, test };
}
