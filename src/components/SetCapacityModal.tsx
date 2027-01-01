'use client';

import React, { useState, useEffect } from 'react';
import { X, Sliders, Users, GraduationCap, HardDrive, Check, Loader2 } from 'lucide-react';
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
  const [storageQuotaGb, setStorageQuotaGb] = useState('100');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (institution) {
      setStudentCapacity(institution.max_student_capacity?.toString() || '1000');
      setStaffCapacity(institution.max_staff_capacity?.toString() || '80');
      const existingStorage = Number(institution.metadata?.max_storage_gb);
      setStorageQuotaGb(
        Number.isFinite(existingStorage) && existingStorage >= 100
          ? String(Math.round(existingStorage))
          : '100'
      );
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
          max_storage_gb: parseInt(storageQuotaGb, 10),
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
            <div className="w-10 h-10 rounded-2xl bg-sky-50 text-[#3e83f7] flex items-center justify-center">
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
          <div className="p-3 bg-sky-50/60 rounded-2xl border border-sky-100 text-xs text-slate-900 space-y-1">
            <p className="font-semibold text-[#3e83f7]">Current Enrolment Usage:</p>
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
              className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/20 text-slate-800 font-semibold"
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
              className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/20 text-slate-800 font-semibold"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Limits teacher and administrative logins across tenant modules.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5 text-slate-400" />
              Cloud Storage Quota (GB)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={100}
                required
                value={storageQuotaGb}
                onChange={(e) => setStorageQuotaGb(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/20 text-slate-800 font-semibold"
              />
              <button
                type="button"
                onClick={() => setStorageQuotaGb(String((parseInt(storageQuotaGb, 10) || 100) + 100))}
                className="px-3 py-2 text-xs font-semibold text-[#3e83f7] bg-sky-50 hover:bg-sky-100 rounded-xl border border-sky-200/80 shrink-0 cursor-pointer transition-colors"
              >
                +100 GB
              </button>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              Base allocation is 100 GB per campus; extend as needed for R2 uploads &amp; materials.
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
              className="px-5 py-2 text-xs font-semibold text-white bg-[#3e83f7] hover:bg-[#2563eb] rounded-xl shadow-sm transition-colors flex items-center gap-1.5 disabled:opacity-50"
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
