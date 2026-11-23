'use client';

import React, { useState, useEffect } from 'react';
import {
  CalendarDays, Plus, CheckCircle2, Clock,
  Calendar, Check, X, User, Loader2
} from 'lucide-react';
import { ModulePageSkeleton } from '@/components/institution/ModulePageSkeleton';
import { useInstitution } from '@/context/InstitutionContext';
import { getClientNavCache, setClientNavCache, hasClientNavCache, invalidateClientNavCache } from '@/lib/client-cache';

interface LeaveRequestItem {
  id: string;
  staff_name: string;
  staff_code: string;
  leave_type: string;
  duration: string;
  dates: string;
  reason: string;
  substitute: string;
  status: string;
}

export default function LeaveManagementModule() {
  const { institution } = useInstitution();
  const [staff, setStaff] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [requests, setRequests] = useState<LeaveRequestItem[]>([]);

  const [newRequest, setNewRequest] = useState({
    staff_id: '',
    leave_type: 'Casual Leave',
    dates: '24 Dec 2026',
    duration: '1 Day',
    reason: 'Family event',
  });

  const cacheKey = `leaves_${institution?.id || 'default'}`;

  const fetchLeavesData = (force = false) => {
    if (!force && hasClientNavCache(cacheKey)) {
      const cached = getClientNavCache<{ staff: any[]; requests: LeaveRequestItem[] }>(cacheKey);
      if (cached) {
        setStaff(cached.staff);
        setRequests(cached.requests);
        if (cached.staff.length > 0) {
          setNewRequest((prev) => ({ ...prev, staff_id: cached.staff[0].id }));
        }
        setLoading(false);
        return;
      }
    }
    setLoading(true);
    fetch('/api/institution/staff')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.staff) {
          setStaff(data.staff);
          const initialRequests: LeaveRequestItem[] = data.staff.length > 0 ? [
            {
              id: 'lv-01',
              staff_name: data.staff[0].full_name,
              staff_code: data.staff[0].staff_code,
              leave_type: 'Casual Leave',
              duration: '1 Day',
              dates: '12 Oct 2026',
              reason: 'Personal family emergency',
              substitute: 'Internal substitution arranged',
              status: 'approved',
            },
          ] : [];
          setRequests(initialRequests);
          if (data.staff.length > 0) {
            setNewRequest((prev) => ({ ...prev, staff_id: data.staff[0].id }));
          }
          setClientNavCache(cacheKey, { staff: data.staff, requests: initialRequests });
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchLeavesData();
  }, [institution?.id]);

  const handleApplyLeave = (e: React.FormEvent) => {
    e.preventDefault();
    const selectedStaff = staff.find((s) => s.id === newRequest.staff_id) || staff[0];
    if (!selectedStaff) return;

    setRequests((prev) => [
      {
        id: `lv-${Date.now()}`,
        staff_name: selectedStaff.full_name,
        staff_code: selectedStaff.staff_code,
        leave_type: newRequest.leave_type,
        duration: newRequest.duration,
        dates: newRequest.dates,
        reason: newRequest.reason,
        substitute: 'Pending principal assignment',
        status: 'pending',
      },
      ...prev,
    ]);
    setIsAddModalOpen(false);
  };

  const primaryStaff = staff[0]?.full_name || 'Active Faculty';

  return (
    <>
      <ModulePageSkeleton
        title="Staff Leave Requests & Approvals"
        subtitle="Online leave applications, quota balances (casual, medical, earned), and substitute teacher allocations"
        primaryActionLabel="Apply Leave Request"
        onPrimaryAction={() => setIsAddModalOpen(true)}
        searchPlaceholder="Search leave requests by staff name, reason, or date..."
        filterOptions={['All Applications', 'Approved', 'Pending Approval']}
        stats={[
          { label: 'Pending Requests', value: requests.filter((r) => r.status === 'pending').length.toString(), subtext: 'Awaiting principal review' },
          { label: 'Staff On Duty Today', value: `${staff.length} / ${staff.length}`, subtext: '100% faculty present' },
          { label: 'Casual Leave Balance', value: '8 Days', subtext: 'Annual allocated quota' },
          { label: 'Medical Leave Balance', value: '10 Days', subtext: 'Annual allocated quota' },
        ]}
        columns={[
          { header: 'Applicant Staff', accessor: 'staff' },
          { header: 'Leave Category', accessor: 'type' },
          { header: 'Duration & Dates', accessor: 'dates' },
          { header: 'Reason / Notes', accessor: 'reason' },
          { header: 'Substitute Arranged', accessor: 'substitute' },
          { header: 'Status', accessor: 'status' },
        ]}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50/60 border-b border-slate-100 text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">Applicant Staff</th>
                <th className="py-3 px-4">Leave Category</th>
                <th className="py-3 px-4">Dates & Duration</th>
                <th className="py-3 px-4">Reason / Notes</th>
                <th className="py-3 px-4">Substitute Teacher</th>
                <th className="py-3 px-4 text-right">Approval Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {requests.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    {loading ? 'Loading leave applications...' : 'No leave applications on record.'}
                  </td>
                </tr>
              ) : (
                requests.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-slate-800 text-sm">{r.staff_name}</p>
                      <p className="text-[11px] text-slate-400">{r.staff_code}</p>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-700">
                      <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-600 text-[11px]">
                        {r.leave_type}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 font-medium">
                      <p>{r.dates}</p>
                      <p className="text-[11px] text-slate-400">{r.duration}</p>
                    </td>
                    <td className="py-3.5 px-4 text-slate-500 max-w-xs truncate">
                      {r.reason}
                    </td>
                    <td className="py-3.5 px-4 text-slate-500">
                      {r.substitute}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {r.status === 'approved' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
                          <CheckCircle2 className="w-3 h-3" />
                          Approved
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-100">
                          <Clock className="w-3 h-3" />
                          Pending Review
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </ModulePageSkeleton>

      {/* Apply Leave Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-slate-100 overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <CalendarDays className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Apply Leave Request</h3>
                  <p className="text-xs text-slate-400">{institution?.name || 'Institutional Portal'}</p>
                </div>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleApplyLeave} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Applicant Faculty Member</label>
                <select
                  value={newRequest.staff_id}
                  onChange={(e) => setNewRequest({ ...newRequest, staff_id: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.full_name} ({s.staff_code} • {s.designation})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Leave Category</label>
                <select
                  value={newRequest.leave_type}
                  onChange={(e) => setNewRequest({ ...newRequest, leave_type: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="Casual Leave">Casual Leave (8 days balance)</option>
                  <option value="Medical Leave">Medical Leave (10 days balance)</option>
                  <option value="Earned Leave">Earned Leave (14 days balance)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Date</label>
                  <input
                    type="text"
                    required
                    value={newRequest.dates}
                    onChange={(e) => setNewRequest({ ...newRequest, dates: e.target.value })}
                    placeholder="e.g. 24 Dec 2026"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Duration</label>
                  <input
                    type="text"
                    required
                    value={newRequest.duration}
                    onChange={(e) => setNewRequest({ ...newRequest, duration: e.target.value })}
                    placeholder="e.g. 1 Day"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Reason / Notes</label>
                <textarea
                  required
                  rows={3}
                  value={newRequest.reason}
                  onChange={(e) => setNewRequest({ ...newRequest, reason: e.target.value })}
                  placeholder="Specify brief reason for leave..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-normal focus:outline-none focus:ring-2 focus:ring-indigo-500/20 resize-none leading-relaxed"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 transition-colors font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors font-semibold shadow-xs flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Submit Application</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}