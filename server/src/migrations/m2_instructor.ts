import type { DatabaseSync } from 'node:sqlite';

export function runInstructorMigrations(db: DatabaseSync): void {
  const columns = db.prepare('PRAGMA table_info(courses)').all();
  if (!columns.some(column => column.name === 'is_draft')) {
    db.exec('ALTER TABLE courses ADD COLUMN is_draft INTEGER NOT NULL DEFAULT 0 CHECK (is_draft IN (0, 1))');
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS instructor_session_resources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES live_sessions(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      resource_type TEXT NOT NULL CHECK(resource_type IN ('recording', 'slides')),
      url TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_instructor_resources_session
      ON instructor_session_resources(session_id);

    CREATE TABLE IF NOT EXISTS instructor_course_meta (
      course_id INTEGER PRIMARY KEY REFERENCES courses(id) ON DELETE CASCADE,
      syllabus TEXT NOT NULL DEFAULT '',
      learning_outcomes TEXT NOT NULL DEFAULT '',
      prerequisites TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
}
