import { Router, type Request, type Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { db } from '../../db.js';

export interface DripModuleMetric {
  moduleId: number;
  courseId: number;
  courseTitle: string;
  sortOrder: number;
  title: string;
  unlockDay: number;
  eligibleLearners: number;
  completedLearners: number;
  completionRate: number;
  dropOffCount: number;
  dropOffRate: number;
  avgCompletionDays: number | null;
}

function roundTwo(value: number): number {
  return Math.round(value * 100) / 100;
}

function parseOptionalCourseId(value: unknown): { ok: true; courseId?: number } | { ok: false; error: string } {
  if (value === undefined || value === null || value === '') {
    return { ok: true, courseId: undefined };
  }
  if (typeof value !== 'string' || !/^\d+$/.test(value.trim())) {
    return { ok: false, error: 'Invalid courseId query parameter' };
  }
  const parsed = Number(value.trim());
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    return { ok: false, error: 'Invalid courseId query parameter' };
  }
  return { ok: true, courseId: parsed };
}

export function getDripVelocityData(
  database: DatabaseSync,
  courseId?: number,
  referenceDateIso = new Date().toISOString()
): DripModuleMetric[] {
  const courseWhere = courseId !== undefined ? 'WHERE m.course_id = ?' : '';
  const params = courseId !== undefined ? [referenceDateIso, referenceDateIso, courseId] : [referenceDateIso, referenceDateIso];

  const rows = database
    .prepare(
      `SELECT m.id as module_id,
              m.course_id,
              c.title as course_title,
              m.sort_order,
              m.title,
              m.unlock_day,
              COUNT(DISTINCT CASE
                WHEN e.id IS NOT NULL
                 AND julianday(?) >= julianday(ch.start_date, '+' || m.unlock_day || ' days')
                THEN e.id
              END) as eligible_learners,
              COUNT(DISTINCT CASE
                WHEN e.id IS NOT NULL
                 AND julianday(?) >= julianday(ch.start_date, '+' || m.unlock_day || ' days')
                 AND mp.completed = 1
                THEN e.id
              END) as completed_learners,
              AVG(CASE
                WHEN mp.completed = 1 AND mp.completed_at IS NOT NULL
                THEN MAX(0, julianday(mp.completed_at) - julianday(ch.start_date, '+' || m.unlock_day || ' days'))
              END) as avg_completion_days
       FROM modules m
       JOIN courses c ON c.id = m.course_id
       LEFT JOIN cohorts ch ON ch.course_id = m.course_id
       LEFT JOIN enrollments e ON e.cohort_id = ch.id
       LEFT JOIN module_progress mp ON mp.enrollment_id = e.id AND mp.module_id = m.id
       ${courseWhere}
       GROUP BY m.id
       ORDER BY m.course_id ASC, m.sort_order ASC, m.id ASC`
    )
    .all(...params) as Array<{
    module_id: number;
    course_id: number;
    course_title: string;
    sort_order: number;
    title: string;
    unlock_day: number;
    eligible_learners: number;
    completed_learners: number;
    avg_completion_days: number | null;
  }>;

  return rows.map((row) => {
    const eligible = row.eligible_learners;
    const completed = row.completed_learners;
    const dropOffCount = Math.max(0, eligible - completed);

    return {
      moduleId: row.module_id,
      courseId: row.course_id,
      courseTitle: row.course_title,
      sortOrder: row.sort_order,
      title: row.title,
      unlockDay: row.unlock_day,
      eligibleLearners: eligible,
      completedLearners: completed,
      completionRate: eligible > 0 ? roundTwo((completed / eligible) * 100) : 0,
      dropOffCount,
      dropOffRate: eligible > 0 ? roundTwo((dropOffCount / eligible) * 100) : 0,
      avgCompletionDays:
        row.avg_completion_days !== null && Number.isFinite(row.avg_completion_days)
          ? roundTwo(row.avg_completion_days)
          : null,
    };
  });
}

const router = Router();

router.get('/drip-velocity', (req: Request, res: Response) => {
  const courseParse = parseOptionalCourseId(req.query.courseId);
  if (!courseParse.ok) {
    res.status(400).json({ success: false, error: courseParse.error });
    return;
  }

  const modules = getDripVelocityData(db, courseParse.courseId);
  res.json({
    success: true,
    definitions: {
      eligibleLearners: 'Enrollments in cohorts where referenceDate >= cohort.start_date + module.unlock_day',
      dropOffCount: 'eligibleLearners - completedLearners',
      avgCompletionDays: 'Average days from module unlock date to module_progress.completed_at (null when timestamps are missing)',
    },
    modules,
  });
});

export default router;
