'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Plus,
  Trash2,
  Copy,
  Check,
  CheckCircle2,
  Download,
  RefreshCw,
  Sparkles,
  Mail,
  ShieldCheck,
  Eye,
  EyeOff,
  UserPlus,
  FileText,
  Users,
  GraduationCap,
  Briefcase,
  Printer,
  ChevronRight,
  AlertCircle,
  FileSpreadsheet,
} from 'lucide-react';
import { BulkStaffUploadModal } from '@/components/institution/staff/BulkStaffUploadModal';
import { useInstitution } from '@/context/InstitutionContext';
import { useToast } from '@/context/ToastContext';
import { cn } from '@/lib/utils';
import { invalidateClientNavCache } from '@/lib/client-cache';
import {
  ADMIN_ONBOARDABLE_STAFF_ROLES,
  STAFF_PORTAL_ROLE_CONFIG,
  StaffPortalRole,
} from '@/lib/auth/portal-roles';

interface ClassOption {
  id: string;
  class_grade: string;
  section: string;
  class_label?: string | null;
  room_number?: string | null;
  homeroom_teacher_id?: string | null;
  homeroom_teacher_name?: string | null;
}

interface FacultyRow {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  dob: string;
  gender: string;
  designation: string;
  department: string;
  portal_role: StaffPortalRole;
  staff_type: string;
  homeroom_class_id: string;
  monthly_salary: string;
}

interface ProvisionedStaff {
  full_name: string;
  email: string;
  username: string;
  registration_number: string;
  temporary_password: string;
  email_dispatched: boolean;
  email_message?: string;
}

