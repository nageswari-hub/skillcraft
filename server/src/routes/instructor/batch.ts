import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();
const day = 86400000;
const iso = (date: Date) => date.toISOString().slice(0, 10);
const batch = z.object({
  courseId: z.number().int().safe().positive(),
  startDate: z.string().date(),
  count: z.number().int().min(1).max(52).default(3),
  capacity: z.number().int().safe().min(5),
  frequency: z.enum(['monthly', 'biweekly']),
  preview: z.boolean().default(false),
}).strict();

function occurrence(anchor: Date, index: number, frequency: 'monthly' | 'biweekly') {
  const date = new Date(anchor);
  if (frequency === 'biweekly') {
    date.setUTCDate(date.getUTCDate() + index * 14);
  } else {
    // Anchor each month independently so Jan 31 becomes Feb 28/29, then Mar 31.
    date.setUTCMonth(anchor.getUTCMonth() + index + 1, 0);
    date.setUTCDate(Math.min(anchor.getUTCDate(), date.getUTCDate()));
  }
  return date;
}

router.post('/cohorts/batch', (req: AuthRequest, res, next) => {
  const parsed = batch.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Choose a valid course, date, frequency, 1-52 cohorts and at least 5 seats.' });
    return;
  }
  const { courseId, startDate, count, capacity, frequency, preview } = parsed.data;
  db.exec(preview ? 'BEGIN' : 'BEGIN IMMEDIATE');
  try {
    const course = db.prepare('SELECT instructor_id FROM courses WHERE id = ?').get(courseId);
    if (!course || course.instructor_id !== req.user!.id) {
      db.exec('ROLLBACK');
      res.status(course ? 403 : 404).json({ error: 'Course unavailable.' });
      return;
    }

    const existing = db.prepare(`
      SELECT cohort_number, start_date, end_date, price_cents, schedule_label
      FROM cohorts WHERE course_id = ? ORDER BY cohort_number DESC
    `).all(courseId) as Array<{
      cohort_number: number; start_date: string; end_date: string; price_cents: number; schedule_label: string;
    }>;
    const latest = existing[0];
    const span = latest ? Date.parse(latest.end_date) - Date.parse(latest.start_date) : 0;
    const duration = span > 0 ? span : 28 * day;
    const price = latest?.price_cents ?? 44900;
    const schedule = latest?.schedule_label ?? 'Tue & Thu · 7:00 PM IST';
    const taken = new Set(existing.map(row => row.start_date));
    const today = iso(new Date());
    const anchor = new Date(startDate);
    const cohorts = Array.from({ length: count }, (_, index) => {
      const number = (latest?.cohort_number ?? 0) + index + 1;
      const start = occurrence(anchor, index, frequency);
      const end = new Date(start.getTime() + duration);
      return {
        cohort_number: number, title: `Cohort ${number}`, start_date: iso(start), end_date: iso(end),
        status: iso(end) < today ? 'completed' : iso(start) > today ? 'upcoming' : 'active',
      };
    });
    const conflict = cohorts.find(row => taken.has(row.start_date));
    if (conflict || cohorts.some(row => row.end_date.startsWith('+'))) {
      db.exec('ROLLBACK');
      res.status(conflict ? 409 : 400).json({
        error: conflict ? `A cohort already starts on ${conflict.start_date}. Choose another date.` : 'Dates exceed the supported range.',
      });
      return;
    }
    if (!preview) {
      const insert = db.prepare(`
        INSERT INTO cohorts (course_id, cohort_number, title, start_date, end_date, price_cents, capacity, status, schedule_label)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const c of cohorts) {
        insert.run(courseId, c.cohort_number, c.title, c.start_date, c.end_date, price, capacity, c.status, schedule);
      }
    }
    db.exec('COMMIT');
    res.status(preview ? 200 : 201).json({ cohorts, price_cents: price, schedule_label: schedule });
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    next(error);
  }
});

export default router;
