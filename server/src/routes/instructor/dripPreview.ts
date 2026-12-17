import { Router } from 'express';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();
const dayMs = 86400000;

router.get('/cohorts/:id/drip-preview', (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!/^[1-9]\d*$/.test(String(req.params.id)) || !Number.isSafeInteger(id)) {
    res.status(400).json({ error: 'Invalid cohort ID.' });
    return;
  }

  const cohort = db.prepare(`
    SELECT ch.course_id, ch.start_date FROM cohorts ch
    JOIN courses c ON c.id = ch.course_id
    WHERE ch.id = ? AND c.instructor_id = ?
  `).get(id, req.user!.id) as { course_id: number; start_date: string } | undefined;
  if (!cohort) {
    res.status(404).json({ error: 'Cohort not found.' });
    return;
  }

  const modules = db.prepare(`
    SELECT id, title, unlock_day FROM modules
    WHERE course_id = ? ORDER BY unlock_day, sort_order, id
  `).all(cohort.course_id) as { id: number; title: string; unlock_day: number }[];

  const start = Date.parse(cohort.start_date + 'T00:00:00');
  if (!Number.isFinite(start)) {
    res.status(422).json({ error: 'The cohort start date is invalid.' });
    return;
  }
  // Calendar labels use date-only arithmetic. Access follows the server's local midnight.
  const calendarStart = Date.parse(cohort.start_date + 'T00:00:00Z');
  const dateAt = (day: number) => new Date(calendarStart + day * dayMs).toISOString().slice(0, 10);
  const now = Date.now();
  const releases = modules.map(({ id, title, unlock_day }) => ({
    id, title, unlock_day,
    releaseDate: dateAt(unlock_day),
    unlocked: now >= start + unlock_day * dayMs,
  }));
  const nextRelease = releases.find(release => !release.unlocked)?.releaseDate ?? null;
  const lastDay = releases.at(-1)?.unlock_day ?? 0;
  const weeks = Array.from({ length: Math.max(4, Math.floor(lastDay / 7) + 1) }, (_, index) => ({
    week: index + 1,
    startDate: dateAt(index * 7),
    endDate: dateAt(index * 7 + 6),
    modules: releases.filter(release => Math.floor(release.unlock_day / 7) === index),
  }));

  res.json({ cohortId: id, startDate: cohort.start_date, nextRelease, weeks });
});

export default router;
