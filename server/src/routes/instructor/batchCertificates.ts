import { randomInt } from 'node:crypto';
import { Router, type Response } from 'express';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();
const path = '/cohorts/:id/issue-all-certs';

function nextCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const exists = db.prepare('SELECT 1 FROM certificates WHERE cert_code = ?');
  for (let attempt = 0; attempt < 20; attempt++) {
    const suffix = Array.from({ length: 4 }, () => alphabet[randomInt(alphabet.length)]).join('');
    const code = `SC-${new Date().getFullYear()}-${suffix}`;
    if (!exists.get(code)) return code;
  }
  throw new Error('Unable to allocate certificate code');
}

function certificates(req: AuthRequest, res: Response, issue: boolean) {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid cohort ID' });
    return;
  }
  db.exec(issue ? 'BEGIN IMMEDIATE' : 'BEGIN');
  try {
    const cohort = db.prepare(`
      SELECT ch.title, ch.status, c.title course, u.name instructor,
        (SELECT COUNT(*) FROM modules WHERE course_id = c.id) modules,
        (SELECT COUNT(*) FROM live_sessions WHERE cohort_id = ch.id) sessions
      FROM cohorts ch JOIN courses c ON c.id = ch.course_id
      JOIN users u ON u.id = c.instructor_id
      WHERE ch.id = ? AND c.instructor_id = ?
    `).get(id, req.user!.id);
    if (!cohort || !['active', 'completed'].includes(String(cohort.status))) {
      db.exec('ROLLBACK');
      res.status(cohort ? 409 : 404).json({ error: cohort ? 'Cohort has not started' : 'Cohort not found' });
      return;
    }

    const students = db.prepare(`
      SELECT e.id, e.student_id, u.name, cert.id existing,
        (SELECT COUNT(DISTINCT m.id) FROM module_progress p JOIN modules m ON m.id = p.module_id
         WHERE p.enrollment_id = e.id AND p.completed = 1 AND m.course_id = ch.course_id) completed,
        (SELECT COUNT(*) FROM attendance a JOIN live_sessions l ON l.id = a.session_id
         WHERE l.cohort_id = ch.id AND a.student_id = e.student_id AND a.status = 'present') attended,
        (SELECT AVG(s.instructor_score) FROM submissions s JOIN assignments a ON a.id = s.assignment_id
         WHERE a.cohort_id = ch.id AND s.student_id = e.student_id) score
      FROM enrollments e JOIN cohorts ch ON ch.id = e.cohort_id
      JOIN users u ON u.id = e.student_id AND u.role = 'student'
      LEFT JOIN certificates cert ON cert.enrollment_id = e.id
      WHERE e.cohort_id = ? AND e.status IN ('active', 'completed')
    `).all(id);
    const insert = db.prepare(`INSERT INTO certificates
      (cert_code, enrollment_id, student_id, cohort_id, course_title, cohort_title,
       student_name, instructor_name, completion_score, attendance_rate, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'valid')`);
    const complete = db.prepare("UPDATE enrollments SET status = 'completed' WHERE id = ?");
    const counts = { eligible: 0, issued: 0, skipped: 0, ineligible: 0 };
    for (const student of students) {
      if (student.existing) {
        counts.skipped++;
        continue;
      }
      // Match certificates/issue completion, score and attendance rules.
      const progress = cohort.modules ? Math.round(Number(student.completed) / Number(cohort.modules) * 100) : 100;
      if (progress < 50) {
        counts.ineligible++;
        continue;
      }
      counts.eligible++;
      if (!issue) continue;
      const attendance = cohort.sessions ? Math.round(Number(student.attended) / Number(cohort.sessions) * 100) : 100;
      const score = Math.round(Number(student.score ?? Math.max(85, progress)));
      insert.run(nextCode(), student.id, student.student_id, id, cohort.course, cohort.title,
        student.name, cohort.instructor, score, attendance);
      complete.run(student.id);
      counts.issued++;
    }
    db.exec('COMMIT');
    res.json(counts);
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

router.get(path, (req, res) => certificates(req, res, false));
router.post(path, (req, res) => certificates(req, res, true));
export default router;
