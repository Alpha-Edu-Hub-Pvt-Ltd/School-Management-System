'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  LifeBuoy,
  Send,
  Loader2,
  CheckCircle2,
  Clock,
  AlertCircle,
  ShieldCheck,
  Sparkles,
  RefreshCw,
  MessageSquare,
  Receipt,
  Search,
  Filter,
} from 'lucide-react';
import { useInstitution } from '@/context/InstitutionContext';
import { useToast } from '@/context/ToastContext';
import { SupportQuery } from '@/types';
import { cn } from '@/lib/utils';

export default function InstitutionSupportPage() {
  const { institution, refresh } = useInstitution();
  const { success, error: toastError } = useToast();

  // Support Tab States
  const [queries, setQueries] = useState<SupportQuery[]>([]);
  const [loadingQueries, setLoadingQueries] = useState(false);
  const [isSubmittingQuery, setIsSubmittingQuery] = useState(false);
  const [showNewQueryForm, setShowNewQueryForm] = useState(false);

  // Search & Filter
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'in_progress' | 'resolved'>('all');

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

  const filteredQueries = queries.filter((q) => {
    const matchesSearch =
      q.subject?.toLowerCase().includes(search.toLowerCase()) ||
      q.ticket_number?.toLowerCase().includes(search.toLowerCase()) ||
      q.category?.toLowerCase().includes(search.toLowerCase()) ||
      q.message?.toLowerCase().includes(search.toLowerCase());

    if (!matchesSearch) return false;
    if (statusFilter === 'open') return q.status.toLowerCase() === 'open';
    if (statusFilter === 'in_progress') return q.status.toLowerCase() === 'in_progress';
    if (statusFilter === 'resolved') return q.status.toLowerCase() === 'resolved';
    return true;
  });

  return (
    <div className="space-y-6">
      {/* 1. TOP BREADCRUMB & CONTEXT HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-sky-100">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 mb-1">
            <span className="text-slate-600">Campus Operations &amp; Finance</span>
            <span className="text-slate-300 font-mono">/</span>
            <span className="text-[#185adb] font-bold">Support &amp; Queries</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2.5">
            <span>Support &amp; Queries Desk</span>
            <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-mono font-bold uppercase bg-sky-50 text-[#185adb] border border-sky-200">
              SLA DESK
            </span>
          </h1>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2.5">
          <Link
            href="/institution/billing"
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200/90 rounded-xl shadow-2xs hover:bg-slate-50 transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Receipt className="w-3.5 h-3.5 text-slate-500" />
            <span>Campus Billing</span>
          </Link>

          <button
            type="button"
            onClick={fetchQueries}
            title="Refresh Tickets"
            className="p-2.5 text-xs font-semibold text-slate-600 bg-white border border-slate-200/90 rounded-xl shadow-2xs hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <RefreshCw className={cn('w-4 h-4 text-slate-500', loadingQueries && 'animate-spin')} />
          </button>

          <button
            type="button"
            onClick={() => setShowNewQueryForm(!showNewQueryForm)}
            className="px-4 py-2 text-xs font-bold text-white bg-[#185adb] hover:bg-[#1344a8] rounded-xl shadow-xs shadow-sky-500/20 transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{showNewQueryForm ? 'Close Form' : 'Raise New Ticket'}</span>
          </button>
        </div>
      </div>

      {/* 2. SLA GUARANTEE BANNER */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-sky-50/80 via-white to-blue-50/40 border border-sky-200/80 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-sky-100 text-[#185adb] flex items-center justify-center font-bold shrink-0">
            <LifeBuoy className="w-4 h-4 text-[#185adb]" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-slate-900">
              Direct Super Admin Governance SLA Desk
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Urgent inquiries receive a first response within 2 hours. Routine tickets are addressed same-day.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          <span>Super Admin Operations Online</span>
        </div>
      </div>

      {/* 3. FORM TO RAISE TICKET */}
      {showNewQueryForm && (
        <div className="p-6 rounded-3xl bg-white border border-sky-100 shadow-[0_4px_20px_rgba(24,90,219,0.05)] space-y-4 animate-in fade-in duration-150">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <div className="w-8 h-8 rounded-xl bg-sky-50 text-[#185adb] flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm text-slate-900">Submit New Support Query</h3>
              <p className="text-[11px] text-slate-500">Provide details for prompt Super Admin resolution.</p>
            </div>
          </div>

          <form onSubmit={handleSubmitQuery} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-[11px] font-bold text-slate-600 uppercase block mb-1">
                  Query Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#185adb] transition-colors"
                >
                  <option value="Technical">Technical &amp; Bugs</option>
                  <option value="Billing & Invoicing">Campus Billing &amp; Invoicing</option>
                  <option value="Student Admissions">Student Admissions &amp; Enrollment</option>
                  <option value="Faculty & Staff">Faculty Onboarding &amp; Roles</option>
                  <option value="Infrastructure">Infrastructure &amp; Rooms</option>
                  <option value="Timetable">Timetable &amp; Schedules</option>
                  <option value="Feature Request">Platform Feature Request</option>
                  <option value="Other">Other Operational Inquiries</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-600 uppercase block mb-1">
                  Urgency Level
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as any)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#185adb] transition-colors"
                >
                  <option value="low">Low (General Query)</option>
                  <option value="normal">Normal (Routine)</option>
                  <option value="high">High (Impacting Operations)</option>
                  <option value="urgent">Urgent (Critical Blockage)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-600 uppercase block mb-1">
                Subject Line *
              </label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief summary of your question or issue"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#185adb] transition-colors font-medium"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-600 uppercase block mb-1">
                Detailed Description &amp; Context *
              </label>
              <textarea
                required
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe the issue, steps to reproduce, or administrative request..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#185adb] transition-colors"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowNewQueryForm(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-xs font-semibold hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmittingQuery}
                className="px-5 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isSubmittingQuery ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Transmitting Ticket...</span>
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
        </div>
      )}

      {/* 4. TICKETS & INQUIRIES LEDGER */}
      <div className="bg-white rounded-3xl border border-sky-100 shadow-[0_4px_20px_rgba(24,90,219,0.05)] overflow-hidden">
        {/* Table Toolbar */}
        <div className="p-5 border-b border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#185adb]" />
              <span>Institutional Support History</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-sky-100 text-[#185adb]">
                {filteredQueries.length} Ticket{filteredQueries.length > 1 ? 's' : ''}
              </span>
            </h3>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search ticket #, subject..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8.5 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#185adb]/20"
              />
            </div>

            <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-0.5">
              {(['all', 'open', 'in_progress', 'resolved'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={cn(
                    'px-2.5 py-1 text-[11px] font-semibold rounded-lg capitalize transition-colors cursor-pointer',
                    statusFilter === st ? 'bg-[#185adb] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  )}
                >
                  {st.replace('_', ' ')}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Ledger Content */}
        <div className="p-5">
          {loadingQueries ? (
            <div className="py-12 text-center text-slate-400 space-y-2">
              <Loader2 className="w-6 h-6 animate-spin mx-auto text-[#185adb]" />
              <p className="text-xs font-medium">Fetching support tickets from database...</p>
            </div>
          ) : filteredQueries.length === 0 ? (
            <div className="py-12 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 space-y-2">
              <MessageSquare className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-xs font-bold text-slate-700">No support tickets found</p>
              <p className="text-[11.5px] text-slate-400 max-w-sm mx-auto">
                Click &quot;Raise New Ticket&quot; above to submit an inquiry to the Super Admin team.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredQueries.map((q) => (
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
  );
}
