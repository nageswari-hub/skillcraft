import { createHash } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { courseAccess } from './teachingAssistants.js';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();
const path = '/assignments/:id/rubrics';
const criterion = z.object({
  id: z.number().int().positive().safe().optional(),
  criteria: z.string().trim().min(1).max(160),
  description: z.string().trim().max(2000).default(''),
  weight: z.number().positive().max(100).multipleOf(0.01),
  max_pts: z.number().finite().positive(),
}).strict();
const rubric = z.object({ criteria: z.array(criterion).min(1) }).strict();

export function readRubric(id: number) {
  return db.prepare('SELECT id, criteria, description, weight, max_pts FROM instructor_rubrics WHERE assignment_id = ? ORDER BY id')
    .all(id);
}

export function rubricVersion(rows: ReturnType<typeof readRubric>) {
  return createHash('sha256').update(JSON.stringify(rows)).digest('hex');
}

router.use(path, (req: AuthRequest, res, next) => {
  const id = Number(req.params.id);
  if (!/^[1-9]\d*$/.test(String(req.params.id)) || !Number.isSafeInteger(id)) {
    res.status(400).json({ error: 'Invalid assignment ID.' });
    return;
  }
  const owned = db.prepare(`
    SELECT 1 FROM assignments a JOIN cohorts ch ON ch.id = a.cohort_id
    JOIN courses c ON c.id = ch.course_id WHERE a.id = ? AND ${courseAccess(req.method === 'GET' ? 'grading' : 'management')}
  `).get(id, req.user!.id);
  if (!owned) {
    res.status(404).json({ error: 'Assignment not found.' });
    return;
  }
  next();
});

router.get(path, (req, res) => {
  const criteria = readRubric(Number(req.params.id));
  res.json({ criteria, version: rubricVersion(criteria) });
});

// Persist the entire rubric together so rebalancing weights never leaves a partial score.
router.route(path).post(save).put(save);

function save(req: AuthRequest, res: import('express').Response, next: import('express').NextFunction) {
  const input = rubric.safeParse(req.body);
  if (!input.success) {
    res.status(400).json({ error: 'Each criterion needs a name, positive weight and positive maximum points.' });
    return;
  }
  const { criteria } = input.data;
  if (criteria.reduce((sum, row) => sum + Math.round(row.weight * 100), 0) !== 10000) {
    res.status(400).json({ error: 'Rubric weights must total 100%.' });
    return;
  }
  const id = Number(req.params.id);
  db.exec('BEGIN IMMEDIATE');
  try {
    const remaining = new Set(readRubric(id).map(row => Number(row.id)));
    if (req.method === 'POST' && remaining.size) {
      db.exec('ROLLBACK');
      res.status(409).json({ error: 'A rubric already exists. Reopen it to edit.' });
      return;
    }
    const insert = db.prepare('INSERT INTO instructor_rubrics (criteria, description, weight, max_pts, assignment_id) VALUES (?, ?, ?, ?, ?)');
    const update = db.prepare('UPDATE instructor_rubrics SET criteria = ?, description = ?, weight = ?, max_pts = ? WHERE assignment_id = ? AND id = ?');
    for (const row of criteria) {
      const values = [row.criteria, row.description, row.weight, row.max_pts, id];
      if (row.id === undefined) insert.run(...values);
      else if (remaining.delete(row.id)) update.run(...values, row.id);
      else {
        db.exec('ROLLBACK');
        res.status(400).json({ error: 'Invalid or repeated criterion ID.' });
        return;
      }
    }
    const remove = db.prepare('DELETE FROM instructor_rubrics WHERE assignment_id = ? AND id = ?');
    for (const oldId of remaining) remove.run(id, oldId);
    const saved = readRubric(id);
    db.exec('COMMIT');
    res.status(req.method === 'POST' ? 201 : 200).json({ criteria: saved });
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    next(error);
  }
}

router.delete(path, (req, res) => {
  db.prepare('DELETE FROM instructor_rubrics WHERE assignment_id = ?').run(Number(req.params.id));
  res.json({ criteria: [] });
});

export default router;
