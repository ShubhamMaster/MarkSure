/**
 * Result processing, scrutiny, approval and publication (lifecycle phases 5–7).
 */
import { evaluateCourse, allocateGrace, finalizeCourse, computeSemester, relativeCutoffs } from '../engine/rules.js';
import { examinerBias, passRateShift, internalExternalGap, consistencyChecks } from '../engine/anomaly.js';
import { getSessionPolicy, withDefaults } from './policy.js';
import { audit } from '../lib/audit.js';
import { sha256, stableStringify } from '../lib/crypto.js';
import { badRequest, conflict, notFound, round2 } from '../lib/http.js';
import { notifyStudent } from '../lib/notify.js';
import { issueSemesterDocument } from './documents.js';

async function loadSession(db, sessionId) {
  const { rows } = await db.query('SELECT * FROM exam_sessions WHERE id = $1', [sessionId]);
  if (!rows.length) throw notFound('Exam session not found');
  return rows[0];
}

/** Load every enrolment + component (+ effective marks) for a session (optionally one student). */
async function loadMarks(db, sessionId, studentId = null) {
  const { rows } = await db.query(
    `SELECT e.id AS enrolment_id, e.student_id, e.course_id, e.attendance_pct,
            s.prn, s.full_name, c.code AS course_code, c.title AS course_title, c.credits,
            ac.id AS component_id, ac.code AS comp_code, ac.max_marks, ac.min_pass_pct, ac.is_external, ac.entry_mode,
            cm.marks, COALESCE(cm.is_absent, FALSE) AS is_absent, ms.state AS sheet_state
       FROM enrolments e
       JOIN students s ON s.id = e.student_id
       JOIN courses c ON c.id = e.course_id
       JOIN assessment_components ac ON ac.course_id = c.id
       LEFT JOIN component_marks cm ON cm.enrolment_id = e.id AND cm.component_id = ac.id
       LEFT JOIN marks_sheets ms ON ms.session_id = e.session_id AND ms.course_id = c.id AND ms.component_id = ac.id
      WHERE e.session_id = $1 AND ($2::int IS NULL OR e.student_id = $2)
      ORDER BY s.prn, c.code, ac.sort_order`,
    [sessionId, studentId],
  );
  const students = new Map();
  for (const r of rows) {
    if (!students.has(r.student_id)) students.set(r.student_id, { studentId: r.student_id, prn: r.prn, name: r.full_name, courses: new Map() });
    const st = students.get(r.student_id);
    if (!st.courses.has(r.enrolment_id)) {
      st.courses.set(r.enrolment_id, {
        key: r.enrolment_id, enrolmentId: r.enrolment_id, courseId: r.course_id, courseCode: r.course_code, courseTitle: r.course_title,
        credits: Number(r.credits), attendance: r.attendance_pct, components: [],
      });
    }
    // Faculty-entered marks count only after the sheet is LOCKED (HoD approved); OSM marks count once evaluated.
    const usable = r.entry_mode === 'OSM' || r.sheet_state === 'LOCKED';
    st.courses.get(r.enrolment_id).components.push({
      code: r.comp_code, maxMarks: Number(r.max_marks), minPassPct: Number(r.min_pass_pct), isExternal: r.is_external,
      marks: usable ? r.marks : null, isAbsent: usable ? r.is_absent : false,
    });
  }
  return [...students.values()].map((s) => ({ ...s, courses: [...s.courses.values()] }));
}

async function loadPriorSemesters(db, session, studentIds) {
  const { rows } = await db.query(
    `SELECT sr.student_id, sr.sgpa, sr.credits_registered
       FROM semester_results sr JOIN exam_sessions es ON es.id = sr.session_id
      WHERE sr.student_id = ANY($1) AND sr.is_current AND sr.publish_status = 'PUBLISHED'
        AND sr.session_id <> $2 AND es.start_date < $3
      ORDER BY es.start_date`,
    [studentIds, session.id, session.start_date],
  );
  const map = new Map();
  for (const r of rows) {
    if (!map.has(r.student_id)) map.set(r.student_id, []);
    map.get(r.student_id).push({ sgpa: r.sgpa, credits: Number(r.credits_registered) });
  }
  return map;
}

