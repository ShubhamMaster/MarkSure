/**
 * Idempotent demo seed — safe to run on every build/deploy.
 *  - Master data (departments, users, programme, policy, courses, students, sessions, enrolments) uses
 *    INSERT ... ON CONFLICT DO NOTHING: missing rows are inserted, existing rows are never touched.
 *  - Generated marks for a session are written once (marker in app_settings), so demo work you do later
 *    (entering marks, evaluating scripts) is never overwritten by a later build.
 * Demo passwords are documented in README.md (section "Demo accounts"). Change them before real use.
 */
import bcrypt from 'bcryptjs';
import { pool, tx } from './pool.js';
import { DEFAULT_POLICY } from '../engine/defaultPolicy.js';
import { createScripts } from '../routes/results.js';
import { processSession, approveSession, publishSession } from '../services/results.js';
import { runRiskModel } from '../services/risk.js';

const SYSTEM = { id: null, role: 'SYSTEM' };

export const DEMO_PASSWORDS = {
  ADMIN: 'Admin@123', COE: 'Coe@1234', HOD: 'Hod@1234', FACULTY: 'Faculty@123', EXAMINER: 'Examiner@123', STUDENT: 'Student@123',
};

const STAFF = [
  { username: 'admin', full_name: 'System Administrator', role: 'ADMIN', email: 'admin@marksure.edu' },
  { username: 'coe', full_name: 'Dr. Meera Kulkarni', role: 'COE', email: 'coe@marksure.edu' },
  { username: 'hod.cse', full_name: 'Dr. Vikram Patil', role: 'HOD', email: 'hod.cse@marksure.edu', dept: 'CSE' },
  { username: 'faculty1', full_name: 'Prof. Anjali Deshmukh', role: 'FACULTY', email: 'anjali.d@marksure.edu', dept: 'CSE' },
  { username: 'faculty2', full_name: 'Prof. Rahul Joshi', role: 'FACULTY', email: 'rahul.j@marksure.edu', dept: 'CSE' },
  { username: 'faculty3', full_name: 'Dr. Sneha Pawar', role: 'FACULTY', email: 'sneha.p@marksure.edu', dept: 'CSE' },
  { username: 'examiner1', full_name: 'Dr. Suresh Nair', role: 'EXAMINER', email: 'examiner1@marksure.edu' },
  { username: 'examiner2', full_name: 'Prof. Kavita Rao', role: 'EXAMINER', email: 'examiner2@marksure.edu' },
  { username: 'examiner3', full_name: 'Prof. Amit Shah', role: 'EXAMINER', email: 'examiner3@marksure.edu' },
  { username: 'examiner4', full_name: 'Dr. Farah Khan', role: 'EXAMINER', email: 'examiner4@marksure.edu' },
];

const Q6 = [1, 2, 3, 4, 5, 6].map((i) => ({ q: `Q${i}`, max: 10, co: `CO${Math.ceil(i / 1.5)}` }));
const theory = (code, title, credits, sem, faculty, difficulty = 0) => ({
  code, title, credits, sem, faculty, difficulty, type: 'THEORY', questions: Q6,
  components: [
    { code: 'CIA', name: 'Continuous Internal Assessment', max: 40, min: 0, ext: false, mode: 'FACULTY' },
    { code: 'ESE', name: 'End Semester Examination', max: 60, min: 40, ext: true, mode: 'OSM' },
  ],
});
const lab = (code, title, credits, sem, faculty) => ({
  code, title, credits, sem, faculty, difficulty: 0.08, type: 'PRACTICAL', questions: [],
  components: [
    { code: 'TW', name: 'Term Work', max: 25, min: 40, ext: false, mode: 'FACULTY' },
    { code: 'PR', name: 'Practical Examination', max: 25, min: 40, ext: true, mode: 'FACULTY' },
  ],
});

const COURSES = [
  theory('CS101', 'Programming in C', 4, 1, 'faculty1'),
  theory('MA101', 'Engineering Mathematics I', 4, 1, 'faculty2', -0.06),
  theory('PH101', 'Engineering Physics', 3, 1, 'faculty3'),
  theory('EE101', 'Basic Electrical Engineering', 3, 1, 'faculty2', -0.02),
  lab('CS102L', 'C Programming Laboratory', 2, 1, 'faculty1'),
  theory('HS101', 'Communication Skills', 2, 1, 'faculty3', 0.06),
  theory('CS201', 'Data Structures', 4, 2, 'faculty1'),
  theory('MA201', 'Engineering Mathematics II', 4, 2, 'faculty2', -0.07),
  theory('CH201', 'Engineering Chemistry', 3, 2, 'faculty3'),
  theory('ME201', 'Engineering Graphics', 3, 2, 'faculty2'),
  lab('CS202L', 'Data Structures Laboratory', 2, 2, 'faculty1'),
  theory('HS201', 'Environmental Studies', 2, 2, 'faculty3', 0.05),
];

