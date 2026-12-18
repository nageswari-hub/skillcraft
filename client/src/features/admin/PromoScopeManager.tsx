import React, { useEffect, useState } from 'react';
import { Download, Filter } from 'lucide-react';
import { downloadAdminCsv, fetchPromoScopes, PromoScopeRow, updatePromoScope } from './api';

interface CourseOption {
  id: number;
  title: string;
  cohorts: Array<{ id: number; title: string }>;
}

interface Props {
  courses: CourseOption[];
}

export const PromoScopeManager: React.FC<Props> = ({ courses }) => {
  const [scopes, setScopes] = useState<PromoScopeRow[]>([]);
  const [drafts, setDrafts] = useState<Record<number, { scope_type: 'global' | 'course' | 'cohort'; scope_id: number }>>({});
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    const res = await fetchPromoScopes();
    setScopes(res.scopes);
  };

  useEffect(() => {
    void load();
  }, []);

  const allCohorts = courses.flatMap((c) => c.cohorts.map((ch) => ({ ...ch, courseTitle: c.title })));

  const handleSave = async (promoId: number) => {
    const row = scopes.find((s) => s.promo_id === promoId);
    const d = drafts[promoId] ?? { scope_type: row?.scope_type ?? 'global', scope_id: row?.scope_id ?? 0 };
    await updatePromoScope(promoId, d.scope_type, d.scope_id);
    setMsg(`Updated scope for ${row?.code}`);
    await load();
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
          <Filter className="h-4 w-4 text-indigo-600" />
          Promo Code Targeting (Course / Cohort Scope)
        </h3>
        <div className="flex items-center gap-2">
          {msg && <span className="text-xs font-semibold text-emerald-700">{msg}</span>}
          <button
            type="button"
            onClick={() => void downloadAdminCsv('promos')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <Download className="h-3 w-3" /> Export Promos CSV
          </button>
        </div>
      </div>
      <div className="divide-y divide-slate-100">
        {scopes.map((s) => {
          const cur = drafts[s.promo_id] ?? { scope_type: s.scope_type, scope_id: s.scope_id };
          return (
            <div key={s.promo_id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-mono font-bold text-indigo-700 mr-2">{s.code}</span>
                <span className="text-slate-500">
                  Current:{' '}
                  {s.scope_type === 'global'
                    ? 'Global (All Courses)'
                    : s.scope_type === 'course'
                      ? `Course: ${s.course_title ?? s.scope_id}`
                      : `Cohort: ${s.cohort_title ?? s.scope_id}`}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={cur.scope_type}
                  onChange={(e) => {
                    const nextType = e.target.value as 'global' | 'course' | 'cohort';
                    const defaultId =
                      nextType === 'course'
                        ? (courses[0]?.id ?? 0)
                        : nextType === 'cohort'
                          ? (allCohorts[0]?.id ?? 0)
                          : 0;
                    setDrafts({ ...drafts, [s.promo_id]: { scope_type: nextType, scope_id: defaultId } });
                  }}
                  className="px-2.5 py-1 rounded-lg border border-slate-300"
                >
                  <option value="global">Global</option>
                  <option value="course">Specific Course</option>
                  <option value="cohort">Specific Cohort</option>
                </select>
                {cur.scope_type === 'course' && (
                  <select
                    value={cur.scope_id}
                    onChange={(e) =>
                      setDrafts({ ...drafts, [s.promo_id]: { scope_type: 'course', scope_id: Number(e.target.value) } })
                    }
                    className="px-2.5 py-1 rounded-lg border border-slate-300 max-w-48"
                  >
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                )}
                {cur.scope_type === 'cohort' && (
                  <select
                    value={cur.scope_id}
                    onChange={(e) =>
                      setDrafts({ ...drafts, [s.promo_id]: { scope_type: 'cohort', scope_id: Number(e.target.value) } })
                    }
                    className="px-2.5 py-1 rounded-lg border border-slate-300 max-w-52"
                  >
                    {allCohorts.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        {ch.courseTitle.slice(0, 18)} · {ch.title}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={() => void handleSave(s.promo_id)}
                  className="px-3 py-1 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
                >
                  Save Scope
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
