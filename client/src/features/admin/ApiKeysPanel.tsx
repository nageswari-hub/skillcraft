import React, { useEffect, useState } from 'react';
import { Copy, KeyRound } from 'lucide-react';
import { formatDateTime } from '../../lib/api';
import { AdminApiKey, createApiKey, fetchApiKeys, revokeApiKey } from './api';

export const ApiKeysPanel: React.FC = () => {
  const [keys, setKeys] = useState<AdminApiKey[]>([]);
  const [label, setLabel] = useState('');
  const [scopes, setScopes] = useState('read:analytics,read:certs');
  const [newSecret, setNewSecret] = useState<string | null>(null);

  const load = async () => {
    const res = await fetchApiKeys();
    setKeys(res.keys);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await createApiKey(label, scopes);
    setNewSecret(res.secret);
    setLabel('');
    await load();
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
      <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
        <KeyRound className="h-4 w-4 text-indigo-600" />
        Scoped Partner API Keys
      </h3>

      <form onSubmit={handleCreate} className="grid sm:grid-cols-4 gap-2">
        <input
          required
          placeholder="Key Label (e.g. BI Connector)"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
        />
        <select
          value={scopes}
          onChange={(e) => setScopes(e.target.value)}
          className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-300 text-xs"
        >
          <option value="read:analytics,read:certs">read:analytics, read:certs</option>
          <option value="read:certs">read:certs (Verifier only)</option>
          <option value="read:analytics,write:enrollments">read:analytics, write:enrollments</option>
        </select>
        <button
          type="submit"
          className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
        >
          Generate Key
        </button>
      </form>

      {newSecret && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2 text-xs">
          <div>
            <div className="font-bold text-emerald-800">Copy secret now (shown once):</div>
            <code className="font-mono text-slate-900 break-all">{newSecret}</code>
          </div>
          <button
            type="button"
            onClick={() => void navigator.clipboard.writeText(newSecret)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer shrink-0"
          >
            <Copy className="h-3 w-3" /> Copy
          </button>
        </div>
      )}

      <div className="divide-y divide-slate-100">
        {keys.length === 0 ? (
          <div className="text-xs text-slate-500 py-2">No partner API keys generated yet.</div>
        ) : (
          keys.map((k) => (
            <div key={k.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-bold text-slate-900 mr-2">{k.label}</span>
                <code className="font-mono text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded mr-2">
                  {k.key_prefix}...
                </code>
                <span className="text-slate-500">{k.scopes}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-slate-400">{formatDateTime(k.created_at)}</span>
                {k.active ? (
                  <button
                    type="button"
                    onClick={() => void revokeApiKey(k.id).then(load)}
                    className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
                  >
                    Revoke
                  </button>
                ) : (
                  <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 font-bold uppercase text-[10px]">
                    REVOKED
                  </span>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
