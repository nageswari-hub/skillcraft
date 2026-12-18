import { Router } from 'express';
import { z } from 'zod';
import QRCode from 'qrcode';
import { db } from '../db.js';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth.js';
import { recordStudentActivity } from '../studentActivity.js';

const router = Router();

function generateCheckinCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

router.get('/', requireAuth, (req: AuthRequest, res) => {
  const cohortId = req.query.cohortId ? Number(req.query.cohortId) : null;
  let query = `
    SELECT ls.*, ch.title as cohort_title, ch.cohort_number, c.title as course_title, c.instructor_id,
           (SELECT COUNT(*) FROM attendance a WHERE a.session_id = ls.id AND a.status = 'present') as attended_count,
           (SELECT COUNT(*) FROM enrollments e WHERE e.cohort_id = ls.cohort_id) as enrolled_count,
           EXISTS(SELECT 1 FROM attendance a WHERE a.session_id = ls.id AND a.student_id = ?) as is_checked_in
    FROM live_sessions ls
    JOIN cohorts ch ON ch.id = ls.cohort_id
    JOIN courses c ON c.id = ch.course_id
  `;
  const params: Array<string | number> = [req.user!.id];
  const conditions: string[] = [];

  if (cohortId) {
    conditions.push('ls.cohort_id = ?');
    params.push(cohortId);
  }
  if (req.user!.role === 'student') {
    conditions.push('EXISTS(SELECT 1 FROM enrollments e WHERE e.cohort_id = ls.cohort_id AND e.student_id = ?)');
    params.push(req.user!.id);
  } else if (req.user!.role === 'instructor') {
    conditions.push('c.instructor_id = ?');
    params.push(req.user!.id);
  }

  if (conditions.length > 0) {
    query += ' WHERE ' + conditions.join(' AND ');
  }
  query += ' ORDER BY ls.scheduled_at DESC';

  const sessions = db.prepare(query).all(...params);
  res.json({ sessions });
});

const createSessionSchema = z.object({
  cohort_id: z.number().int(),
  module_id: z.number().int().nullable().optional(),
  title: z.string().min(3),
  scheduled_at: z.string().min(10),
  duration_min: z.number().int().min(15).max(300).default(75),
  meeting_url: z.string().default('https://meet.skillcraft.io/live-workshop'),
  status: z.enum(['scheduled', 'live', 'completed']).default('scheduled'),
});

router.post('/', requireAuth, requireRole('instructor', 'admin'), (req: AuthRequest, res) => {
  const parsed = createSessionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid session payload' });
    return;
  }
  const d = parsed.data;
  const code = generateCheckinCode();
  const info = db
    .prepare(
      'INSERT INTO live_sessions (cohort_id, module_id, title, scheduled_at, duration_min, meeting_url, checkin_code, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .run(d.cohort_id, d.module_id ?? null, d.title, d.scheduled_at, d.duration_min, d.meeting_url, code, d.status);

  res.status(201).json({ id: Number(info.lastInsertRowid), checkin_code: code });
});

router.patch('/:id/status', requireAuth, requireRole('instructor', 'admin'), (req, res) => {
  const id = Number(req.params.id);
  const status = req.body?.status;
  if (!['scheduled', 'live', 'completed'].includes(status)) {
    res.status(400).json({ error: 'Invalid status' });
    return;
  }
  db.prepare('UPDATE live_sessions SET status = ? WHERE id = ?').run(status, id);
  res.json({ ok: true, status });
});

router.post('/:id/checkin', requireAuth, (req: AuthRequest, res) => {
  const sessionId = Number(req.params.id);
  const session = db.prepare('SELECT * FROM live_sessions WHERE id = ?').get(sessionId) as
    | { id: number; cohort_id: number; checkin_code: string; status: string }
    | undefined;
  if (!session) {
    res.status(404).json({ error: 'Live session not found' });
    return;
  }

  const enrolled = db
    .prepare('SELECT id FROM enrollments WHERE cohort_id = ? AND student_id = ?')
    .get(session.cohort_id, req.user!.id);
  if (!enrolled) {
    res.status(403).json({ error: 'You are not enrolled in this cohort' });
    return;
  }

  if (session.status !== 'live') {
    res.status(400).json({ error: 'Check-in is only open while the session is LIVE' });
    return;
  }

  const suppliedCode = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
  if (!suppliedCode || suppliedCode !== session.checkin_code) {
    res.status(400).json({ error: 'Invalid check-in code. Ask your instructor for the active session code.' });
    return;
  }

  db.prepare(
    `INSERT INTO attendance (session_id, student_id, method, status)
     VALUES (?, ?, 'code', 'present')
     ON CONFLICT(session_id, student_id) DO UPDATE SET status = 'present', checked_in_at = datetime('now')`
  ).run(sessionId, req.user!.id);

  recordStudentActivity(req.user!.id, 'session_attended', sessionId);
  res.json({ ok: true, message: 'Checked in successfully!' });
});

router.get('/:id/roster', requireAuth, requireRole('instructor', 'admin'), (req, res) => {
  const sessionId = Number(req.params.id);
  const session = db.prepare('SELECT * FROM live_sessions WHERE id = ?').get(sessionId) as
    | { id: number; cohort_id: number }
    | undefined;
  if (!session) {
    res.status(404).json({ error: 'Session not found' });
    return;
  }
  const roster = db
    .prepare(
      `SELECT u.id as student_id, u.name, u.email, u.avatar_initials,
              a.status as attendance_status, a.checked_in_at, a.method
       FROM enrollments e
       JOIN users u ON u.id = e.student_id
       LEFT JOIN attendance a ON a.session_id = ? AND a.student_id = u.id
       WHERE e.cohort_id = ?
       ORDER BY u.name ASC`
    )
    .all(sessionId, session.cohort_id);
  res.json({ roster });
});

router.post('/:id/attendance', requireAuth, requireRole('instructor', 'admin'), (req, res) => {
  const sessionId = Number(req.params.id);
  const studentId = Number(req.body?.student_id);
  const present = Boolean(req.body?.present);

  if (present) {
    db.prepare(
      `INSERT INTO attendance (session_id, student_id, method, status)
       VALUES (?, ?, 'manual', 'present')
       ON CONFLICT(session_id, student_id) DO UPDATE SET status = 'present', method = 'manual', checked_in_at = datetime('now')`
    ).run(sessionId, studentId);
  } else {
    db.prepare('DELETE FROM attendance WHERE session_id = ? AND student_id = ?').run(sessionId, studentId);
  }
  res.json({ ok: true });
});

router.get('/:id/qr', requireAuth, async (req, res) => {
  const sessionId = Number(req.params.id);
  const session = db.prepare('SELECT id, title, checkin_code FROM live_sessions WHERE id = ?').get(sessionId) as
    | { id: number; title: string; checkin_code: string }
    | undefined;
  if (!session) {
    res.status(404).json({ error: 'Session not found' });
    return;
  }
  const payload = JSON.stringify({ type: 'skillcraft-checkin', sessionId: session.id, code: session.checkin_code });
  const qrDataUrl = await QRCode.toDataURL(payload, { width: 220, margin: 1 });
  res.json({ qrDataUrl, checkin_code: session.checkin_code });
});

export default router;
