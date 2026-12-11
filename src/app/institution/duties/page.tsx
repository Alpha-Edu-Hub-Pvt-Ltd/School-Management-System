'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  Loader2,
  MapPin,
  Trash2,
  X,
} from 'lucide-react';
import { ModulePageSkeleton } from '@/components/institution/ModulePageSkeleton';
import { useInstitution } from '@/context/InstitutionContext';
import { useToast } from '@/context/ToastContext';

interface DutyItem {
  id: string;
  staff_id: string;
  staff_name: string;
  staff_code: string;
  duty_type: string;
  location: string;
  time_slot: string;
  frequency: string;
  status: string;
}

export default function DutiesModule() {
  const { institution } = useInstitution();
  const { showToast } = useToast();

  const [staff, setStaff] = useState<any[]>([]);
  const [duties, setDuties] = useState<DutyItem[]>([]);
  const [stats, setStats] = useState({
    activeCount: 0,
    staffAssignedCount: 0,
    locationsCovered: 0,
    completionRate: null as number | null,
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [newDuty, setNewDuty] = useState({
    staff_id: '',
    duty_type: 'Campus Discipline & Ground Supervision',
    location: 'Main Playground & Cafeteria',
    time_slot: '01:00 PM – 01:45 PM',
    frequency: 'Daily (Mon – Fri)',
  });

  const fetchDutiesData = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/institution/duties', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to load duties');
      }
      setStaff(data.staff || []);
      setDuties(data.duties || []);
      if (data.stats) setStats(data.stats);
      if ((data.staff || []).length > 0 && !newDuty.staff_id) {
        setNewDuty((prev) => ({ ...prev, staff_id: data.staff[0].id }));
      }
    } catch (err: any) {
      showToast(err?.message || 'Failed to load staff duties', 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchDutiesRef = useRef(fetchDutiesData);
  fetchDutiesRef.current = fetchDutiesData;

  useEffect(() => {
    fetchDutiesRef.current();
  }, [institution?.id]);

  const handleAssignDuty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDuty.staff_id) {
      showToast('Please select a faculty member', 'error');
      return;
    }
    try {
      setBusy(true);
      const res = await fetch('/api/institution/duties', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newDuty),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to assign duty');
      }
      showToast(data.message || 'Duty assigned', 'success');
      setIsModalOpen(false);
      await fetchDutiesData();
    } catch (err: any) {
      showToast(err?.message || 'Failed to assign duty', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleStatus = async (duty: DutyItem) => {
    const nextStatus = duty.status === 'active' ? 'completed' : 'active';
    try {
      const res = await fetch('/api/institution/duties', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: duty.id, status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to update duty');
      }
      showToast(data.message || 'Duty updated', 'success');
      await fetchDutiesData();
    } catch (err: any) {
      showToast(err?.message || 'Failed to update duty', 'error');
    }
  };

  const handleDeleteDuty = async (duty: DutyItem) => {
    try {
      const res = await fetch(`/api/institution/duties?id=${duty.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to delete duty');
      }
      showToast('Duty removed', 'success');
      await fetchDutiesData();
    } catch (err: any) {
      showToast(err?.message || 'Failed to remove duty', 'error');
    }
  };

  return (
    <>
      <ModulePageSkeleton
        title="Staff Duties & Responsibilities"
        subtitle="Persisted campus duty roster, assembly oversight, ground supervision, and event duties"
        primaryActionLabel="Assign Duty"
        onPrimaryAction={() => setIsModalOpen(true)}
        searchPlaceholder="Filter duties by staff member, event, or location..."
        filterOptions={[]}
        stats={[
          {
            label: 'Active Duties',
            value: stats.activeCount.toString(),
            subtext: `${duties.length} total scheduled`,
          },
          {
            label: 'Staff Assigned',
            value: stats.staffAssignedCount.toString(),
            subtext: `of ${staff.length} active faculty`,
          },
          {
            label: 'Locations Covered',
            value: stats.locationsCovered.toString(),
            subtext: stats.locationsCovered > 0 ? 'Distinct campus zones' : 'No active zones',
          },
          {
            label: 'Completion Rate',
            value: stats.completionRate !== null ? `${stats.completionRate}%` : '—',
            subtext: duties.length > 0 ? 'Based on logged roster' : 'No duties logged yet',
          },
        ]}
        columns={[]}
      >
        <div className="space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50/60 border-b border-slate-100 text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Assigned Faculty</th>
                  <th className="py-3 px-4">Duty Type &amp; Role</th>
                  <th className="py-3 px-4">Supervision Location</th>
                  <th className="py-3 px-4">Time Window</th>
                  <th className="py-3 px-4">Frequency</th>
                  <th className="py-3 px-4 text-right">Status &amp; Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      <Loader2 className="w-5 h-5 animate-spin mx-auto text-[#185adb] mb-2" />
                      <span>Loading staff duty roster...</span>
                    </td>
                  </tr>
                ) : duties.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      No staff duties assigned yet. Click &ldquo;Assign Duty&rdquo; to create one.
                    </td>
                  </tr>
                ) : (
                  duties.map((d) => {
                    const isActive = String(d.status || 'active').toLowerCase() === 'active';
                    return (
                      <tr key={d.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-slate-800 text-sm">{d.staff_name}</p>
                          <p className="text-[11px] text-slate-400 font-mono">{d.staff_code}</p>
                        </td>
                        <td className="py-3.5 px-4 font-medium text-slate-800">{d.duty_type}</td>
                        <td className="py-3.5 px-4 text-slate-600">
                          <div className="flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-slate-400" />
                            <span>{d.location}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono font-semibold text-slate-800">
                          {d.time_slot}
                        </td>
                        <td className="py-3.5 px-4 text-slate-500">{d.frequency}</td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(d)}
                              className={
                                isActive
                                  ? 'inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1 rounded-lg border border-emerald-200 cursor-pointer'
                                  : 'inline-flex items-center gap-1 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded-lg border border-slate-200 cursor-pointer'
                              }
                              title="Click to toggle status"
                            >
                              {isActive ? (
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              ) : (
                                <CheckCircle2 className="w-3 h-3 text-slate-500" />
                              )}
                              <span>{isActive ? 'Active' : 'Completed'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteDuty(d)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                              title="Remove duty"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </ModulePageSkeleton>

      {/* Assign Duty Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-slate-100 overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-2xl bg-sky-50 text-[#185adb] flex items-center justify-center">
                  <Briefcase className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Assign Institutional Duty</h3>
                  <p className="text-xs text-slate-400">{institution?.name || 'Institutional Portal'}</p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAssignDuty} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Select Faculty Member</label>
                <select
                  required
                  value={newDuty.staff_id}
                  onChange={(e) => setNewDuty({ ...newDuty, staff_id: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                >
                  {staff.length === 0 ? (
                    <option value="">No active faculty found</option>
                  ) : (
                    staff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name} ({s.staff_code}{s.designation ? ` • ${s.designation}` : ''})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Duty Type &amp; Role</label>
                <input
                  type="text"
                  required
                  value={newDuty.duty_type}
                  onChange={(e) => setNewDuty({ ...newDuty, duty_type: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Supervision Location</label>
                <input
                  type="text"
                  required
                  value={newDuty.location}
                  onChange={(e) => setNewDuty({ ...newDuty, location: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Time Slot</label>
                  <input
                    type="text"
                    required
                    value={newDuty.time_slot}
                    onChange={(e) => setNewDuty({ ...newDuty, time_slot: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Frequency</label>
                  <input
                    type="text"
                    required
                    value={newDuty.frequency}
                    onChange={(e) => setNewDuty({ ...newDuty, frequency: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy || !newDuty.staff_id}
                  className="px-4 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white font-semibold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Saving...' : 'Confirm Duty'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
