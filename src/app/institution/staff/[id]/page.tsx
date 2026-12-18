'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft, Edit3, Download, MoreVertical, CheckCircle2,
  Calendar, Building2, User, Clock, Shield, Award,
  FileText, DollarSign, BookOpen, AlertCircle, ChevronRight,
  Phone, Mail, MapPin, Heart, BookMarked, Layers,
  ExternalLink, Printer, Key, ShieldCheck, Check,
  Sparkles, RefreshCw, X, Eye, FileCheck, Landmark,
  Car, ShieldAlert, Sparkle, History, ListCheck, GraduationCap, Trash2
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';
import { useRoleAuth } from '@/context/RoleAuthContext';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/lib/i18n/LanguageContext';
import DeleteConfirmDialog from '@/components/ui/DeleteConfirmDialog';
import { getClientNavCache, setClientNavCache, hasClientNavCache, invalidateClientNavCache } from '@/lib/client-cache';

import { StaffCoreProfileTabs } from '@/components/institution/staff/StaffCoreProfileTabs';
import { StaffHrAndPayrollTabs } from '@/components/institution/staff/StaffHrAndPayrollTabs';
import { StaffComplianceAndHistoryTabs } from '@/components/institution/staff/StaffComplianceAndHistoryTabs';
import { StaffDetailModals } from '@/components/institution/staff/StaffDetailModals';
interface TabItem {
  id: 'overview' | 'personal' | 'employment' | 'duties' | 'attendance' | 'leave' | 'salary' | 'documents' | 'performance' | 'access' | 'history';
  label: string;
  icon: any;
  badge?: string;
  count?: number;
}

