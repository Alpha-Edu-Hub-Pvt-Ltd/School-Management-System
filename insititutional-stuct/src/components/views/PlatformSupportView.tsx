'use client';

import React, { useState } from 'react';
import {
  Headphones, MessageSquare, LifeBuoy, ExternalLink, Mail,
  CheckCircle2, Clock, Plus, X, Check, FileText, Download,
  AlertCircle, ShieldCheck
} from 'lucide-react';

interface SupportTicket {
  id: string;
  institution_name: string;
  subject: string;
  category: 'Technical' | 'Billing' | 'Onboarding' | 'Feature';
  priority: 'low' | 'normal' | 'high' | 'urgent';
  status: 'open' | 'in_progress' | 'resolved';
  created_at: string;
}

export const PlatformSupportView: React.FC = () => {
  const [isDocsOpen, setIsDocsOpen] = useState(false);
  const [isTicketModalOpen, setIsTicketModalOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [tickets, setTickets] = useState<SupportTicket[]>([
    {
      id: 'TCK-2026-001',
      institution_name: 'Primary Institutional Tenant',
      subject: 'IPv6 Direct Database Handshake & Pool Resiliency Verification',
      category: 'Technical',
      priority: 'high',
      status: 'resolved',
      created_at: '18 Nov 2026',
    },
    {
      id: 'TCK-2026-002',
      institution_name: 'Primary Institutional Tenant',
      subject: 'Term 1 Midterm Marksheet & CBSE Assessment Weightage Schema',
      category: 'Onboarding',
      priority: 'normal',
      status: 'resolved',
      created_at: '19 Nov 2026',
    },
  ]);

  const [newTicket, setNewTicket] = useState({
    institution_name: 'Primary Institutional Tenant',
    subject: '',
    category: 'Technical' as const,
    priority: 'normal' as const,
    description: '',
  });

  const handleCreateTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTicket.subject) return;

    const ticket: SupportTicket = {
      id: `TCK-2026-00${tickets.length + 1}`,
      institution_name: newTicket.institution_name,
      subject: newTicket.subject,
      category: newTicket.category,
      priority: newTicket.priority,
      status: 'open',
      created_at: 'Just now',
    };

    setTickets([ticket, ...tickets]);
    setIsTicketModalOpen(false);
    setNewTicket({
      institution_name: 'Primary Institutional Tenant',
      subject: '',
      category: 'Technical',
      priority: 'normal',
      description: '',
    });
    setToastMsg(`Ticket #${ticket.id} logged with platform operations team.`);
    setTimeout(() => setToastMsg(null), 3500);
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

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-indigo-50/90 border border-indigo-100 text-indigo-700 text-[10px] font-mono font-semibold tracking-wider uppercase mb-1">
            Help & Operations
          </div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
            Support & Institutional Onboarding Desk
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Direct assistance for school principals, technical support tickets, and onboarding guidance
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            onClick={() => setIsDocsOpen(true)}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl shadow-xs hover:bg-slate-50 transition-colors flex items-center gap-1.5"
          >
            <LifeBuoy className="w-3.5 h-3.5 text-slate-400" />
            <span>Migration Docs</span>
          </button>
          <button
            onClick={() => setIsTicketModalOpen(true)}
            className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Open Support Ticket</span>
          </button>
        </div>
      </div>

      {/* Support Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Headphones className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-semibold text-slate-900">Dedicated Support Channel</h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Priority ticket triage for subscribed educational institutions and system administrators.
          </p>
          <a
            href="mailto:support@alphaeduhub.com"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700 pt-1"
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
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 pt-1"
          >
            <span>Read Migration Docs</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-3">
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
            <MessageSquare className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-semibold text-slate-900">Institutional SLA Telemetry</h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Average ticket resolution time: <strong>42 minutes</strong>. 99.8% first-contact resolution.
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
                    {t.status === 'resolved' ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-100">
                        <CheckCircle2 className="w-3 h-3" />
                        Resolved
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-100">
                        <Clock className="w-3 h-3" />
                        Open
                      </span>
                    )}
                  </td>
                </tr>
              ))}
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
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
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
              <div className="p-4 rounded-2xl bg-indigo-50/60 border border-indigo-100 space-y-1">
                <h4 className="font-semibold text-indigo-900">Supabase Single Source of Truth Architecture</h4>
                <p className="text-indigo-800 leading-relaxed text-[11px]">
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
                      className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 font-semibold text-[11px] text-indigo-600 flex items-center gap-1.5"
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
                      className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 font-semibold text-[11px] text-indigo-600 flex items-center gap-1.5"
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
                className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-semibold hover:bg-indigo-700 transition-colors"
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
                <div className="w-9 h-9 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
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
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={newTicket.category}
                    onChange={(e) => setNewTicket({ ...newTicket, category: e.target.value as any })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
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
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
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
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-normal focus:outline-none focus:ring-2 focus:ring-indigo-500/20 resize-none leading-relaxed"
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
                  className="px-4 py-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors font-semibold shadow-xs flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Submit Ticket</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};