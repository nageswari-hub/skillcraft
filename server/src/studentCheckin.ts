import { db } from './db.js';
import { recordStudentActivity } from './studentActivity.js';

export type StudentCheckinResult =
  | { ok: true; message: string }
  | { ok: false; status: number; error: string };

export function checkInStudent(studentId: number, sessionId: number, rawCode: unknown): StudentCheckinResult {
  const session = db.prepare('SELECT id, cohort_id, checkin_code, status FROM live_sessions WHERE id = ?').get(sessionId) as
    | { id: number; cohort_id: number; checkin_code: string; status: string }
    | undefined;
  if (!session) return { ok: false, status: 404, error: 'Live session not found' };

  const enrolled = db
    .prepare('SELECT id FROM enrollments WHERE cohort_id = ? AND student_id = ?')
    .get(session.cohort_id, studentId);
  if (!enrolled) return { ok: false, status: 403, error: 'You are not enrolled in this cohort' };

  if (session.status !== 'live') {
    return { ok: false, status: 400, error: 'Check-in is only open while the session is LIVE' };
  }

  const suppliedCode = typeof rawCode === 'string' ? rawCode.trim().toUpperCase() : '';
  if (!suppliedCode || suppliedCode !== session.checkin_code) {
    return {
      ok: false,
      status: 400,
      error: 'Invalid check-in code. Ask your instructor for the active session code.',
    };
  }

  db.prepare(
    `INSERT INTO attendance (session_id, student_id, method, status)
     VALUES (?, ?, 'code', 'present')
     ON CONFLICT(session_id, student_id) DO UPDATE SET status = 'present', checked_in_at = datetime('now')`
  ).run(sessionId, studentId);

  recordStudentActivity(studentId, 'session_attended', sessionId);
  return { ok: true, message: 'Checked in successfully!' };
}
