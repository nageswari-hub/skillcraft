import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import notesRoutes from './notes.js';
import calendarRoutes from './calendar.js';
import profileRoutes from './profile.js';
import moduleCommentsRoutes from './moduleComments.js';
import streakRoutes from './streak.js';
import rsvpRoutes from './rsvp.js';
import checkinQrRoutes from './checkinQr.js';
import sessionBookmarksRoutes from './sessionBookmarks.js';
import assignmentDraftRoutes from './assignmentDrafts.js';
import submissionLinksRoutes from './submissionLinks.js';
import peerQueueRoutes from './peerQueue.js';
import reviewVotesRoutes from './reviewVotes.js';
import waitlistRoutes from './waitlist.js';
import transfersRoutes from './transfers.js';
import referralsRoutes from './referrals.js';
import invoicesRoutes from './invoices.js';
import cohortPeersRoutes from './cohortPeers.js';

const router = Router();

// All /api/student/* routes require authenticated Student
router.use(requireAuth, requireRole('student'));

router.get('/health', (_req, res) => {
  res.json({
    ok: true,
    domain: 'student-learning',
    version: 'pr-01',
    timestamp: new Date().toISOString(),
  });
});

router.use('/notes', notesRoutes);
router.use('/calendar.ics', calendarRoutes);
router.use('/profile', profileRoutes);
router.use('/modules', moduleCommentsRoutes);
router.use('/streak', streakRoutes);
router.use('/rsvp', rsvpRoutes);
router.use('/checkin-qr', checkinQrRoutes);
router.use('/sessions', sessionBookmarksRoutes);
router.use('/assignment-drafts', assignmentDraftRoutes);
router.use('/submission-links', submissionLinksRoutes);
router.use('/peer-queue', peerQueueRoutes);
router.use('/review-votes', reviewVotesRoutes);
router.use('/waitlist', waitlistRoutes);
router.use('/transfers', transfersRoutes);
router.use('/referrals', referralsRoutes);
router.use('/invoices', invoicesRoutes);
router.use('/cohort', cohortPeersRoutes);

export default router;
