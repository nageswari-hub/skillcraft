import { Router } from 'express';
import QRCode from 'qrcode';
import PDFDocument from 'pdfkit';
import { db } from '../db.js';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

function generateCertCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `SC-2026-${suffix}`;
}

router.get('/', requireAuth, (req: AuthRequest, res) => {
  if (req.user!.role === 'student') {
    const certs = db
      .prepare('SELECT * FROM certificates WHERE student_id = ? ORDER BY issued_at DESC')
      .all(req.user!.id);
    res.json({ certificates: certs });
    return;
  }
  const certs = db.prepare('SELECT * FROM certificates ORDER BY issued_at DESC').all();
  res.json({ certificates: certs });
});

router.post('/issue', requireAuth, (req: AuthRequest, res) => {
  const enrollmentId = Number(req.body?.enrollment_id);
  const enr = db
    .prepare(
      `SELECT e.*, u.name as student_name, ch.title as cohort_title, ch.id as cohort_id,
              c.title as course_title, c.id as course_id, inst.name as instructor_name
       FROM enrollments e
       JOIN users u ON u.id = e.student_id
       JOIN cohorts ch ON ch.id = e.cohort_id
       JOIN courses c ON c.id = ch.course_id
       JOIN users inst ON inst.id = c.instructor_id
       WHERE e.id = ?`
    )
    .get(enrollmentId) as
    | {
        id: number;
        student_id: number;
        cohort_id: number;
        course_id: number;
        student_name: string;
        cohort_title: string;
        course_title: string;
        instructor_name: string;
      }
    | undefined;

  if (!enr) {
    res.status(404).json({ error: 'Enrollment not found' });
    return;
  }

  if (req.user!.role === 'student' && enr.student_id !== req.user!.id) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const existing = db.prepare('SELECT * FROM certificates WHERE enrollment_id = ?').get(enrollmentId);
  if (existing) {
    res.json({ certificate: existing });
    return;
  }

  const totalMods = (db.prepare('SELECT COUNT(*) as cnt FROM modules WHERE course_id = ?').get(enr.course_id) as { cnt: number }).cnt;
  const completedMods = (
    db
      .prepare('SELECT COUNT(*) as cnt FROM module_progress WHERE enrollment_id = ? AND completed = 1')
      .get(enrollmentId) as { cnt: number }
  ).cnt;

  const progressPct = totalMods > 0 ? Math.round((completedMods / totalMods) * 100) : 100;
  if (req.user!.role === 'student' && progressPct < 50) {
    res.status(400).json({ error: `Complete at least 50% of modules before claiming certificate (currently ${progressPct}%)` });
    return;
  }

  const totalSessions = (
    db.prepare('SELECT COUNT(*) as cnt FROM live_sessions WHERE cohort_id = ?').get(enr.cohort_id) as { cnt: number }
  ).cnt;
  const attendedSessions = (
    db
      .prepare(
        `SELECT COUNT(*) as cnt FROM attendance a
         JOIN live_sessions ls ON ls.id = a.session_id
         WHERE ls.cohort_id = ? AND a.student_id = ? AND a.status = 'present'`
      )
      .get(enr.cohort_id, enr.student_id) as { cnt: number }
  ).cnt;
  const attendanceRate = totalSessions > 0 ? Math.round((attendedSessions / totalSessions) * 100) : 100;

  const avgScoreRow = db
    .prepare(
      `SELECT AVG(s.instructor_score) as avg_score
       FROM submissions s
       JOIN assignments a ON a.id = s.assignment_id
       WHERE a.cohort_id = ? AND s.student_id = ? AND s.instructor_score IS NOT NULL`
    )
    .get(enr.cohort_id, enr.student_id) as { avg_score: number | null };

  const completionScore = Math.round(avgScoreRow.avg_score ?? Math.max(85, progressPct));
  const certCode = generateCertCode();

  db.prepare(
    `INSERT INTO certificates (cert_code, enrollment_id, student_id, cohort_id, course_title, cohort_title, student_name, instructor_name, completion_score, attendance_rate, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'valid')`
  ).run(
    certCode,
    enr.id,
    enr.student_id,
    enr.cohort_id,
    enr.course_title,
    enr.cohort_title,
    enr.student_name,
    enr.instructor_name,
    completionScore,
    attendanceRate
  );

  db.prepare("UPDATE enrollments SET status = 'completed' WHERE id = ?").run(enr.id);

  const created = db.prepare('SELECT * FROM certificates WHERE cert_code = ?').get(certCode);
  res.status(201).json({ certificate: created });
});

router.get('/verify/:certCode', async (req, res) => {
  const certCode = String(req.params.certCode).trim().toUpperCase();
  const cert = db.prepare('SELECT * FROM certificates WHERE cert_code = ?').get(certCode) as
    | Record<string, unknown>
    | undefined;
  if (!cert) {
    res.status(404).json({ valid: false, error: 'Certificate ID not found in SkillCraft registry' });
    return;
  }
  const clientOrigin = (req.query.origin as string) || 'http://localhost:5173';
  const verifyUrl = `${clientOrigin}/verify/${cert.cert_code}`;
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    width: 240,
    margin: 1,
    color: { dark: '#0f172a', light: '#ffffff' },
  });

  res.json({
    valid: cert.status === 'valid',
    certificate: cert,
    verifyUrl,
    qrDataUrl,
  });
});

