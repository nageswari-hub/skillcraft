import React, { useCallback, useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { AlertCircle, Layers, RefreshCw } from 'lucide-react';
import { fetchAnalyticsV2DripVelocity, type DripModuleMetric } from './api';

export function DripVelocityChart() {
  const [modules, setModules] = useState<DripModuleMetric[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadVelocity = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAnalyticsV2DripVelocity();
      setModules(res.modules ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load drip velocity');
      setModules([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadVelocity();
  }, [loadVelocity]);

  // Exclude unreleased modules (0 eligible learners) from drop-off comparisons
  const releasedModules = modules.filter((m) => m.eligibleLearners > 0);
  const unreleasedCount = modules.length - releasedModules.length;

  const chartData = releasedModules.map((m) => ({
    label: `M${m.sortOrder}: ${m.title.slice(0, 18)}`,
    eligibleLearners: m.eligibleLearners,
    completedLearners: m.completedLearners,
    dropOffCount: m.dropOffCount,
    completionRate: Number.isFinite(m.completionRate) ? m.completionRate : 0,
  }));

  return (
    <section
      aria-label="Drip Module Velocity Chart"
      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
            <Layers className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Drip Module Velocity &amp; Drop-Off
            </h2>
            <p className="text-xs text-slate-500">
              Eligible vs. completed learners across released modules
              {unreleasedCount > 0 ? ` (${unreleasedCount} unreleased excluded)` : ''}.
            </p>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="mt-5 h-64 w-full animate-pulse rounded-xl bg-slate-100" />
      ) : error ? (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>Drip velocity unavailable: {error}</span>
          </div>
          <button
            type="button"
            onClick={loadVelocity}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      ) : chartData.length === 0 ? (
        <div className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
          No released module progress data available yet.
        </div>
      ) : (
        <div className="mt-5 h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#475569' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="eligibleLearners" name="Eligible Learners" fill="#94a3b8" radius={[4, 4, 0, 0]} />
              <Bar dataKey="completedLearners" name="Completed Learners" fill="#4f46e5" radius={[4, 4, 0, 0]} />
              <Bar dataKey="dropOffCount" name="Drop-Off Count" fill="#f43f5e" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
