import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import notesRoutes from './notes.js';
import calendarRoutes from './calendar.js';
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
export default router;
