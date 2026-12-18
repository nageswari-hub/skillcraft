import type { Response } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const sessionId = z.string().regex(/^[1-9]\d*$/).transform(Number).refine(Number.isSafeInteger);
const ratingInput = z.object({
  rating: z.number().int().min(1).max(5),
  feedback: z.string().trim().max(3000).default(''),
}).strict();

export function submitRating(req: AuthRequest, res: Response) {
  const id = sessionId.safeParse(req.params.id);
  const input = ratingInput.safeParse(req.body);
  if (!id.success || !input.success) {
    res.status(400).json({ error: 'Provide a valid session, a whole rating from 1 to 5 and up to 3000 characters of feedback.' });
    return;
  }
  const result = db.prepare(`
    INSERT INTO instructor_session_ratings (session_id, student_id, rating, feedback)
    SELECT s.id, e.student_id, ?, ? FROM live_sessions s
    JOIN enrollments e ON e.cohort_id = s.cohort_id
    WHERE s.id = ? AND s.status = 'completed' AND e.student_id = ?
    ON CONFLICT(session_id, student_id) DO NOTHING
  `).run(input.data.rating, input.data.feedback, id.data, req.user!.id);
  if (!result.changes) {
    res.status(409).json({ error: 'Already rated or unavailable for feedback.' });
    return;
  }
  res.status(201).json({ ok: true });
}

export function feedbackSummary(req: AuthRequest, res: Response) {
  const id = sessionId.safeParse(req.params.id);
  if (!id.success) {
    res.status(400).json({ error: 'Invalid session ID.' });
    return;
  }
  const owned = db.prepare(`
    SELECT 1 FROM live_sessions s JOIN cohorts ch ON ch.id = s.cohort_id
    JOIN courses c ON c.id = ch.course_id WHERE s.id = ? AND c.instructor_id = ?
  `).get(id.data, req.user!.id);
  if (!owned) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  const rows = db.prepare(`
    SELECT rating, feedback, created_at FROM instructor_session_ratings
    WHERE session_id = ? ORDER BY created_at DESC, student_id DESC
  `).all(id.data) as { rating: number; feedback: string; created_at: string }[];
  const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let sum = 0;
  for (const { rating } of rows) {
    distribution[rating]++;
    sum += rating;
  }
  const totalResponses = rows.length;
  res.json({
    totalResponses, distribution,
    averageRating: totalResponses ? Number((sum / totalResponses).toFixed(2)) : null,
    csat: totalResponses ? Number(((distribution[4] + distribution[5]) * 100 / totalResponses).toFixed(1)) : null,
    comments: rows.filter(row => row.feedback.trim()),
  });
}
