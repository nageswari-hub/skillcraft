import type { DatabaseSync } from 'node:sqlite';

export function runInstructorMigrations(_db: DatabaseSync): void {
  // Add idempotent instructor schema changes here as tables are introduced.
}
