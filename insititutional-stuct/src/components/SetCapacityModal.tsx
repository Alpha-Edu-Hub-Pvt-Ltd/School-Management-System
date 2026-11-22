'use client';

import React, { useState, useEffect } from 'react';
import { X, Sliders, Users, GraduationCap, Check, Loader2 } from 'lucide-react';
import { Institution } from '@/types';

interface SetCapacityModalProps {
  institution: Institution | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const SetCapacityModal: React.FC<SetCapacityModalProps> = ({
  institution,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [studentCapacity, setStudentCapacity] = useState('1000');
  const [staffCapacity, setStaffCapacity] = useState('80');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (institution) {
      setStudentCapacity(institution.max_student_capacity?.toString() || '1000');
      setStaffCapacity(institution.max_staff_capacity?.toString() || '80');
    }
  }, [institution]);

  if (!isOpen || !institution) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch(`/api/institutions/${institution.id}/capacity`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          max_student_capacity: parseInt(studentCapacity, 10),
          max_staff_capacity: parseInt(staffCapacity, 10),
        }),
      });
      const data = await res.json();
      if (data.success) {
        onSuccess();
        onClose();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-slate-100 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">Set Capacity Quotas</h3>
              <p className="text-xs text-slate-400">{institution.name}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSave} className="p-6 space-y-4">
          <div className="p-3 bg-indigo-50/60 rounded-2xl border border-indigo-100 text-xs text-indigo-900 space-y-1">
            <p className="font-semibold">Current Enrolment Usage:</p>
            <p>
              Students: <span className="font-bold">{institution.student_count || 0}</span> currently enrolled
            </p>
            <p>
              Staff: <span className="font-bold">{institution.staff_count || 0}</span> currently on payroll
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-slate-400" />
              Maximum Student Capacity
            </label>
            <input
              type="number"
              min={institution.student_count || 1}
              required
              value={studentCapacity}
              onChange={(e) => setStudentCapacity(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-slate-800 font-semibold"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Limits admissions and student roster entries for this tenant.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
              <GraduationCap className="w-3.5 h-3.5 text-slate-400" />
              Maximum Staff Capacity
            </label>
            <input
              type="number"
              min={institution.staff_count || 1}
              required
              value={staffCapacity}
              onChange={(e) => setStaffCapacity(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-slate-800 font-semibold"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Limits teacher and administrative logins across tenant modules.
            </p>
          </div>

          <div className="pt-3 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 rounded-xl hover:bg-slate-100 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-sm transition-colors flex items-center gap-1.5 disabled:opacity-50"
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              Save Quotas
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
