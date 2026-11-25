'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { 
  Search, Plus, Download, Upload, RefreshCw, User, Phone, 
  Mail, MapPin, CheckCircle2, X, AlertCircle, ChevronRight,
  FileSpreadsheet, ShieldAlert, CreditCard, DollarSign,
  FileText, Check, AlertTriangle, Building2, UserCheck,
  BookOpen, Eye, Key, Copy, Sparkles, ShieldCheck
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';
import { getClientNavCache, setClientNavCache, hasClientNavCache, invalidateClientNavCache } from '@/lib/client-cache';

interface StudentRecord {
  id: string;
  student_code: string;
  full_name: string;
  student_email?: string | null;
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
  fee_history?: any[];
  grievances?: any[];
  remarks?: any[];
  account_access?: any;
  status: string;
  created_at: string;
  updated_at?: string;
}

interface NewlyCreatedCredentials {
  name: string;
  email: string; // Personal Gmail
  username: string; // [student_code]@alphaeduhub.in
  password: string;
  registrationNumber: string;
  classGrade: string;
  section: string;
  emailDispatched: boolean;
  emailStatus?: string;
}

let cachedStudentsList: StudentRecord[] | null = null;
let cachedStudentsStats: any = null;

export default function StudentsModule() {
  const router = useRouter();
  const { institution } = useInstitution();
  const [students, setStudents] = useState<StudentRecord[]>(() => cachedStudentsList || []);
  const [stats, setStats] = useState(() => cachedStudentsStats || {
    totalStudents: 0,
    boysCount: 0,
    girlsCount: 0,
    feePaidCount: 0,
    feeDueCount: 0,
    totalDueAmount: 0,
    totalGrievances: 0,
    openGrievances: 0,
    avgAttendance: '0.0%',
  });
  const [loading, setLoading] = useState(() => !cachedStudentsList);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'All' | 'Active' | 'Fee Paid' | 'Due' | 'Flagged'>('All');
  const [classFilter, setClassFilter] = useState<string>('All');
  const [density, setDensity] = useState<'compact' | 'comfortable'>('compact');
  
  // Modals state (utility only)
  const [isAdmitModalOpen, setIsAdmitModalOpen] = useState(false);
  const [isBulkUploadOpen, setIsBulkUploadOpen] = useState(false);

  // Post-Admit Credentials Modal State
  const [createdCredentials, setCreatedCredentials] = useState<NewlyCreatedCredentials | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  
  // Bulk upload state
  const [parsedRows, setParsedRows] = useState<any[]>([]);
  const [bulkFileName, setBulkFileName] = useState('');
  const [isUploadingBulk, setIsUploadingBulk] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkSuccessMsg, setBulkSuccessMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Single admit state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [newStudent, setNewStudent] = useState({
    full_name: '',
    student_email: '',
    class_grade: '',
    section: '',
    gender: 'Male',
    dob: '2011-05-10',
    blood_group: 'B+',
    parent_name: '',
    parent_phone: '+91 ',
    parent_email: '',
    emergency_contact: '',
    address: '',
    fee_status: 'paid',
    fee_amount_due: 0,
  });

  // Dynamic Infrastructure-linked Classes & Cohorts
  interface InfrastructureCohort {
    grade: string;
    sections: string[];
    rooms: { room_number: string; section: string }[];
  }
  const [infraCohorts, setInfraCohorts] = useState<InfrastructureCohort[]>([]);
  const [isCustomClassMode, setIsCustomClassMode] = useState(false);

  const cacheKey = `students_${institution?.id || 'default'}`;

  const fetchStudents = async (force = false) => {
    try {
      if (!force && hasClientNavCache(cacheKey)) {
        const cached = getClientNavCache<{ students: StudentRecord[]; stats: any }>(cacheKey);
        if (cached) {
          cachedStudentsList = cached.students;
          cachedStudentsStats = cached.stats;
          setStudents(cached.students);
          setStats(cached.stats);
          setLoading(false);
          return;
        }
      }
      if (!students.length && !cachedStudentsList) setLoading(true);
      const res = await fetch('/api/institution/students');
      const data = await res.json();
      if (data.success) {
        cachedStudentsList = data.students || [];
        cachedStudentsStats = data.stats || null;
        setClientNavCache(cacheKey, { students: cachedStudentsList, stats: cachedStudentsStats });
        setStudents(cachedStudentsList || []);
        if (data.stats) {
          setStats(data.stats);
        }
      }

      // Concurrently fetch campus infrastructure to get real configured homerooms/classes
      fetch('/api/institution/infrastructure')
        .then((r) => r.json())
        .then((infraData) => {
          if (infraData.success && Array.isArray(infraData.spaces)) {
            const classrooms = infraData.spaces.filter(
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
          }
        })
        .catch(() => {});
    } catch (err) {
      console.error('Failed to fetch students:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (hasClientNavCache(cacheKey)) {
      const cached = getClientNavCache<{ students: StudentRecord[]; stats: any }>(cacheKey);
      if (cached) {
        cachedStudentsList = cached.students;
        cachedStudentsStats = cached.stats;
        setStudents(cached.students);
        setStats(cached.stats);
        setLoading(false);
        return;
      }
    }
    fetchStudents();
  }, [institution?.id]);

  // Export Roster as Excel file
  const handleExportExcel = () => {
    const exportData = students.map((s) => ({
      'Registration ID': s.student_code,
      'Full Name': s.full_name,
      'Student Email': s.student_email || 'N/A',
      'Class': s.class_grade,
      'Section': s.section,
      'Gender': s.gender,
      'Date of Birth': s.dob,
      'Blood Group': s.blood_group || 'N/A',
      'Parent Name': s.parent_name,
      'Parent Phone': s.parent_phone,
      'Parent Email': s.parent_email,
      'Emergency Contact': s.emergency_contact || 'N/A',
      'Address': s.address,
      'Fee Status': s.fee_status,
      'Fee Due (INR)': s.fee_amount_due || 0,
      'Fee Paid (INR)': s.fee_amount_paid || 0,
      'Attendance Rate': `${s.attendance_percentage}%`,
      'Enrollment Status': s.status,
      'Grievances Count': (s.grievances || []).length,
      'Remarks Count': (s.remarks || []).length,
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Students Directory');
    XLSX.writeFile(workbook, `Students_Roster_${institution?.name?.replace(/\s+/g, '_') || 'GreenValley'}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  // Download Sample Excel Template
  const handleDownloadTemplate = () => {
    const sampleData = [
      {
        'Registration ID': 'STU-2026-201',
        'Full Name': 'Kabir Anand',
        'Student Email': 'kabir.anand@student.alphaeduhub.com',
        'Class': 'Class 10',
        'Section': 'A',
        'Gender': 'Male',
        'Date of Birth': '2011-04-12',
        'Blood Group': 'B+',
        'Parent Name': 'Rajesh Anand',
        'Parent Phone': '+91 98111 22334',
        'Parent Email': 'rajesh.anand@gmail.com',
        'Emergency Contact': '+91 98111 99887',
        'Address': '45 Model Town, Ludhiana, Punjab',
        'Fee Status': 'Paid',
        'Fee Due Amount': 0,
        'Fee Paid Amount': 45000,
      },
      {
        'Registration ID': 'STU-2026-202',
        'Full Name': 'Sanya Malhotra',
        'Student Email': 'sanya.malhotra@student.alphaeduhub.com',
        'Class': 'Class 10',
        'Section': 'B',
        'Gender': 'Female',
        'Date of Birth': '2011-08-24',
        'Blood Group': 'O+',
        'Parent Name': 'Sunita Malhotra',
        'Parent Phone': '+91 98222 33445',
        'Parent Email': 'sunita.malhotra@gmail.com',
        'Emergency Contact': '+91 98222 11223',
        'Address': '12 Civil Lines, Ludhiana, Punjab',
        'Fee Status': 'Due',
        'Fee Due Amount': 12500,
        'Fee Paid Amount': 32500,
      },
    ];

    const worksheet = XLSX.utils.json_to_sheet(sampleData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Students_Template');
    XLSX.writeFile(workbook, 'Alpha_Students_Bulk_Import_Template.xlsx');
  };

  // Handle file selection and parsing
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setBulkFileName(file.name);
    setBulkError(null);
    setBulkSuccessMsg(null);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const data = XLSX.utils.sheet_to_json(ws);

        if (data.length === 0) {
          setBulkError('The uploaded file contains no data rows.');
          setParsedRows([]);
          return;
        }

        const normalized = data.map((row: any) => ({
          registration_id: row['Registration ID'] || row['registration_id'] || row['Student Code'] || row['student_code'] || '',
          full_name: row['Full Name'] || row['full_name'] || row['Name'] || row['Student Name'] || '',
          student_email: row['Student Email'] || row['student_email'] || row['Email'] || '',
          class_grade: row['Class'] || row['class_grade'] || row['Grade'] || 'Class 10',
          section: row['Section'] || row['section'] || 'A',
          gender: row['Gender'] || row['gender'] || 'Male',
          dob: row['Date of Birth'] || row['dob'] || '2011-05-10',
          blood_group: row['Blood Group'] || row['blood_group'] || 'O+',
          parent_name: row['Parent Name'] || row['parent_name'] || row['Guardian Name'] || 'Guardian',
          parent_phone: row['Parent Phone'] || row['parent_phone'] || row['Phone'] || '+91 98123 45678',
          parent_email: row['Parent Email'] || row['parent_email'] || 'parent@example.com',
          emergency_contact: row['Emergency Contact'] || row['emergency_contact'] || '',
          address: row['Address'] || row['address'] || 'Ludhiana, Punjab',
          fee_status: row['Fee Status'] || row['fee_status'] || 'Paid',
          fee_amount_due: row['Fee Due Amount'] || row['fee_amount_due'] || 0,
          fee_amount_paid: row['Fee Paid Amount'] || row['fee_amount_paid'] || 0,
        }));

        setParsedRows(normalized);
      } catch (err: any) {
        console.error('File parsing error:', err);
        setBulkError('Failed to parse spreadsheet. Please upload a valid .xlsx or .csv file.');
      }
    };
    reader.readAsBinaryString(file);
  };

  // Submit bulk students to database
  const handleBulkSubmit = async () => {
    if (parsedRows.length === 0) return;
    try {
      setIsUploadingBulk(true);
      setBulkError(null);
      const res = await fetch('/api/institution/students/bulk-upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ students: parsedRows }),
      });
      const data = await res.json();
      if (data.success) {
        setBulkSuccessMsg(data.message || `Successfully enrolled ${data.importedCount} students.`);
        setParsedRows([]);
        setBulkFileName('');
        invalidateClientNavCache('students_');
        fetchStudents(true);
        window.dispatchEvent(new CustomEvent('platform-data-changed'));
        setTimeout(() => {
          setIsBulkUploadOpen(false);
          setBulkSuccessMsg(null);
        }, 1500);
      } else {
        setBulkError(data.error || 'Failed to import student records.');
      }
    } catch (err: any) {
      setBulkError(err.message || 'Network error during bulk student import.');
    } finally {
      setIsUploadingBulk(false);
    }
  };

  const copyToClipboard = (text: string, fieldName: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(null), 2500);
  };

  // Sequential student ID preview
  const nextSequentialStudentCode = `STU-2026-${String(students.length + 101).padStart(3, '0')}`;
  const studentPreviewUsername = `${nextSequentialStudentCode.replace(/\s+/g, '')}@alphaeduhub.in`.toLowerCase();

  // Single admit submit
  const handleAdmitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStudent.class_grade.trim()) {
      alert('Please select or specify a Class & Grade for this student.');
      return;
    }
    if (!newStudent.section.trim()) {
      alert('Please specify an Academic Section (e.g. A, B, or Rose).');
      return;
    }
    try {
      setIsSubmitting(true);
      const res = await fetch('/api/institution/students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newStudent),
      });
      const data = await res.json();
      if (data.success) {
        setIsAdmitModalOpen(false);
        if (data.credentials) {
          setCreatedCredentials({
            name: newStudent.full_name,
            email: data.credentials.target_email || newStudent.student_email || newStudent.parent_email,
            username: data.credentials.username,
            password: data.credentials.temporary_password,
            registrationNumber: data.credentials.registration_number,
            classGrade: newStudent.class_grade,
            section: newStudent.section,
            emailDispatched: !!data.credentials.email_dispatched,
            emailStatus: data.credentials.email_status,
          });
        }
        setNewStudent({
          full_name: '',
          student_email: '',
          class_grade: '',
          section: '',
          gender: 'Male',
          dob: '2011-05-10',
          blood_group: 'B+',
          parent_name: '',
          parent_phone: '+91 ',
          parent_email: '',
          emergency_contact: '',
          address: '',
          fee_status: 'paid',
          fee_amount_due: 0,
        });
        setIsCustomClassMode(false);
        invalidateClientNavCache('students_');
        fetchStudents(true);
        window.dispatchEvent(new CustomEvent('platform-data-changed'));
      } else {
        alert(data.error || 'Failed to admit student.');
      }
    } catch (err: any) {
      console.error(err);
      alert('Error admitting student: ' + (err?.message || 'Network error'));
    } finally {
      setIsSubmitting(false);
    }
  };

  // Multi-Filter
  const filteredStudents = students.filter((stu) => {
    const matchesSearch =
      stu.full_name?.toLowerCase().includes(search.toLowerCase()) ||
      stu.student_code?.toLowerCase().includes(search.toLowerCase()) ||
      stu.student_email?.toLowerCase().includes(search.toLowerCase()) ||
      stu.class_grade?.toLowerCase().includes(search.toLowerCase()) ||
      stu.parent_phone?.toLowerCase().includes(search.toLowerCase()) ||
      stu.parent_name?.toLowerCase().includes(search.toLowerCase());

    if (!matchesSearch) return false;

    if (classFilter !== 'All' && stu.class_grade !== classFilter) return false;

    if (filter === 'Active') return stu.status === 'active';
    if (filter === 'Fee Paid') return stu.fee_status === 'paid';
    if (filter === 'Due') return stu.fee_status !== 'paid';
    if (filter === 'Flagged') return (stu.grievances && stu.grievances.length > 0);
    return true;
  });

  const uniqueClasses = Array.from(new Set(students.map((s) => s.class_grade).filter(Boolean))).sort();

  return (
    <div className="space-y-6">
      {/* 1. Action Toolbar */}
      <div className="flex items-center justify-end gap-2 flex-wrap pb-2 border-b border-slate-200/60">
          <button
            onClick={() => fetchStudents(true)}
            title="Refresh Database Records"
            className="p-2.5 text-xs font-semibold text-slate-600 bg-white border border-slate-200/90 rounded-xl shadow-2xs hover:bg-slate-50 transition-colors"
          >
            <RefreshCw className={cn('w-4 h-4 text-slate-500', loading && 'animate-spin')} />
          </button>

          {/* Download Sample Excel Template */}
          <button
            onClick={handleDownloadTemplate}
            title="Download formatted sample template for bulk import"
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200/90 rounded-xl shadow-2xs hover:bg-slate-50 transition-colors flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span>Excel Template</span>
          </button>

          {/* Import Excel / CSV Button */}
          <button
            onClick={() => setIsBulkUploadOpen(true)}
            className="px-3.5 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200/80 rounded-xl shadow-2xs transition-colors flex items-center gap-1.5"
          >
            <Upload className="w-4 h-4 text-emerald-600" />
            <span>Bulk Upload (.xlsx)</span>
          </button>

          {/* Export Full Directory */}
          <button
            onClick={handleExportExcel}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200/90 rounded-xl shadow-2xs hover:bg-slate-50 transition-colors flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5 text-slate-400" />
            <span>Export</span>
          </button>

          {/* Single Student Admission */}
          <button
            onClick={() => setIsAdmitModalOpen(true)}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-2xs transition-colors flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Admit Student</span>
          </button>
        </div>

      {/* 2. Key Administrative Stats Strip (Subtle Colors & Borders) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Card 1: Total Enrolled */}
        <div className="bg-gradient-to-br from-blue-50/60 via-white to-white rounded-2xl p-4 border border-blue-200/80 hover:border-blue-300 transition-all shadow-[0_1px_3px_rgba(0,0,0,0.03)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase rounded-md bg-blue-100/70 text-blue-700 border border-blue-200/70">
              ENROLLED
            </span>
            <div className="w-7 h-7 rounded-lg bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center">
              <Building2 className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-slate-900 block leading-tight">{stats.totalStudents}</span>
            <span className="text-[11px] text-slate-500 block mt-0.5">
              {stats.boysCount} Boys • {stats.girlsCount} Girls
            </span>
          </div>
        </div>

        {/* Card 2: Fee Clearance */}
        <div className="bg-gradient-to-br from-emerald-50/60 via-white to-white rounded-2xl p-4 border border-emerald-200/80 hover:border-emerald-300 transition-all shadow-[0_1px_3px_rgba(0,0,0,0.03)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase rounded-md bg-emerald-100/70 text-emerald-700 border border-emerald-200/70">
              FEES
            </span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center">
              <CreditCard className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-emerald-600 block leading-tight">
              {stats.totalStudents > 0 ? `${Math.round((stats.feePaidCount / stats.totalStudents) * 100)}%` : '0%'}
            </span>
            <span className="text-[11px] text-slate-500 block mt-0.5">
              {stats.feePaidCount} Paid • {stats.feeDueCount} Dues Pending
            </span>
          </div>
        </div>

        {/* Card 3: Campus Attendance */}
        <div className="bg-gradient-to-br from-teal-50/60 via-white to-white rounded-2xl p-4 border border-teal-200/80 hover:border-teal-300 transition-all shadow-[0_1px_3px_rgba(0,0,0,0.03)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase rounded-md bg-teal-100/70 text-teal-700 border border-teal-200/70">
              ATTENDANCE
            </span>
            <div className="w-7 h-7 rounded-lg bg-teal-50 border border-teal-100 text-teal-600 flex items-center justify-center">
              <UserCheck className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-teal-600 block leading-tight">{stats.avgAttendance}</span>
            <span className="text-[11px] text-teal-700 font-medium block mt-0.5">Verified biometric average</span>
          </div>
        </div>

        {/* Card 4: Grievances / Issues */}
        <div className="bg-gradient-to-br from-amber-50/60 via-white to-white rounded-2xl p-4 border border-amber-200/80 hover:border-amber-300 transition-all shadow-[0_1px_3px_rgba(0,0,0,0.03)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase rounded-md bg-amber-100/70 text-amber-700 border border-amber-200/70">
              DISCIPLINE
            </span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center">
              <ShieldAlert className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-amber-600 block leading-tight">{stats.totalGrievances}</span>
            <span className="text-[11px] text-slate-500 block mt-0.5">
              {stats.openGrievances} cases under administrative inquiry
            </span>
          </div>
        </div>
      </div>

      {/* 3. Search & Multi-Filter Command Bar with Excel Density Controls */}
      <div className="bg-white rounded-2xl p-3 border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] flex flex-wrap items-center justify-between gap-2.5">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by ID, name, class, email, or parent phone..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200/90 rounded-xl placeholder:text-slate-400 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-medium"
          />
        </div>

        {/* Class Filter Dropdown */}
        <div className="flex items-center gap-1.5 text-xs">
          <span className="text-slate-400 font-semibold text-[11px]">Class:</span>
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            <option value="All">All Classes</option>
            {uniqueClasses.map((cls) => (
              <option key={cls} value={cls}>{cls}</option>
            ))}
          </select>
        </div>

        {/* Status Filter Tabs */}
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-medium text-slate-600">
          {(['All', 'Active', 'Fee Paid', 'Due', 'Flagged'] as const).map((opt) => (
            <button
              key={opt}
              onClick={() => setFilter(opt)}
              className={cn(
                'px-2.5 py-1 rounded-lg transition-colors text-xs',
                filter === opt
                  ? 'bg-white text-blue-600 font-bold shadow-xs'
                  : 'hover:text-slate-900'
              )}
            >
              {opt === 'All' ? 'All Students' : opt === 'Due' ? 'Dues Pending' : opt === 'Flagged' ? 'Grievances' : opt}
            </button>
          ))}
        </div>

        {/* Density Toggle (Compact Excel vs Comfortable) */}
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-medium text-slate-600">
          <button
            onClick={() => setDensity('compact')}
            className={cn(
              'px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1',
              density === 'compact' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
            )}
            title="Excel Sheet Density (~38px row height)"
          >
            Excel Compact
          </button>
          <button
            onClick={() => setDensity('comfortable')}
            className={cn(
              'px-2.5 py-1 rounded-lg text-xs font-medium transition-colors',
              density === 'comfortable' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
            )}
            title="Comfortable Density"
          >
            Comfortable
          </button>
        </div>
      </div>

      {/* 4. Dense Excel-Style Institutional Student Directory Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                <th className="py-2 px-2.5 w-8 text-center">#</th>
                <th className="py-2 px-2.5 w-[105px]">Reg ID</th>
                <th className="py-2 px-2.5 min-w-[160px]">Student Name</th>
                <th className="py-2 px-2.5 w-[100px]">Class & Sec</th>
                <th className="py-2 px-2.5 w-[55px] text-center">Roll</th>
                <th className="py-2 px-2.5 min-w-[170px]">Parent Contact</th>
                <th className="py-2 px-2.5 min-w-[190px]">Login &amp; Personal Gmail</th>
                <th className="py-2 px-2.5 w-[95px]">Attendance</th>
                <th className="py-2 px-2.5 w-[105px]">Fee Status</th>
                <th className="py-2 px-2.5 w-[110px]">Account Access</th>
                <th className="py-2 px-2.5 text-right w-[70px]">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={`stu-skel-${idx}`} className="animate-pulse">
                    <td className="py-2 px-2.5 text-center"><div className="h-4 w-4 bg-slate-100 rounded mx-auto" /></td>
                    <td className="py-2 px-2.5"><div className="h-4 w-18 bg-slate-100 rounded" /></td>
                    <td className="py-2 px-2.5"><div className="h-4 w-28 bg-slate-100 rounded" /></td>
                    <td className="py-2 px-2.5"><div className="h-4 w-16 bg-slate-100 rounded" /></td>
                    <td className="py-2 px-2.5 text-center"><div className="h-4 w-6 bg-slate-100 rounded mx-auto" /></td>
                    <td className="py-2 px-2.5"><div className="h-4 w-16 bg-slate-100 rounded" /></td>
                    <td className="py-2 px-2.5"><div className="h-4 w-28 bg-slate-100 rounded" /></td>
                    <td className="py-2 px-2.5"><div className="h-4 w-28 bg-slate-100 rounded" /></td>
                    <td className="py-2 px-2.5"><div className="h-4 w-14 bg-slate-100 rounded" /></td>
                    <td className="py-2 px-2.5"><div className="h-4 w-14 bg-slate-100 rounded-full" /></td>
                    <td className="py-2 px-2.5"><div className="h-4 w-12 bg-slate-100 rounded" /></td>
                    <td className="py-2 px-2.5 text-right"><div className="h-5 w-12 bg-slate-100 rounded ml-auto" /></td>
                  </tr>
                ))
              ) : filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-12 text-center text-slate-400">
                    <div className="max-w-sm mx-auto space-y-2.5">
                      <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
                        <User className="w-5 h-5" />
                      </div>
                      <h4 className="text-xs font-semibold text-slate-800">No Enrolled Students Found</h4>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        No student matches the search query or selected filter criteria.
                      </p>
                      <button
                        onClick={() => setIsBulkUploadOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition-colors"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Bulk Upload (.xlsx)</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredStudents.map((stu, idx) => {
                  const rowPadding = density === 'compact' ? 'py-1.5 px-2.5' : 'py-3 px-2.5';

                  return (
                    <tr 
                      key={stu.id} 
                      onClick={() => router.push(`/institution/students/${stu.id}`)}
                      className="hover:bg-blue-50/50 transition-colors cursor-pointer group text-xs items-center"
                    >
                      {/* 1. # Index */}
                      <td className={cn(rowPadding, "text-center font-mono text-[11px] text-slate-400 font-medium")}>
                        {idx + 1}
                      </td>

                      {/* 2. Registration ID */}
                      <td className={cn(rowPadding, "font-mono font-bold text-[#185adb] text-[11px] whitespace-nowrap")}>
                        <span className="px-2 py-0.5 rounded bg-sky-50 border border-sky-200/70 inline-block">
                          {stu.student_code}
                        </span>
                      </td>

                      {/* 3. Student Name */}
                      <td className={cn(rowPadding, "whitespace-nowrap")}>
                        <div className="flex items-center gap-2">
                          <div className="w-5.5 h-5.5 rounded-md bg-blue-600 text-white font-bold text-[10px] flex items-center justify-center shrink-0 shadow-3xs">
                            {stu.full_name?.charAt(0) || 'S'}
                          </div>
                          <span className="font-semibold text-slate-900 text-xs group-hover:text-blue-600 transition-colors truncate max-w-[140px]">
                            {stu.full_name}
                          </span>
                          <span className="text-[10px] text-slate-400 font-medium">({stu.gender?.[0] || 'M'})</span>
                        </div>
                      </td>

                      {/* 4. Class & Section */}
                      <td className={cn(rowPadding, "whitespace-nowrap")}>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[11px] border border-slate-200/70">
                          {stu.class_grade} - {stu.section}
                        </span>
                      </td>

                      {/* 5. Roll No */}
                      <td className={cn(rowPadding, "text-center font-mono text-xs text-slate-600")}>
                        {stu.roll_number || '—'}
                      </td>

                      {/* 6. Parent Contact */}
                      <td className={cn(rowPadding, "text-xs text-slate-700 truncate max-w-[170px]")} title={`${stu.parent_name}: ${stu.parent_phone}`}>
                        <span className="font-semibold text-slate-900 block truncate">{stu.parent_name}</span>
                        <span className="text-slate-400 font-mono text-[11px] block mt-0.5">{stu.parent_phone}</span>
                      </td>

                      {/* 7. Login Username & Personal Gmail */}
                      <td className={cn(rowPadding, "text-xs")}>
                        <span className="font-mono font-semibold text-[#185adb] block text-[11px] truncate max-w-[185px]">
                          {stu.account_access?.login_username || `${stu.student_code.replace(/\s+/g, '')}@alphaeduhub.in`.toLowerCase()}
                        </span>
                        <span className="text-slate-600 flex items-center gap-1 text-[11px] font-medium truncate max-w-[185px] mt-0.5" title={stu.student_email || stu.parent_email || ''}>
                          <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="truncate">{stu.student_email || stu.parent_email || 'No email provided'}</span>
                        </span>
                      </td>

                      {/* 8. Attendance */}
                      <td className={cn(rowPadding, "whitespace-nowrap")}>
                        <span className="inline-flex items-center gap-1 font-mono font-semibold text-xs text-slate-800">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          {stu.attendance_percentage}%
                        </span>
                      </td>

                      {/* 9. Fee Status */}
                      <td className={cn(rowPadding, "whitespace-nowrap")}>
                        {stu.fee_status === 'paid' ? (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            Paid
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                            Due ₹{(stu.fee_amount_due || 0).toLocaleString('en-IN')}
                          </span>
                        )}
                      </td>

                      {/* 10. Account Access & Email Dispatch Status */}
                      <td className={cn(rowPadding, "whitespace-nowrap")}>
                        {stu.account_access?.email_dispatched ? (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Email Sent
                          </span>
                        ) : stu.account_access?.temporary_password ? (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full">
                            <Key className="w-3 h-3 text-slate-400" /> Active Pass
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-slate-400 bg-slate-50 px-2 py-0.5 rounded-full">
                            Active
                          </span>
                        )}
                      </td>

                      {/* 11. Actions */}
                      <td className={cn(rowPadding, "text-right whitespace-nowrap")}>
                        <Link
                          href={`/institution/students/${stu.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-blue-600 hover:text-white hover:bg-blue-600 border border-blue-200 hover:border-blue-600 rounded-lg transition-colors shadow-3xs"
                          title="View Student Dossier"
                        >
                          <Eye className="w-3 h-3" />
                          <span>View</span>
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Excel-Style Table Status Footer */}
        <div className="px-4 py-2 bg-slate-50/90 border-t border-slate-200/80 flex flex-wrap items-center justify-between text-xs text-slate-500 font-mono gap-2">
          <span>Showing {filteredStudents.length} of {students.length} student records</span>
          <div className="flex items-center gap-3 text-[11px] text-slate-400">
            <span>Density: {density === 'compact' ? 'Excel Compact (~38px)' : 'Comfortable'}</span>
            <span>•</span>
            <span className="text-emerald-600 font-semibold">● Live PostgreSQL Synced</span>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 5. BULK EXCEL / CSV UPLOAD MODAL                         */}
      {/* ========================================================= */}
      {isBulkUploadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl w-full max-w-2xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Bulk Student Import via Excel / CSV</h3>
                  <p className="text-xs text-slate-400">Ingest entire class cohorts directly into institutional database</p>
                </div>
              </div>
              <button
                onClick={() => {
                  setIsBulkUploadOpen(false);
                  setParsedRows([]);
                  setBulkFileName('');
                  setBulkError(null);
                }}
                className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto flex-1">
              <div 
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/20 rounded-2xl p-6 text-center cursor-pointer transition-colors"
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  accept=".xlsx, .xls, .csv"
                  className="hidden"
                />
                <FileSpreadsheet className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
                <h4 className="text-sm font-bold text-slate-800">
                  {bulkFileName ? bulkFileName : 'Select or drag & drop student Excel/CSV spreadsheet'}
                </h4>
                <p className="text-xs text-slate-400 mt-1">
                  Supported formats: .xlsx, .xls, .csv (All student rows will be validated and inserted)
                </p>
                <div className="mt-3">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold">
                    Browse File
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  <span>Need the standard column layout? Download our pre-formatted template.</span>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="text-xs font-bold text-blue-600 hover:text-blue-800 underline flex-shrink-0"
                >
                  Download Template
                </button>
              </div>

              {bulkError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{bulkError}</span>
                </div>
              )}

              {bulkSuccessMsg && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                  <span>{bulkSuccessMsg}</span>
                </div>
              )}

              {parsedRows.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800">
                      Parsed Preview ({parsedRows.length} students detected)
                    </span>
                    <span className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" />
                      Ready to import
                    </span>
                  </div>

                  <div className="border border-slate-200 rounded-xl overflow-hidden max-h-48 overflow-y-auto">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold sticky top-0">
                        <tr>
                          <th className="p-2">Reg ID</th>
                          <th className="p-2">Name</th>
                          <th className="p-2">Class</th>
                          <th className="p-2">Gender</th>
                          <th className="p-2">Parent Contact</th>
                          <th className="p-2">Fee Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {parsedRows.slice(0, 10).map((r, i) => (
                          <tr key={i} className="hover:bg-slate-50">
                            <td className="p-2 font-mono font-medium text-blue-700">{r.registration_id || 'Auto'}</td>
                            <td className="p-2 font-semibold text-slate-900">{r.full_name}</td>
                            <td className="p-2">{r.class_grade} - {r.section}</td>
                            <td className="p-2">{r.gender}</td>
                            <td className="p-2">{r.parent_phone}</td>
                            <td className="p-2 capitalize">{r.fee_status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                {parsedRows.length > 0 ? `${parsedRows.length} records ready for database commit` : 'No file loaded'}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsBulkUploadOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/60 rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={parsedRows.length === 0 || isUploadingBulk}
                  onClick={handleBulkSubmit}
                  className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-xl transition-colors shadow-xs flex items-center gap-1.5"
                >
                  {isUploadingBulk ? 'Ingesting Database Records...' : `Import ${parsedRows.length} Students`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* 6. SINGLE STUDENT ADMISSION MODAL                        */}
      {/* ========================================================= */}
      {isAdmitModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl border border-slate-100 overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Admit New Student</h3>
                  <p className="text-xs text-slate-400">Enroll student directly into {institution?.name || 'institution'}</p>
                </div>
              </div>
              <button
                onClick={() => setIsAdmitModalOpen(false)}
                className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAdmitSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Student Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newStudent.full_name}
                    onChange={(e) => setNewStudent({ ...newStudent, full_name: e.target.value })}
                    placeholder="Student Name"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Student Personal Gmail Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={newStudent.student_email}
                    onChange={(e) => setNewStudent({ ...newStudent, student_email: e.target.value })}
                    placeholder="student.name@gmail.com"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                    Access passkey and login credentials will be dispatched directly to this Gmail
                  </span>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-semibold text-slate-700">
                      Class &amp; Grade *
                    </label>
                    {infraCohorts.length > 0 && (
                      <span className="text-[10px] text-[#185adb] font-medium flex items-center gap-1">
                        <Building2 className="w-3 h-3" /> Campus Infrastructure
                      </span>
                    )}
                  </div>

                  {infraCohorts.length > 0 ? (
                    <div className="space-y-1.5">
                      {!isCustomClassMode ? (
                        <>
                          <select
                            required
                            value={newStudent.class_grade}
                            onChange={(e) => {
                              if (e.target.value === '__custom__') {
                                setIsCustomClassMode(true);
                                setNewStudent({ ...newStudent, class_grade: '', section: '' });
                              } else {
                                const selectedG = e.target.value;
                                const cohort = infraCohorts.find((c) => c.grade === selectedG);
                                const defaultSec = cohort?.sections?.[0] || 'A';
                                setNewStudent({ ...newStudent, class_grade: selectedG, section: defaultSec });
                              }
                            }}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                          >
                            <option value="">-- Select Class from Infrastructure --</option>
                            {infraCohorts.map((c) => (
                              <option key={c.grade} value={c.grade}>
                                {c.grade} ({c.sections.length} Section{c.sections.length > 1 ? 's' : ''}: {c.sections.join(', ')})
                              </option>
                            ))}
                            <option value="__custom__">+ Enter Custom / Other Class...</option>
                          </select>
                          <span className="text-[10px] text-slate-400 block">
                            Classes configured by admin in Infrastructure &amp; Rooms.
                          </span>
                        </>
                      ) : (
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              required
                              placeholder="Type Class (e.g. Class 1, Grade 5, Nursery)"
                              value={newStudent.class_grade}
                              onChange={(e) => setNewStudent({ ...newStudent, class_grade: e.target.value })}
                              className="w-full px-3 py-2 bg-white border border-sky-300 rounded-xl text-slate-800 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                setIsCustomClassMode(false);
                                setNewStudent({ ...newStudent, class_grade: '', section: '' });
                              }}
                              className="px-2.5 py-2 text-[11px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold shrink-0 cursor-pointer"
                            >
                              Reset
                            </button>
                          </div>
                          <span className="text-[10px] text-slate-400 block">
                            Entering a custom class standard.
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div>
                      <input
                        type="text"
                        required
                        list="available-grades-list"
                        placeholder="e.g. Class 1, Grade 6, Nursery"
                        value={newStudent.class_grade}
                        onChange={(e) => setNewStudent({ ...newStudent, class_grade: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                      />
                      <datalist id="available-grades-list">
                        {uniqueClasses.map((cls) => (
                          <option key={cls} value={cls} />
                        ))}
                      </datalist>
                      <span className="text-[10px] text-slate-400 mt-1 block">
                        Decided by admin. You can also configure formal homerooms in{' '}
                        <Link href="/institution/infrastructure" className="text-[#185adb] underline">
                          Infrastructure
                        </Link>.
                      </span>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Section *
                  </label>
                  {(() => {
                    const matchedCohort = infraCohorts.find((c) => c.grade === newStudent.class_grade);
                    if (!isCustomClassMode && matchedCohort && matchedCohort.sections.length > 0) {
                      return (
                        <div>
                          <select
                            required
                            value={newStudent.section}
                            onChange={(e) => setNewStudent({ ...newStudent, section: e.target.value })}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                          >
                            <option value="">-- Select Section --</option>
                            {matchedCohort.sections.map((sec) => (
                              <option key={sec} value={sec}>
                                Section {sec}
                              </option>
                            ))}
                          </select>
                          <span className="text-[10px] text-slate-400 mt-0.5 block">
                            Configured in room infrastructure
                          </span>
                        </div>
                      );
                    }
                    return (
                      <div>
                        <input
                          type="text"
                          required
                          placeholder="e.g. A, B, C or Rose"
                          value={newStudent.section}
                          onChange={(e) => setNewStudent({ ...newStudent, section: e.target.value })}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                        />
                        <span className="text-[10px] text-slate-400 mt-0.5 block">
                          Academic section designation
                        </span>
                      </div>
                    );
                  })()}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Gender
                  </label>
                  <select
                    value={newStudent.gender}
                    onChange={(e) => setNewStudent({ ...newStudent, gender: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Blood Group
                  </label>
                  <input
                    type="text"
                    value={newStudent.blood_group}
                    onChange={(e) => setNewStudent({ ...newStudent, blood_group: e.target.value })}
                    placeholder="B+, O+"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Fee Status
                  </label>
                  <select
                    value={newStudent.fee_status}
                    onChange={(e) => setNewStudent({ ...newStudent, fee_status: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none"
                  >
                    <option value="paid">Paid</option>
                    <option value="due">Pending Dues</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Due Amount (if any)
                  </label>
                  <input
                    type="number"
                    value={newStudent.fee_amount_due}
                    onChange={(e) => setNewStudent({ ...newStudent, fee_amount_due: parseFloat(e.target.value) || 0 })}
                    placeholder="0"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Parent / Guardian Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newStudent.parent_name}
                    onChange={(e) => setNewStudent({ ...newStudent, parent_name: e.target.value })}
                    placeholder="Parent / Guardian Name"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Parent Contact Phone *
                  </label>
                  <input
                    type="text"
                    required
                    value={newStudent.parent_phone}
                    onChange={(e) => setNewStudent({ ...newStudent, parent_phone: e.target.value })}
                    placeholder="+91 98765 43210"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none"
                  />
                </div>

                {/* Dynamic Credential Preview Card */}
                <div className="col-span-2 p-3.5 bg-emerald-50/80 rounded-2xl border border-emerald-100 space-y-1.5 mt-1">
                  <div className="flex items-center gap-1.5 text-emerald-800 font-semibold text-[11px]">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Automated Account Credential Architecture</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                    <div>
                      <span className="text-slate-500 block text-[10px]">Generated Login Username:</span>
                      <span className="font-mono font-bold text-slate-900 block truncate">
                        {studentPreviewUsername}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[10px]">Credential Delivery Target:</span>
                      <span className="text-slate-800 font-medium block truncate">
                        {newStudent.student_email || 'Awaiting student Gmail...'}
                      </span>
                    </div>
                  </div>
                  <p className="text-[10px] text-emerald-700 pt-1 border-t border-emerald-100/70">
                    ⚡ When you click &quot;Confirm &amp; Send Credentials&quot;, a temporary password is created, securely saved in the database, and dispatched to their Gmail.
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAdmitModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 text-xs font-bold text-white bg-[#185adb] hover:bg-[#1344a8] rounded-xl transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Enrolling &amp; Sending Email...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Confirm &amp; Send Credentials</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* 7. POST-ADMISSION CREDENTIALS MODAL                      */}
      {/* ========================================================= */}
      {createdCredentials && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl w-full max-w-md p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="text-center space-y-1.5">
              <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto shadow-xs">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">Student Account Provisioned!</h3>
              <p className="text-xs text-slate-500">
                Credentials created for <strong className="text-slate-800">{createdCredentials.name}</strong> ({createdCredentials.classGrade} - {createdCredentials.section})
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
                    ? 'Credentials Email Dispatched via Gmail'
                    : 'Credentials Saved in Database'}
                </p>
                <p className="text-[10px] text-slate-600 truncate">
                  Target: {createdCredentials.email || 'Saved in Database'}
                </p>
              </div>
            </div>

            {/* Credentials Card */}
            <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200/90 space-y-3">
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
                <span>Student Registration ID:</span>
                <span className="font-mono font-semibold text-slate-700">{createdCredentials.registrationNumber}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                onClick={() => {
                  const combined = `Student Name: ${createdCredentials.name}\nUsername: ${createdCredentials.username}\nPassword: ${createdCredentials.password}\nStudent ID: ${createdCredentials.registrationNumber}\nClass: ${createdCredentials.classGrade} - ${createdCredentials.section}\nPortal: https://alphaeduhub.in/login`;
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
    </div>
  );
}
