'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { 
  Search, Plus, Download, Upload, RefreshCw, User, Phone, 
  Mail, MapPin, CheckCircle2, X, AlertCircle, ChevronRight,
  FileSpreadsheet, CreditCard, FileText, Check, Building2, UserCheck,
  BookOpen, Eye, Key, Copy, Sparkles, ShieldCheck, GraduationCap,
  Tag, ArrowRightLeft, ExternalLink, Save, Filter, SlidersHorizontal,
  Layers, ChevronDown, Clock, ShieldAlert
} from 'lucide-react';
import { downloadXlsxFromObjects, parseSpreadsheetFile } from '@/lib/spreadsheet-client';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';
import { useRoleAuth } from '@/context/RoleAuthContext';
import { useToast } from '@/context/ToastContext';
import { getClientNavCache, setClientNavCache, hasClientNavCache, invalidateClientNavCache } from '@/lib/client-cache';
import { BulkStudentUploadModal } from '@/components/institution/students/BulkStudentUploadModal';

interface CanonicalClassOption {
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
  fee_history?: any[];
  grievances?: any[];
  remarks?: any[];
  account_access?: any;
  status: string;
  created_at: string;
  updated_at?: string;
}

type BulkModalType = 'class_change' | 'group_assign' | 'fee_update' | 'none';

let cachedStudentsList: StudentRecord[] | null = null;
let cachedStudentsStats: any = null;

