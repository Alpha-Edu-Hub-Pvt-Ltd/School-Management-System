'use client';

import { useRoleAuth } from '@/context/RoleAuthContext';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/lib/i18n/LanguageContext';
import DeleteConfirmDialog from '@/components/ui/DeleteConfirmDialog';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft, User, Phone, Mail, MapPin, CheckCircle2,
  AlertCircle, CreditCard, ShieldAlert, FileText, Calendar,
  BookOpen, HeartPulse, Check, ChevronRight, Download,
  Clock, Plus, DollarSign, Award, RefreshCw, AlertTriangle, Trash2
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';
import { getClientNavCache, setClientNavCache, hasClientNavCache, invalidateClientNavCache } from '@/lib/client-cache';

interface FeeTransaction {
  id: string;
  date: string;
  amount: number;
  amount_paid?: number;
  method?: string;
  payment_mode?: string;
  receipt_no?: string;
  receipt_number?: string;
  title?: string;
  remarks?: string;
}

interface ClassFeeStructureInfo {
  id: string;
  class_grade?: string;
  academic_year?: string;
  tuition_fee?: number | string;
  development_fee?: number | string;
  laboratory_fee?: number | string;
  library_fee?: number | string;
  sports_activity_fee?: number | string;
  total_annual_fee?: number | string;
}

interface GrievanceItem {
  id: string;
  date: string;
  title: string;
  category: string;
  severity: 'low' | 'medium' | 'high';
  status: 'Open' | 'Under Investigation' | 'Resolved';
  description: string;
  action_taken?: string;
  resolved_at?: string;
}

interface RemarkItem {
  id: string;
  date: string;
  author: string;
  category: 'Commendation' | 'Academic' | 'Behavioral' | 'Medical' | 'Administrative';
  note: string;
}

interface ClassOption {
  id: string;
  class_grade: string;
  section: string;
  class_label?: string;
}

interface StudentRecord {
  id: string;
  student_code: string;
  full_name: string;
  student_email?: string | null;
  class_id?: string | null;
  class_grade: string;
  section: string;
  roll_number?: string;
  dob: string;
  gender: string;
  blood_group?: string | null;
  parent_name: string;
  parent_phone: string;
  parent_email: string;
  emergency_contact?: string | null;
  address: string;
  attendance_percentage: number;
  fee_status: string;
  fee_amount_due?: number;
  fee_amount_paid?: number;
  fee_history?: FeeTransaction[];
  fee_receipts?: any[];
  class_fee_structure?: ClassFeeStructureInfo | null;
  grievances?: GrievanceItem[];
  remarks?: RemarkItem[];
  status: string;
  created_at: string;
  updated_at?: string;
}

