import React, { useEffect, useState } from 'react';
import { Percent, Trash2 } from 'lucide-react';
import { deleteFeeTier, FeeTier, fetchFeeTiers, saveFeeTier } from './api';

interface Props {
  instructors: Array<{ id: number; name: string }>;
  courses: Array<{ id: number; title: string }>;
}

export const FeeTiersPanel: React.FC<Props> = ({ instructors, courses }) => {
  const [tiers, setTiers] = useState<FeeTier[]>([]);
  const [scopeType, setScopeType] = useState<'default' | 'instructor' | 'course'>('instructor');
  const [scopeId, setScopeId] = useState<number>(0);
  const [tierName, setTierName] = useState('Partner Split');
  const [feePercent, setFeePercent] = useState<number>(12);

  const load = async () => {
    const res = await fetchFeeTiers();
    setTiers(res.tiers);
  };

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (scopeType === 'instructor' && instructors.length > 0) setScopeId(instructors[0].id);
    else if (scopeType === 'course' && courses.length > 0) setScopeId(courses[0].id);
    else setScopeId(0);
  }, [scopeType, instructors.length, courses.length]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveFeeTier({ scope_type: scopeType, scope_id: scopeId, tier_name: tierName, fee_percent: feePercent });
    await load();
  };

  const handleDelete = async (id: number) => {
    await deleteFeeTier(id);
    await load();
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
      <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
        <Percent className="h-4 w-4 text-indigo-600" />
        Custom Platform Fee Tier Rules
      </h3>

      <form onSubmit={handleSave} className="grid sm:grid-cols-5 gap-2">
        <select
          value={scopeType}
          onChange={(e) => setScopeType(e.target.value as 'default' | 'instructor' | 'course')}
          className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
        >
          <option value="default">Platform Default</option>
          <option value="instructor">Instructor Override</option>
          <option value="course">Course Override</option>
        </select>

        {scopeType === 'instructor' ? (
          <select
            value={scopeId}
            onChange={(e) => setScopeId(Number(e.target.value))}
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
          >
            {instructors.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </select>
        ) : scopeType === 'course' ? (
          <select
            value={scopeId}
            onChange={(e) => setScopeId(Number(e.target.value))}
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        ) : (
          <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
            All Instructors
          </div>
        )}

        <input
          required
          placeholder="Tier Name"
          value={tierName}
          onChange={(e) => setTierName(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
        />
        <input
          type="number"
          min={0}
          max={50}
          step="0.5"
          value={feePercent}
          onChange={(e) => setFeePercent(Number(e.target.value))}
          placeholder="Platform %"
          className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
        />
        <button
          type="submit"
          className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
        >
          Save Fee Rule
        </button>
      </form>

      <div className="divide-y divide-slate-100">
        {tiers.map((t) => (
          <div key={t.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
            <div>
              <span className="font-bold text-slate-900">{t.tier_name}</span>
              <span className="ml-2 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold uppercase">
                {t.scope_type}
              </span>
              <span className="ml-2 text-slate-500">
                {t.scope_type === 'instructor'
                  ? t.instructor_name
                  : t.scope_type === 'course'
                    ? t.course_title
                    : 'Global Default'}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono font-bold text-indigo-700">
                Platform {t.fee_percent}% · Instructor {100 - t.fee_percent}%
              </span>
              {t.scope_type !== 'default' && (
                <button
                  type="button"
                  onClick={() => void handleDelete(t.id)}
                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
