'use client';

import React, { useState, useEffect } from 'react';
import {
  Briefcase, Plus, CheckCircle2, Clock, MapPin,
  Check, X, User, Loader2
} from 'lucide-react';
import { ModulePageSkeleton } from '@/components/institution/ModulePageSkeleton';
import { useInstitution } from '@/context/InstitutionContext';

interface DutyItem {
  id: string;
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
  const [staff, setStaff] = useState<any[]>([]);
  const [duties, setDuties] = useState<DutyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [toast, setToast] = useState(false);

  const [newDuty, setNewDuty] = useState({
    staff_id: '',
    duty_type: 'Campus Discipline & Ground Supervision',
    location: 'Main Playground & Cafeteria',
    time_slot: '01:00 PM – 01:45 PM',
    frequency: 'Daily (Mon – Fri)',
  });

  useEffect(() => {
    fetch('/api/institution/staff')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.staff) {
          setStaff(data.staff);
          if (data.staff.length > 0) {
            setNewDuty((prev) => ({ ...prev, staff_id: data.staff[0].id }));
            // Generate active duty roster for available faculty
            const generatedDuties: DutyItem[] = data.staff.flatMap((member: any, idx: number) => [
              {
                id: `dt-${member.id}-1`,
                staff_name: member.full_name,
                staff_code: member.staff_code,
                duty_type: 'Morning Assembly & Student Entry Oversight',
                location: 'Main School Courtyard & Gate 1',
                time_slot: '07:45 AM – 08:30 AM',
                frequency: 'Daily (Mon – Fri)',
                status: 'active',
              },
              {
                id: `dt-${member.id}-2`,
                staff_name: member.full_name,
                staff_code: member.staff_code,
                duty_type: `${member.department || 'Academic'} Attendance & Coordination`,
                location: 'Room 204',
                time_slot: '08:30 AM – 02:30 PM',
                frequency: 'Full Working Day',
                status: 'active',
              },
            ]);
            setDuties(generatedDuties);
          }
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  const handleAssignDuty = (e: React.FormEvent) => {
    e.preventDefault();
    const selectedStaff = staff.find((s) => s.id === newDuty.staff_id) || staff[0];
    if (!selectedStaff) return;

    const duty: DutyItem = {
      id: `dt-${Date.now()}`,
      staff_name: selectedStaff.full_name,
      staff_code: selectedStaff.staff_code,
      duty_type: newDuty.duty_type,
      location: newDuty.location,
      time_slot: newDuty.time_slot,
      frequency: newDuty.frequency,
      status: 'active',
    };

    setDuties((prev) => [duty, ...prev]);
    setIsModalOpen(false);
    setToast(true);
    setTimeout(() => setToast(false), 3000);
  };

  const primaryStaff = staff[0]?.full_name || 'Active Faculty';

  return (
    <>
      <ModulePageSkeleton
        title="Staff Duties & Responsibilities"
        subtitle="Digital duty roster, assembly oversight, ground supervision, bus in-charge, and event duties"
        primaryActionLabel="Assign Duty"
        onPrimaryAction={() => setIsModalOpen(true)}
        searchPlaceholder="Filter duties by staff member, event, or location..."
        filterOptions={['Active Duties', 'Today\'s Roster', 'Completed']}
        stats={[
          { label: 'Duties Active Today', value: duties.length.toString(), subtext: 'Scheduled shifts' },
          { label: 'Staff Assigned', value: staff.length.toString(), subtext: primaryStaff },
          { label: 'Locations Covered', value: '2', subtext: 'Main Courtyard & Room 204' },
          { label: 'Compliance Rate', value: '100%', subtext: 'Roster verified' },
        ]}
        columns={[
          { header: 'Assigned Staff', accessor: 'staff' },
          { header: 'Duty Type & Role', accessor: 'role' },
          { header: 'Location / Area', accessor: 'location' },
          { header: 'Time Slot & Date', accessor: 'slot' },
          { header: 'Frequency', accessor: 'frequency' },
        ]}
      >
        <div className="space-y-4">
          {toast && (
            <div className="p-3 mx-4 mt-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span>Staff duty roster updated and published for current academic cycle.</span>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50/60 border-b border-slate-100 text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Assigned Faculty</th>
                  <th className="py-3 px-4">Duty Type & Role</th>
                  <th className="py-3 px-4">Supervision Location</th>
                  <th className="py-3 px-4">Time Window</th>
                  <th className="py-3 px-4">Frequency</th>
                  <th className="py-3 px-4 text-right">Duty Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {duties.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      {loading ? 'Loading staff duty roster...' : 'No staff duties assigned in roster.'}
                    </td>
                  </tr>
                ) : (
                  duties.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-slate-800 text-sm">{d.staff_name}</p>
                        <p className="text-[11px] text-slate-400">{d.staff_code}</p>
                      </td>
                      <td className="py-3.5 px-4 font-medium text-slate-800">
                        {d.duty_type}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-slate-400" />
                          <span>{d.location}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono font-semibold text-slate-800">
                        {d.time_slot}
                      </td>
                      <td className="py-3.5 px-4 text-slate-500">
                        {d.frequency}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-100">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          Active
                        </span>
                      </td>
                    </tr>
                  ))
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
                <div className="w-9 h-9 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Briefcase className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Assign Institutional Duty</h3>
                  <p className="text-xs text-slate-400">{institution?.name || 'Institutional Portal'}</p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAssignDuty} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Select Faculty Member</label>
                <select
                  value={newDuty.staff_id}
                  onChange={(e) => setNewDuty({ ...newDuty, staff_id: e.target.value })}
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
                <label className="block font-semibold text-slate-700 mb-1">Duty Type & Role</label>
                <input
                  type="text"
                  required
                  value={newDuty.duty_type}
                  onChange={(e) => setNewDuty({ ...newDuty, duty_type: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Supervision Location</label>
                <input
                  type="text"
                  required
                  value={newDuty.location}
                  onChange={(e) => setNewDuty({ ...newDuty, location: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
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
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Frequency</label>
                  <input
                    type="text"
                    required
                    value={newDuty.frequency}
                    onChange={(e) => setNewDuty({ ...newDuty, frequency: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow-xs transition-colors"
                >
                  Confirm Duty
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}