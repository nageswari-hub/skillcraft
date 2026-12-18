import { Router, type Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { db } from '../../db.js';
import {
  validateDateRange,
  type AnalyticsDateRange,
  type AnalyticsDateRangeRequest,
} from './dateRangeMiddleware.js';

export interface OverviewMetrics {
  totalLearners: number;
  totalCourses: number;
  totalEnrollments: number;
  completedEnrollments: number;
  netRevenueCents: number;
}

export type CourseIdParseResult =
  | { ok: true; courseId?: number }
  | { ok: false; error: string };

export function parseCourseIdQuery(value: unknown): CourseIdParseResult {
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

function buildDateFilter(column: string, dateRange: AnalyticsDateRange): {
  clause: string;
  params: (string | number)[];
} {
  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (dateRange.startDate) {
    conditions.push(`datetime(${column}) >= datetime(?)`);
    params.push(dateRange.startDate);
  }
  if (dateRange.endDate) {
    conditions.push(`datetime(${column}) <= datetime(?)`);
    params.push(dateRange.endDate);
  }

  return {
    clause: conditions.length > 0 ? conditions.join(' AND ') : '1=1',
    params,
  };
}

export function getOverviewData(
  database: DatabaseSync,
  dateRange: AnalyticsDateRange = {},
  courseId?: number
): OverviewMetrics {
  if (courseId !== undefined) {
    const courseFilter = buildDateFilter('created_at', dateRange);
    const enrollmentFilter = buildDateFilter('e.enrolled_at', dateRange);

    const coursesRow = database
      .prepare(`SELECT COUNT(*) as cnt FROM courses WHERE id = ? AND ${courseFilter.clause}`)
      .get(courseId, ...courseFilter.params) as { cnt: number };

    const enrollmentsRow = database
      .prepare(
        `SELECT COUNT(DISTINCT e.student_id) as total_learners,
                COUNT(*) as total_enrollments,
                COALESCE(SUM(CASE WHEN e.status = 'completed' THEN 1 ELSE 0 END), 0) as completed_enrollments,
                COALESCE(SUM(e.net_cents), 0) as net_revenue_cents
         FROM enrollments e
         JOIN cohorts ch ON ch.id = e.cohort_id
         WHERE ch.course_id = ? AND ${enrollmentFilter.clause}`
      )
      .get(courseId, ...enrollmentFilter.params) as {
      total_learners: number;
      total_enrollments: number;
      completed_enrollments: number;
      net_revenue_cents: number;
    };

    return {
      totalLearners: enrollmentsRow.total_learners,
      totalCourses: coursesRow.cnt,
      totalEnrollments: enrollmentsRow.total_enrollments,
      completedEnrollments: enrollmentsRow.completed_enrollments,
      netRevenueCents: enrollmentsRow.net_revenue_cents,
    };
  }

  const userFilter = buildDateFilter('created_at', dateRange);
  const courseFilter = buildDateFilter('created_at', dateRange);
  const enrollmentFilter = buildDateFilter('enrolled_at', dateRange);

  const learnersRow = database
    .prepare(`SELECT COUNT(*) as cnt FROM users WHERE role = 'student' AND ${userFilter.clause}`)
    .get(...userFilter.params) as { cnt: number };

  const coursesRow = database
    .prepare(`SELECT COUNT(*) as cnt FROM courses WHERE ${courseFilter.clause}`)
    .get(...courseFilter.params) as { cnt: number };

  const enrollmentsRow = database
    .prepare(
      `SELECT COUNT(*) as total_enrollments,
              COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0) as completed_enrollments,
              COALESCE(SUM(net_cents), 0) as net_revenue_cents
       FROM enrollments
       WHERE ${enrollmentFilter.clause}`
    )
    .get(...enrollmentFilter.params) as {
    total_enrollments: number;
    completed_enrollments: number;
    net_revenue_cents: number;
  };

  return {
    totalLearners: learnersRow.cnt,
    totalCourses: coursesRow.cnt,
    totalEnrollments: enrollmentsRow.total_enrollments,
    completedEnrollments: enrollmentsRow.completed_enrollments,
    netRevenueCents: enrollmentsRow.net_revenue_cents,
  };
}

const router = Router();

router.get('/overview', validateDateRange, (req: AnalyticsDateRangeRequest, res: Response) => {
  const courseParse = parseCourseIdQuery(req.query.courseId);
  if (!courseParse.ok) {
    res.status(400).json({
      success: false,
      error: courseParse.error,
    });
    return;
  }

  const dateRange = req.analyticsDateRange ?? {};
  const overview = getOverviewData(db, dateRange, courseParse.courseId);

  res.json({
    success: true,
    overview,
    dateRange,
  });
});

export default router;
