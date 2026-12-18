import { Router } from 'express';
import healthRoutes from './health.js';
import { validateDateRange } from './dateRangeMiddleware.js';

const router = Router();

router.use('/', healthRoutes);
router.use(validateDateRange);

export default router;
