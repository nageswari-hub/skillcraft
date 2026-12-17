import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/overview', requireAuth, (req, res) => {
  const cohortId = req.query.cohortId && req.query.cohortId !== 'all' ? Number(req.query.cohortId) : null;

  // Global / filtered KPIs
  const enrFilter = cohortId ? 'WHERE e.cohort_id = ?' : '';
  const enrParams = cohortId ? [cohortId] : [];

  const kpiRevenue = db
    .prepare(
      `SELECT COUNT(*) as total_enrollments,
              COALESCE(SUM(e.gross_cents), 0) as gross_cents,
              COALESCE(SUM(e.discount_cents), 0) as discount_cents,
              COALESCE(SUM(e.net_cents), 0) as net_cents,
              COALESCE(SUM(e.platform_fee_cents), 0) as platform_fee_cents,
              COALESCE(SUM(e.instructor_net_cents), 0) as instructor_net_cents
       FROM enrollments e ${enrFilter}`
    )
    .get(...enrParams) as Record<string, number>;

  const certsCount = (
    db
      .prepare(`SELECT COUNT(*) as cnt FROM certificates ${cohortId ? 'WHERE cohort_id = ?' : ''}`)
      .get(...enrParams) as { cnt: number }
  ).cnt;

  const activeCohortsCount = (
    db.prepare("SELECT COUNT(*) as cnt FROM cohorts WHERE status = 'active'").get() as { cnt: number }
  ).cnt;

  // Recurring Cohort Comparison
  const cohorts = db
    .prepare(
      `SELECT ch.id, ch.cohort_number, ch.title, ch.status, ch.start_date, ch.capacity,
              c.id as course_id, c.title as course_title,
              (SELECT COUNT(*) FROM enrollments e WHERE e.cohort_id = ch.id) as enrolled_count,
              (SELECT COALESCE(SUM(e.net_cents), 0) FROM enrollments e WHERE e.cohort_id = ch.id) as net_cents
       FROM cohorts ch
       JOIN courses c ON c.id = ch.course_id
       ORDER BY ch.start_date ASC`
    )
    .all() as Array<{
    id: number;
    cohort_number: number;
    title: string;
    status: string;
    start_date: string;
    capacity: number;
    course_id: number;
    course_title: string;
    enrolled_count: number;
    net_cents: number;
  }>;

  const cohortComparison = cohorts.map((ch) => {
    const totalMods = (
      db.prepare('SELECT COUNT(*) as cnt FROM modules WHERE course_id = ?').get(ch.course_id) as { cnt: number }
    ).cnt;
    const completedModEntries = (
      db
        .prepare(
          `SELECT COUNT(*) as cnt FROM module_progress mp
           JOIN enrollments e ON e.id = mp.enrollment_id
           WHERE e.cohort_id = ? AND mp.completed = 1`
        )
        .get(ch.id) as { cnt: number }
    ).cnt;
    const completionRate =
      ch.enrolled_count > 0 && totalMods > 0 ? Math.round((completedModEntries / (ch.enrolled_count * totalMods)) * 100) : 0;

    const sessionCount = (
      db
        .prepare("SELECT COUNT(*) as cnt FROM live_sessions WHERE cohort_id = ? AND status IN ('live', 'completed')")
        .get(ch.id) as { cnt: number }
    ).cnt;
    const attendanceEntries = (
      db
        .prepare(
          `SELECT COUNT(*) as cnt FROM attendance a
           JOIN live_sessions ls ON ls.id = a.session_id
           WHERE ls.cohort_id = ? AND ls.status IN ('live', 'completed') AND a.status = 'present'`
        )
        .get(ch.id) as { cnt: number }
    ).cnt;
    const attendanceRate =
      ch.enrolled_count > 0 && sessionCount > 0
        ? Math.min(100, Math.round((attendanceEntries / (ch.enrolled_count * sessionCount)) * 100))
        : 0;

    const avgScoreRow = db
      .prepare(
        `SELECT AVG(s.instructor_score) as avg_score
         FROM submissions s
         JOIN assignments a ON a.id = s.assignment_id
         WHERE a.cohort_id = ? AND s.instructor_score IS NOT NULL`
      )
      .get(ch.id) as { avg_score: number | null };

    return {
      id: ch.id,
      label: `C#${ch.cohort_number} · ${ch.course_title.split(' ').slice(0, 2).join(' ')}`,
      title: ch.title,
      course_title: ch.course_title,
      status: ch.status,
      enrolled_count: ch.enrolled_count,
      capacity: ch.capacity,
      completion_rate: completionRate,
      attendance_rate: attendanceRate,
      avg_score: Math.round(avgScoreRow.avg_score ?? 0),
      revenue_dollars: Math.round(ch.net_cents / 100),
    };
  });

  // Drip Module Engagement Funnel (for selected cohort or default to Cohort #4 active AI Agents)
  const targetCohortId = cohortId ?? cohorts.find((c) => c.status === 'active')?.id ?? cohorts[0]?.id;
  let dripFunnel: Array<{ module: string; unlock_day: number; completed_students: number; completion_pct: number }> = [];
  if (targetCohortId) {
    const targetCohort = cohorts.find((c) => c.id === targetCohortId);
    if (targetCohort) {
      const mods = db
        .prepare('SELECT id, sort_order, title, unlock_day FROM modules WHERE course_id = ? ORDER BY sort_order ASC')
        .all(targetCohort.course_id) as Array<{ id: number; sort_order: number; title: string; unlock_day: number }>;

      dripFunnel = mods.map((m) => {
        const cnt = (
          db
            .prepare(
              `SELECT COUNT(*) as cnt FROM module_progress mp
               JOIN enrollments e ON e.id = mp.enrollment_id
               WHERE e.cohort_id = ? AND mp.module_id = ? AND mp.completed = 1`
            )
            .get(targetCohort.id, m.id) as { cnt: number }
        ).cnt;
        const pct = targetCohort.enrolled_count > 0 ? Math.round((cnt / targetCohort.enrolled_count) * 100) : 0;
        return {
          module: `M${m.sort_order} (Day ${m.unlock_day})`,
          unlock_day: m.unlock_day,
          completed_students: cnt,
          completion_pct: pct,
        };
      });
    }
  }

  // Monthly Revenue & Payout Breakdown
  const monthlyRevenue = db
    .prepare(
      `SELECT strftime('%Y-%m', enrolled_at) as month,
              ROUND(SUM(gross_cents) / 100.0, 0) as gross,
              ROUND(SUM(discount_cents) / 100.0, 0) as discounts,
              ROUND(SUM(instructor_net_cents) / 100.0, 0) as instructor_net,
              ROUND(SUM(platform_fee_cents) / 100.0, 0) as platform_fee
       FROM enrollments
       GROUP BY strftime('%Y-%m', enrolled_at)
       ORDER BY month ASC`
    )
    .all();

  // Assignment & Peer Review stats
  const reviewStats = db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM submissions) as total_submissions,
        (SELECT COUNT(*) FROM submissions WHERE status = 'reviewed') as instructor_reviewed,
        (SELECT COUNT(*) FROM peer_reviews) as total_peer_reviews,
        (SELECT ROUND(AVG(instructor_score), 1) FROM submissions WHERE instructor_score IS NOT NULL) as avg_instructor_score`
    )
    .get() as Record<string, number>;

  // Promo performance
  const promoPerformance = db
    .prepare(
      `SELECT code, discount_type, discount_value, used_count, max_uses, active
       FROM promo_codes ORDER BY used_count DESC`
    )
    .all();

  res.json({
    kpis: {
      total_enrollments: kpiRevenue.total_enrollments,
      net_revenue_dollars: Math.round(kpiRevenue.net_cents / 100),
      discount_dollars: Math.round(kpiRevenue.discount_cents / 100),
      instructor_payout_pool_dollars: Math.round(kpiRevenue.instructor_net_cents / 100),
      certificates_issued: certsCount,
      active_cohorts: activeCohortsCount,
      avg_completion_rate:
        cohortComparison.length > 0
          ? Math.round(cohortComparison.reduce((a, b) => a + b.completion_rate, 0) / cohortComparison.length)
          : 0,
      avg_attendance_rate:
        cohortComparison.length > 0
          ? Math.round(cohortComparison.reduce((a, b) => a + b.attendance_rate, 0) / cohortComparison.length)
          : 0,
    },
    cohorts: cohortComparison,
    dripFunnel,
    monthlyRevenue,
    reviewStats,
    promoPerformance,
  });
});

export default router;