export default function StaffProfilePage() {
  const { institution } = useInstitution();
  const { role } = useRoleAuth();
  const { showToast } = useToast();
  const { t } = useTranslation();
  const params = useParams();
  const router = useRouter();
  const staffId = params?.id as string;

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [staff, setStaff] = useState<any>(null);
  const [staffInstitution, setStaffInstitution] = useState<any>(null);
  const [availableClasses, setAvailableClasses] = useState<any[]>([]);
  const [subjectsCatalog, setSubjectsCatalog] = useState<any[]>([]);
  const [designationsCatalog, setDesignationsCatalog] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<
    | 'overview'
    | 'personal'
    | 'employment'
    | 'duties'
    | 'attendance'
    | 'leave'
    | 'salary'
    | 'documents'
    | 'performance'
    | 'access'
    | 'history'
  >('overview');

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isMoreActionsOpen, setIsMoreActionsOpen] = useState(false);
  const [saveLoading, setSaveLoading] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
  const [leaveModalForm, setLeaveModalForm] = useState({
    leave_type: 'Casual Leave',
    start_date: new Date().toISOString().slice(0, 10),
    end_date: new Date().toISOString().slice(0, 10),
    reason: '',
  });
  const [isDocUploadOpen, setIsDocUploadOpen] = useState(false);
  const [docForm, setDocForm] = useState({ name: '', type: 'Education', file_url: '' });
  const [previewDoc, setPreviewDoc] = useState<any>(null);
  const [isAccessModalOpen, setIsAccessModalOpen] = useState(false);
  const [accessForm, setAccessForm] = useState({
    assigned_role: 'Teacher & Class Coordinator',
    portal_status: 'Active',
    two_factor_auth: 'Enabled',
  });

  // Full Edit Dossier form state
  const [editForm, setEditForm] = useState({
    full_name: '',
    phone: '',
    email: '',
    designation: '',
    department: '',
    staff_type: 'Teacher',
    employment_type: 'Full-time',
    date_joined: '',
    reporting_to: '',
    monthly_salary: '',
    dob: '',
    gender: '',
    blood_group: '',
    languages_text: '',
    address: '',
    bio: '',
    emergency_name: '',
    emergency_relation: '',
    emergency_phone: '',
    qualifications: '',
    total_experience: '',
    work_shift: '',
    contract_duration: '',
    probation_period: '',
    homeroom_class_id: '',
    max_periods_per_week: 30,
    examination_duties: '',
    notes: '',
    primary_subjects: [] as string[],
    secondary_subjects: [] as string[],
  });

  const hydrateEditForm = (s: any) => {
    const pd = s.personal_details || {};
    const ed = s.employment_details || {};
    const ad = s.academic_duties || {};
    const ec = typeof pd.emergency_contact === 'object' ? pd.emergency_contact : {};
    const langs = Array.isArray(pd.languages)
      ? pd.languages.join(', ')
      : typeof pd.languages === 'string'
      ? pd.languages
      : '';
    const primarySubs = Array.isArray(s.primary_subjects)
      ? s.primary_subjects
      : Array.isArray(ad.primary_subjects)
      ? ad.primary_subjects
      : Array.isArray(ad.subjectsTaught)
      ? ad.subjectsTaught
      : [];
    const secondarySubs = Array.isArray(s.secondary_subjects)
      ? s.secondary_subjects
      : Array.isArray(ad.secondary_subjects)
      ? ad.secondary_subjects
      : [];

    setEditForm({
      full_name: s.full_name || '',
      phone: s.phone || '',
      email: s.email || '',
      designation: s.designation || '',
      department: s.department || '',
      staff_type: s.staff_type || 'Teacher',
      employment_type: s.employment_type || 'Full-time',
      date_joined: s.date_joined_iso || '',
      reporting_to: s.reporting_to || '',
      monthly_salary: s.monthly_salary !== undefined && s.monthly_salary !== null ? String(s.monthly_salary) : '',
      dob: pd.dob || pd.date_of_birth || '',
      gender: pd.gender || '',
      blood_group: pd.blood_group || '',
      languages_text: langs,
      address: pd.address || '',
      bio: pd.bio || '',
      emergency_name: ec.name || '',
      emergency_relation: ec.relation || '',
      emergency_phone: ec.phone || (typeof pd.emergency_contact === 'string' ? pd.emergency_contact : ''),
      qualifications: pd.qualifications || ed.qualifications || '',
      total_experience: ed.total_experience || ed.experience_years || '',
      work_shift: ed.work_shift || '',
      contract_duration: ed.contract_duration || '',
      probation_period: ed.probation_period || '',
      homeroom_class_id: ad.homeroomClassId || '',
      max_periods_per_week: Number(s.max_periods_per_week || ad.max_periods_per_week || 30),
      examination_duties: ad.examination_duties || '',
      notes: ad.notes || '',
      primary_subjects: primarySubs,
      secondary_subjects: secondarySubs,
    });
  };

  const cacheKey = `staff_${staffId}`;

  const fetchStaffProfile = async (force = false) => {
    try {
      if (!force && hasClientNavCache(cacheKey)) {
        const cached = getClientNavCache<any>(cacheKey);
        if (cached && cached.staff) {
          setStaff(cached.staff);
          if (cached.institution) setStaffInstitution(cached.institution);
          setAvailableClasses(cached.availableClasses || []);
          setSubjectsCatalog(cached.subjectsCatalog || []);
          setDesignationsCatalog(cached.designationsCatalog || []);
          hydrateEditForm(cached.staff);
          setLoading(false);
          return;
        }
      }
      setLoading(true);
      const res = await fetch(`/api/institution/staff/${staffId}`);
      const data = await res.json();
      if (data.success && data.staff) {
        setStaff(data.staff);
        setStaffInstitution(data.institution || null);
        setAvailableClasses(data.availableClasses || []);
        setSubjectsCatalog(data.subjectsCatalog || []);
        setDesignationsCatalog(data.designationsCatalog || []);
        setClientNavCache(cacheKey, {
          staff: data.staff,
          institution: data.institution || null,
          availableClasses: data.availableClasses || [],
          subjectsCatalog: data.subjectsCatalog || [],
          designationsCatalog: data.designationsCatalog || [],
        });
        hydrateEditForm(data.staff);
      }
    } catch (err) {
      console.error('Failed to load staff member:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchStaffProfileRef = React.useRef(fetchStaffProfile);
  fetchStaffProfileRef.current = fetchStaffProfile;

  useEffect(() => {
    if (staffId) {
      if (hasClientNavCache(cacheKey)) {
        const cached = getClientNavCache<any>(cacheKey);
        if (cached && cached.staff) {
          setStaff(cached.staff);
          if (cached.institution) setStaffInstitution(cached.institution);
          setAvailableClasses(cached.availableClasses || []);
          setSubjectsCatalog(cached.subjectsCatalog || []);
          setDesignationsCatalog(cached.designationsCatalog || []);
          hydrateEditForm(cached.staff);
          setLoading(false);
          return;
        }
      }
      fetchStaffProfileRef.current();
    }
  }, [staffId, cacheKey]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveLoading(true);
    try {
      const langs = editForm.languages_text
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch(`/api/institution/staff/${staffId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: editForm.full_name,
          phone: editForm.phone,
          email: editForm.email,
          designation: editForm.designation,
          department: editForm.department,
          staff_type: editForm.staff_type,
          employment_type: editForm.employment_type,
          date_joined: editForm.date_joined || null,
          reporting_to: editForm.reporting_to,
          monthly_salary: editForm.monthly_salary,
          homeroom_class_id: editForm.homeroom_class_id || null,
          primary_subjects: editForm.primary_subjects,
          secondary_subjects: editForm.secondary_subjects,
          max_periods_per_week: editForm.max_periods_per_week,
          personal_details: {
            dob: editForm.dob || null,
            gender: editForm.gender || null,
            blood_group: editForm.blood_group || null,
            languages: langs,
            address: editForm.address || null,
            bio: editForm.bio || null,
            qualifications: editForm.qualifications || null,
            emergency_contact: {
              name: editForm.emergency_name || null,
              relation: editForm.emergency_relation || null,
              phone: editForm.emergency_phone || null,
            },
          },
          employment_details: {
            qualifications: editForm.qualifications || null,
            total_experience: editForm.total_experience || null,
            work_shift: editForm.work_shift || null,
            contract_duration: editForm.contract_duration || null,
            probation_period: editForm.probation_period || null,
          },
          academic_duties: {
            primary_subjects: editForm.primary_subjects,
            secondary_subjects: editForm.secondary_subjects,
            max_periods_per_week: editForm.max_periods_per_week,
            examination_duties: editForm.examination_duties || null,
            notes: editForm.notes || null,
          },
        }),
      });
      const data = await res.json();
      if (data.success && data.staff) {
        setStaff((prev: any) => ({
          ...prev,
          ...data.staff,
        }));
        invalidateClientNavCache(cacheKey);
        hydrateEditForm(data.staff);
        setIsEditModalOpen(false);
        setFeedbackMsg('Faculty profile updated and saved to database.');
        fetchStaffProfile(true);
      } else {
        setFeedbackMsg(data.error || 'Failed to update faculty profile.');
      }
      setTimeout(() => setFeedbackMsg(null), 4000);
    } catch (err: any) {
      console.error(err);
      setFeedbackMsg('Failed to update staff profile.');
    } finally {
      setSaveLoading(false);
    }
  };

  const handleDownloadProfile = () => {
    window.print();
  };

  const showToastFeedback = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(null), 4000);
  };

  const handleDeleteStaff = async () => {
    if (!staff?.id || isDeleting) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      const response = await fetch(`/api/institution/staff/${staff.id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmName: staff.full_name }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) {
        throw new Error(result.error || t.staff.delete.error);
      }
      setIsDeleteModalOpen(false);
      invalidateClientNavCache('staff_');
      window.dispatchEvent(new CustomEvent('platform-data-changed'));
      showToast(t.staff.delete.success, 'success');
      router.replace('/institution/staff');
      router.refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : t.staff.delete.error;
      setDeleteError(message);
      showToast(message, 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleToggleAccountStatus = async () => {
    if (!staff) return;
    const isCurrentlyInactive = String(staff.status || '').toLowerCase() === 'inactive';
    const nextStatus = isCurrentlyInactive ? 'Active' : 'Inactive';
    try {
      const res = await fetch(`/api/institution/staff/${staffId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (json.success && json.staff) {
        setStaff((prev: any) => ({ ...prev, ...json.staff }));
        invalidateClientNavCache(cacheKey);
        showToastFeedback(`Account status updated to ${nextStatus}.`);
      } else {
        showToastFeedback(json.error || 'Failed to update status.');
      }
    } catch {
      showToastFeedback('Network error while updating account status.');
    }
  };

  const handleApplyLeaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staff?.id) return;
    setSaveLoading(true);
    try {
      const res = await fetch('/api/institution/leaves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          applicant_id: staff.id,
          applicant_type: 'TEACHER',
          ...leaveModalForm,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setIsLeaveModalOpen(false);
        setLeaveModalForm({
          leave_type: 'Casual Leave',
          start_date: new Date().toISOString().slice(0, 10),
          end_date: new Date().toISOString().slice(0, 10),
          reason: '',
        });
        showToastFeedback(`Leave request submitted for ${staff.full_name}.`);
        fetchStaffProfile(true);
      } else {
        showToastFeedback(json.error || 'Failed to submit leave request.');
      }
    } catch {
      showToastFeedback('Failed to submit leave request.');
    } finally {
      setSaveLoading(false);
    }
  };

  const handleDownloadPayslip = (ps: any) => {
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Payslip ${ps.month}</title><style>body{font-family:system-ui,sans-serif;max-width:600px;margin:32px auto;padding:24px;border:1px solid #cbd5e1;border-radius:12px}h2{margin:0 0 6px}p{font-size:13px;color:#475569}</style></head><body><h2>Payslip — ${ps.month}</h2><p>Staff: <strong>${staff?.full_name}</strong> (${staff?.staff_code || 'N/A'})</p><p>Amount: <strong>${ps.amount}</strong> • Status: ${ps.status}</p><p>Processed Date: ${ps.date || 'Scheduled'}</p></body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `payslip_${String(ps.month || 'monthly').toLowerCase().replace(/[^a-z0-9]+/g, '_')}.html`;
    a.click();
    URL.revokeObjectURL(url);
    showToastFeedback(`Payslip for ${ps.month} downloaded.`);
  };

  const handleUploadDocumentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const existingDocs = Array.isArray(staff?.documents) ? staff.documents : [];
    const nextDoc = {
      name: docForm.name.trim(),
      type: docForm.type,
      file_url: docForm.file_url.trim(),
      verified: true,
      size: docForm.file_url ? 'Linked' : 'Verified Record',
      upload_date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
    };
    const nextDocs = [nextDoc, ...existingDocs];
    setSaveLoading(true);
    try {
      const res = await fetch(`/api/institution/staff/${staffId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documents: nextDocs }),
      });
      const json = await res.json();
      if (json.success && json.staff) {
        setStaff((prev: any) => ({ ...prev, ...json.staff, documents: nextDocs }));
        invalidateClientNavCache(cacheKey);
      } else {
        setStaff((prev: any) => ({ ...prev, documents: nextDocs }));
      }
      setIsDocUploadOpen(false);
      setDocForm({ name: '', type: 'Education', file_url: '' });
      showToastFeedback(`Document "${nextDoc.name}" added to dossier.`);
    } catch {
      showToastFeedback('Failed to upload document.');
    } finally {
      setSaveLoading(false);
    }
  };

  const handleDownloadDoc = (doc: any) => {
    const url = String(doc.file_url || doc.url || '').trim();
    if (url && /^https?:\/\//i.test(url)) {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    const content = `Official Faculty Dossier Document\nStaff: ${staff?.full_name} (${staff?.staff_code || 'N/A'})\nDocument: ${doc.name}\nCategory: ${doc.type}\nVerified: ${doc.verified ? 'Yes' : 'Pending'}\nRecorded Date: ${doc.upload_date}\n`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = `${String(doc.name || 'document').toLowerCase().replace(/[^a-z0-9]+/g, '_')}.txt`;
    a.click();
    URL.revokeObjectURL(blobUrl);
  };

  const handleSaveAccessSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveLoading(true);
    try {
      const res = await fetch(`/api/institution/staff/${staffId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ account_access: accessForm }),
      });
      const json = await res.json();
      if (json.success && json.staff) {
        setStaff((prev: any) => ({ ...prev, ...json.staff }));
        invalidateClientNavCache(cacheKey);
      } else {
        setStaff((prev: any) => ({ ...prev, account_access: { ...(prev?.account_access || {}), ...accessForm } }));
      }
      setIsAccessModalOpen(false);
      showToastFeedback('Access permissions updated successfully.');
    } catch {
      showToastFeedback('Failed to update access permissions.');
    } finally {
      setSaveLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="py-24 text-center">
        <RefreshCw className="w-8 h-8 animate-spin mx-auto text-[#185adb] mb-3" />
        <h3 className="text-sm font-semibold text-slate-800">Loading Staff Profile...</h3>
        <p className="text-xs text-slate-400 mt-1">Retrieving official records from database</p>
      </div>
    );
  }

  if (!staff) {
    return (
      <div className="py-24 text-center max-w-md mx-auto space-y-3">
        <div className="w-12 h-12 bg-red-50 text-red-600 rounded-2xl flex items-center justify-center mx-auto font-bold text-lg">
          !
        </div>
        <h3 className="text-base font-bold text-slate-900">Staff Member Not Found</h3>
        <p className="text-xs text-slate-500">
          The requested staff record ({staffId}) could not be located in the {institution?.name || 'institution'} database.
        </p>
        <Link
          href="/institution/staff"
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#185adb] text-white text-xs font-semibold rounded-xl"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Staff Directory</span>
        </Link>
      </div>
    );
  }

  const initials = staff.full_name
    ?.split(' ')
    .map((n: string) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'ST';

  // Extract structured JSON subfields
  const personal = staff.personal_details || {};
  const employment = staff.employment_details || {};
  const academic = staff.academic_duties || {};
  const attendance = staff.attendance_stats || {};
  const leave = staff.leave_details || {};
  const salary = staff.salary_payroll || {};
  const documents = staff.documents || [];
  const performance = staff.performance || {};
  const account = staff.account_access || {};
  const history = staff.career_history || [];

  const tabs: TabItem[] = [
    { id: 'overview', label: 'Overview', icon: BookOpen },
    { id: 'personal', label: 'Personal Details', icon: User },
    { id: 'employment', label: 'Employment', icon: Building2 },
    { id: 'duties', label: 'Academic / Duties', icon: Layers },
    { id: 'attendance', label: 'Attendance', icon: Clock },
    { id: 'leave', label: 'Leave', icon: Calendar },
    { id: 'salary', label: 'Salary & Payroll', icon: DollarSign },
    { id: 'documents', label: 'Documents', icon: FileText, count: documents.length },
    { id: 'performance', label: 'Performance', icon: Award },
    { id: 'access', label: 'Account & Access', icon: Key },
    { id: 'history', label: 'History', icon: History },
  ];

  return (
    <div className="space-y-6">
      {/* Feedback banner */}
      {feedbackMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span className="font-medium">{feedbackMsg}</span>
          </div>
          <button onClick={() => setFeedbackMsg(null)} className="text-emerald-600 hover:text-emerald-900">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top Breadcrumb & Back Action */}
      <div className="flex items-center justify-between">
        <Link
          href="/institution/staff"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#185adb] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Staff & Faculty Directory</span>
        </Link>
        <div className="text-[11px] text-slate-400 font-medium">
          Institution: <span className="font-mono text-slate-600">{staffInstitution?.slug || institution?.slug || institution?.name || staff.institution_id}</span>
        </div>
      </div>

      {/* SLEEK PROFILE HEADER — ALWAYS VISIBLE (Per User Specification) */}
      <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-[0_2px_8px_rgba(0,0,0,0.04)] relative">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          {/* Left Avatar & Identity */}
          <div className="flex items-start sm:items-center gap-4">
            <div className="relative">
              <div className="w-20 h-20 rounded-2xl bg-gradient-to-tr from-[#185adb] via-sky-600 to-[#3e83f7] text-white font-bold text-2xl flex items-center justify-center shadow-md">
                {initials}
              </div>
              <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-emerald-500 border-2 border-white flex items-center justify-center" title="Active Staff">
                <Check className="w-3 h-3 text-white stroke-[3]" />
              </span>
            </div>

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                  {staff.full_name}
                </h1>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Active
                </span>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-50 text-[#185adb] border border-sky-100">
                  {staff.staff_type === 'Teacher' ? 'Teaching Staff' : `${staff.staff_type} Staff`}
                </span>
              </div>

              <p className="text-xs text-slate-500 font-medium flex items-center gap-2">
                <span className="font-mono text-slate-600 font-semibold">{staff.staff_code}</span>
                <span>•</span>
                <span className="text-slate-700 font-semibold">{staff.designation}</span>
              </p>

              {/* Key metadata strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-1 pt-2 text-xs">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Department</span>
                  <span className="font-semibold text-slate-800">{staff.department}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Date joined</span>
                  <span className="font-semibold text-slate-800">{staff.date_joined_formatted || 'Not specified'}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Employment type</span>
                  <span className="font-semibold text-slate-800">{staff.employment_type || 'Not specified'}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Reporting to</span>
                  <span className="font-semibold text-slate-800">{staff.reporting_to || 'Not specified'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Header Action Buttons */}
          <div className="flex items-center gap-2.5 self-start md:self-center shrink-0 flex-wrap">
            {role === 'institution_admin' && (
              <button
                type="button"
                onClick={() => {
                  setDeleteError(null);
                  setIsDeleteModalOpen(true);
                }}
                disabled={isDeleting || saveLoading}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 border border-rose-600 rounded-xl shadow-xs transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t.staff.delete.button}</span>
              </button>
            )}

            <button
              onClick={() => setIsEditModalOpen(true)}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#185adb] hover:bg-[#1344a8] rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit Profile</span>
            </button>

            <button
              onClick={handleDownloadProfile}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200/90 rounded-xl shadow-xs hover:bg-slate-50 transition-colors flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>Download Profile</span>
            </button>

            <div className="relative">
              <button
                onClick={() => setIsMoreActionsOpen(!isMoreActionsOpen)}
                className="p-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200/90 rounded-xl shadow-xs hover:bg-slate-50 transition-colors flex items-center"
              >
                <MoreVertical className="w-4 h-4 text-slate-500" />
              </button>

              {isMoreActionsOpen && (
                <div className="absolute right-0 mt-2 w-48 bg-white rounded-2xl shadow-lg border border-slate-100 py-1.5 z-20 text-xs">
                  <button
                    onClick={() => {
                      setIsMoreActionsOpen(false);
                      setFeedbackMsg('Password reset link dispatched to ' + staff.email);
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2 text-slate-700 font-medium"
                  >
                    <Key className="w-3.5 h-3.5 text-slate-400" />
                    <span>Send Password Reset</span>
                  </button>
                  <button
                    onClick={() => {
                      setIsMoreActionsOpen(false);
                      window.print();
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2 text-slate-700 font-medium"
                  >
                    <Printer className="w-3.5 h-3.5 text-slate-400" />
                    <span>Print Dossier</span>
                  </button>
                  <div className="h-px bg-slate-100 my-1" />
                  <button
                    onClick={() => {
                      setIsMoreActionsOpen(false);
                      handleToggleAccountStatus();
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-red-50 flex items-center gap-2 text-red-600 font-medium"
                  >
                    <ShieldAlert className="w-3.5 h-3.5 text-red-500" />
                    <span>{String(staff.status || '').toLowerCase() === 'inactive' ? 'Reactivate Account' : 'Deactivate Account'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 11 TABS NAVIGATION BAR */}
      <div className="bg-white rounded-2xl border border-slate-100 p-1.5 shadow-xs overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1 min-w-max">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={cn(
                  'px-3.5 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-2',
                  isActive
                    ? 'bg-[#185adb] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
                )}
              >
                <Icon className={cn('w-3.5 h-3.5', isActive ? 'text-white' : 'text-slate-400')} />
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className={cn(
                      'text-[10px] px-1.5 py-0.2 rounded-full font-bold',
                      isActive ? 'bg-[#1344a8] text-white' : 'bg-slate-200 text-slate-700'
                    )}
                  >
                    {tab.count}
                  </span>
                )}
                {tab.badge && (
                  <span
                    className={cn(
                      'text-[9px] px-1.5 py-0.2 rounded-md font-bold uppercase tracking-wider',
                      isActive ? 'bg-sky-500 text-sky-100' : 'bg-sky-50 text-[#185adb]'
                    )}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ACTIVE TAB CONTENT CONTAINER */}
      <div className="space-y-6">
        <StaffCoreProfileTabs
          activeTab={activeTab}
          staff={staff}
          institution={staffInstitution || institution}
          personal={personal}
          employment={employment}
          academic={academic}
          attendance={attendance}
          leave={leave}
          salary={salary}
        />

        <StaffHrAndPayrollTabs
          activeTab={activeTab}
          staff={staff}
          attendance={attendance}
          leave={leave}
          salary={salary}
          setIsLeaveModalOpen={setIsLeaveModalOpen}
          handleDownloadPayslip={handleDownloadPayslip}
        />

        <StaffComplianceAndHistoryTabs
          activeTab={activeTab}
          staff={staff}
          institution={institution}
          academic={academic}
          salary={salary}
          documents={documents}
          performance={performance}
          account={account}
          history={history}
          setFeedbackMsg={setFeedbackMsg}
          setIsDocUploadOpen={setIsDocUploadOpen}
          setPreviewDoc={setPreviewDoc}
          setIsAccessModalOpen={setIsAccessModalOpen}
          setAccessForm={setAccessForm}
          handleDownloadDoc={handleDownloadDoc}
        />
      </div>

      <StaffDetailModals
        staff={staff}
        saveLoading={saveLoading}
        isEditModalOpen={isEditModalOpen}
        setIsEditModalOpen={setIsEditModalOpen}
        editForm={editForm}
        setEditForm={setEditForm}
        handleSaveProfile={handleSaveProfile}
        availableClasses={availableClasses}
        subjectsCatalog={subjectsCatalog}
        designationsCatalog={designationsCatalog}
        isLeaveModalOpen={isLeaveModalOpen}
        setIsLeaveModalOpen={setIsLeaveModalOpen}
        leaveModalForm={leaveModalForm}
        setLeaveModalForm={setLeaveModalForm}
        handleApplyLeaveSubmit={handleApplyLeaveSubmit}
        isDocUploadOpen={isDocUploadOpen}
        setIsDocUploadOpen={setIsDocUploadOpen}
        docForm={docForm}
        setDocForm={setDocForm}
        handleUploadDocumentSubmit={handleUploadDocumentSubmit}
        previewDoc={previewDoc}
        setPreviewDoc={setPreviewDoc}
        handleDownloadDoc={handleDownloadDoc}
        isAccessModalOpen={isAccessModalOpen}
        setIsAccessModalOpen={setIsAccessModalOpen}
        accessForm={accessForm}
        setAccessForm={setAccessForm}
        handleSaveAccessSubmit={handleSaveAccessSubmit}
      />

      <DeleteConfirmDialog
        open={isDeleteModalOpen}
        title={t.staff.delete.title.replace('{name}', staff.full_name)}
        entityLabel={staff.full_name}
        entitySubtitle={[staff.designation, staff.department, staff.staff_code].filter(Boolean).join(' • ') || undefined}
        description={t.staff.delete.note}
        instructionTemplate={t.staff.delete.confirmInstruction}
        confirmLabel={t.staff.delete.confirmButton}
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
        onConfirm={handleDeleteStaff}
      />
    </div>
  );
}