export default function FacultyOnboardingStudioPage() {
  const router = useRouter();
  const { institution, refresh } = useInstitution();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<'batch' | 'single'>('batch');
  const [availableClasses, setAvailableClasses] = useState<ClassOption[]>([]);
  const [subjectsCatalog, setSubjectsCatalog] = useState<any[]>([]);
  const [designedSubjects, setDesignedSubjects] = useState<string[]>([]);
  const [designedDesignations, setDesignedDesignations] = useState<string[]>([]);
  const [designationsCatalog, setDesignationsCatalog] = useState<any[]>([]);
  const [nextStaffCode, setNextStaffCode] = useState<string>('');
  const [customDeptRows, setCustomDeptRows] = useState<Record<string, boolean>>({});
  const [customDesigRows, setCustomDesigRows] = useState<Record<string, boolean>>({});
  const [singleCustomDept, setSingleCustomDept] = useState(false);
  const [singleCustomDesig, setSingleCustomDesig] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch('/api/institution/classes', { cache: 'no-store' }).then((r) => r.json()).catch(() => null),
      fetch('/api/institution/staff?refresh=1', { cache: 'no-store' }).then((r) => r.json()).catch(() => null),
    ]).then(([classesData, staffData]) => {
      const subMap = new Map<string, string>();
      const addSub = (raw?: unknown) => {
        const clean = String(raw || '').trim();
        if (!clean) return;
        const key = clean.toLowerCase();
        if (!subMap.has(key)) subMap.set(key, clean);
      };

      if (classesData?.success) {
        if (Array.isArray(classesData.classes)) {
          setAvailableClasses(classesData.classes);
          classesData.classes.forEach((c: any) => {
            if (Array.isArray(c.subjects)) c.subjects.forEach(addSub);
          });
        }
        if (Array.isArray(classesData.subjectsCatalog)) {
          setSubjectsCatalog(classesData.subjectsCatalog);
          classesData.subjectsCatalog.forEach((s: any) => addSub(s?.name));
        }
        if (Array.isArray(classesData.classSubjects)) {
          classesData.classSubjects.forEach((cs: any) => addSub(cs?.subject_name));
        }
      }

      if (staffData?.success) {
        if (Array.isArray(staffData.designedSubjects)) {
          staffData.designedSubjects.forEach(addSub);
        }
        if (Array.isArray(staffData.designedDesignations)) {
          setDesignedDesignations(staffData.designedDesignations);
        }
        if (Array.isArray(staffData.designationsCatalog)) {
          setDesignationsCatalog(staffData.designationsCatalog);
        }
        if (staffData.nextStaffCode) {
          setNextStaffCode(String(staffData.nextStaffCode));
        }
      }

      setDesignedSubjects(Array.from(subMap.values()).sort((a, b) => a.localeCompare(b)));
    });
  }, [institution?.id]);

  // Batch Rows State (Default: exactly 1 vacant row ready for onboarding)
  const [batchRows, setBatchRows] = useState<FacultyRow[]>([
    {
      id: 'row-1',
      full_name: '',
      email: '',
      phone: '',
      dob: '',
      gender: '',
      designation: '',
      department: '',
      portal_role: 'TEACHER',
      staff_type: STAFF_PORTAL_ROLE_CONFIG.TEACHER.staffTypeLabel,
      homeroom_class_id: '',
      monthly_salary: '',
    },
  ]);

  // Single Dossier State
  const [singleStaff, setSingleStaff] = useState({
    full_name: '',
    email: '',
    phone: '',
    dob: '',
    gender: '',
    blood_group: '',
    emergency_contact: '',
    address: '',
    registration_number: '',
    designation: '',
    department: '',
    portal_role: 'TEACHER' as StaffPortalRole,
    staff_type: STAFF_PORTAL_ROLE_CONFIG.TEACHER.staffTypeLabel,
    employment_type: 'Full-time',
    date_joined: new Date().toISOString().slice(0, 10),
    monthly_salary: '',
    reporting_to: 'Principal',
    homeroom_class_id: '',
    qualifications: '',
    experience_years: '',
    primary_subjects: [] as string[],
    secondary_subjects: [] as string[],
    max_periods_per_week: 30,
  });

  // Submission & Post-deployment State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionProgress, setSubmissionProgress] = useState('');
  const [provisionedResults, setProvisionedResults] = useState<ProvisionedStaff[] | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [revealedPasswords, setRevealedPasswords] = useState<Record<string, boolean>>({});
  const [isSmartBulkModalOpen, setIsSmartBulkModalOpen] = useState(false);

  // Capacity calculations
  const currentStaffCount = institution?.staff_count || 0;
  const maxStaffCapacity = institution?.max_staff_capacity || 60;
  const availableSeats = Math.max(0, maxStaffCapacity - currentStaffCount);

  // Row Manipulation Helpers
  const handleAddRow = () => {
    const newId = `row-${Date.now()}`;
    setBatchRows((prev) => [
      ...prev,
      {
        id: newId,
        full_name: '',
        email: '',
        phone: '',
        dob: '',
        gender: '',
        designation: '',
        department: '',
        portal_role: 'TEACHER',
        staff_type: STAFF_PORTAL_ROLE_CONFIG.TEACHER.staffTypeLabel,
        homeroom_class_id: '',
        monthly_salary: '',
      },
    ]);
  };

  const handleRemoveRow = (id: string) => {
    if (batchRows.length <= 1) {
      showToast('At least one faculty row is required.', 'info');
      return;
    }
    setBatchRows((prev) => prev.filter((r) => r.id !== id));
  };

  const handleUpdateRow = (id: string, field: keyof FacultyRow, value: any) => {
    setBatchRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, [field]: value } : r))
    );
  };

  // Batch Provisioning Handler
  const handleDeployBatch = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validation
    const validRows = batchRows.filter((r) => r.full_name.trim() && r.email.trim());
    if (validRows.length === 0) {
      showToast('Please provide at least one faculty member with Full Name and Gmail address.', 'error');
      return;
    }

    // Verify Gmail addresses, required phone, DOB, gender, and unique homeroom
    const chosenHomerooms = new Set<string>();
    for (const row of validRows) {
      if (!row.email.includes('@')) {
        showToast(`Please enter a valid email address for "${row.full_name}".`, 'error');
        return;
      }
      if (!row.phone.trim()) {
        showToast(`Please enter a phone number for "${row.full_name}".`, 'error');
        return;
      }
      if (!row.dob) {
        showToast(`Date of Birth is required for "${row.full_name}".`, 'error');
        return;
      }
      if (!row.gender) {
        showToast(`Gender is required for "${row.full_name}".`, 'error');
        return;
      }
      if (row.homeroom_class_id) {
        if (chosenHomerooms.has(row.homeroom_class_id)) {
          showToast('Two faculty members in the same batch cannot share the same homeroom class.', 'error');
          return;
        }
        chosenHomerooms.add(row.homeroom_class_id);
      }
    }

    try {
      setIsSubmitting(true);
      setSubmissionProgress('1/3 Provisioning faculty records in database...');

      const response = await fetch('/api/institution/staff/bulk-upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          staffMembers: validRows.map((r) => {
            const roleMeta = STAFF_PORTAL_ROLE_CONFIG[r.portal_role];
            const isTeaching = r.portal_role === 'TEACHER';
            return {
              full_name: r.full_name.trim(),
              email: r.email.trim(),
              phone: r.phone.trim(),
              dob: r.dob,
              gender: r.gender,
              designation: r.designation.trim() || roleMeta.emailDefaultDesignation,
              department: r.department.trim() || (isTeaching ? 'General' : roleMeta.emailDefaultDepartment),
              portal_role: r.portal_role,
              staff_type: roleMeta.staffTypeLabel,
              homeroom_class_id: isTeaching ? r.homeroom_class_id || null : null,
              monthly_salary: Number(r.monthly_salary) || 0,
            };
          }),
        }),
      });

      setSubmissionProgress('2/3 Generating secure credentials & hashes...');
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Batch onboarding failed');
      }

      setSubmissionProgress('3/3 Dispatched credentials to faculty Gmail inboxes!');

      // Set results
      const results: ProvisionedStaff[] = data.results || [];
      if (results.length === 0) {
        throw new Error(
          Array.isArray(data.errors) && data.errors.length > 0
            ? data.errors.join(' | ')
            : 'No faculty records were persisted to the database.'
        );
      }
      setProvisionedResults(results);

      // Refresh institution context & invalidate cached directory routes
      invalidateClientNavCache('staff_');
      invalidateClientNavCache('classes_');
      invalidateClientNavCache('dashboard_');
      if (refresh) await refresh();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('platform-data-changed'));
      }

      if (Array.isArray(data.errors) && data.errors.length > 0) {
        showToast(
          `Onboarded ${results.length} faculty account(s), with ${data.errors.length} error(s): ${data.errors[0]}`,
          'error'
        );
      } else {
        showToast(`Successfully provisioned and onboarded ${results.length} faculty accounts!`, 'success');
      }
    } catch (err: any) {
      console.error('Error deploying batch faculty:', err);
      showToast(err.message || 'Failed to onboard faculty batch', 'error');
    } finally {
      setIsSubmitting(false);
      setSubmissionProgress('');
    }
  };

  // Single Dossier Provisioning Handler
  const handleDeploySingle = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!singleStaff.full_name.trim() || !singleStaff.email.trim() || !singleStaff.phone.trim() || !singleStaff.dob || !singleStaff.gender) {
      showToast('Full Name, Email, Phone, Date of Birth, and Gender are required.', 'error');
      return;
    }

    try {
      setIsSubmitting(true);
      setSubmissionProgress('Creating faculty profile & hashing password...');

      const roleMeta = STAFF_PORTAL_ROLE_CONFIG[singleStaff.portal_role];
      const isTeaching = singleStaff.portal_role === 'TEACHER';
      const payload = {
        ...singleStaff,
        designation: singleStaff.designation.trim() || roleMeta.emailDefaultDesignation,
        department: singleStaff.department.trim() || (isTeaching ? 'General' : roleMeta.emailDefaultDepartment),
        staff_type: roleMeta.staffTypeLabel,
        homeroom_class_id: isTeaching ? singleStaff.homeroom_class_id || '' : '',
        max_periods_per_week: isTeaching ? singleStaff.max_periods_per_week : null,
        monthly_salary: Number(singleStaff.monthly_salary) || 0,
      };

      const response = await fetch('/api/institution/staff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Faculty onboarding failed');
      }

      const creds = data.credentials;
      setProvisionedResults([
        {
          full_name: singleStaff.full_name,
          email: singleStaff.email,
          username: creds.username,
          registration_number: creds.registration_number,
          temporary_password: creds.temporary_password,
          email_dispatched: creds.email_dispatched,
          email_message: creds.email_status,
        },
      ]);

      invalidateClientNavCache('staff_');
      invalidateClientNavCache('classes_');
      invalidateClientNavCache('dashboard_');
      if (refresh) await refresh();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('platform-data-changed'));
      }

      showToast(`Faculty member "${singleStaff.full_name}" provisioned successfully!`, 'success');
    } catch (err: any) {
      console.error('Error deploying single faculty:', err);
      showToast(err.message || 'Failed to onboard faculty', 'error');
    } finally {
      setIsSubmitting(false);
      setSubmissionProgress('');
    }
  };

  // Copy helper
  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    showToast('Copied to clipboard!', 'info');
    setTimeout(() => setCopiedKey(null), 2000);
  };

  // Copy All Credentials Block
  const copyAllCredentialsBlock = () => {
    if (!provisionedResults || provisionedResults.length === 0) return;

    const block = provisionedResults
      .map(
        (staff, i) =>
          `[Faculty ${i + 1}]\nName: ${staff.full_name}\nID: ${staff.registration_number}\nUsername: ${staff.username}\nPassword: ${staff.temporary_password}\nGmail: ${staff.email}\nPortal URL: https://alphaeduhub.in/login\n`
      )
      .join('\n----------------------------------------\n\n');

    copyToClipboard(block, 'all-creds');
  };

  // CSV Export Helper
  const downloadCredentialsCSV = () => {
    if (!provisionedResults || provisionedResults.length === 0) return;

    const headers = ['Full Name', 'Staff Code', 'Login Username', 'Temporary Password', 'Gmail Address', 'Email Dispatched'];
    const rows = provisionedResults.map((s) => [
      `"${s.full_name}"`,
      `"${s.registration_number}"`,
      `"${s.username}"`,
      `"${s.temporary_password}"`,
      `"${s.email}"`,
      s.email_dispatched ? '"Delivered"' : '"Pending"',
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `faculty-credentials-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Reset & Onboard More
  const handleOnboardMore = () => {
    setProvisionedResults(null);
    setBatchRows([
      {
        id: `row-${Date.now()}-1`,
        full_name: '',
        email: '',
        phone: '',
        dob: '',
        gender: '',
        designation: '',
        department: '',
        portal_role: 'TEACHER',
        staff_type: STAFF_PORTAL_ROLE_CONFIG.TEACHER.staffTypeLabel,
        homeroom_class_id: '',
        monthly_salary: '',
      },
    ]);
  };

  return (
    <div className="space-y-6 pb-12 select-none">
      {/* ========================================================================= */}
      {/* 1. ACTION BAR                                                             */}
      {/* ========================================================================= */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200/70">
        <Link
          href="/institution/staff"
          className="text-xs font-medium text-slate-600 hover:text-[#185adb] transition-colors flex items-center gap-1.5"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Faculty</span>
        </Link>

        {/* Capacity Indicator & Back Button */}
        <div className="flex items-center gap-3">
          <div className="px-3.5 py-2 rounded-2xl bg-white border border-slate-200/90 shadow-2xs text-right">
            <span className="text-[10px] font-mono text-slate-400 font-semibold block uppercase">
              Staff Quota
            </span>
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>{currentStaffCount} / {maxStaffCapacity} Seats</span>
              <span className="text-slate-400 font-normal">({availableSeats} free)</span>
            </div>
          </div>

          <Link
            href="/institution/staff"
            className="px-3.5 py-2 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200/90 text-slate-600 text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer"
          >
            <span>Roster Overview</span>
          </Link>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. POST-DEPLOYMENT SUCCESS CONSOLE (REPLACES WHOLE SCREEN ON SUCCESS)     */}
      {/* ========================================================================= */}
      {provisionedResults ? (
        <div className="bg-white rounded-3xl border border-sky-100 shadow-[0_8px_30px_rgba(24,90,219,0.06)] p-6 sm:p-8 space-y-6 animate-in fade-in zoom-in-98 duration-200">
          {/* Success Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-gradient-to-r from-emerald-50 via-teal-50/60 to-sky-50 border border-emerald-200/90">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-md shadow-emerald-500/20 shrink-0">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-slate-900 tracking-tight">
                  {provisionedResults.length} Faculty Account{provisionedResults.length > 1 ? 's' : ''} Successfully Provisioned!
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Accounts have been added to <strong className="text-slate-800">{institution?.name || 'this campus'}</strong>. Automated credential emails have been dispatched to each teacher&apos;s personal Gmail.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={downloadCredentialsCSV}
                className="px-3.5 py-2 rounded-xl bg-white hover:bg-emerald-50/80 border border-emerald-300 text-emerald-800 text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer"
                title="Download CSV of generated credentials"
              >
                <Download className="w-3.5 h-3.5 text-emerald-600" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={copyAllCredentialsBlock}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                {copiedKey === 'all-creds' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-white" />
                    <span>Copied All!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy All Credentials</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Credentials Security Ledger Table */}
          <div className="border border-slate-200/90 rounded-2xl overflow-hidden shadow-2xs">
            <div className="bg-slate-50/90 px-5 py-3 border-b border-slate-200/80 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#185adb]" />
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider font-mono">
                  Generated Account Credentials Ledger
                </h3>
              </div>
              <span className="text-[11px] text-slate-500 font-medium">
                Passkeys hashed with bcrypt (cost factor 12)
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/60 text-slate-500 font-mono text-[10.5px] uppercase border-b border-slate-100">
                  <tr>
                    <th className="py-3 px-4">#</th>
                    <th className="py-3 px-4">Faculty Member</th>
                    <th className="py-3 px-4">Employee ID</th>
                    <th className="py-3 px-4">Login Username</th>
                    <th className="py-3 px-4">Temporary Password</th>
                    <th className="py-3 px-4">Target Gmail</th>
                    <th className="py-3 px-4 text-right">Email Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {provisionedResults.map((staff, idx) => {
                    const isRevealed = revealedPasswords[staff.username] || false;
                    return (
                      <tr key={staff.username} className="hover:bg-sky-50/30 transition-colors">
                        <td className="py-3 px-4 font-mono text-slate-400">{idx + 1}</td>
                        <td className="py-3 px-4 font-bold text-slate-900">{staff.full_name}</td>
                        <td className="py-3 px-4 font-mono text-[#185adb] font-bold">
                          {staff.registration_number}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-800">
                          <div className="flex items-center gap-1.5">
                            <span>{staff.username}</span>
                            <button
                              type="button"
                              onClick={() => copyToClipboard(staff.username, `user-${idx}`)}
                              className="text-slate-400 hover:text-[#185adb] transition-colors"
                              title="Copy username"
                            >
                              {copiedKey === `user-${idx}` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-slate-800">
                              {isRevealed ? staff.temporary_password : '••••••••••••'}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedPasswords((prev) => ({
                                  ...prev,
                                  [staff.username]: !isRevealed,
                                }))
                              }
                              className="text-slate-400 hover:text-slate-700 transition-colors"
                              title={isRevealed ? 'Hide Password' : 'Show Password'}
                            >
                              {isRevealed ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => copyToClipboard(staff.temporary_password, `pass-${idx}`)}
                              className="text-slate-400 hover:text-[#185adb] transition-colors"
                              title="Copy password"
                            >
                              {copiedKey === `pass-${idx}` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-600">{staff.email}</td>
                        <td className="py-3 px-4 text-right">
                          {staff.email_dispatched ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold font-mono bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <Check className="w-3 h-3 text-emerald-600" /> Dispatched
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold font-mono bg-amber-50 text-amber-800 border border-amber-200">
                              <AlertCircle className="w-3 h-3 text-amber-600" /> Queued / Manual
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Bottom Actions */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={handleOnboardMore}
              className="px-4 py-2.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200/90 text-slate-700 text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[#185adb]" />
              <span>Onboard Another Batch</span>
            </button>

            <Link
              href="/institution/staff"
              className="px-5 py-2.5 rounded-2xl bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <span>View Faculty Roster</span>
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      ) : (
        /* ========================================================================= */
        /* 3. ACTIVE ONBOARDING WORKSPACE (BATCH LEDGER OR SINGLE DOSSIER)           */
        /* ========================================================================= */
        <div className="space-y-6">
          {/* Mode Switcher Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setActiveTab('batch')}
                className={cn(
                  'px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer',
                  activeTab === 'batch'
                    ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                )}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Batch Onboarding</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('single')}
                className={cn(
                  'px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer',
                  activeTab === 'single'
                    ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                )}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Single Staff Dossier</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsSmartBulkModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-white hover:bg-sky-50 border border-slate-200 hover:border-sky-300 text-[#185adb] text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Bulk Import (.xlsx / .csv)</span>
            </button>
          </div>

          {/* TAB 1: BATCH ONBOARDING LEDGER */}
          {activeTab === 'batch' && (
            <form onSubmit={handleDeployBatch} className="space-y-4">
              <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
                {/* Ledger Header Bar */}
                <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <h2 className="text-xs font-semibold text-slate-900">Staff Onboarding Ledger</h2>
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-mono font-medium bg-sky-50 text-[#185adb]">
                      {batchRows.length} {batchRows.length === 1 ? 'Row' : 'Rows'}
                    </span>
                  </div>
                </div>

                {/* 2-Line Row Layout per Staff */}
                <div className="divide-y divide-slate-100">
                  {batchRows.map((row, idx) => {
                    const isTeaching = row.portal_role === 'TEACHER';
                    const roleMeta = STAFF_PORTAL_ROLE_CONFIG[row.portal_role];
                    return (
                      <div key={row.id} className="p-4 hover:bg-slate-50/40 transition-colors space-y-2.5">
                        {/* Line 1: Index, Full Name, Personal Email, Phone, DOB, Gender */}
                        <div className="grid grid-cols-12 gap-2.5 items-center">
                          <div className="col-span-1 flex items-center justify-center">
                            <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-slate-100 text-slate-600 font-medium text-xs tabular-nums">
                              {idx + 1}
                            </span>
                          </div>
                          <div className="col-span-11 sm:col-span-3">
                            <input
                              type="text"
                              required
                              placeholder="Full name *"
                              value={row.full_name}
                              onChange={(e) => handleUpdateRow(row.id, 'full_name', e.target.value)}
                              className="w-full h-9 px-3 bg-white border border-slate-200 focus:border-[#185adb] rounded-lg text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#185adb]/15 transition-all"
                            />
                          </div>
                          <div className="col-span-12 sm:col-span-3">
                            <input
                              type="email"
                              required
                              placeholder="Email address *"
                              value={row.email}
                              onChange={(e) => handleUpdateRow(row.id, 'email', e.target.value)}
                              className="w-full h-9 px-3 bg-white border border-slate-200 focus:border-[#185adb] rounded-lg text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#185adb]/15 transition-all"
                            />
                          </div>
                          <div className="col-span-6 sm:col-span-2">
                            <input
                              type="text"
                              required
                              placeholder="Phone number *"
                              value={row.phone}
                              onChange={(e) => handleUpdateRow(row.id, 'phone', e.target.value)}
                              className="w-full h-9 px-3 bg-white border border-slate-200 focus:border-[#185adb] rounded-lg text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#185adb]/15 transition-all"
                            />
                          </div>
                          <div className="col-span-6 sm:col-span-2">
                            <input
                              type="date"
                              required
                              title="Date of Birth *"
                              value={row.dob}
                              onChange={(e) => handleUpdateRow(row.id, 'dob', e.target.value)}
                              className="w-full h-9 px-2.5 bg-white border border-slate-200 focus:border-[#185adb] rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#185adb]/15 transition-all"
                            />
                          </div>
                          <div className="col-span-12 sm:col-span-1">
                            <select
                              required
                              aria-label="Gender"
                              value={row.gender}
                              onChange={(e) => handleUpdateRow(row.id, 'gender', e.target.value)}
                              className="w-full h-9 px-2 bg-white border border-slate-200 focus:border-[#185adb] rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#185adb]/15 transition-all cursor-pointer"
                            >
                              <option value="">Gender *</option>
                              <option value="Female">Female</option>
                              <option value="Male">Male</option>
                              <option value="Other">Other</option>
                            </select>
                          </div>
                        </div>

                        {/* Line 2: Portal Role, Designation, Subject/Desk, Homeroom (Teacher only), Salary, Delete */}
                        <div className="grid grid-cols-12 gap-2.5 items-center">
                          <div className="hidden sm:block sm:col-span-1" />
                          <div className="col-span-6 sm:col-span-2">
                            <select
                              aria-label="Portal Role"
                              value={row.portal_role}
                              onChange={(e) => {
                                const nextRole = e.target.value as StaffPortalRole;
                                const nextMeta = STAFF_PORTAL_ROLE_CONFIG[nextRole];
                                setBatchRows((prev) =>
                                  prev.map((r) =>
                                    r.id === row.id
                                      ? {
                                          ...r,
                                          portal_role: nextRole,
                                          staff_type: nextMeta.staffTypeLabel,
                                          department:
                                            nextRole === 'TEACHER'
                                              ? ''
                                              : nextMeta.emailDefaultDepartment,
                                          homeroom_class_id:
                                            nextRole === 'TEACHER' ? r.homeroom_class_id : '',
                                        }
                                      : r
                                  )
                                );
                              }}
                              className="w-full h-9 px-2.5 bg-white border border-slate-200 focus:border-[#185adb] rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#185adb]/15 transition-all cursor-pointer"
                            >
                              {ADMIN_ONBOARDABLE_STAFF_ROLES.map((cfg) => (
                                <option key={cfg.id} value={cfg.id}>
                                  {cfg.staffTypeLabel}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="col-span-6 sm:col-span-2">
                            {designedDesignations.length > 0 && !customDesigRows[row.id] ? (
                              <select
                                value={
                                  row.designation &&
                                  designedDesignations.some((d) => d.toLowerCase() === row.designation.toLowerCase())
                                    ? designedDesignations.find((d) => d.toLowerCase() === row.designation.toLowerCase())
                                    : ''
                                }
                                onChange={(e) => {
                                  if (e.target.value === '__custom__') {
                                    setCustomDesigRows((prev) => ({ ...prev, [row.id]: true }));
                                    handleUpdateRow(row.id, 'designation', '');
                                  } else {
                                    const pickedName = e.target.value;
                                    handleUpdateRow(row.id, 'designation', pickedName);
                                  }
                                }}
                                className="w-full h-9 px-2.5 bg-white border border-slate-200 focus:border-[#185adb] rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#185adb]/15 transition-all cursor-pointer"
                              >
                                <option value="">Designation</option>
                                {designedDesignations.map((desig) => (
                                  <option key={desig} value={desig}>
                                    {desig}
                                  </option>
                                ))}
                                <option value="__custom__">+ Custom...</option>
                              </select>
                            ) : (
                              <div className="flex items-center gap-1">
                                <input
                                  type="text"
                                  list={designedDesignations.length > 0 ? 'designation-suggestions' : undefined}
                                  placeholder="Designation"
                                  value={row.designation}
                                  onChange={(e) => handleUpdateRow(row.id, 'designation', e.target.value)}
                                  className="w-full h-9 px-3 bg-white border border-slate-200 focus:border-[#185adb] rounded-lg text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#185adb]/15 transition-all"
                                />
                                {designedDesignations.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setCustomDesigRows((prev) => ({ ...prev, [row.id]: false }))}
                                    className="h-9 px-2 rounded-lg border border-slate-200 text-[11px] text-slate-500 hover:text-[#185adb] cursor-pointer shrink-0"
                                  >
                                    List
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          <div className={cn('col-span-12', isTeaching ? 'sm:col-span-2' : 'sm:col-span-4')}>
                            {isTeaching ? (
                              designedSubjects.length > 0 && !customDeptRows[row.id] ? (
                                <select
                                  value={
                                    row.department &&
                                    designedSubjects.some((s) => s.toLowerCase() === row.department.toLowerCase())
                                      ? designedSubjects.find((s) => s.toLowerCase() === row.department.toLowerCase())
                                      : ''
                                  }
                                  onChange={(e) => {
                                    if (e.target.value === '__custom__') {
                                      setCustomDeptRows((prev) => ({ ...prev, [row.id]: true }));
                                      handleUpdateRow(row.id, 'department', '');
                                    } else {
                                      handleUpdateRow(row.id, 'department', e.target.value);
                                    }
                                  }}
                                  className="w-full h-9 px-2.5 bg-white border border-slate-200 focus:border-[#185adb] rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#185adb]/15 transition-all cursor-pointer"
                                >
                                  <option value="">Subject</option>
                                  {designedSubjects.map((subj) => (
                                    <option key={subj} value={subj}>
                                      {subj}
                                    </option>
                                  ))}
                                  <option value="__custom__">+ Custom...</option>
                                </select>
                              ) : (
                                <div className="flex items-center gap-1">
                                  <input
                                    type="text"
                                    placeholder="Subject"
                                    value={row.department}
                                    onChange={(e) => handleUpdateRow(row.id, 'department', e.target.value)}
                                    className="w-full h-9 px-2.5 bg-white border border-slate-200 focus:border-[#185adb] rounded-lg text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#185adb]/15 transition-all"
                                  />
                                  {designedSubjects.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => setCustomDeptRows((prev) => ({ ...prev, [row.id]: false }))}
                                      className="h-9 px-2 rounded-lg border border-slate-200 text-[11px] font-medium text-slate-500 hover:text-[#185adb] cursor-pointer shrink-0"
                                    >
                                      List
                                    </button>
                                  )}
                                </div>
                              )
                            ) : (
                              <input
                                type="text"
                                placeholder={roleMeta.emailDefaultDepartment}
                                value={row.department}
                                onChange={(e) => handleUpdateRow(row.id, 'department', e.target.value)}
                                className="w-full h-9 px-3 bg-slate-50/70 border border-slate-200 focus:bg-white focus:border-[#185adb] rounded-lg text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#185adb]/15 transition-all"
                              />
                            )}
                          </div>

                          {isTeaching && (
                            <div className="col-span-12 sm:col-span-2">
                              <select
                                value={row.homeroom_class_id}
                                onChange={(e) => handleUpdateRow(row.id, 'homeroom_class_id', e.target.value)}
                                className="w-full h-9 px-2.5 bg-white border border-slate-200 focus:border-[#185adb] rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#185adb]/15 transition-all cursor-pointer"
                              >
                                <option value="">No Homeroom</option>
                                {availableClasses.map((cls) => {
                                  const takenElsewhere = Boolean(cls.homeroom_teacher_id);
                                  const takenInBatch = batchRows.some(
                                    (other) => other.id !== row.id && other.homeroom_class_id === cls.id
                                  );
                                  const label = cls.class_label || `${cls.class_grade} — ${cls.section}`;
                                  const room = cls.room_number ? ` (Rm ${cls.room_number})` : '';
                                  return (
                                    <option
                                      key={cls.id}
                                      value={cls.id}
                                      disabled={takenElsewhere || takenInBatch}
                                    >
                                      {label}
                                      {room}
                                      {takenElsewhere
                                        ? ` — ${cls.homeroom_teacher_name || 'Assigned'}`
                                        : takenInBatch
                                        ? ' — Selected'
                                        : ''}
                                    </option>
                                  );
                                })}
                              </select>
                            </div>
                          )}

                          <div className="col-span-10 sm:col-span-2">
                            <div className="relative">
                              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-medium">₹</span>
                              <input
                                type="text"
                                inputMode="numeric"
                                placeholder="Monthly salary"
                                value={row.monthly_salary}
                                onChange={(e) =>
                                  handleUpdateRow(row.id, 'monthly_salary', e.target.value.replace(/[^\d]/g, ''))
                                }
                                className="w-full h-9 pl-7 pr-3 bg-white border border-slate-200 focus:border-[#185adb] rounded-lg text-xs text-slate-800 placeholder:text-slate-400 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#185adb]/15 transition-all"
                              />
                            </div>
                          </div>

                          <div className="col-span-2 sm:col-span-1 flex justify-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveRow(row.id)}
                              disabled={batchRows.length <= 1}
                              className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-20 disabled:pointer-events-none cursor-pointer"
                              title="Remove row"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Bottom Add Row Bar */}
                <div className="px-4 py-3 bg-slate-50/70 border-t border-slate-200/80 flex items-center justify-between flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={handleAddRow}
                    className="h-8 px-3.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-[#185adb] text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Row</span>
                  </button>

                  <div className="text-xs text-slate-600 font-medium">
                    Total Monthly Payroll:{' '}
                    <span className="font-semibold text-slate-900 tabular-nums">
                      ₹{batchRows
                        .reduce((acc, r) => acc + (Number(r.monthly_salary) || 0), 0)
                        .toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Database-driven Designation Suggestions */}
              {designedDesignations.length > 0 && (
                <datalist id="designation-suggestions">
                  {designedDesignations.map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
              )}

              {/* Deployment Action Bar */}
              <div className="px-5 py-3.5 rounded-xl bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span className="text-xs font-medium text-slate-700">
                  {batchRows.filter((r) => r.full_name && r.email).length} account(s) ready to provision
                </span>

                <div className="flex items-center gap-2.5 shrink-0">
                  <Link
                    href="/institution/staff"
                    className="h-9 px-4 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium inline-flex items-center transition-colors"
                  >
                    Cancel
                  </Link>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="h-9 px-5 rounded-lg bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {isSubmitting ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>{submissionProgress || 'Deploying...'}</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Provision Batch ({batchRows.filter((r) => r.full_name && r.email).length})</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* TAB 2: SINGLE FACULTY DETAILED DOSSIER */}
          {activeTab === 'single' && (
            <form onSubmit={handleDeploySingle} className="space-y-4">
              <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-6 space-y-6">
                {/* Section 1: Personal & Identity */}
                <div className="space-y-3">
                  <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-1.5">
                    1. Personal &amp; Identity
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Full Name *</label>
                      <input
                        type="text"
                        required
                        placeholder="Full name"
                        value={singleStaff.full_name}
                        onChange={(e) => setSingleStaff({ ...singleStaff, full_name: e.target.value })}
                        className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 text-xs font-medium"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Email Address *</label>
                      <input
                        type="email"
                        required
                        placeholder="Email address"
                        value={singleStaff.email}
                        onChange={(e) => setSingleStaff({ ...singleStaff, email: e.target.value })}
                        className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Contact Phone *</label>
                      <input
                        type="text"
                        required
                        placeholder="Phone number"
                        value={singleStaff.phone}
                        onChange={(e) => setSingleStaff({ ...singleStaff, phone: e.target.value })}
                        className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Date of Birth *</label>
                      <input
                        type="date"
                        required
                        value={singleStaff.dob}
                        onChange={(e) => setSingleStaff({ ...singleStaff, dob: e.target.value })}
                        className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Gender *</label>
                      <select
                        required
                        value={singleStaff.gender}
                        onChange={(e) => setSingleStaff({ ...singleStaff, gender: e.target.value })}
                        className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 text-xs"
                      >
                        <option value="">Select gender</option>
                        <option value="Female">Female</option>
                        <option value="Male">Male</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Blood Group</label>
                      <select
                        value={singleStaff.blood_group}
                        onChange={(e) => setSingleStaff({ ...singleStaff, blood_group: e.target.value })}
                        className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 text-xs"
                      >
                        <option value="">Not specified</option>
                        {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => (
                          <option key={bg} value={bg}>{bg}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Emergency Contact</label>
                      <input
                        type="text"
                        placeholder="Emergency phone"
                        value={singleStaff.emergency_contact}
                        onChange={(e) => setSingleStaff({ ...singleStaff, emergency_contact: e.target.value })}
                        className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 text-xs"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block font-medium text-slate-700 mb-1">Residential Address</label>
                      <input
                        type="text"
                        placeholder="Street, city, PIN"
                        value={singleStaff.address}
                        onChange={(e) => setSingleStaff({ ...singleStaff, address: e.target.value })}
                        className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* Section 2: Role & Appointment */}
                <div className="space-y-3">
                  <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-1.5">
                    2. Role &amp; Appointment
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Portal Role *</label>
                      <select
                        value={singleStaff.portal_role}
                        onChange={(e) => {
                          const nextRole = e.target.value as StaffPortalRole;
                          const nextMeta = STAFF_PORTAL_ROLE_CONFIG[nextRole];
                          setSingleStaff((prev) => ({
                            ...prev,
                            portal_role: nextRole,
                            staff_type: nextMeta.staffTypeLabel,
                            department: nextRole === 'TEACHER' ? '' : nextMeta.emailDefaultDepartment,
                            homeroom_class_id: nextRole === 'TEACHER' ? prev.homeroom_class_id : '',
                          }));
                        }}
                        className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 text-xs font-medium cursor-pointer"
                      >
                        {ADMIN_ONBOARDABLE_STAFF_ROLES.map((cfg) => (
                          <option key={cfg.id} value={cfg.id}>
                            {cfg.staffTypeLabel} ({cfg.portalLabel})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Designation</label>
                      {designedDesignations.length > 0 && !singleCustomDesig ? (
                        <select
                          value={
                            singleStaff.designation &&
                            designedDesignations.some((d) => d.toLowerCase() === singleStaff.designation.toLowerCase())
                              ? designedDesignations.find((d) => d.toLowerCase() === singleStaff.designation.toLowerCase())
                              : ''
                          }
                          onChange={(e) => {
                            if (e.target.value === '__custom__') {
                              setSingleCustomDesig(true);
                              setSingleStaff({ ...singleStaff, designation: '' });
                            } else {
                              setSingleStaff({ ...singleStaff, designation: e.target.value });
                            }
                          }}
                          className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 text-xs cursor-pointer"
                        >
                          <option value="">Select designation</option>
                          {designedDesignations.map((desig) => (
                            <option key={desig} value={desig}>{desig}</option>
                          ))}
                          <option value="__custom__">+ Custom Designation...</option>
                        </select>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            list={designedDesignations.length > 0 ? 'designation-suggestions' : undefined}
                            placeholder="Designation"
                            value={singleStaff.designation}
                            onChange={(e) => setSingleStaff({ ...singleStaff, designation: e.target.value })}
                            className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 text-xs"
                          />
                          {designedDesignations.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setSingleCustomDesig(false)}
                              className="h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-slate-500 hover:text-[#185adb] cursor-pointer shrink-0"
                            >
                              List
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    {singleStaff.portal_role === 'TEACHER' ? (
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">Primary Subject</label>
                        {designedSubjects.length > 0 && !singleCustomDept ? (
                          <select
                            value={
                              singleStaff.department &&
                              designedSubjects.some((s) => s.toLowerCase() === singleStaff.department.toLowerCase())
                                ? designedSubjects.find((s) => s.toLowerCase() === singleStaff.department.toLowerCase())
                                : ''
                            }
                            onChange={(e) => {
                              if (e.target.value === '__custom__') {
                                setSingleCustomDept(true);
                                setSingleStaff({ ...singleStaff, department: '' });
                              } else {
                                setSingleStaff({ ...singleStaff, department: e.target.value });
                              }
                            }}
                            className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 text-xs cursor-pointer"
                          >
                            <option value="">Select subject</option>
                            {designedSubjects.map((dept) => (
                              <option key={dept} value={dept}>{dept}</option>
                            ))}
                            <option value="__custom__">+ Custom Subject...</option>
                          </select>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              placeholder="Subject"
                              value={singleStaff.department}
                              onChange={(e) => setSingleStaff({ ...singleStaff, department: e.target.value })}
                              className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 text-xs"
                            />
                            {designedSubjects.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setSingleCustomDept(false)}
                                className="h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-slate-500 hover:text-[#185adb] cursor-pointer shrink-0"
                              >
                                List
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">Department / Desk</label>
                        <input
                          type="text"
                          placeholder={STAFF_PORTAL_ROLE_CONFIG[singleStaff.portal_role].emailDefaultDepartment}
                          value={singleStaff.department}
                          onChange={(e) => setSingleStaff({ ...singleStaff, department: e.target.value })}
                          className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 text-xs"
                        />
                      </div>
                    )}
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Staff Code (Optional)</label>
                      <input
                        type="text"
                        placeholder="Auto-generated if blank"
                        value={singleStaff.registration_number}
                        onChange={(e) => setSingleStaff({ ...singleStaff, registration_number: e.target.value })}
                        className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Employment Type</label>
                      <select
                        value={singleStaff.employment_type}
                        onChange={(e) => setSingleStaff({ ...singleStaff, employment_type: e.target.value })}
                        className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 text-xs"
                      >
                        <option value="Full-time">Full-time</option>
                        <option value="Part-time">Part-time</option>
                        <option value="Contract">Contract</option>
                        <option value="Visiting">Visiting</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Joining Date *</label>
                      <input
                        type="date"
                        required
                        value={singleStaff.date_joined}
                        onChange={(e) => setSingleStaff({ ...singleStaff, date_joined: e.target.value })}
                        className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 text-xs"
                      />
                    </div>
                    {singleStaff.portal_role === 'TEACHER' && (
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">Homeroom Class &amp; Section</label>
                        <select
                          value={singleStaff.homeroom_class_id}
                          onChange={(e) => setSingleStaff({ ...singleStaff, homeroom_class_id: e.target.value })}
                          className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 text-xs"
                        >
                          <option value="">No Homeroom Assigned</option>
                          {availableClasses.map((cls) => {
                            const label = cls.class_label || `${cls.class_grade} — ${cls.section}`;
                            const room = cls.room_number ? ` (Room ${cls.room_number})` : '';
                            const taken = Boolean(cls.homeroom_teacher_id);
                            return (
                              <option key={cls.id} value={cls.id} disabled={taken}>
                                {label}
                                {room}
                                {taken ? ` — Assigned to ${cls.homeroom_teacher_name || 'Faculty'}` : ''}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    )}
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Reporting To</label>
                      <input
                        type="text"
                        placeholder="Principal / Head"
                        value={singleStaff.reporting_to}
                        onChange={(e) => setSingleStaff({ ...singleStaff, reporting_to: e.target.value })}
                        className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Monthly Salary (INR)</label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-medium">₹</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="Monthly salary"
                          value={singleStaff.monthly_salary}
                          onChange={(e) =>
                            setSingleStaff({
                              ...singleStaff,
                              monthly_salary: e.target.value.replace(/[^\d]/g, ''),
                            })
                          }
                          className="w-full h-9 pl-7 pr-3 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 text-xs tabular-nums"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section 3: Qualifications & Experience */}
                <div className="space-y-3">
                  <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-1.5">
                    3. Qualifications &amp; Experience
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Highest Qualifications</label>
                      <input
                        type="text"
                        placeholder="Degree or certification"
                        value={singleStaff.qualifications}
                        onChange={(e) => setSingleStaff({ ...singleStaff, qualifications: e.target.value })}
                        className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Years of Experience</label>
                      <input
                        type="text"
                        placeholder="Years of experience"
                        value={singleStaff.experience_years}
                        onChange={(e) => setSingleStaff({ ...singleStaff, experience_years: e.target.value })}
                        className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 text-xs"
                      />
                    </div>
                    {singleStaff.portal_role === 'TEACHER' && (
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">Max Periods / Week</label>
                        <input
                          type="number"
                          min="1"
                          max="60"
                          value={singleStaff.max_periods_per_week}
                          onChange={(e) => setSingleStaff({ ...singleStaff, max_periods_per_week: Number(e.target.value) || 30 })}
                          className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 text-xs tabular-nums"
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* Credential Footer */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <Sparkles className="w-4 h-4 text-[#185adb] shrink-0" />
                    <div>
                      <span className="text-xs font-semibold text-slate-900 block">
                        Login Code: {singleStaff.registration_number.trim() || nextStaffCode || `FAC-${new Date().getFullYear()}-${String(currentStaffCount + 1).padStart(3, '0')}`}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Credentials emailed to: {singleStaff.email || 'Pending email address'}
                      </span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="h-9 px-5 rounded-lg bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {isSubmitting ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Provisioning...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Deploy Staff Account</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      )}

      <BulkStaffUploadModal
        open={isSmartBulkModalOpen}
        onClose={() => setIsSmartBulkModalOpen(false)}
        onImportComplete={async () => {
          invalidateClientNavCache('staff_');
          invalidateClientNavCache('classes_');
          invalidateClientNavCache('dashboard_');
          if (refresh) await refresh();
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('platform-data-changed'));
          }
          showToast('Bulk faculty import completed cleanly!', 'success');
        }}
      />
    </div>
  );
}
