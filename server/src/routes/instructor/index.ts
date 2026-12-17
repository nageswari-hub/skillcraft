import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';

import reorderRoutes from './reorder.js';

const router = Router();
router.use(requireAuth, requireRole('instructor'));

router.get('/health', (_req, res) => {
  res.json({ ok: true, domain: 'instructor' });
});

router.use(reorderRoutes);

export default router;
