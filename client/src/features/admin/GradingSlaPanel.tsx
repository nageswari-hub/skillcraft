import React, { useEffect, useState } from 'react';
import { ClockAlert } from 'lucide-react';
import { fetchGradingSla, GradingSlaPending, InstructorSlaStat } from './api';

export const GradingSlaPanel: React.FC = () => {
  const [threshold, setThreshold] = useState(72);
  const [pending, setPending] = useState<GradingSlaPending[]>([]);
  const [stats, setStats] = useState<InstructorSlaStat[]>([]);

  useEffect(() => {
    fetchGradingSla(threshold).then((res) => {
      setPending(res.pending);
      setStats(res.instructor_stats);
    });
  }, [threshold]);

  const overdueCount = pending.filter((p) => p.overdue).length;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
          <ClockAlert className="h-4 w-4 text-amber-600" />
          Instructor Grading SLA Monitor
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
              overdueCount > 0 ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
            }`}
          >
            {overdueCount} overdue
          </span>
        </h3>
        <select
          value={threshold}
          onChange={(e) => setThreshold(Number(e.target.value))}
          className="px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-semibold"
        >
          <option value={24}>SLA: 24h</option>
          <option value={48}>SLA: 48h</option>
          <option value={72}>SLA: 72h</option>
        </select>
      </div>

      <div className="grid sm:grid-cols-2 gap-2">
        {stats.map((s) => (
          <div key={s.instructor_id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex justify-between text-xs">
            <div>
              <div className="font-bold text-slate-900">{s.instructor_name}</div>
              <div className="text-slate-500">
                Avg turnaround: {s.avg_turnaround_hours !== null ? `${s.avg_turnaround_hours}h` : '—'}
              </div>
            </div>
            <div className="text-right">
              <div className="font-semibold text-slate-700">{s.pending_count ?? 0} pending</div>
              <div className={`font-bold ${(s.overdue_count ?? 0) > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                {s.overdue_count ?? 0} overdue
              </div>
            </div>
          </div>
        ))}
      </div>

      {pending.length > 0 && (
        <div className="divide-y divide-slate-100">
          {pending.map((p) => (
            <div key={p.submission_id} className="py-2 flex flex-wrap justify-between gap-2 text-xs">
              <div>
                <span className="font-semibold text-slate-900">{p.student_name}</span>
                <span className="text-slate-500"> · {p.assignment_title} ({p.instructor_name})</span>
              </div>
              <span
                className={`font-mono font-bold px-2 py-0.5 rounded-full ${
                  p.overdue ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
                }`}
              >
                {p.hours_pending}h pending
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
