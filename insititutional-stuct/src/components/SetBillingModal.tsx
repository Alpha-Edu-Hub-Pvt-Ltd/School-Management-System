'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  CreditCard,
  IndianRupee,
  Calendar,
  Save,
  Loader2,
  Users,
  GraduationCap,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Receipt,
  Sparkles,
} from 'lucide-react';
import { Institution } from '@/types';
import { useToast } from '@/context/ToastContext';

interface SetBillingModalProps {
  institution: Institution | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdated: () => void;
}

export const SetBillingModal: React.FC<SetBillingModalProps> = ({
  institution,
  isOpen,
  onClose,
  onUpdated,
}) => {
  const { success, error: toastError } = useToast();

  const [perStudentFee, setPerStudentFee] = useState<number>(0);
  const [baseFee, setBaseFee] = useState<number>(0);
  const [paymentStatus, setPaymentStatus] = useState<'paid' | 'pending' | 'overdue'>('paid');
  const [nextDueDate, setNextDueDate] = useState<string>('');
  const [billingCycle, setBillingCycle] = useState<string>('monthly');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (institution) {
      setPerStudentFee(parseFloat(institution.per_student_fee?.toString() || '0'));
      setBaseFee(parseFloat(institution.base_fee?.toString() || '0'));
      setPaymentStatus((institution.payment_status as any) || 'paid');
      setBillingCycle(institution.billing_cycle || 'monthly');

      if (institution.next_due_date) {
        const d = new Date(institution.next_due_date);
        setNextDueDate(d.toISOString().split('T')[0]);
      } else {
        const d = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
        setNextDueDate(d.toISOString().split('T')[0]);
      }
    }
  }, [institution]);

  if (!isOpen || !institution) return null;

  const studentCount = institution.student_count || 0;
  const staffCount = institution.staff_count || 0;
  const calculatedTotal = studentCount * perStudentFee + baseFee;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);

    try {
      const res = await fetch(`/api/institutions/${institution.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          per_student_fee: perStudentFee,
          base_fee: baseFee,
          monthly_fee: calculatedTotal,
          payment_status: paymentStatus,
          next_due_date: nextDueDate,
          billing_cycle: billingCycle,
        }),
      });

      const data = await res.json();
      if (data.success) {
        success(`Billing configuration updated for ${institution.name}`);
        // Dispatch global refresh event
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('platform-data-changed'));
        }
        onUpdated();
        onClose();
      } else {
        toastError(data.error || 'Failed to update billing details');
      }
    } catch (err: any) {
      toastError(err.message || 'Error updating billing settings');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Modal Header */}
        <div className="px-6 py-5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-600 flex items-center justify-center text-white shadow-xs">
              <IndianRupee className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-slate-900 leading-tight">
                Configure Institutional Charges
              </h3>
              <p className="text-xs text-slate-500 font-medium truncate max-w-[280px]">
                {institution.name} • Per-Student Billing Suite
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-400 hover:text-slate-700 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSave} className="p-6 space-y-4 text-xs">
          {/* Quick Headcount Snapshot */}
          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">
                Active Enrolled Students
              </span>
              <span className="text-base font-black text-slate-900 block mt-0.5">
                {studentCount.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">
                Active Faculty &amp; Staff
              </span>
              <span className="text-base font-black text-slate-900 block mt-0.5">
                {staffCount.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          {/* Pricing Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                Charge Per Student (₹ / month)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-slate-400 font-mono text-xs">₹</span>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={perStudentFee}
                  onChange={(e) => setPerStudentFee(parseFloat(e.target.value) || 0)}
                  placeholder="e.g. 50"
                  className="w-full text-xs bg-white border border-slate-200 rounded-xl pl-7 pr-3 py-2 text-slate-900 font-semibold focus:outline-hidden focus:border-indigo-600"
                  required
                />
              </div>
              <span className="text-[10px] text-slate-400 mt-1 block">
                Direct monthly charge billed per active enrolled student.
              </span>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                Base Platform Fee (₹ / month)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-slate-400 font-mono text-xs">₹</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={baseFee}
                  onChange={(e) => setBaseFee(parseFloat(e.target.value) || 0)}
                  placeholder="e.g. 0"
                  className="w-full text-xs bg-white border border-slate-200 rounded-xl pl-7 pr-3 py-2 text-slate-900 font-semibold focus:outline-hidden focus:border-indigo-600"
                />
              </div>
              <span className="text-[10px] text-slate-400 mt-1 block">
                Fixed monthly infrastructure base fee (optional).
              </span>
            </div>
          </div>

          {/* Due Date & Payment Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                Next Payment Due Date
              </label>
              <input
                type="date"
                value={nextDueDate}
                onChange={(e) => setNextDueDate(e.target.value)}
                className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-semibold focus:outline-hidden focus:border-indigo-600"
                required
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                Tenant Payment Status
              </label>
              <select
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as any)}
                className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-semibold focus:outline-hidden focus:border-indigo-600"
              >
                <option value="paid">Paid • In Good Standing</option>
                <option value="pending">Pending • Reminder Active</option>
                <option value="overdue">Overdue • Urgent Notice</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
              Billing Cycle
            </label>
            <select
              value={billingCycle}
              onChange={(e) => setBillingCycle(e.target.value)}
              className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-semibold focus:outline-hidden focus:border-indigo-600"
            >
              <option value="monthly">Monthly Cycle</option>
              <option value="quarterly">Quarterly (3 Months)</option>
              <option value="annual">Annual (12 Months)</option>
            </select>
          </div>

          {/* Real-time Calculated Total Preview */}
          <div className="p-4 rounded-2xl bg-indigo-50/60 border border-indigo-100 space-y-2">
            <div className="flex items-center justify-between text-indigo-950 font-bold">
              <span>Calculated Billing Total</span>
              <span className="font-mono text-sm text-indigo-700">
                ₹{calculatedTotal.toLocaleString('en-IN')} / cycle
              </span>
            </div>
            <p className="text-[11px] text-indigo-800 leading-relaxed">
              Calculation: ({studentCount} students × ₹{perStudentFee}) + ₹{baseFee} base ={' '}
              <span className="font-bold">₹{calculatedTotal.toLocaleString('en-IN')}</span>. This amount will be charged when the institution admin proceeds to payment.
            </p>
          </div>

          {/* Modal Actions */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold hover:bg-slate-100 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold transition-colors flex items-center gap-1.5 shadow-xs disabled:opacity-50 cursor-pointer"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving Changes...</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Pricing &amp; Billing</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
