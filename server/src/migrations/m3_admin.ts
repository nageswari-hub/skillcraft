import type { DatabaseSync } from 'node:sqlite';

/**
 * Member 3 (Platform Admin & Governance) additive schema migrations.
 * Future PRs (#02-#30) append CREATE TABLE IF NOT EXISTS / CREATE INDEX IF NOT EXISTS here
 * without modifying server/src/db.ts.
 */
export function runAdminMigrations(_db: DatabaseSync): void {
  // PR #01: Migration hook ready for PR #02+ additive tables
}
