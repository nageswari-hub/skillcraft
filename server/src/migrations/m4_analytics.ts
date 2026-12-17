import type { DatabaseSync } from 'node:sqlite';

/**
 * Member 4 (Progress & Revenue Analytics) additive schema migrations.
 * Future PRs (#02-#30) append CREATE TABLE IF NOT EXISTS / CREATE INDEX IF NOT EXISTS here
 * without modifying server/src/db.ts.
 */
export function runAnalyticsMigrations(_db: DatabaseSync): void {
  // PR #01: Initial analytics v2 migration scaffold.
  // Additive analytics tables and indexes will be added in subsequent PRs.
}
