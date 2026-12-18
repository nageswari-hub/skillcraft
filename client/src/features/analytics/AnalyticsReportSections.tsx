import React from 'react';
import { BarChart3, FileSpreadsheet, LineChart } from 'lucide-react';

interface ReportSection {
  id: string;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const REPORT_SECTIONS: ReportSection[] = [
  {
    id: 'cohort-progress-trends',
    title: 'Cohort Progress & Completion Trends',
    description: 'Module drip funnel, attendance rates, and cohort completion velocity will appear here.',
    icon: LineChart,
  },
  {
    id: 'revenue-breakdown',
    title: 'Revenue & Payout Breakdown',
    description: 'Monthly gross revenue, promo discounts, platform fees, and instructor net payouts will appear here.',
    icon: BarChart3,
  },
];

export function AnalyticsReportSections() {
  return (
    <div className="space-y-6">
      <section aria-label="Analytics Charts" className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {REPORT_SECTIONS.map((section) => {
          const Icon = section.icon;
          return (
            <div
              key={section.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
                    <Icon className="h-4 w-4" />
                  </span>
                  <h2 className="text-base font-semibold text-slate-900">{section.title}</h2>
                </div>
                <p className="mt-2 text-sm text-slate-500">{section.description}</p>
              </div>
              <div className="mt-6 flex h-44 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center text-xs text-slate-500">
                No chart data loaded yet. Analytics endpoints will populate this section in upcoming PRs.
              </div>
            </div>
          );
        })}
      </section>

      <section
        aria-label="Detailed Cohort Reports"
        className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="flex items-center gap-2.5">
          <span className="rounded-lg bg-slate-100 p-2 text-slate-600">
            <FileSpreadsheet className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-slate-900">Cohort Performance & Revenue Reports</h2>
            <p className="text-sm text-slate-500">
              Detailed tabular breakdowns and exportable cohort reports will be rendered here.
            </p>
          </div>
        </div>
        <div className="mt-5 flex h-32 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center text-xs text-slate-500">
          Report table is empty. Connect cohort & revenue report queries in subsequent PRs.
        </div>
      </section>
    </div>
  );
}
