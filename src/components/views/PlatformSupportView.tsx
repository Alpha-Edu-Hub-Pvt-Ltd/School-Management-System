'use client';

import React, { useState, useEffect } from 'react';
import {
  Headphones, MessageSquare, LifeBuoy, ExternalLink, Mail,
  CheckCircle2, Clock, Plus, X, Check, FileText, Download,
  AlertCircle, ShieldCheck, Loader2, Send
} from 'lucide-react';

interface SupportTicket {
  id: string;
  ticket_number?: string;
  institution_name: string;
  subject: string;
  category: string;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  status: 'open' | 'in_progress' | 'resolved';
  message?: string;
  resolution?: string;
  created_at: string;
}

export const PlatformSupportView: React.FC = () => {
  const [isDocsOpen, setIsDocsOpen] = useState(false);
  const [isTicketModalOpen, setIsTicketModalOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedTicketForResolution, setSelectedTicketForResolution] = useState<SupportTicket | null>(null);
  const [resolutionText, setResolutionText] = useState('');
  const [isResolving, setIsResolving] = useState(false);

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [contactLeads, setContactLeads] = useState<any[]>([]);

  const fetchLiveTickets = async () => {
    setLoading(true);
    try {
      const [res, contactRes] = await Promise.all([
        fetch('/api/institution/support?all=true'),
        fetch('/api/contact').catch(() => null),
      ]);
      const data = await res.json();
      if (data.success && data.tickets?.length) {
        setTickets(data.tickets.map((t: any) => ({
          id: t.id,
          ticket_number: t.ticket_number || t.id,
          institution_name: t.institution_name || 'Campus Tenant',
          subject: t.subject,
          category: t.category,
          priority: t.priority,
          status: t.status,
          message: t.message,
          resolution: t.resolution,
          created_at: new Date(t.created_at).toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          }),
        })));
      }
      if (contactRes && contactRes.ok) {
        const contactData = await contactRes.json();
        if (contactData.success) {
          setContactLeads(contactData.inquiries || []);
        }
      }
    } catch (err) {
      console.error('Failed to fetch platform tickets:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCloseContactLead = async (id: string, nextStatus: 'contacted' | 'closed' | 'in_review') => {
    try {
      const res = await fetch('/api/contact', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status: nextStatus }),
      });
      const data = await res.json();
      if (data.success && data.inquiry) {
        setContactLeads((prev) => prev.map((lead) => (lead.id === id ? data.inquiry : lead)));
        setToastMsg(`Contact lead updated to "${nextStatus}".`);
        setTimeout(() => setToastMsg(null), 3500);
      }
    } catch {
      setToastMsg('Failed to update contact lead.');
    }
  };

  useEffect(() => {
    fetchLiveTickets();
  }, []);

  const [newTicket, setNewTicket] = useState({
    institution_name: 'Primary Institutional Tenant',
    subject: '',
    category: 'Technical',
    priority: 'normal' as const,
    description: '',
  });

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTicket.subject) return;

    try {
      const res = await fetch('/api/institution/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          institution_name: newTicket.institution_name,
          subject: newTicket.subject,
          category: newTicket.category,
          priority: newTicket.priority,
          message: newTicket.description || newTicket.subject,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setIsTicketModalOpen(false);
        setNewTicket({
          institution_name: 'Primary Institutional Tenant',
          subject: '',
          category: 'Technical',
          priority: 'normal',
          description: '',
        });
        setToastMsg(`Ticket #${data.ticket.ticket_number} created and saved in database.`);
        setTimeout(() => setToastMsg(null), 3500);
        fetchLiveTickets();
      }
    } catch (err: any) {
      setToastMsg('Failed to log ticket.');
    }
  };

  const handleResolveTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicketForResolution) return;

    setIsResolving(true);
    try {
      const res = await fetch('/api/institution/support', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: selectedTicketForResolution.id,
          status: 'resolved',
          resolution: resolutionText.trim() || 'Resolved by Super Admin Operations Desk',
        }),
      });

      const data = await res.json();
      if (data.success) {
        setToastMsg(`Ticket #${selectedTicketForResolution.ticket_number || selectedTicketForResolution.id} marked as resolved!`);
        setSelectedTicketForResolution(null);
        setResolutionText('');
        setTimeout(() => setToastMsg(null), 3500);
        fetchLiveTickets();
      }
    } catch (err) {
      setToastMsg('Error updating ticket resolution.');
    } finally {
      setIsResolving(false);
    }
  };

  const downloadCsvSchema = (type: 'students' | 'staff') => {
    let content = '';
    let filename = '';
    if (type === 'students') {
      content = 'student_code,full_name,class_grade,section,roll_number,parent_name,parent_phone,parent_email,dob,gender\nSTU-2026-001,Student Full Name,Class 10,A,01,Guardian Full Name,+91 98765 00000,parent@example.com,2011-01-01,Male';
      filename = 'alpha_eduhub_student_roster_schema.csv';
    } else {
      content = 'staff_code,full_name,email,phone,designation,staff_type,department,monthly_salary,date_joined\nSTF-2026-001,Faculty Full Name,faculty@example.com,+91 98765 11111,Senior Teacher,Teacher,Mathematics,45000,2024-06-01';
      filename = 'alpha_eduhub_faculty_roster_schema.csv';
    }
    const blob = new Blob([content], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Toast Alert */}
      {toastMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center justify-between animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span>{toastMsg}</span>
          </div>
          <button onClick={() => setToastMsg(null)} className="text-emerald-600 hover:text-emerald-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Action Bar */}
      <div className="flex justify-end items-center gap-2.5 pb-2 border-b border-slate-200/80">
        <button
          onClick={() => setIsDocsOpen(true)}
          className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl shadow-xs hover:bg-slate-50 transition-colors flex items-center gap-1.5 cursor-pointer"
        >
          <LifeBuoy className="w-3.5 h-3.5 text-slate-400" />
          <span>Migration Docs</span>
        </button>
        <button
          onClick={() => setIsTicketModalOpen(true)}
          className="px-4 py-1.5 text-xs font-semibold text-white bg-[#3e83f7] hover:bg-[#2563eb] rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Open Support Ticket</span>
        </button>
      </div>

      {/* Support Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-3">
          <div className="w-10 h-10 rounded-xl bg-sky-50 text-[#3e83f7] flex items-center justify-center">
            <Headphones className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-semibold text-slate-900">Dedicated Support Channel</h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Priority ticket triage for subscribed educational institutions and system administrators.
          </p>
          <a
            href="mailto:support@alphaeduhub.com"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3e83f7] hover:text-[#3e83f7] pt-1"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>support@alphaeduhub.com</span>
          </a>
        </div>

        <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <LifeBuoy className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-semibold text-slate-900">Onboarding Knowledge Base</h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            School migration guides, student roster CSV import schemas, and timetable algorithms.
          </p>
          <button
            onClick={() => setIsDocsOpen(true)}
            className="text-xs font-semibold text-[#3e83f7] hover:text-[#3e83f7] flex items-center gap-1 pt-1"
          >
            <span>Read Migration Docs</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-3">
          <div className="w-10 h-10 rounded-xl bg-sky-50 text-[#3e83f7] flex items-center justify-center">
            <MessageSquare className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-semibold text-slate-900">Institutional SLA Status</h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Average ticket resolution time: <strong>—</strong>. First-contact resolution: <strong>—</strong>.
          </p>
          <span className="inline-block px-2.5 py-1 text-[11px] font-semibold text-emerald-600 bg-emerald-50 rounded-full">
            All SLAs within target
          </span>
        </div>
      </div>

      {/* Active Support Tickets Table */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Platform Support Tickets</h3>
            <p className="text-xs text-slate-400">Track inquiries, migration checkpoints, and bug reports</p>
          </div>
          <span className="text-xs font-medium text-slate-500">{tickets.length} total tickets</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50/60 border-b border-slate-100 text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">Ticket ID</th>
                <th className="py-3 px-4">Subject & Scope</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Priority</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tickets.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50/50 transition-colors">
                  <td className="py-3 px-4 font-mono font-semibold text-slate-800">{t.id}</td>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-800">{t.subject}</p>
                    <p className="text-[11px] text-slate-400">{t.institution_name}</p>
                  </td>
                  <td className="py-3 px-4 font-medium text-slate-600">{t.category}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide ${
                        t.priority === 'urgent'
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : t.priority === 'high'
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {t.priority}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-slate-500">{t.created_at}</td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-2 justify-end">
                      {t.status === 'resolved' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-100">
                          <CheckCircle2 className="w-3 h-3" />
                          Resolved
                        </span>
                      ) : (
                        <>
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#3e83f7] bg-sky-50 px-2.5 py-0.5 rounded-full border border-sky-100">
                            <Clock className="w-3 h-3" />
                            Open
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedTicketForResolution(t);
                              setResolutionText(t.resolution || '');
                            }}
                            className="px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-[#3e83f7] hover:bg-[#2563eb] text-white transition-colors cursor-pointer"
                          >
                            Resolve
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Website Contact Inquiries Queue */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Website Contact Leads</h3>
            <p className="text-xs text-slate-400">Public form submissions stored in platform_contact_inquiries</p>
          </div>
          <span className="text-xs font-medium text-slate-500">
            {contactLeads.filter((l) => l.status !== 'closed').length} open / {contactLeads.length} total
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50/60 border-b border-slate-100 text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">School &amp; Contact</th>
                <th className="py-3 px-4">Email &amp; Phone</th>
                <th className="py-3 px-4">Inquiry</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {contactLeads.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400 text-xs">
                    No website contact inquiries submitted yet.
                  </td>
                </tr>
              ) : (
                contactLeads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-800">{lead.school_name}</p>
                      <p className="text-[11px] text-slate-400">{lead.name}</p>
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      <p>{lead.email}</p>
                      <p className="text-[11px] text-slate-400">{lead.phone}</p>
                    </td>
                    <td className="py-3 px-4 text-slate-600 max-w-xs truncate" title={lead.message}>
                      {lead.message}
                    </td>
                    <td className="py-3 px-4 text-slate-500">
                      {new Date(lead.created_at).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5 justify-end">
                        {lead.status === 'closed' ? (
                          <button
                            type="button"
                            onClick={() => handleCloseContactLead(lead.id, 'in_review')}
                            className="px-2.5 py-1 rounded-md text-[10.5px] font-medium bg-slate-100 text-slate-600 hover:bg-slate-200 transition-colors cursor-pointer"
                          >
                            Closed (Reopen)
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => handleCloseContactLead(lead.id, 'contacted')}
                              className="px-2.5 py-1 rounded-md text-[10.5px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors cursor-pointer"
                            >
                              {lead.status === 'contacted' ? 'Contacted' : 'Mark Contacted'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCloseContactLead(lead.id, 'closed')}
                              className="px-2.5 py-1 rounded-md text-[10.5px] font-semibold bg-[#3e83f7] hover:bg-[#2563eb] text-white transition-colors cursor-pointer"
                            >
                              Close
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Migration Documentation Modal */}
      {isDocsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl w-full max-w-2xl max-h-[85vh] shadow-2xl border border-slate-100 overflow-hidden flex flex-col">
            <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-sky-50 text-[#3e83f7] flex items-center justify-center">
                  <LifeBuoy className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900">Institutional Migration Guide</h3>
                  <p className="text-xs text-slate-400">Roster onboarding & CSV schema specifications</p>
                </div>
              </div>
              <button
                onClick={() => setIsDocsOpen(false)}
                className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 text-xs">
              <div className="p-4 rounded-2xl bg-sky-50/60 border border-sky-100 space-y-1">
                <h4 className="font-semibold text-slate-900">Supabase Single Source of Truth Architecture</h4>
                <p className="text-[#2563eb] leading-relaxed text-[11px]">
                  All student, faculty, schedule, and circular data are partitioned by <code className="bg-white/80 px-1 py-0.5 rounded font-mono">institution_id</code>. Never use hardcoded records in code; always stream data into PostgreSQL tables via direct connection or authenticated APIs.
                </p>
              </div>

              {/* Roster Specifications */}
              <div className="space-y-3">
                <h4 className="font-semibold text-slate-900 text-sm">Downloadable Migration CSV Schemas</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-800">Student Roster Template</span>
                      <FileText className="w-4 h-4 text-slate-400" />
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Columns: student_code, full_name, class_grade, section, roll_number, parent_name, parent_phone, dob, gender
                    </p>
                    <button
                      onClick={() => downloadCsvSchema('students')}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 font-semibold text-[11px] text-[#3e83f7] flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Sample CSV</span>
                    </button>
                  </div>

                  <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-800">Faculty Roster Template</span>
                      <FileText className="w-4 h-4 text-slate-400" />
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Columns: staff_code, full_name, email, phone, designation, department, monthly_salary, date_joined
                    </p>
                    <button
                      onClick={() => downloadCsvSchema('staff')}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 font-semibold text-[11px] text-[#3e83f7] flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Sample CSV</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Steps */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <h4 className="font-semibold text-slate-900 text-sm">Onboarding Pipeline</h4>
                <div className="space-y-2 text-slate-600">
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-700 font-bold flex items-center justify-center flex-shrink-0 text-[10px]">1</span>
                    <p><strong className="text-slate-800">Tenant Provisioning:</strong> Create institutional tenant via Super Admin with assigned quota limits.</p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-700 font-bold flex items-center justify-center flex-shrink-0 text-[10px]">2</span>
                    <p><strong className="text-slate-800">Faculty Roster Import:</strong> Populate <code className="font-mono text-[10px] bg-slate-100 px-1 py-0.5 rounded">institutional_staff</code> with teacher credentials and monthly compensation.</p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-700 font-bold flex items-center justify-center flex-shrink-0 text-[10px]">3</span>
                    <p><strong className="text-slate-800">Student Admission Import:</strong> Populate <code className="font-mono text-[10px] bg-slate-100 px-1 py-0.5 rounded">institutional_students</code> with roll numbers and guardian contact details.</p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-700 font-bold flex items-center justify-center flex-shrink-0 text-[10px]">4</span>
                    <p><strong className="text-slate-800">Timetable & Schedule Sync:</strong> Configure periods in <code className="font-mono text-[10px] bg-slate-100 px-1 py-0.5 rounded">institutional_schedules</code>.</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex justify-end">
              <button
                onClick={() => setIsDocsOpen(false)}
                className="px-4 py-2 bg-[#3e83f7] text-white rounded-xl text-xs font-semibold hover:bg-[#2563eb] transition-colors"
              >
                Close Documentation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Open Support Ticket Modal */}
      {isTicketModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-slate-100 overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-2xl bg-sky-50 text-[#3e83f7] flex items-center justify-center">
                  <Headphones className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Create Support Ticket</h3>
                  <p className="text-xs text-slate-400">Priority triage for institutional tenant</p>
                </div>
              </div>
              <button
                onClick={() => setIsTicketModalOpen(false)}
                className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateTicket} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Ticket Subject</label>
                <input
                  type="text"
                  required
                  value={newTicket.subject}
                  onChange={(e) => setNewTicket({ ...newTicket, subject: e.target.value })}
                  placeholder="e.g. Inquire about student capacity upgrade"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={newTicket.category}
                    onChange={(e) => setNewTicket({ ...newTicket, category: e.target.value as any })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                  >
                    <option value="Technical">Technical</option>
                    <option value="Onboarding">Onboarding</option>
                    <option value="Billing">Billing</option>
                    <option value="Feature">Feature Request</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Priority</label>
                  <select
                    value={newTicket.priority}
                    onChange={(e) => setNewTicket({ ...newTicket, priority: e.target.value as any })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                  >
                    <option value="low">Low</option>
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Detailed Description</label>
                <textarea
                  rows={3}
                  value={newTicket.description}
                  onChange={(e) => setNewTicket({ ...newTicket, description: e.target.value })}
                  placeholder="Describe the issue, requested quota, or error..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-normal focus:outline-none focus:ring-2 focus:ring-sky-500/20 resize-none leading-relaxed"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsTicketModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 transition-colors font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#3e83f7] text-white rounded-xl hover:bg-[#2563eb] transition-colors font-semibold shadow-xs flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Submit Ticket</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Resolve Ticket Modal */}
      {selectedTicketForResolution && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl border border-slate-100 overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-base font-bold text-slate-900">Resolve Support Ticket</h3>
                <span className="text-xs font-mono text-[#3e83f7]">
                  {selectedTicketForResolution.ticket_number || selectedTicketForResolution.id} • {selectedTicketForResolution.institution_name}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTicketForResolution(null)}
                className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-200 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleResolveTicket} className="p-6 space-y-4 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Subject</span>
                <p className="font-bold text-slate-800">{selectedTicketForResolution.subject}</p>
                {selectedTicketForResolution.message && (
                  <p className="text-slate-600 text-[11px] pt-1">{selectedTicketForResolution.message}</p>
                )}
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                  Resolution &amp; Super Admin Note (Visible to Institution Admin)
                </label>
                <textarea
                  value={resolutionText}
                  onChange={(e) => setResolutionText(e.target.value)}
                  rows={4}
                  placeholder="Explain how the issue was investigated or resolved..."
                  className="w-full text-xs border border-slate-200 rounded-xl p-3 text-slate-800 focus:outline-hidden focus:border-[#3e83f7] font-medium resize-none"
                  required
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSelectedTicketForResolution(null)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 transition-colors font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isResolving}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl transition-colors font-bold shadow-xs flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {isResolving ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving Resolution...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Mark Ticket Resolved</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};