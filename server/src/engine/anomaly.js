/**
 * Pre-publication scrutiny ("Knowledge-based Scrutiny").
 * Pure statistical checks over processed data — each returns flag objects:
 * { checkCode, severity, entity, entityRef, score, message, details }
 */
const mean = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1);
const sd = (a) => {
  const m = mean(a);
  return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length || 1));
};
const r = (x, d = 2) => Math.round(x * 10 ** d) / 10 ** d;

/**
 * Examiner leniency / strictness. Scripts are randomly allocated, so each examiner's mean should be close
 * to the course mean. z = (mean_e − mean_c) / (sd_c / √n_e).
 * scripts: [{ courseCode, examinerId, examinerName, pct }]
 */
export function examinerBias(scripts, { examinerZThreshold = 3, minScriptsPerExaminer = 5 } = {}) {
  const flags = [];
  const stats = [];
  const byCourse = groupBy(scripts, (s) => s.courseCode);
  for (const [courseCode, list] of Object.entries(byCourse)) {
    const all = list.map((s) => s.pct);
    const mc = mean(all);
    const sc = sd(all);
    const byExaminer = groupBy(list, (s) => s.examinerId);
    for (const [examinerId, own] of Object.entries(byExaminer)) {
      const vals = own.map((s) => s.pct);
      const n = vals.length;
      const me = mean(vals);
      const z = sc > 0 && n > 0 ? (me - mc) / (sc / Math.sqrt(n)) : 0;
      const spreadRatio = sc > 0 ? sd(vals) / sc : 1;
      const row = { courseCode, examinerId: Number(examinerId), examinerName: own[0].examinerName, n, meanPct: r(me), courseMeanPct: r(mc), z: r(z) };
      stats.push(row);
      if (n < minScriptsPerExaminer) continue;
      if (Math.abs(z) > examinerZThreshold) {
        flags.push({
          checkCode: 'EXAMINER_BIAS', severity: 'WARNING', entity: 'EXAMINER', entityRef: `${courseCode}/${own[0].examinerName}`, score: r(z, 3),
          message: `${own[0].examinerName} appears ${z > 0 ? 'LENIENT' : 'STRICT'} in ${courseCode}: mean ${r(me)}% vs course ${r(mc)}% (z = ${r(z)}, n = ${n})`,
          details: row,
        });
      }
      if (n >= minScriptsPerExaminer && spreadRatio < 0.2) {
        flags.push({
          checkCode: 'EXAMINER_LOW_SPREAD', severity: 'WARNING', entity: 'EXAMINER', entityRef: `${courseCode}/${own[0].examinerName}`, score: r(spreadRatio, 3),
          message: `${own[0].examinerName} gave almost identical marks to all scripts in ${courseCode} (spread ${r(spreadRatio * 100)}% of course spread)`,
          details: row,
        });
      }
    }
  }
  return { flags, stats };
}

/** Course pass-rate deviation vs history (same course in earlier sessions) or vs other courses in this session. */
export function passRateShift(current, history, { passRateDeviationPoints = 25 } = {}) {
  const flags = [];
  const sessionMean = mean(current.map((c) => c.passPct));
  for (const c of current) {
    const hist = history.filter((h) => h.courseCode === c.courseCode).map((h) => h.passPct);
    let ref;
    let basis;
    if (hist.length >= 2) {
      const m = mean(hist);
      const s = sd(hist) || 5;
      if (Math.abs(c.passPct - m) > 2 * s) { ref = m; basis = `history mean ${r(m)}% (±2σ)`; }
    } else if (hist.length === 1) {
      if (Math.abs(c.passPct - hist[0]) > passRateDeviationPoints) { ref = hist[0]; basis = `previous session ${r(hist[0])}%`; }
    } else if (Math.abs(c.passPct - sessionMean) > passRateDeviationPoints) {
      ref = sessionMean; basis = `session average ${r(sessionMean)}%`;
    }
    if (ref !== undefined) {
      flags.push({
        checkCode: 'PASS_RATE_SHIFT', severity: 'WARNING', entity: 'COURSE', entityRef: c.courseCode, score: r(c.passPct - ref),
        message: `Pass rate in ${c.courseCode} is ${r(c.passPct)}% compared with ${basis}`,
        details: { ...c, reference: r(ref) },
      });
    }
  }
  return flags;
}

/** Students with very high internal but very low external marks (possible inflated internals or entry error). */
export function internalExternalGap(rows, { gapInternalMinPct = 85, gapExternalMaxPct = 25 } = {}) {
  return rows
    .filter((x) => x.internalPct !== null && x.externalPct !== null && x.internalPct >= gapInternalMinPct && x.externalPct <= gapExternalMaxPct)
    .map((x) => ({
      checkCode: 'INTERNAL_EXTERNAL_GAP', severity: 'WARNING', entity: 'ENROLMENT', entityRef: `${x.prn}/${x.courseCode}`, score: r(x.internalPct - x.externalPct),
      message: `${x.prn} in ${x.courseCode}: internal ${r(x.internalPct)}% but external ${r(x.externalPct)}%`,
      details: x,
    }));
}

/** Hard consistency rules — any failure blocks publication. */
export function consistencyChecks({ scripts, absentWithMarks, sgpaMismatches, pending }) {
  const flags = [];
  for (const s of scripts) {
    if (s.questionSum !== null && s.componentMarks !== null && Math.abs(s.questionSum - s.componentMarks) > 0.001) {
      flags.push({
        checkCode: 'TOTAL_MISMATCH', severity: 'BLOCKER', entity: 'SCRIPT', entityRef: s.dummyNo, score: s.questionSum - s.componentMarks,
        message: `Script ${s.dummyNo} (${s.courseCode}): question-wise total ${s.questionSum} ≠ recorded ESE marks ${s.componentMarks}`,
        details: s,
      });
    }
  }
  for (const a of absentWithMarks) {
    flags.push({ checkCode: 'ABSENT_WITH_MARKS', severity: 'BLOCKER', entity: 'ENROLMENT', entityRef: `${a.prn}/${a.courseCode}`, score: a.marks, message: `${a.prn} marked absent in ${a.courseCode}/${a.component} but has ${a.marks} marks`, details: a });
  }
  for (const m of sgpaMismatches) {
    flags.push({ checkCode: 'SGPA_RECOMPUTE', severity: 'BLOCKER', entity: 'STUDENT', entityRef: m.prn, score: m.diff, message: `Independent SGPA recomputation for ${m.prn} differs (${m.stored} vs ${m.recomputed})`, details: m });
  }
  if (pending.length) {
    flags.push({
      checkCode: 'RESULT_RESERVED', severity: 'INFO', entity: 'SESSION', entityRef: `${pending.length} course result(s)`, score: pending.length,
      message: `${pending.length} course result(s) are RESERVED (RLE) because marks are missing — those students will see "Result Reserved"`,
      details: { sample: pending.slice(0, 20) },
    });
  }
  return flags;
}

function groupBy(list, keyFn) {
  return list.reduce((acc, x) => {
    const k = keyFn(x);
    (acc[k] ||= []).push(x);
    return acc;
  }, {});
}
