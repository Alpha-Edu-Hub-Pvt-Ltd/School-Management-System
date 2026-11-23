'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  LifeBuoy,
  CreditCard,
  Send,
  Loader2,
  CheckCircle2,
  Clock,
  AlertCircle,
  ExternalLink,
  Users2,
  GraduationCap,
  Calendar,
  IndianRupee,
  ShieldCheck,
  Sparkles,
  ArrowRight,
  RefreshCw,
  MessageSquare,
  HelpCircle,
} from 'lucide-react';
import { useInstitution } from '@/context/InstitutionContext';
import { useToast } from '@/context/ToastContext';
import { SupportQuery } from '@/types';
import { cn } from '@/lib/utils';

export default function InstitutionSupportPage() {
  const { institution, stats, refresh } = useInstitution();
  const { success, error: toastError } = useToast();

  const [activeTab, setActiveTab] = useState<'support' | 'payment'>('support');

  // Support Tab States
  const [queries, setQueries] = useState<SupportQuery[]>([]);
  const [loadingQueries, setLoadingQueries] = useState(false);
  const [isSubmittingQuery, setIsSubmittingQuery] = useState(false);
  const [showNewQueryForm, setShowNewQueryForm] = useState(false);

  // Form State
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('Technical');
  const [priority, setPriority] = useState<'low' | 'normal' | 'high' | 'urgent'>('normal');
  const [message, setMessage] = useState('');

  // Fetch queries from DB
  const fetchQueries = async () => {
    if (!institution?.id) return;
    setLoadingQueries(true);
    try {
      const res = await fetch(`/api/institution/support?institutionId=${encodeURIComponent(institution.id)}`);
      const data = await res.json();
      if (data.success) {
        setQueries(data.tickets || []);
      }
    } catch (err) {
      console.error('Failed to fetch support queries:', err);
    } finally {
      setLoadingQueries(false);
    }
  };

  useEffect(() => {
    if (institution?.id) {
      fetchQueries();
    }
  }, [institution?.id]);

  const handleSubmitQuery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) {
      toastError('Please fill in both the subject and description.');
      return;
    }

    setIsSubmittingQuery(true);
    try {
      const res = await fetch('/api/institution/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          institution_id: institution?.id,
          institution_name: institution?.name,
          contact_email: institution?.contact_email,
          contact_phone: institution?.contact_phone,
          subject: subject.trim(),
          category,
          priority,
          message: message.trim(),
        }),
      });

      const data = await res.json();
      if (data.success) {
        success('Support query raised successfully! Ticket #' + data.ticket.ticket_number);
        setSubject('');
        setMessage('');
        setShowNewQueryForm(false);
        fetchQueries();
      } else {
        toastError(data.error || 'Failed to submit query.');
      }
    } catch (err: any) {
      toastError(err.message || 'Error communicating with support server.');
    } finally {
      setIsSubmittingQuery(false);
    }
  };

  // Billing calculation logic
  const studentCount = institution?.student_count ?? stats.studentCount ?? 0;
  const staffCount = institution?.staff_count ?? stats.staffCount ?? 0;
  const perStudentCharge = parseFloat(institution?.per_student_fee?.toString() || '0');
  const baseFee = parseFloat(institution?.base_fee?.toString() || '0');
  const calculatedBill = studentCount * perStudentCharge + baseFee;
  const monthlyFeeFallback = parseFloat(institution?.monthly_fee?.toString() || '0');
  const effectiveCharge =
    calculatedBill > 0
      ? calculatedBill
      : perStudentCharge === 0 && baseFee === 0 && monthlyFeeFallback > 0
      ? monthlyFeeFallback
      : calculatedBill;

  const nextDueDate = institution?.next_due_date
    ? new Date(institution.next_due_date).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '30 Days from Cycle';

  const isPaymentPaid =
    institution?.payment_status === 'paid' ||
    effectiveCharge === 0 ||
    (institution?.next_due_date &&
      new Date(institution.next_due_date) > new Date() &&
      institution?.payment_status !== 'overdue');

  const handleOpenPaymentGatewayInNewTab = () => {
    if (typeof window !== 'undefined') {
      window.open('/institution/payment', '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* Main Body Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-blue-700 text-[10.5px] font-mono font-bold tracking-wider uppercase mb-1.5">
            Campus Help &amp; Billing Desk
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Support &amp; Payment Operations
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Raise support tickets, check query status, and manage active headcount subscription payments for {institution?.name || 'Campus'}.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleOpenPaymentGatewayInNewTab}
            className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition-all flex items-center gap-2 shadow-xs cursor-pointer"
          >
            <CreditCard className="w-4 h-4" />
            <span>Open Payment Gateway (New Tab)</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Tab Switcher */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('support')}
          className={cn(
            'px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer',
            activeTab === 'support'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
          )}
        >
          <LifeBuoy className="w-4 h-4" />
          <span>Support &amp; Queries Desk</span>
          {queries.length > 0 && (
            <span
              className={cn(
                'px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold',
                activeTab === 'support' ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-700'
              )}
            >
              {queries.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('payment')}
          className={cn(
            'px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer',
            activeTab === 'payment'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
          )}
        >
          <CreditCard className="w-4 h-4" />
          <span>Campus Billing &amp; Invoicing</span>
          <span
            className={cn(
              'w-2 h-2 rounded-full',
              isPaymentPaid ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'
            )}
          />
        </button>
      </div>

      {/* TAB 1: SUPPORT & QUERIES */}
      {activeTab === 'support' && (
        <div className="space-y-6">
          {/* Top Info Strip */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-white border border-slate-200 shadow-2xs">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                Institutional Support Inquiries &amp; Help Desk
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                All inquiries are directly dispatched to the Super Admin platform operations desk.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowNewQueryForm(!showNewQueryForm)}
              className="px-4 py-2 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 text-xs font-bold hover:bg-blue-100 transition-colors flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{showNewQueryForm ? 'Hide Ticket Form' : 'Raise New Query'}</span>
            </button>
          </div>

          {/* Form to Raise Query */}
          {showNewQueryForm && (
            <div className="p-6 rounded-3xl bg-white border border-slate-200 shadow-sm space-y-4 animate-in fade-in duration-150">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-slate-900">Raise New Support Ticket</h3>
                  <p className="text-[11px] text-slate-500">Provide details for prompt Super Admin resolution.</p>
                </div>
              </div>

              <form onSubmit={handleSubmitQuery} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 uppercase block mb-1">
                      Query Category
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-800 font-semibold focus:outline-hidden focus:border-blue-600"
                    >
                      <option value="Technical">Technical &amp; Platform Infrastructure</option>
                      <option value="Billing & Payment">Billing, Fees &amp; Invoicing</option>
                      <option value="Academics & Timetable">Academics, Grading &amp; Timetable</option>
                      <option value="Student Admissions">Student Admissions &amp; Roll Numbers</option>
                      <option value="Staff Management">Staff Duties &amp; Payroll</option>
                      <option value="Feature Request">Feature Request</option>
                      <option value="General">General Operational Inquiry</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-600 uppercase block mb-1">
                      Priority Level
                    </label>
                    <select
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as any)}
                      className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-800 font-semibold focus:outline-hidden focus:border-blue-600"
                    >
                      <option value="low">Low (Routine Check)</option>
                      <option value="normal">Normal (Within 24 Hours)</option>
                      <option value="high">High (Priority Response)</option>
                      <option value="urgent">Urgent (Campus Blocker)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-600 uppercase block mb-1">
                    Subject / Query Title
                  </label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g., Timetable period conflict on Wednesday for Grade 10-A"
                    className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-800 font-semibold focus:outline-hidden focus:border-blue-600"
                    required
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-600 uppercase block mb-1">
                    Detailed Query Description
                  </label>
                  <textarea
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    rows={4}
                    placeholder="Provide detailed description, affected classes, or steps to reproduce..."
                    className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-slate-800 font-medium focus:outline-hidden focus:border-blue-600 resize-none"
                    required
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowNewQueryForm(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingQuery}
                    className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-all flex items-center gap-1.5 shadow-xs disabled:opacity-50 cursor-pointer"
                  >
                    {isSubmittingQuery ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Submitting to Database...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        <span>Submit Support Ticket</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Past Support Queries List */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Query History &amp; Status</h3>
                <p className="text-xs text-slate-500">Live support tickets fetched from database.</p>
              </div>

              <button
                type="button"
                onClick={fetchQueries}
                className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={cn('w-3.5 h-3.5', loadingQueries && 'animate-spin')} />
                <span>Refresh Status</span>
              </button>
            </div>

            <div className="p-5">
              {loadingQueries ? (
                <div className="py-12 text-center text-slate-400 space-y-2">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto text-blue-600" />
                  <p className="text-xs font-medium">Fetching support history from database...</p>
                </div>
              ) : queries.length === 0 ? (
                <div className="py-12 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 space-y-2">
                  <MessageSquare className="w-10 h-10 text-slate-300 mx-auto" />
                  <p className="text-xs font-bold text-slate-700">No support tickets found</p>
                  <p className="text-[11.5px] text-slate-400 max-w-sm mx-auto">
                    Click &quot;Raise New Query&quot; above to submit an operational inquiry to the Super Admin team.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {queries.map((q) => (
                    <div
                      key={q.id}
                      className="p-5 rounded-2xl border border-slate-200 bg-white hover:border-slate-300 transition-colors text-xs space-y-3 shadow-2xs"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-[11px] font-bold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-md border border-blue-200">
                            {q.ticket_number}
                          </span>
                          <span className="text-[11px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                            {q.category}
                          </span>
                          <span
                            className={cn(
                              'text-[10px] font-bold uppercase px-2 py-0.5 rounded-md',
                              q.priority === 'urgent'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : q.priority === 'high'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : 'bg-slate-100 text-slate-600'
                            )}
                          >
                            {q.priority} Priority
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {new Date(q.created_at).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>
                        </div>

                        <span
                          className={cn(
                            'px-3 py-1 rounded-full text-[11px] font-bold shrink-0 capitalize inline-flex items-center gap-1.5 self-start sm:self-auto',
                            q.status === 'resolved'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : q.status === 'in_progress'
                              ? 'bg-sky-50 text-sky-700 border border-sky-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          )}
                        >
                          {q.status === 'resolved' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          ) : q.status === 'in_progress' ? (
                            <Clock className="w-3.5 h-3.5 text-sky-600" />
                          ) : (
                            <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                          )}
                          <span>{q.status.replace('_', ' ')}</span>
                        </span>
                      </div>

                      <h4 className="font-extrabold text-sm text-slate-900">{q.subject}</h4>

                      <p className="text-slate-700 leading-relaxed bg-slate-50/70 p-3.5 rounded-xl border border-slate-100">
                        {q.message}
                      </p>

                      {q.resolution && (
                        <div className="p-3.5 rounded-xl bg-emerald-50/80 border border-emerald-200/80 space-y-1">
                          <span className="text-[10.5px] font-bold text-emerald-800 uppercase flex items-center gap-1">
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Super Admin Resolution</span>
                          </span>
                          <p className="text-emerald-950 text-xs font-semibold leading-relaxed">
                            {q.resolution}
                          </p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PAYMENT & CAMPUS BILLING */}
      {activeTab === 'payment' && (
        <div className="space-y-6">
          {/* Subscription Headcount Pricing Notice */}
          <div className="p-6 rounded-3xl bg-white border border-slate-200 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <span className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-blue-600">
                  Per-Student Billing Engine
                </span>
                <h2 className="text-lg font-black text-slate-900 mt-0.5">
                  Institutional Subscription &amp; Fee Status
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Subscription amount is calculated per enrolled student as configured in the Super Admin governance terminal.
                </p>
              </div>

              <span
                className={cn(
                  'px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 self-start sm:self-auto shadow-2xs',
                  isPaymentPaid
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-300'
                    : 'bg-amber-50 text-amber-700 border border-amber-300'
                )}
              >
                <span
                  className={cn(
                    'w-2 h-2 rounded-full',
                    isPaymentPaid ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'
                  )}
                />
                <span>{isPaymentPaid ? 'Satisfied / Good Standing' : 'Payment Due'}</span>
              </span>
            </div>

            {/* Key Headcount & Pricing Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Enrolled Students
                </span>
                <span className="text-xl font-black text-slate-900 block mt-1">
                  {studentCount.toLocaleString('en-IN')}
                </span>
                <span className="text-[10.5px] text-slate-500 font-medium">Active Roster</span>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Faculty &amp; Staff
                </span>
                <span className="text-xl font-black text-slate-900 block mt-1">
                  {staffCount.toLocaleString('en-IN')}
                </span>
                <span className="text-[10.5px] text-slate-500 font-medium">Registered Staff</span>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Charge / Student
                </span>
                <span className="text-xl font-black text-blue-600 block mt-1 font-mono">
                  ₹{perStudentCharge.toLocaleString('en-IN')}
                </span>
                <span className="text-[10.5px] text-slate-500 font-medium">Super Admin Rate</span>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Next Due Date
                </span>
                <span className="text-sm font-black text-slate-800 block mt-2 truncate">
                  {nextDueDate}
                </span>
                <span className="text-[10.5px] text-slate-500 font-medium">Active Cycle</span>
              </div>
            </div>

            {/* Ledger Calculation Breakdown */}
            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
              <div className="font-extrabold text-slate-800 flex items-center justify-between">
                <span>Fee Ledger Calculation</span>
                <span className="text-[11px] font-mono text-slate-500">Currency: INR (₹)</span>
              </div>

              <div className="space-y-2 text-slate-600">
                <div className="flex items-center justify-between">
                  <span>
                    Enrolled Students ({studentCount}) × ₹{perStudentCharge} / student
                  </span>
                  <span className="font-bold text-slate-900 font-mono">
                    ₹{(studentCount * perStudentCharge).toLocaleString('en-IN')}
                  </span>
                </div>

                {baseFee > 0 && (
                  <div className="flex items-center justify-between">
                    <span>Base Campus Infrastructure Suite</span>
                    <span className="font-bold text-slate-900 font-mono">
                      ₹{baseFee.toLocaleString('en-IN')}
                    </span>
                  </div>
                )}

                {perStudentCharge === 0 && baseFee === 0 && monthlyFeeFallback > 0 && (
                  <div className="flex items-center justify-between">
                    <span>Standard Campus Management Plan</span>
                    <span className="font-bold text-slate-900 font-mono">
                      ₹{monthlyFeeFallback.toLocaleString('en-IN')}
                    </span>
                  </div>
                )}

                <div className="border-t border-slate-200 pt-3 flex items-center justify-between text-sm font-black text-slate-900">
                  <span>Total Amount Payable</span>
                  <span className="text-xl text-blue-600 font-mono">
                    ₹{effectiveCharge.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>

            {/* Gateway Card (Opens New Tab) */}
            <div className="p-6 rounded-2xl bg-gradient-to-br from-slate-900 to-blue-950 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  <span className="text-xs font-bold text-blue-200 uppercase tracking-wider">
                    Razorpay Verified Gateway
                  </span>
                </div>
                <h3 className="font-bold text-base text-white mt-1">
                  Ready to Complete Institutional Payment?
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  Opens a clean 2-D white invoice page in a <strong>new tab</strong> to complete payment with official GST receipt.
                </p>
              </div>

              <button
                type="button"
                onClick={handleOpenPaymentGatewayInNewTab}
                className="px-6 py-3 rounded-xl bg-blue-500 hover:bg-blue-400 text-white font-bold text-xs transition-all flex items-center justify-center gap-2 shadow-lg cursor-pointer shrink-0"
              >
                <CreditCard className="w-4 h-4" />
                <span>Open Payment Gateway (New Tab)</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
