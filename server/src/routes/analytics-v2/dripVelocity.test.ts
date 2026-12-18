import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { getDripVelocityData } from './dripVelocity.js';

function createTestDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE courses (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL);
    CREATE TABLE cohorts (id INTEGER PRIMARY KEY AUTOINCREMENT, course_id INTEGER NOT NULL, start_date TEXT NOT NULL);
    CREATE TABLE modules (id INTEGER PRIMARY KEY AUTOINCREMENT, course_id INTEGER NOT NULL, sort_order INTEGER NOT NULL, title TEXT NOT NULL, unlock_day INTEGER NOT NULL);
    CREATE TABLE enrollments (id INTEGER PRIMARY KEY AUTOINCREMENT, cohort_id INTEGER NOT NULL, student_id INTEGER NOT NULL);
    CREATE TABLE module_progress (id INTEGER PRIMARY KEY AUTOINCREMENT, enrollment_id INTEGER NOT NULL, module_id INTEGER NOT NULL, completed INTEGER NOT NULL, completed_at TEXT);
  `);

  db.exec(`
    INSERT INTO courses (id, title) VALUES (1, 'API Design'), (2, 'Empty Course');
    INSERT INTO cohorts (id, course_id, start_date) VALUES (10, 1, '2026-01-01');
    INSERT INTO modules (id, course_id, sort_order, title, unlock_day) VALUES
      (100, 1, 1, 'Week 1: Foundations', 0),
      (101, 1, 2, 'Week 2: Contracts', 7),
      (102, 1, 3, 'Week 4: Future Module', 30),
      (200, 2, 1, 'Intro', 0);

    INSERT INTO enrollments (id, cohort_id, student_id) VALUES
      (1000, 10, 1),
      (1001, 10, 2);

    -- Module 100 (unlocks Jan 1): both completed, one with timestamp (2 days), one missing timestamp
    -- Module 101 (unlocks Jan 8): 1 completed (missing timestamp), 1 incomplete
    -- Module 102 (unlocks Jan 31): unreleased as of Jan 15
    INSERT INTO module_progress (enrollment_id, module_id, completed, completed_at) VALUES
      (1000, 100, 1, '2026-01-03 00:00:00'),
      (1001, 100, 1, NULL),
      (1000, 101, 1, NULL),
      (1001, 101, 0, NULL);
  `);

  return db;
}

test('calculates completed, incomplete, unreleased, and zero-eligible modules safely', () => {
  const db = createTestDb();
  const result = getDripVelocityData(db, undefined, '2026-01-15T00:00:00.000Z');

  assert.equal(result.length, 4);

  // Module 100: 2 eligible, 2 completed, 0 drop-off, avgCompletionDays = 2
  assert.deepEqual(result[0], {
    moduleId: 100,
    courseId: 1,
    courseTitle: 'API Design',
    sortOrder: 1,
    title: 'Week 1: Foundations',
    unlockDay: 0,
    eligibleLearners: 2,
    completedLearners: 2,
    completionRate: 100,
    dropOffCount: 0,
    dropOffRate: 0,
    avgCompletionDays: 2,
  });

  // Module 101: 2 eligible, 1 completed, 1 drop-off, avgCompletionDays = null (missing timestamp)
  assert.deepEqual(result[1], {
    moduleId: 101,
    courseId: 1,
    courseTitle: 'API Design',
    sortOrder: 2,
    title: 'Week 2: Contracts',
    unlockDay: 7,
    eligibleLearners: 2,
    completedLearners: 1,
    completionRate: 50,
    dropOffCount: 1,
    dropOffRate: 50,
    avgCompletionDays: null,
  });

  // Module 102: unreleased -> 0 eligible, 0 drop-off
  assert.equal(result[2].eligibleLearners, 0);
  assert.equal(result[2].dropOffCount, 0);
  assert.equal(result[2].completionRate, 0);
  assert.equal(result[2].dropOffRate, 0);

  // Module 200: course with 0 enrollments -> 0 eligible, no NaN/Infinity
  assert.equal(result[3].eligibleLearners, 0);
  assert.equal(result[3].completionRate, 0);
  assert.equal(result[3].avgCompletionDays, null);
});
