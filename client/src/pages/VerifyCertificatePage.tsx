import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ShieldCheck, ShieldX, Download, Search, Award } from 'lucide-react';
import { formatDate } from '../lib/api';

interface VerificationResult {
  valid: boolean;
  verifyUrl: string;
  qrDataUrl: string;
  certificate: {
    cert_code: string;
    student_name: string;
    course_title: string;
    cohort_title: string;
    instructor_name: string;
    completion_score: number;
    attendance_rate: number;
    issued_at: string;
    status: string;
  };
}

export const VerifyCertificatePage: React.FC = () => {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const [lookupCode, setLookupCode] = useState(code || 'SC-2026-8841');
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const verify = async (targetCode: string) => {
    if (!targetCode) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/certificates/verify/${encodeURIComponent(targetCode)}?origin=${encodeURIComponent(window.location.origin)}`
      );
      const data = await res.json();
      if (!res.ok) {
        setResult(null);
        setError(data.error || 'Certificate not found');
      } else {
        setResult(data);
      }
    } catch {
      setError('Failed to reach verification registry');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const target = code || 'SC-2026-8841';
    setLookupCode(target);
    void verify(target);
  }, [code]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(`/verify/${lookupCode.trim().toUpperCase()}`);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="flex items-center gap-2 text-indigo-600 text-xs font-bold uppercase tracking-wider">
          <Award className="h-4 w-4" />
          SkillCraft Public Credential Registry
        </div>
        <h1 className="text-2xl font-bold text-slate-900">Verify Cohort Completion Certificate</h1>
        <form onSubmit={handleSearch} className="flex gap-2">
          <input
            value={lookupCode}
            onChange={(e) => setLookupCode(e.target.value.toUpperCase())}
            placeholder="Enter Certificate ID (e.g. SC-2026-8841)"
            className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 font-mono text-sm uppercase"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer"
          >
            <Search className="h-4 w-4" />
            Verify
          </button>
        </form>
        <div className="text-xs text-slate-500">
          Try sample IDs: <code className="font-mono text-indigo-700">SC-2026-8841</code>,{' '}
          <code className="font-mono text-indigo-700">SC-2026-8842</code>,{' '}
          <code className="font-mono text-indigo-700">SC-2026-8843</code>
        </div>
      </div>

      {loading && (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-500">
          Checking cryptographic registry...
        </div>
      )}

      {error && (
        <div className="bg-rose-50 rounded-2xl border border-rose-200 p-6 flex items-center gap-3 text-rose-800">
          <ShieldX className="h-6 w-6 shrink-0" />
          <div>
            <div className="font-bold">Verification Failed</div>
            <div className="text-sm">{error}</div>
          </div>
        </div>
      )}

      {result && (
        <div className="bg-white rounded-2xl border-2 border-emerald-200 p-8 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
            <div className="flex items-center gap-3">
              {result.valid ? (
                <div className="h-12 w-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <ShieldCheck className="h-7 w-7" />
                </div>
              ) : (
                <div className="h-12 w-12 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center">
                  <ShieldX className="h-7 w-7" />
                </div>
              )}
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                  {result.valid ? 'VERIFIED ACTIVE CREDENTIAL' : 'CREDENTIAL REVOKED'}
                </div>
                <div className="text-xl font-bold text-slate-900">{result.certificate.student_name}</div>
              </div>
            </div>
            <span className="font-mono text-sm font-bold px-3 py-1.5 rounded-xl bg-slate-100 text-slate-800">
              {result.certificate.cert_code}
            </span>
          </div>

          <div className="grid md:grid-cols-3 gap-6 items-center">
            <div className="md:col-span-2 space-y-3">
              <div>
                <div className="text-xs text-slate-500 uppercase font-semibold">Program</div>
                <div className="text-lg font-bold text-indigo-700">{result.certificate.course_title}</div>
                <div className="text-sm text-slate-600">{result.certificate.cohort_title}</div>
              </div>

              <div className="grid grid-cols-3 gap-3 pt-2">
                <div className="p-3 rounded-xl bg-slate-50">
                  <div className="text-[11px] text-slate-500">Score</div>
                  <div className="font-bold">{result.certificate.completion_score}/100</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50">
                  <div className="text-[11px] text-slate-500">Attendance</div>
                  <div className="font-bold">{result.certificate.attendance_rate}%</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50">
                  <div className="text-[11px] text-slate-500">Issued</div>
                  <div className="font-bold">{formatDate(result.certificate.issued_at)}</div>
                </div>
              </div>

              <div className="text-xs text-slate-500 pt-1">
                Signed by Lead Instructor: <strong className="text-slate-800">{result.certificate.instructor_name}</strong>
              </div>
            </div>

            <div className="text-center space-y-2 p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <img src={result.qrDataUrl} alt="Certificate QR Code" className="mx-auto w-36 h-36 rounded-lg" />
              <div className="text-[11px] text-slate-500">Scan to verify credential</div>
              <a
                href={`/api/certificates/${result.certificate.cert_code}/pdf?origin=${encodeURIComponent(window.location.origin)}`}
                className="inline-flex items-center justify-center gap-1.5 w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
              >
                <Download className="h-3.5 w-3.5" />
                Download PDF
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
