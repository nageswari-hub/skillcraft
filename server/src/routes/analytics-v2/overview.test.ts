import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  getOverviewData,
  parseCohortIdQuery,
  parseCourseIdQuery,
} from './overview.js';

function createTestDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      role TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE courses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE cohorts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id INTEGER NOT NULL
    );
    CREATE TABLE enrollments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cohort_id INTEGER NOT NULL,
      student_id INTEGER NOT NULL,
      net_cents INTEGER NOT NULL,
      status TEXT NOT NULL,
      enrolled_at TEXT NOT NULL
    );
  `);

  db.exec(`
    INSERT INTO users (id, role, created_at) VALUES
      (1, 'student', '2026-01-05 10:00:00'),
      (2, 'student', '2026-01-15 10:00:00'),
      (3, 'instructor', '2026-01-15 10:00:00'),
      (4, 'student', '2026-02-10 10:00:00');

    INSERT INTO courses (id, created_at) VALUES
      (1, '2026-01-01 09:00:00'),
      (2, '2026-02-01 09:00:00');

    INSERT INTO cohorts (id, course_id) VALUES
      (10, 1),
      (11, 1),
      (20, 2);

    INSERT INTO enrollments (cohort_id, student_id, net_cents, status, enrolled_at) VALUES
      (10, 1, 10000, 'completed', '2026-01-10 12:00:00'),
      (11, 1, 15000, 'active', '2026-01-20 12:00:00'),
      (20, 2, 20000, 'completed', '2026-02-05 12:00:00');
  `);

  return db;
}

test('returns all overview metrics when courseId, cohortId, and date filters are missing', () => {
  const db = createTestDb();
  const result = getOverviewData(db, {});
  assert.deepEqual(result, {
    totalLearners: 3,
    totalCourses: 2,
    totalEnrollments: 3,
    completedEnrollments: 2,
    netRevenueCents: 45000,
  });
});

test('filters overview metrics by valid courseId and counts distinct learners', () => {
  const db = createTestDb();
  const result = getOverviewData(db, {}, 1);
  assert.deepEqual(result, {
    totalLearners: 1,
    totalCourses: 1,
    totalEnrollments: 2,
    completedEnrollments: 1,
    netRevenueCents: 25000,
  });
});

test('returns zeros for nonexistent courseId', () => {
  const db = createTestDb();
  const result = getOverviewData(db, {}, 999);
  assert.deepEqual(result, {
    totalLearners: 0,
    totalCourses: 0,
    totalEnrollments: 0,
    completedEnrollments: 0,
    netRevenueCents: 0,
  });
});

test('combines courseId and dateRange filters inclusively', () => {
  const db = createTestDb();
  const result = getOverviewData(
    db,
    {
      startDate: '2026-01-15T00:00:00.000Z',
      endDate: '2026-01-25T00:00:00.000Z',
    },
    1
  );
  assert.deepEqual(result, {
    totalLearners: 1,
    totalCourses: 0,
    totalEnrollments: 1,
    completedEnrollments: 0,
    netRevenueCents: 15000,
  });
});

test('filters overview metrics by valid cohortId', () => {
  const db = createTestDb();
  const result = getOverviewData(db, {}, undefined, 10);
  assert.deepEqual(result, {
    totalLearners: 1,
    totalCourses: 1,
    totalEnrollments: 1,
    completedEnrollments: 1,
    netRevenueCents: 10000,
  });
});

test('returns zeros for nonexistent cohortId', () => {
  const db = createTestDb();
  const result = getOverviewData(db, {}, undefined, 999);
  assert.deepEqual(result, {
    totalLearners: 0,
    totalCourses: 0,
    totalEnrollments: 0,
    completedEnrollments: 0,
    netRevenueCents: 0,
  });
});

test('combines courseId and cohortId filters', () => {
  const db = createTestDb();
  assert.deepEqual(getOverviewData(db, {}, 1, 11), {
    totalLearners: 1,
    totalCourses: 1,
    totalEnrollments: 1,
    completedEnrollments: 0,
    netRevenueCents: 15000,
  });

  // Mismatched courseId and cohortId
  assert.deepEqual(getOverviewData(db, {}, 2, 10), {
    totalLearners: 0,
    totalCourses: 0,
    totalEnrollments: 0,
    completedEnrollments: 0,
    netRevenueCents: 0,
  });
});

test('combines dateRange and cohortId filters inclusively', () => {
  const db = createTestDb();
  const result = getOverviewData(
    db,
    {
      startDate: '2026-01-01T00:00:00.000Z',
      endDate: '2026-01-12T00:00:00.000Z',
    },
    undefined,
    10
  );
  assert.deepEqual(result, {
    totalLearners: 1,
    totalCourses: 1,
    totalEnrollments: 1,
    completedEnrollments: 1,
    netRevenueCents: 10000,
  });
});

test('parseCourseIdQuery and parseCohortIdQuery validate positive integers', () => {
  assert.deepEqual(parseCourseIdQuery(undefined), { ok: true, courseId: undefined });
  assert.deepEqual(parseCourseIdQuery('2'), { ok: true, courseId: 2 });
  assert.deepEqual(parseCourseIdQuery('0'), { ok: false, error: 'Invalid courseId query parameter' });
  assert.deepEqual(parseCourseIdQuery('abc'), { ok: false, error: 'Invalid courseId query parameter' });

  assert.deepEqual(parseCohortIdQuery(undefined), { ok: true, cohortId: undefined });
  assert.deepEqual(parseCohortIdQuery(''), { ok: true, cohortId: undefined });
  assert.deepEqual(parseCohortIdQuery('10'), { ok: true, cohortId: 10 });
  assert.deepEqual(parseCohortIdQuery('0'), { ok: false, error: 'Invalid cohortId query parameter' });
  assert.deepEqual(parseCohortIdQuery('-3'), { ok: false, error: 'Invalid cohortId query parameter' });
  assert.deepEqual(parseCohortIdQuery('abc'), { ok: false, error: 'Invalid cohortId query parameter' });
  assert.deepEqual(parseCohortIdQuery('1.5'), { ok: false, error: 'Invalid cohortId query parameter' });
});
