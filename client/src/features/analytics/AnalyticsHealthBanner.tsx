import React from 'react';
import { Activity, AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react';
import type { AnalyticsV2Health } from './api';

interface AnalyticsHealthBannerProps {
  health: AnalyticsV2Health | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

export function AnalyticsHealthBanner({
  health,
  loading,
  error,
  onRetry,
}: AnalyticsHealthBannerProps) {
  if (loading) {
    return (
      <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 shadow-sm">
        <div className="flex items-center gap-2.5">
          <RefreshCw className="h-4 w-4 animate-spin text-indigo-600" />
          <span>Checking Analytics v2 service status...</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
        <div className="flex items-center gap-2.5">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
          <span>Analytics v2 status unavailable: {error}</span>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      </div>
    );
  }

  if (!health) {
    return (
      <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
        <Activity className="h-4 w-4 text-slate-400" />
        <span>No Analytics v2 health status received yet.</span>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-sm text-emerald-900">
      <div className="flex items-center gap-2.5">
        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
        <span className="font-medium">Analytics v2 Module Connected</span>
        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
          {health.domain} · {health.version}
        </span>
      </div>
      <span className="text-xs text-emerald-700">
        Checked {new Date(health.timestamp).toLocaleTimeString()}
      </span>
    </div>
  );
}
