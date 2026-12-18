import type { DatabaseSync } from 'node:sqlite';

/**
 * Member 1 (Student Learning & Engagement) additive schema migrations.
 * Future PRs (#11-#30) append CREATE TABLE IF NOT EXISTS / CREATE INDEX IF NOT EXISTS here
 * without modifying server/src/db.ts.
 */
export function runStudentMigrations(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS student_profiles (
      student_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      learning_goal TEXT NOT NULL DEFAULT '',
      weekly_goal_hours INTEGER NOT NULL DEFAULT 5 CHECK(weekly_goal_hours BETWEEN 1 AND 168),
      weekly_progress_hours INTEGER NOT NULL DEFAULT 0 CHECK(weekly_progress_hours BETWEEN 0 AND 168),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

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

    CREATE TABLE IF NOT EXISTS student_module_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      module_id INTEGER NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
      cohort_id INTEGER NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      parent_id INTEGER REFERENCES student_module_comments(id) ON DELETE CASCADE,
      comment_text TEXT NOT NULL CHECK(length(trim(comment_text)) BETWEEN 1 AND 4000),
      is_question INTEGER NOT NULL DEFAULT 1 CHECK(is_question IN (0, 1)),
      is_deleted INTEGER NOT NULL DEFAULT 0 CHECK(is_deleted IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_student_module_comments_thread
      ON student_module_comments(module_id, cohort_id, parent_id, created_at);

    CREATE TABLE IF NOT EXISTS student_activity_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      activity_type TEXT NOT NULL CHECK(activity_type IN (
        'module_completed', 'session_attended', 'assignment_submitted',
        'peer_reviewed', 'study_note_created', 'lesson_discussion'
      )),
      reference_id TEXT NOT NULL,
      xp INTEGER NOT NULL CHECK(xp > 0),
      activity_date TEXT NOT NULL DEFAULT (date('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(student_id, activity_type, reference_id)
    );

    CREATE INDEX IF NOT EXISTS idx_student_activity_log_student_date
      ON student_activity_log(student_id, activity_date);

    CREATE TABLE IF NOT EXISTS student_session_rsvps (
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      session_id INTEGER NOT NULL REFERENCES live_sessions(id) ON DELETE CASCADE,
      attending INTEGER NOT NULL DEFAULT 0 CHECK(attending IN (0, 1)),
      remind_me INTEGER NOT NULL DEFAULT 0 CHECK(remind_me IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY(student_id, session_id),
      CHECK(remind_me = 0 OR attending = 1)
    );

    CREATE TABLE IF NOT EXISTS student_session_bookmarks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      session_id INTEGER NOT NULL REFERENCES live_sessions(id) ON DELETE CASCADE,
      timestamp_seconds INTEGER NOT NULL CHECK(timestamp_seconds >= 0),
      note TEXT NOT NULL CHECK(length(trim(note)) BETWEEN 1 AND 200),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(student_id, session_id, timestamp_seconds)
    );

    CREATE INDEX IF NOT EXISTS idx_student_session_bookmarks_session
      ON student_session_bookmarks(student_id, session_id, timestamp_seconds);

    CREATE TABLE IF NOT EXISTS student_assignment_drafts (
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
      submission_url TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY(student_id, assignment_id)
    );

    CREATE TABLE IF NOT EXISTS student_submission_links (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
      link_type TEXT NOT NULL CHECK(link_type IN ('github', 'loom', 'figma')),
      url TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(student_id, assignment_id, link_type, url)
    );

    CREATE INDEX IF NOT EXISTS idx_student_submission_links_owner
      ON student_submission_links(student_id, assignment_id);

    CREATE TABLE IF NOT EXISTS student_peer_rubrics (
      submission_id INTEGER NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
      reviewer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      clarity INTEGER NOT NULL CHECK(clarity BETWEEN 1 AND 5),
      code INTEGER NOT NULL CHECK(code BETWEEN 1 AND 5),
      docs INTEGER NOT NULL CHECK(docs BETWEEN 1 AND 5),
      impact INTEGER NOT NULL CHECK(impact BETWEEN 1 AND 5),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY(submission_id, reviewer_id)
    );

    CREATE INDEX IF NOT EXISTS idx_student_peer_rubrics_reviewer
      ON student_peer_rubrics(reviewer_id, submission_id);

    CREATE TABLE IF NOT EXISTS student_review_votes (
      review_id INTEGER NOT NULL REFERENCES peer_reviews(id) ON DELETE CASCADE,
      voter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY(review_id, voter_id)
    );

    CREATE INDEX IF NOT EXISTS idx_student_review_votes_voter
      ON student_review_votes(voter_id, review_id);

    CREATE TABLE IF NOT EXISTS student_waitlists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      cohort_id INTEGER NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(student_id, cohort_id)
    );

    CREATE INDEX IF NOT EXISTS idx_student_waitlists_cohort
      ON student_waitlists(cohort_id, created_at, id);

    CREATE TABLE IF NOT EXISTS student_transfer_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      source_enrollment_id INTEGER NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
      source_cohort_id INTEGER NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
      target_cohort_id INTEGER REFERENCES cohorts(id) ON DELETE SET NULL,
      reason TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected')),
      requested_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_student_transfer_pending
      ON student_transfer_requests(source_enrollment_id)
      WHERE status = 'pending';

    CREATE TABLE IF NOT EXISTS student_referrals (
      student_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      referral_code TEXT NOT NULL UNIQUE,
      saved_promo_codes TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const profileColumns = db.prepare('PRAGMA table_info(student_profiles)').all() as Array<{ name: string }>;
  if (!profileColumns.some((column) => column.name === 'peer_directory_opt_in')) {
    db.exec(
      'ALTER TABLE student_profiles ADD COLUMN peer_directory_opt_in INTEGER NOT NULL DEFAULT 0 CHECK(peer_directory_opt_in IN (0, 1))'
    );
  }
}
