'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Forward,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  Star,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { departmentRoleLabel } from '@/lib/rms';
import { useToast } from '@/context/ToastContext';

export function TicketsWorkspace() {
  const { showToast } = useToast();
  const [tickets, setTickets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string>('');
  const [messages, setMessages] = useState<any[]>([]);
  const [threadLoading, setThreadLoading] = useState(false);

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  const [replyText, setReplyText] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const [isNewOpen, setIsNewOpen] = useState(false);
  const [newForm, setNewForm] = useState({
    subject: '',
    description: '',
    category: 'ACADEMICS',
    priority: 'NORMAL',
    is_anonymous: false,
  });

  const loadTickets = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/institution/tickets');
      const json = await res.json();
      if (json.success) {
        const list = json.tickets || [];
        setTickets(list);
        if (list.length > 0 && (!selectedId || !list.some((t: any) => t.id === selectedId))) {
          setSelectedId(list[0].id);
        }
      }
    } catch {
      showToast('Failed to load grievances.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadThread = async (ticketId: string) => {
    if (!ticketId) return;
    try {
      setThreadLoading(true);
      const res = await fetch(`/api/institution/tickets/${ticketId}`);
      const json = await res.json();
      if (json.success) {
        setMessages(json.messages || []);
      }
    } finally {
      setThreadLoading(false);
    }
  };

  useEffect(() => {
    loadTickets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (selectedId) loadThread(selectedId);
  }, [selectedId]);

  const filteredTickets = useMemo(() => {
    return tickets.filter((t) => {
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (categoryFilter !== 'ALL' && t.category !== categoryFilter) return false;
      return true;
    });
  }, [tickets, statusFilter, categoryFilter]);

  const currentTicket = useMemo(
    () => tickets.find((t) => t.id === selectedId) || null,
    [tickets, selectedId]
  );

  const handleForward = async () => {
    if (!currentTicket) return;
    try {
      setBusy('forward');
      const res = await fetch(`/api/institution/tickets/${currentTicket.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'forward' }),
      });
      const json = await res.json();
      if (json.success) {
        showToast(`Forwarded to ${departmentRoleLabel(currentTicket.target_department_role)}`, 'success');
        await loadTickets();
        await loadThread(currentTicket.id);
      } else {
        showToast(json.error || 'Failed to forward ticket.', 'error');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleStatusChange = async (nextStatus: string) => {
    if (!currentTicket) return;
    try {
      setBusy('status');
      const res = await fetch(`/api/institution/tickets/${currentTicket.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'status', status: nextStatus }),
      });
      const json = await res.json();
      if (json.success) {
        showToast(`Status updated to ${nextStatus}`, 'success');
        await loadTickets();
      } else {
        showToast(json.error || 'Failed to update status.', 'error');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentTicket || !replyText.trim()) return;
    try {
      setBusy('reply');
      const res = await fetch(`/api/institution/tickets/${currentTicket.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reply',
          body: replyText.trim(),
          is_internal_note: isInternalNote,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setReplyText('');
        setIsInternalNote(false);
        await loadThread(currentTicket.id);
        await loadTickets();
      } else {
        showToast(json.error || 'Failed to send reply.', 'error');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusy('create');
      const res = await fetch('/api/institution/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newForm),
      });
      const json = await res.json();
      if (json.success) {
        setIsNewOpen(false);
        setNewForm({ subject: '', description: '', category: 'ACADEMICS', priority: 'NORMAL', is_anonymous: false });
        showToast(`Ticket ${json.ticket?.ticket_number || ''} created`, 'success');
        await loadTickets();
        if (json.ticket?.id) setSelectedId(json.ticket.id);
      } else {
        showToast(json.error || 'Failed to create ticket.', 'error');
      }
    } finally {
      setBusy(null);
    }
  };

  const formatSla = (ticket: any) => {
    if (ticket.status === 'RESOLVED' || ticket.status === 'CLOSED') return { text: 'Closed', overdue: false };
    const diffMs = new Date(ticket.sla_due_at).getTime() - Date.now();
    if (diffMs < 0) {
      const hrs = Math.abs(Math.round(diffMs / 3600000));
      return { text: `Overdue ${hrs}h`, overdue: true };
    }
    const hrs = Math.max(1, Math.round(diffMs / 3600000));
    return { text: `${hrs}h left`, overdue: false };
  };

  return (
    <div className="space-y-4 pb-16">
      {/* Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200/90 px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 px-2.5 bg-white border border-slate-200 rounded-lg text-slate-700 font-medium"
          >
            <option value="ALL">All Statuses</option>
            {['OPEN', 'IN_REVIEW', 'FORWARDED', 'AWAITING_USER', 'RESOLVED', 'CLOSED'].map((st) => (
              <option key={st} value={st}>{st.replace(/_/g, ' ')}</option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-8 px-2.5 bg-white border border-slate-200 rounded-lg text-slate-700 font-medium"
          >
            <option value="ALL">All Categories</option>
            {['FEES', 'EXAMS', 'TRANSPORT', 'ACADEMICS', 'FACILITY', 'SAFETY', 'OTHER'].map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => setIsNewOpen(true)}
          className="h-8 px-3.5 rounded-lg bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Grievance</span>
        </button>
      </div>

      {/* Split View */}
      <div className="grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] gap-4 items-start">
        {/* Left Queue */}
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden divide-y divide-slate-100 max-h-[72vh] overflow-y-auto">
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin mx-auto mb-2 text-[#185adb]" />
              <span>Loading tickets...</span>
            </div>
          ) : filteredTickets.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">No grievances found</div>
          ) : (
            filteredTickets.map((t) => {
              const sla = formatSla(t);
              const active = t.id === selectedId;
              return (
                <div
                  key={t.id}
                  onClick={() => setSelectedId(t.id)}
                  className={cn(
                    'p-3.5 cursor-pointer transition-colors space-y-1.5',
                    active ? 'bg-sky-50/80 border-l-2 border-l-[#185adb]' : 'hover:bg-slate-50/70'
                  )}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono font-semibold text-slate-600">{t.ticket_number}</span>
                    <span
                      className={cn(
                        'px-1.5 py-0.5 rounded font-semibold uppercase text-[10px]',
                        sla.overdue ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600'
                      )}
                    >
                      {sla.text}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-slate-900 line-clamp-1">{t.subject}</div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="truncate">{t.reporter_name || 'Student'} · {t.category}</span>
                    <span className="px-1.5 py-0.5 rounded bg-sky-50 text-[#185adb] text-[10px] font-medium shrink-0">
                      {departmentRoleLabel(t.assigned_department_role)}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right Detail */}
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
          {!currentTicket ? (
            <div className="py-20 text-center text-xs text-slate-400">
              Select a grievance to inspect &amp; respond
            </div>
          ) : (
            <div className="flex flex-col">
              {/* Header */}
              <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap text-xs">
                    <span className="font-mono font-semibold text-slate-600">{currentTicket.ticket_number}</span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium text-[11px]">
                      {currentTicket.category}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 font-medium text-[11px]">
                      {currentTicket.priority}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                      <Clock className="w-3 h-3" />
                      {formatSla(currentTicket).overdue ? (
                        <span className="text-rose-600 font-semibold">{formatSla(currentTicket).text}</span>
                      ) : (
                        <span>SLA: {formatSla(currentTicket).text}</span>
                      )}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900">{currentTicket.subject}</h3>
                  <div className="text-xs text-slate-500">
                    From <strong className="text-slate-700">{currentTicket.reporter_name}</strong>
                    {currentTicket.class_label ? ` (${currentTicket.class_label})` : ''} · Desk:{' '}
                    <strong className="text-[#185adb]">{departmentRoleLabel(currentTicket.assigned_department_role)}</strong>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {currentTicket.assigned_department_role !== currentTicket.target_department_role && (
                    <button
                      type="button"
                      disabled={busy === 'forward'}
                      onClick={handleForward}
                      className="h-8 px-3 rounded-lg bg-amber-50 border border-amber-200 hover:bg-amber-100 text-amber-900 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Forward className="w-3.5 h-3.5" />
                      <span>
                        {busy === 'forward'
                          ? 'Forwarding...'
                          : `Forward to ${departmentRoleLabel(currentTicket.target_department_role)}`}
                      </span>
                    </button>
                  )}

                  <select
                    value={currentTicket.status}
                    disabled={busy === 'status'}
                    onChange={(e) => handleStatusChange(e.target.value)}
                    className="h-8 px-2.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    {['OPEN', 'IN_REVIEW', 'FORWARDED', 'AWAITING_USER', 'RESOLVED', 'CLOSED', 'REOPENED'].map((st) => (
                      <option key={st} value={st}>{st.replace(/_/g, ' ')}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Description */}
              <div className="px-5 py-3.5 bg-slate-50/60 border-b border-slate-100 text-xs text-slate-700 whitespace-pre-wrap">
                {currentTicket.description}
              </div>

              {/* Rating Banner (if rated) */}
              {currentTicket.rating && (
                <div className="px-5 py-2.5 bg-emerald-50/70 border-b border-emerald-100 flex items-center gap-2 text-xs text-emerald-800">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                  <span className="font-semibold">Resolution Rating: {currentTicket.rating}/5</span>
                  {currentTicket.rating_feedback && (
                    <span className="text-emerald-700">— &ldquo;{currentTicket.rating_feedback}&rdquo;</span>
                  )}
                </div>
              )}

              {/* Thread */}
              <div className="p-5 space-y-3 max-h-72 overflow-y-auto">
                {threadLoading ? (
                  <div className="py-6 text-center text-xs text-slate-400">Loading thread...</div>
                ) : messages.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400 flex items-center justify-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>No replies yet</span>
                  </div>
                ) : (
                  messages.map((m) => (
                    <div
                      key={m.id}
                      className={cn(
                        'p-3 rounded-xl border text-xs space-y-1',
                        m.is_internal_note
                          ? 'bg-amber-50/70 border-amber-200/80'
                          : m.sender_role === 'SYSTEM'
                          ? 'bg-slate-50 border-slate-200/70 text-slate-600'
                          : 'bg-white border-slate-200/80'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-slate-800">
                          {m.sender_name || m.sender_role}
                          {m.is_internal_note && (
                            <span className="ml-2 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px]">
                              Internal Note
                            </span>
                          )}
                        </span>
                        <span className="font-mono text-slate-400">
                          {new Date(m.created_at).toLocaleString('en-GB', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="text-slate-700 whitespace-pre-wrap">{m.body}</p>
                    </div>
                  ))
                )}
              </div>

              {/* Reply Box */}
              <form onSubmit={handleReply} className="p-4 border-t border-slate-100 bg-slate-50/40 space-y-2.5">
                <textarea
                  rows={2}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write a reply or resolution update..."
                  className="w-full p-2.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-[#185adb]"
                />
                <div className="flex items-center justify-between gap-3">
                  <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isInternalNote}
                      onChange={(e) => setIsInternalNote(e.target.checked)}
                      className="rounded border-slate-300 text-[#185adb]"
                    />
                    <span>Internal staff note (hidden from student)</span>
                  </label>
                  <button
                    type="submit"
                    disabled={busy === 'reply' || !replyText.trim()}
                    className="h-8 px-4 rounded-lg bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{busy === 'reply' ? 'Sending...' : 'Send'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>

      {/* New Grievance Modal */}
      {isNewOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4" onClick={() => setIsNewOpen(false)}>
          <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <AlertTriangle className="w-4 h-4 text-[#185adb]" />
                <span>Log Grievance / Ticket</span>
              </div>
              <button type="button" onClick={() => setIsNewOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateTicket} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Subject *</label>
                <input
                  type="text"
                  required
                  value={newForm.subject}
                  onChange={(e) => setNewForm({ ...newForm, subject: e.target.value })}
                  placeholder="Brief summary"
                  className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Category</label>
                  <select
                    value={newForm.category}
                    onChange={(e) => setNewForm({ ...newForm, category: e.target.value })}
                    className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg"
                  >
                    {['FEES', 'EXAMS', 'TRANSPORT', 'ACADEMICS', 'FACILITY', 'SAFETY', 'OTHER'].map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Priority</label>
                  <select
                    value={newForm.priority}
                    onChange={(e) => setNewForm({ ...newForm, priority: e.target.value })}
                    className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg"
                  >
                    {['LOW', 'NORMAL', 'HIGH', 'URGENT'].map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Description *</label>
                <textarea
                  rows={3}
                  required
                  value={newForm.description}
                  onChange={(e) => setNewForm({ ...newForm, description: e.target.value })}
                  placeholder="Describe the issue..."
                  className="w-full p-2.5 bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <label className="flex items-center gap-2 text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newForm.is_anonymous}
                  onChange={(e) => setNewForm({ ...newForm, is_anonymous: e.target.checked })}
                  className="rounded border-slate-300 text-[#185adb]"
                />
                <span>Submit anonymously (routes straight to Principal)</span>
              </label>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setIsNewOpen(false)} className="h-8 px-3 rounded-lg border border-slate-200 text-slate-700 cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={busy === 'create'} className="h-8 px-4 rounded-lg bg-[#185adb] text-white font-semibold cursor-pointer disabled:opacity-50">
                  {busy === 'create' ? 'Submitting...' : 'Submit Ticket'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
