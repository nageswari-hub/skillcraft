import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { db } from '../db.js';
import { AuthRequest, requireAuth, requireRole, signToken } from '../middleware/auth.js';

const router = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
});

const registerSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6),
  role: z.enum(['student', 'instructor']).default('student'),
});

router.post('/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid credentials payload' });
    return;
  }
  const { email, password } = parsed.data;
  const user = db
    .prepare('SELECT id, name, email, password_hash, role, avatar_initials, bio FROM users WHERE email = ?')
    .get(email.toLowerCase()) as
    | { id: number; name: string; email: string; password_hash: string; role: 'student' | 'instructor' | 'admin'; avatar_initials: string; bio: string }
    | undefined;

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  const token = signToken({ id: user.id, email: user.email, name: user.name, role: user.role });
  res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      avatar_initials: user.avatar_initials,
      bio: user.bio,
    },
  });
});

router.post('/register', (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide valid name, email, and password (6+ chars)' });
    return;
  }
  const { name, email, password, role } = parsed.data;
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase());
  if (existing) {
    res.status(409).json({ error: 'Email already registered' });
    return;
  }
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('') || 'SC';

  const hash = bcrypt.hashSync(password, 10);
  const info = db
    .prepare('INSERT INTO users (name, email, password_hash, role, avatar_initials, bio) VALUES (?, ?, ?, ?, ?, ?)')
    .run(name, email.toLowerCase(), hash, role, initials, 'SkillCraft Member');

  const id = Number(info.lastInsertRowid);
  const token = signToken({ id, email: email.toLowerCase(), name, role });
  res.status(201).json({
    token,
    user: { id, name, email: email.toLowerCase(), role, avatar_initials: initials, bio: 'SkillCraft Member' },
  });
});

router.post('/demo', (req, res) => {
  const role = req.body?.role as 'student' | 'instructor' | 'admin' | undefined;
  const emailMap: Record<string, string> = {
    student: 'student@skillcraft.io',
    instructor: 'instructor@skillcraft.io',
    admin: 'admin@skillcraft.io',
  };
  const targetEmail = role && emailMap[role] ? emailMap[role] : 'student@skillcraft.io';
  const user = db
    .prepare('SELECT id, name, email, role, avatar_initials, bio FROM users WHERE email = ?')
    .get(targetEmail) as
    | { id: number; name: string; email: string; role: 'student' | 'instructor' | 'admin'; avatar_initials: string; bio: string }
    | undefined;

  if (!user) {
    res.status(404).json({ error: 'Demo user not found' });
    return;
  }
  const token = signToken({ id: user.id, email: user.email, name: user.name, role: user.role });
  res.json({ token, user });
});

router.get('/me', requireAuth, (req: AuthRequest, res) => {
  const user = db
    .prepare('SELECT id, name, email, role, avatar_initials, bio, created_at FROM users WHERE id = ?')
    .get(req.user!.id);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  res.json({ user });
});

router.get('/users', requireAuth, requireRole('admin'), (_req, res) => {
  const users = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.role, u.avatar_initials, u.bio, u.created_at,
              (SELECT COUNT(*) FROM enrollments e WHERE e.student_id = u.id) as enrollments_count,
              (SELECT COUNT(*) FROM courses c WHERE c.instructor_id = u.id) as courses_count
       FROM users u ORDER BY u.id ASC`
    )
    .all();
  res.json({ users });
});

export default router;
