import React, { useEffect, useState } from 'react';
import { BadgeCheck } from 'lucide-react';
import { fetchInstructorKyc, InstructorKyc, updateInstructorKyc } from './api';

export const InstructorKycPanel: React.FC = () => {
  const [instructors, setInstructors] = useState<InstructorKyc[]>([]);
  const [edits, setEdits] = useState<Record<number, { badge_label: string; kyc_notes: string }>>({});

  const load = async () => {
    const res = await fetchInstructorKyc();
    setInstructors(res.instructors);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleToggle = async (inst: InstructorKyc) => {
    const cur = edits[inst.instructor_id];
    await updateInstructorKyc(inst.instructor_id, {
      verified: !inst.verified,
      badge_label: cur?.badge_label ?? inst.badge_label,
      kyc_notes: cur?.kyc_notes ?? inst.kyc_notes,
    });
    await load();
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
          <BadgeCheck className="h-4 w-4 text-emerald-600" />
          Instructor Verification Badges (KYC)
        </h3>
        <span className="text-xs text-slate-500">
          {instructors.filter((i) => i.verified).length}/{instructors.length} verified
        </span>
      </div>

      <div className="divide-y divide-slate-100">
        {instructors.map((inst) => (
          <div key={inst.instructor_id} className="py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-slate-900">{inst.name}</span>
                {inst.verified ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                    ✓ {inst.badge_label}
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                    UNVERIFIED
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                {inst.email} · {inst.courses_count} course(s)
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                placeholder="Badge label"
                value={edits[inst.instructor_id]?.badge_label ?? inst.badge_label}
                onChange={(e) =>
                  setEdits({
                    ...edits,
                    [inst.instructor_id]: {
                      badge_label: e.target.value,
                      kyc_notes: edits[inst.instructor_id]?.kyc_notes ?? inst.kyc_notes,
                    },
                  })
                }
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs w-40"
              />
              <input
                placeholder="KYC verification notes..."
                value={edits[inst.instructor_id]?.kyc_notes ?? inst.kyc_notes}
                onChange={(e) =>
                  setEdits({
                    ...edits,
                    [inst.instructor_id]: {
                      badge_label: edits[inst.instructor_id]?.badge_label ?? inst.badge_label,
                      kyc_notes: e.target.value,
                    },
                  })
                }
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs w-48"
              />
              <button
                type="button"
                onClick={() => void handleToggle(inst)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer ${
                  inst.verified ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {inst.verified ? 'Revoke Badge' : 'Verify Instructor'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