/** Pure computation for a whole cohort (also used by the policy simulator). */
export function computeCohort(students, policy, priorMap, fixedCutoffs = null) {
  // Pass 1: raw evaluation + grace per student
  const staged = students.map((st) => {
    const evals = st.courses.map((c) => ({ key: c.key, course: c, eval: evaluateCourse(c, policy) }));
    const grace = allocateGrace(evals, policy.grace);
    return { st, evals, grace };
  });
  // Pass 2: relative-grading cut-offs per course (ignored in ABSOLUTE mode)
  let cutoffs = fixedCutoffs;
  if (!cutoffs) {
    cutoffs = {};
    const byCourse = {};
    for (const s of staged) {
      for (const e of s.evals) {
        if (e.eval.status === 'RLE' || e.eval.status === 'AB') continue;
        const g = s.grace.get(e.key) || 0;
        if (e.eval.passed || g > 0) (byCourse[e.course.courseCode] ||= []).push(((e.eval.rawTotal + g) / e.eval.maxTotal) * 100);
      }
    }
    for (const [code, pcts] of Object.entries(byCourse)) {
      const c = relativeCutoffs(pcts, policy);
      if (c) cutoffs[code] = c;
    }
  }
  // Pass 3: finalise
  return {
    cutoffs,
    students: staged.map(({ st, evals, grace }) => {
      const courses = evals.map((e) => ({ ...e.course, result: finalizeCourse(e.eval, grace.get(e.key) || 0, policy, cutoffs[e.course.courseCode] || null) }));
      const semester = computeSemester(courses.map((c) => c.result), policy, priorMap.get(st.studentId) || []);
      return { ...st, courses, semester };
    }),
  };
}

