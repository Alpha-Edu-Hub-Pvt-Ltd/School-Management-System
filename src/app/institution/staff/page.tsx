'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { 
  Search, Plus, Download, UserCheck, 
  GraduationCap, Briefcase, Mail, BookOpen,
  RefreshCw, X, CheckCircle2, AlertCircle,
  Upload, FileSpreadsheet, Copy, Check, Sparkles, ShieldCheck
} from 'lucide-react';
import { downloadXlsxFromObjects, parseSpreadsheetFile } from '@/lib/spreadsheet-client';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';
import { getClientNavCache, setClientNavCache, hasClientNavCache, invalidateClientNavCache } from '@/lib/client-cache';

interface StaffRecord {
  id: string;
  staff_code: string;
  full_name: string;
  email: string;
  phone: string;
  designation: string;
  staff_type: string;
  department: string;
  employment_type: string;
  date_joined: string;
  reporting_to: string;
  status: string;
  avatar_url?: string | null;
  monthly_salary: string | number;
  academic_duties?: any;
  attendance_stats?: any;
  leave_details?: any;
  account_access?: any;
}

interface NewlyCreatedCredentials {
  name: string;
  email: string; // Personal Gmail
  username: string; // [reg_no]@alphaeduhub.in
  password: string;
  registrationNumber: string;
  emailDispatched: boolean;
  emailStatus?: string;
}

