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
import * as XLSX from 'xlsx';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';
import { useToast } from '@/context/ToastContext';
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

type DrawerTab = 'finance' | 'academics' | 'dossier' | 'credentials';
type BulkModalType = 'class_change' | 'group_assign' | 'fee_update' | 'none';

let cachedStudentsList: StudentRecord[] | null = null;
let cachedStudentsStats: any = null;

export default function StudentsModule() {
  const router = useRouter();
  const { institution } = useInstitution();
  const { showToast } = useToast();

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

  // Search & Filters (Clean, Student-specific - No fee pills)
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState<string>('All');
  const [sectionFilter, setSectionFilter] = useState<string>('All');
  const [genderFilter, setGenderFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');

  // Multi-Selection Checkbox State
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Multi-Screen Quick Action Drawer State (Right slide-over screen)
  const [activeDrawerStudent, setActiveDrawerStudent] = useState<StudentRecord | null>(null);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('finance');
  const [isSavingDrawer, setIsSavingDrawer] = useState(false);
  const [isResendingEmail, setIsResendingEmail] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Editable Drawer Form State
  const [drawerForm, setDrawerForm] = useState<{
    full_name: string;
    student_email: string;
    class_grade: string;
    section: string;
    roll_number: string;
    gender: string;
    dob: string;
    blood_group: string;
    parent_name: string;
    parent_phone: string;
    parent_email: string;
    emergency_contact: string;
    address: string;
    fee_status: string;
    fee_amount_due: number;
    fee_amount_paid: number;
    status: string;
    house: string;
    // quick payment
    recordPaymentAmount: string;
    recordPaymentMode: string;
    recordPaymentReceipt: string;
  }>({
    full_name: '',
    student_email: '',
    class_grade: '',
    section: '',
    roll_number: '',
    gender: '',
    dob: '',
    blood_group: '',
    parent_name: '',
    parent_phone: '',
    parent_email: '',
    emergency_contact: '',
    address: '',
    fee_status: 'paid',
    fee_amount_due: 0,
    fee_amount_paid: 0,
    status: 'active',
    house: 'None',
    recordPaymentAmount: '',
    recordPaymentMode: 'UPI',
    recordPaymentReceipt: '',
  });

  // Live Canonical Classes State
  const [canonicalClasses, setCanonicalClasses] = useState<{ id: string; class_grade: string; section: string }[]>([]);

  // Bulk Action Drawer / Bar State
  const [bulkModal, setBulkModal] = useState<BulkModalType>('none');
  const [bulkClassGrade, setBulkClassGrade] = useState('');
  const [bulkSection, setBulkSection] = useState('');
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
          setBulkClassGrade((prev) => prev || classesData.classes[0].class_grade);
          setBulkSection((prev) => prev || classesData.classes[0].section);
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

  // Open Multi-Screen Quick Action Drawer
  const openDrawer = (student: StudentRecord, tab: DrawerTab = 'finance') => {
    setActiveDrawerStudent(student);
    setDrawerTab(tab);
    
    // Extract house if present in remarks
    let existingHouse = 'None';
    if (Array.isArray(student.remarks)) {
      const houseRemark = student.remarks.find((r: any) => r.type === 'group_tag' || r.type === 'house');
      if (houseRemark?.tag) existingHouse = houseRemark.tag;
    }

    setDrawerForm({
      full_name: student.full_name || '',
      student_email: student.student_email || '',
      class_grade: student.class_grade || '',
      section: student.section || '',
      roll_number: student.roll_number || '',
      gender: student.gender || '',
      dob: student.dob || '',
      blood_group: student.blood_group || '',
      parent_name: student.parent_name || '',
      parent_phone: student.parent_phone || '',
      parent_email: student.parent_email || '',
      emergency_contact: student.emergency_contact || '',
      address: student.address || '',
      fee_status: student.fee_status || 'paid',
      fee_amount_due: Number(student.fee_amount_due || 0),
      fee_amount_paid: Number(student.fee_amount_paid || 0),
      status: student.status || 'active',
      house: existingHouse,
      recordPaymentAmount: '',
      recordPaymentMode: 'UPI',
      recordPaymentReceipt: `REC-${Date.now().toString().slice(-6)}`,
    });
  };

  const closeDrawer = () => {
    setActiveDrawerStudent(null);
  };

  // Save changes from Multi-Screen Drawer
  const handleSaveDrawer = async () => {
    if (!activeDrawerStudent) return;
    try {
      setIsSavingDrawer(true);

      let updatedPaid = drawerForm.fee_amount_paid;
      let updatedDue = drawerForm.fee_amount_due;
      let newFeeHistory = activeDrawerStudent.fee_history || [];

      // If user recorded a quick payment
      const paymentAdd = parseFloat(drawerForm.recordPaymentAmount);
      if (!isNaN(paymentAdd) && paymentAdd > 0) {
        updatedPaid += paymentAdd;
        updatedDue = Math.max(0, updatedDue - paymentAdd);
        newFeeHistory = [
          ...newFeeHistory,
          {
            id: `pay_${Date.now()}`,
            amount: paymentAdd,
            mode: drawerForm.recordPaymentMode,
            receipt_number: drawerForm.recordPaymentReceipt,
            recorded_at: new Date().toISOString(),
          },
        ];
      }

      // Handle house tag in remarks
      let newRemarks = activeDrawerStudent.remarks || [];
      if (drawerForm.house && drawerForm.house !== 'None') {
        newRemarks = [
          ...newRemarks.filter((r: any) => r.type !== 'house' && r.type !== 'group_tag'),
          { type: 'group_tag', tag: drawerForm.house, assigned_at: new Date().toISOString() },
        ];
      }

      const payload = {
        full_name: drawerForm.full_name,
        student_email: drawerForm.student_email,
        class_grade: drawerForm.class_grade,
        section: drawerForm.section,
        roll_number: drawerForm.roll_number,
        gender: drawerForm.gender,
        dob: drawerForm.dob,
        blood_group: drawerForm.blood_group,
        parent_name: drawerForm.parent_name,
        parent_phone: drawerForm.parent_phone,
        parent_email: drawerForm.parent_email,
        emergency_contact: drawerForm.emergency_contact,
        address: drawerForm.address,
        fee_status: updatedDue <= 0 ? 'paid' : drawerForm.fee_status,
        fee_amount_due: updatedDue,
        fee_amount_paid: updatedPaid,
        fee_history: newFeeHistory,
        remarks: newRemarks,
        status: drawerForm.status,
      };

      const res = await fetch(`/api/institution/students/${activeDrawerStudent.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (data.success) {
        showToast('Student record updated successfully', 'success');
        // Update local student in state immediately
        setStudents((prev) =>
          prev.map((s) => (s.id === activeDrawerStudent.id ? { ...s, ...data.student } : s))
        );
        invalidateClientNavCache('students_');
        closeDrawer();
      } else {
        showToast(data.error || 'Failed to save student details', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Error updating student record', 'error');
    } finally {
      setIsSavingDrawer(false);
    }
  };

  // Re-dispatch Credentials Email from Drawer
  const handleResendCredentials = async () => {
    if (!activeDrawerStudent) return;
    try {
      setIsResendingEmail(true);
      const res = await fetch(`/api/institution/students/${activeDrawerStudent.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resend_email: true }),
      });
      const data = await res.json();
      if (data.success) {
        showToast('Credentials dispatched via Gmail', 'success');
        setStudents((prev) =>
          prev.map((s) => (s.id === activeDrawerStudent.id ? { ...s, ...data.student } : s))
        );
        setActiveDrawerStudent(data.student);
      } else {
        showToast(data.error || 'Failed to dispatch email', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Failed to dispatch email', 'error');
    } finally {
      setIsResendingEmail(false);
    }
  };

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

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Students');
    XLSX.writeFile(
      workbook,
      `Students_${onlySelected ? 'Selected_' : ''}${institution?.name?.replace(/\s+/g, '_') || 'Campus'}_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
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
          fee_status: row['Fee Status'] || row['fee_status'] || 'paid',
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

  // Distinct Classes & Sections for Filters (live DB classes + enrolled students)
  const uniqueClasses = useMemo(() => {
    return Array.from(
      new Set([
        ...canonicalClasses.map((c) => c.class_grade),
        ...students.map((s) => s.class_grade),
      ].filter(Boolean))
    ).sort();
  }, [canonicalClasses, students]);

  const uniqueSections = useMemo(() => {
    return Array.from(
      new Set([
        ...canonicalClasses.map((c) => c.section),
        ...students.map((s) => s.section),
      ].filter(Boolean))
    ).sort();
  }, [canonicalClasses, students]);

  // Clean, Student-Focused Filtering (No fee tabs)
  const filteredStudents = useMemo(() => {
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
      if (classFilter !== 'All' && stu.class_grade !== classFilter) return false;
      if (sectionFilter !== 'All' && stu.section !== sectionFilter) return false;
      if (genderFilter !== 'All' && stu.gender?.toLowerCase() !== genderFilter.toLowerCase()) return false;
      if (statusFilter !== 'All' && stu.status?.toLowerCase() !== statusFilter.toLowerCase()) return false;

      return true;
    });
  }, [students, search, classFilter, sectionFilter, genderFilter, statusFilter]);

  const allFilteredIds = useMemo(() => filteredStudents.map((s) => s.id), [filteredStudents]);
  const isAllSelected = filteredStudents.length > 0 && selectedIds.size === filteredStudents.length;

  return (
    <div className="space-y-4 pb-24">
      {/* 1. Header & Actions Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200/80">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 mb-1">
            <span>Students</span>
            <span className="text-slate-300">/</span>
            <span className="text-[#185adb] font-bold">Roster &amp; Directory</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <span>Students</span>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-[#185adb] border border-blue-200/80">
              {students.length} Total Enrolled
            </span>
          </h1>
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

      {/* 2. Key Administrative Stats Strip (Scrolls naturally above table) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Card 1: Total Enrolled */}
        <div className="bg-gradient-to-br from-blue-50/60 via-white to-white rounded-xl p-3.5 border border-blue-200/80 hover:border-blue-300 transition-all shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase rounded-md bg-blue-100/70 text-blue-700 border border-blue-200/70">
              ENROLLED
            </span>
            <div className="w-7 h-7 rounded-lg bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center">
              <Building2 className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-2.5">
            <span className="text-2xl font-bold text-slate-900 block leading-tight">{stats.totalStudents}</span>
            <span className="text-[11px] text-slate-500 block mt-0.5">
              {stats.boysCount} Boys • {stats.girlsCount} Girls
            </span>
          </div>
        </div>

        {/* Card 2: Fee Status */}
        <div className="bg-gradient-to-br from-emerald-50/60 via-white to-white rounded-xl p-3.5 border border-emerald-200/80 hover:border-emerald-300 transition-all shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase rounded-md bg-emerald-100/70 text-emerald-700 border border-emerald-200/70">
              FEES
            </span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center">
              <CreditCard className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-2.5">
            <span className="text-2xl font-bold text-emerald-600 block leading-tight">
              {stats.totalStudents > 0 ? `${Math.round((stats.feePaidCount / stats.totalStudents) * 100)}%` : '0%'}
            </span>
            <span className="text-[11px] text-slate-500 block mt-0.5">
              {stats.feePaidCount} Paid • {stats.feeDueCount} Dues Pending
            </span>
          </div>
        </div>

        {/* Card 3: Attendance Average */}
        <div className="bg-gradient-to-br from-teal-50/60 via-white to-white rounded-xl p-3.5 border border-teal-200/80 hover:border-teal-300 transition-all shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase rounded-md bg-teal-100/70 text-teal-700 border border-teal-200/70">
              ATTENDANCE
            </span>
            <div className="w-7 h-7 rounded-lg bg-teal-50 border border-teal-100 text-teal-600 flex items-center justify-center">
              <UserCheck className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-2.5">
            <span className="text-2xl font-bold text-teal-600 block leading-tight">{stats.avgAttendance}</span>
            <span className="text-[11px] text-teal-700 font-medium block mt-0.5">Verified biometric average</span>
          </div>
        </div>

        {/* Card 4: Discipline & Grievances */}
        <div className="bg-gradient-to-br from-amber-50/60 via-white to-white rounded-xl p-3.5 border border-amber-200/80 hover:border-amber-300 transition-all shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase rounded-md bg-amber-100/70 text-amber-700 border border-amber-200/70">
              DISCIPLINE
            </span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center">
              <ShieldAlert className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-2.5">
            <span className="text-2xl font-bold text-amber-600 block leading-tight">{stats.totalGrievances}</span>
            <span className="text-[11px] text-slate-500 block mt-0.5">
              {stats.openGrievances} cases under administrative review
            </span>
          </div>
        </div>
      </div>

      {/* 3. Search & Student Directory Filter Bar (Strictly Student-Focused - No Paid/Due pills) */}
      <div className="bg-white rounded-xl p-2.5 border border-slate-200/90 shadow-2xs flex flex-wrap items-center justify-between gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by student name, ID, class, phone, or parent..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg placeholder:text-slate-400 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-medium"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap text-xs">
          {/* Class Filter */}
          <div className="flex items-center gap-1">
            <span className="text-slate-400 font-semibold text-[11px]">Class:</span>
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-800 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="All">All Classes</option>
              {uniqueClasses.map((cls) => (
                <option key={cls} value={cls}>{cls}</option>
              ))}
            </select>
          </div>

          {/* Section Filter */}
          <div className="flex items-center gap-1">
            <span className="text-slate-400 font-semibold text-[11px]">Sec:</span>
            <select
              value={sectionFilter}
              onChange={(e) => setSectionFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-800 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="All">All</option>
              {uniqueSections.map((sec) => (
                <option key={sec} value={sec}>Sec {sec}</option>
              ))}
            </select>
          </div>

          {/* Gender Filter */}
          <div className="flex items-center gap-1">
            <span className="text-slate-400 font-semibold text-[11px]">Gender:</span>
            <select
              value={genderFilter}
              onChange={(e) => setGenderFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-800 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="All">All</option>
              <option value="Male">Boys</option>
              <option value="Female">Girls</option>
            </select>
          </div>

          {/* Status Filter */}
          <div className="flex items-center gap-1">
            <span className="text-slate-400 font-semibold text-[11px]">Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-800 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="All">All</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>

          {(search || classFilter !== 'All' || sectionFilter !== 'All' || genderFilter !== 'All' || statusFilter !== 'All') && (
            <button
              onClick={() => {
                setSearch('');
                setClassFilter('All');
                setSectionFilter('All');
                setGenderFilter('All');
                setStatusFilter('All');
              }}
              className="text-xs text-rose-600 hover:text-rose-700 font-semibold px-2 py-1 hover:bg-rose-50 rounded-lg transition-colors"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* 4. Excel-Style Institutional Student Directory Table with Vertical Grid Lines */}
      <div className="bg-white rounded-xl border border-slate-300 shadow-xs overflow-hidden">
        <div className="overflow-x-auto max-h-[70vh] overflow-y-auto relative">
          <table className="w-full text-left text-xs border-collapse">
            {/* Sticky Table Header */}
            <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700 font-bold uppercase tracking-wider text-[10.5px] border-b border-slate-300 shadow-2xs select-none">
              <tr>
                {/* 1. Selection Checkbox */}
                <th className="py-2 px-2.5 w-10 text-center border-r border-slate-200 bg-slate-100">
                  <input
                    type="checkbox"
                    checked={isAllSelected}
                    onChange={() => handleSelectAll(allFilteredIds)}
                    className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer align-middle"
                    title={isAllSelected ? 'Deselect All' : 'Select All'}
                  />
                </th>

                {/* 2. # Index */}
                <th className="py-2 px-2.5 w-10 text-center border-r border-slate-200">#</th>

                {/* 3. Reg ID */}
                <th className="py-2 px-2.5 w-[110px] border-r border-slate-200">Reg ID</th>

                {/* 4. Student Name */}
                <th className="py-2 px-3 min-w-[170px] border-r border-slate-200">Student Name</th>

                {/* 5. Class & Sec */}
                <th className="py-2 px-2.5 w-[100px] border-r border-slate-200">Class &amp; Sec</th>

                {/* 6. Roll No */}
                <th className="py-2 px-2 w-[55px] text-center border-r border-slate-200">Roll</th>

                {/* 7. Parent Contact */}
                <th className="py-2 px-3 min-w-[170px] border-r border-slate-200">Parent Contact</th>

                {/* 8. Student Personal Gmail */}
                <th className="py-2 px-3 min-w-[190px] border-r border-slate-200">Login &amp; Personal Gmail</th>

                {/* 9. Attendance */}
                <th className="py-2 px-2.5 w-[95px] text-center border-r border-slate-200">Attendance</th>

                {/* 10. Fee Status */}
                <th className="py-2 px-2.5 w-[105px] border-r border-slate-200">Fee Status</th>

                {/* 11. Quick Operations Multi-Screen Icons */}
                <th className="py-2 px-3 text-center min-w-[160px] bg-slate-100">
                  Quick Actions (Multi-Screen)
                </th>
              </tr>
            </thead>

            {/* Table Body with Vertical Grid Lines */}
            <tbody className="divide-y divide-slate-200/90 font-normal">
              {loading ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={`stu-skel-${idx}`} className="animate-pulse">
                    <td className="py-2 px-2.5 text-center border-r border-slate-200"><div className="h-4 w-4 bg-slate-100 rounded mx-auto" /></td>
                    <td className="py-2 px-2.5 text-center border-r border-slate-200"><div className="h-4 w-4 bg-slate-100 rounded mx-auto" /></td>
                    <td className="py-2 px-2.5 border-r border-slate-200"><div className="h-4 w-20 bg-slate-100 rounded" /></td>
                    <td className="py-2 px-3 border-r border-slate-200"><div className="h-4 w-28 bg-slate-100 rounded" /></td>
                    <td className="py-2 px-2.5 border-r border-slate-200"><div className="h-4 w-16 bg-slate-100 rounded" /></td>
                    <td className="py-2 px-2 border-r border-slate-200"><div className="h-4 w-6 bg-slate-100 rounded mx-auto" /></td>
                    <td className="py-2 px-3 border-r border-slate-200"><div className="h-4 w-28 bg-slate-100 rounded" /></td>
                    <td className="py-2 px-3 border-r border-slate-200"><div className="h-4 w-32 bg-slate-100 rounded" /></td>
                    <td className="py-2 px-2.5 border-r border-slate-200"><div className="h-4 w-12 bg-slate-100 rounded mx-auto" /></td>
                    <td className="py-2 px-2.5 border-r border-slate-200"><div className="h-4 w-16 bg-slate-100 rounded" /></td>
                    <td className="py-2 px-3 text-center"><div className="h-5 w-24 bg-slate-100 rounded mx-auto" /></td>
                  </tr>
                ))
              ) : filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-slate-400">
                    <div className="max-w-sm mx-auto space-y-2.5">
                      <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
                        <User className="w-5 h-5" />
                      </div>
                      <h4 className="text-xs font-semibold text-slate-800">No Enrolled Students Found</h4>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        No student matches the search query or active filter criteria.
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
                  const isSelected = selectedIds.has(stu.id);

                  return (
                    <tr 
                      key={stu.id} 
                      className={cn(
                        'hover:bg-sky-50/50 transition-colors text-xs items-center border-b border-slate-200',
                        isSelected && 'bg-blue-50/70'
                      )}
                    >
                      {/* 1. Selection Checkbox */}
                      <td className="py-2 px-2.5 text-center border-r border-slate-200">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={(e) => handleToggleSelect(stu.id, e as any)}
                          onClick={(e) => e.stopPropagation()}
                          className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer align-middle"
                        />
                      </td>

                      {/* 2. # Index */}
                      <td className="py-2 px-2.5 text-center font-mono text-[11px] text-slate-400 font-medium border-r border-slate-200">
                        {idx + 1}
                      </td>

                      {/* 3. Registration ID */}
                      <td className="py-2 px-2.5 font-mono font-bold text-[#185adb] text-[11px] whitespace-nowrap border-r border-slate-200">
                        <Link
                          href={`/institution/students/${stu.id}`}
                          className="px-1.5 py-0.5 rounded bg-sky-50 hover:bg-sky-100 text-[#185adb] border border-sky-200/80 inline-block transition-colors"
                          title="Open Student Profile"
                        >
                          {stu.student_code}
                        </Link>
                      </td>

                      {/* 4. Student Name */}
                      <td className="py-2 px-3 whitespace-nowrap border-r border-slate-200">
                        <Link
                          href={`/institution/students/${stu.id}`}
                          className="flex items-center gap-2 group/name"
                          title="Open Student Profile"
                        >
                          <div className="w-5.5 h-5.5 rounded-md bg-blue-600 text-white font-bold text-[10px] flex items-center justify-center shrink-0 shadow-3xs group-hover/name:bg-blue-700 transition-colors">
                            {stu.full_name?.charAt(0) || 'S'}
                          </div>
                          <span className="font-semibold text-slate-900 text-xs group-hover/name:text-[#185adb] transition-colors truncate max-w-[140px]">
                            {stu.full_name}
                          </span>
                          <span className="text-[10px] text-slate-400 font-medium">({stu.gender?.[0] || 'M'})</span>
                        </Link>
                      </td>

                      {/* 5. Class & Section */}
                      <td className="py-2 px-2.5 whitespace-nowrap border-r border-slate-200">
                        <button
                          onClick={() => openDrawer(stu, 'academics')}
                          className="px-2 py-0.5 rounded bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 font-semibold text-[11px] border border-slate-200 hover:border-blue-300 transition-colors"
                          title="Click to change Class/Section"
                        >
                          {stu.class_grade} - {stu.section}
                        </button>
                      </td>

                      {/* 6. Roll No */}
                      <td className="py-2 px-2 text-center font-mono text-xs text-slate-600 border-r border-slate-200">
                        {stu.roll_number || '—'}
                      </td>

                      {/* 7. Parent Contact */}
                      <td className="py-2 px-3 text-xs text-slate-700 truncate max-w-[170px] border-r border-slate-200" title={`${stu.parent_name}: ${stu.parent_phone}`}>
                        <span className="font-semibold text-slate-900 block truncate">{stu.parent_name}</span>
                        <span className="text-slate-400 font-mono text-[11px] block mt-0.5">{stu.parent_phone}</span>
                      </td>

                      {/* 8. Login Username & Personal Gmail */}
                      <td className="py-2 px-3 text-xs border-r border-slate-200">
                        <span className="font-mono font-semibold text-[#185adb] block text-[11px] truncate max-w-[185px]">
                          {stu.account_access?.login_username || stu.student_code}
                        </span>
                        <span className="text-slate-600 flex items-center gap-1 text-[11px] font-medium truncate max-w-[185px] mt-0.5" title={stu.student_email || stu.parent_email || ''}>
                          <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="truncate">{stu.student_email || stu.parent_email || 'No email provided'}</span>
                        </span>
                      </td>

                      {/* 9. Attendance */}
                      <td className="py-2 px-2.5 text-center whitespace-nowrap border-r border-slate-200">
                        <span className="inline-flex items-center gap-1 font-mono font-semibold text-xs text-slate-800">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          {stu.attendance_percentage}%
                        </span>
                      </td>

                      {/* 10. Fee Status */}
                      <td className="py-2 px-2.5 whitespace-nowrap border-r border-slate-200">
                        <button
                          onClick={() => openDrawer(stu, 'finance')}
                          className="text-left w-full cursor-pointer group/fee"
                          title="Click to manage Fee Ledger"
                        >
                          {stu.fee_status === 'paid' ? (
                            <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-700 bg-emerald-50 group-hover/fee:bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-200 transition-colors">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              Paid
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-rose-700 bg-rose-50 group-hover/fee:bg-rose-100 px-2 py-0.5 rounded-full border border-rose-200 transition-colors">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                              Due ₹{(stu.fee_amount_due || 0).toLocaleString('en-IN')}
                            </span>
                          )}
                        </button>
                      </td>

                      {/* 11. Quick Operations Multi-Screen Action Icons */}
                      <td className="py-2 px-3 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1 bg-slate-50 p-1 rounded-lg border border-slate-200/90">
                          {/* Quick Icon 1: Finance / Fee Setting */}
                          <button
                            onClick={() => openDrawer(stu, 'finance')}
                            className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors"
                            title="Finance: Set Fees & Record Payments"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                          </button>

                          {/* Quick Icon 2: Class & Roll Academic Shift */}
                          <button
                            onClick={() => openDrawer(stu, 'academics')}
                            className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-md transition-colors"
                            title="Academics: Shift Class, Section & Roll"
                          >
                            <GraduationCap className="w-3.5 h-3.5" />
                          </button>

                          {/* Quick Icon 3: Student Bio Dossier */}
                          <button
                            onClick={() => openDrawer(stu, 'dossier')}
                            className="p-1.5 text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 rounded-md transition-colors"
                            title="Dossier: Personal Bio & Parent Contacts"
                          >
                            <FileText className="w-3.5 h-3.5" />
                          </button>

                          {/* Quick Icon 4: Account Credentials & Gmail */}
                          <button
                            onClick={() => openDrawer(stu, 'credentials')}
                            className="p-1.5 text-slate-500 hover:text-amber-700 hover:bg-amber-50 rounded-md transition-colors"
                            title="Credentials: Passwords & Gmail Dispatch"
                          >
                            <Key className="w-3.5 h-3.5" />
                          </button>

                          {/* Quick Icon 5: Full View Dossier Link */}
                          <Link
                            href={`/institution/students/${stu.id}`}
                            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-slate-200/60 rounded-md transition-colors"
                            title="Open Full Detailed Profile Screen"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Excel-Style Table Status Footer (Clean - No PostgreSQL sync badges) */}
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-300 flex flex-wrap items-center justify-between text-xs text-slate-600 font-mono">
          <div className="flex items-center gap-2">
            <span>Showing {filteredStudents.length} of {students.length} students</span>
            {selectedIds.size > 0 && (
              <span className="font-bold text-blue-700 bg-blue-100/70 px-2 py-0.5 rounded-md">
                • {selectedIds.size} student{selectedIds.size > 1 ? 's' : ''} selected
              </span>
            )}
          </div>
          <div className="text-[11px] text-slate-500">
            Click any row icon to open multi-screen drawer
          </div>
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
                <label className="block text-slate-600 font-semibold mb-1">Target Class</label>
                <select
                  value={bulkClassGrade}
                  onChange={(e) => setBulkClassGrade(e.target.value)}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold"
                >
                  <option value="">Select Class</option>
                  {uniqueClasses.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Target Section</label>
                <select
                  value={bulkSection}
                  onChange={(e) => setBulkSection(e.target.value)}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold"
                >
                  <option value="">Select Section</option>
                  {uniqueSections.map((s) => (
                    <option key={s} value={s}>Section {s}</option>
                  ))}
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
                onClick={() => handleExecuteBulkAction('bulk_class_change', { class_grade: bulkClassGrade, section: bulkSection })}
                className="px-4 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs"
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
      {/* 7. MULTI-SCREEN QUICK ACTION DRAWER (NOT A WINDOWED MODAL)*/}
      {/* ========================================================= */}
      {activeDrawerStudent && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          {/* Backdrop */}
          <div 
            onClick={closeDrawer} 
            className="fixed inset-0 bg-slate-900/30 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
          />

          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-xl bg-white shadow-2xl border-l border-slate-200 flex flex-col animate-in slide-in-from-right duration-200">
              {/* Drawer Header */}
              <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-600 text-white font-bold text-base flex items-center justify-center shrink-0 shadow-sm">
                    {activeDrawerStudent.full_name?.charAt(0) || 'S'}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-bold text-slate-900 leading-tight">
                        {activeDrawerStudent.full_name}
                      </h2>
                      <span className="font-mono text-[11px] font-bold text-[#185adb] bg-sky-50 border border-sky-200 px-1.5 py-0.5 rounded">
                        {activeDrawerStudent.student_code}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {activeDrawerStudent.class_grade ? `${activeDrawerStudent.class_grade}-${activeDrawerStudent.section} • Roll #${activeDrawerStudent.roll_number || '—'}` : 'Unassigned'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <Link
                    href={`/institution/students/${activeDrawerStudent.id}`}
                    className="p-2 text-slate-500 hover:text-blue-600 hover:bg-slate-100 rounded-lg transition-colors"
                    title="Open Full Profile Page"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </Link>
                  <button
                    onClick={closeDrawer}
                    className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Multi-Screen Navigation Tabs */}
              <div className="flex items-center border-b border-slate-200 px-4 bg-white shrink-0 overflow-x-auto">
                <button
                  onClick={() => setDrawerTab('finance')}
                  className={cn(
                    'px-3.5 py-2.5 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-colors whitespace-nowrap',
                    drawerTab === 'finance'
                      ? 'border-emerald-600 text-emerald-700 bg-emerald-50/30'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                  )}
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>Finance &amp; Fees</span>
                </button>

                <button
                  onClick={() => setDrawerTab('academics')}
                  className={cn(
                    'px-3.5 py-2.5 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-colors whitespace-nowrap',
                    drawerTab === 'academics'
                      ? 'border-blue-600 text-blue-700 bg-blue-50/30'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                  )}
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>Class &amp; Roll</span>
                </button>

                <button
                  onClick={() => setDrawerTab('dossier')}
                  className={cn(
                    'px-3.5 py-2.5 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-colors whitespace-nowrap',
                    drawerTab === 'dossier'
                      ? 'border-indigo-600 text-indigo-700 bg-indigo-50/30'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                  )}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Student Bio Dossier</span>
                </button>

                <button
                  onClick={() => setDrawerTab('credentials')}
                  className={cn(
                    'px-3.5 py-2.5 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-colors whitespace-nowrap',
                    drawerTab === 'credentials'
                      ? 'border-amber-600 text-amber-700 bg-amber-50/30'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                  )}
                >
                  <Key className="w-3.5 h-3.5" />
                  <span>Credentials &amp; Gmail</span>
                </button>
              </div>

              {/* Drawer Content Body */}
              <div className="flex-1 overflow-y-auto p-5 space-y-5">
                {/* 1. SCREEN: FINANCE & FEES */}
                {drawerTab === 'finance' && (
                  <div className="space-y-4">
                    <div className="p-3.5 rounded-xl bg-gradient-to-br from-emerald-50/80 to-teal-50/40 border border-emerald-200/80 flex items-center justify-between">
                      <div>
                        <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider block">
                          Current Fee Status
                        </span>
                        <div className="flex items-center gap-2 mt-1">
                          <span className={cn(
                            'px-2 py-0.5 rounded-full text-xs font-bold',
                            drawerForm.fee_status === 'paid' ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                          )}>
                            {drawerForm.fee_status === 'paid' ? 'Paid (Cleared)' : 'Outstanding Due'}
                          </span>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="text-[11px] text-slate-500 block">Total Due Balance</span>
                        <span className="text-xl font-bold font-mono text-rose-600">
                          ₹{drawerForm.fee_amount_due.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block text-slate-700 font-semibold mb-1">Fee Status</label>
                        <select
                          value={drawerForm.fee_status}
                          onChange={(e) => setDrawerForm((prev) => ({ ...prev, fee_status: e.target.value }))}
                          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold"
                        >
                          <option value="paid">Paid</option>
                          <option value="due">Due</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-slate-700 font-semibold mb-1">Outstanding Due (₹)</label>
                        <input
                          type="number"
                          value={drawerForm.fee_amount_due}
                          onChange={(e) => setDrawerForm((prev) => ({ ...prev, fee_amount_due: parseFloat(e.target.value) || 0 }))}
                          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold font-mono"
                        />
                      </div>
                    </div>

                    {/* Quick Payment Collection Form */}
                    <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3">
                      <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <CreditCard className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Record Offline / Cash / UPI Payment</span>
                      </h4>

                      <div className="grid grid-cols-3 gap-2 text-xs">
                        <div>
                          <label className="block text-slate-500 text-[11px] font-medium mb-1">Amount (₹)</label>
                          <input
                            type="number"
                            value={drawerForm.recordPaymentAmount}
                            onChange={(e) => setDrawerForm((prev) => ({ ...prev, recordPaymentAmount: e.target.value }))}
                            placeholder="e.g. 5000"
                            className="w-full p-2 bg-white border border-slate-200 rounded-lg text-slate-800 font-mono font-semibold"
                          />
                        </div>

                        <div>
                          <label className="block text-slate-500 text-[11px] font-medium mb-1">Payment Mode</label>
                          <select
                            value={drawerForm.recordPaymentMode}
                            onChange={(e) => setDrawerForm((prev) => ({ ...prev, recordPaymentMode: e.target.value }))}
                            className="w-full p-2 bg-white border border-slate-200 rounded-lg text-slate-800 font-semibold"
                          >
                            <option value="UPI">UPI / QR</option>
                            <option value="Cash">Cash</option>
                            <option value="Bank Transfer">Bank Transfer</option>
                            <option value="Cheque">Cheque</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-slate-500 text-[11px] font-medium mb-1">Receipt Ref #</label>
                          <input
                            type="text"
                            value={drawerForm.recordPaymentReceipt}
                            onChange={(e) => setDrawerForm((prev) => ({ ...prev, recordPaymentReceipt: e.target.value }))}
                            className="w-full p-2 bg-white border border-slate-200 rounded-lg text-slate-800 font-mono"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Past Receipts History */}
                    <div>
                      <h4 className="text-xs font-bold text-slate-800 mb-2">Payment History Ledger</h4>
                      {(!activeDrawerStudent.fee_history || activeDrawerStudent.fee_history.length === 0) ? (
                        <p className="text-xs text-slate-400 p-3 bg-slate-50 rounded-lg text-center">
                          No previous fee receipts logged for this student.
                        </p>
                      ) : (
                        <div className="border border-slate-200 rounded-lg overflow-hidden text-xs">
                          <table className="w-full text-left">
                            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] font-semibold">
                              <tr>
                                <th className="p-2">Receipt #</th>
                                <th className="p-2">Amount</th>
                                <th className="p-2">Mode</th>
                                <th className="p-2">Date</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {activeDrawerStudent.fee_history.map((rec: any, i: number) => (
                                <tr key={i} className="hover:bg-slate-50">
                                  <td className="p-2 font-mono font-medium text-slate-700">{rec.receipt_number || 'N/A'}</td>
                                  <td className="p-2 font-mono font-bold text-emerald-600">₹{(rec.amount || 0).toLocaleString('en-IN')}</td>
                                  <td className="p-2">{rec.mode || 'Cash'}</td>
                                  <td className="p-2 text-slate-400 text-[11px]">{rec.recorded_at ? new Date(rec.recorded_at).toLocaleDateString() : 'Recent'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* 2. SCREEN: CLASS & ACADEMICS */}
                {drawerTab === 'academics' && (
                  <div className="space-y-4 text-xs">
                    <div className="p-3 bg-blue-50/70 border border-blue-200/80 rounded-xl text-blue-900 flex items-center gap-2">
                      <GraduationCap className="w-4 h-4 text-blue-600 shrink-0" />
                      <span>Quickly shift class, section, roll number or academic house assignment.</span>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-slate-700 font-semibold mb-1">Class / Grade</label>
                        <select
                          value={drawerForm.class_grade}
                          onChange={(e) => setDrawerForm((prev) => ({ ...prev, class_grade: e.target.value }))}
                          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold"
                        >
                          <option value="">Unassigned</option>
                          {uniqueClasses.map((c) => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-slate-700 font-semibold mb-1">Section</label>
                        <select
                          value={drawerForm.section}
                          onChange={(e) => setDrawerForm((prev) => ({ ...prev, section: e.target.value }))}
                          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold"
                        >
                          <option value="">Unassigned</option>
                          {uniqueSections.map((s) => (
                            <option key={s} value={s}>Section {s}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-slate-700 font-semibold mb-1">Roll Number</label>
                        <input
                          type="text"
                          value={drawerForm.roll_number}
                          onChange={(e) => setDrawerForm((prev) => ({ ...prev, roll_number: e.target.value }))}
                          placeholder="e.g. 14"
                          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-mono font-semibold"
                        />
                      </div>

                      <div>
                        <label className="block text-slate-700 font-semibold mb-1">House / Cohort</label>
                        <select
                          value={drawerForm.house}
                          onChange={(e) => setDrawerForm((prev) => ({ ...prev, house: e.target.value }))}
                          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold"
                        >
                          <option value="None">None</option>
                          <option value="Red Phoenix">Red Phoenix</option>
                          <option value="Blue Neptune">Blue Neptune</option>
                          <option value="Green Pegasus">Green Pegasus</option>
                          <option value="Yellow Apollo">Yellow Apollo</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-slate-700 font-semibold mb-1">Enrollment Status</label>
                      <select
                        value={drawerForm.status}
                        onChange={(e) => setDrawerForm((prev) => ({ ...prev, status: e.target.value }))}
                        className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold"
                      >
                        <option value="active">Active (Enrolled)</option>
                        <option value="inactive">Inactive / On Leave</option>
                        <option value="transferred">Transferred</option>
                        <option value="alumni">Alumni / Graduated</option>
                      </select>
                    </div>
                  </div>
                )}

                {/* 3. SCREEN: STUDENT DOSSIER */}
                {drawerTab === 'dossier' && (
                  <div className="space-y-4 text-xs">
                    <div>
                      <label className="block text-slate-700 font-semibold mb-1">Full Name (Locked)</label>
                      <input
                        type="text"
                        readOnly
                        value={drawerForm.full_name}
                        className="w-full p-2 bg-slate-100 border border-slate-200 rounded-lg text-slate-600 font-semibold cursor-not-allowed"
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-slate-700 font-semibold mb-1">Gender</label>
                        <select
                          value={drawerForm.gender}
                          onChange={(e) => setDrawerForm((prev) => ({ ...prev, gender: e.target.value }))}
                          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold"
                        >
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-slate-700 font-semibold mb-1">Date of Birth</label>
                        <input
                          type="date"
                          value={drawerForm.dob}
                          onChange={(e) => setDrawerForm((prev) => ({ ...prev, dob: e.target.value }))}
                          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-slate-700 font-semibold mb-1">Blood Group</label>
                        <select
                          value={drawerForm.blood_group}
                          onChange={(e) => setDrawerForm((prev) => ({ ...prev, blood_group: e.target.value }))}
                          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold"
                        >
                          {['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'].map((b) => (
                            <option key={b} value={b}>{b}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="border-t border-slate-200 pt-3 space-y-3">
                      <h4 className="font-bold text-slate-800">Parent / Guardian Contacts</h4>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-slate-500 font-medium mb-1">Guardian Name (Locked)</label>
                          <input
                            type="text"
                            readOnly
                            value={drawerForm.parent_name}
                            className="w-full p-2 bg-slate-100 border border-slate-200 rounded-lg text-slate-600 cursor-not-allowed"
                          />
                        </div>

                        <div>
                          <label className="block text-slate-500 font-medium mb-1">Parent Phone (Locked)</label>
                          <input
                            type="text"
                            readOnly
                            value={drawerForm.parent_phone}
                            className="w-full p-2 bg-slate-100 border border-slate-200 rounded-lg text-slate-600 font-mono cursor-not-allowed"
                          />
                        </div>

                        <div>
                          <label className="block text-slate-500 font-medium mb-1">Student Email (Locked)</label>
                          <input
                            type="email"
                            readOnly
                            value={drawerForm.student_email || drawerForm.parent_email}
                            className="w-full p-2 bg-slate-100 border border-slate-200 rounded-lg text-slate-600 font-mono cursor-not-allowed"
                          />
                        </div>

                        <div>
                          <label className="block text-slate-500 font-medium mb-1">Emergency Phone</label>
                          <input
                            type="text"
                            value={drawerForm.emergency_contact}
                            onChange={(e) => setDrawerForm((prev) => ({ ...prev, emergency_contact: e.target.value }))}
                            className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-mono"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-slate-500 font-medium mb-1">Residential Address</label>
                        <textarea
                          rows={2}
                          value={drawerForm.address}
                          onChange={(e) => setDrawerForm((prev) => ({ ...prev, address: e.target.value }))}
                          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 resize-none"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* 4. SCREEN: CREDENTIALS & GMAIL */}
                {drawerTab === 'credentials' && (
                  <div className="space-y-4 text-xs">
                    <div className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-xl text-amber-900 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Key className="w-4 h-4 text-amber-600 shrink-0" />
                        <div>
                          <span className="font-bold block">Alpha Portal Access Passkeys</span>
                          <span className="text-[11px] text-amber-700">Account login credentials for the student portal</span>
                        </div>
                      </div>
                      <span className={cn(
                        'px-2 py-0.5 rounded-full text-[10.5px] font-bold uppercase',
                        activeDrawerStudent.account_access?.email_dispatched
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-amber-100 text-amber-800 border border-amber-200'
                      )}>
                        {activeDrawerStudent.account_access?.email_dispatched ? 'Gmail Delivered' : 'Pending Dispatch'}
                      </span>
                    </div>

                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                          Generated Login Username
                        </span>
                        <div className="flex items-center justify-between mt-1">
                          <span className="font-mono font-bold text-sm text-[#185adb]">
                            {activeDrawerStudent.account_access?.login_username || activeDrawerStudent.student_code}
                          </span>
                          <button
                            onClick={() =>
                              copyToClipboard(
                                activeDrawerStudent.account_access?.login_username || activeDrawerStudent.student_code,
                                'username'
                              )
                            }
                            className="p-1 text-slate-400 hover:text-blue-600 rounded"
                          >
                            {copiedField === 'username' ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <div className="border-t border-slate-200 pt-2.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                          Temporary Passkey
                        </span>
                        <div className="flex items-center justify-between mt-1">
                          <span className="font-mono font-bold text-sm text-slate-800 tracking-wider">
                            {activeDrawerStudent.account_access?.temporary_password || '******** (Encrypted)'}
                          </span>
                          {activeDrawerStudent.account_access?.temporary_password && (
                            <button
                              onClick={() => copyToClipboard(activeDrawerStudent.account_access?.temporary_password, 'password')}
                              className="p-1 text-slate-400 hover:text-blue-600 rounded"
                            >
                              {copiedField === 'password' ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="border-t border-slate-200 pt-2.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                          Target Delivery Email (Student / Parent Gmail)
                        </span>
                        <span className="font-mono font-semibold text-slate-700 block mt-1">
                          {activeDrawerStudent.student_email || activeDrawerStudent.parent_email || 'No email registered'}
                        </span>
                      </div>
                    </div>

                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                      <div className="text-slate-600">
                        <span className="font-bold block">One-Click Gmail Dispatch</span>
                        <span className="text-[11px] text-slate-400">Sends branded credential letter directly to their Gmail</span>
                      </div>
                      <button
                        disabled={isResendingEmail}
                        onClick={handleResendCredentials}
                        className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>{isResendingEmail ? 'Sending...' : 'Send Gmail'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Drawer Footer with Save Button */}
              <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
                <button
                  type="button"
                  onClick={closeDrawer}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/60 rounded-xl transition-colors"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  disabled={isSavingDrawer}
                  onClick={handleSaveDrawer}
                  className="px-5 py-2 text-xs font-bold text-white bg-[#185adb] hover:bg-[#1344a8] rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSavingDrawer ? 'Saving Changes...' : 'Save & Apply'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* 8. BULK EXCEL / CSV UPLOAD MODAL                         */}
      {/* ========================================================= */}
      {isBulkUploadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Bulk Student Import via Excel / CSV</h3>
                  <p className="text-xs text-slate-500">Ingest entire class cohorts directly into institutional database</p>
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
                  Supported formats: .xlsx, .xls, .csv
                </p>
                <div className="mt-3">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold">
                    Browse File
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Need the standard column layout? Download our pre-formatted template.</span>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="text-xs font-bold text-blue-600 hover:text-blue-800 underline shrink-0"
                >
                  Download Template
                </button>
              </div>

              {bulkError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{bulkError}</span>
                </div>
              )}

              {bulkSuccessMsg && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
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

            <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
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
    </div>
  );
}
