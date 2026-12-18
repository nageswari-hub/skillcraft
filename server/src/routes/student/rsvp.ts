import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();

const rsvpSchema = z
  .object({
    session_id: z.number().int().positive(),
    attending: z.boolean().optional(),
    remind_me: z.boolean().optional(),
  })
  .strict()
  .refine((value) => value.attending !== undefined || value.remind_me !== undefined);

router.get('/', (req: AuthRequest, res) => {
  const rsvps = db
    .prepare(
      `SELECT r.session_id, r.attending, r.remind_me
       FROM student_session_rsvps r
       JOIN live_sessions s ON s.id = r.session_id
       JOIN enrollments e ON e.cohort_id = s.cohort_id AND e.student_id = r.student_id
       WHERE r.student_id = ? AND s.status = 'scheduled'
       ORDER BY s.scheduled_at ASC`
    )
    .all(req.user!.id);

  res.json({ rsvps });
});

router.post('/', (req: AuthRequest, res) => {
  const parsed = rsvpSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a session ID and RSVP or reminder setting.' });
    return;
  }

  const { session_id: sessionId, attending: attendingInput, remind_me: remindInput } = parsed.data;
  const session = db
    .prepare(
      `SELECT s.status, s.scheduled_at
       FROM live_sessions s
       JOIN enrollments e ON e.cohort_id = s.cohort_id AND e.student_id = ?
       WHERE s.id = ?`
    )
    .get(req.user!.id, sessionId) as { status: string; scheduled_at: string } | undefined;

  if (!session) {
    res.status(404).json({ error: 'Enrolled workshop not found' });
    return;
  }

  const scheduledAt = Date.parse(session.scheduled_at);
  if (session.status !== 'scheduled' || !Number.isFinite(scheduledAt) || scheduledAt <= Date.now()) {
    res.status(400).json({ error: 'RSVPs are only available for upcoming workshops' });
    return;
  }

  const existing = db
    .prepare('SELECT attending, remind_me FROM student_session_rsvps WHERE student_id = ? AND session_id = ?')
    .get(req.user!.id, sessionId) as { attending: number; remind_me: number } | undefined;
  const attending = attendingInput === undefined ? existing?.attending ?? 0 : Number(attendingInput);
  const remindMe = attending
    ? remindInput === undefined
      ? existing?.remind_me ?? 0
      : Number(remindInput)
    : 0;

  if (remindInput === true && !attending) {
    res.status(400).json({ error: 'RSVP as attending before enabling reminders' });
    return;
  }

  db.prepare(
    `INSERT INTO student_session_rsvps (student_id, session_id, attending, remind_me)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(student_id, session_id) DO UPDATE SET
       attending = excluded.attending,
       remind_me = excluded.remind_me,
       updated_at = datetime('now')`
  ).run(req.user!.id, sessionId, attending, remindMe);

  res.json({
    rsvp: {
      session_id: sessionId,
      attending,
      remind_me: remindMe,
    },
  });
});

export default router;
