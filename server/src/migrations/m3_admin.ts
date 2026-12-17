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

  // PR #04: Instructor Verification Badges (KYC)
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_instructor_kyc (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      instructor_id INTEGER NOT NULL UNIQUE,
      verified INTEGER NOT NULL DEFAULT 0,
      badge_label TEXT NOT NULL DEFAULT 'Verified Educator',
      kyc_notes TEXT NOT NULL DEFAULT '',
      verified_by TEXT DEFAULT '',
      verified_at TEXT
    );
  `);

  const kycCnt = (db.prepare('SELECT COUNT(*) as cnt FROM admin_instructor_kyc').get() as { cnt: number }).cnt;
  if (kycCnt === 0) {
    const insKyc = db.prepare(
      'INSERT OR IGNORE INTO admin_instructor_kyc (instructor_id, verified, badge_label, kyc_notes, verified_by, verified_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    insKyc.run(3, 1, 'Verified AI Architect', 'ID & Stripe Connect KYC verified.', 'Sophia Chen', '2026-10-01 10:00:00');
    insKyc.run(4, 0, 'Verified Educator', 'Awaiting tax ID verification.', '', null);
  }

  // PR #05: User Role & Suspension Controls
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_user_status (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      suspended INTEGER NOT NULL DEFAULT 0,
      reason TEXT NOT NULL DEFAULT '',
      updated_by TEXT DEFAULT '',
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // PR #07: Scoped Promo Codes (Course/Cohort)
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_promo_scopes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      promo_id INTEGER NOT NULL UNIQUE,
      scope_type TEXT NOT NULL DEFAULT 'global' CHECK(scope_type IN ('global', 'course', 'cohort')),
      scope_id INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // PR #10: Refund & Enrollment Clawback Engine
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_refunds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      enrollment_id INTEGER NOT NULL UNIQUE,
      refund_cents INTEGER NOT NULL,
      instructor_clawback_cents INTEGER NOT NULL,
      platform_clawback_cents INTEGER NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      processed_by TEXT NOT NULL DEFAULT '',
      processed_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // PR #11: Custom Platform Fee Tier Rules
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_fee_tiers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      scope_type TEXT NOT NULL CHECK(scope_type IN ('default', 'instructor', 'course')),
      scope_id INTEGER NOT NULL DEFAULT 0,
      tier_name TEXT NOT NULL,
      fee_percent REAL NOT NULL,
      updated_by TEXT NOT NULL DEFAULT '',
      updated_at TEXT DEFAULT (datetime('now')),
      UNIQUE(scope_type, scope_id)
    );
  `);

  const ftCnt = (db.prepare('SELECT COUNT(*) as cnt FROM admin_fee_tiers').get() as { cnt: number }).cnt;
  if (ftCnt === 0) {
    const insFt = db.prepare(
      'INSERT OR IGNORE INTO admin_fee_tiers (scope_type, scope_id, tier_name, fee_percent, updated_by) VALUES (?, ?, ?, ?, ?)'
    );
    insFt.run('default', 0, 'Standard Platform Split', 15, 'Sophia Chen');
    insFt.run('instructor', 3, 'Founding Partner Tier', 10, 'Sophia Chen');
  }

  // PR #13: Payout Hold & Compliance Flagging
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_payout_holds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      payout_id INTEGER NOT NULL UNIQUE,
      on_hold INTEGER NOT NULL DEFAULT 1,
      reason TEXT NOT NULL DEFAULT '',
      flagged_by TEXT NOT NULL DEFAULT '',
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);
}
