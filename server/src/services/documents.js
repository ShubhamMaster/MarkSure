/**
 * Signed, versioned, QR-verifiable documents ("E-verification").
 * canonical JSON -> SHA-256 -> Ed25519 signature. Re-issue creates version n+1 and marks version n SUPERSEDED.
 */
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { config } from '../config.js';
import { sha256, stableStringify, signHash, verifySignature, randomCode, toPlainJson } from '../lib/crypto.js';
import { audit } from '../lib/audit.js';
import { notFound } from '../lib/http.js';

export async function getUniversity(db) {
  const { rows } = await db.query(`SELECT value FROM app_settings WHERE key = 'university'`);
  return rows[0]?.value || { name: 'MarkSure University', shortName: 'MSU', address: '', controllerName: 'Controller of Examinations' };
}

async function buildCanonical(db, semesterResultId) {
  const sr = (await db.query(
    `SELECT sr.*, s.prn, s.full_name, s.mother_name, s.abc_id, p.name AS programme, es.name AS session_name, es.code AS session_code
       FROM semester_results sr JOIN students s ON s.id = sr.student_id JOIN programmes p ON p.id = s.programme_id
       JOIN exam_sessions es ON es.id = sr.session_id WHERE sr.id = $1`,
    [semesterResultId],
  )).rows[0];
  if (!sr) throw notFound('Semester result not found');
  const courses = (await db.query(
    `SELECT c.code, c.title, cr.credits, cr.credits_earned, cr.internal, cr.external, cr.grace, cr.final_total, cr.max_total, cr.grade, cr.grade_point
       FROM course_results cr JOIN enrolments e ON e.id = cr.enrolment_id JOIN courses c ON c.id = e.course_id
      WHERE e.session_id = $1 AND e.student_id = $2 AND cr.is_current ORDER BY c.code`,
    [sr.session_id, sr.student_id],
  )).rows;
  return {
    sr,
    canonical: toPlainJson({
      docType: 'SEMESTER_GRADE_CARD',
      prn: sr.prn, name: sr.full_name, motherName: sr.mother_name, abcId: sr.abc_id,
      programme: sr.programme, semester: sr.semester_no, session: sr.session_name, sessionCode: sr.session_code,
      courses: courses.map((c) => ({
        code: c.code, title: c.title, credits: c.credits, earned: c.credits_earned, internal: c.internal, external: c.external,
        grace: c.grace, total: c.final_total, max: c.max_total, grade: c.grade, gp: c.grade_point,
      })),
      sgpa: sr.sgpa, cgpa: sr.cgpa, percentage: sr.percentage, creditsEarned: sr.credits_earned, creditsRegistered: sr.credits_registered,
      result: sr.result_status, classAward: sr.class_award, resultVersion: sr.version,
    }),
  };
}

