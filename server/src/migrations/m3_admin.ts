import type { DatabaseSync } from 'node:sqlite';

/**
 * Member 3 (Platform Admin & Governance) additive schema migrations.
 * Future PRs (#02-#30) append CREATE TABLE IF NOT EXISTS / CREATE INDEX IF NOT EXISTS here
 * without modifying server/src/db.ts.
 */
export function runAdminMigrations(db: DatabaseSync): void {
  // PR #02: Immutable Admin Audit Trail
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id INTEGER NOT NULL,
      actor_name TEXT NOT NULL,
      actor_email TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  const cnt = (db.prepare('SELECT COUNT(*) as cnt FROM admin_audit_logs').get() as { cnt: number }).cnt;
  if (cnt === 0) {
    const ins = db.prepare(
      'INSERT INTO admin_audit_logs (actor_id, actor_name, actor_email, action, target_type, target_id, details_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    ins.run(5, 'Sophia Chen', 'admin@skillcraft.io', 'PAYOUT_MARKED_PAID', 'payout', '1', '{"amount_cents":85000,"method":"Stripe Connect Express"}', '2026-11-06 14:30:00');
    ins.run(5, 'Sophia Chen', 'admin@skillcraft.io', 'PROMO_CREATED', 'promo_code', 'EARLY25', '{"discount_type":"percent","discount_value":25}', '2026-11-20 09:15:00');
    ins.run(5, 'Sophia Chen', 'admin@skillcraft.io', 'CERT_ISSUED', 'certificate', 'SC-2026-8841', '{"student":"Aarav Mehta","cohort":"Cohort #3"}', '2026-11-03 10:00:00');
  }

  // PR #03: Course Quality Gate & Approval Flow
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_course_approvals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id INTEGER NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'changes_requested')),
      reviewer_notes TEXT NOT NULL DEFAULT '',
      reviewed_by TEXT DEFAULT '',
      reviewed_at TEXT DEFAULT (datetime('now'))
    );
  `);

  const appCnt = (db.prepare('SELECT COUNT(*) as cnt FROM admin_course_approvals').get() as { cnt: number }).cnt;
  if (appCnt === 0) {
    const insApp = db.prepare(
      'INSERT OR IGNORE INTO admin_course_approvals (course_id, status, reviewer_notes, reviewed_by) VALUES (?, ?, ?, ?)'
    );
    insApp.run(1, 'approved', 'Curriculum, drip cadence, and live workshop rubric verified.', 'Sophia Chen');
    insApp.run(2, 'approved', 'Accessibility labs and token syllabus approved.', 'Sophia Chen');
    insApp.run(3, 'pending', 'Awaiting final QA check on Week 3 OpenTelemetry lab.', '');
  }
}
