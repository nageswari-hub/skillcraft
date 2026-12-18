import { db } from './db.js';

export type StudentActivityType =
  | 'module_completed'
  | 'session_attended'
  | 'assignment_submitted'
  | 'peer_reviewed'
  | 'study_note_created'
  | 'lesson_discussion';

const ACTIVITY_XP: Record<StudentActivityType, number> = {
  module_completed: 20,
  session_attended: 15,
  assignment_submitted: 10,
  peer_reviewed: 5,
  study_note_created: 5,
  lesson_discussion: 2,
};

interface ActivityDay {
  date: string;
  xp: number;
  actions: number;
}

function shiftDate(date: string, days: number): string {
  const shifted = new Date(`${date}T00:00:00.000Z`);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

function weekdayLabel(date: string): string {
  return new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(
    new Date(`${date}T00:00:00.000Z`)
  );
}

export function recordStudentActivity(
  studentId: number,
  activityType: StudentActivityType,
  referenceId: number | string
): void {
  db.prepare(
    `INSERT OR IGNORE INTO student_activity_log
      (student_id, activity_type, reference_id, xp)
     VALUES (?, ?, ?, ?)`
  ).run(studentId, activityType, String(referenceId), ACTIVITY_XP[activityType]);
}

export function getStudentActivitySummary(studentId: number) {
  const rows = db
    .prepare(
      `SELECT activity_date, SUM(xp) AS xp, COUNT(*) AS actions
       FROM student_activity_log
       WHERE student_id = ?
       GROUP BY activity_date
       ORDER BY activity_date`
    )
    .all(studentId)
    .map(
      (row): ActivityDay => ({
        date: String(row.activity_date),
        xp: Number(row.xp),
        actions: Number(row.actions),
      })
    );

  const byDate = new Map(rows.map((day) => [day.date, day]));
  const activeDates = new Set(rows.map((day) => day.date));
  let bestStreak = 0;
  let runningStreak = 0;
  let previousDate = '';
  for (const { date } of rows) {
    runningStreak = previousDate && shiftDate(previousDate, 1) === date ? runningStreak + 1 : 1;
    bestStreak = Math.max(bestStreak, runningStreak);
    previousDate = date;
  }

  const today = new Date().toISOString().slice(0, 10);
  let currentStreak = 0;
  let cursor = activeDates.has(today) ? today : activeDates.has(shiftDate(today, -1)) ? shiftDate(today, -1) : '';
  while (cursor && activeDates.has(cursor)) {
    currentStreak += 1;
    cursor = shiftDate(cursor, -1);
  }

  const days = Array.from({ length: 7 }, (_, index) => shiftDate(today, index - 6)).map((date) => {
    const activity = byDate.get(date);
    return {
      date,
      label: weekdayLabel(date),
      xp: activity?.xp ?? 0,
      actions: activity?.actions ?? 0,
      active: Boolean(activity),
    };
  });

  return {
    current_streak: currentStreak,
    best_streak: bestStreak,
    total_xp: rows.reduce((sum, day) => sum + day.xp, 0),
    days,
  };
}