async function storeResults(db, session, computed, policy, { publishStatus = 'DRAFT', changeReason = null } = {}) {
  const enrolmentIds = computed.flatMap((s) => s.courses.map((c) => c.enrolmentId));
  const studentIds = computed.map((s) => s.studentId);
  if (!studentIds.length) return;

  const courseRows = computed.flatMap((s) => s.courses.map((c) => ({
    enrolment_id: c.enrolmentId, internal: c.result.internal ?? null, external: c.result.external ?? null,
    raw_total: c.result.rawTotal ?? null, grace: c.result.grace || 0, final_total: c.result.finalTotal ?? null,
    max_total: c.result.maxTotal, percentage: c.result.percentage ?? null, grade: c.result.grade ?? null,
    grade_point: c.result.gradePoint ?? null, credits: c.credits, credits_earned: c.result.creditsEarned || 0,
    passed: !!c.result.passed, status: c.result.status,
    remarks: c.result.status === 'RLE' ? `Marks pending: ${(c.result.missing || []).join(', ')}` : (c.result.grace ? `Grace ${c.result.grace} (${policy.grace.symbol})` : null),
  })));
  await db.query('UPDATE course_results SET is_current = FALSE WHERE enrolment_id = ANY($1) AND is_current', [enrolmentIds]);
  await db.query(
    `INSERT INTO course_results (enrolment_id, version, is_current, internal, external, raw_total, grace, final_total, max_total,
                                 percentage, grade, grade_point, credits, credits_earned, passed, status, remarks)
     SELECT x.enrolment_id, COALESCE(v.maxv, 0) + 1, TRUE, x.internal, x.external, x.raw_total, x.grace, x.final_total, x.max_total,
            x.percentage, x.grade, x.grade_point, x.credits, x.credits_earned, x.passed, x.status, x.remarks
       FROM jsonb_to_recordset($1::jsonb) AS x(enrolment_id int, internal numeric, external numeric, raw_total numeric, grace numeric,
            final_total numeric, max_total numeric, percentage numeric, grade text, grade_point numeric, credits numeric,
            credits_earned numeric, passed boolean, status text, remarks text)
       LEFT JOIN (SELECT enrolment_id, MAX(version) AS maxv FROM course_results WHERE enrolment_id = ANY($2) GROUP BY enrolment_id) v
              ON v.enrolment_id = x.enrolment_id`,
    [JSON.stringify(courseRows), enrolmentIds],
  );

  const semRows = computed.map((s) => ({
    student_id: s.studentId, sgpa: s.semester.sgpa, cgpa: s.semester.cgpa, percentage: s.semester.percentage,
    credits_registered: s.semester.creditsRegistered, credits_earned: s.semester.creditsEarned, total_grace: s.semester.totalGrace,
    failed_courses: s.semester.failedCourses, result_status: s.semester.resultStatus, class_award: s.semester.classAward,
  }));
  await db.query('UPDATE semester_results SET is_current = FALSE WHERE session_id = $1 AND student_id = ANY($2) AND is_current', [session.id, studentIds]);
  await db.query(
    `INSERT INTO semester_results (session_id, student_id, semester_no, version, is_current, sgpa, cgpa, percentage, credits_registered,
                                   credits_earned, total_grace, failed_courses, result_status, class_award, publish_status,
                                   policy_code, policy_version, change_reason)
     SELECT $2, x.student_id, $3, COALESCE(v.maxv, 0) + 1, TRUE, x.sgpa, x.cgpa, x.percentage, x.credits_registered,
            x.credits_earned, x.total_grace, x.failed_courses, x.result_status, x.class_award, $4, $5, $6, $7
       FROM jsonb_to_recordset($1::jsonb) AS x(student_id int, sgpa numeric, cgpa numeric, percentage numeric, credits_registered numeric,
            credits_earned numeric, total_grace numeric, failed_courses int, result_status text, class_award text)
       LEFT JOIN (SELECT student_id, MAX(version) AS maxv FROM semester_results WHERE session_id = $2 AND student_id = ANY($8) GROUP BY student_id) v
              ON v.student_id = x.student_id`,
    [JSON.stringify(semRows), session.id, session.semester_no, publishStatus, policy.code, policy.version, changeReason, studentIds],
  );
}

