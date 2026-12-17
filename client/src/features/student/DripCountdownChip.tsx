import React, { useEffect, useState } from 'react';
import { Calendar, Clock, Download, Lock, Unlock } from 'lucide-react';
import { downloadStudentCalendarIcs } from './api';

interface DripCountdownChipProps {
  unlockDate: string;
  unlocked: boolean;
}

function formatRemaining(unlockDateStr: string, nowMs: number): string | null {
  const target = new Date(`${unlockDateStr}T00:00:00`).getTime();
  if (Number.isNaN(target)) return null;
  const diffMs = target - nowMs;
  if (diffMs <= 0) return null;

  const totalMinutes = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  return `${days}d ${hours}h ${minutes}m`;
}

export const DripCountdownChip: React.FC<DripCountdownChipProps> = ({
  unlockDate,
  unlocked,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (unlocked) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60000);
    return () => window.clearInterval(timer);
  }, [unlocked]);

  if (unlocked) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
        <Unlock className="h-3 w-3" />
        Unlocked
      </span>
    );
  }

  const remaining = formatRemaining(unlockDate, nowMs);

  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200">
      <Lock className="h-3 w-3" />
      <span>{remaining ? `Unlocks in ${remaining}` : `Unlocks ${unlockDate}`}</span>
      <Clock className="h-3 w-3 text-amber-600" />
    </span>
  );
};

export const ExportCalendarButton: React.FC = () => {
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleExport = async () => {
    setExporting(true);
    setError(null);
    try {
      await downloadStudentCalendarIcs();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={handleExport}
        disabled={exporting}
        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 text-xs font-semibold cursor-pointer"
      >
        <Calendar className="h-3.5 w-3.5 text-indigo-600" />
        <Download className="h-3.5 w-3.5" />
        {exporting ? 'Exporting...' : 'Export Calendar (.ics)'}
      </button>
      {error && <span className="text-xs text-rose-600">{error}</span>}
    </div>
  );
};
