'use client';

import React, { useState, useEffect } from 'react';
import {
  FileCheck2,
  CheckCircle,
  XCircle,
  MapPin,
  Users,
  Mail,
  Phone,
  Clock,
  Plus,
  Loader2,
  ShieldCheck,
  Building2,
  CalendarDays,
  Video,
  ExternalLink,
  CalendarCheck,
  Sparkles,
  ArrowRight,
  Filter,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  Zap
} from 'lucide-react';
import { useToast } from '@/context/ToastContext';

interface OnboardingViewProps {
  onAddInstitution: () => void;
  onRefreshDashboard: () => void;
  onSelectForProvisioning?: (data: any) => void;
}

export const OnboardingView: React.FC<OnboardingViewProps> = ({
  onAddInstitution,
  onRefreshDashboard,
  onSelectForProvisioning,
}) => {
  const { success, error: toastError } = useToast();
  const [activeSubTab, setActiveSubTab] = useState<'applications' | 'meetings' | 'leads'>('applications');

  const [pendingList, setPendingList] = useState<any[]>([]);
  const [meetingsList, setMeetingsList] = useState<any[]>([]);
  const [leadsList, setLeadsList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [approvedModalData, setApprovedModalData] = useState<{
    institution: any;
    email: string;
    password?: string;
    emailSent: boolean;
    emailMessage?: string;
  } | null>(null);
  const [copiedPassword, setCopiedPassword] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [onboardRes, contactRes] = await Promise.all([
        fetch('/api/onboarding'),
        fetch('/api/contact').catch(() => null),
      ]);
      const data = await onboardRes.json();
      if (data.success) {
        setPendingList(data.pending || []);
        setMeetingsList(data.meetings || []);
      }
      if (contactRes && contactRes.ok) {
        const contactData = await contactRes.json();
        if (contactData.success) {
          setLeadsList(contactData.inquiries || []);
        }
      }
    } catch (err) {
      console.error('Failed to fetch onboarding data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleLeadStatusUpdate = async (leadId: string, status: 'new' | 'in_review' | 'contacted' | 'closed') => {
    setProcessingId(leadId);
    try {
      const res = await fetch('/api/contact', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: leadId, status }),
      });
      const data = await res.json();
      if (data.success && data.inquiry) {
        setLeadsList((prev) => prev.map((l) => (l.id === leadId ? data.inquiry : l)));
        success(`Lead marked as ${status.replace('_', ' ')}.`);
      } else {
        toastError(data.error || 'Failed to update lead status');
      }
    } catch (err: any) {
      toastError(err.message || 'Error updating website contact lead');
    } finally {
      setProcessingId(null);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Handle Approve / Reject for applications
  const handleApplicationAction = async (institutionId: string, action: 'approve' | 'reject') => {
    setProcessingId(institutionId);
    try {
      const res = await fetch('/api/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ institution_id: institutionId, action }),
      });
      const data = await res.json();
      if (data.success) {
        setPendingList((prev) => prev.filter((item) => item.id !== institutionId));
        if (action === 'approve') {
          const emailSent = Boolean(data.emailStatus?.success);
          setApprovedModalData({
            institution: data.institution,
            email: data.adminEmail || data.institution?.contact_email,
            password: data.temporaryPassword,
            emailSent,
            emailMessage: data.emailStatus?.message || (!emailSent ? 'Email delivery pending' : 'Delivered'),
          });
          if (emailSent) {
            success('Institution approved & credentials dispatched to campus admin!');
          } else {
            toastError('Institution activated! Note: Email delivery pending. Please copy credentials below.');
          }
        } else {
          success('Institution application declined.');
        }
        onRefreshDashboard();
      } else {
        toastError(data.error || 'Failed to update application');
      }
    } catch (err: any) {
      console.error(err);
      toastError(err.message || 'Error processing application action');
    } finally {
      setProcessingId(null);
    }
  };

  const handleLaunchApprovedInstitution = (instId: string) => {
    if (typeof document !== 'undefined') {
      document.cookie = `alpha_active_institution_id=${instId}; path=/; max-age=2592000; SameSite=Lax`;
    }
    window.location.href = `/institution?institutionId=${instId}`;
  };

  // Handle Complete / Cancel for scheduled meetings
  const handleMeetingAction = async (meetingId: string, action: 'complete_meeting' | 'cancel_meeting') => {
    setProcessingId(meetingId);
    try {
      const res = await fetch('/api/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ meeting_id: meetingId, action }),
      });
      const data = await res.json();
      if (data.success) {
        setMeetingsList((prev) =>
          prev.map((m) =>
            m.id === meetingId
              ? { ...m, status: action === 'complete_meeting' ? 'completed' : 'cancelled' }
              : m
          )
        );
        success(
          action === 'complete_meeting'
            ? 'Consultation marked as completed!'
            : 'Meeting marked as cancelled.'
        );
        onRefreshDashboard();
      } else {
        toastError(data.error || 'Failed to update meeting status');
      }
    } catch (err: any) {
      console.error(err);
      toastError(err.message || 'Error updating meeting status');
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* ── KPI METRICS STRIP ── */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-4 border border-slate-200/80 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-slate-400 block uppercase tracking-wider">
              Pending Applications
            </span>
            <span className="text-2xl font-black text-slate-900 block mt-1">{pendingList.length}</span>
            <span className={`text-[11px] font-medium mt-0.5 block ${pendingList.length > 0 ? 'text-amber-600 font-bold' : 'text-slate-500'}`}>
              {pendingList.length > 0 ? 'Action required' : 'Queue cleared'}
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-100/80 shrink-0">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-4 border border-slate-200/80 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-slate-400 block uppercase tracking-wider">
              Consultations
            </span>
            <span className="text-2xl font-black text-slate-900 block mt-1">
              {meetingsList.filter((m) => m.status === 'scheduled').length}
            </span>
            <span className="text-[11px] text-[#3e83f7] font-medium mt-0.5 block">
              Google Meet sessions
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-sky-50 text-[#3e83f7] flex items-center justify-center border border-sky-100/80 shrink-0">
            <Video className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-4 border border-slate-200/80 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-slate-400 block uppercase tracking-wider">
              Provisioning SLA
            </span>
            <span className="text-2xl font-black text-slate-900 block mt-1">&lt; 2 hrs</span>
            <span className="text-[11px] text-emerald-600 font-medium mt-0.5 block">
              Automated sharding
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100/80 shrink-0">
            <Zap className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-4 border border-slate-200/80 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-slate-400 block uppercase tracking-wider">
              Open Website Leads
            </span>
            <span className="text-2xl font-black text-slate-900 block mt-1">
              {leadsList.filter((l) => l.status !== 'closed').length}
            </span>
            <span className="text-[11px] text-slate-500 font-medium mt-0.5 block">
              {leadsList.length} total inquiries
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100/80 shrink-0">
            <Mail className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* ── ALIGNED TOOLBAR: DUAL TABS + PROVISION BUTTON ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Sub-Tabs */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-100/90 rounded-xl border border-slate-200/80 shadow-2xs">
          <button
            type="button"
            onClick={() => setActiveSubTab('applications')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeSubTab === 'applications'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileCheck2 className="w-3.5 h-3.5 text-[#3e83f7]" />
            <span>Direct Applications</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                activeSubTab === 'applications' ? 'bg-sky-100 text-[#3e83f7]' : 'bg-slate-200 text-slate-700'
              }`}
            >
              {pendingList.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('meetings')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeSubTab === 'meetings'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5 text-[#3e83f7]" />
            <span>Consultations &amp; Demos</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                activeSubTab === 'meetings' ? 'bg-sky-100 text-[#3e83f7]' : 'bg-slate-200 text-slate-700'
              }`}
            >
              {meetingsList.filter((m) => m.status === 'scheduled').length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('leads')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeSubTab === 'leads'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Mail className="w-3.5 h-3.5 text-[#3e83f7]" />
            <span>Website Contact Leads</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                activeSubTab === 'leads' ? 'bg-sky-100 text-[#3e83f7]' : 'bg-slate-200 text-slate-700'
              }`}
            >
              {leadsList.filter((l) => l.status !== 'closed').length}
            </span>
          </button>
        </div>

        {/* Provision Institution Button placed cleanly next to the toggle */}
        <button
          type="button"
          onClick={onAddInstitution}
          className="px-4 py-2 text-xs font-bold text-white bg-[#3e83f7] hover:bg-[#2563eb] rounded-xl shadow-xs hover:shadow-md transition-all flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Provision Institution</span>
        </button>
      </div>

      {/* ── TAB CONTENT ── */}
      <div className="bg-white/85 backdrop-blur-sm rounded-2xl border border-slate-200/70 shadow-2xs overflow-hidden p-6">
        {loading ? (
          <div className="py-20 text-center text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin mx-auto text-[#3e83f7] mb-2" />
            <p className="text-xs font-semibold">Synchronizing onboarding pipeline...</p>
          </div>
        ) : activeSubTab === 'applications' ? (
          /* ──────── TAB 1: DIRECT APPLICATIONS ──────── */
          <div>
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-5">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Direct Registrations
                </h3>
                <p className="text-xs text-slate-400">
                  Self-onboarding applications received via the public portal
                </p>
              </div>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200/60">
                {pendingList.length} waiting
              </span>
            </div>

            {pendingList.length === 0 ? (
              <div className="py-14 text-center max-w-sm mx-auto space-y-2.5">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-2xs">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <h4 className="text-sm font-bold text-slate-900">No Pending Applications</h4>
                <p className="text-xs text-slate-500 leading-relaxed">
                  All direct registrations have been verified. New school signups will appear here for 1-click provisioning.
                </p>
                <button
                  type="button"
                  onClick={onAddInstitution}
                  className="mt-2 px-3.5 py-2 text-xs font-bold text-[#3e83f7] bg-sky-50 hover:bg-sky-100 rounded-xl border border-sky-100 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Provision Campus Directly</span>
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {pendingList.map((inst) => {
                  let parsedNotes: any = {};
                  try {
                    if (inst.notes) parsedNotes = JSON.parse(inst.notes);
                  } catch {}

                  return (
                    <div
                      key={inst.id}
                      className="p-5 rounded-2xl border border-slate-200/90 hover:border-sky-300 bg-slate-50/50 hover:bg-white transition-all shadow-2xs hover:shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-5"
                    >
                      <div className="space-y-2.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-base font-extrabold text-slate-900 tracking-tight">
                            {inst.name}
                          </h4>
                          <span className="px-2.5 py-0.5 text-[10px] font-mono font-bold rounded-full bg-sky-50 text-[#3e83f7] uppercase border border-sky-100">
                            {inst.plan_id || 'professional'}
                          </span>
                          <span className="px-2.5 py-0.5 text-[10px] font-semibold rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                            Awaiting Super Admin Decision
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-y-1.5 gap-x-5 text-xs text-slate-500">
                          <span className="flex items-center gap-1.5 font-medium text-slate-700">
                            <MapPin className="w-3.5 h-3.5 text-slate-400" />
                            {inst.location} ({inst.city || inst.state})
                          </span>
                          <span className="flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5 text-slate-400" />
                            ~{inst.max_student_capacity || 1000} Students &bull; {inst.max_staff_capacity || 80} Faculty
                          </span>
                          <span className="flex items-center gap-1.5">
                            <Mail className="w-3.5 h-3.5 text-slate-400" />
                            {inst.contact_email}
                          </span>
                          <span className="flex items-center gap-1.5">
                            <Phone className="w-3.5 h-3.5 text-slate-400" />
                            {inst.contact_phone}
                          </span>
                          {parsedNotes.admin_name && (
                            <span className="text-slate-600 font-semibold">
                              Admin: {parsedNotes.admin_name}
                            </span>
                          )}
                        </div>

                        {inst.domain && (
                          <div className="text-[11px] font-mono text-[#3e83f7] bg-sky-50/60 px-2.5 py-1 rounded-md w-fit border border-sky-100/60">
                            Domain reserved: {inst.domain}
                          </div>
                        )}
                      </div>

                      {/* Action Buttons */}
                      <div className="flex items-center gap-2 flex-shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-200">
                        <button
                          type="button"
                          disabled={processingId === inst.id}
                          onClick={() => handleApplicationAction(inst.id, 'reject')}
                          className="px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          Decline
                        </button>

                        <button
                          type="button"
                          disabled={processingId === inst.id}
                          onClick={() => handleApplicationAction(inst.id, 'approve')}
                          className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs hover:shadow-md transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                        >
                          {processingId === inst.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle className="w-3.5 h-3.5" />
                          )}
                          <span>Approve &amp; Activate</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : activeSubTab === 'leads' ? (
          /* ──────── TAB 3: WEBSITE CONTACT LEADS ──────── */
          <div>
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-5">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Website Contact Leads</h3>
                <p className="text-xs text-slate-400">
                  Inbound inquiries submitted from the public contact form
                </p>
              </div>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200/60">
                {leadsList.filter((l) => l.status !== 'closed').length} open
              </span>
            </div>

            {leadsList.length === 0 ? (
              <div className="py-14 text-center max-w-sm mx-auto space-y-2.5">
                <div className="w-12 h-12 rounded-2xl bg-sky-50 border border-sky-100 text-[#3e83f7] flex items-center justify-center mx-auto">
                  <Mail className="w-6 h-6" />
                </div>
                <h4 className="text-sm font-bold text-slate-900">No Website Contact Leads Yet</h4>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Inquiries submitted through the public contact form will appear here for review and follow-up.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {leadsList.map((lead) => {
                  const isClosed = lead.status === 'closed';
                  return (
                    <div
                      key={lead.id}
                      className={`p-5 rounded-2xl border transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                        isClosed
                          ? 'border-slate-100 bg-slate-50/40 opacity-80'
                          : 'border-slate-200/90 hover:border-sky-300 bg-slate-50/50 hover:bg-white shadow-2xs'
                      }`}
                    >
                      <div className="space-y-2 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm font-bold text-slate-900">{lead.school_name}</h4>
                          <span
                            className={`px-2 py-0.5 text-[10px] font-semibold uppercase rounded-full border ${
                              lead.status === 'closed'
                                ? 'bg-slate-100 text-slate-600 border-slate-200'
                                : lead.status === 'contacted'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : lead.status === 'in_review'
                                ? 'bg-sky-50 text-[#3e83f7] border-sky-200'
                                : 'bg-amber-50 text-amber-700 border-amber-200'
                            }`}
                          >
                            {lead.status.replace('_', ' ')}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {new Date(lead.created_at).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-500">
                          <span className="font-semibold text-slate-700">{lead.name}</span>
                          <span className="flex items-center gap-1.5">
                            <Mail className="w-3.5 h-3.5 text-slate-400" />
                            {lead.email}
                          </span>
                          <span className="flex items-center gap-1.5">
                            <Phone className="w-3.5 h-3.5 text-slate-400" />
                            {lead.phone}
                          </span>
                        </div>

                        <p className="text-xs text-slate-600 bg-white/80 rounded-xl border border-slate-200/60 p-3 leading-relaxed max-w-2xl">
                          {lead.message}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 flex-shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-200">
                        {!isClosed ? (
                          <>
                            {lead.status !== 'contacted' && (
                              <button
                                type="button"
                                disabled={processingId === lead.id}
                                onClick={() => handleLeadStatusUpdate(lead.id, 'contacted')}
                                className="px-3 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                              >
                                Mark Contacted
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={processingId === lead.id}
                              onClick={() => handleLeadStatusUpdate(lead.id, 'closed')}
                              className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                            >
                              Close Lead
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (onSelectForProvisioning) {
                                  onSelectForProvisioning({
                                    name: lead.school_name,
                                    contactEmail: lead.email,
                                    contactPhone: lead.phone,
                                    notes: lead.message,
                                  });
                                } else {
                                  onAddInstitution();
                                }
                              }}
                              className="px-3 py-2 text-xs font-bold text-[#3e83f7] bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>Convert to Tenant</span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={processingId === lead.id}
                            onClick={() => handleLeadStatusUpdate(lead.id, 'in_review')}
                            className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors cursor-pointer"
                          >
                            Reopen Lead
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* ──────── TAB 2: SCHEDULED MEETINGS & DEMOS ──────── */
          <div>
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-5">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Consultation Meetings
                </h3>
                <p className="text-xs text-slate-400">
                  1-on-1 walkthroughs and product demos booked by prospective schools
                </p>
              </div>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200/60">
                {meetingsList.filter((m) => m.status === 'scheduled').length} upcoming
              </span>
            </div>

            {meetingsList.length === 0 ? (
              <div className="py-14 text-center max-w-sm mx-auto space-y-2.5">
                <div className="w-12 h-12 rounded-2xl bg-sky-50 border border-sky-100 text-[#3e83f7] flex items-center justify-center mx-auto shadow-2xs">
                  <CalendarCheck className="w-6 h-6" />
                </div>
                <h4 className="text-sm font-bold text-slate-900">No Consultations Scheduled</h4>
                <p className="text-xs text-slate-500 leading-relaxed">
                  When a school books a consultation on the public portal, session details and Google Meet links will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {meetingsList.map((meeting) => {
                  const isScheduled = meeting.status === 'scheduled';
                  const dateFormatted = new Date(meeting.scheduled_date).toLocaleDateString('en-US', {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  });

                  return (
                    <div
                      key={meeting.id}
                      className={`p-5 rounded-2xl border transition-all shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-5 ${
                        isScheduled
                          ? 'border-sky-200 bg-sky-50/20 hover:bg-white'
                          : 'border-slate-200/70 bg-slate-50/40 opacity-75'
                      }`}
                    >
                      <div className="space-y-2.5 min-w-0">
                        {/* Time slot & status badges */}
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#3e83f7] text-white shadow-xs">
                            <Clock className="w-3.5 h-3.5" />
                            {dateFormatted} &bull; {meeting.time_slot}
                          </span>

                          <span
                            className={`px-2.5 py-0.5 text-[10px] font-bold uppercase rounded-full ${
                              isScheduled
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : meeting.status === 'completed'
                                ? 'bg-slate-100 text-slate-600'
                                : 'bg-rose-50 text-rose-600'
                            }`}
                          >
                            {meeting.status}
                          </span>

                          {meeting.institution_type && (
                            <span className="px-2.5 py-0.5 text-[10px] font-semibold text-slate-600 bg-slate-100 rounded-full">
                              {meeting.institution_type}
                            </span>
                          )}
                        </div>

                        {/* Institution & Contact Info */}
                        <div>
                          <h4 className="text-base font-extrabold text-slate-900 tracking-tight">
                            {meeting.institution_name}
                          </h4>
                          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600 mt-1">
                            <span className="font-semibold text-slate-800">
                              Contact: {meeting.contact_name}
                            </span>
                            <a
                              href={`mailto:${meeting.contact_email}`}
                              className="flex items-center gap-1 text-[#3e83f7] hover:underline"
                            >
                              <Mail className="w-3.5 h-3.5 text-slate-400" />
                              {meeting.contact_email}
                            </a>
                            {meeting.contact_phone && (
                              <a
                                href={`tel:${meeting.contact_phone}`}
                                className="flex items-center gap-1 text-slate-600 hover:text-slate-900"
                              >
                                <Phone className="w-3.5 h-3.5 text-slate-400" />
                                {meeting.contact_phone}
                              </a>
                            )}
                          </div>
                        </div>

                        {/* Meeting Notes / Agenda */}
                        {meeting.notes && (
                          <div className="p-2.5 bg-white/80 rounded-xl border border-slate-200/60 text-xs text-slate-600 leading-relaxed max-w-2xl">
                            <strong className="text-slate-800">Meeting Notes:</strong> {meeting.notes}
                          </div>
                        )}
                      </div>

                      {/* Action Buttons */}
                      <div className="flex flex-wrap items-center gap-2 flex-shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-200">
                        {isScheduled ? (
                          <>
                            {meeting.meeting_link && (
                              <a
                                href={meeting.meeting_link}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                              >
                                <Video className="w-3.5 h-3.5" />
                                <span>Join Google Meet</span>
                                <ExternalLink className="w-3 h-3 opacity-70" />
                              </a>
                            )}

                            <button
                              type="button"
                              disabled={processingId === meeting.id}
                              onClick={() => handleMeetingAction(meeting.id, 'complete_meeting')}
                              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors cursor-pointer"
                            >
                              Mark Completed
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                if (onSelectForProvisioning) {
                                  onSelectForProvisioning({
                                    name: meeting.institution_name,
                                    contactEmail: meeting.contact_email,
                                    contactPhone: meeting.contact_phone,
                                    notes: meeting.notes,
                                  });
                                } else {
                                  onAddInstitution();
                                }
                              }}
                              className="px-3.5 py-2 text-xs font-bold text-[#3e83f7] bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
                            >
                              <Sparkles className="w-3.5 h-3.5 text-[#3e83f7]" />
                              <span>Convert to Tenant</span>
                            </button>
                          </>
                        ) : (
                          <span className="text-xs text-slate-400 font-medium italic">
                            Session {meeting.status}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── APPROVED INSTITUTION CREDENTIALS MODAL ── */}
      {approvedModalData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Institution Activated!</h3>
                <p className="text-xs text-slate-500">Dedicated tenant workspace provisioned</p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3 text-xs">
              <div>
                <span className="text-slate-400 block text-[11px] font-medium">Institution Name</span>
                <span className="text-slate-800 font-bold text-sm">{approvedModalData.institution?.name}</span>
              </div>

              <div>
                <span className="text-slate-400 block text-[11px] font-medium">Admin Login Email</span>
                <span className="text-slate-800 font-mono font-medium">{approvedModalData.email}</span>
              </div>

              {approvedModalData.password && (
                <div>
                  <span className="text-slate-400 block text-[11px] font-medium">Temporary Password</span>
                  <div className="flex items-center justify-between mt-1 p-2 bg-white rounded-lg border border-slate-200">
                    <span className="font-mono font-bold text-[#3e83f7] text-sm">
                      {approvedModalData.password}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (typeof navigator !== 'undefined' && approvedModalData.password) {
                          navigator.clipboard.writeText(approvedModalData.password);
                          setCopiedPassword(true);
                          setTimeout(() => setCopiedPassword(false), 2000);
                        }
                      }}
                      className="px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:text-[#3e83f7] hover:bg-sky-50 rounded transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      {copiedPassword ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="text-emerald-600">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-slate-200/80">
                <span className="text-slate-400 block text-[11px] font-medium mb-1">Email Delivery Status</span>
                {approvedModalData.emailSent ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200">
                    <CheckCircle className="w-3 h-3 text-emerald-600" />
                    Credentials dispatched to {approvedModalData.email}
                  </span>
                ) : (
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-md border border-amber-200">
                      <AlertCircle className="w-3 h-3 text-amber-600" />
                      Email delivery pending (Configure SMTP in settings)
                    </span>
                    <p className="text-[10px] text-slate-500">
                      Please copy and share the credentials above directly with the campus administrator.
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setApprovedModalData(null)}
                className="flex-1 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => handleLaunchApprovedInstitution(approvedModalData.institution.id)}
                className="flex-1 py-2.5 text-xs font-bold text-white bg-[#3e83f7] hover:bg-[#2563eb] rounded-xl shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Launch Campus</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
