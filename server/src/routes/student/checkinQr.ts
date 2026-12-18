import { Router } from 'express';
import { z } from 'zod';
import type { AuthRequest } from '../../middleware/auth.js';
import { checkInStudent } from '../../studentCheckin.js';

const router = Router();

const payloadSchema = z.object({
  type: z.literal('skillcraft-checkin'),
  sessionId: z.number().int().positive(),
  code: z.string().min(1).max(64),
}).strict();

router.post('/', (req: AuthRequest, res) => {
  const rawPayload = z
    .object({
      payload: z.string().trim().min(1).max(2048),
      session_id: z.number().int().positive(),
    })
    .strict()
    .safeParse(req.body);
  if (!rawPayload.success) {
    res.status(400).json({ error: 'Paste a valid workshop QR payload' });
    return;
  }

  let decoded: unknown;
  try {
    decoded = JSON.parse(rawPayload.data.payload);
  } catch {
    res.status(400).json({ error: 'QR payload must be valid JSON' });
    return;
  }

  const parsedPayload = payloadSchema.safeParse(decoded);
  if (!parsedPayload.success) {
    res.status(400).json({ error: 'QR payload is not a valid SkillCraft workshop code' });
    return;
  }
  if (parsedPayload.data.sessionId !== rawPayload.data.session_id) {
    res.status(400).json({ error: 'QR code does not match the selected workshop' });
    return;
  }

  const result = checkInStudent(req.user!.id, parsedPayload.data.sessionId, parsedPayload.data.code);
  if (!result.ok) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json(result);
});

export default router;
