import React, { useEffect, useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { CourseApproval, fetchCourseApprovals, reviewCourseApproval } from './api';

export const CourseApprovalsPanel: React.FC = () => {
  const [approvals, setApprovals] = useState<CourseApproval[]>([]);
  const [notes, setNotes] = useState<Record<number, string>>({});

  const load = async () => {
    const res = await fetchCourseApprovals();
    setApprovals(res.approvals);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleReview = async (courseId: number, status: 'approved' | 'changes_requested') => {
    const current = approvals.find((a) => a.course_id === courseId);
    const noteText = notes[courseId] ?? current?.reviewer_notes ?? '';
    await reviewCourseApproval(courseId, status, noteText);
    await load();
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
          <ClipboardCheck className="h-4 w-4 text-indigo-600" />
          Course Quality Gate & Approval Queue
        </h3>
        <span className="text-xs text-slate-500">
          {approvals.filter((a) => a.status === 'pending').length} pending review
        </span>
      </div>

      <div className="divide-y divide-slate-100">
        {approvals.map((a) => (
          <div key={a.course_id} className="py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-sm text-slate-900">{a.title}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                    a.status === 'approved'
                      ? 'bg-emerald-100 text-emerald-800'
                      : a.status === 'changes_requested'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {a.status.replace('_', ' ')}
                </span>
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                {a.category} · {a.level} · {a.instructor_name} · {a.module_count} modules · {a.cohort_count} cohorts
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                placeholder="QA reviewer notes..."
                value={notes[a.course_id] ?? a.reviewer_notes}
                onChange={(e) => setNotes({ ...notes, [a.course_id]: e.target.value })}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs w-56"
              />
              <button
                type="button"
                onClick={() => void handleReview(a.course_id, 'approved')}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
              >
                Approve
              </button>
              <button
                type="button"
                onClick={() => void handleReview(a.course_id, 'changes_requested')}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
              >
                Request Changes
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
