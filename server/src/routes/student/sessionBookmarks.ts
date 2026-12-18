import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();

const bookmarkSchema = z.object({
  timestamp_seconds: z.number().int().min(0),
  note: z.string().trim().min(1).max(200),
}).strict();

function parseId(value: string | string[] | undefined): number | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !/^[1-9]\d*$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) ? id : null;
}

function getCompletedSession(sessionId: number, studentId: number) {
  return db
    .prepare(
      `SELECT s.id, s.duration_min
       FROM live_sessions s
       JOIN enrollments e ON e.cohort_id = s.cohort_id AND e.student_id = ?
       WHERE s.id = ? AND s.status = 'completed'`
    )
    .get(studentId, sessionId) as { id: number; duration_min: number } | undefined;
}

function validTimestamp(timestamp: number, durationMin: number): boolean {
  return timestamp <= durationMin * 60;
}

router.get('/:sessionId/bookmarks', (req: AuthRequest, res) => {
  const sessionId = parseId(req.params.sessionId);
  if (!sessionId) {
    res.status(400).json({ error: 'Invalid session ID' });
    return;
  }
  if (!getCompletedSession(sessionId, req.user!.id)) {
    res.status(404).json({ error: 'Completed session not found' });
    return;
  }

  const bookmarks = db
    .prepare(
      `SELECT id, session_id, timestamp_seconds, note, created_at, updated_at
       FROM student_session_bookmarks
       WHERE session_id = ? AND student_id = ?
       ORDER BY timestamp_seconds ASC, id ASC`
    )
    .all(sessionId, req.user!.id);
  res.json({ bookmarks });
});

router.post('/:sessionId/bookmarks', (req: AuthRequest, res) => {
  const sessionId = parseId(req.params.sessionId);
  if (!sessionId) {
    res.status(400).json({ error: 'Invalid session ID' });
    return;
  }
  const parsed = bookmarkSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid bookmark payload' });
    return;
  }
  const session = getCompletedSession(sessionId, req.user!.id);
  if (!session) {
    res.status(404).json({ error: 'Completed session not found' });
    return;
  }
  if (!validTimestamp(parsed.data.timestamp_seconds, session.duration_min)) {
    res.status(400).json({ error: 'Bookmark timestamp exceeds session duration' });
    return;
  }

  const duplicate = db
    .prepare(
      `SELECT id FROM student_session_bookmarks
       WHERE student_id = ? AND session_id = ? AND timestamp_seconds = ?`
    )
    .get(req.user!.id, sessionId, parsed.data.timestamp_seconds);
  if (duplicate) {
    res.status(409).json({ error: 'A bookmark already exists at this timestamp' });
    return;
  }

  const result = db
    .prepare(
      `INSERT INTO student_session_bookmarks (student_id, session_id, timestamp_seconds, note)
       VALUES (?, ?, ?, ?)`
    )
    .run(req.user!.id, sessionId, parsed.data.timestamp_seconds, parsed.data.note);
  const bookmark = db
    .prepare(
      `SELECT id, session_id, timestamp_seconds, note, created_at, updated_at
       FROM student_session_bookmarks
       WHERE id = ? AND student_id = ?`
    )
    .get(Number(result.lastInsertRowid), req.user!.id);
  res.status(201).json({ bookmark });
});

router.put('/:sessionId/bookmarks/:bookmarkId', (req: AuthRequest, res) => {
  const sessionId = parseId(req.params.sessionId);
  const bookmarkId = parseId(req.params.bookmarkId);
  if (!sessionId || !bookmarkId) {
    res.status(400).json({ error: 'Invalid session or bookmark ID' });
    return;
  }
  const parsed = bookmarkSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid bookmark payload' });
    return;
  }
  const session = getCompletedSession(sessionId, req.user!.id);
  if (!session) {
    res.status(404).json({ error: 'Completed session not found' });
    return;
  }
  if (!validTimestamp(parsed.data.timestamp_seconds, session.duration_min)) {
    res.status(400).json({ error: 'Bookmark timestamp exceeds session duration' });
    return;
  }

  const existing = db
    .prepare('SELECT id FROM student_session_bookmarks WHERE id = ? AND student_id = ? AND session_id = ?')
    .get(bookmarkId, req.user!.id, sessionId);
  if (!existing) {
    res.status(404).json({ error: 'Bookmark not found' });
    return;
  }
  const duplicate = db
    .prepare(
      `SELECT id FROM student_session_bookmarks
       WHERE student_id = ? AND session_id = ? AND timestamp_seconds = ? AND id != ?`
    )
    .get(req.user!.id, sessionId, parsed.data.timestamp_seconds, bookmarkId);
  if (duplicate) {
    res.status(409).json({ error: 'A bookmark already exists at this timestamp' });
    return;
  }

  db.prepare(
    `UPDATE student_session_bookmarks
     SET timestamp_seconds = ?, note = ?, updated_at = datetime('now')
     WHERE id = ? AND student_id = ? AND session_id = ?`
  ).run(parsed.data.timestamp_seconds, parsed.data.note, bookmarkId, req.user!.id, sessionId);
  const bookmark = db
    .prepare(
      `SELECT id, session_id, timestamp_seconds, note, created_at, updated_at
       FROM student_session_bookmarks
       WHERE id = ? AND student_id = ?`
    )
    .get(bookmarkId, req.user!.id);
  res.json({ bookmark });
});

router.delete('/:sessionId/bookmarks/:bookmarkId', (req: AuthRequest, res) => {
  const sessionId = parseId(req.params.sessionId);
  const bookmarkId = parseId(req.params.bookmarkId);
  if (!sessionId || !bookmarkId) {
    res.status(400).json({ error: 'Invalid session or bookmark ID' });
    return;
  }
  if (!getCompletedSession(sessionId, req.user!.id)) {
    res.status(404).json({ error: 'Completed session not found' });
    return;
  }

  const result = db
    .prepare('DELETE FROM student_session_bookmarks WHERE id = ? AND student_id = ? AND session_id = ?')
    .run(bookmarkId, req.user!.id, sessionId);
  if (Number(result.changes) === 0) {
    res.status(404).json({ error: 'Bookmark not found' });
    return;
  }
  res.json({ ok: true, id: bookmarkId });
});

export default router;
