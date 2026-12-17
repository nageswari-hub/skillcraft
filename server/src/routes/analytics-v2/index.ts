import { Router } from 'express';

const router = Router();

/**
 * GET /api/analytics/v2/health
 * Confirms the isolated analytics v2 module is mounted and available.
 */
router.get('/health', (_req, res) => {
  res.json({
    ok: true,
    domain: 'analytics-v2',
    version: 'pr-01',
    timestamp: new Date().toISOString(),
  });
});

export default router;
