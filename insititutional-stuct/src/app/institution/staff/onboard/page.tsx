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
} from 'lucide-react';
import { useInstitution } from '@/context/InstitutionContext';
import { useToast } from '@/context/ToastContext';
import { cn } from '@/lib/utils';

interface FacultyRow {
  id: string;
  full_name: string;
  email: string; // Personal Gmail
  phone: string;
  designation: string;
  department: string;
  staff_type: string;
  monthly_salary: number;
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

const DEFAULT_DEPARTMENTS = [
  'Mathematics',
  'Science',
  'Physics',
  'Chemistry',
  'Biology',
  'Computer Science & AI',
  'English & Literature',
  'Social Sciences',
  'Languages (Hindi/Regional)',
  'Physical Education',
  'Arts & Design',
  'Commerce & Economics',
];

const DEFAULT_DESIGNATIONS = [
  'Senior Mathematics Teacher',
  'PGT Physics Faculty',
  'TGT Science Teacher',
  'Computer Science & AI Mentor',
  'Senior English Lecturer',
  'Head of Department (HOD)',
  'Academic Coordinator',
  'Primary Section Teacher',
  'Physical Education Instructor',
  'Lab Technical Lead',
];

export default function FacultyOnboardingStudioPage() {
  const router = useRouter();
  const { institution, refresh } = useInstitution();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<'batch' | 'single'>('batch');

  // Batch Rows State (Default: 3 clean rows ready for fast onboarding)
  const [batchRows, setBatchRows] = useState<FacultyRow[]>([
    {
      id: 'row-1',
      full_name: '',
      email: '',
      phone: '+91 98765 43210',
      designation: 'Senior Mathematics Teacher',
      department: 'Mathematics',
      staff_type: 'Teacher',
      monthly_salary: 48000,
    },
    {
      id: 'row-2',
      full_name: '',
      email: '',
      phone: '+91 98765 43211',
      designation: 'PGT Physics Faculty',
      department: 'Science',
      staff_type: 'Teacher',
      monthly_salary: 46000,
    },
    {
      id: 'row-3',
      full_name: '',
      email: '',
      phone: '+91 98765 43212',
      designation: 'Computer Science & AI Mentor',
      department: 'Computer Science & AI',
      staff_type: 'Teacher',
      monthly_salary: 50000,
    },
  ]);

  // Single Dossier State
  const [singleStaff, setSingleStaff] = useState({
    full_name: '',
    email: '',
    phone: '+91 98765 43210',
    designation: 'Senior Mathematics Teacher',
    department: 'Mathematics',
    staff_type: 'Teacher',
    monthly_salary: 50000,
    reporting_to: 'Principal',
    qualifications: 'M.Sc. Mathematics, B.Ed.',
    experience_years: '6 years',
    emergency_contact: '+91 91234 56789',
    blood_group: 'B+',
  });

  // Submission & Post-deployment State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionProgress, setSubmissionProgress] = useState('');
  const [provisionedResults, setProvisionedResults] = useState<ProvisionedStaff[] | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [revealedPasswords, setRevealedPasswords] = useState<Record<string, boolean>>({});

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
        phone: '+91 98765 43210',
        designation: 'TGT Science Teacher',
        department: 'Science',
        staff_type: 'Teacher',
        monthly_salary: 45000,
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

  // Quick Sample Auto-fill for Demonstration
  const handlePopulateSampleBatch = () => {
    setBatchRows([
      {
        id: 'sample-1',
        full_name: 'Dr. Anand Ramanujan',
        email: 'anand.ramanujan@gmail.com',
        phone: '+91 98711 22334',
        designation: 'Senior Mathematics Teacher',
        department: 'Mathematics',
        staff_type: 'Teacher',
        monthly_salary: 55000,
      },
      {
        id: 'sample-2',
        full_name: 'Pooja Venkatesh',
        email: 'pooja.venkatesh@gmail.com',
        phone: '+91 98722 33445',
        designation: 'PGT Physics Faculty',
        department: 'Science',
        staff_type: 'Teacher',
        monthly_salary: 52000,
      },
      {
        id: 'sample-3',
        full_name: 'Vikramaditya Rao',
        email: 'vikram.rao.ai@gmail.com',
        phone: '+91 98733 44556',
        designation: 'Computer Science & AI Mentor',
        department: 'Computer Science & AI',
        staff_type: 'Teacher',
        monthly_salary: 58000,
      },
    ]);
    showToast('Loaded 3 sample faculty candidates for fast onboarding.', 'info');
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

    // Verify Gmail addresses
    for (const row of validRows) {
      if (!row.email.includes('@')) {
        showToast(`Please enter a valid email address for "${row.full_name}".`, 'error');
        return;
      }
    }

    try {
      setIsSubmitting(true);
      setSubmissionProgress('1/3 Provisioning faculty records in database...');

      const response = await fetch('/api/institution/staff/bulk-upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          staffMembers: validRows.map((r) => ({
            full_name: r.full_name.trim(),
            email: r.email.trim(),
            phone: r.phone.trim(),
            designation: r.designation,
            department: r.department,
            staff_type: r.staff_type,
            monthly_salary: r.monthly_salary,
          })),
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
      setProvisionedResults(results);

      // Refresh institution context & platform data
      if (refresh) await refresh();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('platform-data-changed'));
      }

      showToast(`Successfully provisioned and onboarded ${results.length} faculty accounts!`, 'success');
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

    if (!singleStaff.full_name.trim() || !singleStaff.email.trim()) {
      showToast('Full Name and Personal Gmail are required.', 'error');
      return;
    }

    try {
      setIsSubmitting(true);
      setSubmissionProgress('Creating faculty profile & hashing password...');

      const response = await fetch('/api/institution/staff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(singleStaff),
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
        phone: '+91 98765 43210',
        designation: 'Senior Mathematics Teacher',
        department: 'Mathematics',
        staff_type: 'Teacher',
        monthly_salary: 48000,
      },
    ]);
  };

  return (
    <div className="space-y-6 pb-12 select-none">
      {/* ========================================================================= */}
      {/* 1. TOP BREADCRUMB & CONTEXT HEADER                                        */}
      {/* ========================================================================= */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-sky-100">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 mb-1">
            <Link
              href="/institution/staff"
              className="hover:text-[#185adb] transition-colors flex items-center gap-1 text-slate-600"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Faculty &amp; Staff</span>
            </Link>
            <span className="text-slate-300 font-mono">/</span>
            <span className="text-[#185adb] font-bold">Onboarding Studio</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2.5">
            <span>Faculty Onboarding Studio</span>
            <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-mono font-bold uppercase bg-sky-50 text-[#185adb] border border-sky-200">
              CAMPUS PROVISIONING
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Provision faculty accounts, generate secure usernames, and automatically dispatch credentials via Gmail.
          </p>
        </div>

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
                <h2 className="text-lg font-black text-slate-900 tracking-tight">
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
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 p-1 bg-white border border-slate-200/90 rounded-2xl shadow-2xs">
              <button
                type="button"
                onClick={() => setActiveTab('batch')}
                className={cn(
                  'px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer',
                  activeTab === 'batch'
                    ? 'bg-[#185adb] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                )}
              >
                <Users className="w-4 h-4" />
                <span>Batch Onboarding Ledger (1 to 10)</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('single')}
                className={cn(
                  'px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer',
                  activeTab === 'single'
                    ? 'bg-[#185adb] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                )}
              >
                <FileText className="w-4 h-4" />
                <span>Single Faculty Detailed Dossier</span>
              </button>
            </div>

            {activeTab === 'batch' && (
              <button
                type="button"
                onClick={handlePopulateSampleBatch}
                className="px-3.5 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200/80 text-[#185adb] text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer"
                title="Fill 3 realistic faculty candidates for quick testing"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#185adb]" />
                <span>Pre-fill Sample Batch (3 Teachers)</span>
              </button>
            )}
          </div>

          {/* TAB 1: BATCH ONBOARDING LEDGER */}
          {activeTab === 'batch' && (
            <form onSubmit={handleDeployBatch} className="space-y-6">
              <div className="bg-white rounded-3xl border border-sky-100/90 shadow-[0_4px_20px_rgba(24,90,219,0.05)] overflow-hidden">
                {/* Ledger Header Bar */}
                <div className="p-5 border-b border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <span>Multi-Faculty Candidate Ledger</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-sky-100 text-[#185adb]">
                        {batchRows.length} Rows Configured
                      </span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Add as many teachers as you need. Fill names and personal Gmails; IDs and login passkeys will be generated automatically.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleAddRow}
                    className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-sky-50 border border-slate-200/90 text-[#185adb] hover:border-sky-300 text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Faculty Row</span>
                  </button>
                </div>

                {/* Interactive Multi-Row Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 text-slate-500 font-mono text-[10px] uppercase border-b border-slate-200/80">
                      <tr>
                        <th className="py-3 px-3 w-10 text-center">#</th>
                        <th className="py-3 px-3 min-w-[200px]">Full Name *</th>
                        <th className="py-3 px-3 min-w-[220px]">Personal Gmail *</th>
                        <th className="py-3 px-3 min-w-[180px]">Designation</th>
                        <th className="py-3 px-3 min-w-[150px]">Department</th>
                        <th className="py-3 px-3 min-w-[130px]">Role / Type</th>
                        <th className="py-3 px-3 min-w-[130px]">Phone Number</th>
                        <th className="py-3 px-3 min-w-[120px]">Salary (₹)</th>
                        <th className="py-3 px-3 w-12 text-center"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {batchRows.map((row, idx) => (
                        <tr key={row.id} className="hover:bg-sky-50/20 transition-colors">
                          <td className="py-3 px-3 text-center font-mono text-slate-400 font-bold">
                            {idx + 1}
                          </td>

                          {/* Full Name */}
                          <td className="py-2.5 px-3">
                            <input
                              type="text"
                              required
                              placeholder="e.g. Dr. Rajesh Khanna"
                              value={row.full_name}
                              onChange={(e) => handleUpdateRow(row.id, 'full_name', e.target.value)}
                              className="w-full px-3 py-1.5 bg-slate-50/80 hover:bg-white focus:bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#185adb] transition-all"
                            />
                          </td>

                          {/* Personal Gmail */}
                          <td className="py-2.5 px-3">
                            <input
                              type="email"
                              required
                              placeholder="e.g. rajesh.khanna@gmail.com"
                              value={row.email}
                              onChange={(e) => handleUpdateRow(row.id, 'email', e.target.value)}
                              className="w-full px-3 py-1.5 bg-slate-50/80 hover:bg-white focus:bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-[#185adb] transition-all"
                            />
                          </td>

                          {/* Designation */}
                          <td className="py-2.5 px-3">
                            <input
                              type="text"
                              list="designation-suggestions"
                              placeholder="e.g. Senior Faculty"
                              value={row.designation}
                              onChange={(e) => handleUpdateRow(row.id, 'designation', e.target.value)}
                              className="w-full px-3 py-1.5 bg-slate-50/80 hover:bg-white focus:bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-[#185adb] transition-all"
                            />
                          </td>

                          {/* Department */}
                          <td className="py-2.5 px-3">
                            <select
                              value={row.department}
                              onChange={(e) => handleUpdateRow(row.id, 'department', e.target.value)}
                              className="w-full px-2.5 py-1.5 bg-slate-50/80 hover:bg-white focus:bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-[#185adb] transition-all cursor-pointer"
                            >
                              {DEFAULT_DEPARTMENTS.map((dept) => (
                                <option key={dept} value={dept}>
                                  {dept}
                                </option>
                              ))}
                            </select>
                          </td>

                          {/* Staff Type */}
                          <td className="py-2.5 px-3">
                            <select
                              value={row.staff_type}
                              onChange={(e) => handleUpdateRow(row.id, 'staff_type', e.target.value)}
                              className="w-full px-2.5 py-1.5 bg-slate-50/80 hover:bg-white focus:bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-[#185adb] transition-all cursor-pointer"
                            >
                              <option value="Teacher">Teacher / Faculty</option>
                              <option value="HOD">Head of Dept (HOD)</option>
                              <option value="Coordinator">Academic Coordinator</option>
                              <option value="Librarian">Librarian</option>
                              <option value="Lab Assistant">Lab Assistant</option>
                            </select>
                          </td>

                          {/* Phone */}
                          <td className="py-2.5 px-3">
                            <input
                              type="text"
                              placeholder="+91 98765 43210"
                              value={row.phone}
                              onChange={(e) => handleUpdateRow(row.id, 'phone', e.target.value)}
                              className="w-full px-3 py-1.5 bg-slate-50/80 hover:bg-white focus:bg-white border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-none focus:border-[#185adb] transition-all"
                            />
                          </td>

                          {/* Salary */}
                          <td className="py-2.5 px-3">
                            <input
                              type="number"
                              min="0"
                              step="1000"
                              value={row.monthly_salary}
                              onChange={(e) =>
                                handleUpdateRow(row.id, 'monthly_salary', Number(e.target.value) || 0)
                              }
                              className="w-full px-3 py-1.5 bg-slate-50/80 hover:bg-white focus:bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-[#185adb] transition-all"
                            />
                          </td>

                          {/* Delete Action */}
                          <td className="py-2.5 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveRow(row.id)}
                              disabled={batchRows.length <= 1}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                              title="Delete row"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Bottom Add Row Bar */}
                <div className="p-4 bg-slate-50/50 border-t border-slate-100 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={handleAddRow}
                    className="px-4 py-2 rounded-xl bg-white hover:bg-sky-50 border border-slate-200 text-[#185adb] text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Another Faculty Member</span>
                  </button>

                  <div className="text-xs text-slate-500 font-medium">
                    Total Salary Budget: ₹
                    {batchRows
                      .reduce((acc, r) => acc + (Number(r.monthly_salary) || 0), 0)
                      .toLocaleString('en-IN')}
                    /month
                  </div>
                </div>
              </div>

              {/* Data Datalists for Suggestions */}
              <datalist id="designation-suggestions">
                {DEFAULT_DESIGNATIONS.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>

              {/* Deployment Action Bar */}
              <div className="p-5 rounded-2xl bg-gradient-to-r from-sky-50 via-white to-blue-50/40 border border-sky-200/80 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-sky-100 text-[#185adb] flex items-center justify-center font-bold shrink-0">
                    <Sparkles className="w-5 h-5 text-[#185adb]" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-900">
                      Ready to Deploy {batchRows.filter((r) => r.full_name && r.email).length} Faculty Account{batchRows.filter((r) => r.full_name && r.email).length === 1 ? '' : 's'}
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Generates login usernames (`FAC-2026-XXX@alphaeduhub.in`), random temporary passwords, and delivers onboarding welcome letters via Gmail.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <Link
                    href="/institution/staff"
                    className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 text-xs font-bold transition-colors"
                  >
                    Cancel
                  </Link>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-6 py-2.5 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-bold shadow-md shadow-sky-500/25 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {isSubmitting ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>{submissionProgress || 'Deploying Accounts...'}</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Provision &amp; Deploy Batch ({batchRows.filter((r) => r.full_name && r.email).length})</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* TAB 2: SINGLE FACULTY DETAILED DOSSIER */}
          {activeTab === 'single' && (
            <form onSubmit={handleDeploySingle} className="space-y-6">
              <div className="bg-white rounded-3xl border border-sky-100/90 shadow-[0_4px_20px_rgba(24,90,219,0.05)] p-6 sm:p-8 space-y-6">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Comprehensive Faculty Dossier
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Register a single key faculty or administrative leader with detailed educational credentials.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {/* Full Name */}
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Full Legal Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Dr. Rajesh Khanna"
                      value={singleStaff.full_name}
                      onChange={(e) => setSingleStaff({ ...singleStaff, full_name: e.target.value })}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb] text-xs font-semibold"
                    />
                  </div>

                  {/* Personal Gmail */}
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Personal Gmail Address *
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="e.g. rajesh.khanna@gmail.com"
                      value={singleStaff.email}
                      onChange={(e) => setSingleStaff({ ...singleStaff, email: e.target.value })}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb] text-xs"
                    />
                    <span className="text-[10px] text-slate-400 mt-0.5 block">
                      Credentials and portal sign-in credentials will be dispatched here.
                    </span>
                  </div>

                  {/* Contact Phone */}
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Contact Phone</label>
                    <input
                      type="text"
                      placeholder="+91 98765 43210"
                      value={singleStaff.phone}
                      onChange={(e) => setSingleStaff({ ...singleStaff, phone: e.target.value })}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb] text-xs"
                    />
                  </div>

                  {/* Designation */}
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Designation</label>
                    <input
                      type="text"
                      list="designation-suggestions"
                      placeholder="e.g. Senior Mathematics Teacher"
                      value={singleStaff.designation}
                      onChange={(e) => setSingleStaff({ ...singleStaff, designation: e.target.value })}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb] text-xs"
                    />
                  </div>

                  {/* Department */}
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Department</label>
                    <select
                      value={singleStaff.department}
                      onChange={(e) => setSingleStaff({ ...singleStaff, department: e.target.value })}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb] text-xs"
                    >
                      {DEFAULT_DEPARTMENTS.map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Staff Type */}
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Staff Role</label>
                    <select
                      value={singleStaff.staff_type}
                      onChange={(e) => setSingleStaff({ ...singleStaff, staff_type: e.target.value })}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb] text-xs"
                    >
                      <option value="Teacher">Teacher / Faculty</option>
                      <option value="HOD">Head of Department (HOD)</option>
                      <option value="Coordinator">Academic Coordinator</option>
                      <option value="Office Administrator">Office Administrator</option>
                      <option value="Librarian">Librarian</option>
                    </select>
                  </div>

                  {/* Qualifications */}
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Qualifications</label>
                    <input
                      type="text"
                      placeholder="e.g. M.Sc. Mathematics, B.Ed. (Gold Medalist)"
                      value={singleStaff.qualifications}
                      onChange={(e) => setSingleStaff({ ...singleStaff, qualifications: e.target.value })}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb] text-xs"
                    />
                  </div>

                  {/* Experience */}
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Experience</label>
                    <input
                      type="text"
                      placeholder="e.g. 8 years teaching CBSE senior secondary"
                      value={singleStaff.experience_years}
                      onChange={(e) => setSingleStaff({ ...singleStaff, experience_years: e.target.value })}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb] text-xs"
                    />
                  </div>

                  {/* Monthly Salary */}
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Monthly Salary (INR)
                    </label>
                    <input
                      type="number"
                      value={singleStaff.monthly_salary}
                      onChange={(e) =>
                        setSingleStaff({ ...singleStaff, monthly_salary: Number(e.target.value) || 0 })
                      }
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb] text-xs"
                    />
                  </div>

                  {/* Emergency Contact */}
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Emergency Contact Phone
                    </label>
                    <input
                      type="text"
                      placeholder="+91 91234 56789"
                      value={singleStaff.emergency_contact}
                      onChange={(e) => setSingleStaff({ ...singleStaff, emergency_contact: e.target.value })}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb] text-xs"
                    />
                  </div>
                </div>

                {/* Dynamic Credential Projection Banner */}
                <div className="p-4 rounded-2xl bg-sky-50/80 border border-sky-100 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <Sparkles className="w-5 h-5 text-[#185adb] shrink-0" />
                    <div>
                      <span className="text-xs font-bold text-slate-900 block">
                        Target Account ID: {singleStaff.full_name ? `FAC-2026-${String(currentStaffCount + 1).padStart(3, '0')}@alphaeduhub.in` : 'FAC-2026-XXX@alphaeduhub.in'}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Dispatch recipient: {singleStaff.email || 'Awaiting personal Gmail...'}
                      </span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-6 py-2.5 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-bold shadow-md shadow-sky-500/25 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {isSubmitting ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Provisioning...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Deploy Faculty Dossier</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