const FIRST = ['Aarav', 'Aditi', 'Akash', 'Ananya', 'Arjun', 'Bhavna', 'Chetan', 'Divya', 'Gaurav', 'Isha', 'Karan', 'Kavya', 'Lokesh', 'Manasi', 'Nikhil',
  'Neha', 'Omkar', 'Pooja', 'Pranav', 'Riya', 'Rohan', 'Sakshi', 'Sanket', 'Shreya', 'Siddharth', 'Sneha', 'Tanmay', 'Tanvi', 'Varun', 'Vaishnavi'];
const LAST = ['Patil', 'Deshmukh', 'Kulkarni', 'Joshi', 'Pawar', 'Shinde', 'Jadhav', 'More', 'Chavan', 'Gaikwad', 'Bhosale', 'Sawant', 'Naik', 'Wagh', 'Mahajan'];
const MOTHERS = ['Sunita', 'Asha', 'Rekha', 'Meena', 'Kalpana', 'Shobha', 'Vandana', 'Lata', 'Usha', 'Anita'];
const N_STUDENTS = 60;

/** Deterministic PRNG so every build generates the same demo data. */
function rng(seedStr) {
  let h = 1779033703 ^ seedStr.length;
  for (let i = 0; i < seedStr.length; i += 1) { h = Math.imul(h ^ seedStr.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const normal = (r) => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

function studentProfile(i) {
  const r = rng(`student-${i}`);
  const ability = clamp(0.56 + normal(r) * 0.17, 0.15, 0.97);
  return {
    prn: `2025CSE${String(i).padStart(3, '0')}`,
    name: `${FIRST[(i * 7) % FIRST.length]} ${LAST[(i * 11) % LAST.length]}`,
    mother: `${MOTHERS[(i * 3) % MOTHERS.length]} ${LAST[(i * 11) % LAST.length]}`,
    gender: (i * 7) % 2 === 0 ? 'M' : 'F',
    category: ['OPEN', 'OBC', 'SC', 'ST', 'NT', 'OPEN', 'OBC', 'OPEN'][i % 8],
    dob: `2007-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 27) + 1).padStart(2, '0')}`,
    abc: String(400000000000 + i * 7919),
    ability,
    division: i <= 30 ? 'A' : 'B',
  };
}

function genMarks(ability, max, bias, r) {
  return clamp(Math.round(max * clamp(ability + bias + normal(r) * 0.1, 0, 1)), 0, max);
}

function splitIntoQuestions(total, questions, r) {
  const marks = Object.fromEntries(questions.map((q) => [q.q, 0]));
  let left = total;
  while (left > 0) {
    const open = questions.filter((q) => marks[q.q] < q.max);
    const q = open[Math.floor(r() * open.length)];
    marks[q.q] += 1;
    left -= 1;
  }
  return marks;
}

async function insertMasters(db, log) {
  await db.query(
    `INSERT INTO app_settings (key, value) VALUES ('university', $1) ON CONFLICT (key) DO NOTHING`,
    [JSON.stringify({ name: 'MarkSure Demo University of Technology', shortName: 'MDUT', address: 'University Road, Nashik, Maharashtra 422213', controllerName: 'Controller of Examinations' })],
  );
  await db.query(`INSERT INTO departments (code, name) VALUES ('CSE', 'Computer Science & Engineering'), ('MECH', 'Mechanical Engineering') ON CONFLICT (code) DO NOTHING`);
  const dept = Object.fromEntries((await db.query('SELECT id, code FROM departments')).rows.map((d) => [d.code, d.id]));

  const existing = new Set((await db.query('SELECT username FROM users')).rows.map((u) => u.username));
  const hashCache = {};
  const hashFor = async (role) => (hashCache[role] ||= await bcrypt.hash(DEMO_PASSWORDS[role], 10));
  let createdUsers = 0;
  for (const u of STAFF) {
    if (existing.has(u.username)) continue;
    await db.query(
      `INSERT INTO users (username, full_name, role, email, department_id, password_hash) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (username) DO NOTHING`,
      [u.username, u.full_name, u.role, u.email, u.dept ? dept[u.dept] : null, await hashFor(u.role)],
    );
    createdUsers += 1;
  }
  const users = Object.fromEntries((await db.query('SELECT id, username FROM users')).rows.map((u) => [u.username, u.id]));

  await db.query(
    `INSERT INTO programmes (code, name, department_id, level, duration_semesters, total_credits) VALUES ('BTECH-CSE', 'B.Tech Computer Science & Engineering', $1, 'UG', 8, 160)
     ON CONFLICT (code) DO NOTHING`,
    [dept.CSE],
  );
  const programmeId = (await db.query(`SELECT id FROM programmes WHERE code = 'BTECH-CSE'`)).rows[0].id;
  await db.query(
    `INSERT INTO policies (code, version, name, rules, status, effective_from) VALUES ('BTECH-2024', 1, 'B.Tech CBCS/NEP Ordinance 2024', $1, 'ACTIVE', '2024-06-01')
     ON CONFLICT (code, version) DO NOTHING`,
    [JSON.stringify(DEFAULT_POLICY)],
  );
  await db.query(
    `INSERT INTO schemes (code, name, programme_id, policy_code) VALUES ('BTECH-CSE-2024', 'B.Tech CSE — 2024 NEP Pattern', $1, 'BTECH-2024') ON CONFLICT (code) DO NOTHING`,
    [programmeId],
  );
  const schemeId = (await db.query(`SELECT id FROM schemes WHERE code = 'BTECH-CSE-2024'`)).rows[0].id;

  for (const c of COURSES) {
    const ins = await db.query(
      `INSERT INTO courses (code, title, credits, course_type, scheme_id, semester_no, faculty_id, paper_questions)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (code) DO NOTHING RETURNING id`,
      [c.code, c.title, c.credits, c.type, schemeId, c.sem, users[c.faculty], JSON.stringify(c.questions)],
    );
    const courseId = ins.rows[0]?.id ?? (await db.query('SELECT id FROM courses WHERE code = $1', [c.code])).rows[0].id;
    for (const [i, comp] of c.components.entries()) {
      await db.query(
        `INSERT INTO assessment_components (course_id, code, name, max_marks, min_pass_pct, is_external, entry_mode, sort_order)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (course_id, code) DO NOTHING`,
        [courseId, comp.code, comp.name, comp.max, comp.min, comp.ext, comp.mode, i + 1],
      );
    }
  }

  let createdStudents = 0;
  for (let i = 1; i <= N_STUDENTS; i += 1) {
    const p = studentProfile(i);
    if (!existing.has(p.prn)) {
      await db.query(
        `INSERT INTO users (username, full_name, role, email, password_hash) VALUES ($1,$2,'STUDENT',$3,$4) ON CONFLICT (username) DO NOTHING`,
        [p.prn, p.name, `${p.prn.toLowerCase()}@student.marksure.edu`, await hashFor('STUDENT')],
      );
      createdStudents += 1;
    }
    await db.query(
      `INSERT INTO students (user_id, prn, full_name, mother_name, dob, gender, category, email, phone, abc_id, programme_id, scheme_id, admission_year, current_semester, division)
       SELECT u.id, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 2025, 2, $12 FROM users u WHERE u.username = $1
       ON CONFLICT (prn) DO NOTHING`,
      [p.prn, p.name, p.mother, p.dob, p.gender, p.category, `${p.prn.toLowerCase()}@student.marksure.edu`, `98${String(22000000 + i * 1371).padStart(8, '0')}`,
        p.abc, programmeId, schemeId, p.division],
    );
  }

  await db.query(
    `INSERT INTO exam_sessions (code, name, semester_no, scheme_id, start_date, end_date, status) VALUES
       ('NOV2025', 'Nov–Dec 2025 · Semester I', 1, $1, '2025-11-20', '2025-12-10', 'MARKS_ENTRY'),
       ('MAY2026', 'May–Jun 2026 · Semester II', 2, $1, '2026-05-10', '2026-05-30', 'MARKS_ENTRY')
     ON CONFLICT (code) DO NOTHING`,
    [schemeId],
  );
  for (const [code, sem] of [['NOV2025', 1], ['MAY2026', 2]]) {
    await db.query(
      `INSERT INTO enrolments (session_id, student_id, course_id, attempt_type, seat_no)
       SELECT es.id, s.id, c.id, 'REGULAR', es.code || '-' || s.prn
         FROM exam_sessions es JOIN students s ON s.scheme_id = es.scheme_id JOIN courses c ON c.scheme_id = es.scheme_id AND c.semester_no = $2
        WHERE es.code = $1 AND s.prn LIKE '2025CSE%'
       ON CONFLICT (session_id, student_id, course_id) DO NOTHING`,
      [code, sem],
    );
  }
  await db.query(
    `INSERT INTO notices (title, body, audience) SELECT * FROM (VALUES
       ('Revaluation & scan-copy applications open', 'Students may apply online for scan copy, re-totalling and revaluation of Semester I answer books from the Post-Result Services page. Fees are payable online. Track every step on the status timeline.', 'STUDENT'),
       ('Verify marksheets online', 'Employers and other universities can verify any MarkSure grade card instantly by scanning its QR code or entering the document number on the Verify page.', 'ALL'),
       ('Semester II internal marks', 'Faculty must submit Semester II internal assessment marks for HoD approval before the processing date.', 'STAFF')) v(t, b, a)
     WHERE NOT EXISTS (SELECT 1 FROM notices)`,
  );
  log(`[seed] masters ready (${createdUsers} staff and ${createdStudents} student account(s) created)`);
  return { users };
}

async function generateSessionMarks(db, sessionCode, users, log) {
  const marker = `seed:marks:${sessionCode}`;
  if ((await db.query('SELECT 1 FROM app_settings WHERE key = $1', [marker])).rowCount) return false;
  const session = (await db.query('SELECT * FROM exam_sessions WHERE code = $1', [sessionCode])).rows[0];
  await createScripts(db, session.id);
  const isSem2 = sessionCode === 'MAY2026';
  const lenient = users.examiner3;
  const rows = (await db.query(
    `SELECT e.id AS enrolment_id, s.prn, c.code AS course_code, c.paper_questions, ac.id AS component_id, ac.code AS comp, ac.max_marks, ac.entry_mode,
            a.id AS script_id, a.examiner_id
       FROM enrolments e JOIN students s ON s.id = e.student_id JOIN courses c ON c.id = e.course_id
       JOIN assessment_components ac ON ac.course_id = c.id
       LEFT JOIN answer_scripts a ON a.enrolment_id = e.id AND a.component_id = ac.id
      WHERE e.session_id = $1 ORDER BY s.prn, c.code, ac.sort_order`,
    [session.id],
  )).rows;
  const pendingOsm = new Set(isSem2
    ? (await db.query(
      `SELECT a.id FROM answer_scripts a JOIN enrolments e ON e.id = a.enrolment_id JOIN courses c ON c.id = e.course_id
        WHERE e.session_id = $1 AND c.code = 'MA201' AND a.examiner_id = $2 ORDER BY a.id LIMIT 5`,
      [session.id, users.examiner1],
    )).rows.map((x) => x.id) : []);

  const attendance = new Map();
  for (const row of rows) {
    const idx = Number(row.prn.slice(-3));
    const prof = studentProfile(idx);
    const course = COURSES.find((c) => c.code === row.course_code);
    const r = rng(`${row.prn}-${row.course_code}-${row.comp}-${sessionCode}`);
    if (!attendance.has(row.enrolment_id)) {
      const att = clamp(Math.round(55 + prof.ability * 45 + normal(r) * 6), 40, 100);
      attendance.set(row.enrolment_id, att);
      await db.query('UPDATE enrolments SET attendance_pct = $2 WHERE id = $1 AND attendance_pct IS NULL', [row.enrolment_id, att]);
    }
    if (isSem2 && row.course_code === 'HS201' && row.comp === 'CIA') continue; // left blank for the faculty demo
    const max = Number(row.max_marks);
    let marks;
    if (row.entry_mode === 'OSM') {
      if (pendingOsm.has(row.script_id)) continue; // left for the examiner (OSM) demo
      const bias = (course.difficulty || 0) - 0.04 + (isSem2 && row.examiner_id === lenient ? 0.14 : 0);
      marks = genMarks(prof.ability, max, bias, r);
      if (isSem2 && row.prn === '2025CSE007' && row.course_code === 'CS201') marks = 6; // internal/external gap anomaly
      const qm = splitIntoQuestions(marks, row.paper_questions, r);
      await db.query(
        `UPDATE answer_scripts SET question_marks = $2, total = $3, evaluated_at = now() - interval '3 days', duration_sec = $4 WHERE id = $1 AND total IS NULL`,
        [row.script_id, JSON.stringify(qm), marks, Math.round(420 + r() * 600)],
      );
    } else {
      marks = genMarks(prof.ability, max, (course.difficulty || 0) + (row.comp === 'CIA' || row.comp === 'TW' ? 0.08 : 0), r);
      if (isSem2 && row.prn === '2025CSE007' && row.course_code === 'CS201') marks = 38;
    }
    await db.query(
      `INSERT INTO component_marks (enrolment_id, component_id, marks, is_absent) VALUES ($1,$2,$3,FALSE) ON CONFLICT (enrolment_id, component_id) DO NOTHING`,
      [row.enrolment_id, row.component_id, marks],
    );
  }
  // Marks-sheet workflow states (faculty components only)
  await db.query(
    `INSERT INTO marks_sheets (session_id, course_id, component_id, state, submitted_at, approved_at)
     SELECT $1, c.id, ac.id,
            CASE WHEN $2 AND c.code = 'HS201' AND ac.code = 'CIA' THEN 'DRAFT'
                 WHEN $2 AND c.code = 'CS201' AND ac.code = 'CIA' THEN 'SUBMITTED' ELSE 'LOCKED' END,
            CASE WHEN $2 AND c.code = 'HS201' AND ac.code = 'CIA' THEN NULL ELSE now() END,
            CASE WHEN $2 AND c.code IN ('HS201','CS201') AND ac.code = 'CIA' THEN NULL ELSE now() END
       FROM courses c JOIN assessment_components ac ON ac.course_id = c.id AND ac.entry_mode = 'FACULTY'
      WHERE c.scheme_id = $3 AND c.semester_no = $4
     ON CONFLICT (session_id, course_id, component_id) DO NOTHING`,
    [session.id, isSem2, session.scheme_id, session.semester_no],
  );
  await db.query(`INSERT INTO app_settings (key, value) VALUES ($1, 'true') ON CONFLICT (key) DO NOTHING`, [marker]);
  log(`[seed] generated marks for ${sessionCode}`);
  return true;
}

export async function seedDatabase(log = console.log) {
  const { users } = await tx(async (db) => {
    await db.query('SELECT pg_advisory_xact_lock(727003)');
    return insertMasters(db, log);
  });
  await tx(async (db) => {
    await db.query('SELECT pg_advisory_xact_lock(727003)');
    await generateSessionMarks(db, 'NOV2025', users, log);
    await generateSessionMarks(db, 'MAY2026', users, log);
  });

  // Semester I goes through the real pipeline: process → scrutiny → approve → publish
  const s1 = (await pool.query(`SELECT id, status FROM exam_sessions WHERE code = 'NOV2025'`)).rows[0];
  if (s1 && s1.status !== 'PUBLISHED') {
    await tx(async (db) => {
      await db.query('SELECT pg_advisory_xact_lock(727003)');
      const cur = (await db.query('SELECT status FROM exam_sessions WHERE id = $1', [s1.id])).rows[0].status;
      if (cur === 'PUBLISHED') return;
      await processSession(db, s1.id, SYSTEM);
      await db.query(
        `UPDATE anomaly_flags SET resolution = 'VALID', resolution_note = 'Reviewed during initial data load (seed)', resolved_at = now()
          WHERE session_id = $1 AND severity = 'WARNING' AND resolution IS NULL`,
        [s1.id],
      );
      await approveSession(db, s1.id, SYSTEM, 'Initial data load');
      await publishSession(db, s1.id, SYSTEM);
      log('[seed] Semester I results processed, approved and published');
    });
  }
  // Early-warning predictions for Semester II (before its end-semester results exist)
  const s2 = (await pool.query(`SELECT id FROM exam_sessions WHERE code = 'MAY2026'`)).rows[0];
  if (s2 && !(await pool.query('SELECT 1 FROM risk_predictions WHERE session_id = $1 LIMIT 1', [s2.id])).rowCount) {
    const out = await runRiskModel(s2.id, SYSTEM).catch((e) => ({ error: e.message }));
    log(out.error ? `[seed] risk model skipped: ${out.error}` : `[seed] early-warning model trained (F1 ${out.metrics.f1}, AUC ${out.metrics.auc}); ${out.scored} enrolments scored`);
  }
}
