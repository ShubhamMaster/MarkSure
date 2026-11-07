// Unit tests for the pure rule engine — run with `npm test` (no database needed).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_POLICY } from '../src/engine/defaultPolicy.js';
import { gradeFromPct, evaluateCourse, allocateGrace, computeStudent, computeSemester, decideRevaluation, refundEligible, relativeCutoffs } from '../src/engine/rules.js';
import { examinerBias, internalExternalGap } from '../src/engine/anomaly.js';
import { trainLogistic, predict, evaluateModel } from '../src/engine/risk.js';
import { ledgerHash } from '../src/lib/audit.js';
import { stableStringify } from '../src/lib/crypto.js';

const P = DEFAULT_POLICY;
const theory = (key, cia, ese, credits = 4) => ({
  key, credits,
  components: [
    { code: 'CIA', maxMarks: 40, minPassPct: 0, isExternal: false, marks: cia, isAbsent: cia === 'AB' },
    { code: 'ESE', maxMarks: 60, minPassPct: 40, isExternal: true, marks: ese === 'AB' ? null : ese, isAbsent: ese === 'AB' },
  ],
});

test('grade bands follow the policy scale', () => {
  assert.deepEqual(gradeFromPct(95, P.gradeScale), { grade: 'O', gp: 10 });
  assert.deepEqual(gradeFromPct(80, P.gradeScale), { grade: 'A+', gp: 9 });
  assert.deepEqual(gradeFromPct(40, P.gradeScale), { grade: 'P', gp: 4 });
  assert.deepEqual(gradeFromPct(39.99, P.gradeScale), { grade: 'F', gp: 0 });
});

test('component minimum is enforced even when total passes', () => {
  const ev = evaluateCourse(theory('c', 40, 20), P); // total 60 but ESE 20 < 24
  assert.equal(ev.status, 'FAIL');
  assert.equal(ev.graceNeeded, 4);
});

test('missing marks give RLE (result reserved), absent gives AB', () => {
  assert.equal(evaluateCourse(theory('c', 30, null), P).status, 'RLE');
  assert.equal(evaluateCourse(theory('c', 30, 'AB'), P).status, 'AB');
});

test('minimum-grace allocation clears the most courses within the semester budget', () => {
  const evals = [theory('a', 20, 22), theory('b', 20, 19), theory('c', 20, 23)].map((c) => ({ key: c.key, eval: evaluateCourse(c, P) }));
  // needs: a=2, b=5, c=1 ; maxCourses=2, budget=10 -> c (1) then a (2)
  const g = allocateGrace(evals, P.grace);
  assert.deepEqual([...g.entries()].sort(), [['a', 2], ['c', 1]]);
});

test('grace is never given above the per-course cap', () => {
  const evals = [theory('a', 20, 10)].map((c) => ({ key: c.key, eval: evaluateCourse(c, P) }));
  assert.equal(allocateGrace(evals, P.grace).size, 0);
});

test('SGPA worked example from the project plan = 8.07', () => {
  const courses = [[4, 9], [4, 8], [3, 7], [2, 10], [2, 6]].map(([credits, gp]) => ({ credits, gradePoint: gp, creditsEarned: credits, status: 'PASS', passed: true, grace: 0 }));
  const s = computeSemester(courses, P);
  assert.equal(s.sgpa, 8.07);
  assert.equal(s.resultStatus, 'PASS');
});

test('CGPA is credit-weighted across semesters; ATKT and FAIL thresholds', () => {
  const { semester } = computeStudent([theory('a', 30, 40), theory('b', 30, 40)], P, [{ sgpa: 6, credits: 8 }]);
  assert.equal(semester.sgpa, 8);
  assert.equal(semester.cgpa, 7);
  const atkt = computeStudent([theory('a', 0, 5), theory('b', 30, 40)], P).semester;
  assert.equal(atkt.resultStatus, 'ATKT');
  const fail = computeStudent([1, 2, 3, 4].map((i) => theory(`f${i}`, 0, 2)), P).semester;
  assert.equal(fail.resultStatus, 'FAIL');
});

test('relative grading cut-offs are mean + z·sd of passed students', () => {
  const pol = { ...P, grading: { ...P.grading, mode: 'RELATIVE' } };
  const pcts = Array.from({ length: 40 }, (_, i) => 45 + i);
  const c = relativeCutoffs(pcts, pol);
  assert.ok(c.mean > 60 && c.mean < 70);
  assert.equal(c.bands.at(-1).minPct, null);
  assert.equal(relativeCutoffs(pcts.slice(0, 10), pol), null); // too few students → absolute fallback
});