export default function StudentsModule() {
  const router = useRouter();
  const { institution } = useInstitution();
  const { showToast } = useToast();
  const { role } = useRoleAuth();
  const [deletingStudentId, setDeletingStudentId] = useState<string | null>(null);

  const deleteStudent = async (student: StudentRecord) => {
    if (!window.confirm(`Delete ${student.full_name}? Fees, marks and attendance history will be preserved.`)) return;
    setDeletingStudentId(student.id);
    try {
      const response = await fetch(`/api/institution/students/${student.id}`, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not delete student');
      cachedStudentsList = null;
      cachedStudentsStats = null;
      invalidateClientNavCache('students_');
      invalidateClientNavCache(`student_dossier_${student.id}`);
      setStudents((current) => current.filter(({ id }) => id !== student.id));
      setSelectedIds((current) => new Set(Array.from(current).filter((id) => id !== student.id)));
      showToast('Student deleted. Historical records were preserved.', 'success');
      await fetchStudents(true);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not delete student', 'error');
    } finally {
      setDeletingStudentId(null);
    }
  };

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

  // Search & Filters
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState<string>('All');
  const [genderFilter, setGenderFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');

  // Multi-Selection Checkbox State
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Live Canonical Classes State (fetched from institutional_classes)
  const [canonicalClasses, setCanonicalClasses] = useState<CanonicalClassOption[]>([]);

  // Bulk Action Drawer / Bar State
  const [bulkModal, setBulkModal] = useState<BulkModalType>('none');
  const [bulkClassId, setBulkClassId] = useState('');
  const [bulkGroupTag, setBulkGroupTag] = useState('Phoenix House');
  const [bulkFeeStatus, setBulkFeeStatus] = useState('paid');
  const [bulkFeeDue, setBulkFeeDue] = useState('0');
  const [isProcessingBulk, setIsProcessingBulk] = useState(false);

  // Bulk upload modal state
  const [isBulkUploadOpen, setIsBulkUploadOpen] = useState(false);
  const [parsedRows, setParsedRows] = useState<any[]>([]);
  const [bulkFileName, setBulkFileName] = useState('');
  const [isUploadingBulk, setIsUploadingBulk] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkSuccessMsg, setBulkSuccessMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
      const [res, classesRes] = await Promise.all([
        fetch('/api/institution/students'),
        fetch('/api/institution/classes'),
      ]);
      const [data, classesData] = await Promise.all([res.json(), classesRes.json()]);
      if (classesData.success && Array.isArray(classesData.classes)) {
        setCanonicalClasses(classesData.classes);
        if (classesData.classes.length > 0) {
          setBulkClassId((prev) => prev || classesData.classes[0].id);
        }
      }
      if (data.success) {
        cachedStudentsList = data.students || [];
        cachedStudentsStats = data.stats || null;
        setClientNavCache(cacheKey, { students: cachedStudentsList, stats: cachedStudentsStats });
        setStudents(cachedStudentsList || []);
        if (data.stats) {
          setStats(data.stats);
        }
      }
    } catch (err) {
      console.error('Failed to fetch students:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchStudentsRef = React.useRef(fetchStudents);
  fetchStudentsRef.current = fetchStudents;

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
    fetchStudentsRef.current();
  }, [cacheKey]);

  // Checkbox Selection Helpers
  const handleToggleSelect = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectAll = (filteredIds: string[]) => {
    if (selectedIds.size === filteredIds.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredIds));
    }
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
    setBulkModal('none');
  };

  // Execute Bulk Action
  const handleExecuteBulkAction = async (action: string, payload: any) => {
    const student_ids = Array.from(selectedIds);
    if (student_ids.length === 0) return;

    try {
      setIsProcessingBulk(true);
      const res = await fetch('/api/institution/students', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, student_ids, ...payload }),
      });
      const data = await res.json();

      if (data.success) {
        showToast(data.message || 'Bulk operation completed', 'success');
        clearSelection();
        invalidateClientNavCache('students_');
        fetchStudents(true);
      } else {
        showToast(data.error || 'Bulk operation failed', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Failed to execute bulk operation', 'error');
    } finally {
      setIsProcessingBulk(false);
    }
  };

  // Export Roster as Excel file (Full or Selected)
  const handleExportExcel = (onlySelected = false) => {
    const targetStudents = onlySelected
      ? students.filter((s) => selectedIds.has(s.id))
      : students;

    if (targetStudents.length === 0) {
      showToast('No students to export', 'error');
      return;
    }

    const exportData = targetStudents.map((s) => ({
      'Registration ID': s.student_code,
      'Full Name': s.full_name,
      'Student Email': s.student_email || 'N/A',
      'Class': s.class_grade,
      'Section': s.section,
      'Roll Number': s.roll_number || 'N/A',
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
    }));

    downloadXlsxFromObjects({
      sheetName: 'Students',
      rows: exportData,
      fileName: `Students_${onlySelected ? 'Selected_' : ''}${institution?.name?.replace(/\s+/g, '_') || 'Campus'}_${new Date().toISOString().slice(0, 10)}.xlsx`,
    });
  };

  // Download Sample Excel Template
  const handleDownloadTemplate = () => {
    const sampleData = [
      {
        'Registration ID': '26201',
        'Full Name': 'Kabir Anand',
        'Student Email': 'kabir.anand@student.alphaeduhub.com',
        'Class': 'Class 10',
        'Section': 'A',
        'Roll Number': '1',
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
        'Registration ID': '26202',
        'Full Name': 'Sanya Malhotra',
        'Student Email': 'sanya.malhotra@student.alphaeduhub.com',
        'Class': 'Class 10',
        'Section': 'B',
        'Roll Number': '2',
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

    downloadXlsxFromObjects({
      sheetName: 'Students_Template',
      rows: sampleData,
      fileName: 'Alpha_Students_Bulk_Import_Template.xlsx',
    });
  };

  // Handle file selection and parsing
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setBulkFileName(file.name);
    setBulkError(null);
    setBulkSuccessMsg(null);

    try {
      const data = await parseSpreadsheetFile(file);

      if (data.length === 0) {
        setBulkError('The uploaded file contains no data rows.');
        setParsedRows([]);
        return;
      }

      const normalized = data.map((row: any) => ({
        registration_id: row['Registration ID'] || row['registration_id'] || row['Student Code'] || row['student_code'] || '',
        full_name: row['Full Name'] || row['full_name'] || row['Name'] || row['Student Name'] || '',
        student_email: row['Student Email'] || row['student_email'] || row['Email'] || '',
        class_grade: row['Class'] || row['class_grade'] || row['Grade'] || '',
        section: row['Section'] || row['section'] || '',
        roll_number: row['Roll Number'] || row['Roll'] || row['roll_number'] || '',
        gender: row['Gender'] || row['gender'] || '',
        dob: row['Date of Birth'] || row['dob'] || '',
        blood_group: row['Blood Group'] || row['blood_group'] || '',
        parent_name: row['Parent Name'] || row['parent_name'] || row['Guardian Name'] || '',
        parent_phone: row['Parent Phone'] || row['parent_phone'] || row['Phone'] || '',
        parent_email: row['Parent Email'] || row['parent_email'] || '',
        emergency_contact: row['Emergency Contact'] || row['emergency_contact'] || '',
        address: row['Address'] || row['address'] || '',
        fee_status: row['Fee Status'] || row['fee_status'] || 'unpaid',
        fee_amount_due: row['Fee Due Amount'] || row['fee_amount_due'] || 0,
        fee_amount_paid: row['Fee Paid Amount'] || row['fee_amount_paid'] || 0,
      }));

      setParsedRows(normalized);
    } catch (err: any) {
      console.error('File parsing error:', err);
      setBulkError(err?.message || 'Failed to parse spreadsheet. Please upload a valid .xlsx or .csv file.');
    }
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

  // Available Classes from Database (for dropdown filtering & class transfer)
  const classOptions = useMemo(() => {
    const map = new Map<string, CanonicalClassOption>();
    for (const c of canonicalClasses) {
      map.set(c.id, c);
    }
    return Array.from(map.values()).sort((a, b) =>
      `${a.class_grade} ${a.section}`.localeCompare(`${b.class_grade} ${b.section}`, undefined, { numeric: true })
    );
  }, [canonicalClasses]);

  const filteredStudents = useMemo(() => {
    const selectedClassObj = classFilter !== 'All' ? classOptions.find((c) => c.id === classFilter) : null;
    return students.filter((stu) => {
      const q = search.toLowerCase().trim();
      const matchesSearch = !q ||
        stu.full_name?.toLowerCase().includes(q) ||
        stu.student_code?.toLowerCase().includes(q) ||
        stu.student_email?.toLowerCase().includes(q) ||
        stu.class_grade?.toLowerCase().includes(q) ||
        stu.section?.toLowerCase().includes(q) ||
        stu.parent_phone?.toLowerCase().includes(q) ||
        stu.parent_name?.toLowerCase().includes(q);

      if (!matchesSearch) return false;
      if (classFilter !== 'All') {
        const matchesById = stu.class_id && stu.class_id === classFilter;
        const matchesByGradeSec =
          selectedClassObj &&
          stu.class_grade?.trim().toLowerCase() === selectedClassObj.class_grade.trim().toLowerCase() &&
          (stu.section || 'A').trim().toUpperCase() === (selectedClassObj.section || 'A').trim().toUpperCase();
        if (!matchesById && !matchesByGradeSec) return false;
      }
      if (genderFilter !== 'All' && stu.gender?.toLowerCase() !== genderFilter.toLowerCase()) return false;
      if (statusFilter !== 'All' && stu.status?.toLowerCase() !== statusFilter.toLowerCase()) return false;

      return true;
    });
  }, [students, search, classFilter, classOptions, genderFilter, statusFilter]);

  const allFilteredIds = useMemo(() => filteredStudents.map((s) => s.id), [filteredStudents]);
  const isAllSelected = filteredStudents.length > 0 && selectedIds.size === filteredStudents.length;

  return (
    <div className="space-y-4 pb-24">
      {/* 1. Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200/70">
        <div>
          <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-sky-50 text-[#185adb] border border-sky-200/80">
            {students.length} Total Enrolled
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => fetchStudents(true)}
            title="Refresh Database Records"
            className="p-2 text-xs font-semibold text-slate-600 bg-white border border-slate-200/90 rounded-xl shadow-2xs hover:bg-slate-50 transition-colors"
          >
            <RefreshCw className={cn('w-4 h-4 text-slate-500', loading && 'animate-spin')} />
          </button>

          {/* Download Sample Excel Template */}
          <button
            onClick={handleDownloadTemplate}
            title="Download formatted sample template for bulk import"
            className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200/90 rounded-xl shadow-2xs hover:bg-slate-50 transition-colors flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span className="hidden sm:inline">Excel Template</span>
          </button>

          {/* Import Excel / CSV Button */}
          <button
            onClick={() => setIsBulkUploadOpen(true)}
            className="px-3 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200/80 rounded-xl shadow-2xs transition-colors flex items-center gap-1.5"
          >
            <Upload className="w-4 h-4 text-emerald-600" />
            <span>Bulk Upload</span>
          </button>

          {/* Export Full Directory */}
          <button
            onClick={() => handleExportExcel(false)}
            className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200/90 rounded-xl shadow-2xs hover:bg-slate-50 transition-colors flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Export (.xlsx)</span>
          </button>

          {/* Admit Student Studio Link */}
          <Link
            href="/institution/students/onboard"
            className="px-3.5 py-2 text-xs font-bold text-white bg-[#185adb] hover:bg-[#1344a8] rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Admit Student Studio</span>
          </Link>
        </div>
      </div>

      {/* 2. Key Administrative Stats Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/75 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Enrolled</span>
            <div className="w-7 h-7 rounded-lg bg-sky-50 text-blue-600 flex items-center justify-center">
              <Building2 className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-2xl font-medium text-slate-900 tabular-nums block leading-tight">{stats.totalStudents}</span>
            <span className="text-[11px] text-slate-400 block mt-0.5">
              {stats.boysCount} Boys • {stats.girlsCount} Girls
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/75 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Fees</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CreditCard className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-2xl font-medium text-emerald-600 tabular-nums block leading-tight">
              {stats.totalStudents > 0 ? `${Math.round((stats.feePaidCount / stats.totalStudents) * 100)}%` : '—'}
            </span>
            <span className="text-[11px] text-slate-400 block mt-0.5">
              {stats.feePaidCount} Paid • {stats.feeDueCount} Due
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/75 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Attendance</span>
            <div className="w-7 h-7 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center">
              <UserCheck className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-2xl font-medium text-slate-900 tabular-nums block leading-tight">{stats.avgAttendance || '—'}</span>
            <span className="text-[11px] text-slate-400 block mt-0.5">Average rate</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/75 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Discipline</span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <ShieldAlert className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-2xl font-medium text-slate-900 tabular-nums block leading-tight">{stats.totalGrievances}</span>
            <span className="text-[11px] text-slate-400 block mt-0.5">
              {stats.openGrievances} open
            </span>
          </div>
        </div>
      </div>

      {/* 3. Search & Directory Filter Bar */}
      <div className="bg-white rounded-xl p-2.5 border border-slate-200/75 shadow-[0_1px_2px_rgba(15,23,42,0.02)] flex flex-wrap items-center justify-between gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, ID, class, phone, or parent..."
            className="w-full h-8 pl-9 pr-3 text-xs bg-slate-50/70 border border-slate-200/80 rounded-lg placeholder:text-slate-400 text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/15 focus:border-blue-500"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap text-xs">
          {/* DB Class Dropdown */}
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            aria-label="Filter by Class"
            className="h-8 px-2.5 rounded-lg bg-slate-50/70 border border-slate-200/80 text-slate-700 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/15"
          >
            <option value="All">All Classes</option>
            {classOptions.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.class_label || `${cls.class_grade} - ${cls.section}`}
              </option>
            ))}
          </select>

          <select
            value={genderFilter}
            onChange={(e) => setGenderFilter(e.target.value)}
            aria-label="Filter by Gender"
            className="h-8 px-2.5 rounded-lg bg-slate-50/70 border border-slate-200/80 text-slate-700 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/15"
          >
            <option value="All">All Genders</option>
            <option value="Male">Boys</option>
            <option value="Female">Girls</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by Status"
            className="h-8 px-2.5 rounded-lg bg-slate-50/70 border border-slate-200/80 text-slate-700 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/15"
          >
            <option value="All">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>

          {(search || classFilter !== 'All' || genderFilter !== 'All' || statusFilter !== 'All') && (
            <button
              onClick={() => {
                setSearch('');
                setClassFilter('All');
                setGenderFilter('All');
                setStatusFilter('All');
              }}
              className="text-xs text-rose-600 hover:text-rose-700 font-medium px-2 py-1 hover:bg-rose-50 rounded-lg transition-colors"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* 4. Clean Institutional Student Directory Table */}
      <div className="bg-white rounded-2xl border border-slate-200/75 shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="overflow-x-auto max-h-[70vh] overflow-y-auto relative">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-50/95 text-slate-500 font-medium uppercase tracking-wider text-[11px] border-b border-slate-200/80 select-none">
              <tr>
                <th className="py-2.5 px-3 w-10 text-center border-r border-slate-100">
                  <input
                    type="checkbox"
                    checked={isAllSelected}
                    onChange={() => handleSelectAll(allFilteredIds)}
                    className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer align-middle"
                    title={isAllSelected ? 'Deselect All' : 'Select All'}
                  />
                </th>
                <th className="py-2.5 px-2.5 w-10 text-center border-r border-slate-100">#</th>
                <th className="py-2.5 px-3 w-[115px] border-r border-slate-100">Reg ID</th>
                <th className="py-2.5 px-3 min-w-[165px] border-r border-slate-100">Student</th>
                <th className="py-2.5 px-3 w-[115px] border-r border-slate-100">Class</th>
                <th className="py-2.5 px-2.5 w-[55px] text-center border-r border-slate-100">Roll</th>
                <th className="py-2.5 px-3 min-w-[155px] border-r border-slate-100">Parent</th>
                <th className="py-2.5 px-3 min-w-[185px] border-r border-slate-100">Account &amp; Email</th>
                <th className="py-2.5 px-3 w-[95px] text-center border-r border-slate-100">Attendance</th>
                <th className="py-2.5 px-3 w-[100px]">Fees</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 font-normal">
              {loading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={`stu-skel-${idx}`}>
                    <td className="py-3.5 px-3 text-center border-r border-slate-100"><div className="h-3.5 w-3.5 skel-bar mx-auto" /></td>
                    <td className="py-3.5 px-2.5 text-center border-r border-slate-100"><div className="h-3 w-4 skel-bar mx-auto" /></td>
                    <td className="py-3.5 px-3 border-r border-slate-100"><div className="h-4 w-20 skel-bar" /></td>
                    <td className="py-3.5 px-3 border-r border-slate-100"><div className="h-4 w-28 skel-bar" /></td>
                    <td className="py-3.5 px-3 border-r border-slate-100"><div className="h-4 w-16 skel-bar" /></td>
                    <td className="py-3.5 px-2.5 border-r border-slate-100"><div className="h-3.5 w-6 skel-bar mx-auto" /></td>
                    <td className="py-3.5 px-3 border-r border-slate-100"><div className="h-3.5 w-28 skel-bar" /></td>
                    <td className="py-3.5 px-3 border-r border-slate-100"><div className="h-3.5 w-32 skel-bar" /></td>
                    <td className="py-3.5 px-3 border-r border-slate-100"><div className="h-4 w-12 skel-bar mx-auto" /></td>
                    <td className="py-3.5 px-3"><div className="h-4 w-14 skel-bar rounded-full" /></td>
                  </tr>
                ))
              ) : filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-400">
                    <div className="max-w-sm mx-auto space-y-2.5">
                      <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
                        <User className="w-5 h-5" />
                      </div>
                      <h4 className="text-xs font-medium text-slate-800">No Enrolled Students Found</h4>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        No student matches the search query or active filter criteria.
                      </p>
                      <button
                        onClick={() => setIsBulkUploadOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs shadow-xs transition-colors"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Bulk Upload (.xlsx)</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredStudents.map((stu, idx) => {
                  const isSelected = selectedIds.has(stu.id);
                  const hasAttendance =
                    stu.attendance_percentage !== null &&
                    stu.attendance_percentage !== undefined &&
                    String(stu.attendance_percentage) !== '' &&
                    !Number.isNaN(Number(stu.attendance_percentage));

                  return (
                    <tr
                      key={stu.id}
                      onClick={() => router.push(`/institution/students/${stu.id}`)}
                      className={cn(
                        'hover:bg-sky-50/40 transition-colors text-xs cursor-pointer',
                        isSelected && 'bg-blue-50/60'
                      )}
                    >
                      <td className="py-2.5 px-3 text-center border-r border-slate-100" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={(e) => handleToggleSelect(stu.id, e as any)}
                          className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer align-middle"
                        />
                      </td>

                      <td className="py-2.5 px-2.5 text-center text-[11px] text-slate-400 tabular-nums border-r border-slate-100">
                        {idx + 1}
                      </td>

                      <td className="py-2.5 px-3 text-[#185adb] text-[11px] font-medium whitespace-nowrap border-r border-slate-100 tabular-nums">
                        <Link
                          href={`/institution/students/${stu.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="px-2 py-0.5 rounded-md bg-sky-50/80 hover:bg-sky-100 text-[#185adb] border border-sky-200/70 inline-block transition-colors"
                        >
                          {stu.student_code}
                        </Link>
                        {role === 'institution_admin' && (
                          <button
                            type="button"
                            className="ml-2 text-rose-700 hover:underline disabled:opacity-50"
                            disabled={deletingStudentId !== null}
                            onClick={(event) => {
                              event.stopPropagation();
                              void deleteStudent(stu);
                            }}
                          >
                            {deletingStudentId === stu.id ? 'Deleting…' : 'Delete'}
                          </button>
                        )}
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap border-r border-slate-100">
                        <Link
                          href={`/institution/students/${stu.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1.5 group/name"
                        >
                          <span className="font-medium text-slate-900 text-xs group-hover/name:text-[#185adb] transition-colors truncate max-w-[160px]">
                            {stu.full_name}
                          </span>
                          {stu.gender && (
                            <span className="text-[10px] text-slate-400">({stu.gender[0]})</span>
                          )}
                        </Link>
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap border-r border-slate-100">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100/80 text-slate-700 text-[11px] border border-slate-200/70">
                          {stu.class_grade ? `${stu.class_grade}${stu.section ? ` - ${stu.section}` : ''}` : '—'}
                        </span>
                      </td>

                      <td className="py-2.5 px-2.5 text-center text-xs text-slate-600 tabular-nums border-r border-slate-100">
                        {stu.roll_number || '—'}
                      </td>

                      <td className="py-2.5 px-3 text-xs text-slate-700 truncate max-w-[170px] border-r border-slate-100">
                        <span className="font-medium text-slate-800 block truncate">{stu.parent_name || '—'}</span>
                        <span className="text-slate-400 text-[11px] tabular-nums block mt-0.5">{stu.parent_phone || '—'}</span>
                      </td>

                      <td className="py-2.5 px-3 text-xs border-r border-slate-100">
                        <span className="text-[#185adb] font-medium block text-[11px] truncate max-w-[185px]">
                          {stu.account_access?.login_username || stu.student_code}
                        </span>
                        <span className="text-slate-500 flex items-center gap-1 text-[11px] truncate max-w-[185px] mt-0.5">
                          <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="truncate">{stu.student_email || stu.parent_email || '—'}</span>
                        </span>
                      </td>

                      <td className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-100 tabular-nums">
                        {hasAttendance ? (
                          <span className="inline-flex items-center gap-1.5 text-xs text-slate-700">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            {Number(stu.attendance_percentage).toFixed(0)}%
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {stu.fee_status === 'paid' && Number(stu.fee_amount_due || 0) <= 0 ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200/70">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            Paid
                          </span>
                        ) : Number(stu.fee_amount_due || 0) > 0 ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200/70 tabular-nums">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                            Due ₹{(stu.fee_amount_due || 0).toLocaleString('en-IN')}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200/70">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                            Unpaid
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Clean Table Footer */}
        <div className="px-4 py-2.5 bg-slate-50/70 border-t border-slate-200/80 flex flex-wrap items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span>Showing {filteredStudents.length} of {students.length} students</span>
            {selectedIds.size > 0 && (
              <span className="font-medium text-blue-700 bg-blue-100/70 px-2 py-0.5 rounded-md">
                • {selectedIds.size} selected
              </span>
            )}
          </div>
          <span className="text-[11px] text-slate-400">
            Select any student row to open profile &amp; actions
          </span>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 5. FLOATING / STICKY BULK ACTIONS BAR (When rows selected) */}
      {/* ========================================================= */}
      {selectedIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-slate-900 text-white rounded-2xl px-5 py-3 shadow-2xl border border-slate-800 flex items-center gap-3 flex-wrap animate-in fade-in slide-in-from-bottom-3 duration-200">
          <div className="flex items-center gap-2 border-r border-slate-700 pr-3">
            <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse" />
            <span className="text-xs font-bold font-mono">
              {selectedIds.size} Selected
            </span>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Bulk Action 1: Class & Section Change */}
            <button
              onClick={() => setBulkModal('class_change')}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 hover:text-white transition-colors flex items-center gap-1.5"
            >
              <ArrowRightLeft className="w-3.5 h-3.5 text-blue-400" />
              <span>Shift Class/Sec</span>
            </button>

            {/* Bulk Action 2: Assign Group / House */}
            <button
              onClick={() => setBulkModal('group_assign')}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 hover:text-white transition-colors flex items-center gap-1.5"
            >
              <Tag className="w-3.5 h-3.5 text-emerald-400" />
              <span>Assign House</span>
            </button>

            {/* Bulk Action 3: Set Fee Status */}
            <button
              onClick={() => setBulkModal('fee_update')}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 hover:text-white transition-colors flex items-center gap-1.5"
            >
              <CreditCard className="w-3.5 h-3.5 text-amber-400" />
              <span>Fee Status</span>
            </button>

            {/* Bulk Action 4: Resend Credentials via Gmail */}
            <button
              disabled={isProcessingBulk}
              onClick={() => handleExecuteBulkAction('bulk_resend_credentials', {})}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 hover:text-white transition-colors flex items-center gap-1.5"
              title="Dispatch credentials via Gmail to all selected"
            >
              <Mail className="w-3.5 h-3.5 text-sky-400" />
              <span>Resend Gmail</span>
            </button>

            {/* Bulk Action 5: Export Selected */}
            <button
              onClick={() => handleExportExcel(true)}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 hover:text-white transition-colors flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-slate-300" />
              <span>Export Selected</span>
            </button>

            {/* Clear selection */}
            <button
              onClick={clearSelection}
              className="w-7 h-7 rounded-xl bg-slate-800 hover:bg-rose-900/60 text-slate-400 hover:text-rose-300 flex items-center justify-center transition-colors ml-1"
              title="Deselect all"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* 6. BULK OPERATION DRAWER / MODAL INLINE POPUPS            */}
      {/* ========================================================= */}
      {bulkModal === 'class_change' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <ArrowRightLeft className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-900">Shift Class &amp; Section for {selectedIds.size} Students</h3>
              </div>
              <button onClick={() => setBulkModal('none')} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 font-medium mb-1">Target Class &amp; Section</label>
                <select
                  value={bulkClassId}
                  onChange={(e) => setBulkClassId(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium"
                >
                  <option value="">Select Class from Database</option>
                  {classOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.class_label || `${c.class_grade} - ${c.section}`}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setBulkModal('none')}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                disabled={isProcessingBulk || !bulkClassId}
                onClick={() => handleExecuteBulkAction('bulk_class_change', { class_id: bulkClassId })}
                className="px-4 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs disabled:opacity-50"
              >
                {isProcessingBulk ? 'Updating...' : `Transfer ${selectedIds.size} Students`}
              </button>
            </div>
          </div>
        </div>
      )}

      {bulkModal === 'group_assign' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Tag className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900">Assign House / Group to {selectedIds.size} Students</h3>
              </div>
              <button onClick={() => setBulkModal('none')} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Select House / Group Tag</label>
                <select
                  value={bulkGroupTag}
                  onChange={(e) => setBulkGroupTag(e.target.value)}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold"
                >
                  <option value="Red Phoenix">Red Phoenix</option>
                  <option value="Blue Neptune">Blue Neptune</option>
                  <option value="Green Pegasus">Green Pegasus</option>
                  <option value="Yellow Apollo">Yellow Apollo</option>
                  <option value="Day Scholar">Day Scholar</option>
                  <option value="Hostel Resident">Hostel Resident</option>
                  <option value="Bus Route 1">Bus Route 1</option>
                  <option value="Bus Route 2">Bus Route 2</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setBulkModal('none')}
                className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                disabled={isProcessingBulk}
                onClick={() => handleExecuteBulkAction('bulk_group_assign', { group_tag: bulkGroupTag })}
                className="px-4 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs"
              >
                {isProcessingBulk ? 'Assigning...' : `Assign to ${selectedIds.size} Students`}
              </button>
            </div>
          </div>
        </div>
      )}

      {bulkModal === 'fee_update' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-amber-600" />
                <h3 className="text-sm font-bold text-slate-900">Update Fee Status for {selectedIds.size} Students</h3>
              </div>
              <button onClick={() => setBulkModal('none')} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Fee Status</label>
                <select
                  value={bulkFeeStatus}
                  onChange={(e) => setBulkFeeStatus(e.target.value)}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold"
                >
                  <option value="paid">Paid (Fully Cleared)</option>
                  <option value="due">Due (Outstanding Balance)</option>
                </select>
              </div>
              {bulkFeeStatus === 'due' && (
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Outstanding Due Amount (₹)</label>
                  <input
                    type="number"
                    value={bulkFeeDue}
                    onChange={(e) => setBulkFeeDue(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold"
                    placeholder="e.g. 15000"
                  />
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setBulkModal('none')}
                className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                disabled={isProcessingBulk}
                onClick={() => handleExecuteBulkAction('bulk_fee_update', { fee_status: bulkFeeStatus, fee_amount_due: bulkFeeDue })}
                className="px-4 py-1.5 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow-xs"
              >
                {isProcessingBulk ? 'Updating...' : `Apply to ${selectedIds.size} Students`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* 7. BULK EXCEL / CSV UPLOAD MODAL                         */}
      {/* ========================================================= */}
      <BulkStudentUploadModal
        open={isBulkUploadOpen}
        onClose={() => {
          setIsBulkUploadOpen(false);
          setParsedRows([]);
          setBulkFileName('');
          setBulkError(null);
        }}
        fileInputRef={fileInputRef}
        handleFileChange={handleFileChange}
        bulkFileName={bulkFileName}
        handleDownloadTemplate={handleDownloadTemplate}
        bulkError={bulkError}
        bulkSuccessMsg={bulkSuccessMsg}
        parsedRows={parsedRows}
        isUploadingBulk={isUploadingBulk}
        handleBulkSubmit={handleBulkSubmit}
      />
    </div>
  );
}
