import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();

const linkSchema = z.object({
  link_type: z.enum(['github', 'loom', 'figma']),
  url: z
    .string()
    .trim()
    .url()
    .max(2048)
    .refine((value) => {
      try {
        const protocol = new URL(value).protocol;
        return protocol === 'http:' || protocol === 'https:';
      } catch {
        return false;
      }
    }, 'Submission links must use HTTP or HTTPS'),
}).strict();

const linksSchema = z.object({
  links: z.array(linkSchema).max(20),
}).strict().superRefine(({ links }, context) => {
  const seen = new Set<string>();
  links.forEach((link, index) => {
    const key = `${link.link_type}:${link.url}`;
    if (seen.has(key)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['links', index],
        message: 'Duplicate submission link',
      });
    }
    seen.add(key);
  });
});

function parseId(value: string | string[] | undefined): number | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !/^[1-9]\d*$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) ? id : null;
}

router.get('/', (req: AuthRequest, res) => {
  const links = db
    .prepare(
      `SELECT l.id, l.assignment_id, l.link_type, l.url
       FROM student_submission_links l
       JOIN assignments a ON a.id = l.assignment_id
       JOIN enrollments e ON e.cohort_id = a.cohort_id AND e.student_id = l.student_id
       WHERE l.student_id = ?
       ORDER BY l.assignment_id, l.id`
    )
    .all(req.user!.id);
  res.json({ links });
});

router.put('/:assignmentId', (req: AuthRequest, res) => {
  const assignmentId = parseId(req.params.assignmentId);
  if (!assignmentId) {
    res.status(400).json({ error: 'Invalid assignment ID' });
    return;
  }

  const parsed = linksSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid submission links' });
    return;
  }

  const assignment = db
    .prepare(
      `SELECT a.id
       FROM assignments a
       JOIN enrollments e ON e.cohort_id = a.cohort_id AND e.student_id = ?
       WHERE a.id = ?`
    )
    .get(req.user!.id, assignmentId);
  if (!assignment) {
    res.status(404).json({ error: 'Enrolled assignment not found' });
    return;
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      'DELETE FROM student_submission_links WHERE student_id = ? AND assignment_id = ?'
    ).run(req.user!.id, assignmentId);

    const insert = db.prepare(
      `INSERT INTO student_submission_links (student_id, assignment_id, link_type, url)
       VALUES (?, ?, ?, ?)`
    );
    for (const link of parsed.data.links) {
      insert.run(req.user!.id, assignmentId, link.link_type, link.url);
    }
    db.exec('COMMIT');
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }

  const links = db
    .prepare(
      `SELECT id, assignment_id, link_type, url
       FROM student_submission_links
       WHERE student_id = ? AND assignment_id = ?
       ORDER BY id`
    )
    .all(req.user!.id, assignmentId);
  res.json({ links });
});

export default router;
