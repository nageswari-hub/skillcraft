import React, { useEffect, useState } from 'react';
import { Database, Download } from 'lucide-react';
import { DbTableSummary, downloadDbSnapshot, fetchBackupSummary } from './api';

export const BackupPanel: React.FC = () => {
  const [tables, setTables] = useState<DbTableSummary[]>([]);
  const [sizeBytes, setSizeBytes] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetchBackupSummary().then((res) => {
      setTables(res.tables);
      setSizeBytes(res.size_bytes);
    });
  }, []);

  const handleDownload = async () => {
    setBusy(true);
    try {
      const json = await downloadDbSnapshot();
      const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `skillcraft-snapshot-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
            <Database className="h-4 w-4 text-indigo-600" />
            Database Snapshot & Backup Export
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {tables.length} tables · {(sizeBytes / 1024).toFixed(1)} KB SQLite file (credential hashes redacted)
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleDownload()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5" />
          {busy ? 'Exporting...' : 'Download JSON Snapshot'}
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {tables.map((t) => (
          <div key={t.name} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex justify-between text-xs">
            <span className="font-mono text-slate-700 truncate mr-2">{t.name}</span>
            <strong className="text-slate-900">{t.rows}</strong>
          </div>
        ))}
      </div>
    </div>
  );
};
