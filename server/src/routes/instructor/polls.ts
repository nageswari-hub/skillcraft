import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import { type AuthRequest, requireRole } from '../../middleware/auth.js';

const router = Router({ mergeParams: true });
const choices = z.array(z.string().trim().min(1).max(120)).min(2).max(8)
  .refine(values => new Set(values.map(v => v.toLowerCase())).size === values.length);
const pollInput = z.object({
  type: z.enum(['multiple_choice', 'pulse']),
  question: z.string().trim().min(1).max(300),
  options: choices.optional(),
}).strict().refine(p => p.type === 'pulse' || p.options);
const voteInput = z.object({ optionIndex: z.number().int().min(0).max(7) }).strict();
const validId = (value: string) => /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value));

router.use(requireRole('instructor', 'student'), (req: AuthRequest, res, next) => {
  if (!validId(String(req.params.id))) {
    res.status(400).json({ error: 'Invalid session ID.' });
    return;
  }
  const user = req.user!;
  const session = db.prepare(`
    SELECT s.status, c.instructor_id,
      EXISTS(SELECT 1 FROM enrollments e WHERE e.cohort_id = s.cohort_id
        AND e.student_id = ? AND e.status = 'active') AS enrolled,
      (SELECT COUNT(*) FROM enrollments e WHERE e.cohort_id = s.cohort_id AND e.status = 'active') AS eligible
    FROM live_sessions s JOIN cohorts ch ON ch.id = s.cohort_id
    JOIN courses c ON c.id = ch.course_id WHERE s.id = ?
  `).get(user.id, Number(req.params.id));
  if (!session || (user.role === 'student' ? !session.enrolled : session.instructor_id !== user.id)) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  res.locals.session = session;
  res.set('Cache-Control', 'no-store');
  next();
});

router.param('pollId', (_req, res, next, id) => {
  if (!validId(id)) {
    res.status(400).json({ error: 'Invalid poll ID.' });
    return;
  }
  next();
});

router.get('/', (req: AuthRequest, res) => {
  const { eligible, status } = res.locals.session;
  const rows = db.prepare(`
    SELECT p.id, p.question, p.type, p.options, p.status,
      COUNT(v.student_id) AS totalVotes,
      json_group_array(v.option_index) FILTER (WHERE v.student_id IS NOT NULL) AS votes
    FROM instructor_polls p LEFT JOIN instructor_poll_votes v ON v.poll_id = p.id
    WHERE p.session_id = ? AND (? = 'instructor' OR (p.status = 'active' AND ? = 'live'))
    GROUP BY p.id ORDER BY p.id DESC
  `).all(Number(req.params.id), req.user!.role, status);
  const polls = rows.map(({ options, votes, totalVotes, ...poll }) => {
    const labels: string[] = JSON.parse(String(options));
    const counts = labels.map(() => 0);
    for (const index of JSON.parse(String(votes))) counts[index]++;
    const total = Number(totalVotes);
    return {
      ...poll, totalVotes: total,
      participation: eligible ? Math.round(total * 100 / eligible) : 0,
      options: labels.map((label, i) => ({
        label, count: counts[i], percentage: total ? Math.round(counts[i] * 100 / total) : 0,
      })),
    };
  });
  res.json({ polls, eligible });
});

router.post('/:pollId/vote', requireRole('student'), (req: AuthRequest, res) => {
  const parsed = voteInput.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Choose a valid option.' });
    return;
  }
  const student = req.user!.id;
  const index = parsed.data.optionIndex;
  const result = db.prepare(`
    INSERT INTO instructor_poll_votes (poll_id, student_id, option_index)
    SELECT p.id, e.student_id, ? FROM instructor_polls p
    JOIN live_sessions s ON s.id = p.session_id
    JOIN enrollments e ON e.cohort_id = s.cohort_id AND e.student_id = ? AND e.status = 'active'
    WHERE p.id = ? AND s.id = ? AND p.status = 'active' AND s.status = 'live'
      AND ? < json_array_length(p.options)
    ON CONFLICT(poll_id, student_id) DO NOTHING
  `).run(index, student, Number(req.params.pollId), Number(req.params.id), index);
  if (!result.changes) {
    res.status(409).json({ error: 'Vote unavailable, invalid option or already submitted.' });
    return;
  }
  res.status(201).json({ ok: true });
});

router.use(requireRole('instructor'));

router.post('/', (req: AuthRequest, res) => {
  const parsed = pollInput.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a question and 2-8 distinct, nonempty answers.' });
    return;
  }
  if (res.locals.session.status === 'completed') {
    res.status(409).json({ error: 'The workshop has ended.' });
    return;
  }
  const { type, question, options } = parsed.data;
  const result = db.prepare('INSERT INTO instructor_polls (session_id, question, type, options) VALUES (?, ?, ?, ?)')
    .run(Number(req.params.id), question, type, JSON.stringify(options ?? ['Got it', 'Need more time', 'Please explain again']));
  res.status(201).json({ id: Number(result.lastInsertRowid) });
});

router.post('/:pollId/:action', (req: AuthRequest, res) => {
  const action = req.params.action;
  if (action !== 'launch' && action !== 'close') {
    res.status(400).json({ error: 'Unknown poll action.' });
    return;
  }
  const launch = action === 'launch';
  const status = launch ? 'active' : 'closed';
  const result = db.prepare(`
    UPDATE instructor_polls SET status = ? WHERE id = ? AND session_id = ? AND status = ?
      AND (? = 'closed' OR EXISTS (SELECT 1 FROM live_sessions WHERE id = session_id AND status = 'live'))
  `).run(status, Number(req.params.pollId), Number(req.params.id), launch ? 'draft' : 'active', status);
  if (!result.changes) {
    res.status(409).json({ error: 'Check the workshop and poll status before trying again.' });
    return;
  }
  res.json({ status });
});

export default router;
