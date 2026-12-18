import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Minus, RefreshCw, AlertCircle } from 'lucide-react';
import {
  fetchAnalyticsV2CohortDeltas,
  type CohortDeltaEntry,
  type CohortDeltaMetric,
} from './api';

function formatCurrency(cents: number): string {
  const safe = Number.isFinite(cents) ? cents : 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(safe / 100);
}

function formatDeltaBadge(delta: CohortDeltaMetric | null, isCurrency = false, suffix = '') {
  if (!delta) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
        <Minus className="h-3 w-3" />
        No prior cohort
      </span>
    );
  }

  const abs = Number.isFinite(delta.absolute) ? delta.absolute : 0;
  const absFormatted = isCurrency
    ? `${abs > 0 ? '+' : abs < 0 ? '-' : ''}${formatCurrency(Math.abs(abs))}`
    : `${abs > 0 ? '+' : ''}${abs}${suffix}`;

  const pctFormatted =
    delta.percent !== null && Number.isFinite(delta.percent)
      ? ` (${delta.percent > 0 ? '+' : ''}${delta.percent}%)`
      : '';

  if (abs > 0) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
        <ArrowUpRight className="h-3 w-3" />
        {absFormatted}
        {pctFormatted}
      </span>
    );
  }

  if (abs < 0) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700">
        <ArrowDownRight className="h-3 w-3" />
        {absFormatted}
        {pctFormatted}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
      <Minus className="h-3 w-3" />
      0{suffix} (0%)
    </span>
  );
}

export function CohortDeltaKpiCards() {
  const [cohorts, setCohorts] = useState<CohortDeltaEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadDeltas = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAnalyticsV2CohortDeltas();
      setCohorts(res.cohorts ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load cohort deltas');
      setCohorts([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDeltas();
  }, [loadDeltas]);

  if (loading) {
    return (
      <section aria-label="Cohort Delta KPIs" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="h-4 w-28 animate-pulse rounded bg-slate-200" />
            <div className="mt-3 h-7 w-20 animate-pulse rounded bg-slate-200" />
            <div className="mt-2 h-4 w-32 animate-pulse rounded bg-slate-100" />
          </div>
        ))}
      </section>
    );
  }

  if (error) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
        <div className="flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
          <span>Cohort delta metrics unavailable: {error}</span>
        </div>
        <button
          type="button"
          onClick={loadDeltas}
          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      </div>
    );
  }

  if (cohorts.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 shadow-sm">
        No cohort comparison data available yet.
      </div>
    );
  }

  // Pick the most recent cohort that has a previous comparable cohort, or fall back to the last cohort
  const withPrior = cohorts.filter((c) => c.previousCohortId !== null);
  const current = withPrior.length > 0 ? withPrior[withPrior.length - 1] : cohorts[cohorts.length - 1];
  const previous = current.previousCohortId
    ? cohorts.find((c) => c.cohortId === current.previousCohortId) ?? null
    : null;

  const cards = [
    {
      id: 'enrollments',
      label: 'Cohort Enrollments',
      currentValue: String(current.metrics.enrollmentCount),
      previousValue: previous ? String(previous.metrics.enrollmentCount) : '—',
      delta: current.deltas?.enrollmentCount ?? null,
      isCurrency: false,
      suffix: '',
    },
    {
      id: 'completed',
      label: 'Completed Enrollments',
      currentValue: String(current.metrics.completedCount),
      previousValue: previous ? String(previous.metrics.completedCount) : '—',
      delta: current.deltas?.completedCount ?? null,
      isCurrency: false,
      suffix: '',
    },
    {
      id: 'completion-rate',
      label: 'Completion Rate',
      currentValue: `${current.metrics.completionRate}%`,
      previousValue: previous ? `${previous.metrics.completionRate}%` : '—',
      delta: current.deltas?.completionRate ?? null,
      isCurrency: false,
      suffix: '%',
    },
    {
      id: 'revenue',
      label: 'Net Cohort Revenue',
      currentValue: formatCurrency(current.metrics.netRevenueCents),
      previousValue: previous ? formatCurrency(previous.metrics.netRevenueCents) : '—',
      delta: current.deltas?.netRevenueCents ?? null,
      isCurrency: true,
      suffix: '',
    },
  ];

  return (
    <section aria-label="Cohort Delta KPIs" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-800">
          Recurring Cohort Comparison: {current.courseTitle} — {current.title}
        </h2>
        {previous && (
          <span className="text-xs text-slate-500">Compared against {previous.title}</span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <div
            key={card.id}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="text-sm font-medium text-slate-600">{card.label}</div>
            <div className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
              {card.currentValue}
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-slate-500">Prior: {card.previousValue}</span>
              {formatDeltaBadge(card.delta, card.isCurrency, card.suffix)}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
