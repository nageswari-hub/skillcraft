import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import auditRoutes from './audit.js';
import approvalsRoutes from './approvals.js';
import kycRoutes from './kyc.js';

const router = Router();

// All /api/admin/* routes require authenticated Platform Admin
router.use(requireAuth, requireRole('admin'));

router.get('/health', (_req, res) => {
  res.json({
    ok: true,
    domain: 'admin-governance',
    version: 'pr-04',
    timestamp: new Date().toISOString(),
  });
});

router.use('/audit-logs', auditRoutes);
router.use('/approvals', approvalsRoutes);
router.use('/kyc', kycRoutes);

export default router;
