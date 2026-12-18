import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { getOverviewData } from './overview.js';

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
    CREATE TABLE enrollments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      net_cents INTEGER NOT NULL,
      status TEXT NOT NULL,
      enrolled_at TEXT NOT NULL
    );
  `);

  db.exec(`
    INSERT INTO users (role, created_at) VALUES
      ('student', '2026-01-05 10:00:00'),
      ('student', '2026-01-15 10:00:00'),
      ('instructor', '2026-01-15 10:00:00'),
      ('student', '2026-02-10 10:00:00');

    INSERT INTO courses (created_at) VALUES
      ('2026-01-01 09:00:00'),
      ('2026-02-01 09:00:00');

    INSERT INTO enrollments (net_cents, status, enrolled_at) VALUES
      (10000, 'completed', '2026-01-10 12:00:00'),
      (15000, 'active', '2026-01-20 12:00:00'),
      (20000, 'completed', '2026-02-05 12:00:00');
  `);

  return db;
}

test('returns all overview metrics when no date filters are supplied', () => {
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

test('filters overview metrics inclusively by startDate', () => {
  const db = createTestDb();
  const result = getOverviewData(db, {
    startDate: '2026-01-15T10:00:00.000Z',
  });
  assert.deepEqual(result, {
    totalLearners: 2,
    totalCourses: 1,
    totalEnrollments: 2,
    completedEnrollments: 1,
    netRevenueCents: 35000,
  });
});

test('filters overview metrics inclusively by endDate', () => {
  const db = createTestDb();
  const result = getOverviewData(db, {
    endDate: '2026-01-20T12:00:00.000Z',
  });
  assert.deepEqual(result, {
    totalLearners: 2,
    totalCourses: 1,
    totalEnrollments: 2,
    completedEnrollments: 1,
    netRevenueCents: 25000,
  });
});

test('filters overview metrics inclusively by both startDate and endDate', () => {
  const db = createTestDb();
  const result = getOverviewData(db, {
    startDate: '2026-01-10T12:00:00.000Z',
    endDate: '2026-01-20T12:00:00.000Z',
  });
  assert.deepEqual(result, {
    totalLearners: 1,
    totalCourses: 0,
    totalEnrollments: 2,
    completedEnrollments: 1,
    netRevenueCents: 25000,
  });
});
