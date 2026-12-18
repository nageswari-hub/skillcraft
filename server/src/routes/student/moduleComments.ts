import { Router, type Response } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';
import { recordStudentActivity } from '../../studentActivity.js';

const router = Router();

const createCommentSchema = z
  .object({
    cohort_id: z.number().int().positive(),
    comment_text: z.string().trim().min(1).max(4000),
    parent_id: z.number().int().positive().optional(),
  })
  .strict();

interface CommentRow {
  id: number;
  module_id: number;
  cohort_id: number;
  student_id: number;
  student_name: string;
  parent_id: number | null;
  comment_text: string;
  created_at: string;
}

function parseId(value: string | string[] | undefined): number | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !/^[1-9]\d*$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) ? id : null;
}

function getEnrolledModule(moduleId: number, cohortId: number, studentId: number) {
  return db
    .prepare(
      `SELECT m.id, m.unlock_day, ch.start_date
       FROM modules m
       JOIN courses c ON c.id = m.course_id
       JOIN cohorts ch ON ch.course_id = c.id AND ch.id = ?
       JOIN enrollments e ON e.cohort_id = ch.id AND e.student_id = ?
       WHERE m.id = ?`
    )
    .get(cohortId, studentId, moduleId) as
    | { id: number; unlock_day: number; start_date: string }
    | undefined;
}

function canAccessModule(
  req: AuthRequest,
  res: Response,
  moduleId: number,
  cohortId: number
): boolean {
  const module = getEnrolledModule(moduleId, cohortId, req.user!.id);
  if (!module) {
    res.status(404).json({ error: 'Enrolled module not found' });
    return false;
  }

  const start = new Date(`${module.start_date}T00:00:00`).getTime();
  const unlockTime = start + module.unlock_day * 86400000;
  if (Date.now() < unlockTime) {
    res.status(403).json({ error: 'This module is still drip-locked' });
    return false;
  }
  return true;
}

router.get('/:moduleId/comments', (req: AuthRequest, res) => {
  const moduleId = parseId(req.params.moduleId);
  const cohortId = parseId(req.query.cohort_id as string | undefined);
  if (!moduleId || !cohortId) {
    res.status(400).json({ error: 'Invalid module or cohort ID' });
    return;
  }
  if (!canAccessModule(req, res, moduleId, cohortId)) return;

  const rows = db
    .prepare(
      `SELECT c.id, c.module_id, c.cohort_id, c.student_id, u.name AS student_name,
              c.parent_id, c.comment_text, c.created_at
       FROM student_module_comments c
       JOIN users u ON u.id = c.student_id
       WHERE c.module_id = ? AND c.cohort_id = ? AND c.is_deleted = 0
       ORDER BY c.created_at ASC, c.id ASC`
    )
    .all(moduleId, cohortId)
    .map(
      (row): CommentRow => ({
        id: Number(row.id),
        module_id: Number(row.module_id),
        cohort_id: Number(row.cohort_id),
        student_id: Number(row.student_id),
        student_name: String(row.student_name),
        parent_id: row.parent_id === null ? null : Number(row.parent_id),
        comment_text: String(row.comment_text),
        created_at: String(row.created_at),
      })
    );

  const questions = rows
    .filter((comment) => comment.parent_id === null)
    .map((comment) => ({ ...comment, replies: [] as CommentRow[] }));
  const questionsById = new Map(questions.map((question) => [question.id, question]));
  for (const comment of rows) {
    if (comment.parent_id !== null) {
      questionsById.get(comment.parent_id)?.replies.push(comment);
    }
  }

  res.json({ comments: questions });
});

router.post('/:moduleId/comments', (req: AuthRequest, res) => {
  const moduleId = parseId(req.params.moduleId);
  if (!moduleId) {
    res.status(400).json({ error: 'Invalid module ID' });
    return;
  }

  const parsed = createCommentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid comment payload' });
    return;
  }

  const { cohort_id: cohortId, comment_text: commentText, parent_id: parentId } = parsed.data;
  if (!canAccessModule(req, res, moduleId, cohortId)) return;

  if (parentId !== undefined) {
    const parent = db
      .prepare(
        `SELECT id FROM student_module_comments
         WHERE id = ? AND module_id = ? AND cohort_id = ?
           AND parent_id IS NULL AND is_question = 1 AND is_deleted = 0`
      )
      .get(parentId, moduleId, cohortId);
    if (!parent) {
      res.status(404).json({ error: 'Question not found' });
      return;
    }
  }

  const result = db
    .prepare(
      `INSERT INTO student_module_comments
        (module_id, cohort_id, student_id, parent_id, comment_text, is_question)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(moduleId, cohortId, req.user!.id, parentId ?? null, commentText, parentId === undefined ? 1 : 0);

  recordStudentActivity(req.user!.id, 'lesson_discussion', Number(result.lastInsertRowid));
  res.status(201).json({ id: Number(result.lastInsertRowid) });
});

export default router;