/** Phase 5 — process a whole session. dryRun computes without saving (used by the policy simulator). */
export async function processSession(db, sessionId, actor, { dryRun = false, policyOverride = null } = {}) {
  const started = Date.now();
  const session = await loadSession(db, sessionId);
  if (session.status === 'PUBLISHED' && !dryRun) throw conflict('Results of this session are already published. Use revaluation to change individual results.');
  const active = await getSessionPolicy(db, sessionId);
  const policy = policyOverride ? { ...active, rules: withDefaults(policyOverride.rules), version: policyOverride.version ?? 'draft' } : active;
  const rules = { ...policy.rules, code: policy.code, version: policy.version };

  const students = await loadMarks(db, sessionId);
  if (!students.length) throw badRequest('No enrolments in this session');
  const priorMap = await loadPriorSemesters(db, session, students.map((s) => s.studentId));
  const { cutoffs, students: computed } = computeCohort(students, rules, priorMap);

  const summary = buildSummary(computed, cutoffs);
  if (dryRun) return { summary, computed, policy: { code: policy.code, version: policy.version } };

  await storeResults(db, session, computed, rules);
  const duration = Date.now() - started;
  const run = await db.query(
    `INSERT INTO processing_runs (session_id, run_by, policy_code, policy_version, summary, duration_ms) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [sessionId, actor?.id ?? null, policy.code, policy.version, JSON.stringify({ ...summary, cutoffs }), duration],
  );
  const flags = await runChecks(db, session, run.rows[0].id, rules);
  await db.query(`UPDATE exam_sessions SET status = 'PROCESSED' WHERE id = $1`, [sessionId]);
  await audit(db, {
    actor, entity: 'exam_session', entityId: sessionId, action: 'RESULTS_PROCESSED',
    after: { runId: run.rows[0].id, policy: `${policy.code} v${policy.version}`, ...summary.counts, snapshot: await snapshotHash(db, sessionId) },
  });
  return { runId: run.rows[0].id, durationMs: duration, summary, flags: flags.length };
}

function buildSummary(computed, cutoffs) {
  const counts = { students: computed.length, PASS: 0, ATKT: 0, FAIL: 0, RESERVED: 0, ABSENT: 0, graceApplied: 0 };
  const courseStats = {};
  for (const s of computed) {
    counts[s.semester.resultStatus] = (counts[s.semester.resultStatus] || 0) + 1;
    if (s.semester.totalGrace > 0) counts.graceApplied += 1;
    for (const c of s.courses) {
      const cs = (courseStats[c.courseCode] ||= { courseCode: c.courseCode, title: c.courseTitle, appeared: 0, passed: 0, reserved: 0, grades: {} });
      if (c.result.status === 'RLE') { cs.reserved += 1; continue; }
      cs.appeared += 1;
      if (c.result.passed) cs.passed += 1;
      cs.grades[c.result.grade] = (cs.grades[c.result.grade] || 0) + 1;
    }
  }
  const courses = Object.values(courseStats).map((c) => ({ ...c, passPct: c.appeared ? round2((c.passed / c.appeared) * 100) : null }));
  const sgpas = computed.map((s) => s.semester.sgpa).filter((x) => x !== null);
  return {
    counts,
    passPct: computed.length ? round2((counts.PASS / computed.length) * 100) : 0,
    avgSgpa: sgpas.length ? round2(sgpas.reduce((a, b) => a + b, 0) / sgpas.length) : null,
    courses,
    relativeGrading: Object.keys(cutoffs || {}).length > 0,
  };
}

/** Phase 6 — scrutiny. Writes anomaly_flags, carrying over earlier human resolutions for identical flags. */
export async function runChecks(db, session, runId, rules) {
  const sid = session.id;
  const scripts = (await db.query(
    `SELECT a.dummy_no, c.code AS course_code, a.examiner_id, u.full_name AS examiner_name, a.question_marks, a.total,
            cm.marks AS comp_marks, ac.max_marks
       FROM answer_scripts a
       JOIN enrolments e ON e.id = a.enrolment_id
       JOIN courses c ON c.id = e.course_id
       JOIN assessment_components ac ON ac.id = a.component_id
       LEFT JOIN users u ON u.id = a.examiner_id
       LEFT JOIN component_marks cm ON cm.enrolment_id = a.enrolment_id AND cm.component_id = a.component_id
      WHERE e.session_id = $1 AND a.total IS NOT NULL`,
    [sid],
  )).rows;
  const absentWithMarks = (await db.query(
    `SELECT s.prn, c.code AS course_code, ac.code AS component, cm.marks
       FROM component_marks cm JOIN enrolments e ON e.id = cm.enrolment_id JOIN students s ON s.id = e.student_id
       JOIN courses c ON c.id = e.course_id JOIN assessment_components ac ON ac.id = cm.component_id
      WHERE e.session_id = $1 AND cm.is_absent AND COALESCE(cm.marks, 0) > 0`,
    [sid],
  )).rows;
  const sgpaMismatches = (await db.query(
    `WITH rc AS (
       SELECT e.student_id, SUM(cr.credits * COALESCE(cr.grade_point, 0)) AS pts, SUM(cr.credits) AS cr,
              BOOL_OR(cr.status = 'RLE') AS pending
         FROM course_results cr JOIN enrolments e ON e.id = cr.enrolment_id
        WHERE e.session_id = $1 AND cr.is_current GROUP BY e.student_id)
     SELECT s.prn, sr.sgpa AS stored, ROUND(rc.pts / NULLIF(rc.cr, 0), 2) AS recomputed
       FROM semester_results sr JOIN rc ON rc.student_id = sr.student_id JOIN students s ON s.id = sr.student_id
      WHERE sr.session_id = $1 AND sr.is_current AND NOT rc.pending AND $2::boolean
        AND ABS(sr.sgpa - ROUND(rc.pts / NULLIF(rc.cr, 0), 2)) > 0.011`,
    [sid, rules.sgpa?.includeFailedCredits !== false],
  )).rows.map((r) => ({ ...r, diff: round2(r.stored - r.recomputed) }));
  const courseRows = (await db.query(
    `SELECT s.prn, c.code AS course_code, cr.status, cr.passed, cr.internal, cr.external,
            (SELECT SUM(max_marks) FROM assessment_components WHERE course_id = c.id AND NOT is_external) AS max_int,
            (SELECT SUM(max_marks) FROM assessment_components WHERE course_id = c.id AND is_external) AS max_ext
       FROM course_results cr JOIN enrolments e ON e.id = cr.enrolment_id JOIN students s ON s.id = e.student_id
       JOIN courses c ON c.id = e.course_id
      WHERE e.session_id = $1 AND cr.is_current`,
    [sid],
  )).rows;
  const history = (await db.query(
    `SELECT c.code AS course_code, es.id, ROUND(100.0 * AVG(CASE WHEN cr.passed THEN 1 ELSE 0 END), 2) AS pass_pct
       FROM course_results cr JOIN enrolments e ON e.id = cr.enrolment_id JOIN courses c ON c.id = e.course_id
       JOIN exam_sessions es ON es.id = e.session_id
      WHERE es.id <> $1 AND es.status = 'PUBLISHED' AND cr.is_current AND cr.status <> 'RLE'
        AND c.code IN (SELECT c2.code FROM enrolments e2 JOIN courses c2 ON c2.id = e2.course_id WHERE e2.session_id = $1)
      GROUP BY c.code, es.id`,
    [sid],
  )).rows.map((r) => ({ courseCode: r.course_code, passPct: Number(r.pass_pct) }));

  const byCourse = {};
  for (const r of courseRows) {
    if (r.status === 'RLE') continue;
    const c = (byCourse[r.course_code] ||= { courseCode: r.course_code, appeared: 0, passed: 0 });
    c.appeared += 1;
    if (r.passed) c.passed += 1;
  }
  const current = Object.values(byCourse).map((c) => ({ ...c, passPct: (c.passed / c.appeared) * 100 }));
  const a = rules.anomaly || {};
  const bias = examinerBias(scripts.map((s) => ({ courseCode: s.course_code, examinerId: s.examiner_id, examinerName: s.examiner_name || 'Unassigned', pct: (s.total / s.max_marks) * 100 })), a);
  const flags = [
    ...consistencyChecks({
      scripts: scripts.map((s) => ({
        dummyNo: s.dummy_no, courseCode: s.course_code,
        questionSum: s.question_marks ? round2(Object.values(s.question_marks).reduce((x, y) => x + Number(y || 0), 0)) : null,
        componentMarks: s.comp_marks,
      })),
      absentWithMarks, sgpaMismatches,
      pending: courseRows.filter((r) => r.status === 'RLE').map((r) => `${r.prn}/${r.course_code}`),
    }),
    ...bias.flags,
    ...passRateShift(current, history, a),
    ...internalExternalGap(courseRows.filter((r) => r.status !== 'RLE' && r.max_int && r.max_ext).map((r) => ({
      prn: r.prn, courseCode: r.course_code, internalPct: (r.internal / r.max_int) * 100, externalPct: (r.external / r.max_ext) * 100,
    })), a),
  ];

  const previous = (await db.query(
    `SELECT check_code, entity_ref, resolution, resolution_note, resolved_by, resolved_at FROM anomaly_flags WHERE session_id = $1 AND resolution IS NOT NULL`,
    [sid],
  )).rows;
  const prevMap = new Map(previous.map((p) => [`${p.check_code}|${p.entity_ref}`, p]));
  await db.query('DELETE FROM anomaly_flags WHERE session_id = $1', [sid]);
  for (const f of flags) {
    const prev = f.severity === 'BLOCKER' ? null : prevMap.get(`${f.checkCode}|${f.entityRef}`);
    await db.query(
      `INSERT INTO anomaly_flags (session_id, run_id, check_code, severity, entity, entity_ref, score, message, details,
                                  resolution, resolution_note, resolved_by, resolved_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [sid, runId, f.checkCode, f.severity, f.entity, f.entityRef, f.score, f.message, JSON.stringify(f.details ?? null),
        prev?.resolution ?? null, prev?.resolution_note ?? null, prev?.resolved_by ?? null, prev?.resolved_at ?? null],
    );
  }
  await db.query(`UPDATE processing_runs SET summary = summary || $2::jsonb WHERE id = $1`, [runId, JSON.stringify({ examinerStats: bias.stats })]);
  return flags;
}

