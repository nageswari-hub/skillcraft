import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
const router = Router();
// All /api/admin/* routes require authenticated Platform Admin
router.use(requireAuth, requireRole('admin'));
router.get('/health', (_req, res) => {
    res.json({
        ok: true,
        domain: 'admin-governance',
        version: 'pr-01',
        timestamp: new Date().toISOString(),
    });
});
export default router;
