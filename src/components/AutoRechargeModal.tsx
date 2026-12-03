'use client';

import React, { useState } from 'react';
import {
  X,
  CreditCard,
  Zap,
  ShieldCheck,
  Check,
  IndianRupee,
  AlertCircle,
  Sparkles,
  Sliders,
  Save,
  Loader2,
} from 'lucide-react';
import { useToast } from '@/context/ToastContext';

interface AutoRechargeModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentBalance: number;
  onBalanceUpdated?: (newBalance: number) => void;
}

export const AutoRechargeModal: React.FC<AutoRechargeModalProps> = ({
  isOpen,
  onClose,
  currentBalance,
  onBalanceUpdated,
}) => {
  const { success } = useToast();
  const [balance, setBalance] = useState(currentBalance || 24500);
  const [autoRechargeEnabled, setAutoRechargeEnabled] = useState(true);
  const [rechargeThreshold, setRechargeThreshold] = useState(5000);
  const [rechargeAmount, setRechargeAmount] = useState(20000);
  const [monthlyHardLimit, setMonthlyHardLimit] = useState(75000);
  const [isSaving, setIsSaving] = useState(false);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setTimeout(() => {
      setIsSaving(false);
      success('Platform billing & auto-recharge settings updated!');
      if (onBalanceUpdated) onBalanceUpdated(balance);
      onClose();
    }, 600);
  };

  const handleQuickTopup = (amt: number) => {
    setBalance((prev) => prev + amt);
    success(`Added ₹${amt.toLocaleString('en-IN')} test credits to platform wallet!`);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 my-8">
        {/* Header */}
        <div className="px-6 py-5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#3e83f7] text-white flex items-center justify-center shadow-xs">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-sky-100 text-[#3e83f7] text-[10px] font-bold uppercase tracking-wider mb-0.5">
                OpenAI-Style Credit Engine
              </div>
              <h3 className="font-extrabold text-base text-slate-900 leading-tight">
                Billing Limits &amp; Auto-Recharge
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSave} className="p-6 space-y-5 text-xs">
          {/* Current Balance Banner */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-950 text-white flex items-center justify-between shadow-md">
            <div>
              <span className="text-[10px] font-mono text-sky-400 uppercase tracking-wider block">
                Platform Credit Balance
              </span>
              <span className="text-2xl font-black block mt-0.5 font-mono">
                ₹{balance.toLocaleString('en-IN')}
              </span>
              <span className="text-[10px] text-slate-400">Available for API, seats &amp; WhatsApp burn</span>
            </div>

            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => handleQuickTopup(10000)}
                className="px-3 py-1.5 rounded-xl bg-[#3e83f7] hover:bg-[#2563eb] text-white font-bold text-[11px] transition-all shadow-xs cursor-pointer"
              >
                + Top-Up ₹10,000
              </button>
            </div>
          </div>

          {/* Auto-Recharge Toggle */}
          <div className="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/60 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-slate-900 block">Automatic Mandate Reload</span>
                <span className="text-[11px] text-slate-500">Auto-debit via Razorpay mandate when balance is low</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoRechargeEnabled}
                  onChange={(e) => setAutoRechargeEnabled(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-10 h-5 bg-slate-300 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#3e83f7]"></div>
              </label>
            </div>

            {autoRechargeEnabled && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                <div>
                  <label className="text-[10.5px] font-bold text-slate-700 block mb-1">
                    When balance falls below
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-slate-400 font-mono">₹</span>
                    <input
                      type="number"
                      step="1000"
                      value={rechargeThreshold}
                      onChange={(e) => setRechargeThreshold(parseInt(e.target.value, 10) || 0)}
                      className="w-full pl-6 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[10.5px] font-bold text-slate-700 block mb-1">
                    Automatically bring up by
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-slate-400 font-mono">₹</span>
                    <input
                      type="number"
                      step="5000"
                      value={rechargeAmount}
                      onChange={(e) => setRechargeAmount(parseInt(e.target.value, 10) || 0)}
                      className="w-full pl-6 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-900"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Usage Spending Limits */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                Monthly Spending Guardrails
              </span>
              <span className="text-[11px] font-mono text-[#3e83f7] font-bold">
                Cap: ₹{monthlyHardLimit.toLocaleString('en-IN')}/mo
              </span>
            </div>

            <input
              type="range"
              min="20000"
              max="200000"
              step="5000"
              value={monthlyHardLimit}
              onChange={(e) => setMonthlyHardLimit(parseInt(e.target.value, 10))}
              className="w-full accent-[#3e83f7] cursor-pointer"
            />

            <div className="flex justify-between text-[10.5px] text-slate-500">
              <span>Soft Notification: ₹{Math.round(monthlyHardLimit * 0.8).toLocaleString('en-IN')} (80%)</span>
              <span>Hard Safety Cutoff: ₹{monthlyHardLimit.toLocaleString('en-IN')}</span>
            </div>
          </div>

          {/* Primary Payment Rail */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-600">
                <CreditCard className="w-4 h-4" />
              </div>
              <div>
                <span className="text-xs font-bold text-slate-900 block">Razorpay Auto-Debit Rail</span>
                <span className="text-[10px] text-slate-500 font-mono">HDFC Bank •••• 4012 (Corporate)</span>
              </div>
            </div>

            <span className="text-[10.5px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
              Active Mandate
            </span>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 rounded-xl bg-[#3e83f7] hover:bg-[#2563eb] text-white font-bold transition-all flex items-center gap-1.5 shadow-xs disabled:opacity-50 cursor-pointer"
            >
              {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>Save Billing Preferences</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
