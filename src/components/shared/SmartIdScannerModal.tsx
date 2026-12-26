'use client';

import React, { useState } from 'react';
import { QrCode, X, Search, ShieldCheck, AlertTriangle } from 'lucide-react';

interface SmartIdScannerModalProps {
  purpose?: 'identity_verify' | 'attendance' | 'fee_lookup' | 'library' | 'exam_check';
  onClose: () => void;
  onResult?: (data: any) => void;
}

export const SmartIdScannerModal: React.FC<SmartIdScannerModalProps> = ({
  purpose = 'identity_verify',
  onClose,
  onResult,
}) => {
  const [token, setToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const handleScan = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = token.trim();
    if (!cleaned) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch('/api/institution/smart-id/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: cleaned, purpose }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setResult(data);
        onResult?.(data);
      } else {
        setError(data.error || 'Card scan rejected.');
      }
    } catch {
      setError('Network error validating Smart ID card.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <QrCode className="h-5 w-5 text-[#185adb]" />
            Smart ID Verifier
          </h3>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-3 text-xs text-slate-500">
          Enter or scan an opaque QR card token. No PII is stored in the QR code — all fields are validated server-side against your active role and institution.
        </p>

        <form onSubmit={handleScan} className="mt-4 flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              autoFocus
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Paste/scan opaque QR token..."
              className="w-full rounded-xl border border-slate-200 py-2 pl-8 pr-3 font-mono text-xs focus:border-[#185adb] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !token.trim()}
            className="rounded-xl bg-[#185adb] px-4 py-2 text-xs font-semibold text-white hover:bg-[#144bb8] disabled:opacity-60"
          >
            {loading ? 'Checking...' : 'Verify'}
          </button>
        </form>

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        {result?.student && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs">
            <div className="flex items-center gap-2 font-semibold text-emerald-800">
              <ShieldCheck className="h-4 w-4" />
              Verified ({result.card?.card_number})
            </div>
            <div className="mt-2 space-y-1 text-slate-800">
              <div><span className="font-medium">Student:</span> {result.student.full_name}</div>
              <div><span className="font-medium">Class:</span> {result.student.class_grade} {result.student.section}</div>
              {result.feeSummary && (
                <div><span className="font-medium">Fee Due:</span> ₹{Number(result.feeSummary.due || 0)}</div>
              )}
              {result.librarySummary && (
                <div><span className="font-medium">Active Loans:</span> {result.librarySummary.activeLoans}</div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SmartIdScannerModal;
