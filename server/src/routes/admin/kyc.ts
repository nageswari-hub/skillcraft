import { Router } from 'express';
import { db } from '../../db.js';
import { AuthRequest } from '../../middleware/auth.js';
import { logAdminAction } from './audit.js';

const router = Router();

router.get('/', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT u.id as instructor_id, u.name, u.email, u.avatar_initials,
              (SELECT COUNT(*) FROM courses c WHERE c.instructor_id = u.id) as courses_count,
              COALESCE(k.verified, 0) as verified,
              COALESCE(k.badge_label, 'Verified Educator') as badge_label,
              COALESCE(k.kyc_notes, '') as kyc_notes,
              COALESCE(k.verified_by, '') as verified_by,
              k.verified_at
       FROM users u
       LEFT JOIN admin_instructor_kyc k ON k.instructor_id = u.id
       WHERE u.role = 'instructor'
       ORDER BY u.id ASC`
    )
    .all();
  res.json({ instructors: rows });
});

router.patch('/:instructorId', (req: AuthRequest, res) => {
  const instructorId = Number(req.params.instructorId);
  const verified = req.body?.verified ? 1 : 0;
  const badgeLabel =
    typeof req.body?.badge_label === 'string' && req.body.badge_label.trim()
      ? req.body.badge_label.trim()
      : 'Verified Educator';
  const kycNotes = typeof req.body?.kyc_notes === 'string' ? req.body.kyc_notes.trim() : '';

  db.prepare(
    `INSERT INTO admin_instructor_kyc (instructor_id, verified, badge_label, kyc_notes, verified_by, verified_at)
     VALUES (?, ?, ?, ?, ?, CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END)
     ON CONFLICT(instructor_id)
     DO UPDATE SET verified = excluded.verified, badge_label = excluded.badge_label, kyc_notes = excluded.kyc_notes,
                   verified_by = excluded.verified_by, verified_at = CASE WHEN excluded.verified = 1 THEN datetime('now') ELSE NULL END`
  ).run(instructorId, verified, badgeLabel, kycNotes, req.user!.name, verified);

  logAdminAction({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorEmail: req.user!.email,
    action: verified ? 'INSTRUCTOR_VERIFIED' : 'INSTRUCTOR_UNVERIFIED',
    targetType: 'instructor',
    targetId: instructorId,
    details: { badge_label: badgeLabel, kyc_notes: kycNotes },
  });

  res.json({ ok: true, verified: Boolean(verified) });
});

export default router;
