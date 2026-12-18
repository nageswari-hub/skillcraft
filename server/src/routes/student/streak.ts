import { Router } from 'express';
import { getStudentActivitySummary } from '../../studentActivity.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();

router.get('/', (req: AuthRequest, res) => {
  res.json(getStudentActivitySummary(req.user!.id));
});

export default router;
