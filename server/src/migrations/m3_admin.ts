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

  // PR #15: Certificate Branding & Seal Settings
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_cert_branding (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      issuer_title TEXT NOT NULL,
      signatory_name TEXT NOT NULL,
      signatory_role TEXT NOT NULL,
      accent_hex TEXT NOT NULL DEFAULT '#4f46e5',
      seal_text TEXT NOT NULL DEFAULT 'VERIFIED COHORT CREDENTIAL',
      updated_by TEXT NOT NULL DEFAULT '',
      updated_at TEXT DEFAULT (datetime('now'))
    );
    INSERT OR IGNORE INTO admin_cert_branding (id, issuer_title, signatory_name, signatory_role, accent_hex, seal_text, updated_by)
    VALUES (1, 'SKILLCRAFT · COHORT-BASED LEARNING LMS', 'Sophia Chen', 'Director of Academic Standards', '#4f46e5', 'OFFICIAL VERIFIED CREDENTIAL', 'Sophia Chen');
  `);

  // PR #16: Reason-Tracked Certificate Revocation
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_cert_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cert_code TEXT NOT NULL,
      action TEXT NOT NULL CHECK(action IN ('revoked', 'reinstated')),
      reason TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // PR #17: Content Moderation & Reports Queue
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_moderation_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      content_type TEXT NOT NULL CHECK(content_type IN ('comment', 'peer_review', 'submission', 'announcement')),
      content_id TEXT NOT NULL,
      excerpt TEXT NOT NULL,
      reporter_name TEXT NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'hidden', 'dismissed')),
      resolution_note TEXT NOT NULL DEFAULT '',
      resolved_by TEXT NOT NULL DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      resolved_at TEXT
    );
  `);

  const modCnt = (db.prepare('SELECT COUNT(*) as cnt FROM admin_moderation_reports').get() as { cnt: number }).cnt;
  if (modCnt === 0) {
    const insMod = db.prepare(
      'INSERT INTO admin_moderation_reports (content_type, content_id, excerpt, reporter_name, reason, status) VALUES (?, ?, ?, ?, ?, ?)'
    );
    insMod.run('peer_review', '4', 'Short low-effort review link spam in Cohort #4.', 'Priya Nair', 'Spam / off-topic link', 'open');
    insMod.run('comment', '12', 'Posted promotional discount URL inside Week 2 thread.', 'Rohan Kulkarni', 'Unsolicited self-promotion', 'open');
  }

  // PR #18: Platform Announcements & Banners
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_banners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'info' CHECK(severity IN ('info', 'warning', 'maintenance')),
      active INTEGER NOT NULL DEFAULT 1,
      cta_label TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  const banCnt = (db.prepare('SELECT COUNT(*) as cnt FROM admin_banners').get() as { cnt: number }).cnt;
  if (banCnt === 0) {
    db.prepare(
      'INSERT INTO admin_banners (title, message, severity, active, cta_label, created_by) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(
      'Cohort #5 Early Bird Open',
      'Use code EARLY25 for 25% off upcoming January 2027 live cohorts.',
      'info',
      1,
      'Browse Cohorts',
      'Sophia Chen'
    );
  }

  // PR #19: Webhook Endpoints & Delivery Log
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_webhooks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      url TEXT NOT NULL,
      event_topic TEXT NOT NULL DEFAULT 'enrollment.created',
      secret_preview TEXT NOT NULL DEFAULT 'whsec_***',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS admin_webhook_deliveries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      webhook_id INTEGER NOT NULL REFERENCES admin_webhooks(id) ON DELETE CASCADE,
      event_topic TEXT NOT NULL,
      status_code INTEGER NOT NULL DEFAULT 200,
      response_ms INTEGER NOT NULL DEFAULT 42,
      payload_preview TEXT NOT NULL DEFAULT '{}',
      delivered_at TEXT DEFAULT (datetime('now'))
    );
  `);

  const whCnt = (db.prepare('SELECT COUNT(*) as cnt FROM admin_webhooks').get() as { cnt: number }).cnt;
  if (whCnt === 0) {
    db.prepare('INSERT INTO admin_webhooks (url, event_topic, secret_preview, active) VALUES (?, ?, ?, 1)').run(
      'https://hooks.skillcraft.io/events/crm-sync',
      'enrollment.created',
      'whsec_89a4'
    );
  }

  // PR #20: Scoped API Key Manager
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_api_keys (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      label TEXT NOT NULL,
      key_prefix TEXT NOT NULL,
      key_hash TEXT NOT NULL,
      scopes TEXT NOT NULL DEFAULT 'read:analytics',
      active INTEGER NOT NULL DEFAULT 1,
      created_by TEXT NOT NULL DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      revoked_at TEXT
    );
  `);

  // PR #21: Feature Flags Console
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_feature_flags (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      flag_key TEXT UNIQUE NOT NULL,
      label TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      enabled INTEGER NOT NULL DEFAULT 0,
      updated_by TEXT NOT NULL DEFAULT '',
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);

  const ffCnt = (db.prepare('SELECT COUNT(*) as cnt FROM admin_feature_flags').get() as { cnt: number }).cnt;
  if (ffCnt === 0) {
    const insFf = db.prepare(
      'INSERT OR IGNORE INTO admin_feature_flags (flag_key, label, description, enabled, updated_by) VALUES (?, ?, ?, ?, ?)'
    );
    insFf.run('live_workshop_polls', 'Live Workshop Polls', 'Allow instructors to launch real-time pulse polls during live check-ins.', 1, 'Sophia Chen');
    insFf.run('ai_peer_matching', 'Smart Peer Review Matching', 'Automatically pair cohort learners with <2 peer reviews.', 1, 'Sophia Chen');
    insFf.run('cohort_waitlist_autopromote', 'Waitlist Auto-Promote', 'Automatically promote top waitlisted learner when a seat opens.', 0, 'Sophia Chen');
    insFf.run('linkedin_cert_share', 'LinkedIn 1-Click Credential', 'Enable direct Add-to-Profile button on public verify pages.', 1, 'Sophia Chen');
  }

  // PR #24: Tuition & Capacity Guardrail Rules
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_guardrails (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      min_price_cents INTEGER NOT NULL DEFAULT 4900,
      max_price_cents INTEGER NOT NULL DEFAULT 250000,
      min_capacity INTEGER NOT NULL DEFAULT 10,
      max_capacity INTEGER NOT NULL DEFAULT 100,
      max_discount_percent INTEGER NOT NULL DEFAULT 50,
      updated_by TEXT NOT NULL DEFAULT '',
      updated_at TEXT DEFAULT (datetime('now'))
    );
    INSERT OR IGNORE INTO admin_guardrails (id, min_price_cents, max_price_cents, min_capacity, max_capacity, max_discount_percent, updated_by)
    VALUES (1, 4900, 250000, 10, 100, 50, 'Sophia Chen');
  `);

  // PR #26: Transactional Email Log & Previewer
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_email_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipient_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      template_key TEXT NOT NULL,
      body_html TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'sent',
      sent_at TEXT DEFAULT (datetime('now'))
    );
  `);

  const emCnt = (db.prepare('SELECT COUNT(*) as cnt FROM admin_email_logs').get() as { cnt: number }).cnt;
  if (emCnt === 0) {
    const insEm = db.prepare(
      'INSERT INTO admin_email_logs (recipient_email, subject, template_key, body_html, status, sent_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    insEm.run(
      'student@skillcraft.io',
      'Welcome to Cohort #4 · AI Agents & Production RAG',
      'enrollment_receipt',
      '<h2>Enrollment Confirmed</h2><p>Hi Aarav, your seat in Cohort #4 is confirmed. Net paid: $314.30 (ALUMNI30 applied).</p>',
      'sent',
      '2026-11-28 11:10:05'
    );
    insEm.run(
      'student@skillcraft.io',
      'Your SkillCraft Certificate SC-2026-8841 is Ready',
      'certificate_issued',
      '<h2>Congratulations!</h2><p>Your verifiable QR + PDF certificate SC-2026-8841 (95/100) has been issued.</p>',
      'sent',
      '2026-11-03 10:01:00'
    );
    insEm.run(
      'instructor@skillcraft.io',
      'Payout Settled: $850.00 via Stripe Connect',
      'payout_settled',
      '<h2>Payout Completed</h2><p>Batch #1 settlement of $850.00 has been transferred to your connected account.</p>',
      'sent',
      '2026-11-06 14:31:00'
    );
  }
}
