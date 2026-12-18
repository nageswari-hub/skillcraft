import React, { useEffect, useState } from 'react';
import { Receipt, X } from 'lucide-react';
import { formatDateTime, formatUSD } from '../../lib/api';
import { fetchPromoRedemptions, PromoRedemption } from './api';

interface Props {
  promoId: number | null;
  onClose: () => void;
}

export const PromoRedemptionsDrawer: React.FC<Props> = ({ promoId, onClose }) => {
  const [code, setCode] = useState('');
  const [redemptions, setRedemptions] = useState<PromoRedemption[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!promoId) return;
    setLoading(true);
    fetchPromoRedemptions(promoId)
      .then((res) => {
        setCode(res.promo.code);
        setRedemptions(res.redemptions);
      })
      .finally(() => setLoading(false));
  }, [promoId]);

  if (!promoId) return null;

  const totalDiscount = redemptions.reduce((a, b) => a + b.discount_cents, 0);
  const totalNet = redemptions.reduce((a, b) => a + b.net_cents, 0);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex justify-end">
      <div className="bg-white w-full max-w-lg h-full shadow-2xl flex flex-col">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <div className="text-xs font-bold uppercase text-indigo-600 flex items-center gap-1">
              <Receipt className="h-3.5 w-3.5" /> Promo Redemption Audit
            </div>
            <h3 className="text-lg font-mono font-bold text-slate-900">{code || 'Loading...'}</h3>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-slate-100 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3 p-4 bg-slate-50 border-b border-slate-200 text-center text-xs">
          <div className="bg-white p-2.5 rounded-xl border border-slate-200">
            <div className="text-slate-500">Tracked Uses</div>
            <div className="font-bold text-base">{redemptions.length}</div>
          </div>
          <div className="bg-white p-2.5 rounded-xl border border-slate-200">
            <div className="text-slate-500">Discounts Given</div>
            <div className="font-bold text-base text-amber-600">{formatUSD(totalDiscount)}</div>
          </div>
          <div className="bg-white p-2.5 rounded-xl border border-slate-200">
            <div className="text-slate-500">Net Revenue</div>
            <div className="font-bold text-base text-emerald-700">{formatUSD(totalNet)}</div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {loading ? (
            <div className="text-sm text-slate-500 text-center py-8">Loading redemptions...</div>
          ) : redemptions.length === 0 ? (
            <div className="text-sm text-slate-500 text-center py-8">No enrollments used this promo code yet.</div>
          ) : (
            redemptions.map((r) => (
              <div key={r.enrollment_id} className="p-3.5 rounded-xl border border-slate-200 space-y-1">
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-sm text-slate-900">{r.student_name}</span>
                  <span className="text-xs font-bold text-emerald-700">{formatUSD(r.net_cents)} paid</span>
                </div>
                <div className="text-xs text-slate-500">{r.student_email}</div>
                <div className="text-xs text-slate-700">
                  {r.course_title} · {r.cohort_title}
                </div>
                <div className="flex justify-between text-[11px] text-slate-500 pt-1">
                  <span>Discount: -{formatUSD(r.discount_cents)}</span>
                  <span>{formatDateTime(r.enrolled_at)}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
