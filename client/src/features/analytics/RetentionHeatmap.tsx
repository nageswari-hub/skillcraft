import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Grid, RefreshCw } from 'lucide-react';
import {
  fetchAnalyticsV2RetentionMatrix,
  type CohortRetentionRow,
} from './api';

function getIntensityClasses(rate: number): string {
  const safe = Number.isFinite(rate) ? rate : 0;
  if (safe >= 75) return 'bg-indigo-600 text-white border-indigo-700';
  if (safe >= 50) return 'bg-indigo-400 text-white border-indigo-500';
  if (safe >= 25) return 'bg-indigo-200 text-indigo-950 border-indigo-300';
  if (safe > 0) return 'bg-indigo-50 text-indigo-900 border-indigo-200';
  return 'bg-slate-50 text-slate-500 border-slate-200';
}

function formatRate(rate: number): string {
  const safe = Number.isFinite(rate) ? rate : 0;
  return `${Math.round(safe * 100) / 100}%`;
}

export function RetentionHeatmap() {
  const [cohorts, setCohorts] = useState<CohortRetentionRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadMatrix = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAnalyticsV2RetentionMatrix();
      setCohorts(res.cohorts ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load retention matrix');
      setCohorts([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMatrix();
  }, [loadMatrix]);

  return (
    <section
      aria-label="Weekly Learner Retention Heatmap"
      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <span className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
            <Grid className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Weekly Learner Retention Matrix (W1–W4)
            </h2>
            <p className="text-xs text-slate-500">
              Distinct retained learners per week relative to each cohort start date.
            </p>
          </div>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600" aria-label="Retention intensity legend">
          <span className="font-medium">Intensity:</span>
          <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-slate-600">0%</span>
          <span className="rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-indigo-900">1–24%</span>
          <span className="rounded border border-indigo-300 bg-indigo-200 px-2 py-0.5 text-indigo-950">25–49%</span>
          <span className="rounded border border-indigo-500 bg-indigo-400 px-2 py-0.5 text-white">50–74%</span>
          <span className="rounded border border-indigo-700 bg-indigo-600 px-2 py-0.5 text-white">75–100%</span>
        </div>
      </div>

      {loading ? (
        <div className="mt-5 space-y-2.5">
          {[1, 2, 3].map((row) => (
            <div key={row} className="h-12 w-full animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
      ) : error ? (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>Retention matrix unavailable: {error}</span>
          </div>
          <button
            type="button"
            onClick={loadMatrix}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      ) : cohorts.length === 0 ? (
        <div className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
          No cohort retention data available yet.
        </div>
      ) : (
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="py-2.5 pr-4">Cohort</th>
                <th className="px-3 py-2.5 text-right">Enrolled</th>
                <th className="px-2 py-2.5 text-center">W1</th>
                <th className="px-2 py-2.5 text-center">W2</th>
                <th className="px-2 py-2.5 text-center">W3</th>
                <th className="px-2 py-2.5 text-center">W4</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cohorts.map((cohort) => (
                <tr key={cohort.cohortId}>
                  <td className="py-3 pr-4">
                    <div className="font-medium text-slate-900">
                      {cohort.courseTitle} · {cohort.title}
                    </div>
                    <div className="text-xs text-slate-500">Starts {cohort.startDate}</div>
                  </td>
                  <td className="px-3 py-3 text-right font-medium text-slate-700">
                    {cohort.enrolledLearners}
                  </td>
                  {cohort.weeks.map((bucket) => (
                    <td key={bucket.week} className="px-2 py-2 text-center">
                      <div
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${getIntensityClasses(
                          bucket.retentionRate
                        )}`}
                      >
                        <div>{formatRate(bucket.retentionRate)}</div>
                        <div className="text-[11px] opacity-85">
                          {bucket.retainedLearners}/{cohort.enrolledLearners}
                        </div>
                      </div>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
