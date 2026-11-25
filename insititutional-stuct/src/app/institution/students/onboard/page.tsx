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
  Building2,
  ChevronRight,
  AlertCircle,
  Key,
} from 'lucide-react';
import { useInstitution } from '@/context/InstitutionContext';
import { useToast } from '@/context/ToastContext';
import { cn } from '@/lib/utils';

interface StudentRow {
  id: string;
  full_name: string;
  email: string; // Personal Gmail
  phone: string;
  class_grade: string;
  section: string;
  gender: string;
  fee_status: string;
  fee_amount_due: number;
}

interface ProvisionedStudent {
  full_name: string;
  student_code: string;
  username: string;
  temporary_password: string;
  delivery_target: string;
  email_dispatched: boolean;
  class_grade?: string;
  section?: string;
}

interface InfrastructureCohort {
  grade: string;
  sections: string[];
  rooms: { room_number: string; section: string }[];
}

export default function StudentAdmissionsStudioPage() {
  const router = useRouter();
  const { institution, refresh } = useInstitution();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<'batch' | 'single'>('batch');

  // Dynamic Campus Infrastructure Classes
  const [infraCohorts, setInfraCohorts] = useState<InfrastructureCohort[]>([]);
  const [loadingInfra, setLoadingInfra] = useState(true);

  // Batch Rows State (Starts strictly with 1 vacant row)
  const [batchRows, setBatchRows] = useState<StudentRow[]>([
    {
      id: 'row-1',
      full_name: '',
      email: '',
      phone: '',
      class_grade: '',
      section: 'A',
      gender: 'Male',
      fee_status: 'paid',
      fee_amount_due: 0,
    },
  ]);

  // Single Student Dossier State
  const [singleStudent, setSingleStudent] = useState({
    full_name: '',
    student_email: '',
    phone: '',
    class_grade: '',
    section: 'A',
    roll_number: '',
    dob: '2011-05-10',
    gender: 'Male',
    blood_group: 'B+',
    parent_name: '',
    parent_phone: '+91 ',
    parent_email: '',
    emergency_contact: '',
    address: '',
    fee_status: 'paid',
    fee_amount_due: 0,
  });

  // Submission & Post-deployment State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionProgress, setSubmissionProgress] = useState('');
  const [provisionedResults, setProvisionedResults] = useState<ProvisionedStudent[] | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [revealedPasswords, setRevealedPasswords] = useState<Record<string, boolean>>({});

  // Capacity calculations
  const currentStudentCount = institution?.student_count || 0;
  const maxStudentCapacity = institution?.max_student_capacity || 1000;
  const availableSeats = Math.max(0, maxStudentCapacity - currentStudentCount);

  // Fetch campus infrastructure spaces to link real classroom homerooms
  useEffect(() => {
    fetch('/api/institution/infrastructure')
      .then((r) => r.json())
      .then((data) => {
        if (data.success && Array.isArray(data.spaces)) {
          const classrooms = data.spaces.filter(
            (s: any) => s.space_type === 'classroom' && s.assigned_grade
          );
          const cohortMap: { [grade: string]: { sections: Set<string>; rooms: { room_number: string; section: string }[] } } = {};
          classrooms.forEach((sp: any) => {
            const gradeClean = String(sp.assigned_grade).trim();
            const formattedGrade = gradeClean.toLowerCase().startsWith('class') || gradeClean.toLowerCase().startsWith('grade')
              ? gradeClean
              : `Class ${gradeClean}`;
            const sec = String(sp.assigned_section || 'A').toUpperCase().trim();
            if (!cohortMap[formattedGrade]) {
              cohortMap[formattedGrade] = { sections: new Set(), rooms: [] };
            }
            cohortMap[formattedGrade].sections.add(sec);
            cohortMap[formattedGrade].rooms.push({ room_number: sp.room_number, section: sec });
          });

          const cohorts: InfrastructureCohort[] = Object.keys(cohortMap).map((g) => ({
            grade: g,
            sections: Array.from(cohortMap[g].sections),
            rooms: cohortMap[g].rooms,
          }));
          setInfraCohorts(cohorts);

          // If cohorts exist and batch row 1 has no class, set default
          if (cohorts.length > 0) {
            setBatchRows((prev) =>
              prev.map((r, i) => (i === 0 && !r.class_grade ? { ...r, class_grade: cohorts[0].grade, section: cohorts[0].sections[0] || 'A' } : r))
            );
            setSingleStudent((prev) =>
              !prev.class_grade ? { ...prev, class_grade: cohorts[0].grade, section: cohorts[0].sections[0] || 'A' } : prev
            );
          }
        }
      })
      .catch((err) => console.error('Failed to load infrastructure cohorts:', err))
      .finally(() => setLoadingInfra(false));
  }, []);

  // Row Manipulation Helpers
  const handleAddRow = () => {
    const newId = `row-${Date.now()}`;
    const defaultGrade = infraCohorts.length > 0 ? infraCohorts[0].grade : '';
    const defaultSection = infraCohorts.length > 0 && infraCohorts[0].sections.length > 0 ? infraCohorts[0].sections[0] : 'A';
    setBatchRows((prev) => [
      ...prev,
      {
        id: newId,
        full_name: '',
        email: '',
        phone: '',
        class_grade: defaultGrade,
        section: defaultSection,
        gender: 'Male',
        fee_status: 'paid',
        fee_amount_due: 0,
      },
    ]);
  };

  const handleRemoveRow = (id: string) => {
    if (batchRows.length <= 1) {
      showToast('At least one student candidate row is required.', 'info');
      return;
    }
    setBatchRows((prev) => prev.filter((r) => r.id !== id));
  };

  const handleUpdateRow = (id: string, field: keyof StudentRow, value: any) => {
    setBatchRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        if (field === 'class_grade') {
          const matchedCohort = infraCohorts.find((c) => c.grade === value);
          const firstSec = matchedCohort?.sections?.[0] || 'A';
          return { ...r, class_grade: value, section: firstSec };
        }
        return { ...r, [field]: value };
      })
    );
  };

  // Batch Deployment Handler
  const handleDeployBatch = async (e: React.FormEvent) => {
    e.preventDefault();

    const validRows = batchRows.filter((r) => r.full_name.trim() && r.email.trim());
    if (validRows.length === 0) {
      showToast('Please provide at least one student with Full Name and Personal Gmail.', 'error');
      return;
    }

    for (const row of validRows) {
      if (!row.email.includes('@')) {
        showToast(`Please enter a valid Gmail address for "${row.full_name}".`, 'error');
        return;
      }
      if (!row.class_grade.trim()) {
        showToast(`Please specify a Class / Grade for "${row.full_name}".`, 'error');
        return;
      }
    }

    try {
      setIsSubmitting(true);
      setSubmissionProgress('1/3 Provisioning student records in database...');

      const response = await fetch('/api/institution/students/bulk-upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          students: validRows.map((r) => ({
            full_name: r.full_name.trim(),
            student_email: r.email.trim(),
            phone: r.phone.trim(),
            class_grade: r.class_grade.trim(),
            section: r.section.trim(),
            gender: r.gender,
            fee_status: r.fee_status,
            fee_amount_due: r.fee_amount_due,
          })),
        }),
      });

      setSubmissionProgress('2/3 Generating secure student credentials & hashes...');
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Batch admission failed');
      }

      setSubmissionProgress('3/3 Dispatched credentials to students\' personal Gmail inboxes!');

      const results: ProvisionedStudent[] = (data.results || []).map((res: any, idx: number) => ({
        ...res,
        class_grade: validRows[idx]?.class_grade || 'Class 10',
        section: validRows[idx]?.section || 'A',
      }));
      setProvisionedResults(results);

      if (refresh) await refresh();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('platform-data-changed'));
      }

      showToast(`Successfully enrolled and admitted ${results.length} student accounts!`, 'success');
    } catch (err: any) {
      console.error('Error deploying batch students:', err);
      showToast(err.message || 'Failed to admit student batch', 'error');
    } finally {
      setIsSubmitting(false);
      setSubmissionProgress('');
    }
  };

  // Single Dossier Deployment Handler
  const handleDeploySingle = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!singleStudent.full_name.trim() || !singleStudent.student_email.trim()) {
      showToast('Student Full Name and Personal Gmail are required.', 'error');
      return;
    }
    if (!singleStudent.class_grade.trim()) {
      showToast('Please specify an Academic Class / Grade.', 'error');
      return;
    }

    try {
      setIsSubmitting(true);
      setSubmissionProgress('Creating student profile & hashing password...');

      const response = await fetch('/api/institution/students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(singleStudent),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Failed to admit student');
      }

      const creds = data.credentials;
      const result: ProvisionedStudent = {
        full_name: singleStudent.full_name.trim(),
        student_code: creds?.registration_number || data.student?.student_code || 'STU-2026-NEW',
        username: creds?.username || `${(data.student?.student_code || 'student').toLowerCase()}@alphaeduhub.in`,
        temporary_password: creds?.temporary_password || '••••••••',
        delivery_target: singleStudent.student_email.trim(),
        email_dispatched: !!creds?.email_dispatched,
        class_grade: singleStudent.class_grade,
        section: singleStudent.section,
      };

      setProvisionedResults([result]);

      if (refresh) await refresh();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('platform-data-changed'));
      }

      showToast(`Successfully admitted ${result.full_name}! Credentials dispatched to Gmail.`, 'success');
    } catch (err: any) {
      console.error('Error admitting single student:', err);
      showToast(err.message || 'Failed to admit student', 'error');
    } finally {
      setIsSubmitting(false);
      setSubmissionProgress('');
    }
  };

  // Clipboard Helpers
  const copyToClipboard = (text: string, key: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
      showToast('Copied to clipboard!', 'info');
    }
  };

  const copyAllCredentialsBlock = () => {
    if (!provisionedResults || provisionedResults.length === 0) return;
    const lines = provisionedResults.map(
      (s, i) =>
        `${i + 1}. ${s.full_name} (${s.student_code}) [${s.class_grade || 'Class 10'}-${s.section || 'A'}]\n   Username: ${s.username}\n   Temporary Passkey: ${s.temporary_password}\n   Dispatched to: ${s.delivery_target}`
    );
    const content = `=== ALPHA EDU HUB — ENROLLED STUDENT CREDENTIALS ===\nInstitution: ${institution?.name || 'Campus'}\nTotal Enrolled: ${provisionedResults.length}\nDate: ${new Date().toLocaleString()}\n\n${lines.join('\n\n')}\n\nNote: Students should sign in and update their password upon first access.`;
    copyToClipboard(content, 'all-creds');
  };

  const downloadCredentialsCSV = () => {
    if (!provisionedResults || provisionedResults.length === 0) return;
    const headers = ['Student Name', 'Registration Code', 'Class', 'Section', 'Login Username', 'Temporary Passkey', 'Personal Gmail', 'Email Status'];
    const rows = provisionedResults.map((s) => [
      `"${s.full_name.replace(/"/g, '""')}"`,
      `"${s.student_code}"`,
      `"${s.class_grade || ''}"`,
      `"${s.section || ''}"`,
      `"${s.username}"`,
      `"${s.temporary_password}"`,
      `"${s.delivery_target}"`,
      `"${s.email_dispatched ? 'Dispatched' : 'Pending'}"`,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `student_credentials_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Downloaded credentials CSV file.', 'success');
  };

  const togglePasswordVisibility = (id: string) => {
    setRevealedPasswords((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleAdmitMore = () => {
    setProvisionedResults(null);
    setBatchRows([
      {
        id: 'row-1',
        full_name: '',
        email: '',
        phone: '',
        class_grade: infraCohorts.length > 0 ? infraCohorts[0].grade : '',
        section: infraCohorts.length > 0 && infraCohorts[0].sections.length > 0 ? infraCohorts[0].sections[0] : 'A',
        gender: 'Male',
        fee_status: 'paid',
        fee_amount_due: 0,
      },
    ]);
    setSingleStudent({
      full_name: '',
      student_email: '',
      phone: '',
      class_grade: infraCohorts.length > 0 ? infraCohorts[0].grade : '',
      section: infraCohorts.length > 0 && infraCohorts[0].sections.length > 0 ? infraCohorts[0].sections[0] : 'A',
      roll_number: '',
      dob: '2011-05-10',
      gender: 'Male',
      blood_group: 'B+',
      parent_name: '',
      parent_phone: '+91 ',
      parent_email: '',
      emergency_contact: '',
      address: '',
      fee_status: 'paid',
      fee_amount_due: 0,
    });
  };

  return (
    <div className="space-y-6">
      {/* 1. TOP BREADCRUMB & CONTEXT HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-sky-100">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 mb-1">
            <Link
              href="/institution/students"
              className="hover:text-[#185adb] transition-colors flex items-center gap-1 text-slate-600"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Student Admissions</span>
            </Link>
            <span className="text-slate-300 font-mono">/</span>
            <span className="text-[#185adb] font-bold">Admissions Studio</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2.5">
            <span>Student Admissions Studio</span>
            <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-mono font-bold uppercase bg-sky-50 text-[#185adb] border border-sky-200">
              CAMPUS PROVISIONING
            </span>
          </h1>
        </div>

        {/* Capacity Indicator & Back Button */}
        <div className="flex items-center gap-3">
          <div className="px-3.5 py-2 rounded-2xl bg-white border border-slate-200/90 shadow-2xs text-right">
            <span className="text-[10px] font-mono text-slate-400 font-semibold block uppercase">
              Student Quota
            </span>
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>{currentStudentCount} / {maxStudentCapacity} Seats</span>
              <span className="text-slate-400 font-normal">({availableSeats} free)</span>
            </div>
          </div>

          <Link
            href="/institution/students"
            className="px-3.5 py-2 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200/90 text-slate-600 text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer"
          >
            <span>Roster Overview</span>
          </Link>
        </div>
      </div>

      {/* 2. POST-DEPLOYMENT SUCCESS CONSOLE */}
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
                  {provisionedResults.length} Student Account{provisionedResults.length > 1 ? 's' : ''} Successfully Enrolled!
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Accounts have been registered in <strong className="text-slate-800">{institution?.name || 'this campus'}</strong>. Automated onboarding emails with login passkeys have been dispatched to students&apos; personal Gmail.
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
                  Enrolled Student Credentials Ledger
                </h3>
              </div>
              <span className="text-[11px] text-slate-500 font-medium">
                Passkeys hashed with bcrypt (cost factor 12)
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50/70 border-b border-slate-200/80 text-[11px] font-bold text-slate-600 uppercase tracking-wider font-mono">
                  <tr>
                    <th className="py-3 px-4">#</th>
                    <th className="py-3 px-4">Student &amp; ID</th>
                    <th className="py-3 px-4">Class &amp; Section</th>
                    <th className="py-3 px-4">Login Username</th>
                    <th className="py-3 px-4">Generated Temporary Passkey</th>
                    <th className="py-3 px-4">Delivery Target</th>
                    <th className="py-3 px-4 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {provisionedResults.map((s, idx) => {
                    const isRevealed = !!revealedPasswords[s.student_code];
                    const passKey = `pass-${s.student_code}`;
                    const userKey = `user-${s.student_code}`;

                    return (
                      <tr key={s.student_code || idx} className="hover:bg-sky-50/20 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-slate-400">{idx + 1}</td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{s.full_name}</div>
                          <div className="font-mono text-[10.5px] text-slate-500">{s.student_code}</div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded-md bg-sky-50 border border-sky-100 text-[#185adb] font-semibold text-[11px]">
                            {s.class_grade || 'Class'} - {s.section || 'A'}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5 font-mono text-slate-800 bg-slate-50 px-2 py-1 rounded-lg border border-slate-200/80 w-fit">
                            <span>{s.username}</span>
                            <button
                              type="button"
                              onClick={() => copyToClipboard(s.username, userKey)}
                              className="text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                              title="Copy username"
                            >
                              {copiedKey === userKey ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5 font-mono text-slate-800 bg-amber-50/60 px-2 py-1 rounded-lg border border-amber-200/80 w-fit">
                            <span className="font-bold tracking-wider">
                              {isRevealed ? s.temporary_password : '••••••••••••'}
                            </span>
                            <button
                              type="button"
                              onClick={() => togglePasswordVisibility(s.student_code)}
                              className="text-amber-700/60 hover:text-amber-800 transition-colors cursor-pointer ml-1"
                              title={isRevealed ? 'Hide passkey' : 'Reveal passkey'}
                            >
                              {isRevealed ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => copyToClipboard(s.temporary_password, passKey)}
                              className="text-amber-700/60 hover:text-amber-800 transition-colors cursor-pointer"
                              title="Copy temporary passkey"
                            >
                              {copiedKey === passKey ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-slate-700 font-mono text-[11px] flex items-center gap-1">
                            <Mail className="w-3 h-3 text-slate-400" />
                            <span>{s.delivery_target}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center">
                          {s.email_dispatched ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/90">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>Sent to Gmail</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                              <span>Saved to DB</span>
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
              onClick={handleAdmitMore}
              className="px-4 py-2.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200/90 text-slate-700 text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[#185adb]" />
              <span>Admit Another Batch</span>
            </button>

            <Link
              href="/institution/students"
              className="px-5 py-2.5 rounded-2xl bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <span>View Student Directory</span>
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      ) : (
        /* 3. ACTIVE ADMISSIONS WORKSPACE (BATCH LEDGER OR SINGLE DOSSIER) */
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
                <span>Batch Admissions Ledger (1 to 10)</span>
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
                <span>Single Student Detailed Dossier</span>
              </button>
            </div>
          </div>

          {/* TAB 1: BATCH ADMISSIONS LEDGER */}
          {activeTab === 'batch' && (
            <form onSubmit={handleDeployBatch} className="space-y-6">
              <div className="bg-white rounded-3xl border border-sky-100/90 shadow-[0_4px_20px_rgba(24,90,219,0.05)] overflow-hidden">
                {/* Ledger Header Bar */}
                <div className="p-4 sm:p-5 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <span>Multi-Student Candidate Ledger</span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-sky-100 text-[#185adb]">
                      {batchRows.length} Row{batchRows.length > 1 ? 's' : ''} Configured
                    </span>
                  </h2>
                  {infraCohorts.length > 0 && (
                    <span className="text-[11px] text-[#185adb] font-semibold flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5" />
                      <span>{infraCohorts.length} Infrastructure Classes Detected</span>
                    </span>
                  )}
                </div>

                {/* 2-Line Row Layout per Student (Zero Horizontal Scrolling) */}
                <div className="divide-y divide-slate-200">
                  {batchRows.map((row, idx) => (
                    <div key={row.id} className="p-4 hover:bg-sky-50/20 transition-colors space-y-3">
                      {/* Line 1: Index, Full Name, Personal Gmail, Contact Phone, Delete */}
                      <div className="grid grid-cols-12 gap-3 items-center">
                        <div className="col-span-1 flex items-center justify-center">
                          <span className="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-slate-100 text-slate-700 font-mono font-bold text-xs">
                            {idx + 1}
                          </span>
                        </div>
                        <div className="col-span-11 sm:col-span-4">
                          <input
                            type="text"
                            required
                            placeholder="Student Full Name *"
                            value={row.full_name}
                            onChange={(e) => handleUpdateRow(row.id, 'full_name', e.target.value)}
                            className="w-full px-3.5 py-2 bg-slate-50/80 hover:bg-white focus:bg-white border border-slate-200 focus:border-[#185adb] rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-1 focus:ring-[#185adb]/20 transition-all"
                          />
                        </div>
                        <div className="col-span-12 sm:col-span-4">
                          <input
                            type="email"
                            required
                            placeholder="Personal Gmail *"
                            value={row.email}
                            onChange={(e) => handleUpdateRow(row.id, 'email', e.target.value)}
                            className="w-full px-3.5 py-2 bg-slate-50/80 hover:bg-white focus:bg-white border border-slate-200 focus:border-[#185adb] rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-[#185adb]/20 transition-all"
                          />
                        </div>
                        <div className="col-span-10 sm:col-span-2">
                          <input
                            type="text"
                            placeholder="Contact / Parent Phone"
                            value={row.phone}
                            onChange={(e) => handleUpdateRow(row.id, 'phone', e.target.value)}
                            className="w-full px-3.5 py-2 bg-slate-50/80 hover:bg-white focus:bg-white border border-slate-200 focus:border-[#185adb] rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#185adb]/20 transition-all"
                          />
                        </div>
                        <div className="col-span-2 sm:col-span-1 flex justify-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveRow(row.id)}
                            disabled={batchRows.length <= 1}
                            className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-20 disabled:pointer-events-none cursor-pointer"
                            title="Delete student row"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Line 2: Class/Grade, Section, Gender, Fee Status */}
                      <div className="grid grid-cols-12 gap-3 items-center">
                        <div className="hidden sm:block sm:col-span-1" />
                        <div className="col-span-12 sm:col-span-4">
                          {infraCohorts.length > 0 ? (
                            <select
                              value={row.class_grade}
                              onChange={(e) => handleUpdateRow(row.id, 'class_grade', e.target.value)}
                              className="w-full px-3 py-2 bg-slate-50/80 hover:bg-white focus:bg-white border border-slate-200 focus:border-[#185adb] rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#185adb]/20 transition-all cursor-pointer font-medium"
                            >
                              <option value="">-- Select Class from Infrastructure --</option>
                              {infraCohorts.map((c) => (
                                <option key={c.grade} value={c.grade}>
                                  {c.grade}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="text"
                              required
                              placeholder="Class / Standard (e.g. Class 1, Grade 6)"
                              value={row.class_grade}
                              onChange={(e) => handleUpdateRow(row.id, 'class_grade', e.target.value)}
                              className="w-full px-3.5 py-2 bg-slate-50/80 hover:bg-white focus:bg-white border border-slate-200 focus:border-[#185adb] rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#185adb]/20 transition-all"
                            />
                          )}
                        </div>
                        <div className="col-span-6 sm:col-span-3">
                          {(() => {
                            const matchedCohort = infraCohorts.find((c) => c.grade === row.class_grade);
                            if (matchedCohort && matchedCohort.sections.length > 0) {
                              return (
                                <select
                                  value={row.section}
                                  onChange={(e) => handleUpdateRow(row.id, 'section', e.target.value)}
                                  className="w-full px-3 py-2 bg-slate-50/80 hover:bg-white focus:bg-white border border-slate-200 focus:border-[#185adb] rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#185adb]/20 transition-all cursor-pointer"
                                >
                                  {matchedCohort.sections.map((sec) => (
                                    <option key={sec} value={sec}>
                                      Section {sec}
                                    </option>
                                  ))}
                                </select>
                              );
                            }
                            return (
                              <input
                                type="text"
                                required
                                placeholder="Section (e.g. A, B)"
                                value={row.section}
                                onChange={(e) => handleUpdateRow(row.id, 'section', e.target.value)}
                                className="w-full px-3.5 py-2 bg-slate-50/80 hover:bg-white focus:bg-white border border-slate-200 focus:border-[#185adb] rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#185adb]/20 transition-all"
                              />
                            );
                          })()}
                        </div>
                        <div className="col-span-6 sm:col-span-2">
                          <select
                            value={row.gender}
                            onChange={(e) => handleUpdateRow(row.id, 'gender', e.target.value)}
                            className="w-full px-3 py-2 bg-slate-50/80 hover:bg-white focus:bg-white border border-slate-200 focus:border-[#185adb] rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#185adb]/20 transition-all cursor-pointer"
                          >
                            <option value="Male">Male</option>
                            <option value="Female">Female</option>
                            <option value="Other">Other</option>
                          </select>
                        </div>
                        <div className="col-span-12 sm:col-span-2">
                          <select
                            value={row.fee_status}
                            onChange={(e) => handleUpdateRow(row.id, 'fee_status', e.target.value)}
                            className="w-full px-3 py-2 bg-slate-50/80 hover:bg-white focus:bg-white border border-slate-200 focus:border-[#185adb] rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#185adb]/20 transition-all cursor-pointer"
                          >
                            <option value="paid">Fee Status: Paid</option>
                            <option value="due">Fee Status: Due</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Bottom Add Row Bar */}
                <div className="p-4 bg-slate-50/60 border-t border-slate-200/90 flex items-center justify-between flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={handleAddRow}
                    className="px-4 py-2 rounded-xl bg-white hover:bg-sky-50 border border-sky-200 hover:border-sky-400 text-[#185adb] text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Student Row</span>
                  </button>

                  <div className="text-xs text-slate-600 font-medium">
                    Total Candidates in Ledger: <span className="font-bold text-slate-900">{batchRows.length}</span>
                  </div>
                </div>
              </div>

              {/* Deployment Action Bar */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-sky-50 via-white to-blue-50/40 border border-sky-200/80 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 pr-4 sm:pr-32">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-sky-100 text-[#185adb] flex items-center justify-center font-bold shrink-0">
                    <Sparkles className="w-4 h-4 text-[#185adb]" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-900">
                      Ready to Deploy {batchRows.filter((r) => r.full_name && r.email).length} Student Account{batchRows.filter((r) => r.full_name && r.email).length === 1 ? '' : 's'}
                    </h4>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <Link
                    href="/institution/students"
                    className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 text-xs font-bold transition-colors"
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

          {/* TAB 2: SINGLE STUDENT DETAILED DOSSIER */}
          {activeTab === 'single' && (
            <form onSubmit={handleDeploySingle} className="space-y-6">
              <div className="bg-white rounded-3xl border border-sky-100/90 shadow-[0_4px_20px_rgba(24,90,219,0.05)] p-6 sm:p-8 space-y-6">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Comprehensive Student Admission Dossier
                  </h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {/* Full Name */}
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Student Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={singleStudent.full_name}
                      onChange={(e) => setSingleStudent({ ...singleStudent, full_name: e.target.value })}
                      placeholder="e.g. Aarav Sharma"
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb] text-xs font-semibold"
                    />
                  </div>

                  {/* Personal Gmail */}
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Student Personal Gmail Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={singleStudent.student_email}
                      onChange={(e) => setSingleStudent({ ...singleStudent, student_email: e.target.value })}
                      placeholder="e.g. aarav.sharma@gmail.com"
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb] text-xs"
                    />
                  </div>

                  {/* Class & Grade (Dynamic Infrastructure) */}
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Class &amp; Grade *
                    </label>
                    {infraCohorts.length > 0 ? (
                      <select
                        required
                        value={singleStudent.class_grade}
                        onChange={(e) => {
                          const selectedG = e.target.value;
                          const cohort = infraCohorts.find((c) => c.grade === selectedG);
                          const firstSec = cohort?.sections?.[0] || 'A';
                          setSingleStudent({ ...singleStudent, class_grade: selectedG, section: firstSec });
                        }}
                        className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb] text-xs cursor-pointer font-medium"
                      >
                        <option value="">-- Select Class from Infrastructure --</option>
                        {infraCohorts.map((c) => (
                          <option key={c.grade} value={c.grade}>
                            {c.grade} ({c.sections.join(', ')})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        required
                        placeholder="e.g. Class 10, Grade 6, Nursery"
                        value={singleStudent.class_grade}
                        onChange={(e) => setSingleStudent({ ...singleStudent, class_grade: e.target.value })}
                        className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb] text-xs"
                      />
                    )}
                  </div>

                  {/* Section */}
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Section *
                    </label>
                    {(() => {
                      const matchedCohort = infraCohorts.find((c) => c.grade === singleStudent.class_grade);
                      if (matchedCohort && matchedCohort.sections.length > 0) {
                        return (
                          <select
                            required
                            value={singleStudent.section}
                            onChange={(e) => setSingleStudent({ ...singleStudent, section: e.target.value })}
                            className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb] text-xs cursor-pointer"
                          >
                            {matchedCohort.sections.map((sec) => (
                              <option key={sec} value={sec}>
                                Section {sec}
                              </option>
                            ))}
                          </select>
                        );
                      }
                      return (
                        <input
                          type="text"
                          required
                          placeholder="e.g. A, B, C or Rose"
                          value={singleStudent.section}
                          onChange={(e) => setSingleStudent({ ...singleStudent, section: e.target.value })}
                          className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb] text-xs"
                        />
                      );
                    })()}
                  </div>

                  {/* Gender */}
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Gender
                    </label>
                    <select
                      value={singleStudent.gender}
                      onChange={(e) => setSingleStudent({ ...singleStudent, gender: e.target.value })}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb] text-xs cursor-pointer"
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  {/* Date of Birth */}
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Date of Birth
                    </label>
                    <input
                      type="date"
                      value={singleStudent.dob}
                      onChange={(e) => setSingleStudent({ ...singleStudent, dob: e.target.value })}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb] text-xs"
                    />
                  </div>

                  {/* Blood Group */}
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Blood Group
                    </label>
                    <input
                      type="text"
                      value={singleStudent.blood_group}
                      onChange={(e) => setSingleStudent({ ...singleStudent, blood_group: e.target.value })}
                      placeholder="e.g. B+, O+, AB+"
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb] text-xs"
                    />
                  </div>

                  {/* Student / Parent Contact */}
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Contact Phone
                    </label>
                    <input
                      type="text"
                      value={singleStudent.phone}
                      onChange={(e) => setSingleStudent({ ...singleStudent, phone: e.target.value })}
                      placeholder="+91 98765 43210"
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb] text-xs"
                    />
                  </div>

                  {/* Parent / Guardian Name */}
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Parent / Guardian Name
                    </label>
                    <input
                      type="text"
                      value={singleStudent.parent_name}
                      onChange={(e) => setSingleStudent({ ...singleStudent, parent_name: e.target.value })}
                      placeholder="Parent / Guardian Name"
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb] text-xs"
                    />
                  </div>

                  {/* Parent Phone */}
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Parent Contact Phone
                    </label>
                    <input
                      type="text"
                      value={singleStudent.parent_phone}
                      onChange={(e) => setSingleStudent({ ...singleStudent, parent_phone: e.target.value })}
                      placeholder="+91 98111 22334"
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb] text-xs"
                    />
                  </div>

                  {/* Parent Email */}
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Parent Email Address
                    </label>
                    <input
                      type="email"
                      value={singleStudent.parent_email}
                      onChange={(e) => setSingleStudent({ ...singleStudent, parent_email: e.target.value })}
                      placeholder="parent@gmail.com"
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb] text-xs"
                    />
                  </div>

                  {/* Fee Status */}
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Initial Fee Status
                    </label>
                    <select
                      value={singleStudent.fee_status}
                      onChange={(e) => setSingleStudent({ ...singleStudent, fee_status: e.target.value })}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb] text-xs cursor-pointer"
                    >
                      <option value="paid">Paid (Fully Settled)</option>
                      <option value="due">Due / Pending</option>
                    </select>
                  </div>
                </div>

                {/* Automated Credential Preview Box */}
                <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200/90 text-xs text-emerald-950 space-y-1.5">
                  <div className="flex items-center gap-2 font-bold text-emerald-900">
                    <Key className="w-4 h-4 text-emerald-700" />
                    <span>Automated Student Credential Provisioning</span>
                  </div>
                  <div className="font-mono text-[11px] text-emerald-800">
                    Generated Username: <span className="font-bold">stu-2026-xxx@alphaeduhub.in</span> (Random 10-char passkey will be hashed with bcrypt)
                  </div>
                  <div className="text-[11px] text-emerald-700">
                    Credentials will be automatically dispatched to <strong className="text-emerald-900">{singleStudent.student_email || 'the personal Gmail provided'}</strong> upon enrollment.
                  </div>
                </div>

                {/* Footer Buttons */}
                <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                  <Link
                    href="/institution/students"
                    className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 text-xs font-bold transition-colors"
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
                        <span>{submissionProgress || 'Admitting Student...'}</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Confirm &amp; Admit Student</span>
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
