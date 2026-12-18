import { Router } from 'express';
import PDFDocument from 'pdfkit';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();

function parseId(value: string | string[] | undefined): number | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !/^[1-9]\d*$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) ? id : null;
}

function formatUSD(cents: number): string {
  return (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

router.get('/:enrollmentId/pdf', (req: AuthRequest, res) => {
  const enrollmentId = parseId(req.params.enrollmentId);
  if (!enrollmentId) {
    res.status(400).json({ error: 'Invalid enrollment ID' });
    return;
  }

  const enrollment = db
    .prepare(
      `SELECT id, student_id, promo_code, gross_cents, discount_cents, net_cents, status, enrolled_at
       FROM enrollments
       WHERE id = ? AND student_id = ?`
    )
    .get(enrollmentId, req.user!.id) as
    | {
        id: number;
        student_id: number;
        promo_code: string | null;
        gross_cents: number;
        discount_cents: number;
        net_cents: number;
        status: string;
        enrolled_at: string | null;
      }
    | undefined;
  if (!enrollment) {
    res.status(404).json({ error: 'Enrollment receipt not found' });
    return;
  }

  const doc = new PDFDocument({
    size: 'A4',
    margin: 52,
    info: { Title: `SkillCraft tuition receipt #${enrollment.id}`, Author: 'SkillCraft' },
  });
  res.set('Cache-Control', 'private, no-store')
    .attachment(`skillcraft-tuition-receipt-${enrollment.id}.pdf`)
    .type('application/pdf');
  doc.on('error', (error) => res.destroy(error));
  doc.pipe(res);

  const width = doc.page.width - 104;
  doc.rect(52, 48, 36, 4).fill('#4338ca');
  doc.font('Helvetica-Bold').fontSize(12).fillColor('#4338ca').text('SKILLCRAFT LMS', 52, 66);
  doc.font('Helvetica-Bold').fontSize(26).fillColor('#0f172a').text('Tuition receipt', 52, 104);
  doc.font('Helvetica').fontSize(11).fillColor('#475569')
    .text(`Receipt #${enrollment.id}`, 52, 145)
    .text(`Student: ${req.user!.name}`, 52, 164)
    .text(`Enrollment date: ${enrollment.enrolled_at || 'Not recorded'}`, 52, 183)
    .text(`Enrollment status: ${enrollment.status}`, 52, 202);

  const rows = [
    ['Tuition', formatUSD(enrollment.gross_cents)],
    [`Promo code${enrollment.promo_code ? ` (${enrollment.promo_code})` : ''}`, `-${formatUSD(enrollment.discount_cents)}`],
    ['Total recorded', formatUSD(enrollment.net_cents)],
  ];
  let y = 250;
  for (const [label, value] of rows) {
    doc.font('Helvetica').fontSize(12).fillColor('#334155').text(label, 52, y, { width: width / 2 });
    doc.font('Helvetica-Bold').fillColor('#0f172a').text(value, 52 + width / 2, y, { width: width / 2, align: 'right' });
    doc.moveTo(52, y + 24).lineTo(52 + width, y + 24).strokeColor('#e2e8f0').stroke();
    y += 38;
  }
  doc.font('Helvetica').fontSize(9).fillColor('#64748b')
    .text('This receipt summarizes the tuition recorded for this enrollment.', 52, y + 18, { width });
  doc.end();
});

export default router;
