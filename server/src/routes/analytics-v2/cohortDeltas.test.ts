import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { getCohortDeltasData } from './cohortDeltas.js';

function createTestDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE courses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL
    );
    CREATE TABLE cohorts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id INTEGER NOT NULL,
      cohort_number INTEGER NOT NULL,
      title TEXT NOT NULL,
      start_date TEXT NOT NULL,
      status TEXT NOT NULL
    );
    CREATE TABLE enrollments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cohort_id INTEGER NOT NULL,
      net_cents INTEGER NOT NULL,
      status TEXT NOT NULL
    );
  `);

  db.exec(`
    INSERT INTO courses (id, title) VALUES
      (1, 'TypeScript Systems'),
      (2, 'Distributed Node');

    INSERT INTO cohorts (id, course_id, cohort_number, title, start_date, status) VALUES
      (10, 1, 1, 'Cohort #1', '2026-01-01', 'completed'),
      (11, 1, 2, 'Cohort #2', '2026-02-01', 'active'),
      (20, 2, 1, 'Cohort #1', '2026-01-15', 'completed'),
      (21, 2, 2, 'Cohort #2', '2026-02-15', 'active');

    INSERT INTO enrollments (cohort_id, net_cents, status) VALUES
      (10, 10000, 'completed'),
      (10, 10000, 'active'),
      (11, 15000, 'completed'),
      (11, 15000, 'completed'),
      (11, 15000, 'active'),
      (11, 15000, 'completed'),
      (21, 20000, 'completed');
  `);

  return db;
}

test('computes cohort deltas against previous comparable cohort in the same course', () => {
  const db = createTestDb();
  const result = getCohortDeltasData(db);

  assert.equal(result.length, 4);

  // Course 1, Cohort #1: no previous cohort
  assert.equal(result[0].cohortId, 10);
  assert.equal(result[0].previousCohortId, null);
  assert.equal(result[0].deltas, null);
  assert.deepEqual(result[0].metrics, {
    enrollmentCount: 2,
    completedCount: 1,
    completionRate: 50,
    netRevenueCents: 20000,
  });

  // Course 1, Cohort #2: compared against Cohort #1
  assert.equal(result[1].cohortId, 11);
  assert.equal(result[1].previousCohortId, 10);
  assert.deepEqual(result[1].metrics, {
    enrollmentCount: 4,
    completedCount: 3,
    completionRate: 75,
    netRevenueCents: 60000,
  });
  assert.deepEqual(result[1].deltas, {
    enrollmentCount: { absolute: 2, percent: 100 },
    completedCount: { absolute: 2, percent: 200 },
    completionRate: { absolute: 25, percent: 50 },
    netRevenueCents: { absolute: 40000, percent: 200 },
  });
});

test('handles zero previous-cohort values safely without NaN or Infinity', () => {
  const db = createTestDb();
  const result = getCohortDeltasData(db);

  // Course 2, Cohort #1 has 0 enrollments
  assert.equal(result[2].cohortId, 20);
  assert.equal(result[2].previousCohortId, null);
  assert.deepEqual(result[2].metrics, {
    enrollmentCount: 0,
    completedCount: 0,
    completionRate: 0,
    netRevenueCents: 0,
  });

  // Course 2, Cohort #2 compared against 0-enrollment Cohort #1
  assert.equal(result[3].cohortId, 21);
  assert.equal(result[3].previousCohortId, 20);
  assert.deepEqual(result[3].deltas, {
    enrollmentCount: { absolute: 1, percent: null },
    completedCount: { absolute: 1, percent: null },
    completionRate: { absolute: 100, percent: null },
    netRevenueCents: { absolute: 20000, percent: null },
  });
});