test('revaluation decision table (T1 = 10%, max = 60)', () => {
  const d = (original, r1, extra = {}) => decideRevaluation({ original, r1, max: 60, ...extra }, P);
  assert.equal(d(22, 26).decision, 'NO_CHANGE');          // 6.7% ≤ 10%
  assert.equal(d(22, 30).decision, 'INCREASED');          // 13.3% > 10%
  assert.equal(d(22, 30).finalMarks, 30);
  assert.equal(d(30, 22).decision, 'DECREASED');          // decrease allowed above threshold
  assert.equal(d(20, 35).outcome, 'NEEDS_THIRD');         // 25% > 20% senior referral
  assert.equal(d(20, 35, { r3: 31 }).finalMarks, 31);     // senior marks final
  const never = { ...P, revaluation: { ...P.revaluation, allowDecrease: 'NEVER' } };
  assert.equal(decideRevaluation({ original: 30, r1: 22, max: 60 }, never).decision, 'NO_CHANGE');
});

test('double revaluation: third examiner and average of two closest', () => {
  const dbl = { ...P, revaluation: { ...P.revaluation, mode: 'DOUBLE' } };
  assert.equal(decideRevaluation({ original: 20, r1: 30, max: 60 }, dbl).outcome, 'NEEDS_SECOND');
  assert.equal(decideRevaluation({ original: 20, r1: 30, r2: 45, max: 60 }, dbl).outcome, 'NEEDS_THIRD'); // 25% apart
  const out = decideRevaluation({ original: 20, r1: 30, r2: 45, r3: 32, max: 60 }, dbl);
  assert.equal(out.finalMarks, 31); // closest pair 30 & 32
});

test('refund rule', () => {
  assert.equal(refundEligible({ original: 20, finalMarks: 27, max: 60, statusChanged: false }, P), true);
  assert.equal(refundEligible({ original: 20, finalMarks: 22, max: 60, statusChanged: true }, P), true);
  assert.equal(refundEligible({ original: 20, finalMarks: 22, max: 60, statusChanged: false }, P), false);
});

test('examiner bias detection flags a lenient examiner', () => {
  const scripts = [];
  for (let i = 0; i < 20; i += 1) {
    scripts.push({ courseCode: 'X', examinerId: 1, examinerName: 'A', pct: 50 + ((i * 7) % 20) });
    scripts.push({ courseCode: 'X', examinerId: 2, examinerName: 'B', pct: 50 + ((i * 11) % 20) });
    scripts.push({ courseCode: 'X', examinerId: 3, examinerName: 'C', pct: 70 + ((i * 13) % 20) });
  }
  const { flags } = examinerBias(scripts, { examinerZThreshold: 3, minScriptsPerExaminer: 5 });
  assert.ok(flags.some((f) => f.entityRef === 'X/C' && f.message.includes('LENIENT')));
  assert.ok(!flags.some((f) => f.entityRef === 'X/A' && f.checkCode === 'EXAMINER_BIAS'));
});

test('internal/external gap detector', () => {
  const f = internalExternalGap([{ prn: 'P1', courseCode: 'X', internalPct: 95, externalPct: 10 }, { prn: 'P2', courseCode: 'X', internalPct: 70, externalPct: 60 }]);
  assert.equal(f.length, 1);
  assert.equal(f[0].entityRef, 'P1/X');
});

test('risk model learns that low attendance/internals raise risk', () => {
  const rows = [];
  for (let i = 0; i < 200; i += 1) {
    const att = 40 + (i % 60);
    const inn = 20 + ((i * 7) % 80);
    rows.push({ attendance: att, internalPct: inn, avgInternalPct: inn, label: att + inn < 110 ? 1 : 0 });
  }
  const m = trainLogistic(rows);
  assert.ok(predict(m, { attendance: 45, internalPct: 25, avgInternalPct: 25 }).probability > 0.7);
  assert.ok(predict(m, { attendance: 98, internalPct: 95, avgInternalPct: 95 }).probability < 0.3);
  assert.ok(evaluateModel(m, rows).f1 > 0.8);
});

test('audit hash changes if any field of an entry changes', () => {
  const row = { prev_hash: '0'.repeat(64), ts: '2026-01-01T00:00:00.000Z', actor_id: 1, entity: 'marks', entity_id: '5', action: 'UPDATE', before_data: { m: 1 }, after_data: { m: 2 }, reason: null };
  const h = ledgerHash(row);
  assert.notEqual(ledgerHash({ ...row, after_data: { m: 3 } }), h);
  assert.notEqual(ledgerHash({ ...row, prev_hash: '1'.repeat(64) }), h);
  assert.equal(ledgerHash({ ...row }), h);
});

test('stable stringify is key-order independent', () => {
  assert.equal(stableStringify({ b: 1, a: { d: 2, c: 3 } }), stableStringify({ a: { c: 3, d: 2 }, b: 1 }));
});
