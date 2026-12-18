import { Router } from 'express';
import healthRoutes from './health.js';
import overviewRoutes from './overview.js';
import cohortDeltasRoutes from './cohortDeltas.js';
import { validateDateRange } from './dateRangeMiddleware.js';

const router = Router();

router.use('/', healthRoutes);
router.use(validateDateRange);
router.use('/', overviewRoutes);
router.use('/', cohortDeltasRoutes);

export default router;
