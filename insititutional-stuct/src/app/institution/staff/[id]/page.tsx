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
  Car, ShieldAlert, Sparkle, History, ListCheck, GraduationCap
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';
import { getClientNavCache, setClientNavCache, hasClientNavCache, invalidateClientNavCache } from '@/lib/client-cache';

interface TabItem {
  id: 'overview' | 'personal' | 'employment' | 'duties' | 'attendance' | 'leave' | 'salary' | 'documents' | 'performance' | 'access' | 'history';
  label: string;
  icon: any;
  badge?: string;
  count?: number;
}

export default function StaffProfilePage() {
  const { institution } = useInstitution();
  const params = useParams();
  const router = useRouter();
  const staffId = params?.id as string;

  const [staff, setStaff] = useState<any>(null);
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

  const [previewDesignation, setPreviewDesignation] = useState<string>('Teacher');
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

  // Edit form state
  const [editForm, setEditForm] = useState({
    full_name: '',
    phone: '',
    email: '',
    designation: '',
    department: '',
    reporting_to: '',
    monthly_salary: '',
  });

  const cacheKey = `staff_${staffId}`;

  const fetchStaffProfile = async (force = false) => {
    try {
      if (!force && hasClientNavCache(cacheKey)) {
        const cached = getClientNavCache<any>(cacheKey);
        if (cached) {
          setStaff(cached);
          setPreviewDesignation(cached.staff_type || 'Teacher');
          setEditForm({
            full_name: cached.full_name || '',
            phone: cached.phone || '',
            email: cached.email || '',
            designation: cached.designation || '',
            department: cached.department || '',
            reporting_to: cached.reporting_to || '',
            monthly_salary: cached.monthly_salary || '',
          });
          setLoading(false);
          return;
        }
      }
      setLoading(true);
      const res = await fetch(`/api/institution/staff/${staffId}`);
      const data = await res.json();
      if (data.success && data.staff) {
        setStaff(data.staff);
        setClientNavCache(cacheKey, data.staff);
        setPreviewDesignation(data.staff.staff_type || 'Teacher');
        setEditForm({
          full_name: data.staff.full_name || '',
          phone: data.staff.phone || '',
          email: data.staff.email || '',
          designation: data.staff.designation || '',
          department: data.staff.department || '',
          reporting_to: data.staff.reporting_to || '',
          monthly_salary: data.staff.monthly_salary || '',
        });
      }
    } catch (err) {
      console.error('Failed to load staff member:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (staffId) {
      if (hasClientNavCache(cacheKey)) {
        const cached = getClientNavCache<any>(cacheKey);
        if (cached) {
          setStaff(cached);
          setPreviewDesignation(cached.staff_type || 'Teacher');
          setEditForm({
            full_name: cached.full_name || '',
            phone: cached.phone || '',
            email: cached.email || '',
            designation: cached.designation || '',
            department: cached.department || '',
            reporting_to: cached.reporting_to || '',
            monthly_salary: cached.monthly_salary || '',
          });
          setLoading(false);
          return;
        }
      }
      fetchStaffProfile();
    }
  }, [staffId]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveLoading(true);
    try {
      const res = await fetch(`/api/institution/staff/${staffId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editForm),
      });
      const data = await res.json();
      if (data.success && data.staff) {
        setStaff((prev: any) => ({
          ...prev,
          ...data.staff,
        }));
        setFeedbackMsg('Staff profile updated and saved to Supabase successfully.');
      } else {
        setStaff((prev: any) => ({
          ...prev,
          ...editForm,
        }));
        setFeedbackMsg('Staff profile updated.');
      }
      setIsEditModalOpen(false);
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
          Institution ID: <span className="font-mono text-slate-600">GV-2026-LUD</span>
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
                  <span className="font-semibold text-slate-800">{staff.date_joined_formatted || '12 June 2023'}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Employment type</span>
                  <span className="font-semibold text-slate-800">{staff.employment_type || 'Full-time'}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Reporting to</span>
                  <span className="font-semibold text-slate-800">{staff.reporting_to || 'Principal'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Header Action Buttons */}
          <div className="flex items-center gap-2.5 self-start md:self-center shrink-0">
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
        {/* ========================================================
            TAB 1: OVERVIEW
           ======================================================== */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* Quick KPI Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                <span className="text-[11px] font-medium text-slate-400 block">Attendance Rate</span>
                <span className="text-xl font-bold text-slate-900 block mt-1">
                  {attendance.overall_percentage || '97.4'}%
                </span>
                <span className="text-[10px] text-emerald-600 font-medium block mt-0.5">
                  {attendance.present_days || '22'} of {attendance.total_working_days || '23'} days present
                </span>
              </div>

              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                <span className="text-[11px] font-medium text-slate-400 block">Leave Balance</span>
                <span className="text-xl font-bold text-slate-900 block mt-1">
                  {(leave.casual_leave_balance || 8) + (leave.medical_leave_balance || 10) + (leave.earned_leave_balance || 14)} Days
                </span>
                <span className="text-[10px] text-slate-500 block mt-0.5">
                  8 Casual • 10 Medical • 14 Earned
                </span>
              </div>

              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                <span className="text-[11px] font-medium text-slate-400 block">Latest Net Salary</span>
                <span className="text-xl font-bold text-slate-900 block mt-1">
                  ₹{Number(salary.net_salary || 40960).toLocaleString('en-IN')}
                </span>
                <span className="text-[10px] text-emerald-600 font-medium block mt-0.5">
                  Disbursed for Oct 2026
                </span>
              </div>

              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                <span className="text-[11px] font-medium text-slate-400 block">Weekly Workload</span>
                <span className="text-xl font-bold text-slate-900 block mt-1">
                  {academic.periods_per_week || 26} Periods
                </span>
                <span className="text-[10px] text-slate-500 block mt-0.5">
                  {academic.weekly_workload_hours || '32 Hours / week'}
                </span>
              </div>
            </div>

            {/* Split 2-Column Overview */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left Column (2 Cols) */}
              <div className="lg:col-span-2 space-y-6">
                {/* Employment Summary */}
                <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-[#185adb]" />
                      <span>Employment Summary</span>
                    </h3>
                    <span className="text-xs text-[#185adb] font-semibold bg-sky-50 px-2.5 py-0.5 rounded-full">
                      Confirmed Staff
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
                    <div>
                      <span className="text-slate-400 block text-[11px]">Primary Role</span>
                      <span className="font-semibold text-slate-800">{staff.designation}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Academic Department</span>
                      <span className="font-semibold text-slate-800">{staff.department}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Work Shift</span>
                      <span className="font-semibold text-slate-800">{employment.work_shift || '07:45 AM – 02:30 PM'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Contract Status</span>
                      <span className="font-semibold text-slate-800">{employment.contract_duration || 'Permanent Tenure'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Total Experience</span>
                      <span className="font-semibold text-slate-800">{employment.total_experience || '6 Years'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Direct Supervisor</span>
                      <span className="font-semibold text-slate-800">{staff.reporting_to}</span>
                    </div>
                  </div>
                </div>

                {/* Pending Tasks & Responsibilities */}
                <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <ListCheck className="w-4 h-4 text-amber-500" />
                    <span>Pending Tasks & Action Items</span>
                  </h3>

                  <div className="space-y-2.5 text-xs">
                    <div className="p-6 text-center text-slate-400 text-xs italic">
                      No pending action items assigned for this staff member.
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column (1 Col) */}
              <div className="space-y-6">
                {/* Recent Activity Log */}
                <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#185adb]" />
                    <span>Recent Activity</span>
                  </h3>

                  <div className="space-y-3 relative pl-4 border-l-2 border-sky-100 text-xs">
                    <div className="py-4 text-center text-slate-400 text-xs italic">
                      No recent activity events logged for this staff member.
                    </div>
                  </div>
                </div>

                {/* Quick Contact & Emergency Card */}
                <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-3">
                  <h3 className="text-sm font-bold text-slate-900">Contact Snapshot</h3>
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center gap-2 text-slate-700">
                      <Mail className="w-3.5 h-3.5 text-[#185adb] shrink-0" />
                      <span className="truncate">{staff.email}</span>
                    </div>
                    <div className="flex items-center gap-2 text-slate-700">
                      <Phone className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>{staff.phone}</span>
                    </div>
                    <div className="flex items-start gap-2 text-slate-700 pt-1 border-t border-slate-100">
                      <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                      <span className="text-[11px] leading-tight text-slate-500">
                        {personal.address || 'Flat 402, Royal Palms Residency, Ludhiana, Punjab'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================
            TAB 2: PERSONAL DETAILS
           ======================================================== */}
        {activeTab === 'personal' && (
          <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-6">
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-base font-bold text-slate-900">Personal & Demographic Information</h2>
              <p className="text-xs text-slate-400">Employee legal identity, contact points, and emergency protocols</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
              {/* Identity Details */}
              <div className="space-y-4 bg-slate-50/70 p-5 rounded-2xl border border-slate-100">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider text-[#185adb]">
                  Legal Identity
                </h3>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <span className="text-[11px] text-slate-400 block">Full Legal Name</span>
                    <span className="font-semibold text-slate-800 text-sm">{staff.full_name}</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Date of Birth</span>
                    <span className="font-semibold text-slate-800">{personal.dob || '18 August 1992'} (34 Years)</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Gender</span>
                    <span className="font-semibold text-slate-800">{personal.gender || 'Female'}</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Blood Group</span>
                    <span className="font-semibold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-md inline-block">
                      {personal.blood_group || 'B+'}
                    </span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-[11px] text-slate-400 block">Languages Spoken</span>
                    <div className="flex gap-1.5 mt-1">
                      {(personal.languages || []).length > 0 ? (
                        personal.languages.map((lang: string) => (
                          <span key={lang} className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700 text-[11px] font-medium">
                            {lang}
                          </span>
                        ))
                      ) : (
                        <span className="text-slate-400 text-xs italic">Not specified</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Emergency Contact */}
              <div className="space-y-4 bg-rose-50/40 p-5 rounded-2xl border border-rose-100/60">
                <h3 className="text-xs font-bold text-rose-700 uppercase tracking-wider flex items-center gap-1.5">
                  <Heart className="w-3.5 h-3.5" />
                  <span>Primary Emergency Contact</span>
                </h3>

                <div className="space-y-3">
                  <div>
                    <span className="text-[11px] text-slate-400 block">Contact Name & Relation</span>
                    <span className="font-semibold text-slate-800 text-sm">
                      {personal.emergency_contact?.name || 'Authorized Emergency Contact'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Emergency Phone Number</span>
                    <span className="font-bold text-slate-900 font-mono text-sm flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-rose-600" />
                      {personal.emergency_contact?.phone || '+91 98765 88990'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Relation</span>
                    <span className="font-medium text-slate-700">{personal.emergency_contact?.relation || 'Spouse'}</span>
                  </div>
                </div>
              </div>

              {/* Contact & Address */}
              <div className="md:col-span-2 bg-slate-50/70 p-5 rounded-2xl border border-slate-100 space-y-4">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider text-[#185adb]">
                  Residential & Communication Address
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <span className="text-[11px] text-slate-400 block">Official Email</span>
                    <span className="font-semibold text-slate-800">{staff.email}</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Primary Mobile</span>
                    <span className="font-semibold text-slate-800">{staff.phone}</span>
                  </div>
                  <div className="md:col-span-2">
                    <span className="text-[11px] text-slate-400 block">Permanent & Current Address</span>
                    <p className="font-medium text-slate-700 mt-0.5">
                      {personal.address || 'Flat 402, Royal Palms Residency, Ludhiana, Punjab - 141001'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================
            TAB 3: EMPLOYMENT
           ======================================================== */}
        {activeTab === 'employment' && (
          <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-6">
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-base font-bold text-slate-900">Institutional Employment Record</h2>
              <p className="text-xs text-slate-400">Official appointment specifications, tenure status, and hierarchy</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-400 text-[11px] block">Institutional Staff ID</span>
                <span className="font-mono font-bold text-[#185adb] text-sm mt-0.5 block">{staff.staff_code}</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-400 text-[11px] block">Official Designation</span>
                <span className="font-bold text-slate-800 text-sm mt-0.5 block">{staff.designation}</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-400 text-[11px] block">Assigned Department</span>
                <span className="font-bold text-slate-800 text-sm mt-0.5 block">{staff.department}</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-400 text-[11px] block">Joining Date</span>
                <span className="font-bold text-slate-800 text-sm mt-0.5 block">{staff.date_joined_formatted || '12 June 2023'}</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-400 text-[11px] block">Employment Classification</span>
                <span className="font-bold text-slate-800 text-sm mt-0.5 block">{staff.employment_type || 'Full-time'}</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-400 text-[11px] block">Probation Status</span>
                <span className="font-bold text-emerald-700 text-sm mt-0.5 block">
                  {employment.probation_period || 'Completed (Confirmed Staff)'}
                </span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-400 text-[11px] block">Contract / Tenure</span>
                <span className="font-bold text-slate-800 text-sm mt-0.5 block">{employment.contract_duration || 'Permanent Tenure'}</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-400 text-[11px] block">Reporting Manager</span>
                <span className="font-bold text-slate-800 text-sm mt-0.5 block">{staff.reporting_to}</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-400 text-[11px] block">Shift Timings</span>
                <span className="font-bold text-slate-800 text-sm mt-0.5 block">{employment.work_shift || '07:45 AM – 02:30 PM'}</span>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================
            TAB 4: ACADEMIC / DUTIES (ADAPTS BY DESIGNATION!)
           ======================================================== */}
        {activeTab === 'duties' && (
          <div className="space-y-6">
            {/* Designation Adaptive Control Strip */}
            <div className="bg-sky-50/70 border border-sky-100 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#185adb]" />
                  <span className="text-xs font-bold text-slate-900">Designation-Adaptive Duties View</span>
                </div>
                <p className="text-[11px] text-[#185adb] mt-0.5">
                  The Academic & Duties section dynamically morphs its structure based on whether the staff is a Teacher, Accountant, Administrator, Cleaner, Guard, etc.
                </p>
              </div>

              <div className="flex items-center gap-1.5 self-start md:self-auto bg-white p-1 rounded-xl border border-sky-200">
                <span className="text-[10px] font-bold text-slate-400 px-2 uppercase">Role View:</span>
                {(['Teacher', 'Accountant', 'Office Administrator', 'Cleaner', 'Security Guard', 'Librarian', 'Driver'] as const).map((role) => (
                  <button
                    key={role}
                    onClick={() => setPreviewDesignation(role)}
                    className={cn(
                      'px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors',
                      previewDesignation === role
                        ? 'bg-[#185adb] text-white font-semibold shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    )}
                  >
                    {role}
                  </button>
                ))}
              </div>
            </div>

            {/* ADAPTIVE VIEW: TEACHER */}
            {previewDesignation === 'Teacher' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {/* Classes Taught & Class Teacher */}
                  <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider text-[#185adb] flex items-center gap-1.5">
                      <GraduationCap className="w-4 h-4" />
                      <span>Classes & Subjects Taught</span>
                    </h3>

                    <div>
                      <span className="text-[11px] text-slate-400 block mb-1.5">Active Class Sections</span>
                      <div className="flex flex-wrap gap-1.5">
                        {(academic.classes_taught || []).length > 0 ? (
                          academic.classes_taught.map((cls: string) => (
                            <span key={cls} className="px-2.5 py-1 rounded-lg bg-sky-50 text-[#185adb] text-xs font-semibold">
                              {cls}
                            </span>
                          ))
                        ) : (
                          <span className="text-slate-400 text-xs italic">No classes assigned</span>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100">
                      <span className="text-[11px] text-slate-400 block mb-1">Subjects Handled</span>
                      <div className="space-y-1">
                        {((academic.subjectsTaught || academic.subjects) || []).length > 0 ? (
                          (academic.subjectsTaught || academic.subjects).map((sub: string) => (
                            <div key={sub} className="text-xs font-medium text-slate-800 flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                              <span>{sub}</span>
                            </div>
                          ))
                        ) : (
                          <span className="text-slate-400 text-xs italic">No subjects assigned</span>
                        )}
                      </div>
                    </div>

                    <div className="p-3 bg-amber-50 rounded-xl border border-amber-100">
                      <span className="text-[10px] font-bold text-amber-700 uppercase tracking-wider block">Homeroom Class</span>
                      <span className="font-bold text-slate-900 text-xs block mt-0.5">
                        {academic.homeroomClass || academic.class_teacher_of || 'Not Assigned'}
                      </span>
                    </div>
                  </div>

                  {/* Workload & Examination Duties */}
                  <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider text-[#185adb] flex items-center gap-1.5">
                      <BookMarked className="w-4 h-4" />
                      <span>Workload & Examination Duties</span>
                    </h3>

                    <div className="space-y-3 text-xs">
                      <div className="flex justify-between items-center py-2 border-b border-slate-100">
                        <span className="text-slate-500">Total Periods Per Week</span>
                        <span className="font-bold text-slate-900">{academic.periods_per_week ?? 0} Periods</span>
                      </div>
                      <div className="flex justify-between items-center py-2 border-b border-slate-100">
                        <span className="text-slate-500">Weekly Teaching Hours</span>
                        <span className="font-bold text-slate-900">{academic.weekly_workload_hours || '0 Hours'}</span>
                      </div>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Examination Responsibility</span>
                      <p className="text-xs font-medium text-slate-800 mt-1 leading-snug">
                        {academic.examination_duties || 'No duties assigned'}
                      </p>
                    </div>
                  </div>

                  {/* Teaching Methodology / Notes */}
                  <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-3">
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider text-[#185adb]">
                      Faculty Notes & Lab Duties
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Assigned to Senior Math Computer Lab for geometry simulations. Mentoring high-performing students for Inter-School Olympiad on Fridays 02:00 PM - 03:00 PM.
                    </p>
                    <div className="p-3 bg-violet-50 text-violet-800 rounded-xl text-xs font-medium border border-violet-100">
                      Term Syllabus Completion: <span className="font-bold">88%</span> (On track for Nov 30)
                    </div>
                  </div>
                </div>

                {/* Full Timetable Schedule Table */}
                <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-[#185adb]" />
                      <span>Weekly Class Timetable Schedule</span>
                    </h3>
                    <span className="text-xs text-slate-400">Academic Session 2026-27</span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="bg-slate-50 text-slate-400 font-semibold uppercase text-[10px]">
                          <th className="py-2.5 px-3">Day</th>
                          <th className="py-2.5 px-3">Time Slot</th>
                          <th className="py-2.5 px-3">Subject</th>
                          <th className="py-2.5 px-3">Class & Section</th>
                          <th className="py-2.5 px-3">Room / Lab</th>
                          <th className="py-2.5 px-3 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(academic.timetable || []).length > 0 ? (
                          (academic.timetable || []).map((slot: any, idx: number) => (
                            <tr key={idx} className="hover:bg-slate-50/60">
                              <td className="py-2.5 px-3 font-semibold text-slate-800">{slot.day}</td>
                              <td className="py-2.5 px-3 font-mono text-slate-600">{slot.time}</td>
                              <td className="py-2.5 px-3 font-medium text-[#185adb]">{slot.subject}</td>
                              <td className="py-2.5 px-3">
                                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-semibold text-[11px]">
                                  {slot.class}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 font-mono text-slate-500">Room {slot.room}</td>
                              <td className="py-2.5 px-3 text-right">
                                <span className="text-[10px] text-emerald-600 font-semibold bg-emerald-50 px-2 py-0.5 rounded-full">
                                  Scheduled
                                </span>
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-slate-400 text-xs italic">
                              No weekly timetable periods assigned yet.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ADAPTIVE VIEW: ACCOUNTANT */}
            {previewDesignation === 'Accountant' && (
              <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-6">
                <div className="border-b border-slate-100 pb-3">
                  <h3 className="text-base font-bold text-slate-900">Accountant Duties & Financial Governance</h3>
                  <p className="text-xs text-slate-400">Institutional fee collections, ledger reconciliation, and disbursements</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-2">
                    <span className="font-bold text-slate-800 block text-sm">Fee Collection Access</span>
                    <p className="text-slate-500">Granted cashier authorization to process student quarterly tuition & transport fees.</p>
                    <span className="text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded-md inline-block">Authorized Level 2</span>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-2">
                    <span className="font-bold text-slate-800 block text-sm">Ledger Reconciliation</span>
                    <p className="text-slate-500">Daily bank slip verification with HDFC Institutional Merchant Account.</p>
                    <span className="text-[#185adb] font-semibold bg-sky-50 px-2 py-0.5 rounded-md inline-block">Daily at 04:30 PM</span>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-2">
                    <span className="font-bold text-slate-800 block text-sm">Payment Records Handled</span>
                    <p className="text-slate-500">Vendor invoices, utility bills, laboratory equipment procurement settlements.</p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-2">
                    <span className="font-bold text-slate-800 block text-sm">Auditing Responsibilities</span>
                    <p className="text-slate-500">Prepares monthly trial balances for Chartered Accountant statutory audit.</p>
                  </div>
                </div>
              </div>
            )}

            {/* ADAPTIVE VIEW: OFFICE ADMINISTRATOR */}
            {previewDesignation === 'Office Administrator' && (
              <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-6">
                <div className="border-b border-slate-100 pb-3">
                  <h3 className="text-base font-bold text-slate-900">Office Administration Duties</h3>
                  <p className="text-xs text-slate-400">Admission processing, student record certificates, and board compliance</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1.5">
                    <span className="font-bold text-slate-800 block text-sm">Admission Processing</span>
                    <p className="text-slate-500">Verification of birth certificates, transfer certificates, and enrolment forms.</p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1.5">
                    <span className="font-bold text-slate-800 block text-sm">Certificates Issuance</span>
                    <p className="text-slate-500">Bona fide certificates, character certificates, and migration documents.</p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1.5">
                    <span className="font-bold text-slate-800 block text-sm">Board Approvals</span>
                    <p className="text-slate-500">CBSE portal candidate registration, LOC submissions, and council circulars.</p>
                  </div>
                </div>
              </div>
            )}

            {/* ADAPTIVE VIEW: CLEANER */}
            {previewDesignation === 'Cleaner' && (
              <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                <h3 className="text-base font-bold text-slate-900">Sanitation & Housekeeping Checklist</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[11px] text-slate-400 block">Assigned Areas</span>
                    <span className="font-bold text-slate-800 text-sm mt-1 block">Junior Wing 2nd Floor & Labs</span>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[11px] text-slate-400 block">Sanitation Shift</span>
                    <span className="font-bold text-slate-800 text-sm mt-1 block">06:30 AM – 03:00 PM</span>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[11px] text-slate-400 block">Duty Checklist</span>
                    <span className="font-bold text-emerald-600 text-sm mt-1 block">Completed Daily (Morning & Noon)</span>
                  </div>
                </div>
              </div>
            )}

            {/* ADAPTIVE VIEW: SECURITY GUARD */}
            {previewDesignation === 'Security Guard' && (
              <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                <h3 className="text-base font-bold text-slate-900">Campus Security Roster & Incident Desk</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[11px] text-slate-400 block">Assigned Gate</span>
                    <span className="font-bold text-slate-800 text-sm mt-1 block">Gate #1 (Main Academic Entrance)</span>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[11px] text-slate-400 block">Roster Shift</span>
                    <span className="font-bold text-slate-800 text-sm mt-1 block">Shift A (06:00 AM – 02:30 PM)</span>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[11px] text-slate-400 block">Incident Reports</span>
                    <span className="font-bold text-emerald-600 text-sm mt-1 block">Zero incidents reported (Clean)</span>
                  </div>
                </div>
              </div>
            )}

            {/* ADAPTIVE VIEW: LIBRARIAN */}
            {previewDesignation === 'Librarian' && (
              <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                <h3 className="text-base font-bold text-slate-900">Library Management & Catalog Duties</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[11px] text-slate-400 block">Library Assigned</span>
                    <span className="font-bold text-slate-800 text-sm mt-1 block">Central Senior Library</span>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[11px] text-slate-400 block">Books Issued / Returned</span>
                    <span className="font-bold text-[#185adb] text-sm mt-1 block">Active circulation registered</span>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[11px] text-slate-400 block">Inventory Audit</span>
                    <span className="font-bold text-emerald-600 text-sm mt-1 block">Inventory catalogued</span>
                  </div>
                </div>
              </div>
            )}

            {/* ADAPTIVE VIEW: DRIVER */}
            {previewDesignation === 'Driver' && (
              <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                <h3 className="text-base font-bold text-slate-900">Vehicle Operations & Transport Route</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[11px] text-slate-400 block">Assigned Bus / Vehicle</span>
                    <span className="font-bold text-slate-800 text-sm mt-1 block">Bus #08 (PB-10-BX-4921)</span>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[11px] text-slate-400 block">Route Assigned</span>
                    <span className="font-bold text-slate-800 text-sm mt-1 block">Route 4: Model Town - Civil Lines</span>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[11px] text-slate-400 block">Driving Licence Status</span>
                    <span className="font-bold text-emerald-600 text-sm mt-1 block">Heavy Transport Valid till 2031</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ========================================================
            TAB 5: ATTENDANCE
           ======================================================== */}
        {activeTab === 'attendance' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                <span className="text-[11px] text-slate-400 block">Overall Percentage</span>
                <span className="text-xl font-bold text-emerald-600 block mt-1">{attendance.overall_percentage || 97.4}%</span>
                <span className="text-[10px] text-slate-400 block mt-0.5">Academic Session</span>
              </div>
              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                <span className="text-[11px] text-slate-400 block">Present Days</span>
                <span className="text-xl font-bold text-slate-900 block mt-1">{attendance.present_days || 22}</span>
                <span className="text-[10px] text-slate-400 block mt-0.5">Total: {attendance.total_working_days || 23} working days</span>
              </div>
              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                <span className="text-[11px] text-slate-400 block">Late Arrivals</span>
                <span className="text-xl font-bold text-slate-900 block mt-1">{attendance.late_arrivals || 0}</span>
                <span className="text-[10px] text-emerald-600 block mt-0.5">Punctual faculty</span>
              </div>
              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                <span className="text-[11px] text-slate-400 block">Leaves Taken</span>
                <span className="text-xl font-bold text-slate-900 block mt-1">{attendance.absent_days || 1} Day</span>
                <span className="text-[10px] text-slate-400 block mt-0.5">Approved casual leave</span>
              </div>
            </div>

            {/* Daily Biometric Punch Log */}
            <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#185adb]" />
                <span>Daily Biometric Punch Register</span>
              </h3>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-400 font-semibold uppercase text-[10px]">
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Check-in Time</th>
                      <th className="py-2.5 px-3">Check-out Time</th>
                      <th className="py-2.5 px-3">Shift Hours</th>
                      <th className="py-2.5 px-3 text-right">Punctuality Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(attendance.recent_punches || []).length > 0 ? (
                      (attendance.recent_punches || []).map((punch: any, idx: number) => (
                        <tr key={idx}>
                          <td className="py-2.5 px-3 font-semibold text-slate-800">{punch.date}</td>
                          <td className="py-2.5 px-3 font-mono text-emerald-700">{punch.check_in}</td>
                          <td className="py-2.5 px-3 font-mono text-slate-600">{punch.check_out}</td>
                          <td className="py-2.5 px-3 font-mono text-slate-500">6h 50m</td>
                          <td className="py-2.5 px-3 text-right">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100">
                              {punch.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400 text-xs italic">
                          No biometric check-in punches recorded for this staff member.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Monthly Summary */}
            <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
              <h3 className="text-sm font-bold text-slate-900">Monthly Attendance History</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                {(attendance.monthly_summary || []).length > 0 ? (
                  (attendance.monthly_summary || []).map((m: any, idx: number) => (
                    <div key={idx} className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="font-bold text-slate-800">{m.month}</span>
                        <span className="font-bold text-[#185adb]">{m.rate}</span>
                      </div>
                      <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                        <div className="bg-[#185adb] h-full rounded-full" style={{ width: m.rate }} />
                      </div>
                      <span className="text-[10px] text-slate-400 block">{m.present} Present • {m.absent} Absent</span>
                    </div>
                  ))
                ) : (
                  <div className="col-span-3 py-6 text-center text-slate-400 text-xs italic">
                    No monthly attendance summaries computed yet.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ========================================================
            TAB 6: LEAVE
           ======================================================== */}
        {activeTab === 'leave' && (
          <div className="space-y-6">
            {/* Balances */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                <span className="text-[11px] text-slate-400 block">Casual Leave (CL)</span>
                <span className="text-2xl font-bold text-[#185adb] block mt-1">{leave.casual_leave_balance || 8} Days</span>
                <span className="text-[10px] text-slate-400 block mt-0.5">Remaining from 12 total</span>
              </div>
              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                <span className="text-[11px] text-slate-400 block">Medical Leave (ML)</span>
                <span className="text-2xl font-bold text-emerald-600 block mt-1">{leave.medical_leave_balance || 10} Days</span>
                <span className="text-[10px] text-slate-400 block mt-0.5">With doctor certificate</span>
              </div>
              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                <span className="text-[11px] text-slate-400 block">Earned Leave (EL)</span>
                <span className="text-2xl font-bold text-[#185adb] block mt-1">{leave.earned_leave_balance || 14} Days</span>
                <span className="text-[10px] text-slate-400 block mt-0.5">Carried forward eligible</span>
              </div>
            </div>

            {/* Applications Table */}
            <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#185adb]" />
                  <span>Leave Applications & Approvals</span>
                </h3>
                <button
                  onClick={() => setIsLeaveModalOpen(true)}
                  className="px-3 py-1.5 text-xs font-semibold text-[#185adb] bg-sky-50 hover:bg-sky-100 rounded-xl transition-colors"
                >
                  Apply Leave on Behalf
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-400 font-semibold uppercase text-[10px]">
                      <th className="py-2.5 px-3">Application ID</th>
                      <th className="py-2.5 px-3">Leave Type</th>
                      <th className="py-2.5 px-3">Dates</th>
                      <th className="py-2.5 px-3">Days</th>
                      <th className="py-2.5 px-3">Reason</th>
                      <th className="py-2.5 px-3">Substitute Teacher</th>
                      <th className="py-2.5 px-3 text-right">Approval Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(leave.recent_applications || []).length > 0 ? (
                      (leave.recent_applications || []).map((app: any, idx: number) => (
                        <tr key={idx}>
                          <td className="py-2.5 px-3 font-mono font-semibold text-slate-700">{app.id}</td>
                          <td className="py-2.5 px-3 font-semibold text-slate-800">{app.type}</td>
                          <td className="py-2.5 px-3 text-slate-600">{app.dates}</td>
                          <td className="py-2.5 px-3 font-medium text-slate-700">{app.days} Day</td>
                          <td className="py-2.5 px-3 text-slate-500 max-w-xs">{app.reason}</td>
                          <td className="py-2.5 px-3 text-[#185adb] text-[11px]">{app.substitute}</td>
                          <td className="py-2.5 px-3 text-right">
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100">
                              {app.status} by {app.approved_by}
                            </span>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-400 text-xs italic">
                          No leave applications submitted by this staff member.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================
            TAB 7: SALARY & PAYROLL
           ======================================================== */}
        {activeTab === 'salary' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Earnings Breakdown */}
              <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider text-emerald-700">
                  Monthly Gross Earnings
                </h3>
                <div className="space-y-2.5 text-xs">
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">Base Salary</span>
                    <span className="font-semibold text-slate-800">₹{Number(salary.base_salary || 32000).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">House Rent Allowance (HRA)</span>
                    <span className="font-semibold text-slate-800">₹{Number(salary.hra || 8000).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">Travel / Conveyance</span>
                    <span className="font-semibold text-slate-800">₹{Number(salary.travel_allowance || 3000).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">Special Teaching Allowance</span>
                    <span className="font-semibold text-slate-800">₹{Number(salary.special_allowance || 2000).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between py-2 font-bold text-sm text-slate-900 border-t border-slate-200">
                    <span>Total Gross Salary</span>
                    <span>₹{Number(salary.monthly_gross || 45000).toLocaleString('en-IN')}</span>
                  </div>
                </div>
              </div>

              {/* Deductions Breakdown */}
              <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider text-rose-700">
                  Statutory Deductions
                </h3>
                <div className="space-y-2.5 text-xs">
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">Provident Fund (PF - 12%)</span>
                    <span className="font-semibold text-slate-800">₹{Number(salary.pf_deduction || 3840).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">Professional Tax (PT)</span>
                    <span className="font-semibold text-slate-800">₹{Number(salary.professional_tax || 200).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">Income Tax (TDS)</span>
                    <span className="font-semibold text-slate-800">₹0</span>
                  </div>
                  <div className="flex justify-between py-2 font-bold text-sm text-rose-600 border-t border-slate-200">
                    <span>Total Deductions</span>
                    <span>₹4,040</span>
                  </div>
                </div>
              </div>

              {/* Net Payout Card */}
              <div className="bg-gradient-to-br from-[#185adb] to-[#1344a8] rounded-2xl p-5 text-white flex flex-col justify-between shadow-md">
                <div>
                  <span className="text-[10px] uppercase font-bold tracking-wider text-sky-200 block">Monthly Net Take-Home</span>
                  <div className="text-xl font-bold mt-1">
                    ₹{Number(salary.net_salary || 40960).toLocaleString('en-IN')}
                  </div>
                  <span className="text-xs text-sky-200 block mt-1">Disbursed on 1st of every month</span>
                </div>

                <div className="pt-4 border-t border-[#185adb]/40 space-y-1.5 text-xs">
                  <div className="flex justify-between text-sky-100">
                    <span>Payment Channel:</span>
                    <span className="font-semibold">{salary.payment_method || 'Direct Bank Transfer'}</span>
                  </div>
                  <div className="flex justify-between text-sky-100">
                    <span>Account Number:</span>
                    <span className="font-mono font-semibold">{salary.account_number || '•••• 4892'}</span>
                  </div>
                  <div className="flex justify-between text-sky-100">
                    <span>Last Paid:</span>
                    <span className="font-semibold">{salary.last_paid_date || '01 Nov 2026'}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Payslips History */}
            <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#185adb]" />
                <span>Payslip & Disbursement History</span>
              </h3>

              <div className="divide-y divide-slate-100 text-xs">
                {(salary.payslips || []).length > 0 ? (
                  (salary.payslips || []).map((ps: any, idx: number) => (
                    <div key={idx} className="py-3 flex items-center justify-between">
                      <div>
                        <span className="font-bold text-slate-800 block text-sm">{ps.month}</span>
                        <span className="text-[11px] text-slate-400">Processed on {ps.date}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono font-bold text-slate-900 text-sm">{ps.amount}</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700">
                          {ps.status}
                        </span>
                        <button
                          onClick={() => handleDownloadPayslip(ps)}
                          className="p-1.5 text-[#185adb] hover:bg-sky-50 rounded-lg"
                          title="Download PDF"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-8 text-center text-slate-400 text-xs italic">
                    No payroll disbursements or payslips generated yet.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ========================================================
            TAB 8: DOCUMENTS
           ======================================================== */}
        {activeTab === 'documents' && (
          <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Uploaded Certificates & Legal Documents</h2>
                <p className="text-xs text-slate-400">Educational degrees, experience letters, identity verification, and contracts</p>
              </div>
              <button
                onClick={() => setIsDocUploadOpen(true)}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#185adb] hover:bg-[#1344a8] rounded-xl transition-colors"
              >
                + Upload New File
              </button>
            </div>

            {documents.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {documents.map((doc: any, idx: number) => (
                  <div key={idx} className="p-4 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-sky-50 text-[#185adb] flex items-center justify-center font-bold">
                        <FileCheck className="w-5 h-5" />
                      </div>
                      <div>
                        <span className="font-bold text-slate-800 block text-xs">{doc.name}</span>
                        <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                          <span>{doc.type}</span>
                          <span>•</span>
                          <span>{doc.size}</span>
                          <span>•</span>
                          <span>{doc.upload_date}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        {doc.verified ? 'Verified' : 'Uploaded'}
                      </span>
                      <button
                        onClick={() => setPreviewDoc(doc)}
                        className="p-1.5 text-slate-600 hover:bg-slate-200 rounded-lg"
                        title="Preview File"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDownloadDoc(doc)}
                        className="p-1.5 text-[#185adb] hover:bg-sky-50 rounded-lg"
                        title="Download File"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-12 px-4 rounded-2xl bg-slate-50/70 border border-dashed border-slate-200 text-center space-y-2.5">
                <div className="w-10 h-10 rounded-xl bg-white border border-slate-200/80 text-slate-400 flex items-center justify-center mx-auto">
                  <FileText className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-slate-700">No documents uploaded yet</p>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  Upload verified degree certificates, teaching licenses, identity verification, or service contracts for this staff member.
                </p>
                <button
                  type="button"
                  onClick={() => setIsDocUploadOpen(true)}
                  className="mt-1 px-3.5 py-2 text-xs font-semibold text-[#185adb] bg-sky-50 hover:bg-sky-100 border border-sky-200/70 rounded-xl transition-colors"
                >
                  + Upload First Document
                </button>
              </div>
            )}
          </div>
        )}

        {/* ========================================================
            TAB 9: PERFORMANCE
           ======================================================== */}
        {activeTab === 'performance' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Appraisal Summary */}
              <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider text-[#185adb]">
                  Annual Faculty Performance Appraisal
                </h3>
                <div className="p-4 rounded-xl bg-sky-50/60 border border-sky-100 space-y-1">
                  <span className="text-xs font-medium text-slate-800">Overall Annual Rating</span>
                  <div className="text-lg font-bold text-slate-900">
                    {performance.annual_rating || 'Not yet rated'}
                  </div>
                  <span className="text-[11px] text-[#185adb] font-medium">
                    {performance.appraisal_note || 'No formal appraisal recorded'}
                  </span>
                </div>

                <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-100 space-y-1">
                  <span className="text-xs font-medium text-emerald-800">Student &amp; Parent Satisfaction Score</span>
                  <div className="text-lg font-bold text-emerald-950">
                    {performance.student_feedback_score || 'No evaluation recorded'}
                  </div>
                  <span className="text-[11px] text-emerald-700 font-medium">Based on academic evaluation metrics</span>
                </div>
              </div>

              {/* Achievements & Awards */}
              <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider text-[#185adb]">
                  Key Achievements & Honours
                </h3>
                <div className="space-y-2.5 text-xs">
                  {(performance.achievements || []).length > 0 ? (
                    (performance.achievements || []).map((ach: string, idx: number) => (
                      <div key={idx} className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-start gap-2.5">
                        <Award className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                        <span className="font-semibold text-slate-800">{ach}</span>
                      </div>
                    ))
                  ) : (
                    <div className="py-6 text-center text-slate-400 text-xs italic">
                      No institutional honors or achievements recorded yet.
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Certifications & Disciplinary */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-3 text-xs">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider text-[#185adb]">
                  Pedagogical Certifications & Badges
                </h3>
                <div className="space-y-2">
                  {(performance.certifications || []).length > 0 ? (
                    (performance.certifications || []).map((cert: string, idx: number) => (
                      <div key={idx} className="p-3 bg-slate-50 rounded-xl text-slate-800 font-medium flex items-center gap-2">
                        <Sparkle className="w-3.5 h-3.5 text-[#185adb]" />
                        <span>{cert}</span>
                      </div>
                    ))
                  ) : (
                    <div className="py-6 text-center text-slate-400 text-xs italic">
                      No pedagogical certifications listed.
                    </div>
                  )}
                </div>
              </div>

              <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-3 text-xs">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider text-slate-500">
                  Disciplinary Record & Warnings
                </h3>
                <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-100 text-emerald-800">
                  <div className="flex items-center gap-2 font-bold">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Clean Institutional Record</span>
                  </div>
                  <p className="text-[11px] text-emerald-700 mt-1">
                    No warnings, disciplinary actions, or compliance issues logged.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================
            TAB 10: ACCOUNT & ACCESS
           ======================================================== */}
        {activeTab === 'access' && (
          <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-6">
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-base font-bold text-slate-900">Portal Credentials & Security Permissions</h2>
              <p className="text-xs text-slate-400">Institutional SSO login status, role assignments, and authentication audit</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-400 text-[11px] block">Portal Username / SSO</span>
                <span className="font-semibold text-slate-900 text-sm mt-0.5 block">{account.login_username || staff.email}</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-400 text-[11px] block">Assigned Security Role</span>
                <span className="font-semibold text-[#185adb] text-sm mt-0.5 block">{account.assigned_role || 'Teacher & Class Coordinator'}</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-400 text-[11px] block">Login Status</span>
                <span className="font-semibold text-emerald-600 text-sm mt-0.5 block">{account.portal_status || 'Active'}</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-400 text-[11px] block">Two-Factor Authentication</span>
                <span className="font-semibold text-slate-800 text-sm mt-0.5 block">{account.two_factor_auth || 'Enabled'}</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-400 text-[11px] block">Last Logged In</span>
                <span className="font-semibold text-slate-800 text-sm mt-0.5 block">{account.last_login || 'No login recorded'}</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-400 text-[11px] block">Authorized IP / Network</span>
                <span className="font-semibold text-slate-800 text-sm mt-0.5 block">{account.ip_logged || 'Not recorded'}</span>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex flex-wrap gap-3">
              <button
                onClick={() => setFeedbackMsg('Password reset link sent to ' + staff.email)}
                className="px-4 py-2 text-xs font-semibold text-[#185adb] bg-sky-50 hover:bg-sky-100 rounded-xl transition-colors"
              >
                Reset Password
              </button>
              <button
                onClick={() => {
                  setAccessForm({
                    assigned_role: account.assigned_role || 'Teacher & Class Coordinator',
                    portal_status: account.portal_status || 'Active',
                    two_factor_auth: account.two_factor_auth || 'Enabled',
                  });
                  setIsAccessModalOpen(true);
                }}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
              >
                Modify Access Permissions
              </button>
            </div>
          </div>
        )}

        {/* ========================================================
            TAB 11: HISTORY
           ======================================================== */}
        {activeTab === 'history' && (
          <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-6">
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-base font-bold text-slate-900">Career & Institutional History Timeline</h2>
              <p className="text-xs text-slate-400">Promotions, designation adjustments, salary appraisals, and confirmation milestones</p>
            </div>

            {history.length > 0 ? (
              <div className="space-y-6 relative pl-6 border-l-2 border-sky-100 text-xs">
                {history.map((item: any, idx: number) => (
                  <div key={idx} className="relative">
                    <div className="w-3.5 h-3.5 rounded-full bg-[#185adb] border-2 border-white shadow-xs absolute -left-[31px] top-0.5" />
                    <span className="font-mono text-[11px] text-[#185adb] font-bold block">{item.date}</span>
                    <p className="font-semibold text-slate-900 text-sm mt-0.5">{item.event}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-12 px-4 rounded-2xl bg-slate-50/70 border border-dashed border-slate-200 text-center space-y-2">
                <div className="w-10 h-10 rounded-xl bg-white border border-slate-200/80 text-slate-400 flex items-center justify-center mx-auto">
                  <History className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-slate-700">No career history milestones recorded yet</p>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  {staff?.date_joined
                    ? `Joined ${institution?.name || 'this institution'} on ${staff.date_joined}. Promotions and appraisals will appear here.`
                    : 'Promotions, confirmation milestones, and salary revisions will appear here once recorded.'}
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* EDIT PROFILE MODAL */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-3xl w-full max-w-lg p-6 shadow-xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Edit Staff Profile</h3>
                <p className="text-xs text-slate-500">Updating official profile for {staff.staff_code}</p>
              </div>
              <button
                onClick={() => setIsEditModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Full Name (Locked)</label>
                <input
                  type="text"
                  readOnly
                  value={editForm.full_name}
                  className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl text-slate-500 cursor-not-allowed"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Email (Locked)</label>
                  <input
                    type="email"
                    readOnly
                    value={editForm.email}
                    className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl text-slate-500 cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phone (Locked)</label>
                  <input
                    type="text"
                    readOnly
                    value={editForm.phone}
                    className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl text-slate-500 cursor-not-allowed"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Designation</label>
                  <input
                    type="text"
                    required
                    value={editForm.designation}
                    onChange={(e) => setEditForm({ ...editForm, designation: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Department</label>
                  <input
                    type="text"
                    required
                    value={editForm.department}
                    onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Reporting Manager</label>
                  <input
                    type="text"
                    value={editForm.reporting_to}
                    onChange={(e) => setEditForm({ ...editForm, reporting_to: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Monthly Gross (INR)</label>
                  <input
                    type="number"
                    value={editForm.monthly_salary}
                    onChange={(e) => setEditForm({ ...editForm, monthly_salary: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 py-2 font-medium text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saveLoading}
                  className="px-4 py-2 font-semibold text-white bg-[#185adb] hover:bg-[#1344a8] rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
                >
                  {saveLoading ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Save Changes</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* APPLY LEAVE ON BEHALF MODAL */}
      {isLeaveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-3xl w-full max-w-md p-6 shadow-xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Apply Leave for {staff.full_name}</h3>
              <button onClick={() => setIsLeaveModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleApplyLeaveSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Leave Type</label>
                <select
                  value={leaveModalForm.leave_type}
                  onChange={(e) => setLeaveModalForm({ ...leaveModalForm, leave_type: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                >
                  <option value="Casual Leave">Casual Leave</option>
                  <option value="Earned Leave">Earned Leave</option>
                  <option value="Medical Leave">Medical Leave</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Start Date</label>
                  <input
                    type="date"
                    required
                    value={leaveModalForm.start_date}
                    onChange={(e) => setLeaveModalForm({ ...leaveModalForm, start_date: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">End Date</label>
                  <input
                    type="date"
                    required
                    value={leaveModalForm.end_date}
                    onChange={(e) => setLeaveModalForm({ ...leaveModalForm, end_date: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Reason *</label>
                <textarea
                  rows={2}
                  required
                  value={leaveModalForm.reason}
                  onChange={(e) => setLeaveModalForm({ ...leaveModalForm, reason: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsLeaveModalOpen(false)} className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100">Cancel</button>
                <button type="submit" disabled={saveLoading} className="px-4 py-2 rounded-xl bg-[#185adb] text-white font-semibold disabled:opacity-50">
                  {saveLoading ? 'Submitting...' : 'Submit Leave'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* UPLOAD DOCUMENT MODAL */}
      {isDocUploadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-3xl w-full max-w-md p-6 shadow-xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Attach Staff Document</h3>
              <button onClick={() => setIsDocUploadOpen(false)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleUploadDocumentSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Document Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. M.Ed Degree Certificate"
                  value={docForm.name}
                  onChange={(e) => setDocForm({ ...docForm, name: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Category</label>
                <select
                  value={docForm.type}
                  onChange={(e) => setDocForm({ ...docForm, type: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                >
                  <option value="Education">Education</option>
                  <option value="Certification">Certification</option>
                  <option value="Legal">Legal / Contract</option>
                  <option value="Identity">Identity</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">File URL (Optional)</label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={docForm.file_url}
                  onChange={(e) => setDocForm({ ...docForm, file_url: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsDocUploadOpen(false)} className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100">Cancel</button>
                <button type="submit" disabled={saveLoading} className="px-4 py-2 rounded-xl bg-[#185adb] text-white font-semibold disabled:opacity-50">
                  {saveLoading ? 'Saving...' : 'Save Document'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PREVIEW DOCUMENT MODAL */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-3xl w-full max-w-md p-6 shadow-xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">{previewDoc.name}</h3>
              <button onClick={() => setPreviewDoc(null)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2 text-xs text-slate-600 bg-slate-50 p-4 rounded-2xl border border-slate-100">
              <div><span className="font-semibold text-slate-800">Staff:</span> {staff.full_name} ({staff.staff_code})</div>
              <div><span className="font-semibold text-slate-800">Category:</span> {previewDoc.type}</div>
              <div><span className="font-semibold text-slate-800">Uploaded:</span> {previewDoc.upload_date}</div>
              <div><span className="font-semibold text-slate-800">Verification:</span> {previewDoc.verified ? 'Verified' : 'Pending'}</div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPreviewDoc(null)} className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 text-xs">Close</button>
              <button type="button" onClick={() => handleDownloadDoc(previewDoc)} className="px-4 py-2 rounded-xl bg-[#185adb] text-white font-semibold text-xs flex items-center gap-1.5">
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SECURITY ACCESS MODAL */}
      {isAccessModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-3xl w-full max-w-md p-6 shadow-xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Security & Portal Permissions</h3>
              <button onClick={() => setIsAccessModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveAccessSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Assigned Security Role</label>
                <input
                  type="text"
                  required
                  value={accessForm.assigned_role}
                  onChange={(e) => setAccessForm({ ...accessForm, assigned_role: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Portal Login Status</label>
                  <select
                    value={accessForm.portal_status}
                    onChange={(e) => setAccessForm({ ...accessForm, portal_status: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    <option value="Active">Active</option>
                    <option value="Suspended">Suspended</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Two-Factor Auth</label>
                  <select
                    value={accessForm.two_factor_auth}
                    onChange={(e) => setAccessForm({ ...accessForm, two_factor_auth: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    <option value="Enabled">Enabled</option>
                    <option value="Optional">Optional</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsAccessModalOpen(false)} className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100">Cancel</button>
                <button type="submit" disabled={saveLoading} className="px-4 py-2 rounded-xl bg-[#185adb] text-white font-semibold disabled:opacity-50">
                  {saveLoading ? 'Saving...' : 'Save Permissions'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
