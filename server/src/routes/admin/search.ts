import { Router } from 'express';
import { db } from '../../db.js';

const router = Router();

router.get('/', (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!q) {
    res.json({ users: [], cohorts: [], certs: [], promos: [] });
    return;
  }

  const like = `%${q}%`;

  const users = db
    .prepare('SELECT id, name, email, role FROM users WHERE name LIKE ? OR email LIKE ? LIMIT 8')
    .all(like, like);

  const cohorts = db
    .prepare(
      `SELECT ch.id, ch.title, ch.status, c.title as course_title
       FROM cohorts ch
       JOIN courses c ON c.id = ch.course_id
       WHERE ch.title LIKE ? OR c.title LIKE ?
       LIMIT 8`
    )
    .all(like, like);

  const certs = db
    .prepare(
      'SELECT cert_code, student_name, course_title, status FROM certificates WHERE cert_code LIKE ? OR student_name LIKE ? LIMIT 8'
    )
    .all(like, like);

  const promos = db
    .prepare('SELECT id, code, discount_type, discount_value, active FROM promo_codes WHERE code LIKE ? LIMIT 8')
    .all(like);

  res.json({ users, cohorts, certs, promos });
});

export default router;