export async function issueSemesterDocument(db, semesterResultId, actor = null) {
  const { sr, canonical } = await buildCanonical(db, semesterResultId);
  const prev = (await db.query(
    `SELECT id, version FROM documents WHERE student_id = $1 AND session_id = $2 AND doc_type = 'SEMESTER_GRADE_CARD' ORDER BY version DESC LIMIT 1`,
    [sr.student_id, sr.session_id],
  )).rows[0];
  const version = (prev?.version || 0) + 1;
  const docNo = `MS-${sr.session_code}-${randomCode(4)}`;
  const issuedAt = new Date().toISOString();
  const body = { ...canonical, docNo, version, issuedAt };
  const docHash = sha256(stableStringify(body));
  const { signature, kid } = signHash(docHash);
  const ins = await db.query(
    `INSERT INTO documents (doc_no, doc_type, student_id, semester_result_id, session_id, version, canonical, doc_hash, signature, key_id, issued_at)
     VALUES ($1,'SEMESTER_GRADE_CARD',$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
    [docNo, sr.student_id, sr.id, sr.session_id, version, JSON.stringify(body), docHash, signature, kid, issuedAt],
  );
  if (prev) {
    await db.query(
      `UPDATE documents SET status = 'SUPERSEDED', superseded_by = $1 WHERE student_id = $2 AND session_id = $3 AND doc_type = 'SEMESTER_GRADE_CARD' AND status = 'VALID' AND id <> $1`,
      [ins.rows[0].id, sr.student_id, sr.session_id],
    );
  }
  await audit(db, { actor, entity: 'document', entityId: docNo, action: prev ? 'DOCUMENT_REISSUED' : 'DOCUMENT_ISSUED', after: { docNo, version, docHash, kid } });
  return { id: ins.rows[0].id, docNo, version };
}

/** Full verification: stored hash, signature, and comparison with LIVE result data (detects silent DB edits). */
export async function verifyDocument(db, docNo) {
  const doc = (await db.query('SELECT * FROM documents WHERE doc_no = $1', [docNo])).rows[0];
  if (!doc) return { status: 'NOT_FOUND', docNo };
  const recomputed = sha256(stableStringify(doc.canonical));
  const hashValid = recomputed === doc.doc_hash;
  const signatureValid = await verifySignature(db, doc.key_id, doc.doc_hash, doc.signature);
  let liveDataMatch = null;
  if (doc.status === 'VALID' && doc.semester_result_id) {
    const live = await buildCanonical(db, doc.semester_result_id).catch(() => null);
    if (live) {
      const { docNo: _d, version: _v, issuedAt: _i, ...stored } = doc.canonical;
      liveDataMatch = stableStringify(stored) === stableStringify(live.canonical);
    }
  }
  let status = doc.status;
  if (!hashValid || !signatureValid || liveDataMatch === false) status = 'TAMPERED';
  let latest = null;
  if (doc.status === 'SUPERSEDED') {
    latest = (await db.query(
      `SELECT doc_no, version, issued_at FROM documents WHERE student_id = $1 AND session_id = $2 AND doc_type = $3 AND status = 'VALID' ORDER BY version DESC LIMIT 1`,
      [doc.student_id, doc.session_id, doc.doc_type],
    )).rows[0] || null;
  }
  const c = doc.canonical;
  return {
    status, docNo, documentId: doc.id, docType: doc.doc_type, version: doc.version, issuedAt: doc.issued_at,
    checks: { hashValid, signatureValid, liveDataMatch, keyId: doc.key_id, algorithm: 'Ed25519 over SHA-256' },
    latest,
    holder: {
      name: c.name, prn: c.prn, programme: c.programme, semester: c.semester, session: c.session,
      sgpa: c.sgpa, cgpa: c.cgpa, result: c.result, classAward: c.classAward, creditsEarned: c.creditsEarned,
    },
  };
}

// ----------------------------------------------------------------------------------------------- PDFs

function header(pdf, uni, title) {
  pdf.rect(0, 0, pdf.page.width, 70).fill('#0f3b66');
  pdf.fillColor('#ffffff').font('Helvetica-Bold').fontSize(16).text(uni.name, 40, 18, { width: pdf.page.width - 80, align: 'center' });
  pdf.font('Helvetica').fontSize(9).text(uni.address || '', 40, 40, { width: pdf.page.width - 80, align: 'center' });
  pdf.fillColor('#0f3b66').font('Helvetica-Bold').fontSize(13).text(title, 40, 85, { width: pdf.page.width - 80, align: 'center' });
  pdf.fillColor('#000000');
}

function watermark(pdf, text, color = '#c0392b') {
  pdf.save();
  pdf.rotate(-35, { origin: [pdf.page.width / 2, pdf.page.height / 2] });
  pdf.fillColor(color).opacity(0.12).font('Helvetica-Bold').fontSize(80)
    .text(text, 0, pdf.page.height / 2 - 40, { width: pdf.page.width, align: 'center' });
  pdf.restore();
  pdf.opacity(1).fillColor('#000000');
}

export async function streamMarksheetPdf(db, doc, res) {
  const uni = await getUniversity(db);
  const c = doc.canonical;
  const verifyUrl = `${config.publicBaseUrl}/verify/${doc.doc_no}`;
  const qr = await QRCode.toBuffer(verifyUrl, { margin: 1, width: 220 });
  const pdf = new PDFDocument({ size: 'A4', margin: 40, info: { Title: `Grade Card ${doc.doc_no}`, Author: uni.name } });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${doc.doc_no}.pdf"`);
  pdf.pipe(res);

  header(pdf, uni, `SEMESTER GRADE CARD — ${c.session}`);
  if (doc.status !== 'VALID') watermark(pdf, doc.status);

  let y = 112;
  const info = [
    ['Name', c.name], ['PRN', c.prn], ['Programme', c.programme], ['Semester', String(c.semester)],
    ["Mother's name", c.motherName || '-'], ['ABC ID', c.abcId || '-'],
  ];
  pdf.fontSize(10);
  info.forEach(([k, v], i) => {
    const x = i % 2 === 0 ? 40 : 300;
    if (i % 2 === 0 && i > 0) y += 16;
    pdf.font('Helvetica-Bold').text(`${k}:`, x, y, { continued: true }).font('Helvetica').text(` ${v}`);
  });
  y += 28;

  const cols = [
    { h: 'Code', w: 60 }, { h: 'Course', w: 170 }, { h: 'Cr', w: 30 }, { h: 'Int', w: 38 }, { h: 'Ext', w: 38 },
    { h: 'Total', w: 50 }, { h: 'Grade', w: 45 }, { h: 'GP', w: 30 }, { h: 'Earned', w: 44 },
  ];
  const drawRow = (vals, yy, bold = false, fill = null) => {
    let x = 40;
    if (fill) pdf.rect(40, yy - 3, 515, 16).fill(fill).fillColor('#000000');
    pdf.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9);
    vals.forEach((v, i) => { pdf.text(String(v ?? '-'), x + 3, yy, { width: cols[i].w - 6, lineBreak: false, ellipsis: true }); x += cols[i].w; });
  };
  drawRow(cols.map((c2) => c2.h), y, true, '#e8eef5');
  y += 18;
  for (const co of c.courses) {
    const total = co.total === null || co.total === undefined ? 'RR' : `${co.total}${co.grace > 0 ? '*' : ''}/${co.max}`;
    drawRow([co.code, co.title, co.credits, co.internal, co.external, total, co.grade ?? 'RR', co.gp ?? '-', co.earned], y);
    y += 16;
    pdf.moveTo(40, y - 3).lineTo(555, y - 3).strokeColor('#dddddd').stroke();
  }
  y += 10;
  pdf.font('Helvetica-Bold').fontSize(11);
  pdf.text(`SGPA: ${c.sgpa ?? '-'}`, 40, y).text(`CGPA: ${c.cgpa ?? '-'}`, 160, y).text(`Credits: ${c.creditsEarned}/${c.creditsRegistered}`, 280, y);
  y += 18;
  pdf.text(`Result: ${c.result}${c.classAward ? ` — ${c.classAward}` : ''}`, 40, y);
  y += 16;
  pdf.font('Helvetica').fontSize(8).fillColor('#555555').text('* Grace marks applied as per ordinance.   RR = Result Reserved.   Int/Ext = internal/external marks.', 40, y);

  const boxY = 600;
  pdf.image(qr, 40, boxY, { width: 110 });
  pdf.fillColor('#000000').font('Helvetica-Bold').fontSize(9).text('Scan to verify authenticity', 160, boxY + 4);
  pdf.font('Helvetica').fontSize(8)
    .text(`Document No: ${doc.doc_no}   Version: ${doc.version}   Status: ${doc.status}`, 160, boxY + 20)
    .text(`Issued: ${new Date(doc.issued_at).toLocaleString('en-IN')}`, 160, boxY + 34)
    .text(`SHA-256: ${doc.doc_hash}`, 160, boxY + 48, { width: 390 })
    .text(`Signed with Ed25519 key ${doc.key_id}`, 160, boxY + 72)
    .text(`Verify online: ${verifyUrl}`, 160, boxY + 86, { width: 390 });
  pdf.font('Helvetica-Bold').fontSize(9).text(uni.controllerName || 'Controller of Examinations', 380, 740, { width: 175, align: 'center' });
  pdf.font('Helvetica').fontSize(7).fillColor('#666666').text('This is a digitally signed, computer-generated document. No physical signature is required.', 40, 780, { width: 515, align: 'center' });
  pdf.end();
}

