import type { DatabaseSync } from 'node:sqlite';

/**
 * Member 1 (Student Learning & Engagement) additive schema migrations.
 * Future PRs (#02-#30) append CREATE TABLE IF NOT EXISTS / CREATE INDEX IF NOT EXISTS here
 * without modifying server/src/db.ts.
 */
export function runStudentMigrations(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS student_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      module_id INTEGER NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
      note_title TEXT NOT NULL,
      note_content TEXT NOT NULL,
      is_bookmarked INTEGER NOT NULL DEFAULT 0 CHECK(is_bookmarked IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_student_notes_student
      ON student_notes(student_id);

    CREATE INDEX IF NOT EXISTS idx_student_notes_student_module
      ON student_notes(student_id, module_id);
  `);
}
