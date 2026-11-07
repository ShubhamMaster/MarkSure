/**
 * MarkSure rule engine — PURE functions (no database), fully unit-testable.
 * Every rule value comes from the policy JSON, nothing is hard-coded.
 */
const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
const halfMark = (x) => Math.round(x * 2) / 2;
const threshold = (pct, max) => Math.ceil((pct * max) / 100 - 1e-9);

export function gradeFromPct(pct, scale) {
  const sorted = [...scale].sort((a, b) => b.minPct - a.minPct);
  const band = sorted.find((g) => pct >= g.minPct) || sorted[sorted.length - 1];
  return { grade: band.grade, gp: band.gp };
}

/**
 * Step 1 — raw course evaluation (before grace).
 * components: [{ code, maxMarks, minPassPct, isExternal, marks (number|null), isAbsent }]
 */
export function evaluateCourse({ components, credits }, policy) {
  const missing = components.filter((c) => (c.marks === null || c.marks === undefined) && !c.isAbsent);
  const maxTotal = components.reduce((s, c) => s + c.maxMarks, 0);
  if (missing.length) {
    return { status: 'RLE', passed: false, missing: missing.map((c) => c.code), maxTotal, credits };
  }
  const absentExternal = components.some((c) => c.isAbsent && c.isExternal);
  const val = (c) => (c.isAbsent ? 0 : Number(c.marks));
  const internal = r2(components.filter((c) => !c.isExternal).reduce((s, c) => s + val(c), 0));
  const external = r2(components.filter((c) => c.isExternal).reduce((s, c) => s + val(c), 0));
  const rawTotal = r2(internal + external);

  const componentDeficits = components
    .map((c) => ({ code: c.code, need: Math.max(0, threshold(c.minPassPct, c.maxMarks) - val(c)) }))
    .filter((d) => d.need > 0);
  const totalNeed = Math.max(0, threshold(policy.passing.totalMinPct, maxTotal) - rawTotal);
  const passed = !absentExternal && componentDeficits.length === 0 && totalNeed === 0;

  // Grace is possible only if every failing component is grace-eligible and the student was present.
  const graceComponents = policy.grace?.components || [];
  const graceEligible = !passed && !absentExternal && componentDeficits.every((d) => graceComponents.includes(d.code));
  const graceNeeded = graceEligible ? r2(Math.max(componentDeficits.reduce((s, d) => s + d.need, 0), totalNeed)) : null;
  const graceTarget = graceEligible
    ? (componentDeficits[0]?.code || components.find((c) => graceComponents.includes(c.code))?.code || null)
    : null;

  return {
    status: absentExternal ? 'AB' : passed ? 'PASS' : 'FAIL',
    internal, external, rawTotal, maxTotal, credits, passed,
    componentDeficits, totalNeed, graceNeeded, graceTarget,
  };
}

/**
 * Step 2 — minimum-grace allocation (greedy, bounded by the ordinance).
 * Sorting deficits ascending maximises the number of courses cleared within the semester budget.
 * Returns Map(courseKey -> grace marks).
 */
export function allocateGrace(courseEvals, gracePolicy) {
  const result = new Map();
  if (!gracePolicy?.enabled) return result;
  const candidates = courseEvals
    .filter((c) => c.eval.status === 'FAIL' && c.eval.graceNeeded !== null && c.eval.graceNeeded > 0 && c.eval.graceNeeded <= gracePolicy.maxPerCourse)
    .sort((a, b) => a.eval.graceNeeded - b.eval.graceNeeded);
  const failedCount = courseEvals.filter((c) => c.eval.status === 'FAIL').length;
  let budget = gracePolicy.maxPerSemester;
  for (const c of candidates) {
    if (result.size >= gracePolicy.maxCourses) break;
    if (c.eval.graceNeeded <= budget) {
      result.set(c.key, c.eval.graceNeeded);
      budget -= c.eval.graceNeeded;
    }
  }
  if (gracePolicy.onlyIfAllFailuresCleared && result.size < failedCount) return new Map();
  return result;
}

