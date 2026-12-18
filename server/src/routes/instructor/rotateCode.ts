import { randomInt } from 'node:crypto';
import { Router } from 'express';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

router.post('/sessions/:id/rotate-code', (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!/^[1-9]\d*$/.test(String(req.params.id)) || !Number.isSafeInteger(id)) {
    res.status(400).json({ error: 'Invalid session ID.' });
    return;
  }

  const owner = req.user!.id;
  const session = db.prepare(`
    SELECT s.checkin_code, s.status FROM live_sessions s
    JOIN cohorts ch ON ch.id = s.cohort_id
    JOIN courses c ON c.id = ch.course_id
    WHERE s.id = ? AND c.instructor_id = ?
  `).get(id, owner) as { checkin_code: string; status: string } | undefined;
  if (!session) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  if (session.status !== 'live') {
    res.status(409).json({ error: 'Only live sessions can rotate check-in codes.' });
    return;
  }

  let code: string;
  do {
    code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('');
  } while (code === session.checkin_code);

  // Compare the previous code so a concurrent rotation cannot overwrite a newer one.
  const updated = db.prepare(`
    UPDATE live_sessions SET checkin_code = ?, checkin_rotated_at = ?
    WHERE id = ? AND status = 'live' AND checkin_code = ?
      AND cohort_id IN (SELECT ch.id FROM cohorts ch JOIN courses c ON c.id = ch.course_id WHERE c.instructor_id = ?)
    RETURNING checkin_code, checkin_rotated_at
  `).get(code, new Date().toISOString(), id, session.checkin_code, owner);
  if (!updated) {
    res.status(409).json({ error: 'Session changed. Refresh before rotating again.' });
    return;
  }
  res.set('Cache-Control', 'no-store').json(updated);
});

export default router;
