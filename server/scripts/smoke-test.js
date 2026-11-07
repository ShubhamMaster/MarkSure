/**
 * End-to-end smoke test of the full result lifecycle through the HTTP API, using the demo seed accounts.
 *   node scripts/smoke-test.js [baseUrl]      (default http://localhost:5000)
 * Run it on a FRESH demo database: it processes and publishes Semester II and files a revaluation.
 */
const BASE = (process.argv[2] || 'http://localhost:5000').replace(/\/$/, '');
const PW = { coe: 'Coe@1234', 'hod.cse': 'Hod@1234', faculty3: 'Faculty@123', examiner: 'Examiner@123', student: 'Student@123' };
let passed = 0;

async function call(token, method, path, body) {
  const res = await fetch(`${BASE}/api${path}`, {
    method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${JSON.stringify(data)}`);
  return data;
}
const login = async (u, p) => (await call(null, 'POST', '/auth/login', { username: u, password: p })).token;
function ok(cond, msg) {
  if (!cond) throw new Error(`FAILED: ${msg}`);
  passed += 1;
  console.log(`  ✔ ${msg}`);
}

const coe = await login('coe', PW.coe);
const sessions = await call(coe, 'GET', '/results/sessions');
const s2 = sessions.find((s) => s.code === 'MAY2026');
const s1 = sessions.find((s) => s.code === 'NOV2025');
ok(s1.status === 'PUBLISHED' && s2.status === 'MARKS_ENTRY', 'seed: Semester I published, Semester II in marks entry');

console.log('\n1. Faculty enters marks → HoD approves');
const fac = await login('faculty3', PW.faculty3);
const sheets = await call(fac, 'GET', '/marks/sheets');
const hs = sheets.find((x) => x.course_code === 'HS201' && x.component_code === 'CIA');
const key = { sessionId: hs.session_id, courseId: hs.course_id, componentId: hs.component_id };
const sheet = await call(fac, 'GET', `/marks/sheet?${new URLSearchParams(key)}`);
await call(fac, 'PUT', '/marks/sheet', { ...key, entries: sheet.rows.map((r, i) => ({ enrolmentId: r.enrolment_id, marks: i === 3 ? null : 20 + (i % 18), isAbsent: i === 3 })) });
await call(fac, 'POST', '/marks/sheet/submit', key);
ok(true, `HS201 CIA entered for ${sheet.rows.length} students and submitted`);
const hod = await login('hod.cse', PW['hod.cse']);
await call(hod, 'POST', '/marks/sheet/approve', key);
const cs = (await call(hod, 'GET', '/marks/sheets')).find((x) => x.course_code === 'CS201' && x.component_code === 'CIA');
await call(hod, 'POST', '/marks/sheet/approve', { sessionId: cs.session_id, courseId: cs.course_id, componentId: cs.component_id });
ok(true, 'HoD approved and locked HS201 CIA and CS201 CIA');

console.log('\n2. Examiner evaluates pending answer books on screen');
const ex1 = await login('examiner1', PW.examiner);
const queue = await call(ex1, 'GET', '/evaluation/queue');
const pending = queue.scripts.filter((s) => s.total === null);
for (const s of pending) {
  const sc = await call(ex1, 'GET', `/evaluation/scripts/${s.id}`);
  const qm = Object.fromEntries(sc.paper_questions.map((q, i) => [q.q, Math.min(q.max, 4 + i)]));
  await call(ex1, 'POST', `/evaluation/scripts/${s.id}`, { questionMarks: qm, allPagesSeen: true, durationSec: 600 });
}
ok(pending.length === 5, `evaluated ${pending.length} pending MA201 scripts with auto-totalling`);

console.log('\n3. CoE processes, reviews scrutiny flags, approves, publishes');
const proc = await call(coe, 'POST', '/results/process', { sessionId: s2.id });
ok(proc.summary.counts.students === 60, `processed 60 students in ${proc.durationMs} ms (pass ${proc.summary.passPct}%)`);
const { flags } = await call(coe, 'GET', `/results/checks?sessionId=${s2.id}`);
ok(flags.some((f) => f.check_code === 'EXAMINER_BIAS'), `examiner bias detected: ${flags.find((f) => f.check_code === 'EXAMINER_BIAS')?.message}`);
ok(flags.some((f) => f.check_code === 'INTERNAL_EXTERNAL_GAP' && f.entity_ref.includes('2025CSE007')), 'internal/external gap detected for 2025CSE007');
ok(!flags.some((f) => f.severity === 'BLOCKER'), 'no blocker issues');
let refused = false;
try { await call(coe, 'POST', '/results/approve', { sessionId: s2.id }); } catch { refused = true; }
ok(refused, 'approval refused while warnings are unreviewed');
for (const f of flags.filter((x) => x.severity === 'WARNING')) await call(coe, 'POST', `/results/flags/${f.id}/resolve`, { resolution: 'VALID', note: 'Checked against answer books — marks confirmed' });
await call(coe, 'POST', '/results/approve', { sessionId: s2.id, comment: 'Smoke test approval' });
const pub = await call(coe, 'POST', '/results/publish', { sessionId: s2.id });
ok(pub.published === 60, 'Semester II published with signed grade cards');

console.log('\n4. Student: results, scan copy, revaluation');
const st = await login('2025CSE001', PW.student);
const res = await call(st, 'GET', '/student/results');
ok(res.semesters.length === 2, `student sees 2 semesters (CGPA ${res.semesters[0].cgpa})`);
const cat = await call(st, 'GET', '/student/services/catalogue');
const sem2 = cat.find((c) => c.session.code === 'MAY2026');
const course = sem2.courses.find((c) => c.eligibility.REVALUATION.eligible && c.eseMarks <= 40);
const pc = await call(st, 'POST', '/student/services/requests', { sessionId: sem2.session.id, type: 'PHOTOCOPY', items: [{ enrolmentId: course.enrolmentId }] });
await call(st, 'POST', `/student/payments/${pc.paymentId}/pay`, { method: 'UPI' });
const pcd = await call(st, 'GET', `/student/services/requests/${pc.requestId}`);
ok(pcd.state === 'COMPLETED' && pcd.items[0].state === 'COPY_ISSUED', `scan copy for ${course.code} issued instantly after payment`);
const rv = await call(st, 'POST', '/student/services/requests', { sessionId: sem2.session.id, type: 'QUESTION_REVAL', items: [{ enrolmentId: course.enrolmentId, questions: ['Q1', 'Q2', 'Q3'], reason: 'Q2 answer was complete' }] });
ok(rv.amount === 450, 'question-level revaluation fee = 3 × ₹150');
await call(st, 'POST', `/student/payments/${rv.paymentId}/pay`, { method: 'CARD' });

console.log('\n5. Blind revaluation by an independent examiner');
const detail = await call(coe, 'GET', `/staff/services/requests/${rv.requestId}`);
const names = detail.examiners[0];
ok(names.revaluer1 && names.revaluer1 !== names.original_examiner, `assigned to ${names.revaluer1} (original: ${names.original_examiner})`);
const examiners = await call(coe, 'GET', '/admin/users?role=EXAMINER');
const revUser = examiners.find((u) => u.full_name === names.revaluer1).username;
const rev = await login(revUser, PW.examiner);
const rq = await call(rev, 'GET', '/evaluation/queue');
const item = rq.revaluation.find((x) => x.request_no === detail.request_no);
const view = await call(rev, 'GET', `/evaluation/revaluation/${item.item_id}`);
ok(view.original_marks === undefined, 'revaluer cannot see original marks (blind)');
const target = Math.min(Number(view.max_marks), Number(course.eseMarks) + 9); // +15% of 60 → accepted (>10%) but below 20% senior referral
const qm = {}; let left = target;
for (const q of view.paperQuestions) { qm[q.q] = Math.min(q.max, left); left -= qm[q.q]; }
const out = await call(rev, 'POST', `/evaluation/revaluation/${item.item_id}`, { questionMarks: qm, allPagesSeen: true });
ok(out.outcome === 'DECIDED' && out.decision === 'INCREASED', `decision engine: ${out.decision}`);
const after = await call(st, 'GET', `/student/services/requests/${rv.requestId}`);
ok(after.state === 'COMPLETED' && after.refunds.length === 1, `request completed, marks ${after.items[0].original_marks} → ${after.items[0].final_marks}, fee refunded`);
const res2 = await call(st, 'GET', '/student/results');
const sem2r = res2.semesters.find((s) => s.session_code === 'MAY2026');
ok(sem2r.version === 2, `result revised to version 2 (SGPA ${res.semesters.find((s) => s.session_code === 'MAY2026').sgpa} → ${sem2r.sgpa})`);

console.log('\n6. E-verification and integrity');
const docs = await call(st, 'GET', '/student/documents');
const old = docs.find((d) => d.status === 'SUPERSEDED');
const cur = docs.find((d) => d.status === 'VALID' && d.session_name === sem2r.session_name);
const vOld = await call(null, 'GET', `/verify/${old.doc_no}`);
const vNew = await call(null, 'GET', `/verify/${cur.doc_no}`);
ok(vOld.status === 'SUPERSEDED' && vOld.latest?.doc_no === cur.doc_no, 'old grade card verifies as SUPERSEDED and points to the new one');
ok(vNew.status === 'VALID' && vNew.checks.signatureValid && vNew.checks.liveDataMatch, 'new grade card VALID: hash, Ed25519 signature and live data all match');
const ledger = await call(coe, 'POST', '/audit/verify');
ok(ledger.ok, `audit ledger intact (${ledger.checked} hash-chained entries)`);

console.log(`\nAll ${passed} checks passed.`);