/** Relative-grading cut-offs for one course (computed from passed students' percentages). */
export function relativeCutoffs(passedPercentages, policy) {
  const rel = policy.grading?.relative;
  if (policy.grading?.mode !== 'RELATIVE' || !rel || passedPercentages.length < rel.minClassSize) return null;
  const n = passedPercentages.length;
  const mean = passedPercentages.reduce((s, x) => s + x, 0) / n;
  const sd = Math.sqrt(passedPercentages.reduce((s, x) => s + (x - mean) ** 2, 0) / n);
  return { mean: r2(mean), sd: r2(sd), bands: rel.bands.map((b) => ({ grade: b.grade, minPct: b.z === null ? null : r2(mean + b.z * sd) })) };
}

/** Step 3 — final course result (after grace and grading). */
export function finalizeCourse(ev, grace, policy, cutoffs = null) {
  if (ev.status === 'RLE') {
    return { ...ev, grace: 0, finalTotal: null, percentage: null, grade: null, gradePoint: null, creditsEarned: 0, passed: false };
  }
  const finalTotal = r2(ev.rawTotal + (grace || 0));
  const percentage = r2((finalTotal / ev.maxTotal) * 100);
  const passed = ev.passed || (grace > 0 && ev.status === 'FAIL');
  let grade;
  let gp;
  if (ev.status === 'AB') {
    grade = 'Ab'; gp = 0;
  } else if (!passed) {
    grade = 'F'; gp = 0;
  } else if (cutoffs) {
    const band = cutoffs.bands.find((b) => b.minPct === null || percentage >= b.minPct);
    grade = band.grade;
    gp = policy.gradeScale.find((g) => g.grade === grade)?.gp ?? 0;
  } else {
    ({ grade, gp } = gradeFromPct(percentage, policy.gradeScale));
    if (gp === 0) ({ grade, gp } = { grade: 'P', gp: policy.gradeScale.find((g) => g.grade === 'P')?.gp ?? 4 }); // passed via grace
  }
  return {
    ...ev,
    grace: grace || 0,
    finalTotal, percentage, grade, gradePoint: gp, passed,
    status: ev.status === 'AB' ? 'AB' : passed ? 'PASS' : 'FAIL',
    creditsEarned: passed ? ev.credits : 0,
  };
}

/** Step 4 — semester aggregation: SGPA, CGPA, status, class. priorSemesters: [{ sgpa, credits }] */
export function computeSemester(courses, policy, priorSemesters = []) {
  const creditsRegistered = r2(courses.reduce((s, c) => s + c.credits, 0));
  const creditsEarned = r2(courses.reduce((s, c) => s + (c.creditsEarned || 0), 0));
  const totalGrace = r2(courses.reduce((s, c) => s + (c.grace || 0), 0));
  const failed = courses.filter((c) => c.status === 'FAIL' || c.status === 'AB').length;
  const pending = courses.filter((c) => c.status === 'RLE').length;
  const allAbsent = courses.length > 0 && courses.every((c) => c.status === 'AB');

  if (pending) {
    return { sgpa: null, cgpa: null, percentage: null, creditsRegistered, creditsEarned, totalGrace, failedCourses: failed, resultStatus: 'RESERVED', classAward: null };
  }
  const denom = policy.sgpa?.includeFailedCredits === false
    ? courses.filter((c) => c.passed).reduce((s, c) => s + c.credits, 0)
    : creditsRegistered;
  const points = courses.reduce((s, c) => s + c.credits * (c.gradePoint || 0), 0);
  const sgpa = denom > 0 ? r2(points / denom) : 0;

  const all = [...priorSemesters.filter((p) => p.sgpa !== null && p.sgpa !== undefined), { sgpa, credits: creditsRegistered }];
  const cr = all.reduce((s, p) => s + p.credits, 0);
  const cgpa = cr > 0 ? r2(all.reduce((s, p) => s + p.sgpa * p.credits, 0) / cr) : 0;
  const percentage = r2(Math.min(100, cgpa * (policy.percentage?.multiplier ?? 10) + (policy.percentage?.offset ?? 0)));

  let resultStatus;
  if (allAbsent) resultStatus = 'ABSENT';
  else if (failed === 0) resultStatus = 'PASS';
  else if (failed <= (policy.atkt?.maxFailedCourses ?? 0)) resultStatus = 'ATKT';
  else resultStatus = 'FAIL';

  const classAward = resultStatus === 'PASS'
    ? ([...(policy.classAward || [])].sort((a, b) => b.minCgpa - a.minCgpa).find((c) => cgpa >= c.minCgpa)?.name ?? null)
    : null;

  return { sgpa, cgpa, percentage, creditsRegistered, creditsEarned, totalGrace, failedCourses: failed, resultStatus, classAward };
}