export async function snapshotHash(db, sessionId) {
  const { rows } = await db.query(
    `SELECT sr.student_id, sr.version, sr.sgpa, sr.cgpa, sr.result_status,
            (SELECT json_agg(json_build_object('e', cr.enrolment_id, 'g', cr.grade, 't', cr.final_total) ORDER BY cr.enrolment_id)
               FROM course_results cr JOIN enrolments e ON e.id = cr.enrolment_id
              WHERE e.session_id = sr.session_id AND e.student_id = sr.student_id AND cr.is_current) AS courses
       FROM semester_results sr WHERE sr.session_id = $1 AND sr.is_current ORDER BY sr.student_id`,
    [sessionId],
  );
  return sha256(stableStringify(rows));
}

/** Phase 7a — CoE approval. Requires: no BLOCKER flags, every WARNING reviewed by a human. */
export async function approveSession(db, sessionId, actor, comment) {
  const session = await loadSession(db, sessionId);
  if (session.status !== 'PROCESSED') throw conflict(`Session must be PROCESSED to approve (current: ${session.status})`);
  const { rows } = await db.query(
    `SELECT severity, COUNT(*)::int AS n FROM anomaly_flags WHERE session_id = $1 AND resolution IS NULL AND severity IN ('BLOCKER','WARNING') GROUP BY severity`,
    [sessionId],
  );
  const open = Object.fromEntries(rows.map((r) => [r.severity, r.n]));
  if (open.BLOCKER) throw conflict(`${open.BLOCKER} BLOCKER issue(s) must be fixed and results re-processed before approval`);
  if (open.WARNING) throw conflict(`${open.WARNING} WARNING flag(s) still need review (mark each as Valid or fix the data)`);
  const hash = await snapshotHash(db, sessionId);
  await db.query(`UPDATE semester_results SET publish_status = 'APPROVED' WHERE session_id = $1 AND is_current`, [sessionId]);
  await db.query(`UPDATE exam_sessions SET status = 'APPROVED' WHERE id = $1`, [sessionId]);
  await db.query(`INSERT INTO approvals (session_id, action, actor_id, comment, snapshot_hash) VALUES ($1,'APPROVED',$2,$3,$4)`, [sessionId, actor?.id ?? null, comment || null, hash]);
  await audit(db, { actor, entity: 'exam_session', entityId: sessionId, action: 'RESULTS_APPROVED', after: { snapshotHash: hash, comment } });
  return { snapshotHash: hash };
}

