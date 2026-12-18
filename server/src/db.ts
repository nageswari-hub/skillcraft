import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import path from 'node:path';
import fs from 'node:fs';
import { runInstructorMigrations } from './migrations/m2_instructor.js';
import { runAdminMigrations } from './migrations/m3_admin.js';
import { runStudentMigrations } from './migrations/m1_student.js';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'skillcraft.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA foreign_keys = ON;');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('student', 'instructor', 'admin')),
      avatar_initials TEXT NOT NULL,
      bio TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS courses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      category TEXT NOT NULL,
      level TEXT NOT NULL,
      description TEXT NOT NULL,
      instructor_id INTEGER NOT NULL REFERENCES users(id),
      thumbnail_color TEXT NOT NULL DEFAULT '#4f46e5',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS cohorts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      cohort_number INTEGER NOT NULL,
      title TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      price_cents INTEGER NOT NULL,
      capacity INTEGER NOT NULL DEFAULT 40,
      status TEXT NOT NULL CHECK(status IN ('active', 'upcoming', 'completed')),
      schedule_label TEXT NOT NULL DEFAULT 'Tue & Thu · 7:00 PM'
    );

    CREATE TABLE IF NOT EXISTS modules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      sort_order INTEGER NOT NULL,
      title TEXT NOT NULL,
      lesson_type TEXT NOT NULL CHECK(lesson_type IN ('workshop', 'video', 'reading', 'project')),
      duration_min INTEGER NOT NULL DEFAULT 45,
      unlock_day INTEGER NOT NULL DEFAULT 0,
      summary TEXT NOT NULL DEFAULT '',
      content_url TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS enrollments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cohort_id INTEGER NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      promo_code TEXT,
      gross_cents INTEGER NOT NULL,
      discount_cents INTEGER NOT NULL DEFAULT 0,
      net_cents INTEGER NOT NULL,
      platform_fee_cents INTEGER NOT NULL,
      instructor_net_cents INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'completed')),
      enrolled_at TEXT DEFAULT (datetime('now')),
      UNIQUE(cohort_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS module_progress (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      enrollment_id INTEGER NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
      module_id INTEGER NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
      completed INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT,
      UNIQUE(enrollment_id, module_id)
    );

    CREATE TABLE IF NOT EXISTS live_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cohort_id INTEGER NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
      module_id INTEGER REFERENCES modules(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      scheduled_at TEXT NOT NULL,
      duration_min INTEGER NOT NULL DEFAULT 75,
      meeting_url TEXT NOT NULL,
      checkin_code TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled', 'live', 'completed')),
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES live_sessions(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      checked_in_at TEXT DEFAULT (datetime('now')),
      method TEXT NOT NULL DEFAULT 'code' CHECK(method IN ('code', 'manual', 'qr')),
      status TEXT NOT NULL DEFAULT 'present' CHECK(status IN ('present', 'excused')),
      UNIQUE(session_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cohort_id INTEGER NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
      module_id INTEGER REFERENCES modules(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      due_date TEXT NOT NULL,
      max_score INTEGER NOT NULL DEFAULT 100,
      peer_reviews_required INTEGER NOT NULL DEFAULT 2
    );

    CREATE TABLE IF NOT EXISTS submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      submission_url TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      submitted_at TEXT DEFAULT (datetime('now')),
      instructor_score INTEGER,
      instructor_feedback TEXT DEFAULT '',
      reviewed_by INTEGER REFERENCES users(id),
      reviewed_at TEXT,
      status TEXT NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted', 'reviewed')),
      UNIQUE(assignment_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS peer_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      submission_id INTEGER NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
      reviewer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
      score INTEGER NOT NULL DEFAULT 90,
      feedback TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      UNIQUE(submission_id, reviewer_id)
    );

    CREATE TABLE IF NOT EXISTS promo_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      discount_type TEXT NOT NULL CHECK(discount_type IN ('percent', 'fixed')),
      discount_value INTEGER NOT NULL,
      max_uses INTEGER NOT NULL DEFAULT 100,
      used_count INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      expires_at TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS certificates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cert_code TEXT UNIQUE NOT NULL,
      enrollment_id INTEGER NOT NULL UNIQUE REFERENCES enrollments(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id),
      cohort_id INTEGER NOT NULL REFERENCES cohorts(id),
      course_title TEXT NOT NULL,
      cohort_title TEXT NOT NULL,
      student_name TEXT NOT NULL,
      instructor_name TEXT NOT NULL,
      completion_score INTEGER NOT NULL DEFAULT 92,
      attendance_rate INTEGER NOT NULL DEFAULT 90,
      issued_at TEXT DEFAULT (datetime('now')),
      status TEXT NOT NULL DEFAULT 'valid' CHECK(status IN ('valid', 'revoked'))
    );

    CREATE TABLE IF NOT EXISTS payouts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      instructor_id INTEGER NOT NULL REFERENCES users(id),
      amount_cents INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'paid')),
      method TEXT NOT NULL DEFAULT 'Bank Transfer (ACH)',
      reference_note TEXT DEFAULT '',
      requested_at TEXT DEFAULT (datetime('now')),
      processed_at TEXT
    );
  `);

  runInstructorMigrations(db);
  runAdminMigrations(db);
  runStudentMigrations(db);
  seedIfEmpty();
}

function seedIfEmpty(): void {
  const userCount = db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
  if (userCount.cnt > 0) return;

  const hash = bcrypt.hashSync('demo1234', 10);

  const insertUser = db.prepare(
    'INSERT INTO users (name, email, password_hash, role, avatar_initials, bio) VALUES (?, ?, ?, ?, ?, ?)'
  );

  // 1-2: Students, 3-4: Instructors, 5: Admin, 6-8: More Students for realistic cohort rosters
  const u1 = Number(insertUser.run('Aarav Mehta', 'student@skillcraft.io', hash, 'student', 'AM', 'Product Engineer transitioning into AI Systems.').lastInsertRowid);
  const u2 = Number(insertUser.run('Priya Nair', 'priya@skillcraft.io', hash, 'student', 'PN', 'Full-stack developer & design systems enthusiast.').lastInsertRowid);
  const u3 = Number(insertUser.run('Elena Rostova', 'instructor@skillcraft.io', hash, 'instructor', 'ER', 'Principal AI Architect & 10x Cohort Mentor (ex-Stripe).').lastInsertRowid);
  const u4 = Number(insertUser.run('Marcus Vance', 'marcus@skillcraft.io', hash, 'instructor', 'MV', 'Staff Design Engineer & Workshop Host.').lastInsertRowid);
  const u5 = Number(insertUser.run('Sophia Chen', 'admin@skillcraft.io', hash, 'admin', 'SC', 'Platform Operations & Quality Lead at SkillCraft.').lastInsertRowid);
  const u6 = Number(insertUser.run('Rohan Kulkarni', 'rohan@skillcraft.io', hash, 'student', 'RK', 'Backend engineer building distributed workflows.').lastInsertRowid);
  const u7 = Number(insertUser.run('Maya Lin', 'maya@skillcraft.io', hash, 'student', 'ML', 'UX Engineer & rapid prototyper.').lastInsertRowid);
  const u8 = Number(insertUser.run('Liam OConnor', 'liam@skillcraft.io', hash, 'student', 'LO', 'Indie maker & startup founder.').lastInsertRowid);

  // Courses
  const insertCourse = db.prepare(
    'INSERT INTO courses (title, slug, category, level, description, instructor_id, thumbnail_color) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  const c1 = Number(
    insertCourse.run(
      'AI Agents & Production RAG Bootcamp',
      'ai-agents-production-rag',
      'AI Engineering',
      'Intermediate',
      'Master tool-calling agents, hybrid retrieval, eval pipelines, and live deployment in an intensive 4-week cohort with weekly build labs and peer code reviews.',
      u3,
      '#4f46e5'
    ).lastInsertRowid
  );
  const c2 = Number(
    insertCourse.run(
      'Design Systems & Motion Architecture',
      'design-systems-motion',
      'Frontend & Design',
      'Advanced',
      'Architect multi-brand component libraries, Figma-to-code token pipelines, and accessible micro-interactions with live critique sessions.',
      u4,
      '#0d9488'
    ).lastInsertRowid
  );
  const c3 = Number(
    insertCourse.run(
      'Event-Driven Microservices & Scale',
      'event-driven-microservices',
      'Backend Architecture',
      'Intermediate',
      'Build resilient event pipelines, idempotent consumers, and observability dashboards with live architecture teardown workshops.',
      u3,
      '#d97706'
    ).lastInsertRowid
  );

  // Recurring Cohorts (Natural step up from Eventora!)
  const insertCohort = db.prepare(
    'INSERT INTO cohorts (course_id, cohort_number, title, start_date, end_date, price_cents, capacity, status, schedule_label) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  const ch1Completed = Number(
    insertCohort.run(c1, 3, 'Cohort #3 · Autumn Alumni', '2026-10-05', '2026-11-02', 39900, 35, 'completed', 'Tue & Thu · 7:00 PM IST').lastInsertRowid
  );
  const ch1Active = Number(
    insertCohort.run(c1, 4, 'Cohort #4 · Winter Studio', '2026-12-01', '2026-12-29', 44900, 40, 'active', 'Tue & Thu · 7:00 PM IST').lastInsertRowid
  );
  const ch1Upcoming = Number(
    insertCohort.run(c1, 5, 'Cohort #5 · New Year Sprint', '2027-01-12', '2027-02-09', 44900, 40, 'upcoming', 'Tue & Thu · 7:00 PM IST').lastInsertRowid
  );
  const ch2Active = Number(
    insertCohort.run(c2, 2, 'Cohort #2 · Craft Lab', '2026-12-05', '2027-01-02', 34900, 30, 'active', 'Wed & Sat · 6:30 PM IST').lastInsertRowid
  );
  const ch3Upcoming = Number(
    insertCohort.run(c3, 1, 'Cohort #1 · Launch Edition', '2027-01-18', '2027-02-15', 49900, 35, 'upcoming', 'Mon & Wed · 8:00 PM IST').lastInsertRowid
  );

  // Drip Modules for Course 1 (AI Agents) - Cohort #4 started 2026-12-01, today is 2026-12-17 (Day 16)
  // So unlock_day 0, 4, 8, 12, 16 are UNLOCKED, unlock_day 21, 25 are DRIP-LOCKED!
  const insertModule = db.prepare(
    'INSERT INTO modules (course_id, sort_order, title, lesson_type, duration_min, unlock_day, summary, content_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  const m1 = Number(insertModule.run(c1, 1, 'Week 1: Deterministic Tool-Calling & Schemas', 'workshop', 90, 0, 'Design strict JSON tool contracts, retry policies, and state machines.', 'https://skillcraft.io/lessons/ai-1').lastInsertRowid);
  const m2 = Number(insertModule.run(c1, 2, 'Week 1 Lab: Multi-Step Memory & Context Pruning', 'video', 55, 4, 'Build sliding window & episodic memory layers for long-horizon agents.', 'https://skillcraft.io/lessons/ai-2').lastInsertRowid);
  const m3 = Number(insertModule.run(c1, 3, 'Week 2: Hybrid Search, Reranking & Chunking', 'workshop', 85, 8, 'Combine BM25 lexical scoring with dense vectors and cross-encoder rerankers.', 'https://skillcraft.io/lessons/ai-3').lastInsertRowid);
  const m4 = Number(insertModule.run(c1, 4, 'Week 3: Automated Eval Harnesses & Guardrails', 'project', 75, 14, 'Run golden-dataset LLM-as-judge evals in CI before shipping prompts.', 'https://skillcraft.io/lessons/ai-4').lastInsertRowid);
  const m5 = Number(insertModule.run(c1, 5, 'Week 4: Multi-Agent Orchestration & Cost Routing', 'workshop', 90, 21, 'Route tasks across fast and frontier models with circuit breakers.', 'https://skillcraft.io/lessons/ai-5').lastInsertRowid);
  const m6 = Number(insertModule.run(c1, 6, 'Capstone Demo Day & Architecture Critique', 'project', 120, 25, 'Present your live production agent to instructors and alumni peers.', 'https://skillcraft.io/lessons/ai-6').lastInsertRowid);

  // Drip Modules for Course 2 (Design Systems) - started 2026-12-05 (Day 12)
  const dm1 = Number(insertModule.run(c2, 1, 'Token Architecture & Semantic Themes', 'workshop', 75, 0, 'Structure primitive, semantic, and component tokens cleanly.', 'https://skillcraft.io/lessons/ds-1').lastInsertRowid);
  const dm2 = Number(insertModule.run(c2, 2, 'Accessible Primitives & Keyboard Navigation', 'video', 60, 5, 'Build WAI-ARIA compliant popovers, dialogs, and comboboxes.', 'https://skillcraft.io/lessons/ds-2').lastInsertRowid);
  const dm3 = Number(insertModule.run(c2, 3, 'Spring Physics & Layout Transitions', 'workshop', 80, 10, 'Choreograph shared-element transitions at 60fps.', 'https://skillcraft.io/lessons/ds-3').lastInsertRowid);
  const dm4 = Number(insertModule.run(c2, 4, 'Visual Regression & Figma Sync CI', 'project', 65, 18, 'Automate PR previews and token drift checks.', 'https://skillcraft.io/lessons/ds-4').lastInsertRowid);

  // Drip Modules for Course 3
  insertModule.run(c3, 1, 'Event Modeling & Outbox Pattern', 'workshop', 80, 0, 'Guarantee atomic DB writes + event publishing without 2PC.', 'https://skillcraft.io/lessons/ed-1');
  insertModule.run(c3, 2, 'Idempotency Keys & Dead-Letter Recovery', 'video', 50, 7, 'Handle duplicate deliveries and poison pills gracefully.', 'https://skillcraft.io/lessons/ed-2');
  insertModule.run(c3, 3, 'Distributed Tracing with OpenTelemetry', 'project', 70, 14, 'Correlate async consumers across queues and HTTP boundaries.', 'https://skillcraft.io/lessons/ed-3');

  // Promo Codes
  const insertPromo = db.prepare(
    'INSERT INTO promo_codes (code, discount_type, discount_value, max_uses, used_count, active, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  insertPromo.run('EARLY25', 'percent', 25, 100, 14, 1, '2027-03-01');
  insertPromo.run('CRAFT50', 'fixed', 5000, 50, 9, 1, '2027-02-15');
  insertPromo.run('ALUMNI30', 'percent', 30, 40, 6, 1, '2027-04-01');
  insertPromo.run('EXPIRED10', 'percent', 10, 20, 20, 0, '2026-11-01');

  // Enrollments
  const insertEnrollment = db.prepare(
    `INSERT INTO enrollments (cohort_id, student_id, promo_code, gross_cents, discount_cents, net_cents, platform_fee_cents, instructor_net_cents, status, enrolled_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  // Completed Cohort #3 enrollments (gross 39900)
  const eC3_u1 = Number(insertEnrollment.run(ch1Completed, u1, 'EARLY25', 39900, 9975, 29925, 4489, 25436, 'completed', '2026-10-02 10:00:00').lastInsertRowid);
  const eC3_u2 = Number(insertEnrollment.run(ch1Completed, u2, null, 39900, 0, 39900, 5985, 33915, 'completed', '2026-10-03 14:20:00').lastInsertRowid);
  const eC3_u6 = Number(insertEnrollment.run(ch1Completed, u6, 'CRAFT50', 39900, 5000, 34900, 5235, 29665, 'completed', '2026-10-04 09:15:00').lastInsertRowid);

  // Active Cohort #4 enrollments (gross 44900)
  const eC4_u1 = Number(insertEnrollment.run(ch1Active, u1, 'ALUMNI30', 44900, 13470, 31430, 4715, 26715, 'active', '2026-11-28 11:10:00').lastInsertRowid);
  const eC4_u2 = Number(insertEnrollment.run(ch1Active, u2, 'EARLY25', 44900, 11225, 33675, 5051, 28624, 'active', '2026-11-29 15:40:00').lastInsertRowid);
  const eC4_u6 = Number(insertEnrollment.run(ch1Active, u6, null, 44900, 0, 44900, 6735, 38165, 'active', '2026-11-30 08:30:00').lastInsertRowid);
  const eC4_u7 = Number(insertEnrollment.run(ch1Active, u7, 'EARLY25', 44900, 11225, 33675, 5051, 28624, 'active', '2026-11-30 18:05:00').lastInsertRowid);
  const eC4_u8 = Number(insertEnrollment.run(ch1Active, u8, 'CRAFT50', 44900, 5000, 39900, 5985, 33915, 'active', '2026-12-01 09:00:00').lastInsertRowid);

  // Active Cohort #2 (Design Systems) enrollments (gross 34900)
  const eC2_u2 = Number(insertEnrollment.run(ch2Active, u2, null, 34900, 0, 34900, 5235, 29665, 'active', '2026-12-02 10:15:00').lastInsertRowid);
  const eC2_u7 = Number(insertEnrollment.run(ch2Active, u7, 'EARLY25', 34900, 8725, 26175, 3926, 22249, 'active', '2026-12-03 12:30:00').lastInsertRowid);
  const eC2_u8 = Number(insertEnrollment.run(ch2Active, u8, null, 34900, 0, 34900, 5235, 29665, 'active', '2026-12-04 16:45:00').lastInsertRowid);

  // Module Progress
  const insertProgress = db.prepare(
    'INSERT INTO module_progress (enrollment_id, module_id, completed, completed_at) VALUES (?, ?, ?, ?)'
  );
  // Cohort #3 completed all 6 modules
  for (const eid of [eC3_u1, eC3_u2, eC3_u6]) {
    for (const mid of [m1, m2, m3, m4, m5, m6]) {
      insertProgress.run(eid, mid, 1, '2026-10-30 18:00:00');
    }
  }
  // Cohort #4 active progress
  for (const mid of [m1, m2, m3]) insertProgress.run(eC4_u1, mid, 1, '2026-12-14 20:00:00');
  for (const mid of [m1, m2, m3, m4]) insertProgress.run(eC4_u2, mid, 1, '2026-12-16 19:30:00');
  for (const mid of [m1, m2]) insertProgress.run(eC4_u6, mid, 1, '2026-12-10 14:00:00');
  insertProgress.run(eC4_u7, m1, 1, '2026-12-05 11:00:00');
  for (const mid of [m1, m2, m3]) insertProgress.run(eC4_u8, mid, 1, '2026-12-15 16:00:00');

  // Cohort #2 Design Systems progress
  for (const mid of [dm1, dm2]) insertProgress.run(eC2_u2, mid, 1, '2026-12-12 18:00:00');
  for (const mid of [dm1, dm2, dm3]) insertProgress.run(eC2_u7, mid, 1, '2026-12-16 15:00:00');
  insertProgress.run(eC2_u8, dm1, 1, '2026-12-09 10:00:00');

  // Live Sessions
  const insertSession = db.prepare(
    'INSERT INTO live_sessions (cohort_id, module_id, title, scheduled_at, duration_min, meeting_url, checkin_code, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  // Completed sessions for Cohort #4
  const s1 = Number(insertSession.run(ch1Active, m1, 'Kickoff & Tool-Calling Live Lab', '2026-12-01T19:00:00', 90, 'https://meet.skillcraft.io/c4-lab1', 'AI401K', 'completed').lastInsertRowid);
  const s2 = Number(insertSession.run(ch1Active, m3, 'Hybrid RAG & Reranker Teardown', '2026-12-09T19:00:00', 85, 'https://meet.skillcraft.io/c4-lab2', 'RAG88Z', 'completed').lastInsertRowid);
  // Currently LIVE session for Cohort #4!
  const s3 = Number(insertSession.run(ch1Active, m4, 'Eval Harnesses & Guardrails Live Workshop', '2026-12-17T19:00:00', 90, 'https://meet.skillcraft.io/c4-evals', 'LIVE26', 'live').lastInsertRowid);
  // Scheduled upcoming session
  insertSession.run(ch1Active, m5, 'Multi-Agent Routing Architecture Clinic', '2026-12-22T19:00:00', 90, 'https://meet.skillcraft.io/c4-multi', 'ROUT99', 'scheduled');

  // Design Systems live session
  const s4 = Number(insertSession.run(ch2Active, dm1, 'Token Architecture Studio', '2026-12-06T18:30:00', 75, 'https://meet.skillcraft.io/ds-tok', 'TOK202', 'completed').lastInsertRowid);
  const s5 = Number(insertSession.run(ch2Active, dm3, 'Motion Physics & Critique', '2026-12-17T18:30:00', 80, 'https://meet.skillcraft.io/ds-mot', 'MOT77X', 'live').lastInsertRowid);

  // Completed Cohort #3 sessions
  const sC3_1 = Number(insertSession.run(ch1Completed, m1, 'C3 Kickoff Workshop', '2026-10-06T19:00:00', 90, 'https://meet.skillcraft.io/c3-1', 'C3KICK', 'completed').lastInsertRowid);
  const sC3_2 = Number(insertSession.run(ch1Completed, m3, 'C3 RAG Deep Dive', '2026-10-15T19:00:00', 90, 'https://meet.skillcraft.io/c3-2', 'C3RAGS', 'completed').lastInsertRowid);

  // Attendance
  const insertAtt = db.prepare(
    'INSERT INTO attendance (session_id, student_id, checked_in_at, method, status) VALUES (?, ?, ?, ?, ?)'
  );
  for (const sid of [u1, u2, u6, u7, u8]) insertAtt.run(s1, sid, '2026-12-01 19:03:00', 'code', 'present');
  for (const sid of [u1, u2, u7, u8]) insertAtt.run(s2, sid, '2026-12-09 19:05:00', 'qr', 'present');
  insertAtt.run(s3, u2, '2026-12-17 19:01:00', 'code', 'present'); // Aarav (u1) hasn't checked into s3 yet so user can test live check-in with LIVE26!
  insertAtt.run(s4, u2, '2026-12-06 18:32:00', 'code', 'present');
  insertAtt.run(s4, u7, '2026-12-06 18:34:00', 'code', 'present');
  insertAtt.run(sC3_1, u1, '2026-10-06 19:02:00', 'code', 'present');
  insertAtt.run(sC3_1, u2, '2026-10-06 19:04:00', 'code', 'present');
  insertAtt.run(sC3_1, u6, '2026-10-06 19:06:00', 'code', 'present');
  insertAtt.run(sC3_2, u1, '2026-10-15 19:01:00', 'qr', 'present');
  insertAtt.run(sC3_2, u2, '2026-10-15 19:03:00', 'qr', 'present');

  // Assignments
  const insertAssign = db.prepare(
    'INSERT INTO assignments (cohort_id, module_id, title, description, due_date, max_score, peer_reviews_required) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  const a1 = Number(
    insertAssign.run(
      ch1Active,
      m3,
      'Build a Hybrid RAG Pipeline with Reranking',
      'Submit a GitHub repo or demo link showing BM25 + vector retrieval, top-5 reranking, and grounded citations.',
      '2026-12-15',
      100,
      2
    ).lastInsertRowid
  );
  const a2 = Number(
    insertAssign.run(
      ch1Active,
      m4,
      'Automated Eval Suite & Prompt Guardrails',
      'Create a 25-case evaluation harness measuring faithfulness, latency, and refusal accuracy.',
      '2026-12-22',
      100,
      2
    ).lastInsertRowid
  );
  const a3 = Number(
    insertAssign.run(
      ch2Active,
      dm2,
      'Accessible Combobox & Token Theme Switcher',
      'Ship a keyboard-navigable combobox supporting dark/light semantic tokens.',
      '2026-12-20',
      100,
      1
    ).lastInsertRowid
  );

  // Submissions
  const insertSub = db.prepare(
    `INSERT INTO submissions (assignment_id, student_id, submission_url, notes, submitted_at, instructor_score, instructor_feedback, reviewed_by, reviewed_at, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const sub1 = Number(
    insertSub.run(
      a1,
      u1,
      'https://github.com/aarav-mehta/hybrid-rag-eval',
      'Implemented reciprocal rank fusion + Cohere-style cross-encoder rerank. Latency p95 is 420ms.',
      '2026-12-14 17:30:00',
      94,
      'Clean RRF implementation and great citation formatting. Consider caching query embeddings for frequent terms.',
      u3,
      '2026-12-15 11:00:00',
      'reviewed'
    ).lastInsertRowid
  );
  const sub2 = Number(
    insertSub.run(
      a1,
      u2,
      'https://github.com/priya-nair/semantic-rag-studio',
      'Added chunk overlap ablation tests across 256, 512, and 1024 token windows.',
      '2026-12-14 21:15:00',
      null,
      '',
      null,
      null,
      'submitted'
    ).lastInsertRowid
  );
  const sub3 = Number(
    insertSub.run(
      a1,
      u6,
      'https://github.com/rohan-k/vector-bm25-bridge',
      'Focused on SQLite FTS5 + cosine vector scoring in pure TypeScript.',
      '2026-12-15 09:40:00',
      89,
      'Solid zero-dependency approach with FTS5! Add unit tests for empty-query edge cases.',
      u3,
      '2026-12-16 10:20:00',
      'reviewed'
    ).lastInsertRowid
  );
  insertSub.run(
    a3,
    u7,
    'https://github.com/maya-lin/aria-combobox-tokens',
    'Full roving tabindex + CSS custom property token bridge.',
    '2026-12-16 14:10:00',
    null,
    '',
    null,
    null,
    'submitted'
  );

  // Peer Reviews
  const insertPeer = db.prepare(
    'INSERT INTO peer_reviews (submission_id, reviewer_id, rating, score, feedback) VALUES (?, ?, ?, ?, ?)'
  );
  insertPeer.run(sub1, u2, 5, 95, 'Super clear README and benchmark table—loved the p95 latency breakdown!');
  insertPeer.run(sub1, u6, 5, 92, 'RRF weights were well tuned; tested locally and citations matched.');
  insertPeer.run(sub2, u6, 4, 88, 'Great ablation comparison across chunk sizes.');
  insertPeer.run(sub3, u1, 4, 90, 'FTS5 integration is super lightweight and fast.');

  // Certificates (for completed Cohort #3 alumni!)
  const insertCert = db.prepare(
    `INSERT INTO certificates (cert_code, enrollment_id, student_id, cohort_id, course_title, cohort_title, student_name, instructor_name, completion_score, attendance_rate, issued_at, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertCert.run(
    'SC-2026-8841',
    eC3_u1,
    u1,
    ch1Completed,
    'AI Agents & Production RAG Bootcamp',
    'Cohort #3 · Autumn Alumni',
    'Aarav Mehta',
    'Elena Rostova',
    95,
    100,
    '2026-11-03 10:00:00',
    'valid'
  );
  insertCert.run(
    'SC-2026-8842',
    eC3_u2,
    u2,
    ch1Completed,
    'AI Agents & Production RAG Bootcamp',
    'Cohort #3 · Autumn Alumni',
    'Priya Nair',
    'Elena Rostova',
    97,
    100,
    '2026-11-03 10:05:00',
    'valid'
  );
  insertCert.run(
    'SC-2026-8843',
    eC3_u6,
    u6,
    ch1Completed,
    'AI Agents & Production RAG Bootcamp',
    'Cohort #3 · Autumn Alumni',
    'Rohan Kulkarni',
    'Elena Rostova',
    91,
    90,
    '2026-11-03 10:10:00',
    'valid'
  );

  // Payouts
  const insertPayout = db.prepare(
    'INSERT INTO payouts (instructor_id, amount_cents, status, method, reference_note, requested_at, processed_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  insertPayout.run(u3, 85000, 'paid', 'Stripe Connect Express', 'Cohort #3 Settlement Batch #1', '2026-11-05 09:00:00', '2026-11-06 14:30:00');
  insertPayout.run(u3, 60000, 'pending', 'Bank Transfer (ACH)', 'Cohort #4 Mid-Term Draw', '2026-12-15 11:20:00', null);
  insertPayout.run(u4, 30000, 'pending', 'Bank Transfer (ACH)', 'Design Systems Cohort #2 Draw', '2026-12-16 09:45:00', null);

  void u5;
}
