import { Router } from 'express';
import { db } from '../../db.js';
import { AuthRequest } from '../../middleware/auth.js';

const router = Router();

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function formatIcsDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

function formatIcsTimestamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

// GET /api/student/calendar.ics
router.get('/', (req: AuthRequest, res) => {
  const studentId = req.user!.id;

  const rows = db
    .prepare(
      `SELECT
         m.id AS module_id,
         m.title AS module_title,
         m.summary AS module_summary,
         m.unlock_day,
         c.id AS cohort_id,
         c.title AS cohort_title,
         c.cohort_number,
         c.start_date,
         co.title AS course_title
       FROM enrollments e
       JOIN cohorts c ON c.id = e.cohort_id
       JOIN courses co ON co.id = c.course_id
       JOIN modules m ON m.course_id = co.id
       WHERE e.student_id = ?
       ORDER BY c.start_date ASC, m.sort_order ASC`
    )
    .all(studentId) as Array<{
    module_id: number;
    module_title: string;
    module_summary: string | null;
    unlock_day: number;
    cohort_id: number;
    cohort_title: string;
    cohort_number: number;
    start_date: string | null;
    course_title: string;
  }>;

  const nowStamp = formatIcsTimestamp(new Date());
  const events: string[] = [];

  for (const row of rows) {
    if (!row.start_date || typeof row.unlock_day !== 'number' || Number.isNaN(row.unlock_day)) {
      continue;
    }

    const baseDate = new Date(`${row.start_date}T00:00:00Z`);
    if (Number.isNaN(baseDate.getTime())) {
      continue;
    }

    const unlockDate = new Date(baseDate.getTime() + row.unlock_day * 86400000);
    const nextDay = new Date(unlockDate.getTime() + 86400000);

    const summary = escapeIcsText(`${row.module_title} (${row.course_title})`);
    const description = escapeIcsText(
      `Cohort: ${row.cohort_title} (#${row.cohort_number})\n` +
        `Course: ${row.course_title}\n` +
        `Unlock Day: Day ${row.unlock_day}\n` +
        (row.module_summary ? `\n${row.module_summary}` : '')
    );

    events.push(
      [
        'BEGIN:VEVENT',
        `UID:skillcraft-module-${row.cohort_id}-${row.module_id}@skillcraft.local`,
        `DTSTAMP:${nowStamp}`,
        `DTSTART;VALUE=DATE:${formatIcsDate(unlockDate)}`,
        `DTEND;VALUE=DATE:${formatIcsDate(nextDay)}`,
        `SUMMARY:${summary}`,
        `DESCRIPTION:${description}`,
        'END:VEVENT',
      ].join('\r\n')
    );
  }

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SkillCraft LMS//Student Drip Schedule//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...events,
    'END:VCALENDAR',
    '',
  ].join('\r\n');

  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="skillcraft-drip-schedule.ics"');
  res.send(icsContent);
});

export default router;
