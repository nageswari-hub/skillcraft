import React, { useEffect, useState } from 'react';
import { Eye, Mail, X } from 'lucide-react';
import { formatDateTime } from '../../lib/api';
import { AdminEmailLog, fetchEmailLogs, sendTestEmail } from './api';

export const EmailLogsPanel: React.FC = () => {
  const [emails, setEmails] = useState<AdminEmailLog[]>([]);
  const [templates, setTemplates] = useState<string[]>([]);
  const [recipient, setRecipient] = useState('student@skillcraft.io');
  const [templateKey, setTemplateKey] = useState('enrollment_receipt');
  const [preview, setPreview] = useState<AdminEmailLog | null>(null);

  const load = async () => {
    const res = await fetchEmailLogs();
    setEmails(res.emails);
    setTemplates(res.templates);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendTestEmail(recipient, templateKey);
    await load();
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
      <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
        <Mail className="h-4 w-4 text-indigo-600" />
        Transactional Email Outbox & Previewer
      </h3>

      <form onSubmit={handleSendTest} className="grid sm:grid-cols-4 gap-2">
        <input
          required
          type="email"
          value={recipient}
          onChange={(e) => setRecipient(e.target.value)}
          placeholder="Recipient email"
          className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-300 text-xs"
        />
        <select
          value={templateKey}
          onChange={(e) => setTemplateKey(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
        >
          {(templates.length ? templates : ['enrollment_receipt', 'certificate_issued', 'payout_settled']).map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
        >
          Send Test Preview
        </button>
      </form>

      <div className="divide-y divide-slate-100">
        {emails.map((em) => (
          <div key={em.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <div className="font-semibold text-slate-900">{em.subject}</div>
              <div className="text-slate-500">
                To: {em.recipient_email} · <code className="font-mono">{em.template_key}</code>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-slate-400">{formatDateTime(em.sent_at)}</span>
              <button
                type="button"
                onClick={() => setPreview(em)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 hover:bg-slate-50 font-semibold cursor-pointer"
              >
                <Eye className="h-3 w-3" /> Preview
              </button>
            </div>
          </div>
        ))}
      </div>

      {preview && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-3 shadow-xl">
            <div className="flex justify-between items-start">
              <div>
                <div className="text-[11px] font-mono uppercase text-indigo-600">{preview.template_key}</div>
                <h4 className="font-bold text-base text-slate-900">{preview.subject}</h4>
                <div className="text-xs text-slate-500">To: {preview.recipient_email}</div>
              </div>
              <button onClick={() => setPreview(null)} className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div
              className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-800 space-y-2"
              dangerouslySetInnerHTML={{ __html: preview.body_html }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
