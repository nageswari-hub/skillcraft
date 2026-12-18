import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { AuthRequest, optionalAuth, requireAuth, requireRole } from '../middleware/auth.js';
import { recordStudentActivity } from '../studentActivity.js';

const router = Router();

function computeDripStatus(startDateStr: string, unlockDay: number) {
  const start = new Date(startDateStr + 'T00:00:00');
  const unlockDate = new Date(start.getTime() + unlockDay * 86400000);
  const now = new Date();
  return {
    unlocked: now >= unlockDate,
    unlockDate: unlockDate.toISOString().slice(0, 10),
  };
}

router.get('/', optionalAuth, (req: AuthRequest, res) => {
  const courses = db
    .prepare(
      `SELECT c.*, u.name as instructor_name, u.avatar_initials as instructor_initials, u.bio as instructor_bio
       FROM courses c
       JOIN users u ON u.id = c.instructor_id
       ORDER BY c.id ASC`
    )
    .all() as Array<Record<string, unknown>>;

  const cohorts = db
    .prepare(
      `SELECT ch.*,
              (SELECT COUNT(*) FROM enrollments e WHERE e.cohort_id = ch.id) as enrolled_count
       FROM cohorts ch
       ORDER BY ch.course_id ASC, ch.cohort_number DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const modules = db
    .prepare('SELECT * FROM modules ORDER BY course_id ASC, sort_order ASC, id ASC')
    .all() as Array<Record<string, unknown>>;

  let myCohortIds = new Set<number>();
  if (req.user) {
    const mine = db
      .prepare('SELECT cohort_id FROM enrollments WHERE student_id = ?')
      .all(req.user.id) as Array<{ cohort_id: number }>;
    myCohortIds = new Set(mine.map((m) => m.cohort_id));
  }

  const enriched = courses.map((course) => {
    const courseModules = modules.filter((m) => m.course_id === course.id);
    const courseCohorts = cohorts
      .filter((ch) => ch.course_id === course.id)
      .map((ch) => ({
        ...ch,
        is_enrolled: myCohortIds.has(Number(ch.id)),
      }));
    return {
      ...course,
      modules: courseModules,
      cohorts: courseCohorts,
    };
  });

  res.json({ courses: enriched });
});

const createCourseSchema = z.object({
  title: z.string().min(3),
  category: z.string().min(2),
  level: z.string().min(2).default('Intermediate'),
  description: z.string().min(10),
  thumbnail_color: z.string().default('#4f46e5'),
  cohort_title: z.string().min(3),
  start_date: z.string().min(8),
  end_date: z.string().min(8),
  price_dollars: z.number().min(0),
  capacity: z.number().int().min(5).default(35),
  schedule_label: z.string().default('Tue & Thu · 7:00 PM IST'),
});

router.post('/', requireAuth, requireRole('instructor', 'admin'), (req: AuthRequest, res) => {
  const parsed = createCourseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid course payload', details: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  const slug =
    d.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') +
    '-' +
    Date.now().toString().slice(-4);

  const courseInfo = db
    .prepare(
      'INSERT INTO courses (title, slug, category, level, description, instructor_id, thumbnail_color) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .run(d.title, slug, d.category, d.level, d.description, req.user!.id, d.thumbnail_color);

  const courseId = Number(courseInfo.lastInsertRowid);

  const today = new Date().toISOString().slice(0, 10);
  const status = d.start_date > today ? 'upcoming' : 'active';

  const cohortInfo = db
    .prepare(
      'INSERT INTO cohorts (course_id, cohort_number, title, start_date, end_date, price_cents, capacity, status, schedule_label) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .run(
      courseId,
      1,
      d.cohort_title,
      d.start_date,
      d.end_date,
      Math.round(d.price_dollars * 100),
      d.capacity,
      status,
      d.schedule_label
    );

  res.status(201).json({
    courseId,
    cohortId: Number(cohortInfo.lastInsertRowid),
  });
});

const createCohortSchema = z.object({
  title: z.string().min(3),
  start_date: z.string().min(8),
  end_date: z.string().min(8),
  price_dollars: z.number().min(0),
  capacity: z.number().int().min(5).default(40),
  schedule_label: z.string().default('Tue & Thu · 7:00 PM IST'),
  status: z.enum(['upcoming', 'active', 'completed']).optional(),
});

router.post('/:courseId/cohorts', requireAuth, requireRole('instructor', 'admin'), (req: AuthRequest, res) => {
  const courseId = Number(req.params.courseId);
  const course = db.prepare('SELECT id, instructor_id FROM courses WHERE id = ?').get(courseId) as
    | { id: number; instructor_id: number }
    | undefined;
  if (!course) {
    res.status(404).json({ error: 'Course not found' });
    return;
  }
  if (req.user!.role !== 'admin' && course.instructor_id !== req.user!.id) {
    res.status(403).json({ error: 'You do not own this course' });
    return;
  }

  const parsed = createCohortSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid cohort details' });
    return;
  }
  const d = parsed.data;
  const maxRow = db
    .prepare('SELECT COALESCE(MAX(cohort_number), 0) as max_num FROM cohorts WHERE course_id = ?')
    .get(courseId) as { max_num: number };
  const nextNum = maxRow.max_num + 1;
  const today = new Date().toISOString().slice(0, 10);
  const status = d.status ?? (d.start_date > today ? 'upcoming' : 'active');

  const info = db
    .prepare(
      'INSERT INTO cohorts (course_id, cohort_number, title, start_date, end_date, price_cents, capacity, status, schedule_label) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .run(
      courseId,
      nextNum,
      d.title,
      d.start_date,
      d.end_date,
      Math.round(d.price_dollars * 100),
      d.capacity,
      status,
      d.schedule_label
    );

  res.status(201).json({ id: Number(info.lastInsertRowid), cohort_number: nextNum });
});

router.patch('/cohorts/:cohortId/status', requireAuth, requireRole('instructor', 'admin'), (req: AuthRequest, res) => {
  const cohortId = Number(req.params.cohortId);
  const status = req.body?.status;
  if (!['upcoming', 'active', 'completed'].includes(status)) {
    res.status(400).json({ error: 'Invalid cohort status' });
    return;
  }
  db.prepare('UPDATE cohorts SET status = ? WHERE id = ?').run(status, cohortId);
  res.json({ ok: true, status });
});

const createModuleSchema = z.object({
  title: z.string().min(3),
  lesson_type: z.enum(['workshop', 'video', 'reading', 'project']).default('workshop'),
  duration_min: z.number().int().min(5).max(300).default(60),
  unlock_day: z.number().int().min(0).max(180).default(0),
  summary: z.string().default(''),
  content_url: z.string().default('https://skillcraft.io/lessons/new'),
});

router.post('/:courseId/modules', requireAuth, requireRole('instructor', 'admin'), (req: AuthRequest, res) => {
  const courseId = Number(req.params.courseId);
  const course = db.prepare('SELECT id, instructor_id FROM courses WHERE id = ?').get(courseId) as
    | { id: number; instructor_id: number }
    | undefined;
  if (!course) {
    res.status(404).json({ error: 'Course not found' });
    return;
  }
  if (req.user!.role !== 'admin' && course.instructor_id !== req.user!.id) {
    res.status(403).json({ error: 'You do not own this course' });
    return;
  }
  const parsed = createModuleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid module payload' });
    return;
  }
  const d = parsed.data;
  const maxOrder = db
    .prepare('SELECT COALESCE(MAX(sort_order), 0) as max_ord FROM modules WHERE course_id = ?')
    .get(courseId) as { max_ord: number };

  const info = db
    .prepare(
      'INSERT INTO modules (course_id, sort_order, title, lesson_type, duration_min, unlock_day, summary, content_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .run(courseId, maxOrder.max_ord + 1, d.title, d.lesson_type, d.duration_min, d.unlock_day, d.summary, d.content_url);

  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

router.delete('/modules/:moduleId', requireAuth, requireRole('instructor', 'admin'), (req, res) => {
  db.prepare('DELETE FROM modules WHERE id = ?').run(Number(req.params.moduleId));
  res.json({ ok: true });
});

router.get('/enrollments/my', requireAuth, (req: AuthRequest, res) => {
  const enrollments = db
    .prepare(
      `SELECT e.*, ch.title as cohort_title, ch.cohort_number, ch.start_date, ch.end_date, ch.status as cohort_status, ch.schedule_label,
              c.id as course_id, c.title as course_title, c.category, c.level, c.thumbnail_color,
              u.name as instructor_name,
              cert.cert_code
       FROM enrollments e
       JOIN cohorts ch ON ch.id = e.cohort_id
       JOIN courses c ON c.id = ch.course_id
       JOIN users u ON u.id = c.instructor_id
       LEFT JOIN certificates cert ON cert.enrollment_id = e.id
       WHERE e.student_id = ?
       ORDER BY e.enrolled_at DESC`
    )
    .all(req.user!.id) as Array<Record<string, unknown>>;

  const enriched = enrollments.map((enr) => {
    const modules = db
      .prepare('SELECT * FROM modules WHERE course_id = ? ORDER BY sort_order ASC, id ASC')
      .all(Number(enr.course_id)) as Array<Record<string, unknown>>;

    const completedRows = db
      .prepare('SELECT module_id FROM module_progress WHERE enrollment_id = ? AND completed = 1')
      .all(Number(enr.id)) as Array<{ module_id: number }>;
    const completedSet = new Set(completedRows.map((r) => r.module_id));

    const enrichedModules = modules.map((m) => {
      const drip = computeDripStatus(String(enr.start_date), Number(m.unlock_day));
      return {
        ...m,
        unlocked: drip.unlocked,
        unlock_date: drip.unlockDate,
        completed: completedSet.has(Number(m.id)),
      };
    });

    const unlockedCount = enrichedModules.filter((m) => m.unlocked).length;
    const completedCount = enrichedModules.filter((m) => m.completed).length;
    const progressPct = enrichedModules.length > 0 ? Math.round((completedCount / enrichedModules.length) * 100) : 0;

    return {
      ...enr,
      modules: enrichedModules,
      unlocked_count: unlockedCount,
      completed_count: completedCount,
      total_modules: enrichedModules.length,
      progress_pct: progressPct,
    };
  });

  res.json({ enrollments: enriched });
});

router.post('/cohorts/:cohortId/enroll', requireAuth, (req: AuthRequest, res) => {
  const cohortId = Number(req.params.cohortId);
  const cohort = db.prepare('SELECT * FROM cohorts WHERE id = ?').get(cohortId) as
    | { id: number; price_cents: number; capacity: number; status: string }
    | undefined;
  if (!cohort) {
    res.status(404).json({ error: 'Cohort not found' });
    return;
  }

  const existing = db
    .prepare('SELECT id FROM enrollments WHERE cohort_id = ? AND student_id = ?')
    .get(cohortId, req.user!.id);
  if (existing) {
    res.status(409).json({ error: 'You are already enrolled in this cohort' });
    return;
  }

  const countRow = db
    .prepare('SELECT COUNT(*) as cnt FROM enrollments WHERE cohort_id = ?')
    .get(cohortId) as { cnt: number };
  if (countRow.cnt >= cohort.capacity) {
    res.status(400).json({ error: 'Cohort has reached capacity' });
    return;
  }

  const grossCents = cohort.price_cents;
  let discountCents = 0;
  let appliedPromo: string | null = null;
  const rawCode = typeof req.body?.promoCode === 'string' ? req.body.promoCode.trim().toUpperCase() : '';

  if (rawCode) {
    const promo = db.prepare('SELECT * FROM promo_codes WHERE code = ?').get(rawCode) as
      | { id: number; code: string; discount_type: string; discount_value: number; max_uses: number; used_count: number; active: number; expires_at: string }
      | undefined;
    const today = new Date().toISOString().slice(0, 10);
    if (!promo || !promo.active || promo.used_count >= promo.max_uses || promo.expires_at < today) {
      res.status(400).json({ error: 'Promo code is invalid or expired' });
      return;
    }
    appliedPromo = promo.code;
    if (promo.discount_type === 'percent') {
      discountCents = Math.round((grossCents * promo.discount_value) / 100);
    } else {
      discountCents = Math.min(grossCents, promo.discount_value);
    }
    db.prepare('UPDATE promo_codes SET used_count = used_count + 1 WHERE id = ?').run(promo.id);
  }

  const netCents = Math.max(0, grossCents - discountCents);
  const platformFeeCents = Math.round(netCents * 0.15);
  const instructorNetCents = netCents - platformFeeCents;

  const info = db
    .prepare(
      `INSERT INTO enrollments (cohort_id, student_id, promo_code, gross_cents, discount_cents, net_cents, platform_fee_cents, instructor_net_cents, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active')`
    )
    .run(cohortId, req.user!.id, appliedPromo, grossCents, discountCents, netCents, platformFeeCents, instructorNetCents);

  res.status(201).json({
    enrollmentId: Number(info.lastInsertRowid),
    gross_cents: grossCents,
    discount_cents: discountCents,
    net_cents: netCents,
    promo_code: appliedPromo,
  });
});

router.post('/enrollments/:enrollmentId/modules/:moduleId/toggle', requireAuth, (req: AuthRequest, res) => {
  const enrollmentId = Number(req.params.enrollmentId);
  const moduleId = Number(req.params.moduleId);

  const enrollment = db
    .prepare(
      `SELECT e.id, e.student_id, ch.start_date
       FROM enrollments e
       JOIN cohorts ch ON ch.id = e.cohort_id
       WHERE e.id = ?`
    )
    .get(enrollmentId) as { id: number; student_id: number; start_date: string } | undefined;

  if (!enrollment || enrollment.student_id !== req.user!.id) {
    res.status(404).json({ error: 'Enrollment not found' });
    return;
  }

  const mod = db.prepare('SELECT id, unlock_day FROM modules WHERE id = ?').get(moduleId) as
    | { id: number; unlock_day: number }
    | undefined;
  if (!mod) {
    res.status(404).json({ error: 'Module not found' });
    return;
  }

  const drip = computeDripStatus(enrollment.start_date, mod.unlock_day);
  if (!drip.unlocked) {
    res.status(403).json({ error: `Module is drip-locked until ${drip.unlockDate}` });
    return;
  }

  const existing = db
    .prepare('SELECT id, completed FROM module_progress WHERE enrollment_id = ? AND module_id = ?')
    .get(enrollmentId, moduleId) as { id: number; completed: number } | undefined;

  if (existing) {
    const nextVal = existing.completed ? 0 : 1;
    db.prepare('UPDATE module_progress SET completed = ?, completed_at = ? WHERE id = ?').run(
      nextVal,
      nextVal ? new Date().toISOString() : null,
      existing.id
    );
    if (nextVal) {
      recordStudentActivity(req.user!.id, 'module_completed', `${enrollmentId}:${moduleId}`);
    }
    res.json({ completed: Boolean(nextVal) });
  } else {
    db.prepare('INSERT INTO module_progress (enrollment_id, module_id, completed, completed_at) VALUES (?, ?, 1, ?)').run(
      enrollmentId,
      moduleId,
      new Date().toISOString()
    );
    recordStudentActivity(req.user!.id, 'module_completed', `${enrollmentId}:${moduleId}`);
    res.json({ completed: true });
  }
});

export default router;
