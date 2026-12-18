import { Router, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { invalid, pageQuery, pagination } from './validation.js';
import { courseAccess } from './teachingAssistants.js';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();
const change = z.object({
  studentId: z.number().int().positive().safe(),
  excused: z.boolean(),
}).strict();

function requireOwner(req: AuthRequest, res: Response, next: NextFunction) {
  const id = Number(req.params.id);
  if (!/^[1-9]\d*$/.test(String(req.params.id)) || !Number.isSafeInteger(id)) {
    res.status(400).json({ error: 'Invalid session ID.' });
    return;
  }
  const session = db.prepare(`
    SELECT s.id FROM live_sessions s
    JOIN cohorts ch ON ch.id = s.cohort_id JOIN courses c ON c.id = ch.course_id
    WHERE s.id = ? AND ${courseAccess('attendance')}
  `).get(id, req.user!.id);
  if (!session) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  res.set('Cache-Control', 'no-store');
  next();
}

const rosterQuery = pageQuery.extend({ status: z.enum(['present', 'absent', 'excused']).optional() });
const rosterSql = `
    SELECT u.id AS student_id, u.name, u.email, u.avatar_initials, a.method,
      CASE WHEN a.status = 'present' THEN a.checked_in_at END AS checked_in_at,
      CASE WHEN a.status = 'present' THEN 'present'
           WHEN COALESCE(o.excused, a.status = 'excused', 0) THEN 'excused'
           ELSE 'absent' END AS attendance_status
    FROM live_sessions s
    JOIN enrollments e ON e.cohort_id = s.cohort_id
    JOIN users u ON u.id = e.student_id
    LEFT JOIN attendance a ON a.session_id = s.id AND a.student_id = u.id
    LEFT JOIN instructor_attendance_overrides o ON o.session_id = s.id AND o.student_id = u.id
    WHERE s.id = ?`;
const fullRoster = (id: number) => db.prepare(rosterSql + ' ORDER BY name, student_id').all(id);

router.get('/sessions/:id/roster', requireOwner, (req, res) => {
  const parsed = rosterQuery.safeParse(req.query);
  if (!parsed.success) {
    invalid(res, parsed.error);
    return;
  }
  const id = Number(req.params.id);
  const { search, status } = parsed.data;
  const args = [search, search, status ?? '', status ?? ''];
  const matches = `(instr(lower(name), lower(?)) OR instr(lower(email), lower(?)))
    AND (? = '' OR attendance_status = ?)`;
  const counts = db.prepare(`
    SELECT COUNT(*) enrolled, COUNT(*) FILTER (WHERE ${matches}) total,
      COUNT(*) FILTER (WHERE attendance_status = 'present') present,
      COUNT(*) FILTER (WHERE attendance_status = 'excused') excused,
      COUNT(*) FILTER (WHERE attendance_status = 'absent') absent
    FROM (${rosterSql})
  `).get(...args, id)!;
  const meta = pagination(parsed.data, Number(counts.total));
  const roster = db.prepare(`
    SELECT * FROM (${rosterSql}) WHERE ${matches} ORDER BY name, student_id LIMIT ? OFFSET ?
  `).all(id, ...args, meta.limit, (meta.page - 1) * meta.limit);
  res.json({ roster, pagination: meta, summary: counts });
});

router.patch('/sessions/:id/excused', requireOwner, (req, res) => {
  const parsed = change.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a student ID and an excused flag.' });
    return;
  }
  const id = Number(req.params.id);
  const { studentId, excused } = parsed.data;
  // Apply only while enrolled and absent, without changing the check-in record.
  const result = db.prepare(`
    INSERT INTO instructor_attendance_overrides (session_id, student_id, excused)
    SELECT s.id, e.student_id, ? FROM live_sessions s
    JOIN enrollments e ON e.cohort_id = s.cohort_id
    WHERE s.id = ? AND e.student_id = ?
      AND NOT EXISTS (SELECT 1 FROM attendance a WHERE a.session_id = s.id
                      AND a.student_id = e.student_id AND a.status = 'present')
    ON CONFLICT(session_id, student_id) DO UPDATE SET excused = excluded.excused
  `).run(Number(excused), id, studentId);
  if (!result.changes) {
    res.status(409).json({ error: 'Only absent, enrolled students can be excused. Reopen the roster to refresh.' });
    return;
  }
  res.json(req.query.compact === 'true' ? { ok: true } : { roster: fullRoster(id) });
});

function csvCell(value: unknown) {
  const text = String(value ?? '');
  // Quoting protects delimiters. A leading apostrophe prevents spreadsheet evaluation.
  const safe = /^[\s\x00-\x1f]*[=+@\-＝＋－＠]|^[\t\r\n]/u.test(text) ? "'" + text : text;
  return '"' + safe.replace(/"/g, '""') + '"';
}

router.get('/sessions/:id/export.csv', requireOwner, (req, res) => {
  const id = Number(req.params.id);
  const lines = fullRoster(id).map(row =>
    [row.name, row.student_id, row.attendance_status, row.checked_in_at].map(csvCell).join(',')
  );
  lines.unshift('Student Name,Student ID,Attendance Status,Check-in Time (UTC)');
  res.attachment(`attendance-${id}.csv`).type('text/csv').send(lines.join('\r\n') + '\r\n');
});

export default router;