export default function StaffDirectoryPage() {
  const { institution } = useInstitution();
  const router = useRouter();
  const [staffList, setStaffList] = useState<StaffRecord[]>([]);
  const [stats, setStats] = useState({
    totalFaculty: 0,
    teachingStaff: 0,
    adminSupport: 0,
    presentToday: 0,
  });
  const [loading, setLoading] = useState(true);
  const [designedSubjects, setDesignedSubjects] = useState<string[]>([]);
  const [designedDesignations, setDesignedDesignations] = useState<string[]>([]);
  const [apiNextStaffCode, setApiNextStaffCode] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'All' | 'Teaching' | 'Administrative' | 'On Leave'>('All');

  // Single Onboarding Modal State
  const [isOnboardModalOpen, setIsOnboardModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [newStaff, setNewStaff] = useState({
    full_name: '',
    email: '', // Gmail
    phone: '',
    registration_number: '',
    designation: '',
    staff_type: 'Teacher',
    department: '',
    monthly_salary: 0,
    reporting_to: 'Principal',
  });

  // Post-Onboarding Credentials Modal
  const [createdCredentials, setCreatedCredentials] = useState<NewlyCreatedCredentials | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Bulk Import Excel Modal State
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [parsedRows, setParsedRows] = useState<any[]>([]);
  const [bulkFileName, setBulkFileName] = useState('');
  const [isUploadingBulk, setIsUploadingBulk] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkSuccessMsg, setBulkSuccessMsg] = useState<string | null>(null);
  const [staffActionError, setStaffActionError] = useState<string | null>(null);
  const [bulkResults, setBulkResults] = useState<any[] | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Homeroom lookup by teacher ID (links directly to Class Homeroom & Academic settings)
  const [homeroomClassByTeacherId, setHomeroomClassByTeacherId] = useState<Record<string, string>>({});

  const cacheKey = `staff_${institution?.id || 'default'}`;

  const fetchStaff = async (force = false) => {
    try {
      const cached = !force && hasClientNavCache(cacheKey)
        ? getClientNavCache<{ staff: StaffRecord[]; stats: any; designedSubjects?: string[]; designedDesignations?: string[]; nextStaffCode?: string }>(cacheKey)
        : null;
      if (cached) {
        setStaffList(cached.staff);
        if (cached.stats) setStats(cached.stats);
        if (Array.isArray(cached.designedSubjects)) setDesignedSubjects(cached.designedSubjects);
        if (Array.isArray(cached.designedDesignations)) setDesignedDesignations(cached.designedDesignations);
        if (cached.nextStaffCode) setApiNextStaffCode(cached.nextStaffCode);
        setLoading(false);
      } else if (!staffList.length) {
        setLoading(true);
      }

      const res = await fetch('/api/institution/staff?refresh=1', { cache: 'no-store' });
      const data = await res.json();
      if (data.success) {
        const nextList = data.staff || [];
        const nextStats = data.stats || null;
        const nextSubjects = Array.isArray(data.designedSubjects) ? data.designedSubjects : [];
        const nextDesignations = Array.isArray(data.designedDesignations) ? data.designedDesignations : [];
        const nextCode = data.nextStaffCode || '';
        setClientNavCache(cacheKey, {
          staff: nextList,
          stats: nextStats,
          designedSubjects: nextSubjects,
          designedDesignations: nextDesignations,
          nextStaffCode: nextCode,
        });
        setStaffList(nextList);
        if (nextStats) setStats(nextStats);
        setDesignedSubjects(nextSubjects);
        setDesignedDesignations(nextDesignations);
        if (nextCode) setApiNextStaffCode(nextCode);
      }
    } catch (err) {
      console.error('Failed to fetch staff list:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchStaffRef = React.useRef(fetchStaff);
  fetchStaffRef.current = fetchStaff;

  useEffect(() => {
    setStaffList([]);
    fetch('/api/institution/classes', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d.success && Array.isArray(d.classes)) {
          const hrMap: Record<string, string> = {};
          d.classes.forEach((c: any) => {
            if (c.homeroom_teacher_id && c.id) {
              hrMap[String(c.homeroom_teacher_id)] = String(c.id);
            }
          });
          setHomeroomClassByTeacherId(hrMap);
        }
      })
      .catch(() => {});

    fetchStaffRef.current();
  }, [cacheKey]);

  // Compute live preview registration number from API global sequence
  const nextSequentialCode = apiNextStaffCode || `FAC-${new Date().getFullYear()}-${String(staffList.length + 1).padStart(3, '0')}`;
  const effectiveRegNo = newStaff.registration_number.trim() || nextSequentialCode;
  const previewUsername = `${effectiveRegNo.replace(/\s+/g, '')}@alphaeduhub.in`.toLowerCase();

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsSubmitting(true);
      const res = await fetch('/api/institution/staff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...newStaff,
          registration_number: effectiveRegNo,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setIsOnboardModalOpen(false);
        setCreatedCredentials({
          name: newStaff.full_name,
          email: newStaff.email,
          username: data.credentials?.username || previewUsername,
          password: data.credentials?.temporary_password || '********',
          registrationNumber: data.credentials?.registration_number || effectiveRegNo,
          emailDispatched: !!data.credentials?.email_dispatched,
          emailStatus: data.credentials?.email_status,
        });

        setNewStaff({
          full_name: '',
          email: '',
          phone: '',
          registration_number: '',
          designation: '',
          staff_type: 'Teacher',
          department: '',
          monthly_salary: 0,
          reporting_to: 'Principal',
        });
        invalidateClientNavCache('staff_');
        await fetchStaff(true);
        window.dispatchEvent(new CustomEvent('platform-data-changed'));
      } else {
        setStaffActionError(data.error || 'Failed to onboard staff.');
      }
    } catch (err: any) {
      console.error('Error adding staff:', err);
      setStaffActionError('Error creating staff: ' + (err.message || 'Network error'));
    } finally {
      setIsSubmitting(false);
    }
  };

  // Export Faculty Roster as JSON / Excel
  const handleExport = () => {
    const dataStr = JSON.stringify(staffList, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `faculty_roster_${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Download Sample Excel Template
  const handleDownloadTemplate = () => {
    const sampleData = [
      {
        'Full Name': 'Faculty Name',
        'Gmail': 'faculty.name@gmail.com',
        'Phone': '+91 98111 22334',
        'Designation': 'Senior Physics Lecturer',
        'Department': 'Science',
        'Staff Type': 'Teacher',
        'Registration Number': 'FAC-2026-101',
        'Monthly Salary': 55000,
      },
      {
        'Full Name': 'Pooja Verma',
        'Gmail': 'pooja.verma@gmail.com',
        'Phone': '+91 98222 33445',
        'Designation': 'TGT Mathematics Faculty',
        'Department': 'Mathematics',
        'Staff Type': 'Teacher',
        'Registration Number': 'FAC-2026-102',
        'Monthly Salary': 48000,
      },
      {
        'Full Name': 'Arun Sharma',
        'Gmail': 'arun.sharma@gmail.com',
        'Phone': '+91 98333 44556',
        'Designation': 'Computer Science Instructor',
        'Department': 'Computer Science',
        'Staff Type': 'Teacher',
        'Registration Number': 'FAC-2026-103',
        'Monthly Salary': 50000,
      },
    ];

    downloadXlsxFromObjects({
      sheetName: 'Faculty_Template',
      rows: sampleData,
      fileName: 'Alpha_Faculty_Bulk_Import_Template.xlsx',
    });
  };

  // Handle Excel / CSV File Selection
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setBulkFileName(file.name);
    setBulkError(null);
    setBulkSuccessMsg(null);
    setBulkResults(null);

    try {
      const data = await parseSpreadsheetFile(file);

      if (!data || data.length === 0) {
        setBulkError('Uploaded spreadsheet is empty. Please verify rows and headers.');
        setParsedRows([]);
        return;
      }

      setParsedRows(data);
    } catch (err: any) {
      console.error('Spreadsheet parse error:', err);
      setBulkError(err?.message || 'Unable to parse file. Please upload a valid .xlsx or .csv document.');
    }
  };

  // Submit Bulk Faculty Import
  const handleConfirmBulkUpload = async () => {
    if (parsedRows.length === 0) return;

    try {
      setIsUploadingBulk(true);
      setBulkError(null);

      const res = await fetch('/api/institution/staff/bulk-upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ staffMembers: parsedRows }),
      });

      const data = await res.json();
      if (data.success) {
        setBulkSuccessMsg(
          `Successfully onboarded ${data.insertedCount} faculty members! ${data.emailsSentCount} onboarding credentials dispatched.`
        );
        setBulkResults(data.results || []);
        invalidateClientNavCache('staff_');
        await fetchStaff(true);
        window.dispatchEvent(new CustomEvent('platform-data-changed'));
      } else {
        setBulkError(data.error || 'Bulk onboarding failed. Check column headers.');
      }
    } catch (err: any) {
      setBulkError(err.message || 'Network error executing bulk onboarding.');
    } finally {
      setIsUploadingBulk(false);
    }
  };

  const copyToClipboard = (text: string, fieldName: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(null), 2500);
  };

  const filteredStaff = staffList.filter((s) => {
    const matchesSearch =
      s.full_name?.toLowerCase().includes(search.toLowerCase()) ||
      s.staff_code?.toLowerCase().includes(search.toLowerCase()) ||
      s.department?.toLowerCase().includes(search.toLowerCase()) ||
      s.designation?.toLowerCase().includes(search.toLowerCase()) ||
      s.email?.toLowerCase().includes(search.toLowerCase()) ||
      (s.account_access?.login_username || '').toLowerCase().includes(search.toLowerCase());

    if (!matchesSearch) return false;

    if (filter === 'Teaching') return s.staff_type === 'Teacher';
    if (filter === 'Administrative') return s.staff_type !== 'Teacher';
    if (filter === 'On Leave') return s.status === 'on_leave';
    return true;
  });

  const homeroomAssignedCount = staffList.filter(
    (s) => Boolean(homeroomClassByTeacherId[s.id] || s.academic_duties?.homeroomClassId || s.academic_duties?.homeroomClass)
  ).length;

  return (
    <div className="space-y-4">
      {staffActionError && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{staffActionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setStaffActionError(null)}
            className="text-rose-500 hover:text-rose-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {/* 1. Action Controls */}
      <div className="flex items-center justify-end gap-2 flex-wrap">
          <button
            onClick={() => fetchStaff(true)}
            title="Refresh Directory"
            className="p-2 text-xs font-medium text-slate-600 bg-white border border-slate-200/90 rounded-xl shadow-2xs hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <RefreshCw className={cn('w-3.5 h-3.5 text-slate-500', loading && 'animate-spin')} />
          </button>

          <button
            onClick={handleExport}
            className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200/90 rounded-xl shadow-2xs hover:bg-slate-50 transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Export</span>
          </button>

          {/* Import Excel / CSV Button */}
          <button
            onClick={() => {
              setParsedRows([]);
              setBulkFileName('');
              setBulkError(null);
              setBulkSuccessMsg(null);
              setBulkResults(null);
              setIsBulkModalOpen(true);
            }}
            className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200/90 hover:bg-slate-50 rounded-xl shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>Bulk Upload</span>
          </button>

          {/* Dedicated Onboarding Studio Navigation */}
          <Link
            href="/institution/staff/onboard"
            className="px-3.5 py-2 text-xs font-bold text-white bg-[#185adb] hover:bg-[#1344a8] rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Onboard Faculty Studio</span>
          </Link>
        </div>

      {/* 2. Stats Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/75 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Faculty</span>
            <div className="w-7 h-7 rounded-lg bg-sky-50 text-blue-600 flex items-center justify-center">
              <Briefcase className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-2xl font-medium text-slate-900 tabular-nums block leading-tight">{stats.totalFaculty}</span>
            <span className="text-[11px] text-slate-400 block mt-0.5">Active faculty records</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/75 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Teaching Staff</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <GraduationCap className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-2xl font-medium text-emerald-600 tabular-nums block leading-tight">{stats.teachingStaff}</span>
            <span className="text-[11px] text-slate-400 block mt-0.5">Classroom teachers</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/75 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Admin &amp; Support</span>
            <div className="w-7 h-7 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center">
              <UserCheck className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-2xl font-medium text-slate-900 tabular-nums block leading-tight">{stats.adminSupport}</span>
            <span className="text-[11px] text-slate-400 block mt-0.5">Coordinators &amp; Operations</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/75 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Homeroom Leads</span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <BookOpen className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-2xl font-medium text-slate-900 tabular-nums block leading-tight">{homeroomAssignedCount}</span>
            <span className="text-[11px] text-slate-400 block mt-0.5">Assigned class teachers</span>
          </div>
        </div>
      </div>

      {/* 3. Search and Filter Bar */}
      <div className="bg-white rounded-xl p-2.5 border border-slate-200/75 shadow-[0_1px_2px_rgba(15,23,42,0.02)] flex flex-wrap items-center justify-between gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search faculty name, ID, email, or subject..."
            className="w-full h-8 pl-9 pr-3 text-xs bg-slate-50/70 border border-slate-200/80 rounded-lg placeholder:text-slate-400 text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/15 focus:border-blue-500"
          />
        </div>

        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-medium text-slate-600">
          {(['All', 'Teaching', 'Administrative', 'On Leave'] as const).map((opt) => (
            <button
              key={opt}
              onClick={() => setFilter(opt)}
              className={cn(
                'px-3 py-1 rounded-lg transition-colors cursor-pointer text-[11px]',
                filter === opt ? 'bg-white text-[#185adb] font-semibold shadow-2xs' : 'hover:text-slate-900'
              )}
            >
              {opt}
            </button>
          ))}
        </div>
      </div>

      {/* 4. Clean Institutional Faculty Directory Table */}
      <div className="bg-white rounded-2xl border border-slate-200/75 shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="overflow-x-auto max-h-[70vh] overflow-y-auto relative">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-50/95 text-slate-500 font-medium uppercase tracking-wider text-[11px] border-b border-slate-200/80 select-none">
              <tr>
                <th className="py-2.5 px-2.5 w-10 text-center border-r border-slate-100">#</th>
                <th className="py-2.5 px-3 w-[135px] border-r border-slate-100">Faculty ID</th>
                <th className="py-2.5 px-3 min-w-[175px] border-r border-slate-100">Faculty</th>
                <th className="py-2.5 px-3 min-w-[195px] border-r border-slate-100">Email &amp; Phone</th>
                <th className="py-2.5 px-3 min-w-[140px] border-r border-slate-100">Subject &amp; Role</th>
                <th className="py-2.5 px-3 w-[95px] border-r border-slate-100">Status</th>
                <th className="py-2.5 px-2.5 w-[78px] text-center">Homeroom</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-normal">
              {loading ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={`staff-skel-${idx}`}>
                    <td className="py-3 px-2.5 text-center border-r border-slate-100"><div className="h-3 w-4 skel-bar mx-auto" /></td>
                    <td className="py-3 px-3 border-r border-slate-100"><div className="h-4 w-24 skel-bar" /></td>
                    <td className="py-3 px-3 border-r border-slate-100"><div className="h-4 w-32 skel-bar" /></td>
                    <td className="py-3 px-3 border-r border-slate-100"><div className="h-3.5 w-36 skel-bar" /></td>
                    <td className="py-3 px-3 border-r border-slate-100"><div className="h-3.5 w-24 skel-bar" /></td>
                    <td className="py-3 px-3 border-r border-slate-100"><div className="h-4 w-14 skel-bar rounded-full" /></td>
                    <td className="py-3 px-2.5 text-center"><div className="h-4 w-6 skel-bar mx-auto" /></td>
                  </tr>
                ))
              ) : filteredStaff.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400 text-xs">
                    No faculty found matching the criteria. Click &quot;Onboard Faculty Studio&quot; to register teachers.
                  </td>
                </tr>
              ) : (
                filteredStaff.map((staff, idx) => {
                  const profileHref = `/institution/staff/${encodeURIComponent(staff.staff_code || staff.id)}`;
                  const homeroomClassId =
                    homeroomClassByTeacherId[staff.id] || staff.academic_duties?.homeroomClassId || '';
                  const homeroomHref = homeroomClassId
                    ? `/institution/classes?classId=${encodeURIComponent(homeroomClassId)}&tab=academics`
                    : '/institution/classes?tab=academics';
                  const isActive = staff.status === 'active';

                  return (
                    <tr
                      key={staff.id}
                      onClick={() => router.push(profileHref)}
                      className="hover:bg-sky-50/40 transition-colors text-xs cursor-pointer"
                    >
                      <td className="py-2.5 px-2.5 text-center text-[11px] text-slate-400 tabular-nums border-r border-slate-100">
                        {idx + 1}
                      </td>

                      {/* Short Faculty ID Badge */}
                      <td className="py-2.5 px-3 text-[11px] font-medium whitespace-nowrap border-r border-slate-100 tabular-nums">
                        <Link
                          href={profileHref}
                          onClick={(e) => e.stopPropagation()}
                          className="px-2 py-0.5 rounded-md bg-sky-50/80 hover:bg-sky-100 text-[#185adb] border border-sky-200/70 inline-block font-mono transition-colors"
                        >
                          {staff.staff_code}
                        </Link>
                      </td>

                      {/* Clickable Faculty Name & Designation */}
                      <td className="py-2.5 px-3 whitespace-nowrap border-r border-slate-100">
                        <Link
                          href={profileHref}
                          onClick={(e) => e.stopPropagation()}
                          className="group/name block"
                        >
                          <span className="font-medium text-slate-900 text-xs group-hover/name:text-[#185adb] transition-colors block truncate max-w-[190px]">
                            {staff.full_name}
                          </span>
                          <span className="text-[11px] text-slate-400 block truncate max-w-[190px] mt-0.5">
                            {staff.designation || staff.staff_type || 'Faculty'}
                          </span>
                        </Link>
                      </td>

                      {/* Email & Phone */}
                      <td className="py-2.5 px-3 text-xs border-r border-slate-100">
                        <span className="text-slate-700 font-medium block text-[11px] truncate max-w-[205px]">
                          {staff.email || '—'}
                        </span>
                        <span className="text-slate-400 text-[11px] tabular-nums block mt-0.5">
                          {staff.phone || '—'}
                        </span>
                      </td>

                      {/* Subject / Department & Role (No Homeroom pill clutter) */}
                      <td className="py-2.5 px-3 border-r border-slate-100 whitespace-nowrap">
                        <span className="font-medium text-slate-800 block text-xs truncate max-w-[155px]">
                          {staff.department || 'General'}
                        </span>
                        <span className="text-[11px] text-slate-400 block mt-0.5">
                          {staff.staff_type || 'Teacher'}
                        </span>
                      </td>

                      {/* Compact Status Pill */}
                      <td className="py-2.5 px-3 border-r border-slate-100 whitespace-nowrap">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium border',
                            isActive
                              ? 'bg-emerald-50/80 text-emerald-700 border-emerald-200/70'
                              : 'bg-amber-50/80 text-amber-700 border-amber-200/70'
                          )}
                        >
                          <span
                            className={cn(
                              'w-1.5 h-1.5 rounded-full',
                              isActive ? 'bg-emerald-500' : 'bg-amber-500'
                            )}
                          />
                          {isActive ? 'Active' : staff.status}
                        </span>
                      </td>

                      {/* Simple Icon -> Class Homeroom & Academic Settings */}
                      <td className="py-2.5 px-2.5 text-center" onClick={(e) => e.stopPropagation()}>
                        <Link
                          href={homeroomHref}
                          title={
                            homeroomClassId
                              ? 'Open assigned class homeroom & academic settings'
                              : 'Configure class homeroom in Academics'
                          }
                          aria-label="Open class homeroom academic settings"
                          className={cn(
                            'inline-flex items-center justify-center w-7 h-7 rounded-lg border transition-colors',
                            homeroomClassId
                              ? 'bg-sky-50/80 text-[#185adb] border-sky-200/80 hover:bg-sky-100'
                              : 'bg-slate-50 text-slate-400 border-slate-200/80 hover:text-[#185adb] hover:border-sky-200 hover:bg-sky-50/50'
                          )}
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. Single Onboard Staff Modal */}
      {isOnboardModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl w-full max-w-lg p-6 shadow-xl border border-slate-100 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Onboard New Faculty Member</h3>
                <p className="text-xs text-slate-500">
                  Register teacher into {institution?.name || 'Educational Institution'}
                </p>
              </div>
              <button
                onClick={() => setIsOnboardModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateStaff} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  placeholder="Faculty Name"
                  value={newStaff.full_name}
                  onChange={(e) => setNewStaff({ ...newStaff, full_name: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#185adb]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Personal Gmail Address
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="faculty.name@gmail.com"
                    value={newStaff.email}
                    onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#185adb]"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                    Credentials will be sent directly to this Gmail
                  </span>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Contact Phone</label>
                  <input
                    type="text"
                    required
                    placeholder="+91 98765 43210"
                    value={newStaff.phone}
                    onChange={(e) => setNewStaff({ ...newStaff, phone: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#185adb]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Registration / Employee ID</label>
                  <input
                    type="text"
                    placeholder={nextSequentialCode}
                    value={newStaff.registration_number}
                    onChange={(e) => setNewStaff({ ...newStaff, registration_number: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#185adb] font-mono text-[11px]"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                    Auto-generated if left blank
                  </span>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Designation</label>
                  <input
                    type="text"
                    required
                    list={designedDesignations.length > 0 ? 'staff-modal-designations' : undefined}
                    placeholder="Enter designation"
                    value={newStaff.designation}
                    onChange={(e) => setNewStaff({ ...newStaff, designation: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#185adb]"
                  />
                  {designedDesignations.length > 0 && (
                    <datalist id="staff-modal-designations">
                      {designedDesignations.map((d) => (
                        <option key={d} value={d} />
                      ))}
                    </datalist>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Subject / Department</label>
                  <input
                    type="text"
                    required
                    list={designedSubjects.length > 0 ? 'staff-modal-subjects' : undefined}
                    placeholder="Enter subject or department"
                    value={newStaff.department}
                    onChange={(e) => setNewStaff({ ...newStaff, department: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#185adb]"
                  />
                  {designedSubjects.length > 0 && (
                    <datalist id="staff-modal-subjects">
                      {designedSubjects.map((s) => (
                        <option key={s} value={s} />
                      ))}
                    </datalist>
                  )}
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Staff Type</label>
                  <select
                    value={newStaff.staff_type}
                    onChange={(e) => setNewStaff({ ...newStaff, staff_type: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#185adb]"
                  >
                    <option value="Teacher">Teacher / Faculty</option>
                    <option value="HOD">Head of Department (HOD)</option>
                    <option value="Coordinator">Academic Coordinator</option>
                    <option value="Office Administrator">Office Administrator</option>
                    <option value="Accountant">Accountant</option>
                    <option value="Librarian">Librarian</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Monthly Salary (INR)</label>
                  <input
                    type="number"
                    required
                    value={newStaff.monthly_salary}
                    onChange={(e) => setNewStaff({ ...newStaff, monthly_salary: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#185adb]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Reporting Authority</label>
                  <input
                    type="text"
                    value={newStaff.reporting_to}
                    onChange={(e) => setNewStaff({ ...newStaff, reporting_to: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#185adb]"
                  />
                </div>
              </div>

              {/* Dynamic Credential Preview Card */}
              <div className="p-3.5 bg-sky-50/80 rounded-xl border border-sky-100 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[#185adb] font-semibold text-[11px]">
                  <Sparkles className="w-3.5 h-3.5 text-[#185adb]" />
                  <span>Automated Account Credential Architecture</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <span className="text-slate-500 block text-[10px]">Generated Login Username:</span>
                    <span className="font-mono font-bold text-slate-900 block truncate">
                      {previewUsername}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px]">Credential Delivery Target:</span>
                    <span className="text-slate-800 font-medium block truncate">
                      {newStaff.email || 'Awaiting Gmail input...'}
                    </span>
                  </div>
                </div>
                <p className="text-[10px] text-sky-700 pt-1 border-t border-sky-100/70">
                  ⚡ When you click &quot;Onboard &amp; Send Credentials&quot;, a secure random password is generated and automatically dispatched to their Gmail.
                </p>
              </div>

              {staffActionError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{staffActionError}</span>
                  </div>
                  <button type="button" onClick={() => setStaffActionError(null)} className="text-rose-500 hover:text-rose-800">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setStaffActionError(null);
                    setIsOnboardModalOpen(false);
                  }}
                  className="px-4 py-2 font-medium text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 font-bold text-white bg-[#185adb] hover:bg-[#1344a8] rounded-xl shadow-xs shadow-sky-500/20 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Onboarding &amp; Sending Email...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Onboard &amp; Send Credentials</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. Post-Onboarding Credentials Modal */}
      {createdCredentials && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="text-center space-y-1.5">
              <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto shadow-xs">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">Faculty Account Provisioned!</h3>
              <p className="text-xs text-slate-500">
                Account created for <strong className="text-slate-800">{createdCredentials.name}</strong>
              </p>
            </div>

            {/* Email Dispatch Badge */}
            <div className={cn(
              'p-2.5 rounded-xl border text-xs flex items-center gap-2',
              createdCredentials.emailDispatched 
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            )}>
              <Mail className="w-4 h-4 flex-shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-[11px]">
                  {createdCredentials.emailDispatched
                    ? 'Credentials Email Dispatched'
                    : 'Email Notification Alert'}
                </p>
                <p className="text-[10px] text-slate-600 truncate">
                  Target: {createdCredentials.email}
                </p>
              </div>
            </div>

            {/* Credentials Card */}
            <div className="bg-slate-50 rounded-xl p-4 border border-slate-200/90 space-y-3">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                  Login Username (Registration ID + @alphaeduhub.in)
                </span>
                <div className="flex items-center justify-between mt-1">
                  <span className="font-mono font-bold text-sm text-[#185adb] truncate">
                    {createdCredentials.username}
                  </span>
                  <button
                    onClick={() => copyToClipboard(createdCredentials.username, 'username')}
                    className="p-1.5 text-slate-400 hover:text-[#185adb] hover:bg-sky-50 rounded-lg transition-colors cursor-pointer"
                    title="Copy Username"
                  >
                    {copiedField === 'username' ? (
                      <Check className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="border-t border-slate-200/70 pt-2.5">
                <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                  Generated Temporary Password
                </span>
                <div className="flex items-center justify-between mt-1">
                  <span className="font-mono font-bold text-sm text-slate-800 tracking-wider">
                    {createdCredentials.password}
                  </span>
                  <button
                    onClick={() => copyToClipboard(createdCredentials.password, 'password')}
                    className="p-1.5 text-slate-400 hover:text-[#185adb] hover:bg-sky-50 rounded-lg transition-colors cursor-pointer"
                    title="Copy Password"
                  >
                    {copiedField === 'password' ? (
                      <Check className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="border-t border-slate-200/70 pt-2.5 flex items-center justify-between text-[11px] text-slate-500">
                <span>Registration Number:</span>
                <span className="font-mono font-semibold text-slate-700">{createdCredentials.registrationNumber}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                onClick={() => {
                  const combined = `Username: ${createdCredentials.username}\nPassword: ${createdCredentials.password}\nRegistration: ${createdCredentials.registrationNumber}\nLogin Portal: ${window.location.origin}/login`;
                  copyToClipboard(combined, 'all');
                }}
                className="flex-1 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedField === 'all' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy All Details</span>
                  </>
                )}
              </button>
              <button
                onClick={() => setCreatedCredentials(null)}
                className="flex-1 py-2 text-xs font-bold text-white bg-[#185adb] hover:bg-[#1344a8] rounded-xl shadow-xs shadow-sky-500/20 transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. Bulk Import Excel / CSV Modal */}
      {isBulkModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl w-full max-w-2xl p-6 shadow-xl border border-slate-100 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-[#185adb]" />
                  <span>Bulk Onboard Faculty via Excel / CSV</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Upload spreadsheet with teacher names and personal Gmail addresses
                </p>
              </div>
              <button
                onClick={() => setIsBulkModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Template Downloader Bar */}
            <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs">
              <div className="flex items-center gap-2 text-slate-700">
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>Need the official format? Download standard template with sample rows.</span>
              </div>
              <button
                onClick={handleDownloadTemplate}
                className="px-3 py-1.5 font-semibold text-[#185adb] bg-white border border-sky-200 hover:bg-sky-50 rounded-lg shadow-2xs transition-colors flex items-center gap-1 text-[11px] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Template (.xlsx)</span>
              </button>
            </div>

            {/* File Upload Dropzone */}
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-slate-200 hover:border-sky-400 bg-slate-50/50 hover:bg-sky-50/20 rounded-2xl p-6 text-center cursor-pointer transition-colors"
            >
              <Upload className="w-8 h-8 text-[#185adb] mx-auto mb-2" />
              <p className="text-xs font-semibold text-slate-700">
                {bulkFileName ? bulkFileName : 'Click to select or drag & drop Excel / CSV file'}
              </p>
              <p className="text-[11px] text-slate-400 mt-1">
                Supports .xlsx, .xls, and .csv files. Expects columns: Full Name, Gmail, Designation, Department
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>

            {/* Error Message */}
            {bulkError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{bulkError}</span>
              </div>
            )}

            {/* Success Message */}
            {bulkSuccessMsg && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{bulkSuccessMsg}</span>
              </div>
            )}

            {/* Preview of Parsed Rows */}
            {parsedRows.length > 0 && !bulkSuccessMsg && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>Pre-flight Verification ({parsedRows.length} Faculty Records Found)</span>
                  <span className="text-[11px] text-[#185adb] font-normal">
                    Usernames formatted as [Registration Number]@alphaeduhub.in
                  </span>
                </div>
                <div className="border border-slate-200 rounded-xl max-h-56 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-[10px] uppercase font-bold text-slate-500 sticky top-0">
                      <tr>
                        <th className="py-2 px-3">#</th>
                        <th className="py-2 px-3">Full Name</th>
                        <th className="py-2 px-3">Personal Gmail</th>
                        <th className="py-2 px-3">Designation</th>
                        <th className="py-2 px-3">Department</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {parsedRows.map((r, i) => {
                        const name = r['Full Name'] || r.full_name || r.name || 'Unknown';
                        const gmail = r['Gmail'] || r['Personal Email'] || r.email || r.gmail || 'N/A';
                        const desig = r['Designation'] || r.designation || 'Teacher';
                        const dept = r['Department'] || r.department || 'General';

                        return (
                          <tr key={i} className="hover:bg-slate-50">
                            <td className="py-2 px-3 text-slate-400 font-mono text-[11px]">{i + 1}</td>
                            <td className="py-2 px-3 font-medium text-slate-900">{name}</td>
                            <td className="py-2 px-3 text-slate-600 font-mono text-[11px]">{gmail}</td>
                            <td className="py-2 px-3 text-slate-600">{desig}</td>
                            <td className="py-2 px-3 text-slate-500">{dept}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Results list after bulk upload */}
            {bulkResults && bulkResults.length > 0 && (
              <div className="space-y-2">
                <span className="text-xs font-semibold text-slate-700 block">
                  Generated Credentials Registry:
                </span>
                <div className="border border-slate-200 rounded-xl max-h-48 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-[10px] uppercase font-bold text-slate-500 sticky top-0">
                      <tr>
                        <th className="py-2 px-3">Name</th>
                        <th className="py-2 px-3">Username</th>
                        <th className="py-2 px-3">Temporary Password</th>
                        <th className="py-2 px-3">Email Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                      {bulkResults.map((res, i) => (
                        <tr key={i} className="hover:bg-slate-50">
                          <td className="py-2 px-3 font-sans font-medium text-slate-900">{res.full_name}</td>
                          <td className="py-2 px-3 text-[#185adb]">{res.username}</td>
                          <td className="py-2 px-3 text-slate-800">{res.temporary_password}</td>
                          <td className="py-2 px-3 font-sans">
                            {res.email_dispatched ? (
                              <span className="text-emerald-600 font-semibold text-[10px]">Dispatched</span>
                            ) : (
                              <span className="text-slate-400 text-[10px]">Saved</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsBulkModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              >
                {bulkSuccessMsg ? 'Close' : 'Cancel'}
              </button>

              {!bulkSuccessMsg && (
                <button
                  type="button"
                  onClick={handleConfirmBulkUpload}
                  disabled={parsedRows.length === 0 || isUploadingBulk}
                  className="px-4 py-2 text-xs font-bold text-white bg-[#185adb] hover:bg-[#1344a8] disabled:opacity-50 disabled:cursor-not-allowed rounded-xl shadow-xs shadow-sky-500/20 transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  {isUploadingBulk ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Onboarding {parsedRows.length} Teachers...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Confirm &amp; Onboard All Faculty</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
