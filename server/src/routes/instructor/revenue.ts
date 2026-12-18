import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();
const id = z.string().regex(/^[1-9]\d*$/).transform(Number).refine(Number.isSafeInteger);
const filters = z.object({
  courseId: id.optional(),
  cohortId: id.optional(),
  startDate: z.string().date().optional(),
  endDate: z.string().date().optional(),
}).strict().refine(q => !q.startDate || !q.endDate || q.startDate <= q.endDate);

router.get('/revenue/breakdown', (req: AuthRequest, res) => {
  const parsed = filters.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'Check the course, cohort and date range. Start date must not follow end date.' });
    return;
  }
  const { courseId, cohortId, startDate, endDate } = parsed.data;

  // The enrollment ledger stores USD cents. Attribute refunds to the original sale.
  const rows = db.prepare(`
    SELECT c.id AS courseId, c.title AS courseName, ch.id AS cohortId, ch.title AS cohortName,
      SUM(CASE WHEN e.net_cents > 0 THEN 1 ELSE 0 END) AS paidEnrollments,
      SUM(e.gross_cents) AS grossCents,
      SUM(e.discount_cents) AS discountCents,
      SUM(COALESCE(r.refund_cents, 0)) AS refundCents,
      SUM(e.net_cents - COALESCE(r.refund_cents, 0)) AS netCents,
      SUM(e.instructor_net_cents - COALESCE(r.instructor_clawback_cents, 0)) AS instructorCents
    FROM courses c
    JOIN cohorts ch ON ch.course_id = c.id
    JOIN enrollments e ON e.cohort_id = ch.id
    LEFT JOIN admin_refunds r ON r.enrollment_id = e.id
    WHERE c.instructor_id = $owner
      AND ($course IS NULL OR c.id = $course)
      AND ($cohort IS NULL OR ch.id = $cohort)
      AND ($start IS NULL OR date(e.enrolled_at) >= $start)
      AND ($end IS NULL OR date(e.enrolled_at) <= $end)
    GROUP BY c.id, ch.id
    ORDER BY c.title, c.id, ch.start_date DESC, ch.id DESC
  `).all({
    $owner: req.user!.id, $course: courseId ?? null, $cohort: cohortId ?? null,
    $start: startDate ?? null, $end: endDate ?? null,
  });

  const totals = { paidEnrollments: 0, grossCents: 0, discountCents: 0, refundCents: 0, netCents: 0, instructorCents: 0 };
  for (const row of rows) {
    for (const key of Object.keys(totals) as Array<keyof typeof totals>) totals[key] += Number(row[key]);
  }
  res.set('Cache-Control', 'no-store').json({ currency: 'USD', totals, rows });
});

export default router;
