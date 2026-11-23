'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  X,
  AlertTriangle,
  CreditCard,
  ArrowRight,
  Calendar,
  IndianRupee,
  ShieldAlert,
  Clock,
} from 'lucide-react';
import { useInstitution } from '@/context/InstitutionContext';

export const PaymentDueReminderModal: React.FC = () => {
  const router = useRouter();
  const { institution, stats } = useInstitution();
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!institution) return;

    const studentCount = institution.student_count ?? stats.studentCount ?? 0;
    const perStudentCharge = parseFloat(institution.per_student_fee?.toString() || '0');
    const baseFee = parseFloat(institution.base_fee?.toString() || '0');
    const monthlyFallback = parseFloat(institution.monthly_fee?.toString() || '0');
    const totalCharge = studentCount * perStudentCharge + baseFee > 0
      ? studentCount * perStudentCharge + baseFee
      : perStudentCharge === 0 && baseFee === 0 && monthlyFallback > 0
      ? monthlyFallback
      : studentCount * perStudentCharge + baseFee;

    // Only remind if there is an amount to pay
    if (totalCharge <= 0) return;

    const isExplicitlyOverdueOrPending =
      institution.payment_status === 'overdue' ||
      institution.payment_status === 'pending';

    const hasDueDatePassed =
      institution.next_due_date &&
      new Date(institution.next_due_date).getTime() < Date.now();

    // If payment status is not 'paid', and due date has passed or status is pending/overdue:
    if (institution.payment_status !== 'paid' && (hasDueDatePassed || isExplicitlyOverdueOrPending)) {
      setIsOpen(true);
    }
  }, [institution, stats]);

  if (!isOpen || !institution) return null;

  const studentCount = institution.student_count ?? stats.studentCount ?? 0;
  const perStudentCharge = parseFloat(institution.per_student_fee?.toString() || '0');
  const baseFee = parseFloat(institution.base_fee?.toString() || '0');
  const monthlyFallback = parseFloat(institution.monthly_fee?.toString() || '0');
  const totalDue = studentCount * perStudentCharge + baseFee > 0
    ? studentCount * perStudentCharge + baseFee
    : perStudentCharge === 0 && baseFee === 0 && monthlyFallback > 0
    ? monthlyFallback
    : studentCount * perStudentCharge + baseFee;

  const dueDateFormatted = institution.next_due_date
    ? new Date(institution.next_due_date).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : 'Immediate';

  const handleGoToPayment = () => {
    setIsOpen(false);
    if (typeof window !== 'undefined') {
      window.open('/institution/payment', '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div className="absolute inset-0 z-40 bg-slate-950/40 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl max-w-md w-full border border-amber-200 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Top Header with prominent Cross Button */}
        <div className="px-6 py-4 bg-amber-50/80 border-b border-amber-200/80 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-700">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm text-slate-900 leading-tight">
                Subscription Due Reminder
              </h3>
              <span className="text-[11px] text-amber-800 font-medium">
                {institution.name}
              </span>
            </div>
          </div>

          {/* Prominent Cross Button */}
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label="Close reminder and continue"
            title="Dismiss and continue to dashboard"
            className="w-8 h-8 rounded-full bg-white border border-slate-200 hover:border-slate-300 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors shadow-2xs cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-4 text-xs">
          <p className="text-slate-600 leading-relaxed">
            Your institutional subscription fee is currently pending. You can continue using all campus features smoothly; please settle the outstanding balance at your earliest convenience to keep services uninterrupted.
          </p>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Student Headcount:</span>
              <span className="font-bold text-slate-800 font-mono">{studentCount} Students</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Rate per Student:</span>
              <span className="font-bold text-slate-800 font-mono">₹{perStudentCharge}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Due Date:</span>
              <span className="font-bold text-rose-600 font-mono flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {dueDateFormatted}
              </span>
            </div>
            <div className="border-t border-slate-200 pt-2 flex items-center justify-between font-bold">
              <span className="text-slate-900 text-sm">Amount Due:</span>
              <span className="text-base text-rose-600 font-mono">
                ₹{totalDue.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-2 pt-2">
            <button
              type="button"
              onClick={handleGoToPayment}
              className="flex-1 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition-colors flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
            >
              <CreditCard className="w-4 h-4" />
              <span>Proceed to Payment</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="py-2.5 px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-xs transition-colors cursor-pointer text-center"
            >
              Continue to Dashboard
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
