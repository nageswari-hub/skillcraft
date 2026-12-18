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
    CREATE INDEX IF NOT EXISTS idx_instructor_queue
      ON submissions(assignment_id, submitted_at DESC, id DESC);
    CREATE INDEX IF NOT EXISTS idx_instructor_assignments ON assignments(cohort_id, due_date);

    CREATE TABLE IF NOT EXISTS instructor_public_profiles (
      instructor_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      headline TEXT NOT NULL,
      expertise TEXT NOT NULL,
      qualifications TEXT NOT NULL,
      certifications TEXT NOT NULL CHECK(json_valid(certifications)),
      linkedin TEXT NOT NULL,
      github TEXT NOT NULL,
      portfolio TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS instructor_session_ratings (
      session_id INTEGER NOT NULL REFERENCES live_sessions(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL CHECK(typeof(rating) = 'integer' AND rating BETWEEN 1 AND 5),
      feedback TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (session_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS instructor_tas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      assigned_role TEXT NOT NULL CHECK(assigned_role IN ('Co-Instructor','Teaching Assistant')),
      permissions TEXT NOT NULL CHECK(json_valid(permissions)),
      invitation_status TEXT NOT NULL DEFAULT 'pending' CHECK(invitation_status IN ('pending','accepted')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(course_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS instructor_tax_profiles (
      instructor_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      legal_entity_name TEXT NOT NULL,
      business_type TEXT NOT NULL CHECK(business_type IN ('individual','business')),
      billing_address TEXT NOT NULL,
      country TEXT NOT NULL,
      tax_registration_encrypted BLOB NOT NULL,
      invoice_email TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS instructor_payout_methods (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      instructor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      method TEXT NOT NULL CHECK(method IN ('ach', 'stripe')),
      provider_reference TEXT NOT NULL,
      masked_account TEXT NOT NULL,
      preferred INTEGER NOT NULL DEFAULT 0 CHECK(preferred IN (0, 1)),
      verification_status TEXT NOT NULL DEFAULT 'unverified'
        CHECK(verification_status IN ('unverified', 'pending', 'verified', 'failed')),
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(instructor_id, method)
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_instructor_preferred_payout
      ON instructor_payout_methods(instructor_id) WHERE preferred = 1;

    CREATE TABLE IF NOT EXISTS instructor_campaign_links (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      instructor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      cohort_id INTEGER NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
      campaign_name TEXT NOT NULL,
      tracking_code TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')),
      clicks INTEGER NOT NULL DEFAULT 0 CHECK(clicks >= 0),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_instructor_campaign_owner ON instructor_campaign_links(instructor_id);

    CREATE TABLE IF NOT EXISTS instructor_peer_pairs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
      reviewer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reviewee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      submission_id INTEGER NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CHECK(reviewer_id <> reviewee_id),
      UNIQUE(assignment_id, reviewer_id, reviewee_id),
      UNIQUE(submission_id, reviewer_id)
    );

    CREATE TABLE IF NOT EXISTS instructor_announcements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cohort_id INTEGER NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
      instructor_id INTEGER NOT NULL REFERENCES users(id),
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    CREATE INDEX IF NOT EXISTS idx_instructor_announcements_cohort
      ON instructor_announcements(cohort_id, pinned DESC, created_at DESC, id DESC);

    CREATE TABLE IF NOT EXISTS instructor_feedback_macros (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      instructor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      feedback_text TEXT NOT NULL,
      category TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_feedback_macros_owner ON instructor_feedback_macros(instructor_id);

    CREATE TABLE IF NOT EXISTS instructor_rubric_scores (
      submission_id INTEGER NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
      criterion_id INTEGER NOT NULL,
      criteria TEXT NOT NULL,
      weight REAL NOT NULL,
      max_pts REAL NOT NULL,
      score REAL NOT NULL CHECK(score >= 0 AND score <= max_pts),
      PRIMARY KEY (submission_id, criterion_id)
    );

    CREATE TABLE IF NOT EXISTS instructor_rubrics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
      criteria TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      weight REAL NOT NULL CHECK(weight > 0 AND weight <= 100),
      max_pts REAL NOT NULL CHECK(max_pts > 0)
    );
    CREATE INDEX IF NOT EXISTS idx_instructor_rubrics_assignment ON instructor_rubrics(assignment_id);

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
    CREATE TABLE IF NOT EXISTS instructor_attendance_overrides (
      session_id INTEGER NOT NULL REFERENCES live_sessions(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      excused INTEGER NOT NULL CHECK(excused IN (0, 1)),
      PRIMARY KEY (session_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS instructor_qa_status (
      session_id INTEGER NOT NULL REFERENCES live_sessions(id) ON DELETE CASCADE,
      question_id INTEGER NOT NULL,
      pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0, 1)),
      answered INTEGER NOT NULL DEFAULT 0 CHECK(answered IN (0, 1)),
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (session_id, question_id)
    );

    CREATE TABLE IF NOT EXISTS instructor_polls (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES live_sessions(id) ON DELETE CASCADE,
      question TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('multiple_choice','pulse')),
      options TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','active','closed')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_instructor_polls_session ON instructor_polls(session_id);
    CREATE TABLE IF NOT EXISTS instructor_poll_votes (
      poll_id INTEGER NOT NULL REFERENCES instructor_polls(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      option_index INTEGER NOT NULL CHECK(option_index >= 0),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (poll_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS instructor_course_meta (
      course_id INTEGER PRIMARY KEY REFERENCES courses(id) ON DELETE CASCADE,
      syllabus TEXT NOT NULL DEFAULT '',
      learning_outcomes TEXT NOT NULL DEFAULT '',
      prerequisites TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
}
