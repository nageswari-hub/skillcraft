import { useState } from 'react';
import { Download } from 'lucide-react';
import { downloadPayoutStatement } from '../api';

export function StatementButton({ payoutId }: { payoutId: number }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function download() {
    setLoading(true);
    setError('');
    try {
      await downloadPayoutStatement(payoutId);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button type="button" disabled={loading} onClick={download}
        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-indigo-200 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-50">
        <Download size={14} />
        {loading ? 'Downloading...' : 'Download Statement PDF'}
      </button>
      {error && <p role="alert" className="mt-1 text-xs text-rose-700">{error}</p>}
    </>
  );
}
