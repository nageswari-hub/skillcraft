import type { DatabaseSync } from 'node:sqlite';

export function runInstructorMigrations(db: DatabaseSync): void {
  const sessionColumns = db.prepare('PRAGMA table_info(live_sessions)').all();
  if (!sessionColumns.some(column => column.name === 'checkin_rotated_at')) {
    db.exec('ALTER TABLE live_sessions ADD COLUMN checkin_rotated_at TEXT');
  }
  const columns = db.prepare('PRAGMA table_info(courses)').all();
  if (!columns.some(column => column.name === 'is_draft')) {
    db.exec('ALTER TABLE courses ADD COLUMN is_draft INTEGER NOT NULL DEFAULT 0 CHECK (is_draft IN (0, 1))');
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS instructor_course_meta (
      course_id INTEGER PRIMARY KEY REFERENCES courses(id) ON DELETE CASCADE,
      syllabus TEXT NOT NULL DEFAULT '',
      learning_outcomes TEXT NOT NULL DEFAULT '',
      prerequisites TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
}
