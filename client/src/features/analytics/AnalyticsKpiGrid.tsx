import React from 'react';
import { Award, DollarSign, TrendingUp, Users } from 'lucide-react';

interface KpiPlaceholder {
  id: string;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const KPI_PLACEHOLDERS: KpiPlaceholder[] = [
  {
    id: 'cohort-enrollments',
    label: 'Cohort Enrollments',
    description: 'Active and completed learner seats',
    icon: Users,
  },
  {
    id: 'net-revenue',
    label: 'Net Cohort Revenue',
    description: 'Gross tuition less promo discounts',
    icon: DollarSign,
  },
  {
    id: 'completion-rate',
    label: 'Completion Rate',
    description: 'Average module progress across cohorts',
    icon: TrendingUp,
  },
  {
    id: 'certificates-issued',
    label: 'Certificates Issued',
    description: 'Verified cohort graduations',
    icon: Award,
  },
];

interface AnalyticsKpiGridProps {
  loading?: boolean;
}

export function AnalyticsKpiGrid({ loading = false }: AnalyticsKpiGridProps) {
  return (
    <section aria-label="Analytics KPIs" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {KPI_PLACEHOLDERS.map((kpi) => {
        const Icon = kpi.icon;
        return (
          <div
            key={kpi.id}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-slate-300"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-600">{kpi.label}</span>
              <span className="rounded-lg bg-slate-100 p-2 text-slate-500">
                <Icon className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-3">
              {loading ? (
                <div className="h-7 w-24 animate-pulse rounded bg-slate-200" />
              ) : (
                <div className="text-2xl font-semibold tracking-tight text-slate-400">--</div>
              )}
            </div>
            <p className="mt-1.5 text-xs text-slate-500">{kpi.description}</p>
          </div>
        );
      })}
    </section>
  );
}
