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

export type PositiveIntParseResult =
  | { ok: true; value?: number }
  | { ok: false; error: string };

export function parsePositiveIntQuery(
  value: unknown,
  paramName: string
): PositiveIntParseResult {
  if (value === undefined || value === null || value === '') {
    return { ok: true, value: undefined };
  }
  if (typeof value !== 'string' || !/^\d+$/.test(value.trim())) {
    return { ok: false, error: `Invalid ${paramName} query parameter` };
  }
  const parsed = Number(value.trim());
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    return { ok: false, error: `Invalid ${paramName} query parameter` };
  }
  return { ok: true, value: parsed };
}

export function parseCourseIdQuery(value: unknown) {
  const res = parsePositiveIntQuery(value, 'courseId');
  return res.ok ? { ok: true as const, courseId: res.value } : res;
}

export function parseCohortIdQuery(value: unknown) {
  const res = parsePositiveIntQuery(value, 'cohortId');
  return res.ok ? { ok: true as const, cohortId: res.value } : res;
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
  courseId?: number,
  cohortId?: number
): OverviewMetrics {
  if (courseId !== undefined || cohortId !== undefined) {
    const courseDateFilter = buildDateFilter('c.created_at', dateRange);
    const courseConditions: string[] = [courseDateFilter.clause];
    const courseParams: (string | number)[] = [...courseDateFilter.params];
    let courseJoin = '';

    if (cohortId !== undefined) {
      courseJoin = 'JOIN cohorts ch ON ch.course_id = c.id';
      courseConditions.push('ch.id = ?');
      courseParams.push(cohortId);
    }
    if (courseId !== undefined) {
      courseConditions.push('c.id = ?');
      courseParams.push(courseId);
    }

    const coursesRow = database
      .prepare(
        `SELECT COUNT(DISTINCT c.id) as cnt
         FROM courses c
         ${courseJoin}
         WHERE ${courseConditions.join(' AND ')}`
      )
      .get(...courseParams) as { cnt: number };

    const enrollmentDateFilter = buildDateFilter('e.enrolled_at', dateRange);
    const enrollmentConditions: string[] = [enrollmentDateFilter.clause];
    const enrollmentParams: (string | number)[] = [...enrollmentDateFilter.params];

    if (courseId !== undefined) {
      enrollmentConditions.push('ch.course_id = ?');
      enrollmentParams.push(courseId);
    }
    if (cohortId !== undefined) {
      enrollmentConditions.push('e.cohort_id = ?');
      enrollmentParams.push(cohortId);
    }

    const enrollmentsRow = database
      .prepare(
        `SELECT COUNT(DISTINCT e.student_id) as total_learners,
                COUNT(*) as total_enrollments,
                COALESCE(SUM(CASE WHEN e.status = 'completed' THEN 1 ELSE 0 END), 0) as completed_enrollments,
                COALESCE(SUM(e.net_cents), 0) as net_revenue_cents
         FROM enrollments e
         JOIN cohorts ch ON ch.id = e.cohort_id
         WHERE ${enrollmentConditions.join(' AND ')}`
      )
      .get(...enrollmentParams) as {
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

  const cohortParse = parseCohortIdQuery(req.query.cohortId);
  if (!cohortParse.ok) {
    res.status(400).json({
      success: false,
      error: cohortParse.error,
    });
    return;
  }

  const dateRange = req.analyticsDateRange ?? {};
  const overview = getOverviewData(db, dateRange, courseParse.courseId, cohortParse.cohortId);

  res.json({
    success: true,
    overview,
    dateRange,
  });
});

export default router;
