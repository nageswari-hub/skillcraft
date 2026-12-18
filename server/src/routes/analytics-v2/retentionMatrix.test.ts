import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { getRetentionMatrixData } from './retentionMatrix.js';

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
      start_date TEXT NOT NULL
    );
    CREATE TABLE enrollments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cohort_id INTEGER NOT NULL,
      student_id INTEGER NOT NULL
    );
    CREATE TABLE live_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cohort_id INTEGER NOT NULL
    );
    CREATE TABLE attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL,
      student_id INTEGER NOT NULL,
      checked_in_at TEXT
    );
    CREATE TABLE module_progress (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      enrollment_id INTEGER NOT NULL,
      completed INTEGER NOT NULL,
      completed_at TEXT
    );
  `);

  db.exec(`
    INSERT INTO courses (id, title) VALUES (1, 'System Design');

    INSERT INTO cohorts (id, course_id, cohort_number, title, start_date) VALUES
      (10, 1, 1, 'Cohort #1', '2026-01-01'),
      (11, 1, 2, 'Cohort #2 (Empty)', '2026-02-01');

    -- 4 enrolled learners in Cohort #1 (student 4 is completely inactive)
    INSERT INTO enrollments (id, cohort_id, student_id) VALUES
      (101, 10, 1),
      (102, 10, 2),
      (103, 10, 3),
      (104, 10, 4);

    INSERT INTO live_sessions (id, cohort_id) VALUES (1000, 10);

    -- W1: [Jan 1, Jan 8) -> students 1, 2, 3 active (student 1 has 2 events in W1, counted once)
    -- W2: [Jan 8, Jan 15) -> student 1 (Jan 8 boundary), student 2 (Jan 14)
    -- W3: [Jan 15, Jan 22) -> student 1 (Jan 15 boundary)
    -- W4: [Jan 22, Jan 29) -> none (Jan 29 is outside W4)
    INSERT INTO attendance (session_id, student_id, checked_in_at) VALUES
      (1000, 1, '2026-01-01 10:00:00'),
      (1000, 2, '2026-01-03 10:00:00'),
      (1000, 1, '2026-01-08 00:00:00'),
      (1000, 2, '2026-01-14 23:59:59'),
      (1000, 1, '2026-01-29 00:00:00');

    INSERT INTO module_progress (enrollment_id, completed, completed_at) VALUES
      (101, 1, '2026-01-02 12:00:00'),
      (103, 1, '2026-01-05 12:00:00'),
      (101, 1, '2026-01-15 00:00:00');
  `);

  return db;
}

test('calculates W1-W4 retention counts and percentages with distinct learners and week boundaries', () => {
  const db = createTestDb();
  const result = getRetentionMatrixData(db);

  assert.equal(result.length, 2);

  const cohort1 = result[0];
  assert.equal(cohort1.cohortId, 10);
  assert.equal(cohort1.enrolledLearners, 4);
  assert.deepEqual(cohort1.weeks, [
    { week: 'W1', retainedLearners: 3, retentionRate: 75 },
    { week: 'W2', retainedLearners: 2, retentionRate: 50 },
    { week: 'W3', retainedLearners: 1, retentionRate: 25 },
    { week: 'W4', retainedLearners: 0, retentionRate: 0 },
  ]);
});

test('handles zero-sized cohorts safely without NaN or Infinity', () => {
  const db = createTestDb();
  const result = getRetentionMatrixData(db);

  const cohort2 = result[1];
  assert.equal(cohort2.cohortId, 11);
  assert.equal(cohort2.enrolledLearners, 0);
  assert.deepEqual(cohort2.weeks, [
    { week: 'W1', retainedLearners: 0, retentionRate: 0 },
    { week: 'W2', retainedLearners: 0, retentionRate: 0 },
    { week: 'W3', retainedLearners: 0, retentionRate: 0 },
    { week: 'W4', retainedLearners: 0, retentionRate: 0 },
  ]);
});
