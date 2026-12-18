import React, { useEffect, useState } from 'react';
import { Send, Trash2, Webhook } from 'lucide-react';
import { formatDateTime } from '../../lib/api';
import { AdminWebhook, createWebhook, deleteWebhook, fetchWebhooks, testWebhook, WebhookDelivery } from './api';

export const WebhooksPanel: React.FC = () => {
  const [webhooks, setWebhooks] = useState<AdminWebhook[]>([]);
  const [deliveries, setDeliveries] = useState<WebhookDelivery[]>([]);
  const [url, setUrl] = useState('');
  const [topic, setTopic] = useState('enrollment.created');
  const [pingMsg, setPingMsg] = useState<string | null>(null);

  const load = async () => {
    const res = await fetchWebhooks();
    setWebhooks(res.webhooks);
    setDeliveries(res.deliveries);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await createWebhook(url, topic);
    setUrl('');
    await load();
  };

  const handlePing = async (id: number) => {
    const res = await testWebhook(id);
    setPingMsg(`Webhook #${id} returned ${res.status_code} OK (${res.response_ms}ms)`);
    await load();
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
          <Webhook className="h-4 w-4 text-indigo-600" />
          Webhook Endpoints & Delivery Log
        </h3>
        {pingMsg && <span className="text-xs font-semibold text-emerald-700">{pingMsg}</span>}
      </div>

      <form onSubmit={handleAdd} className="grid sm:grid-cols-4 gap-2">
        <input
          required
          type="url"
          placeholder="https://example.com/webhooks/skillcraft"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-300 text-xs"
        />
        <select
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
        >
          <option value="enrollment.created">enrollment.created</option>
          <option value="certificate.issued">certificate.issued</option>
          <option value="payout.paid">payout.paid</option>
          <option value="refund.processed">refund.processed</option>
        </select>
        <button
          type="submit"
          className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
        >
          Register Webhook
        </button>
      </form>

      <div className="divide-y divide-slate-100">
        {webhooks.map((w) => (
          <div key={w.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <span className="font-mono font-bold text-indigo-700 mr-2">{w.event_topic}</span>
              <span className="text-slate-800 font-medium">{w.url}</span>
              <span className="ml-2 font-mono text-slate-400">({w.secret_preview}...)</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handlePing(w.id)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-semibold cursor-pointer"
              >
                <Send className="h-3 w-3" /> Test Ping
              </button>
              <button
                type="button"
                onClick={() => void deleteWebhook(w.id).then(load)}
                className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {deliveries.length > 0 && (
        <div className="pt-2 border-t border-slate-100 space-y-1.5">
          <div className="text-[11px] font-bold uppercase text-slate-500">Recent Deliveries</div>
          {deliveries.slice(0, 5).map((d) => (
            <div key={d.id} className="flex justify-between text-xs bg-slate-50 px-3 py-1.5 rounded-lg">
              <span className="font-mono">
                <strong className="text-emerald-700">{d.status_code}</strong> · {d.event_topic} → {d.webhook_url}
              </span>
              <span className="text-slate-500">
                {d.response_ms}ms · {formatDateTime(d.delivered_at)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
