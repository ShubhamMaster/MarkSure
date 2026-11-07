/**
 * Post-Result Services ("Unified Revaluation"): PHOTOCOPY, RETOTAL, REVALUATION, QUESTION_REVAL.
 * State machine — request: PAYMENT_PENDING → SUBMITTED → IN_PROGRESS → COMPLETED (or CANCELLED)
 *                 item:    PENDING → COPY_ISSUED | ASSIGNED → (THIRD_EXAMINER) → DECIDED
 */
import { decideRevaluation, refundEligible } from '../engine/rules.js';
import { getSessionPolicy } from './policy.js';
import { recomputeStudent } from './results.js';
import { audit } from '../lib/audit.js';
import { notify, notifyStudent } from '../lib/notify.js';
import { badRequest, conflict, forbidden, notFound, round2 } from '../lib/http.js';
import { randomCode } from '../lib/crypto.js';

export const SERVICE_TYPES = {
  PHOTOCOPY: { label: 'Scan copy of answer book', window: 'photocopy' },
  RETOTAL: { label: 'Re-totalling / verification', window: 'photocopy' },
  REVALUATION: { label: 'Full revaluation', window: 'revaluation' },
  QUESTION_REVAL: { label: 'Question-level revaluation', window: 'revaluation' },
};

const ACTIVE_ITEM_STATES = ['PENDING', 'COPY_ISSUED', 'ASSIGNED', 'THIRD_EXAMINER', 'DECIDED'];

function addWorkingDays(date, days) {
  const d = new Date(date);
  let left = days;
  while (left > 0) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0 && d.getDay() !== 6) left -= 1;
  }
  return d;
}

const today = () => new Date().toISOString().slice(0, 10);

async function event(db, requestId, state, note, actor = null, itemId = null) {
  await db.query('INSERT INTO service_request_events (request_id, item_id, state, note, actor_id) VALUES ($1,$2,$3,$4,$5)', [requestId, itemId, state, note, actor?.id ?? null]);
}

/** Courses of published sessions with eligibility for each service. */
export async function getCatalogue(db, studentId) {
  const sessions = (await db.query(
    `SELECT DISTINCT es.* FROM exam_sessions es JOIN enrolments e ON e.session_id = es.id
      WHERE e.student_id = $1 AND es.status = 'PUBLISHED' ORDER BY es.start_date DESC`,
    [studentId],
  )).rows;
  const out = [];
  for (const s of sessions) {
    const policy = await getSessionPolicy(db, s.id);
    const svc = policy.rules.services;
    const rows = (await db.query(
      `SELECT e.id AS enrolment_id, c.code, c.title, c.paper_questions, cr.grade, cr.final_total, cr.max_total, cr.status AS course_status,
              a.id AS script_id, cm.marks AS ese_marks, ac.max_marks AS ese_max,
              (SELECT json_agg(json_build_object('type', r.type, 'state', i.state, 'requestNo', r.request_no))
                 FROM service_request_items i JOIN service_requests r ON r.id = i.request_id
                WHERE i.enrolment_id = e.id AND r.state <> 'CANCELLED' AND i.state <> 'CANCELLED') AS existing
         FROM enrolments e JOIN courses c ON c.id = e.course_id
         LEFT JOIN course_results cr ON cr.enrolment_id = e.id AND cr.is_current
         LEFT JOIN answer_scripts a ON a.enrolment_id = e.id AND a.total IS NOT NULL
         LEFT JOIN assessment_components ac ON ac.id = a.component_id
         LEFT JOIN component_marks cm ON cm.enrolment_id = e.id AND cm.component_id = a.component_id
        WHERE e.session_id = $1 AND e.student_id = $2 ORDER BY c.code`,
      [s.id, studentId],
    )).rows;
    const windows = { photocopy: s.photocopy_window_end, revaluation: s.revaluation_window_end };
    out.push({
      session: { id: s.id, code: s.code, name: s.name, semester: s.semester_no, windows },
      fees: svc.fees,
      requiresPhotocopyFirst: svc.requiresPhotocopyFirst,
      courses: rows.map((r) => {
        const existing = r.existing || [];
        const has = (types) => existing.some((x) => types.includes(x.type));
        const copyIssued = existing.some((x) => x.type === 'PHOTOCOPY' && x.state === 'COPY_ISSUED');
        const eligibility = {};
        for (const [type, meta] of Object.entries(SERVICE_TYPES)) {
          let reason = null;
          if (!r.script_id) reason = 'No evaluated answer book (practical/internal-only course)';
          else if (!windows[meta.window] || today() > windows[meta.window]) reason = 'Application window closed';
          else if (type === 'PHOTOCOPY' && has(['PHOTOCOPY'])) reason = 'Already applied';
          else if (type === 'RETOTAL' && has(['RETOTAL'])) reason = 'Already applied';
          else if ((type === 'REVALUATION' || type === 'QUESTION_REVAL') && has(['REVALUATION', 'QUESTION_REVAL'])) reason = 'Revaluation already applied';
          else if ((type === 'REVALUATION' || type === 'QUESTION_REVAL') && svc.requiresPhotocopyFirst && !copyIssued) reason = 'Scan copy must be obtained first';
          eligibility[type] = { eligible: !reason, reason };
        }
        return {
          enrolmentId: r.enrolment_id, code: r.code, title: r.title, grade: r.grade, total: r.final_total, max: r.max_total,
          eseMarks: r.ese_marks, eseMax: r.ese_max, questions: r.paper_questions || [], existing, eligibility,
        };
      }),
    });
  }
  return out;
}

