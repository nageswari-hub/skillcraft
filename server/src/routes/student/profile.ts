import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import { AuthRequest } from '../../middleware/auth.js';

const router = Router();

const profileSchema = z.object({
  learning_goal: z.string().trim().max(300, 'Learning goal is too long'),
  weekly_goal_hours: z.number().int().min(1).max(168),
  weekly_progress_hours: z.number().int().min(0).max(168),
  peer_directory_opt_in: z.boolean().default(false),
});

function getProfile(studentId: number) {
  const profile = db
    .prepare(
      `SELECT learning_goal, weekly_goal_hours, weekly_progress_hours, peer_directory_opt_in
       FROM student_profiles
       WHERE student_id = ?`
    )
    .get(studentId) as
    | {
        learning_goal: string;
        weekly_goal_hours: number;
        weekly_progress_hours: number;
        peer_directory_opt_in: number;
      }
    | undefined;

  return profile
    ? { ...profile, peer_directory_opt_in: Boolean(profile.peer_directory_opt_in) }
    : { learning_goal: '', weekly_goal_hours: 5, weekly_progress_hours: 0, peer_directory_opt_in: false };
}

router.get('/', (req: AuthRequest, res) => {
  res.json({ profile: getProfile(req.user!.id) });
});

router.put('/', (req: AuthRequest, res) => {
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile payload' });
    return;
  }

  const { learning_goal, weekly_goal_hours, weekly_progress_hours, peer_directory_opt_in } = parsed.data;
  db.prepare(
    `INSERT INTO student_profiles (student_id, learning_goal, weekly_goal_hours, weekly_progress_hours, peer_directory_opt_in)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(student_id) DO UPDATE SET
       learning_goal = excluded.learning_goal,
       weekly_goal_hours = excluded.weekly_goal_hours,
       weekly_progress_hours = excluded.weekly_progress_hours,
       peer_directory_opt_in = excluded.peer_directory_opt_in,
       updated_at = datetime('now')`
  ).run(req.user!.id, learning_goal, weekly_goal_hours, weekly_progress_hours, peer_directory_opt_in ? 1 : 0);

  res.json({ profile: getProfile(req.user!.id) });
});

export default router;
