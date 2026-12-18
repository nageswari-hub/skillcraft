import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import taxProfileRoutes from './taxProfile.js';
import profileRoutes from './profile.js';
import teachingAssistants, { courseAccess } from './teachingAssistants.js';
import certificateRoutes from './batchCertificates.js';
import statementRoutes from './payoutStatement.js';
import payoutMethodRoutes from './payoutMethods.js';
import revenueRoutes from './revenue.js';
import campaignRoutes, { visitCampaign } from './campaignLinks.js';
import duplicateRoutes from './duplicates.js';
import announcementRoutes from './announcements.js';
import peerRoutes from './peerPairs.js';
import macroRoutes from './feedbackMacros.js';
import rubricGradeRoutes from './rubricGrade.js';
import rubricRoutes from './rubrics.js';
import resourceRoutes from './resources.js';
import atRiskRoutes from './atRisk.js';
import attendanceRoutes from './attendance.js';
import qaRoutes from './qa.js';
import pollRoutes from './polls.js';
import { submitRating, feedbackSummary } from './feedback.js';
import rotateCodeRoutes from './rotateCode.js';
import waitlistRoutes from './waitlist.js';
import batchRoutes from './batch.js';
import cloneRoutes from './clone.js';
import { type AuthRequest, requireAuth, requireRole } from '../../middleware/auth.js';

import dripPreviewRoutes from './dripPreview.js';
import reorderRoutes from './reorder.js';

const router = Router();
router.get('/campaign-links/visit/:code', visitCampaign);
router.use(requireAuth);
router.use('/sessions/:id/polls', pollRoutes);
router.post('/sessions/:id/ratings', requireRole('student'), submitRating);
router.use(requireRole('instructor'));
router.use('/profile', profileRoutes);
router.get('/sessions/:id/feedback-summary', feedbackSummary);
router.use(teachingAssistants);

router.get('/health', (_req, res) => {
  res.json({ ok: true, domain: 'instructor' });
});

const metadata = z.object({
  syllabus: z.string().max(20000),
  learning_outcomes: z.string().max(5000),
  prerequisites: z.string().max(5000),
}).strict();

router.route('/courses/:id/meta')
  .all((req: AuthRequest, res, next) => {
    const id = Number(req.params.id);
    if (!/^[1-9]\d*$/.test(String(req.params.id)) || !Number.isSafeInteger(id)) {
      res.status(400).json({ error: 'Invalid course ID' });
      return;
    }
    const owned = db.prepare(`SELECT 1 FROM courses c WHERE c.id = ? AND ${courseAccess('management')}`)
      .get(id, req.user!.id);
    if (!owned) {
      res.status(404).json({ error: 'Course not found' });
      return;
    }
    next();
  })
  .get((req, res) => {
    const row = db.prepare('SELECT * FROM instructor_course_meta WHERE course_id = ?')
      .get(Number(req.params.id));
    res.json(row ?? {
      course_id: Number(req.params.id), syllabus: '', learning_outcomes: '', prerequisites: '', updated_at: null,
    });
  })
  .put((req, res) => {
    const parsed = metadata.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide text for all three fields within the allowed lengths.' });
      return;
    }
    const { syllabus, learning_outcomes, prerequisites } = parsed.data;
    const row = db.prepare(`
      INSERT INTO instructor_course_meta (course_id, syllabus, learning_outcomes, prerequisites)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(course_id) DO UPDATE SET
        syllabus = excluded.syllabus,
        learning_outcomes = excluded.learning_outcomes,
        prerequisites = excluded.prerequisites,
        updated_at = CURRENT_TIMESTAMP
      RETURNING *
    `).get(Number(req.params.id), syllabus, learning_outcomes, prerequisites);
    res.json(row);
  });

router.use(taxProfileRoutes);
router.use(certificateRoutes);
router.use(statementRoutes);
router.use(payoutMethodRoutes);
router.use(revenueRoutes);
router.use(campaignRoutes);
router.use(duplicateRoutes);
router.use(announcementRoutes);
router.use(peerRoutes);
router.use(macroRoutes);
router.use(rubricGradeRoutes);
router.use(rubricRoutes);
router.use(resourceRoutes);
router.use(atRiskRoutes);
router.use(attendanceRoutes);
router.use(qaRoutes);
router.use(rotateCodeRoutes);
router.use(waitlistRoutes);
router.use(batchRoutes);
router.use(cloneRoutes);
router.use(reorderRoutes);
router.use(dripPreviewRoutes);

export default router;
