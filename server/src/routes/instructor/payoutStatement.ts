import { Router } from 'express';
import PDFDocument from 'pdfkit';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();

function dateLabel(value: string | null) {
  if (!value) return 'Not recorded';
  const date = new Date(value.includes('T') ? value : value.replace(' ', 'T') + 'Z');
  return Number.isNaN(date.getTime()) ? 'Not recorded' : date.toLocaleDateString('en-US', {
    month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC',
  });
}

router.get('/payouts/:id/statement.pdf', (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!/^[1-9]\d*$/.test(String(req.params.id)) || !Number.isSafeInteger(id)) {
    res.status(400).json({ error: 'Invalid payout ID.' });
    return;
  }
  // Only select statement fields. Payment references and free-text notes stay private.
  const payout = db.prepare(`
    SELECT u.name, p.amount_cents, p.status, p.requested_at, p.processed_at
    FROM payouts p JOIN users u ON u.id = p.instructor_id
    WHERE p.id = ? AND p.instructor_id = ?
  `).get(id, req.user!.id) as {
    name: string; amount_cents: number; status: string; requested_at: string | null; processed_at: string | null;
  } | undefined;
  if (!payout) {
    res.status(404).json({ error: 'Payout not found.' });
    return;
  }

  const paid = payout.status === 'paid';
  const amount = (payout.amount_cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
  const doc = new PDFDocument({ size: 'A4', margin: 48, info: { Title: `SkillCraft payout statement #${id}` } });
  res.set('Cache-Control', 'private, no-store').attachment(`skillcraft-payout-${id}.pdf`).type('application/pdf');
  doc.on('error', error => res.destroy(error));
  doc.pipe(res);

  const width = doc.page.width - 96;
  const ink = '#0f172a';
  const indigo = '#4338ca';
  const muted = '#475569';
  const label = (text: string, y: number) =>
    doc.font('Helvetica-Bold').fontSize(10).fillColor(indigo).text(text, 48, y, { characterSpacing: 1 });
  const row = (key: string, value: string, y: number) => {
    doc.font('Helvetica').fontSize(11).fillColor(muted).text(key, 48, y);
    doc.font('Helvetica-Bold').fillColor(ink).text(value, 208, y, { width: width - 160, align: 'right' });
    doc.moveTo(48, y + 23).lineTo(48 + width, y + 23).strokeColor('#e2e8f0').stroke();
  };

  doc.rect(48, 46, 32, 4).fill(indigo);
  label('SKILLCRAFT LMS', 64);
  doc.font('Helvetica-Bold').fontSize(28).fillColor(ink).text('Payout statement', 48, 94);
  label('INSTRUCTOR', 158);
  doc.font('Helvetica').fontSize(15).fillColor(ink).text(payout.name, 48, 178, { width });
  const top = doc.y + 32;
  row('Payout ID', `#${id}`, top);
  row('Payment status', payout.status.toUpperCase(), top + 38);
  row('Requested', dateLabel(payout.requested_at), top + 76);
  row('Payout date', paid ? dateLabel(payout.processed_at) : 'Not yet paid', top + 114);
  row('Currency', 'USD', top + 152);

  label('PAYOUT DETAILS', top + 208);
  row('Gross earnings', 'Not itemized', top + 236);
  row('Deductions', 'Not itemized', top + 274);
  doc.roundedRect(48, top + 316, width, 62, 8).fill('#eef2ff');
  doc.font('Helvetica-Bold').fontSize(12).fillColor(indigo)
    .text(paid ? 'Net payout' : 'Requested payout', 64, top + 341);
  doc.fontSize(20).text(amount, 208, top + 336, { width: width - 176, align: 'right' });
  doc.font('Helvetica').fontSize(10).fillColor(muted).text(
    'Gross earnings and deductions are not itemized for individual payouts.' +
    (paid ? '' : ' This statement does not confirm payment.'),
    48, top + 400, { width, lineGap: 4 }
  );
  doc.end();
});

export default router;
