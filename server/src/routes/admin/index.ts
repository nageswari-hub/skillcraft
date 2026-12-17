import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import auditRoutes from './audit.js';

const router = Router();

// All /api/admin/* routes require authenticated Platform Admin
router.use(requireAuth, requireRole('admin'));

router.get('/health', (_req, res) => {
  res.json({
    ok: true,
    domain: 'admin-governance',
    version: 'pr-02',
    timestamp: new Date().toISOString(),
  });
});

router.use('/audit-logs', auditRoutes);

export default router;
