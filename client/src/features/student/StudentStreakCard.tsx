import React, { useCallback, useEffect, useState } from 'react';
import { Flame } from 'lucide-react';
import { fetchStudentStreak } from './api';
import type { StudentStreakSummary } from './api';

export const StudentStreakCard: React.FC = () => {
  const [summary, setSummary] = useState<StudentStreakSummary | null>(null);
  const [error, setError] = useState('');

  const loadSummary = useCallback(async () => {
    setError('');
    try {
      setSummary(await fetchStudentStreak());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load study streak');
    }
  }, []);

  useEffect(() => {
    void loadSummary();
    window.addEventListener('student-activity-updated', loadSummary);
    return () => window.removeEventListener('student-activity-updated', loadSummary);
  }, [loadSummary]);

  return (
    <section className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-amber-100 p-2 text-amber-700">
            <Flame className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-bold text-slate-900">Study Streak</h2>
            <p className="text-sm text-slate-600">
              {summary?.current_streak ?? 0} day streak · {summary?.total_xp ?? 0} total XP
            </p>
          </div>
        </div>
        <p className="text-xs font-semibold text-slate-600">
          Best: {summary?.best_streak ?? 0} days
        </p>
      </div>

      <div role="list" aria-label="Study activity for the last seven days" className="mt-4 grid grid-cols-7 gap-2">
        {(summary?.days ?? []).map((day) => (
          <div
            key={day.date}
            role="listitem"
            aria-label={`${day.label}: ${day.xp} XP`}
            className={`rounded-xl border p-2 text-center ${
              day.active
                ? 'border-amber-300 bg-amber-100 text-amber-900'
                : 'border-slate-200 bg-white text-slate-500'
            }`}
          >
            <div className="text-[11px] font-semibold">{day.label}</div>
            <div className="mt-1 text-xs">{day.active ? `${day.xp} XP` : '—'}</div>
          </div>
        ))}
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p>}
    </section>
  );
};
