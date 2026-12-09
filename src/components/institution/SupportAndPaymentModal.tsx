'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  X,
  LifeBuoy,
  CreditCard,
  Send,
  Loader2,
  CheckCircle2,
  Clock,
  AlertCircle,
  HelpCircle,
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
  Maximize2,
} from 'lucide-react';
import { useInstitution } from '@/context/InstitutionContext';
import { useToast } from '@/context/ToastContext';
import { SupportQuery } from '@/types';
import { cn } from '@/lib/utils';

interface SupportAndPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'support' | 'payment';
}

export const SupportAndPaymentModal: React.FC<SupportAndPaymentModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'support',
}) => {
  const router = useRouter();
  const { institution, stats, refresh } = useInstitution();
  const { success, error: toastError } = useToast();

  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<'support' | 'payment'>(initialTab);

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

  useEffect(() => {
    setMounted(true);
  }, []);

  // Sync initial tab when modal opens
  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);
  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  // Fetch queries when modal opens or institution changes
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

  const fetchQueriesRef = React.useRef(fetchQueries);
  fetchQueriesRef.current = fetchQueries;

  useEffect(() => {
    if (isOpen && institution?.id) {
      fetchQueriesRef.current();
    }
  }, [isOpen, institution?.id]);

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

  if (!isOpen || !mounted) return null;

  // Billing calculation logic - strictly per student set by Super Admin
  // "if no amount is set by the institions then consider the set amount 0"
  const studentCount = institution?.student_count ?? stats.studentCount ?? 0;
  const staffCount = institution?.staff_count ?? stats.staffCount ?? 0;
  const perStudentCharge = parseFloat(institution?.per_student_fee?.toString() || '0');
  const baseFee = parseFloat(institution?.base_fee?.toString() || '0');
  const effectiveCharge = studentCount * perStudentCharge + baseFee;

  // Next due date formatted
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
    (institution?.next_due_date && new Date(institution.next_due_date) > new Date() && institution?.payment_status !== 'overdue');

  const handleOpenPaymentGateway = () => {
    onClose();
    const instId = institution?.id || '';
    if (typeof window !== 'undefined') {
      window.open(instId ? `/pay?institutionId=${encodeURIComponent(instId)}` : '/pay', '_blank');
    }
  };

  const modalContent = (
    <div className="fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-4xl w-full border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 my-8">
        {/* Top Header */}
        <div className="px-6 py-5 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-600 flex items-center justify-center text-white shadow-xs">
              {activeTab === 'support' ? <LifeBuoy className="w-5 h-5" /> : <CreditCard className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="font-semibold text-lg text-slate-900 leading-tight">
                Campus Support &amp; Payment Hub
              </h2>
              <p className="text-xs text-slate-500 font-medium">
                {institution?.name || 'Institution Workspace'} • Tenant Admin Portal
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/institution/support"
              onClick={onClose}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-blue-600 hover:border-blue-200 text-xs font-semibold transition-colors shadow-2xs"
              title="Open full page in main body"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Full Page</span>
            </Link>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="px-6 pt-4 pb-2 border-b border-slate-100 flex items-center gap-2 bg-white">
          <button
            type="button"
            onClick={() => setActiveTab('support')}
            className={cn(
              'px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer',
              activeTab === 'support'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            )}
          >
            <LifeBuoy className="w-3.5 h-3.5" />
            <span>Support &amp; Queries</span>
            {queries.length > 0 && (
              <span className={cn(
                'px-1.5 py-0.5 rounded-full text-[10px] font-mono',
                activeTab === 'support' ? 'bg-white/25 text-white' : 'bg-slate-200 text-slate-700'
              )}>
                {queries.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('payment')}
            className={cn(
              'px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer',
              activeTab === 'payment'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            )}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Campus Billing &amp; Payment</span>
            {isPaymentPaid ? (
              <span className="w-2 h-2 rounded-full bg-emerald-500" title="Satisfied" />
            ) : (
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" title="Due" />
            )}
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 max-h-[calc(85vh-160px)] overflow-y-auto space-y-6">
          {/* TAB 1: SUPPORT & QUERIES */}
          {activeTab === 'support' && (
            <div className="space-y-5">
              {/* Actions Header */}
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Support Enquiries &amp; Help Desk</h3>
                  <p className="text-xs text-slate-500">Raise operational inquiries or track resolution history.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewQueryForm(!showNewQueryForm)}
                  className="px-3.5 py-1.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 text-xs font-bold hover:bg-blue-100 transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  {showNewQueryForm ? (
                    <>
                      <X className="w-3.5 h-3.5" />
                      <span>Cancel</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Raise New Query</span>
                    </>
                  )}
                </button>
              </div>

              {/* Form to Raise New Query */}
              {showNewQueryForm && (
                <form
                  onSubmit={handleSubmitQuery}
                  className="p-5 rounded-2xl bg-blue-50/50 border border-blue-100 space-y-4 animate-in fade-in duration-150"
                >
                  <div className="font-bold text-xs text-blue-950 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                    <span>Create New Support Ticket</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-slate-600 uppercase block mb-1">
                        Category
                      </label>
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-800 focus:outline-hidden focus:border-blue-500 font-medium"
                      >
                        <option value="Technical">Technical &amp; Infrastructure</option>
                        <option value="Billing & Payment">Billing &amp; Payment Gateway</option>
                        <option value="Academics & Timetable">Academics &amp; Timetable Engine</option>
                        <option value="Student Admissions">Student Admissions &amp; Enrollment</option>
                        <option value="Staff Management">Staff &amp; Payroll Management</option>
                        <option value="Feature Request">Feature Request</option>
                        <option value="General">General Inquiry</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-slate-600 uppercase block mb-1">
                        Priority
                      </label>
                      <select
                        value={priority}
                        onChange={(e) => setPriority(e.target.value as any)}
                        className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-800 focus:outline-hidden focus:border-blue-500 font-medium"
                      >
                        <option value="low">Low (Standard SLA)</option>
                        <option value="normal">Normal (Within 24 Hours)</option>
                        <option value="high">High (Priority Attention)</option>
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
                      placeholder="e.g. Need assistance with term marksheet export"
                      className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-800 focus:outline-hidden focus:border-blue-500 font-medium"
                      required
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-600 uppercase block mb-1">
                      Detailed Message
                    </label>
                    <textarea
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      rows={3}
                      placeholder="Describe the issue, step-by-step details, or query..."
                      className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-800 focus:outline-hidden focus:border-blue-500 font-medium resize-none"
                      required
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowNewQueryForm(false)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmittingQuery}
                      className="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors flex items-center gap-1.5 shadow-xs disabled:opacity-50 cursor-pointer"
                    >
                      {isSubmittingQuery ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Submitting...</span>
                        </>
                      ) : (
                        <>
                          <Send className="w-3.5 h-3.5" />
                          <span>Submit Query</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}

              {/* Past Queries List */}
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                  <span>Query History &amp; Status</span>
                  <button
                    type="button"
                    onClick={fetchQueries}
                    className="text-blue-600 hover:text-blue-700 font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={cn('w-3 h-3', loadingQueries && 'animate-spin')} />
                    <span>Refresh</span>
                  </button>
                </div>

                {loadingQueries ? (
                  <div className="py-8 text-center text-slate-400 space-y-2">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto text-blue-600" />
                    <p className="text-xs">Fetching support tickets from database...</p>
                  </div>
                ) : queries.length === 0 ? (
                  <div className="py-8 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 space-y-2">
                    <MessageSquare className="w-8 h-8 text-slate-300 mx-auto" />
                    <p className="text-xs font-bold text-slate-600">No past support queries found</p>
                    <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                      Have a question or operational issue? Click &quot;Raise New Query&quot; above to contact super admin support.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {queries.map((q) => (
                      <div
                        key={q.id}
                        className="p-4 rounded-2xl border border-slate-200/80 bg-white hover:border-slate-300 transition-colors text-xs space-y-2 shadow-2xs"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 mb-1 flex-wrap">
                              <span className="font-mono text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                                {q.ticket_number}
                              </span>
                              <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                                {q.category}
                              </span>
                              <span className="text-[10px] text-slate-400 font-medium">
                                {new Date(q.created_at).toLocaleDateString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                })}
                              </span>
                            </div>
                            <h4 className="font-bold text-slate-900 leading-snug">{q.subject}</h4>
                          </div>

                          <span
                            className={cn(
                              'px-2.5 py-1 rounded-full text-[10.5px] font-bold shrink-0 capitalize inline-flex items-center gap-1',
                              q.status === 'resolved'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : q.status === 'in_progress'
                                ? 'bg-sky-50 text-sky-700 border border-sky-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            )}
                          >
                            {q.status === 'resolved' ? (
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            ) : q.status === 'in_progress' ? (
                              <Clock className="w-3 h-3 text-sky-600" />
                            ) : (
                              <AlertCircle className="w-3 h-3 text-amber-600" />
                            )}
                            <span>{q.status.replace('_', ' ')}</span>
                          </span>
                        </div>

                        <p className="text-slate-600 text-[11.5px] leading-relaxed bg-slate-50/70 p-2.5 rounded-xl border border-slate-100">
                          {q.message}
                        </p>

                        {q.resolution && (
                          <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-100 space-y-1">
                            <span className="text-[10px] font-bold text-emerald-800 uppercase flex items-center gap-1">
                              <ShieldCheck className="w-3 h-3" />
                              <span>Super Admin Resolution</span>
                            </span>
                            <p className="text-emerald-900 text-[11.5px] font-medium leading-relaxed">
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
          )}

          {/* TAB 2: PAYMENT & CAMPUS BILLING */}
          {activeTab === 'payment' && (
            <div className="space-y-5">
              {/* Overview Notice */}
              <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200/80 flex items-center justify-between">
                <div>
                  <span className="text-[10.5px] font-mono font-bold uppercase text-blue-700">
                    Institutional Subscription Model
                  </span>
                  <h3 className="text-sm font-semibold text-blue-950 mt-0.5">
                    Per-Student Active Headcount Billing
                  </h3>
                  <p className="text-xs text-blue-700 mt-0.5">
                    Charged on active student headcount configured from Super Admin governance console.
                  </p>
                </div>
                <div className="text-right">
                  <span className={cn(
                    'px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs',
                    isPaymentPaid
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                      : 'bg-amber-100 text-amber-800 border border-amber-300'
                  )}>
                    <span className={cn('w-2 h-2 rounded-full', isPaymentPaid ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse')} />
                    <span>{isPaymentPaid ? 'Satisfied / Paid' : 'Payment Due'}</span>
                  </span>
                </div>
              </div>

              {/* Institution Key Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Total Students
                  </span>
                  <span className="text-lg font-semibold text-slate-900 block mt-1">
                    {studentCount.toLocaleString('en-IN')}
                  </span>
                  <span className="text-[10px] text-slate-500 font-medium">Enrolled Roster</span>
                </div>

                <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Total Faculty
                  </span>
                  <span className="text-lg font-semibold text-slate-900 block mt-1">
                    {staffCount.toLocaleString('en-IN')}
                  </span>
                  <span className="text-[10px] text-slate-500 font-medium">Active Staff</span>
                </div>

                <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Charge / Student
                  </span>
                  <span className="text-lg font-semibold text-blue-600 block mt-1">
                    ₹{perStudentCharge.toLocaleString('en-IN')}
                  </span>
                  <span className="text-[10px] text-slate-500 font-medium">Set by Super Admin</span>
                </div>

                <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Next Due Date
                  </span>
                  <span className="text-xs font-semibold text-slate-800 block mt-2.5 truncate">
                    {nextDueDate}
                  </span>
                  <span className="text-[10px] text-slate-500 font-medium">Active Cycle</span>
                </div>
              </div>

              {/* Cost Calculation Breakdown */}
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-2.5 text-xs">
                <div className="font-bold text-slate-800 flex items-center justify-between">
                  <span>Billing Ledger Calculation</span>
                  <span className="text-[11px] text-slate-500 font-mono">Currency: INR (₹)</span>
                </div>

                <div className="space-y-1.5 pt-1 text-slate-600">
                  <div className="flex items-center justify-between">
                    <span>
                      Active Students ({studentCount}) × ₹{perStudentCharge} / student
                    </span>
                    <span className="font-semibold text-slate-900 font-mono">
                      ₹{(studentCount * perStudentCharge).toLocaleString('en-IN')}
                    </span>
                  </div>

                  {baseFee > 0 && (
                    <div className="flex items-center justify-between">
                      <span>Base Campus Infrastructure Platform Fee</span>
                      <span className="font-semibold text-slate-900 font-mono">
                        ₹{baseFee.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}

                  <div className="border-t border-slate-200 pt-2 flex items-center justify-between text-sm font-semibold text-slate-900">
                    <span>Total Calculated Charge</span>
                    <span className="text-base text-blue-600 font-mono">
                      ₹{effectiveCharge.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Gateway Action Box */}
              <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-900 to-blue-950 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    <span className="text-xs font-bold text-blue-200 uppercase tracking-wider">
                      Razorpay Live Verified Gateway
                    </span>
                  </div>
                  <h4 className="font-bold text-sm text-white mt-1">
                    Ready to complete or view full invoice?
                  </h4>
                  <p className="text-xs text-slate-300">
                    Redirects to clean 2-D payment invoice with official receipt generation.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleOpenPaymentGateway}
                  className="px-5 py-2.5 rounded-xl bg-blue-500 hover:bg-blue-400 text-white font-bold text-xs transition-all flex items-center justify-center gap-2 shadow-lg cursor-pointer shrink-0"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Open Payment Gateway</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-1.5 font-medium">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Alpha Edu Hub Secure Tenant Operations</span>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/institution/support"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white font-bold text-slate-700 hover:text-blue-600 hover:bg-slate-50 transition-colors"
            >
              Open Full Workspace View
            </Link>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-xl bg-slate-900 text-white font-bold hover:bg-slate-800 transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : null;
};
