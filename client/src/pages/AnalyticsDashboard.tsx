import React, { useCallback, useEffect, useState } from 'react';
import { BarChart2 } from 'lucide-react';
import type { User } from '../lib/api';
import { fetchAnalyticsV2Health, type AnalyticsV2Health } from '../features/analytics/api';
import { AnalyticsHealthBanner } from '../features/analytics/AnalyticsHealthBanner';
import { AnalyticsKpiGrid } from '../features/analytics/AnalyticsKpiGrid';
import { AnalyticsReportSections } from '../features/analytics/AnalyticsReportSections';

export function AnalyticsDashboard({ user }: { user: User }) {
  const [health, setHealth] = useState<AnalyticsV2Health | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAnalyticsV2Health();
      setHealth(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load analytics v2 status';
      setError(message);
      setHealth(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="rounded-lg bg-indigo-600 p-2 text-white shadow-sm">
              <BarChart2 className="h-5 w-5" />
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Cohort Progress &amp; Revenue Analytics
            </h1>
          </div>
          <p className="mt-1.5 text-sm text-slate-600">
            Isolated Analytics v2 workspace for cohort completion, learner engagement, and revenue insights.
          </p>
        </div>
        <div className="text-xs text-slate-500">
          Signed in as <span className="font-medium text-slate-700">{user.name}</span>
        </div>
      </header>

      <AnalyticsHealthBanner
        health={health}
        loading={loading}
        error={error}
        onRetry={loadHealth}
      />

      <AnalyticsKpiGrid loading={loading} />

      <AnalyticsReportSections />
    </div>
  );
}