/** Phase 7b — publish: verifies the snapshot did not change since approval, issues signed marksheets, notifies students. */
export async function publishSession(db, sessionId, actor) {
  const session = await loadSession(db, sessionId);
  if (session.status !== 'APPROVED') throw conflict(`Session must be APPROVED to publish (current: ${session.status})`);
  const approval = (await db.query(`SELECT snapshot_hash FROM approvals WHERE session_id = $1 AND action = 'APPROVED' ORDER BY id DESC LIMIT 1`, [sessionId])).rows[0];
  const hash = await snapshotHash(db, sessionId);
  if (!approval || approval.snapshot_hash !== hash) throw conflict('Results changed after approval (snapshot hash mismatch). Re-process and approve again.');

  const policy = await getSessionPolicy(db, sessionId);
  const w = policy.rules.services.windowDays;
  await db.query(
    `UPDATE exam_sessions SET status = 'PUBLISHED', published_at = now(),
            photocopy_window_end = COALESCE(photocopy_window_end, CURRENT_DATE + $2::int),
            revaluation_window_end = COALESCE(revaluation_window_end, CURRENT_DATE + $3::int)
      WHERE id = $1`,
    [sessionId, w.photocopy, w.revaluation],
  );
  const { rows } = await db.query(
    `UPDATE semester_results SET publish_status = 'PUBLISHED' WHERE session_id = $1 AND is_current RETURNING id, student_id, result_status`,
    [sessionId],
  );
  for (const r of rows) {
    if (r.result_status !== 'RESERVED') await issueSemesterDocument(db, r.id);
    await notifyStudent(db, r.student_id, `Result declared: ${session.name}`, `Your result status: ${r.result_status}. View and download your grade card.`, '/student/results');
  }
  await db.query(`INSERT INTO approvals (session_id, action, actor_id, snapshot_hash) VALUES ($1,'PUBLISHED',$2,$3)`, [sessionId, actor?.id ?? null, hash]);
  await audit(db, { actor, entity: 'exam_session', entityId: sessionId, action: 'RESULTS_PUBLISHED', after: { students: rows.length, snapshotHash: hash } });
  return { published: rows.length };
}