/** Convenience: run steps 1–4 for one student (used by tests and the policy simulator). */
export function computeStudent(courseInputs, policy, priorSemesters = [], cutoffsByCourse = {}) {
  const evals = courseInputs.map((c) => ({ key: c.key, input: c, eval: evaluateCourse(c, policy) }));
  const grace = allocateGrace(evals, policy.grace);
  const courses = evals.map((e) => ({ key: e.key, ...finalizeCourse(e.eval, grace.get(e.key) || 0, policy, cutoffsByCourse[e.key] || null) }));
  return { courses, semester: computeSemester(courses, policy, priorSemesters) };
}

/**
 * Revaluation decision rule (configurable). Encodes the published rules of several universities
 * as parameters: acceptance threshold, third examiner, senior referral, decrease policy, refund.
 */
export function decideRevaluation({ original, r1, r2: second = null, r3 = null, max }, policy) {
  const p = policy.revaluation;
  const pct = (x) => (Math.abs(x) / max) * 100;
  let candidate;
  let basis;

  if (p.mode === 'DOUBLE' && (second === null || second === undefined)) {
    return { outcome: 'NEEDS_SECOND' };
  }
  if (r3 !== null && r3 !== undefined) {
    const vals = [r1, second, r3].filter((v) => v !== null && v !== undefined);
    if (vals.length === 2) {
      candidate = r3; basis = 'Senior / third examiner marks are final';
    } else {
      const pairs = [[vals[0], vals[1]], [vals[0], vals[2]], [vals[1], vals[2]]].sort((a, b) => Math.abs(a[0] - a[1]) - Math.abs(b[0] - b[1]));
      candidate = (pairs[0][0] + pairs[0][1]) / 2; basis = 'Average of the two closest valuations';
    }
  } else if (p.mode === 'DOUBLE') {
    if (pct(r1 - second) > p.thirdExaminerIfRevaluersDifferPct) {
      return { outcome: 'NEEDS_THIRD', reason: `Revaluers differ by ${r2(pct(r1 - second))}% of max (> ${p.thirdExaminerIfRevaluersDifferPct}%)` };
    }
    candidate = (r1 + second) / 2; basis = 'Average of two revaluers';
  } else {
    if (r1 - original > 0 && pct(r1 - original) > p.seniorReferralIfIncreasePct) {
      return { outcome: 'NEEDS_THIRD', reason: `Increase of ${r2(pct(r1 - original))}% of max exceeds ${p.seniorReferralIfIncreasePct}% — senior examiner referral` };
    }
    candidate = r1; basis = 'Revaluer marks';
  }

  candidate = halfMark(candidate);
  const delta = candidate - original;
  const changePct = r2(pct(delta));
  if (changePct <= p.acceptIfChangePctOfMaxGreaterThan) {
    return { outcome: 'DECIDED', decision: 'NO_CHANGE', finalMarks: original, candidate, changePct, basis: `${basis}; change ${changePct}% ≤ ${p.acceptIfChangePctOfMaxGreaterThan}% threshold, original marks retained` };
  }
  if (delta < 0 && p.allowDecrease === 'NEVER') {
    return { outcome: 'DECIDED', decision: 'NO_CHANGE', finalMarks: original, candidate, changePct, basis: `${basis}; decrease not allowed by policy` };
  }
  return {
    outcome: 'DECIDED',
    decision: delta > 0 ? 'INCREASED' : 'DECREASED',
    finalMarks: candidate,
    candidate,
    changePct,
    basis: `${basis}; change ${changePct}% > ${p.acceptIfChangePctOfMaxGreaterThan}% threshold, revised marks accepted`,
  };
}

export function refundEligible({ original, finalMarks, max, statusChanged }, policy) {
  const rf = policy.revaluation.refund;
  const changePct = (Math.abs(finalMarks - original) / max) * 100;
  return changePct >= rf.fullIfChangePctOfMax || (rf.fullIfStatusChange && statusChanged);
}