router.get('/:certCode/pdf', async (req, res) => {
  const certCode = String(req.params.certCode).trim().toUpperCase();
  const cert = db.prepare('SELECT * FROM certificates WHERE cert_code = ?').get(certCode) as
    | {
        cert_code: string;
        student_name: string;
        course_title: string;
        cohort_title: string;
        instructor_name: string;
        completion_score: number;
        attendance_rate: number;
        issued_at: string;
        status: string;
      }
    | undefined;

  if (!cert) {
    res.status(404).json({ error: 'Certificate not found' });
    return;
  }

  const clientOrigin = (req.query.origin as string) || 'http://localhost:5173';
  const verifyUrl = `${clientOrigin}/verify/${cert.cert_code}`;
  const qrBuffer = await QRCode.toBuffer(verifyUrl, {
    width: 140,
    margin: 1,
    color: { dark: '#0f172a', light: '#ffffff' },
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="SkillCraft-Certificate-${cert.cert_code}.pdf"`);

  const doc = new PDFDocument({ layout: 'landscape', size: 'A4', margin: 40 });
  doc.pipe(res);

  const w = doc.page.width;
  const h = doc.page.height;

  // Background & double border
  doc.rect(0, 0, w, h).fill('#f8fafc');
  doc.rect(24, 24, w - 48, h - 48).lineWidth(3).stroke('#1e293b');
  doc.rect(34, 34, w - 68, h - 68).lineWidth(1).stroke('#4f46e5');

  // Header accent bar
  doc.rect(34, 34, w - 68, 14).fill('#4f46e5');

  // Brand & title
  doc.fillColor('#4f46e5').font('Helvetica-Bold').fontSize(13).text('SKILLCRAFT · COHORT-BASED LEARNING LMS', 60, 74, {
    characterSpacing: 2,
  });

  doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(32).text('Certificate of Cohort Completion', 60, 105);

  doc.fillColor('#475569').font('Helvetica').fontSize(14).text('This verifiable credential certifies that', 60, 165);

  // Student Name
  doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(30).text(cert.student_name, 60, 195);

  doc
    .fillColor('#475569')
    .font('Helvetica')
    .fontSize(14)
    .text('has successfully completed all live workshops, drip curriculum modules, and peer-reviewed projects for', 60, 242, {
      width: w - 260,
    });

  // Course & Cohort
  doc.fillColor('#4f46e5').font('Helvetica-Bold').fontSize(22).text(cert.course_title, 60, 286);
  doc.fillColor('#334155').font('Helvetica-Bold').fontSize(14).text(cert.cohort_title, 60, 318);

  // Metrics boxes
  const boxY = 365;
  doc.roundedRect(60, boxY, 170, 58, 6).fillAndStroke('#ffffff', '#cbd5e1');
  doc.fillColor('#64748b').font('Helvetica').fontSize(10).text('COMPLETION SCORE', 74, boxY + 12);
  doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(18).text(`${cert.completion_score} / 100`, 74, boxY + 28);

  doc.roundedRect(248, boxY, 170, 58, 6).fillAndStroke('#ffffff', '#cbd5e1');
  doc.fillColor('#64748b').font('Helvetica').fontSize(10).text('LIVE ATTENDANCE', 262, boxY + 12);
  doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(18).text(`${cert.attendance_rate}%`, 262, boxY + 28);

  doc.roundedRect(436, boxY, 170, 58, 6).fillAndStroke('#ffffff', '#cbd5e1');
  doc.fillColor('#64748b').font('Helvetica').fontSize(10).text('REGISTRY STATUS', 450, boxY + 12);
  doc
    .fillColor(cert.status === 'valid' ? '#059669' : '#dc2626')
    .font('Helvetica-Bold')
    .fontSize(18)
    .text(cert.status.toUpperCase(), 450, boxY + 28);

  // Footer Signature & Metadata
  doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(14).text(cert.instructor_name, 60, 468);
  doc.moveTo(60, 464).lineTo(240, 464).lineWidth(1).stroke('#94a3b8');
  doc.fillColor('#64748b').font('Helvetica').fontSize(10).text('Lead Cohort Instructor', 60, 488);

  const issuedDate = cert.issued_at ? cert.issued_at.slice(0, 10) : new Date().toISOString().slice(0, 10);
  doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(14).text(issuedDate, 290, 468);
  doc.moveTo(290, 464).lineTo(440, 464).lineWidth(1).stroke('#94a3b8');
  doc.fillColor('#64748b').font('Helvetica').fontSize(10).text('Date Issued', 290, 488);

  // QR Code block on bottom-right
  const qrX = w - 205;
  const qrY = h - 225;
  doc.roundedRect(qrX - 12, qrY - 12, 150, 176, 8).fillAndStroke('#ffffff', '#cbd5e1');
  doc.image(qrBuffer, qrX, qrY, { width: 126, height: 126 });
  doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(10).text(cert.cert_code, qrX, qrY + 132, {
    width: 126,
    align: 'center',
  });
  doc.fillColor('#64748b').font('Helvetica').fontSize(8).text('Scan to Verify Credential', qrX, qrY + 146, {
    width: 126,
    align: 'center',
  });

  doc.end();
});

router.patch('/:certCode/status', requireAuth, requireRole('admin'), (req, res) => {
  const status = req.body?.status;
  if (!['valid', 'revoked'].includes(status)) {
    res.status(400).json({ error: 'Invalid status' });
    return;
  }
  db.prepare('UPDATE certificates SET status = ? WHERE cert_code = ?').run(status, String(req.params.certCode).toUpperCase());
  res.json({ ok: true });
});

export default router;
