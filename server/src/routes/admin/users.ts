import { Router } from 'express';
import { db } from '../../db.js';
import { AuthRequest } from '../../middleware/auth.js';
import { logAdminAction } from './audit.js';

const router = Router();

router.get('/', (req, res) => {
  const page = Math.max(1, Number(req.query.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize ?? 20)));
  const offset = (page - 1) * pageSize;

  const total = (db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number }).cnt;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const users = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.role, u.avatar_initials, u.created_at,
              (SELECT COUNT(*) FROM enrollments e WHERE e.student_id = u.id) as enrollments_count,
              (SELECT COUNT(*) FROM courses c WHERE c.instructor_id = u.id) as courses_count,
              COALESCE(s.suspended, 0) as suspended,
              COALESCE(s.reason, '') as suspension_reason
       FROM users u
       LEFT JOIN admin_user_status s ON s.user_id = u.id
       ORDER BY u.id ASC
       LIMIT ? OFFSET ?`
    )
    .all(pageSize, offset);
  res.json({ users, pagination: { page, pageSize, total, totalPages } });
});

router.patch('/:id/role-status', (req: AuthRequest, res) => {
  const targetId = Number(req.params.id);
  const role = req.body?.role;
  const suspended = req.body?.suspended;
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

  if (targetId === req.user!.id && suspended === true) {
    res.status(400).json({ error: 'You cannot suspend your own active admin account' });
    return;
  }

  if (role !== undefined) {
    if (!['student', 'instructor', 'admin'].includes(role)) {
      res.status(400).json({ error: 'Invalid role' });
      return;
    }
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, targetId);
  }

  if (suspended !== undefined) {
    const suspInt = suspended ? 1 : 0;
    db.prepare(
      `INSERT INTO admin_user_status (user_id, suspended, reason, updated_by, updated_at)
       VALUES (?, ?, ?, ?, datetime('now'))
       ON CONFLICT(user_id)
       DO UPDATE SET suspended = excluded.suspended, reason = excluded.reason, updated_by = excluded.updated_by, updated_at = datetime('now')`
    ).run(targetId, suspInt, reason, req.user!.name);
  }

  logAdminAction({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorEmail: req.user!.email,
    action: 'USER_ROLE_STATUS_UPDATED',
    targetType: 'user',
    targetId,
    details: { role, suspended, reason },
  });

  res.json({ ok: true });
});

router.get('/:id/timeline', (req, res) => {
  const userId = Number(req.params.id);
  const user = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.role, u.bio, u.created_at,
              COALESCE(s.suspended, 0) as suspended, COALESCE(s.reason, '') as suspension_reason
       FROM users u
       LEFT JOIN admin_user_status s ON s.user_id = u.id
       WHERE u.id = ?`
    )
    .get(userId);

  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const events: Array<{ type: string; title: string; detail: string; timestamp: string }> = [];

  const enrollments = db
    .prepare(
      `SELECT e.enrolled_at, e.net_cents, e.promo_code, ch.title as cohort_title, c.title as course_title
       FROM enrollments e
       JOIN cohorts ch ON ch.id = e.cohort_id
       JOIN courses c ON c.id = ch.course_id
       WHERE e.student_id = ?`
    )
    .all(userId) as Array<Record<string, unknown>>;
  for (const e of enrollments) {
    events.push({
      type: 'ENROLLMENT',
      title: `Enrolled in ${e.course_title} (${e.cohort_title})`,
      detail: `Paid $${(Number(e.net_cents) / 100).toFixed(2)}${e.promo_code ? ` · Promo: ${e.promo_code}` : ''}`,
      timestamp: String(e.enrolled_at),
    });
  }

  const attendance = db
    .prepare(
      `SELECT a.checked_in_at, a.method, ls.title as session_title
       FROM attendance a
       JOIN live_sessions ls ON ls.id = a.session_id
       WHERE a.student_id = ?`
    )
    .all(userId) as Array<Record<string, unknown>>;
  for (const a of attendance) {
    events.push({
      type: 'ATTENDANCE',
      title: `Checked into live session: ${a.session_title}`,
      detail: `Method: ${a.method}`,
      timestamp: String(a.checked_in_at),
    });
  }

  const submissions = db
    .prepare(
      `SELECT s.submitted_at, s.status, s.instructor_score, a.title as assignment_title
       FROM submissions s
       JOIN assignments a ON a.id = s.assignment_id
       WHERE s.student_id = ?`
    )
    .all(userId) as Array<Record<string, unknown>>;
  for (const s of submissions) {
    events.push({
      type: 'SUBMISSION',
      title: `Submitted assignment: ${s.assignment_title}`,
      detail: s.instructor_score !== null ? `Graded: ${s.instructor_score}/100` : `Status: ${s.status}`,
      timestamp: String(s.submitted_at),
    });
  }

  const certs = db
    .prepare('SELECT cert_code, course_title, issued_at, status FROM certificates WHERE student_id = ?')
    .all(userId) as Array<Record<string, unknown>>;
  for (const c of certs) {
    events.push({
      type: 'CERTIFICATE',
      title: `Certificate ${c.cert_code} (${c.status})`,
      detail: String(c.course_title),
      timestamp: String(c.issued_at),
    });
  }

  const payouts = db
    .prepare('SELECT amount_cents, status, method, requested_at FROM payouts WHERE instructor_id = ?')
    .all(userId) as Array<Record<string, unknown>>;
  for (const p of payouts) {
    events.push({
      type: 'PAYOUT',
      title: `Payout requested ($${(Number(p.amount_cents) / 100).toFixed(2)})`,
      detail: `${p.method} · ${p.status}`,
      timestamp: String(p.requested_at),
    });
  }

  const auditEvents = db
    .prepare(
      `SELECT action, details_json, created_at FROM admin_audit_logs
       WHERE target_type IN ('user', 'instructor') AND target_id = ?`
    )
    .all(String(userId)) as Array<Record<string, unknown>>;
  for (const a of auditEvents) {
    events.push({
      type: 'ADMIN_ACTION',
      title: `Admin: ${a.action}`,
      detail: String(a.details_json),
      timestamp: String(a.created_at),
    });
  }

  events.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  res.json({ user, events });
});

router.get('/:id/export.json', (req: AuthRequest, res) => {
  const userId = Number(req.params.id);
  const profile = db
    .prepare('SELECT id, name, email, role, avatar_initials, bio, created_at FROM users WHERE id = ?')
    .get(userId);
  if (!profile) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const enrollments = db.prepare('SELECT * FROM enrollments WHERE student_id = ?').all(userId);
  const attendance = db.prepare('SELECT * FROM attendance WHERE student_id = ?').all(userId);
  const submissions = db.prepare('SELECT * FROM submissions WHERE student_id = ?').all(userId);
  const peerReviews = db.prepare('SELECT * FROM peer_reviews WHERE reviewer_id = ?').all(userId);
  const certificates = db.prepare('SELECT * FROM certificates WHERE student_id = ?').all(userId);
  const payouts = db.prepare('SELECT * FROM payouts WHERE instructor_id = ?').all(userId);

  logAdminAction({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorEmail: req.user!.email,
    action: 'GDPR_USER_EXPORTED',
    targetType: 'user',
    targetId: userId,
  });

  const payload = {
    exported_at: new Date().toISOString(),
    gdpr_subject_id: userId,
    profile,
    enrollments,
    attendance,
    submissions,
    peer_reviews: peerReviews,
    certificates,
    payouts,
  };

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="skillcraft-gdpr-user-${userId}.json"`);
  res.send(JSON.stringify(payload, null, 2));
});

export default router;
