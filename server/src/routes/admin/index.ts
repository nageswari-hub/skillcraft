import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import auditRoutes from './audit.js';
import approvalsRoutes from './approvals.js';
import kycRoutes from './kyc.js';
import usersRoutes from './users.js';
import adminPromosRoutes from './promos.js';
import refundsRoutes from './refunds.js';
import feeTiersRoutes from './feeTiers.js';
import adminPayoutsRoutes from './payouts.js';
import ledgerRoutes from './ledger.js';
import adminCertsRoutes from './certs.js';
import moderationRoutes from './moderation.js';
import bannersRoutes from './banners.js';
import webhooksRoutes from './webhooks.js';
import apiKeysRoutes from './apiKeys.js';
import featureFlagsRoutes from './featureFlags.js';
import backupRoutes from './backup.js';
import guardrailsRoutes from './guardrails.js';
import slaRoutes from './sla.js';
import emailsRoutes from './emails.js';
import searchRoutes from './search.js';
import exportsRoutes from './exports.js';

const router = Router();

// All /api/admin/* routes require authenticated Platform Admin
router.use(requireAuth, requireRole('admin'));

router.get('/health', (_req, res) => {
  res.json({
    ok: true,
    domain: 'admin-governance',
    version: 'pr-29',
    timestamp: new Date().toISOString(),
  });
});

router.use('/audit-logs', auditRoutes);
router.use('/approvals', approvalsRoutes);
router.use('/kyc', kycRoutes);
router.use('/users', usersRoutes);
router.use('/promos', adminPromosRoutes);
router.use('/refunds', refundsRoutes);
router.use('/fee-tiers', feeTiersRoutes);
router.use('/payouts', adminPayoutsRoutes);
router.use('/ledger', ledgerRoutes);
router.use('/certs', adminCertsRoutes);
router.use('/moderation', moderationRoutes);
router.use('/banners', bannersRoutes);
router.use('/webhooks', webhooksRoutes);
router.use('/api-keys', apiKeysRoutes);
router.use('/feature-flags', featureFlagsRoutes);
router.use('/backup', backupRoutes);
router.use('/guardrails', guardrailsRoutes);
router.use('/sla', slaRoutes);
router.use('/emails', emailsRoutes);
router.use('/search', searchRoutes);
router.use('/exports', exportsRoutes);

export default router;