export async function createRequest(db, student, { sessionId, type, items }) {
  if (!SERVICE_TYPES[type]) throw badRequest('Unknown service type');
  if (!items?.length) throw badRequest('Select at least one course');
  const catalogue = await getCatalogue(db, student.id);
  const sess = catalogue.find((c) => c.session.id === sessionId);
  if (!sess) throw badRequest('Session is not published or you are not enrolled');
  let amount = 0;
  const prepared = [];
  const seen = new Set();
  for (const it of items) {
    if (seen.has(it.enrolmentId)) throw badRequest('Duplicate course in request');
    seen.add(it.enrolmentId);
    const course = sess.courses.find((c) => c.enrolmentId === it.enrolmentId);
    if (!course) throw badRequest('Course not found in this session');
    const el = course.eligibility[type];
    if (!el.eligible) throw badRequest(`${course.code}: ${el.reason}`);
    let questions = [];
    let fee = sess.fees[type] ?? 0;
    if (type === 'QUESTION_REVAL') {
      const valid = new Set(course.questions.map((q) => q.q));
      questions = [...new Set(it.questions || [])].filter((q) => valid.has(q));
      if (!questions.length) throw badRequest(`${course.code}: select at least one question`);
      fee = sess.fees.QUESTION_REVAL_PER_QUESTION * questions.length;
    }
    amount += fee;
    prepared.push({ ...it, questions, fee, course });
  }

  const policy = await getSessionPolicy(db, sessionId);
  const sla = policy.rules.services.slaWorkingDays[type] ?? 10;
  const req = (await db.query(
    `INSERT INTO service_requests (request_no, student_id, session_id, type, amount, sla_due_at)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [`TMP-${randomCode(6)}`, student.id, sessionId, type, amount, addWorkingDays(new Date(), sla)],
  )).rows[0];
  const requestNo = `RQ${new Date().getFullYear()}${String(req.id).padStart(6, '0')}`;
  await db.query('UPDATE service_requests SET request_no = $1 WHERE id = $2', [requestNo, req.id]);
  for (const p of prepared) {
    await db.query(
      `INSERT INTO service_request_items (request_id, enrolment_id, questions, reason, fee, original_marks, max_marks)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [req.id, p.enrolmentId, JSON.stringify(p.questions), p.reason || null, p.fee, p.course.eseMarks, p.course.eseMax],
    );
  }
  const pay = (await db.query(
    `INSERT INTO payments (payment_no, student_id, purpose, ref_id, amount) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [`PAY-${randomCode(5)}`, student.id, `SERVICE_${type}`, req.id, amount],
  )).rows[0];
  await db.query('UPDATE service_requests SET payment_id = $1 WHERE id = $2', [pay.id, req.id]);
  await event(db, req.id, 'PAYMENT_PENDING', `Application created for ${prepared.length} course(s). Amount ₹${amount}.`, student.user);
  await audit(db, { actor: student.user, entity: 'service_request', entityId: requestNo, action: 'CREATED', after: { type, amount, items: prepared.map((p) => ({ enrolmentId: p.enrolmentId, questions: p.questions })) } });
  return { requestId: req.id, requestNo, paymentId: pay.id, amount };
}

/** Simulated payment gateway (test mode). On success the workflow starts automatically. */
export async function payRequest(db, paymentId, student, method = 'UPI') {
  const pay = (await db.query('SELECT * FROM payments WHERE id = $1 FOR UPDATE', [paymentId])).rows[0];
  if (!pay || pay.student_id !== student.id) throw notFound('Payment not found');
  if (pay.status === 'SUCCESS') throw conflict('Already paid');
  await db.query(`UPDATE payments SET status = 'SUCCESS', method = $2, gateway_ref = $3, paid_at = now() WHERE id = $1`, [paymentId, method, `SIM-${randomCode(6)}`]);
  const req = (await db.query('SELECT * FROM service_requests WHERE id = $1', [pay.ref_id])).rows[0];
  await db.query(`UPDATE service_requests SET state = 'SUBMITTED', updated_at = now() WHERE id = $1`, [req.id]);
  await event(db, req.id, 'SUBMITTED', `Payment of ₹${pay.amount} received (${method}, simulated gateway).`, student.user);
  await audit(db, { actor: student.user, entity: 'payment', entityId: pay.payment_no, action: 'PAID', after: { amount: pay.amount, method } });
  await startProcessing(db, req, student.user);
  return { ok: true, requestId: req.id };
}

async function startProcessing(db, req, actor) {
  const items = (await db.query(
    `SELECT i.*, a.examiner_id AS original_examiner, a.question_marks, a.total AS script_total, a.dummy_no, a.component_id, e.student_id, e.session_id, c.code
       FROM service_request_items i JOIN enrolments e ON e.id = i.enrolment_id JOIN courses c ON c.id = e.course_id
       JOIN answer_scripts a ON a.enrolment_id = e.id WHERE i.request_id = $1`,
    [req.id],
  )).rows;
  for (const it of items) {
    await event(db, req.id, 'SCRIPT_RETRIEVED', `${it.code}: answer book ${it.dummy_no} retrieved by barcode.`, null, it.id);
    if (req.type === 'PHOTOCOPY') {
      await db.query(`UPDATE service_request_items SET state = 'COPY_ISSUED', decided_at = now() WHERE id = $1`, [it.id]);
      await event(db, req.id, 'COPY_ISSUED', `${it.code}: scan copy issued — available for download.`, null, it.id);
    } else if (req.type === 'RETOTAL') {
      // OSM totals are machine-computed: re-totalling is resolved instantly by recomputing the question-wise sum.
      const sum = round2(Object.values(it.question_marks || {}).reduce((s, v) => s + Number(v || 0), 0));
      if (Math.abs(sum - Number(it.original_marks)) > 0.001) {
        await applyFinalMarks(db, req, it, sum, sum > it.original_marks ? 'INCREASED' : 'DECREASED', `Totalling error corrected: question-wise sum ${sum} vs recorded ${it.original_marks}`, actor, true);
      } else {
        await db.query(`UPDATE service_request_items SET state = 'DECIDED', decision = 'NO_CHANGE', final_marks = original_marks, decision_note = $2, decided_at = now(), refund_eligible = FALSE WHERE id = $1`,
          [it.id, `Verified: question-wise total ${sum} matches recorded marks; all questions assessed.`]);
        await event(db, req.id, 'DECIDED', `${it.code}: re-totalling verified — no change (${sum}).`, null, it.id);
      }
    } else {
      const policy = await getSessionPolicy(db, it.session_id);
      const r1 = await pickExaminer(db, [it.original_examiner]);
      const sets = ['revaluer1_id = $2'];
      const params = [it.id, r1];
      let note = `${it.code}: assigned to an independent revaluer (blind).`;
      if (policy.rules.revaluation.mode === 'DOUBLE') {
        const r2 = await pickExaminer(db, [it.original_examiner, r1]);
        sets.push('revaluer2_id = $3');
        params.push(r2);
        note = `${it.code}: assigned to two independent revaluers (blind).`;
        await notify(db, r2, 'New revaluation script assigned', `${it.code} — ${it.dummy_no}`, '/examiner');
      }
      await db.query(`UPDATE service_request_items SET state = 'ASSIGNED', ${sets.join(', ')} WHERE id = $1`, params);
      await notify(db, r1, 'New revaluation script assigned', `${it.code} — ${it.dummy_no}`, '/examiner');
      await event(db, req.id, 'ASSIGNED', note, null, it.id);
    }
  }
  await refreshRequestState(db, req.id);
}

async function pickExaminer(db, exclude) {
  const { rows } = await db.query(
    `SELECT u.id FROM users u
      WHERE u.role = 'EXAMINER' AND u.is_active AND NOT (u.id = ANY($1::int[]))
      ORDER BY (SELECT COUNT(*) FROM service_request_items i
                 WHERE i.state IN ('ASSIGNED','THIRD_EXAMINER')
                   AND ((i.revaluer1_id = u.id AND i.reval1_marks IS NULL) OR (i.revaluer2_id = u.id AND i.reval2_marks IS NULL)
                     OR (i.revaluer3_id = u.id AND i.reval3_marks IS NULL))), random()
      LIMIT 1`,
    [exclude.filter(Boolean)],
  );
  if (!rows.length) throw conflict('No eligible examiner available for revaluation');
  return rows[0].id;
}

/** Examiner's revaluation queue (blind: original marks are never sent). */
export async function revaluationQueue(db, examinerId) {
  const { rows } = await db.query(
    `SELECT i.id AS item_id, r.request_no, r.type, i.state, i.questions, i.reason, a.dummy_no, c.code, c.title, ac.max_marks, r.sla_due_at,
            CASE WHEN i.revaluer1_id = $1 AND i.reval1_marks IS NULL THEN 1
                 WHEN i.revaluer2_id = $1 AND i.reval2_marks IS NULL THEN 2
                 WHEN i.revaluer3_id = $1 AND i.reval3_marks IS NULL THEN 3 END AS slot
       FROM service_request_items i JOIN service_requests r ON r.id = i.request_id
       JOIN enrolments e ON e.id = i.enrolment_id JOIN courses c ON c.id = e.course_id
       JOIN answer_scripts a ON a.enrolment_id = e.id JOIN assessment_components ac ON ac.id = a.component_id
      WHERE i.state IN ('ASSIGNED','THIRD_EXAMINER')
        AND ((i.revaluer1_id = $1 AND i.reval1_marks IS NULL) OR (i.revaluer2_id = $1 AND i.reval2_marks IS NULL)
          OR (i.revaluer3_id = $1 AND i.reval3_marks IS NULL))
      ORDER BY r.sla_due_at`,
    [examinerId],
  );
  return rows;
}

export async function getRevaluationItem(db, examinerId, itemId) {
  const rows = await revaluationQueue(db, examinerId);
  const row = rows.find((r) => r.item_id === Number(itemId));
  if (!row) throw forbidden('This script is not assigned to you or is already evaluated');
  const q = (await db.query(
    `SELECT c.paper_questions, a.pages FROM service_request_items i JOIN enrolments e ON e.id = i.enrolment_id
       JOIN courses c ON c.id = e.course_id JOIN answer_scripts a ON a.enrolment_id = e.id WHERE i.id = $1`,
    [itemId],
  )).rows[0];
  return { ...row, paperQuestions: q.paper_questions, pages: q.pages };
}

export async function submitRevaluation(db, examiner, itemId, questionMarks, durationSec = null) {
  const view = await getRevaluationItem(db, examiner.id, itemId);
  const marks = validateQuestionMarks(view.paperQuestions, questionMarks);
  const total = round2(Object.values(marks).reduce((s, v) => s + v, 0));
  const slot = view.slot;
  await db.query(`UPDATE service_request_items SET reval${slot}_marks = $2, reval${slot}_questions = $3 WHERE id = $1`, [itemId, total, JSON.stringify(marks)]);
  const reqId = (await db.query('SELECT request_id FROM service_request_items WHERE id = $1', [itemId])).rows[0].request_id;
  await event(db, reqId, 'EVALUATED', `${view.code}: revaluation ${slot} submitted${durationSec ? ` (${Math.round(durationSec / 60)} min)` : ''}.`, null, itemId);
  await audit(db, { actor: examiner, entity: 'service_request_item', entityId: itemId, action: `REVALUATION_${slot}_SUBMITTED`, after: { total, questionMarks: marks } });
  return decideItem(db, itemId, examiner);
}

export function validateQuestionMarks(paperQuestions, questionMarks) {
  const out = {};
  for (const q of paperQuestions) {
    const v = questionMarks?.[q.q];
    if (v === null || v === undefined || v === '') { out[q.q] = 0; continue; }
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0 || n > q.max) throw badRequest(`${q.q}: marks must be between 0 and ${q.max}`);
    if (Math.round(n * 2) !== n * 2) throw badRequest(`${q.q}: use whole or half marks`);
    out[q.q] = n;
  }
  return out;
}

async function decideItem(db, itemId, actor) {
  const it = (await db.query(
    `SELECT i.*, r.type, r.id AS req_id, e.session_id, e.student_id, a.examiner_id AS original_examiner, a.component_id, c.code
       FROM service_request_items i JOIN service_requests r ON r.id = i.request_id JOIN enrolments e ON e.id = i.enrolment_id
       JOIN answer_scripts a ON a.enrolment_id = e.id JOIN courses c ON c.id = e.course_id WHERE i.id = $1`,
    [itemId],
  )).rows[0];
  const policy = await getSessionPolicy(db, it.session_id);
  const d = decideRevaluation({ original: Number(it.original_marks), r1: it.reval1_marks, r2: it.reval2_marks, r3: it.reval3_marks, max: Number(it.max_marks) }, policy.rules);
  const req = { id: it.req_id, type: it.type };
  if (d.outcome === 'NEEDS_SECOND') return { outcome: d.outcome };
  if (d.outcome === 'NEEDS_THIRD') {
    if (it.revaluer3_id) return { outcome: 'WAITING_THIRD' };
    const third = await pickExaminer(db, [it.original_examiner, it.revaluer1_id, it.revaluer2_id]);
    await db.query(`UPDATE service_request_items SET state = 'THIRD_EXAMINER', revaluer3_id = $2, decision_note = $3 WHERE id = $1`, [itemId, third, d.reason]);
    await event(db, it.req_id, 'THIRD_EXAMINER', `${it.code}: ${d.reason}. Referred to a third/senior examiner.`, null, itemId);
    await notify(db, third, 'Third-examiner script assigned', `${it.code}`, '/examiner');
    await refreshRequestState(db, it.req_id);
    return { outcome: 'THIRD_EXAMINER' };
  }
  if (d.decision === 'NO_CHANGE') {
    await db.query(`UPDATE service_request_items SET state = 'DECIDED', decision = 'NO_CHANGE', final_marks = original_marks, decision_note = $2, decided_at = now(), refund_eligible = FALSE WHERE id = $1`, [itemId, d.basis]);
    await event(db, it.req_id, 'DECIDED', `${it.code}: original marks retained. ${d.basis}.`, null, itemId);
    await notifyStudent(db, it.student_id, `Revaluation decided: ${it.code}`, 'No change in marks.', `/student/services/${it.req_id}`);
  } else {
    await applyFinalMarks(db, req, it, d.finalMarks, d.decision, d.basis, actor, false);
  }
  await refreshRequestState(db, it.req_id);
  return { outcome: 'DECIDED', decision: d.decision };
}

/** Apply revised ESE marks, recompute results (cascading CGPA), re-issue documents, refund if eligible. */
async function applyFinalMarks(db, req, it, finalMarks, decision, note, actor, isRetotal) {
  const before = (await db.query(`SELECT cr.passed, cr.grade FROM course_results cr WHERE cr.enrolment_id = $1 AND cr.is_current`, [it.enrolment_id])).rows[0];
  const old = (await db.query('SELECT marks FROM component_marks WHERE enrolment_id = $1 AND component_id = $2', [it.enrolment_id, it.component_id])).rows[0];
  await db.query('UPDATE component_marks SET marks = $3, updated_at = now(), entered_by = $4 WHERE enrolment_id = $1 AND component_id = $2', [it.enrolment_id, it.component_id, finalMarks, actor?.id ?? null]);
  await audit(db, { actor, entity: 'component_marks', entityId: `${it.enrolment_id}/${it.component_id}`, action: isRetotal ? 'RETOTAL_CORRECTION' : 'REVALUATION_CHANGE', before: { marks: old?.marks }, after: { marks: finalMarks }, reason: note });
  const changes = await recomputeStudent(db, it.session_id, it.student_id, actor, `${isRetotal ? 'Re-totalling' : 'Revaluation'} ${decision.toLowerCase()} in ${it.code}`);
  const after = (await db.query(`SELECT cr.passed, cr.grade FROM course_results cr WHERE cr.enrolment_id = $1 AND cr.is_current`, [it.enrolment_id])).rows[0];
  const policy = await getSessionPolicy(db, it.session_id);
  const statusChanged = before && after && before.passed !== after.passed;
  const refund = isRetotal || refundEligible({ original: Number(it.original_marks), finalMarks, max: Number(it.max_marks), statusChanged }, policy.rules);
  await db.query(
    `UPDATE service_request_items SET state = 'DECIDED', decision = $2, final_marks = $3, decision_note = $4, refund_eligible = $5, decided_at = now() WHERE id = $1`,
    [it.id, decision, finalMarks, note, refund],
  );
  await event(db, req.id, 'DECIDED', `${it.code}: marks ${decision.toLowerCase()} from ${it.original_marks} to ${finalMarks}${before && after ? ` (grade ${before.grade} → ${after.grade})` : ''}. ${note}.`, null, it.id);
  await event(db, req.id, 'RESULT_UPDATED', `Result recomputed (${changes.map((c) => `SGPA ${c.before?.sgpa ?? '-'} → ${c.after.sgpa ?? '-'}`).join('; ')}). New grade card version issued; previous version marked SUPERSEDED.`, null, it.id);
  if (refund) {
    const pay = (await db.query('SELECT p.* FROM payments p JOIN service_requests r ON r.payment_id = p.id WHERE r.id = $1', [req.id])).rows[0];
    if (pay) {
      await db.query(`INSERT INTO refunds (payment_id, item_id, amount, reason, gateway_ref) VALUES ($1,$2,$3,$4,$5)`, [pay.id, it.id, it.fee, `Refund rule met for ${it.code}`, `SIM-RF-${randomCode(5)}`]);
      await event(db, req.id, 'REFUND', `${it.code}: fee ₹${it.fee} refunded (policy refund rule met).`, null, it.id);
    }
  }
  // If the student now passes, cancel any backlog registration for the same course in a later unpublished session.
  if (statusChanged && after.passed) {
    const cancelled = await db.query(
      `DELETE FROM enrolments e USING exam_sessions es, enrolments orig
        WHERE orig.id = $1 AND e.student_id = orig.student_id AND e.course_id = orig.course_id AND e.id <> orig.id
          AND e.attempt_type = 'BACKLOG' AND es.id = e.session_id AND es.status IN ('SETUP','MARKS_ENTRY') RETURNING e.id`,
      [it.enrolment_id],
    );
    if (cancelled.rowCount) await event(db, req.id, 'BACKLOG_CANCELLED', `${it.code}: backlog exam registration cancelled because the course is now cleared.`, null, it.id);
  }
  await notifyStudent(db, it.student_id, `${isRetotal ? 'Re-totalling' : 'Revaluation'} result: ${it.code}`, `Marks ${decision.toLowerCase()} from ${it.original_marks} to ${finalMarks}. Download the updated grade card.`, `/student/services/${req.id}`);
}

async function refreshRequestState(db, requestId) {
  const items = (await db.query('SELECT state FROM service_request_items WHERE request_id = $1', [requestId])).rows;
  const done = items.every((i) => ['COPY_ISSUED', 'DECIDED', 'CANCELLED'].includes(i.state));
  const req = (await db.query('SELECT * FROM service_requests WHERE id = $1', [requestId])).rows[0];
  if (done && req.state !== 'COMPLETED') {
    await db.query(`UPDATE service_requests SET state = 'COMPLETED', completed_at = now(), updated_at = now() WHERE id = $1`, [requestId]);
    await event(db, requestId, 'COMPLETED', 'All items completed. Request closed.');
    await notifyStudent(db, req.student_id, `Request ${req.request_no} completed`, null, `/student/services/${requestId}`);
  } else if (!done && req.state === 'SUBMITTED') {
    await db.query(`UPDATE service_requests SET state = 'IN_PROGRESS', updated_at = now() WHERE id = $1`, [requestId]);
  }
}

export async function getRequestDetail(db, requestId) {
  const req = (await db.query(
    `SELECT r.*, s.prn, s.full_name, es.name AS session_name, p.status AS payment_status, p.payment_no, p.method, p.paid_at
       FROM service_requests r JOIN students s ON s.id = r.student_id JOIN exam_sessions es ON es.id = r.session_id
       LEFT JOIN payments p ON p.id = r.payment_id WHERE r.id = $1`,
    [requestId],
  )).rows[0];
  if (!req) throw notFound('Request not found');
  const items = (await db.query(
    `SELECT i.id, i.state, i.questions, i.reason, i.fee, i.original_marks, i.max_marks, i.final_marks, i.decision, i.decision_note,
            i.refund_eligible, i.decided_at, i.reval1_marks, i.reval2_marks, i.reval3_marks,
            (i.revaluer1_id IS NOT NULL) AS has_r1, (i.revaluer3_id IS NOT NULL) AS has_r3,
            c.code, c.title, a.dummy_no
       FROM service_request_items i JOIN enrolments e ON e.id = i.enrolment_id JOIN courses c ON c.id = e.course_id
       LEFT JOIN answer_scripts a ON a.enrolment_id = e.id WHERE i.request_id = $1 ORDER BY c.code`,
    [requestId],
  )).rows;
  const events = (await db.query('SELECT state, note, item_id, created_at FROM service_request_events WHERE request_id = $1 ORDER BY id', [requestId])).rows;
  const refunds = (await db.query('SELECT rf.* FROM refunds rf JOIN payments p ON p.id = rf.payment_id WHERE p.ref_id = $1 AND p.purpose LIKE $2', [requestId, 'SERVICE_%'])).rows;
  return { ...req, items, events, refunds, slaBreached: req.state !== 'COMPLETED' && req.sla_due_at && new Date(req.sla_due_at) < new Date() };
}

export async function cancelRequest(db, requestId, student) {
  const req = (await db.query('SELECT * FROM service_requests WHERE id = $1', [requestId])).rows[0];
  if (!req || req.student_id !== student.id) throw notFound('Request not found');
  if (req.state !== 'PAYMENT_PENDING') throw conflict('Only unpaid requests can be cancelled');
  await db.query(`UPDATE service_requests SET state = 'CANCELLED', updated_at = now() WHERE id = $1`, [requestId]);
  await db.query(`UPDATE service_request_items SET state = 'CANCELLED' WHERE request_id = $1`, [requestId]);
  await db.query(`UPDATE payments SET status = 'FAILED' WHERE id = $1 AND status = 'PENDING'`, [req.payment_id]);
  await event(db, requestId, 'CANCELLED', 'Cancelled by student before payment.', student.user);
}

/** CoE: reassign a pending revaluation slot to another examiner. */
export async function reassignItem(db, itemId, examinerId, actor) {
  const it = (await db.query(`SELECT i.*, a.examiner_id AS original FROM service_request_items i JOIN answer_scripts a ON a.enrolment_id = i.enrolment_id WHERE i.id = $1`, [itemId])).rows[0];
  if (!it) throw notFound('Item not found');
  if (![ 'ASSIGNED', 'THIRD_EXAMINER' ].includes(it.state)) throw conflict('Only items awaiting evaluation can be reassigned');
  if ([it.original, it.revaluer1_id, it.revaluer2_id, it.revaluer3_id].includes(examinerId)) throw badRequest('Examiner already involved with this script');
  const slot = it.reval1_marks === null ? 1 : it.revaluer2_id && it.reval2_marks === null ? 2 : 3;
  await db.query(`UPDATE service_request_items SET revaluer${slot}_id = $2 WHERE id = $1`, [itemId, examinerId]);
  await event(db, it.request_id, 'REASSIGNED', `Revaluation slot ${slot} reassigned by CoE.`, actor, itemId);
  await notify(db, examinerId, 'Revaluation script assigned', null, '/examiner');
  await audit(db, { actor, entity: 'service_request_item', entityId: itemId, action: 'REASSIGNED', after: { slot, examinerId } });
}

export { ACTIVE_ITEM_STATES };