export async function streamScanCopyPdf(db, item, res) {
  const uni = await getUniversity(db);
  const pdf = new PDFDocument({ size: 'A4', margin: 40 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="answer-book-${item.dummy_no}.pdf"`);
  pdf.pipe(res);
  header(pdf, uni, 'COPY OF EVALUATED ANSWER BOOK');
  watermark(pdf, `ISSUED TO ${item.prn}`, '#1f6feb');
  let y = 115;
  pdf.fontSize(10);
  [['Course', `${item.course_code} — ${item.course_title}`], ['PRN', item.prn], ['Answer book (masked) no.', item.dummy_no], ['Barcode', item.barcode],
    ['Pages', String(item.pages)], ['Issued on', new Date().toLocaleString('en-IN')]].forEach(([k, v]) => {
    pdf.font('Helvetica-Bold').text(`${k}: `, 40, y, { continued: true }).font('Helvetica').text(v);
    y += 16;
  });
  y += 10;
  pdf.font('Helvetica-Bold').fontSize(11).text('Question-wise marks awarded by the examiner', 40, y);
  y += 20;
  const qs = item.paper_questions || [];
  pdf.fontSize(10);
  pdf.rect(40, y - 4, 300, 18).fill('#e8eef5').fillColor('#000000');
  pdf.font('Helvetica-Bold').text('Question', 46, y).text('Max', 160, y).text('Awarded', 240, y);
  y += 20;
  let total = 0;
  for (const q of qs) {
    const m = item.question_marks?.[q.q];
    total += Number(m || 0);
    pdf.font('Helvetica').text(q.q, 46, y).text(String(q.max), 160, y).text(m === undefined || m === null ? 'Not attempted' : String(m), 240, y);
    y += 16;
  }
  pdf.font('Helvetica-Bold').text('Total', 46, y + 4).text(String(item.max_marks), 160, y + 4).text(String(Math.round(total * 100) / 100), 240, y + 4);
  y += 40;
  pdf.font('Helvetica').fontSize(8).fillColor('#555555').text(
    'Examiner identity is masked as per university rules. In a deployment with on-screen marking, the scanned pages of the answer book '
    + 'with examiner annotations are appended after this summary page. This copy is for the personal use of the candidate only.',
    40, y, { width: 515 },
  );
  pdf.end();
}