/**
 * Recompute ONE student's result after a post-publication change (revaluation), then cascade CGPA to later
 * sessions, re-issue versioned documents and supersede old ones.
 */
export async function recomputeStudent(db, sessionId, studentId, actor, reason) {
  const changed = [];
  const session = await loadSession(db, sessionId);
  const later = (await db.query(
    `SELECT DISTINCT es.* FROM exam_sessions es JOIN semester_results sr ON sr.session_id = es.id
      WHERE sr.student_id = $1 AND sr.is_current AND es.start_date >= $2 ORDER BY es.start_date`,
    [studentId, session.start_date],
  )).rows;
  for (const s of later) {
    const policy = await getSessionPolicy(db, s.id);
    const rules = { ...policy.rules, code: policy.code, version: policy.version };
    const prev = (await db.query(`SELECT * FROM semester_results WHERE session_id = $1 AND student_id = $2 AND is_current`, [s.id, studentId])).rows[0];
    const lastRun = (await db.query(`SELECT summary FROM processing_runs WHERE session_id = $1 ORDER BY id DESC LIMIT 1`, [s.id])).rows[0];
    const students = await loadMarks(db, s.id, studentId);
    const priorMap = await loadPriorSemesters(db, s, [studentId]);
    const { students: computed } = computeCohort(students, rules, priorMap, lastRun?.summary?.cutoffs || {});
    const publishStatus = prev?.publish_status || 'DRAFT';
    await storeResults(db, s, computed, rules, { publishStatus, changeReason: reason });
    const now = (await db.query(`SELECT * FROM semester_results WHERE session_id = $1 AND student_id = $2 AND is_current`, [s.id, studentId])).rows[0];
    if (publishStatus === 'PUBLISHED' && now.result_status !== 'RESERVED') await issueSemesterDocument(db, now.id);
    changed.push({ sessionId: s.id, before: prev && { sgpa: prev.sgpa, cgpa: prev.cgpa, status: prev.result_status }, after: { sgpa: now.sgpa, cgpa: now.cgpa, status: now.result_status } });
    await audit(db, { actor, entity: 'semester_result', entityId: now.id, action: 'RESULT_REVISED', before: prev && { version: prev.version, sgpa: prev.sgpa, cgpa: prev.cgpa, status: prev.result_status }, after: { version: now.version, sgpa: now.sgpa, cgpa: now.cgpa, status: now.result_status }, reason });
  }
  return changed;
}