export default function StudentDossierPage() {
  const params = useParams();
  const router = useRouter();
  const { role } = useRoleAuth();
  const { showToast } = useToast();
  const { t } = useTranslation();
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleDeleteStudent = async () => {
    if (!student || isDeleting) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      const response = await fetch(`/api/institution/students/${student.id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmName: student.full_name }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) {
        throw new Error(result.error || t.students.delete.error);
      }
      setIsDeleteModalOpen(false);
      invalidateClientNavCache('students_');
      invalidateClientNavCache('student_');
      invalidateClientNavCache(`student_dossier_${student.id}`);
      window.dispatchEvent(new CustomEvent('platform-data-changed'));
      showToast(t.students.delete.success, 'success');
      router.replace('/institution/students');
      router.refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : t.students.delete.error;
      setDeleteError(message);
      showToast(message, 'error');
    } finally {
      setIsDeleting(false);
    }
  };
  const { institution } = useInstitution();
  const studentId = params?.id as string;

  const [student, setStudent] = useState<StudentRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'profile' | 'fees' | 'grievances' | 'remarks'>('profile');

  // Editable profile state
  const [editProfile, setEditProfile] = useState<Partial<StudentRecord>>({});
  const [availableClasses, setAvailableClasses] = useState<ClassOption[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  // New Fee Payment Form
  const [newPayment, setNewPayment] = useState({
    amount: '',
    method: 'UPI',
    receipt_no: '',
    remarks: 'Term tuition installment',
  });

  // New Grievance Form
  const [newGrievance, setNewGrievance] = useState({
    title: '',
    category: 'Academic Issue',
    severity: 'medium' as 'low' | 'medium' | 'high',
    description: '',
    action_taken: '',
  });

  // New Remark Form
  const [newRemark, setNewRemark] = useState({
    category: 'Academic' as 'Commendation' | 'Academic' | 'Behavioral' | 'Medical' | 'Administrative',
    author: 'Institutional Admin',
    note: '',
  });

  const cacheKey = `student_${studentId}`;

  const fetchStudent = async (force = false) => {
    if (!studentId) return;
    try {
      if (!force && hasClientNavCache(cacheKey)) {
        const cached = getClientNavCache<any>(cacheKey);
        if (cached) {
          setStudent(cached);
          setEditProfile(cached);
          setNewPayment({
            amount: cached.fee_amount_due && cached.fee_amount_due > 0 ? String(cached.fee_amount_due) : '',
            method: 'UPI',
            receipt_no: `REC-${Date.now().toString().slice(-6)}`,
            remarks: 'Term tuition installment',
          });
          setLoading(false);
          return;
        }
      }
      setLoading(true);
      setError(null);
      const res = await fetch(`/api/institution/students/${studentId}`);
      const data = await res.json();
      if (data.success && data.student) {
        setStudent(data.student);
        setEditProfile(data.student);
        setClientNavCache(cacheKey, data.student);
        setNewPayment({
          amount: data.student.fee_amount_due && data.student.fee_amount_due > 0 ? String(data.student.fee_amount_due) : '',
          method: 'UPI',
          receipt_no: `REC-${Date.now().toString().slice(-6)}`,
          remarks: 'Term tuition installment',
        });
      } else {
        setError(data.error || 'Student record not found in database');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load student dossier');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetch('/api/institution/classes')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.classes)) {
          setAvailableClasses(data.classes);
        }
      })
      .catch(() => {});
  }, []);

  const fetchStudentRef = React.useRef(fetchStudent);
  fetchStudentRef.current = fetchStudent;

  useEffect(() => {
    if (hasClientNavCache(cacheKey)) {
      const cached = getClientNavCache<any>(cacheKey);
      if (cached) {
        setStudent(cached);
        setEditProfile(cached);
        setNewPayment({
          amount: cached.fee_amount_due && cached.fee_amount_due > 0 ? String(cached.fee_amount_due) : '',
          method: 'UPI',
          receipt_no: `REC-${Date.now().toString().slice(-6)}`,
          remarks: '',
        });
        setLoading(false);
        return;
      }
    }
    fetchStudentRef.current();
  }, [studentId, cacheKey]);

  // Save changes to profile & demographics
  const handleSaveProfile = async () => {
    if (!studentId) return;
    try {
      setIsSaving(true);
      setSaveSuccess(null);
      setError(null);
      const res = await fetch(`/api/institution/students/${studentId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editProfile),
      });
      const data = await res.json();
      if (data.success) {
        setStudent(data.student);
        setEditProfile(data.student);
        setClientNavCache(cacheKey, data.student);
        setSaveSuccess('Student demographic changes saved to PostgreSQL database.');
        window.dispatchEvent(new CustomEvent('platform-data-changed'));
        setTimeout(() => setSaveSuccess(null), 3000);
      } else {
        setError(data.error || 'Failed to save student changes.');
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to save student changes.');
    } finally {
      setIsSaving(false);
    }
  };

  // Log fee payment
  const handleLogPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!student) return;
    const paymentAmount = parseFloat(newPayment.amount);
    if (!paymentAmount || paymentAmount <= 0) return;

    try {
      setIsSaving(true);
      const res = await fetch('/api/institution/fees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'record_payment',
          student_id: studentId,
          student_code: student.student_code,
          amount_paid: paymentAmount,
          payment_mode: newPayment.method,
          transaction_id: newPayment.receipt_no?.trim() || undefined,
          title: newPayment.remarks?.trim() || 'Institutional Fee Payment',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || 'Failed to record payment');
        return;
      }

      invalidateClientNavCache(`student_dossier_${studentId}`);
      const detailRes = await fetch(`/api/institution/students/${studentId}`);
      const detailJson = await detailRes.json();
      if (detailJson.success && detailJson.student) {
        setStudent(detailJson.student);
      }

      const issuedReceipt = data.receipt?.receipt_number || newPayment.receipt_no || 'Generated';
      const remainingDue = Number(data.result?.fee_amount_due ?? Math.max(0, (student.fee_amount_due || 0) - paymentAmount));
      setError(null);
      setSaveSuccess(`Payment of ₹${paymentAmount.toLocaleString('en-IN')} logged. Receipt #${issuedReceipt} issued.`);
      setNewPayment({
        amount: remainingDue > 0 ? String(remainingDue) : '',
        method: 'UPI',
        receipt_no: '',
        remarks: 'Term tuition installment',
      });
      window.dispatchEvent(new CustomEvent('platform-data-changed'));
      setTimeout(() => setSaveSuccess(null), 3500);
    } catch (err: any) {
      console.error(err);
      setError(err?.message || 'Unable to record fee payment');
    } finally {
      setIsSaving(false);
    }
  };

  // Log new grievance
  const handleLogGrievance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!student || !newGrievance.title.trim()) return;

    const item: GrievanceItem = {
      id: `GRV-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      title: newGrievance.title.trim(),
      category: newGrievance.category,
      severity: newGrievance.severity,
      status: 'Open',
      description: newGrievance.description.trim(),
      action_taken: newGrievance.action_taken.trim() || 'Logged for administrative inquiry',
    };

    const currentGrievances = Array.isArray(student.grievances) ? student.grievances : [];
    const updatedGrievances = [item, ...currentGrievances];

    try {
      setIsSaving(true);
      const res = await fetch(`/api/institution/students/${studentId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ grievances: updatedGrievances }),
      });
      const data = await res.json();
      if (data.success) {
        setStudent(data.student);
        setSaveSuccess(`Grievance "${item.title}" registered in student disciplinary file.`);
        setNewGrievance({
          title: '',
          category: 'Academic Issue',
          severity: 'medium',
          description: '',
          action_taken: '',
        });
        window.dispatchEvent(new CustomEvent('platform-data-changed'));
        setTimeout(() => setSaveSuccess(null), 3000);
      }
    } catch (err: any) {
      console.error(err);
    } finally {
      setIsSaving(false);
    }
  };

  // Toggle resolve grievance
  const handleToggleResolveGrievance = async (grievanceId: string) => {
    if (!student) return;
    const currentGrievances = Array.isArray(student.grievances) ? student.grievances : [];
    const updatedGrievances = currentGrievances.map((g) => {
      if (g.id === grievanceId) {
        const isResolved = g.status === 'Resolved';
        return {
          ...g,
          status: isResolved ? 'Open' : ('Resolved' as const),
          resolved_at: isResolved ? undefined : new Date().toISOString().slice(0, 10),
        };
      }
      return g;
    });

    try {
      setIsSaving(true);
      const res = await fetch(`/api/institution/students/${studentId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ grievances: updatedGrievances }),
      });
      const data = await res.json();
      if (data.success) {
        setStudent(data.student);
        setSaveSuccess('Grievance status updated.');
        window.dispatchEvent(new CustomEvent('platform-data-changed'));
        setTimeout(() => setSaveSuccess(null), 2500);
      }
    } catch (err: any) {
      console.error(err);
    } finally {
      setIsSaving(false);
    }
  };

  // Add cumulative academic remark
  const handleAddRemark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!student || !newRemark.note.trim()) return;

    const item: RemarkItem = {
      id: `RMK-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      author: newRemark.author.trim() || 'Institutional Admin',
      category: newRemark.category,
      note: newRemark.note.trim(),
    };

    const currentRemarks = Array.isArray(student.remarks) ? student.remarks : [];
    const updatedRemarks = [item, ...currentRemarks];

    try {
      setIsSaving(true);
      const res = await fetch(`/api/institution/students/${studentId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ remarks: updatedRemarks }),
      });
      const data = await res.json();
      if (data.success) {
        setStudent(data.student);
        setSaveSuccess('Administrative observation appended to cumulative record.');
        setNewRemark({
          category: 'Academic',
          author: 'Institutional Admin',
          note: '',
        });
        window.dispatchEvent(new CustomEvent('platform-data-changed'));
        setTimeout(() => setSaveSuccess(null), 2500);
      }
    } catch (err: any) {
      console.error(err);
    } finally {
      setIsSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 flex flex-col items-center justify-center space-y-3">
        <RefreshCw className="w-8 h-8 text-blue-600 animate-spin" />
        <p className="text-sm font-semibold text-slate-700">Loading Student Cumulative Record...</p>
        <p className="text-xs text-slate-400">Fetching verified records from PostgreSQL</p>
      </div>
    );
  }

  if (error || !student) {
    return (
      <div className="py-16 max-w-md mx-auto text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6" />
        </div>
        <h3 className="text-base font-bold text-slate-900">Student Record Not Found</h3>
        <p className="text-xs text-slate-500 leading-relaxed">
          {error || 'Unable to locate student records for the specified registration ID.'}
        </p>
        <Link
          href="/institution/students"
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-xs font-semibold rounded-xl hover:bg-blue-700 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Return to Students Directory</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* 1. Breadcrumb & Back Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200/60">
        <div className="flex items-center gap-2.5">
          <Link
            href="/institution/students"
            className="p-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200/90 text-slate-600 transition-colors shadow-2xs"
            title="Return to Student Directory"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Link href="/institution/students" className="hover:text-blue-600 transition-colors">
              Students Directory
            </Link>
            <span>/</span>
            <span className="text-slate-900 font-bold">{student.full_name}</span>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {role === 'institution_admin' && (
            <button
              type="button"
              onClick={() => {
                setDeleteError(null);
                setIsDeleteModalOpen(true);
              }}
              disabled={isDeleting || isSaving}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 border border-rose-600 rounded-xl shadow-2xs transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t.students.delete.button}</span>
            </button>
          )}
          <button
            onClick={() => window.print()}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200/90 rounded-xl shadow-2xs hover:bg-slate-50 transition-colors flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5 text-slate-400" />
            <span>Print Dossier</span>
          </button>

          <button
            onClick={handleSaveProfile}
            disabled={isSaving}
            className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-xl shadow-2xs transition-colors flex items-center gap-1.5"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{isSaving ? 'Saving...' : 'Save Profile Changes'}</span>
          </button>
        </div>
      </div>

      {/* 2. Top Identity & Metric Card */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#185adb] via-sky-600 to-[#1344a8] text-white font-bold text-2xl flex items-center justify-center shadow-md flex-shrink-0">
            {student.full_name?.charAt(0)}
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-xl font-bold text-slate-900 tracking-tight">{student.full_name}</h2>
              <span className="px-2.5 py-0.5 rounded-md font-mono text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200/80">
                {student.student_code}
              </span>
              <span className="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                {student.class_grade ? `${student.class_grade} — Sec ${student.section}` : 'Unassigned'}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-slate-100 text-slate-700">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Active Enrollment
              </span>
            </div>

            <p className="text-xs text-slate-500 mt-1 flex items-center gap-2 flex-wrap">
              <span>{student.student_email || student.parent_email || '—'}</span>
              <span>•</span>
              <span>{student.gender}</span>
              <span>•</span>
              <span>DOB: {student.dob}</span>
              {student.blood_group && (
                <>
                  <span>•</span>
                  <span className="font-semibold text-rose-600">Blood Group: {student.blood_group}</span>
                </>
              )}
            </p>
          </div>
        </div>

        {/* 4 Quick Stat Metric Chips */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 md:border-l md:border-slate-100 md:pl-6 flex-shrink-0">
          <div className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-100">
            <span className="text-[10px] font-medium text-slate-400 block">Attendance</span>
            <span className="text-base font-bold text-slate-900 block mt-0.5">{student.attendance_percentage}%</span>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-100">
            <span className="text-[10px] font-medium text-slate-400 block">Term Dues</span>
            <span className={cn(
              'text-base font-bold block mt-0.5',
              student.fee_status === 'paid' ? 'text-emerald-600' : 'text-rose-600'
            )}>
              {student.fee_status === 'paid' ? '₹0' : `₹${(student.fee_amount_due || 0).toLocaleString('en-IN')}`}
            </span>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-100">
            <span className="text-[10px] font-medium text-slate-400 block">Grievances</span>
            <span className={cn(
              'text-base font-bold block mt-0.5',
              (student.grievances || []).length > 0 ? 'text-amber-600' : 'text-slate-700'
            )}>
              {(student.grievances || []).length}
            </span>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-100">
            <span className="text-[10px] font-medium text-slate-400 block">Remarks</span>
            <span className="text-base font-bold text-[#185adb] block mt-0.5">
              {(student.remarks || []).length}
            </span>
          </div>
        </div>
      </div>

      {/* 3. Success Alert */}
      {saveSuccess && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-2 shadow-2xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          <span>{saveSuccess}</span>
        </div>
      )}

      {/* 4. Tab Navigation Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-1.5 flex items-center gap-1 shadow-2xs overflow-x-auto">
        <button
          onClick={() => setActiveTab('profile')}
          className={cn(
            'px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap',
            activeTab === 'profile'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          )}
        >
          <User className="w-4 h-4" />
          <span>Profile & Demographics</span>
        </button>

        <button
          onClick={() => setActiveTab('fees')}
          className={cn(
            'px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap',
            activeTab === 'fees'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          )}
        >
          <CreditCard className="w-4 h-4" />
          <span>Fee Ledger & Receipts</span>
          {student.fee_status !== 'paid' && (
            <span className="w-2 h-2 rounded-full bg-rose-500" />
          )}
        </button>

        <button
          onClick={() => setActiveTab('grievances')}
          className={cn(
            'px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap',
            activeTab === 'grievances'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          )}
        >
          <ShieldAlert className="w-4 h-4" />
          <span>Grievance & Disciplinary Register</span>
          {(student.grievances || []).length > 0 && (
            <span className={cn(
              'px-1.5 py-0.2 rounded-full text-[10px] font-mono',
              activeTab === 'grievances' ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
            )}>
              {student.grievances?.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('remarks')}
          className={cn(
            'px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap',
            activeTab === 'remarks'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          )}
        >
          <FileText className="w-4 h-4" />
          <span>Cumulative Academic Remarks</span>
          {(student.remarks || []).length > 0 && (
            <span className={cn(
              'px-1.5 py-0.2 rounded-full text-[10px] font-mono',
              activeTab === 'remarks' ? 'bg-white/20 text-white' : 'bg-sky-100 text-slate-800'
            )}>
              {student.remarks?.length}
            </span>
          )}
        </button>
      </div>

      {/* 5. Tab Panels */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
        {/* TAB 1: PROFILE & DEMOGRAPHICS */}
        {activeTab === 'profile' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">Personal & Academic Placement Records</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Official cumulative records maintained by the admissions & academic office
                </p>
              </div>
              <button
                onClick={handleSaveProfile}
                disabled={isSaving}
                className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-xl shadow-xs transition-colors"
              >
                {isSaving ? 'Saving Changes...' : 'Save Changes'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1.5">Full Name (Locked)</label>
                <input
                  type="text"
                  readOnly
                  value={editProfile.full_name || ''}
                  className="w-full px-3.5 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-slate-600 font-medium text-sm cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1.5">Student Gmail (Alternate Login &amp; Delivery)</label>
                <input
                  type="email"
                  value={editProfile.student_email || ''}
                  onChange={(e) => setEditProfile({ ...editProfile, student_email: e.target.value })}
                  placeholder="student@gmail.com"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-medium text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1.5">Student Code (Locked)</label>
                <input
                  type="text"
                  readOnly
                  value={editProfile.student_code || ''}
                  className="w-full px-3.5 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-slate-600 font-mono font-bold text-sm cursor-not-allowed"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-slate-700 font-medium mb-1.5">Class &amp; Section</label>
                <select
                  value={editProfile.class_id || ''}
                  onChange={(e) => {
                    const selectedId = e.target.value;
                    const matched = availableClasses.find((c) => c.id === selectedId);
                    setEditProfile({
                      ...editProfile,
                      class_id: selectedId || null,
                      class_grade: matched?.class_grade || '',
                      section: matched?.section || '',
                    });
                  }}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-medium text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="">Unassigned</option>
                  {availableClasses.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.class_label || `${cls.class_grade} — ${cls.section}`}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1.5">Date of Birth</label>
                <input
                  type="date"
                  value={editProfile.dob || ''}
                  onChange={(e) => setEditProfile({ ...editProfile, dob: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-medium text-sm focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1.5">Gender</label>
                <select
                  value={editProfile.gender || 'Male'}
                  onChange={(e) => setEditProfile({ ...editProfile, gender: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-medium text-sm focus:outline-none"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1.5">Blood Group</label>
                <input
                  type="text"
                  value={editProfile.blood_group || ''}
                  onChange={(e) => setEditProfile({ ...editProfile, blood_group: e.target.value })}
                  placeholder="e.g. O+, B+, AB+"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-medium text-sm focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1.5">Enrolment Standing</label>
                <select
                  value={editProfile.status || 'active'}
                  onChange={(e) => setEditProfile({ ...editProfile, status: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-medium text-sm focus:outline-none"
                >
                  <option value="active">Active Enrolment</option>
                  <option value="inactive">Inactive</option>
                  <option value="suspended">Suspended</option>
                  <option value="on_leave">Medical / Term Leave</option>
                  <option value="transferred">Transferred</option>
                  <option value="graduated">Graduated Alumni</option>
                </select>
              </div>

              {/* Guardian Sub-Section */}
              <div className="sm:col-span-3 pt-4 border-t border-slate-100">
                <h4 className="text-sm font-bold text-slate-900 mb-1">Parent & Emergency Contact Information</h4>
                <p className="text-xs text-slate-400 mb-3">Primary legal contacts for fee notices, circulars, and emergencies</p>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1.5">Guardian Full Name (Locked)</label>
                <input
                  type="text"
                  readOnly
                  value={editProfile.parent_name || ''}
                  className="w-full px-3.5 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-slate-600 font-medium text-sm cursor-not-allowed focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1.5">Guardian Phone (Locked)</label>
                <input
                  type="text"
                  readOnly
                  value={editProfile.parent_phone || ''}
                  className="w-full px-3.5 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-slate-600 font-medium text-sm cursor-not-allowed focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1.5">Guardian Email Address</label>
                <input
                  type="email"
                  value={editProfile.parent_email || ''}
                  onChange={(e) => setEditProfile({ ...editProfile, parent_email: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-medium text-sm focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-slate-700 font-semibold mb-1.5">Residential Address</label>
                <input
                  type="text"
                  value={editProfile.address || ''}
                  onChange={(e) => setEditProfile({ ...editProfile, address: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-medium text-sm focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1.5">Emergency Alternate Phone</label>
                <input
                  type="text"
                  value={editProfile.emergency_contact || ''}
                  onChange={(e) => setEditProfile({ ...editProfile, emergency_contact: e.target.value })}
                  placeholder="+91 98000 00000"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-medium text-sm focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: FEE LEDGER & PAYMENTS */}
        {activeTab === 'fees' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">Student Fee Account & Payment Ledger</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Reconciled receipts, installment collections, and outstanding dues balance
                </p>
              </div>
              {(() => {
                const paidAmt = Number(student.fee_amount_paid || 0);
                const dueAmt = Number(student.fee_amount_due || 0);
                const normalizedStatus = String(student.fee_status || 'unpaid').toLowerCase();
                const isPaidFull = normalizedStatus === 'paid' && dueAmt <= 0;
                const badgeText = isPaidFull
                  ? 'Paid in Full'
                  : normalizedStatus === 'partial'
                  ? 'Partially Paid'
                  : dueAmt > 0
                  ? 'Dues Outstanding'
                  : 'Unpaid';
                return (
                  <span className={cn(
                    'px-3 py-1 rounded-xl text-xs font-bold uppercase tracking-wider',
                    isPaidFull ? 'bg-emerald-100 text-emerald-800' : dueAmt > 0 ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
                  )}>
                    {badgeText}
                  </span>
                );
              })()}
            </div>

            {/* Fee Overview Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80">
                <span className="text-xs font-medium text-slate-500">Total Term Paid</span>
                <span className="text-2xl font-bold text-emerald-600 block mt-1">
                  ₹{Number(student.fee_amount_paid || 0).toLocaleString('en-IN')}
                </span>
                <span className="text-[11px] text-slate-400 mt-1 block">Deposited into school account</span>
              </div>

              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80">
                <span className="text-xs font-medium text-slate-500">Outstanding Fee Balance</span>
                <span className="text-2xl font-bold text-rose-600 block mt-1">
                  ₹{Number(student.fee_amount_due || 0).toLocaleString('en-IN')}
                </span>
                <span className="text-[11px] text-slate-400 mt-1 block">Pending from legal guardian</span>
              </div>

              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80">
                <span className="text-xs font-medium text-slate-500">Payment Status</span>
                <span className="text-lg font-bold text-slate-900 block mt-1 capitalize">
                  {student.fee_status === 'paid' && Number(student.fee_amount_due || 0) <= 0
                    ? 'Account Clear'
                    : student.fee_status === 'partial'
                    ? 'Partial Installment Paid'
                    : Number(student.fee_amount_due || 0) > 0
                    ? 'Installment Due'
                    : 'Unpaid / Awaiting Fee Setup'}
                </span>
                <span className="text-[11px] text-slate-400 mt-1 block">
                  {student.class_fee_structure?.academic_year || '2026-2027'}
                </span>
              </div>
            </div>

            {student.class_fee_structure && (
              <div className="p-4 rounded-2xl bg-sky-50/60 border border-sky-200/70 flex flex-wrap items-center justify-between gap-4 text-xs">
                <div>
                  <span className="font-bold text-slate-900 block">
                    Class Fee Structure ({student.class_fee_structure.class_grade || student.class_grade})
                  </span>
                  <span className="text-slate-500">
                    Tuition ₹{Number(student.class_fee_structure.tuition_fee || 0).toLocaleString('en-IN')} · Dev ₹{Number(student.class_fee_structure.development_fee || 0).toLocaleString('en-IN')} · Lab ₹{Number(student.class_fee_structure.laboratory_fee || 0).toLocaleString('en-IN')} · Library ₹{Number(student.class_fee_structure.library_fee || 0).toLocaleString('en-IN')} · Sports ₹{Number(student.class_fee_structure.sports_activity_fee || 0).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[11px] text-slate-500 block">Annual Total</span>
                  <span className="text-sm font-bold text-[#185adb]">
                    ₹{Number(student.class_fee_structure.total_annual_fee || 0).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            )}

            {/* Log Payment Form */}
            <div className="bg-slate-50/70 p-5 rounded-2xl border border-slate-200/80 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-emerald-600" />
                  <span>Record Fee Payment & Issue Receipt</span>
                </h4>
                <span className="text-xs text-slate-400">Updates student account balance instantly</span>
              </div>

              <form onSubmit={handleLogPayment} className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Amount (INR) *</label>
                  <input
                    type="number"
                    required
                    value={newPayment.amount}
                    onChange={(e) => setNewPayment({ ...newPayment, amount: e.target.value })}
                    placeholder="e.g. 15000"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 font-bold text-sm focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Payment Mode</label>
                  <select
                    value={newPayment.method}
                    onChange={(e) => setNewPayment({ ...newPayment, method: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:outline-none"
                  >
                    <option value="UPI">UPI / QR Code</option>
                    <option value="Bank Transfer">Bank Transfer (NEFT/RTGS)</option>
                    <option value="Cheque">Bank Cheque / DD</option>
                    <option value="Cash">Cash Receipt at Office</option>
                    <option value="Card">Debit / Credit Card</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Receipt / Voucher No.</label>
                  <input
                    type="text"
                    value={newPayment.receipt_no}
                    onChange={(e) => setNewPayment({ ...newPayment, receipt_no: e.target.value })}
                    placeholder="REC-XXXXXX"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 font-mono text-xs focus:outline-none"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition-colors shadow-xs"
                  >
                    {isSaving ? 'Logging...' : 'Record Payment'}
                  </button>
                </div>
              </form>
            </div>

            {/* Payment Ledger Table */}
            <div className="space-y-3">
              <h4 className="font-bold text-slate-900 text-sm">Receipts & Payment History</h4>
              <div className="border border-slate-200 rounded-2xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Receipt No.</th>
                      <th className="py-3 px-4">Mode</th>
                      <th className="py-3 px-4">Amount (INR)</th>
                      <th className="py-3 px-4">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {student.fee_history && student.fee_history.length > 0 ? (
                      student.fee_history.map((tx) => (
                        <tr key={tx.id || tx.receipt_number || tx.receipt_no} className="hover:bg-slate-50/60">
                          <td className="py-3 px-4 font-mono text-slate-600">
                            {String(tx.date || '').slice(0, 10) || '—'}
                          </td>
                          <td className="py-3 px-4 font-mono font-bold text-blue-600">
                            {tx.receipt_number || tx.receipt_no || '—'}
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-700">
                            {tx.payment_mode || tx.method || 'Online'}
                          </td>
                          <td className="py-3 px-4 font-bold text-emerald-600">
                            ₹{Number(tx.amount_paid ?? tx.amount ?? 0).toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 px-4 text-slate-500">
                            {tx.title || tx.remarks || 'Term fees'}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400">
                          No previous transaction records found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: GRIEVANCES & DISCIPLINARY REGISTER */}
        {activeTab === 'grievances' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">Student Disciplinary & Grievance File</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Official register of disciplinary incidents, academic disputes, and parent concerns
                </p>
              </div>
            </div>

            {/* Log Grievance Form */}
            <div className="bg-slate-50/70 p-5 rounded-2xl border border-slate-200/80 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-600" />
                  <span>Log New Incident or Grievance</span>
                </h4>
                <span className="text-xs text-slate-400">Administrative record</span>
              </div>

              <form onSubmit={handleLogGrievance} className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Issue / Incident Title *</label>
                    <input
                      type="text"
                      required
                      value={newGrievance.title}
                      onChange={(e) => setNewGrievance({ ...newGrievance, title: e.target.value })}
                      placeholder="e.g. Dispute over examination scoring in mathematics"
                      className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Category</label>
                    <select
                      value={newGrievance.category}
                      onChange={(e) => setNewGrievance({ ...newGrievance, category: e.target.value })}
                      className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium focus:outline-none"
                    >
                      <option value="Academic Issue">Academic Issue</option>
                      <option value="Disciplinary Incident">Disciplinary Incident</option>
                      <option value="Transportation / Bus">Transportation / Bus</option>
                      <option value="Fee Dispute">Fee Dispute</option>
                      <option value="Health / Medical">Health / Medical</option>
                      <option value="Parent Complaint">Parent Complaint</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Incident Description</label>
                    <textarea
                      rows={2}
                      value={newGrievance.description}
                      onChange={(e) => setNewGrievance({ ...newGrievance, description: e.target.value })}
                      placeholder="Factual details regarding date, setting, and parties involved..."
                      className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 text-xs focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Administrative Action Taken</label>
                    <textarea
                      rows={2}
                      value={newGrievance.action_taken}
                      onChange={(e) => setNewGrievance({ ...newGrievance, action_taken: e.target.value })}
                      placeholder="e.g. Parental consultation held; revised answer key reviewed by HOD."
                      className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 text-xs focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl transition-colors shadow-xs"
                  >
                    {isSaving ? 'Logging...' : 'Register Grievance'}
                  </button>
                </div>
              </form>
            </div>

            {/* Grievance Timeline */}
            <div className="space-y-3">
              <h4 className="font-bold text-slate-900 text-sm">Registered Disciplinary Records</h4>
              {student.grievances && student.grievances.length > 0 ? (
                <div className="space-y-3">
                  {student.grievances.map((g) => (
                    <div
                      key={g.id}
                      className={cn(
                        'p-4 rounded-2xl border transition-all space-y-2',
                        g.status === 'Resolved' ? 'bg-slate-50/70 border-slate-200' : 'bg-amber-50/50 border-amber-200'
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <span className={cn(
                            'px-2.5 py-0.5 rounded text-[10px] font-bold uppercase',
                            g.status === 'Resolved' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                          )}>
                            {g.status}
                          </span>
                          <h5 className="font-bold text-slate-900 text-sm">{g.title}</h5>
                          <span className="text-xs text-slate-400">• {g.category}</span>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <span className="text-xs font-mono text-slate-400">{g.date}</span>
                          <button
                            type="button"
                            onClick={() => handleToggleResolveGrievance(g.id)}
                            className={cn(
                              'px-3 py-1 rounded-lg text-xs font-bold transition-colors',
                              g.status === 'Resolved'
                                ? 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                                : 'bg-emerald-600 text-white hover:bg-emerald-700'
                            )}
                          >
                            {g.status === 'Resolved' ? 'Re-open' : 'Mark Resolved'}
                          </button>
                        </div>
                      </div>

                      {g.description && (
                        <p className="text-slate-700 text-xs leading-relaxed bg-white/80 p-3 rounded-xl border border-slate-100">
                          {g.description}
                        </p>
                      )}

                      {g.action_taken && (
                        <div className="flex items-start gap-1.5 text-xs text-slate-600 bg-white/60 p-2.5 rounded-xl">
                          <span className="font-bold text-slate-800 flex-shrink-0">Resolution Action:</span>
                          <span>{g.action_taken}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-10 text-center text-slate-400 bg-slate-50 rounded-2xl border border-slate-100">
                  <CheckCircle2 className="w-9 h-9 text-emerald-500 mx-auto mb-2" />
                  <h5 className="text-sm font-bold text-slate-800">Clean Disciplinary Standing</h5>
                  <p className="text-xs text-slate-400 mt-0.5">No grievances or disciplinary disputes registered for this student.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: CUMULATIVE ACADEMIC REMARKS */}
        {activeTab === 'remarks' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">Digital Cumulative Remarks Card</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Official observations, principal commendations, and academic performance remarks
                </p>
              </div>
            </div>

            {/* Add Remark Form */}
            <div className="bg-slate-50/70 p-5 rounded-2xl border border-slate-200/80 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#185adb]" />
                  <span>Append Official Observation Remark</span>
                </h4>
                <span className="text-xs text-slate-400">Recorded on cumulative file</span>
              </div>

              <form onSubmit={handleAddRemark} className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Author / Authority Role</label>
                    <input
                      type="text"
                      value={newRemark.author}
                      onChange={(e) => setNewRemark({ ...newRemark, author: e.target.value })}
                      placeholder="e.g. Principal Dr. Kapoor or Class Teacher"
                      className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Category</label>
                    <select
                      value={newRemark.category}
                      onChange={(e) => setNewRemark({ ...newRemark, category: e.target.value as any })}
                      className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium focus:outline-none"
                    >
                      <option value="Commendation">Commendation / Achievement</option>
                      <option value="Academic">Academic Progress</option>
                      <option value="Behavioral">Behavioral Observation</option>
                      <option value="Medical">Medical / Health Note</option>
                      <option value="Administrative">Administrative Note</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Observation Note *</label>
                  <textarea
                    rows={2}
                    required
                    value={newRemark.note}
                    onChange={(e) => setNewRemark({ ...newRemark, note: e.target.value })}
                    placeholder="e.g. Demonstrated exceptional analytical thinking during Term 1 mathematics project..."
                    className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 text-xs focus:outline-none"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-5 py-2 bg-[#185adb] hover:bg-[#1344a8] text-white font-bold rounded-xl transition-colors shadow-xs"
                  >
                    {isSaving ? 'Appending...' : 'Append Official Remark'}
                  </button>
                </div>
              </form>
            </div>

            {/* Remarks Timeline */}
            <div className="space-y-3">
              <h4 className="font-bold text-slate-900 text-sm">Cumulative Observation Timeline</h4>
              {student.remarks && student.remarks.length > 0 ? (
                <div className="space-y-3">
                  {student.remarks.map((r) => (
                    <div key={r.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className={cn(
                            'px-2.5 py-0.5 rounded text-[10px] font-bold uppercase',
                            r.category === 'Commendation' ? 'bg-emerald-100 text-emerald-800' :
                            r.category === 'Medical' ? 'bg-rose-100 text-rose-800' :
                            'bg-sky-100 text-slate-800'
                          )}>
                            {r.category}
                          </span>
                          <span className="font-bold text-slate-800 text-xs">{r.author}</span>
                        </div>
                        <span className="font-mono text-xs text-slate-400">{r.date}</span>
                      </div>
                      <p className="text-slate-700 text-xs leading-relaxed bg-white p-3 rounded-xl border border-slate-100">
                        {r.note}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-10 text-center text-slate-400 bg-slate-50 rounded-2xl border border-slate-100">
                  <FileText className="w-9 h-9 text-slate-300 mx-auto mb-2" />
                  <h5 className="text-sm font-bold text-slate-800">No Cumulative Remarks Recorded</h5>
                  <p className="text-xs text-slate-400 mt-0.5">Faculty commendations, meeting notes, and progress remarks will appear here.</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <DeleteConfirmDialog
        open={isDeleteModalOpen}
        title={t.students.delete.title.replace('{name}', student.full_name)}
        entityLabel={student.full_name}
        entitySubtitle={
          student.class_grade
            ? `${student.class_grade} — ${t.common.section} ${student.section} • ${student.student_code}`
            : student.student_code
        }
        description={t.students.delete.note}
        instructionTemplate={t.students.delete.confirmInstruction}
        confirmLabel={t.students.delete.confirmButton}
        cancelLabel={t.common.cancel}
        pendingLabel={t.common.deleting}
        closeLabel={t.common.close}
        errorMessage={deleteError}
        isPending={isDeleting}
        onCancel={() => {
          if (!isDeleting) {
            setIsDeleteModalOpen(false);
            setDeleteError(null);
          }
        }}
        onConfirm={handleDeleteStudent}
      />
    </div>
  );
}
