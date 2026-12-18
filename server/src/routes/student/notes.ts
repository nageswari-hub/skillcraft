import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import { AuthRequest } from '../../middleware/auth.js';
import { recordStudentActivity } from '../../studentActivity.js';

const router = Router();

const createNoteSchema = z.object({
  module_id: z.number().int().positive(),
  note_title: z.string().trim().min(1, 'Note title is required').max(200, 'Note title is too long'),
  note_content: z.string().trim().min(1, 'Note content is required').max(10000, 'Note content is too long'),
  is_bookmarked: z.boolean().optional().default(false),
});

const updateNoteSchema = z.object({
  module_id: z.number().int().positive().optional(),
  note_title: z.string().trim().min(1, 'Note title is required').max(200, 'Note title is too long'),
  note_content: z.string().trim().min(1, 'Note content is required').max(10000, 'Note content is too long'),
  is_bookmarked: z.boolean().optional(),
});

const bookmarkSchema = z.object({
  is_bookmarked: z.boolean().optional(),
});

function parseId(raw: string | string[]): number | null {
  const val = Array.isArray(raw) ? raw[0] : raw;
  const id = Number(val);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function getNoteById(id: number) {
  return db
    .prepare(
      `SELECT n.id, n.student_id, n.module_id, m.title AS module_title,
              n.note_title, n.note_content, n.is_bookmarked, n.created_at, n.updated_at
       FROM student_notes n
       JOIN modules m ON m.id = n.module_id
       WHERE n.id = ?`
    )
    .get(id) as
    | {
        id: number;
        student_id: number;
        module_id: number;
        module_title: string;
        note_title: string;
        note_content: string;
        is_bookmarked: number;
        created_at: string;
        updated_at: string;
      }
    | undefined;
}

// GET /api/student/notes
router.get('/', (req: AuthRequest, res) => {
  const studentId = req.user!.id;
  const moduleIdParam = req.query.module_id ? Number(req.query.module_id) : null;
  const bookmarkedOnly = req.query.bookmarked === '1' || req.query.bookmarked === 'true';
  const search = typeof req.query.q === 'string' ? req.query.q.trim() : '';

  const conditions: string[] = ['n.student_id = ?'];
  const params: Array<string | number> = [studentId];

  if (moduleIdParam && Number.isInteger(moduleIdParam) && moduleIdParam > 0) {
    conditions.push('n.module_id = ?');
    params.push(moduleIdParam);
  }
  if (bookmarkedOnly) {
    conditions.push('n.is_bookmarked = 1');
  }
  if (search) {
    conditions.push('LOWER(n.note_title) LIKE ?');
    params.push(`%${search.toLowerCase()}%`);
  }

  const rows = db
    .prepare(
      `SELECT n.id, n.student_id, n.module_id, m.title AS module_title,
              n.note_title, n.note_content, n.is_bookmarked, n.created_at, n.updated_at
       FROM student_notes n
       JOIN modules m ON m.id = n.module_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY n.is_bookmarked DESC, n.updated_at DESC, n.id DESC`
    )
    .all(...params);

  res.json({ notes: rows });
});

// POST /api/student/notes
router.post('/', (req: AuthRequest, res) => {
  const parsed = createNoteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid note payload' });
    return;
  }

  const studentId = req.user!.id;
  const { module_id, note_title, note_content, is_bookmarked } = parsed.data;

  const mod = db.prepare('SELECT id FROM modules WHERE id = ?').get(module_id);
  if (!mod) {
    res.status(404).json({ error: 'Learning module not found' });
    return;
  }

  const duplicate = db
    .prepare(
      'SELECT id FROM student_notes WHERE student_id = ? AND module_id = ? AND LOWER(note_title) = LOWER(?)'
    )
    .get(studentId, module_id, note_title);
  if (duplicate) {
    res.status(409).json({ error: 'A note with this title already exists for this module' });
    return;
  }

  const result = db
    .prepare(
      `INSERT INTO student_notes (student_id, module_id, note_title, note_content, is_bookmarked)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(studentId, module_id, note_title, note_content, is_bookmarked ? 1 : 0);

  const created = getNoteById(Number(result.lastInsertRowid));
  recordStudentActivity(studentId, 'study_note_created', Number(result.lastInsertRowid));
  res.status(201).json({ note: created });
});

// PUT /api/student/notes/:id
router.put('/:id', (req: AuthRequest, res) => {
  const noteId = parseId(req.params.id);
  if (!noteId) {
    res.status(400).json({ error: 'Invalid note ID' });
    return;
  }

  const parsed = updateNoteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid note payload' });
    return;
  }

  const existing = db
    .prepare('SELECT id, student_id, module_id, is_bookmarked FROM student_notes WHERE id = ?')
    .get(noteId) as
    | { id: number; student_id: number; module_id: number; is_bookmarked: number }
    | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Note not found' });
    return;
  }
  if (existing.student_id !== req.user!.id) {
    res.status(403).json({ error: 'You do not have permission to edit this note' });
    return;
  }

  const targetModuleId = parsed.data.module_id ?? existing.module_id;
  if (parsed.data.module_id !== undefined) {
    const mod = db.prepare('SELECT id FROM modules WHERE id = ?').get(targetModuleId);
    if (!mod) {
      res.status(404).json({ error: 'Learning module not found' });
      return;
    }
  }

  const duplicate = db
    .prepare(
      'SELECT id FROM student_notes WHERE student_id = ? AND module_id = ? AND LOWER(note_title) = LOWER(?) AND id != ?'
    )
    .get(req.user!.id, targetModuleId, parsed.data.note_title, noteId);
  if (duplicate) {
    res.status(409).json({ error: 'A note with this title already exists for this module' });
    return;
  }

  const nextBookmarked =
    parsed.data.is_bookmarked !== undefined
      ? parsed.data.is_bookmarked
        ? 1
        : 0
      : existing.is_bookmarked;

  db.prepare(
    `UPDATE student_notes
     SET module_id = ?, note_title = ?, note_content = ?, is_bookmarked = ?, updated_at = datetime('now')
     WHERE id = ? AND student_id = ?`
  ).run(
    targetModuleId,
    parsed.data.note_title,
    parsed.data.note_content,
    nextBookmarked,
    noteId,
    req.user!.id
  );

  const updated = getNoteById(noteId);
  res.json({ note: updated });
});

// DELETE /api/student/notes/:id
router.delete('/:id', (req: AuthRequest, res) => {
  const noteId = parseId(req.params.id);
  if (!noteId) {
    res.status(400).json({ error: 'Invalid note ID' });
    return;
  }

  const existing = db
    .prepare('SELECT id, student_id FROM student_notes WHERE id = ?')
    .get(noteId) as { id: number; student_id: number } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Note not found' });
    return;
  }
  if (existing.student_id !== req.user!.id) {
    res.status(403).json({ error: 'You do not have permission to delete this note' });
    return;
  }

  db.prepare('DELETE FROM student_notes WHERE id = ? AND student_id = ?').run(noteId, req.user!.id);
  res.json({ ok: true, id: noteId });
});

// PATCH /api/student/notes/:id/bookmark
router.patch('/:id/bookmark', (req: AuthRequest, res) => {
  const noteId = parseId(req.params.id);
  if (!noteId) {
    res.status(400).json({ error: 'Invalid note ID' });
    return;
  }

  const parsed = bookmarkSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid bookmark payload' });
    return;
  }

  const existing = db
    .prepare('SELECT id, student_id, is_bookmarked FROM student_notes WHERE id = ?')
    .get(noteId) as { id: number; student_id: number; is_bookmarked: number } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Note not found' });
    return;
  }
  if (existing.student_id !== req.user!.id) {
    res.status(403).json({ error: 'You do not have permission to update this note' });
    return;
  }

  const nextBookmarked =
    parsed.data.is_bookmarked !== undefined
      ? parsed.data.is_bookmarked
        ? 1
        : 0
      : existing.is_bookmarked === 1
        ? 0
        : 1;

  db.prepare(
    `UPDATE student_notes
     SET is_bookmarked = ?, updated_at = datetime('now')
     WHERE id = ? AND student_id = ?`
  ).run(nextBookmarked, noteId, req.user!.id);

  const updated = getNoteById(noteId);
  res.json({ note: updated });
});

export default router;
