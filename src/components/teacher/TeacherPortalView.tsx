'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  LayoutDashboard,
  Calendar,
  Clock,
  CheckSquare,
  FileEdit,
  Award,
  BarChart2,
  FolderOpen,
  FileText,
  Users2,
  CalendarDays,
  CreditCard,
  User,
  Megaphone,
  MessageSquare,
  Settings,
  Search,
  Bell,
  ChevronDown,
  ChevronRight,
  Users,
  GraduationCap,
  CalendarCheck,
  Zap,
  CheckCircle2,
  Building2,
  ExternalLink,
  Utensils,
  Play,
  Check,
  Download,
  Loader2,
  ArrowLeftRight,
  Send,
  Plus,
  Phone,
  Mail,
  Shield,
  ShieldCheck,
  Layers,
  Sparkles,
  BookOpen,
  CheckCheck,
  LogOut,
  KeyRound,
  Eye,
  EyeOff,
  AlertCircle,
  Save,
  MapPin,
  HardDrive,
  RefreshCw,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { performSecureLogout } from '@/lib/logout';

import { TeacherAssignmentsView } from '@/components/teacher/TeacherAssignmentsView';
import {
  TeacherLeaveAndPayslipTabs,
  TeacherCampusAndCommsTabs,
} from '@/components/teacher/TeacherSecondaryTabs';
import { TeacherProfileTab } from '@/components/teacher/TeacherProfileTab';
import { TeacherDashboardTab } from '@/components/teacher/TeacherDashboardTab';
import { TeacherAttendanceTab } from '@/components/teacher/TeacherAttendanceTab';
import { TeacherAcademicAndStudentsTabs } from '@/components/teacher/TeacherAcademicAndStudentsTabs';

interface TeacherEntity {
  id: string;
  staff_code: string;
  full_name: string;
  email: string;
  phone: string;
  designation: string;
  department: string;
  staff_type: string;
  monthly_salary: string;
  personal_details?: any;
  academic_duties?: any;
  attendance_stats?: any;
  leave_details?: any;
  institution_id?: string;
}

interface ClassItem {
  id: string;
  name: string;
  grade: string;
  section: string;
  badge: string;
  roomNumber: string;
  buildingBlock: string;
  studentCount: number;
  students: any[];
}

interface ScheduleItem {
  id: string;
  day?: string;
  timeRange: string;
  subject: string;
  classTitle: string;
  room: string;
  building?: string;
  isBreak?: boolean;
  status?: 'active' | 'upcoming' | 'completed' | 'break';
}

interface PendingWorkItem {
  id: string;
  type: string;
  title: string;
  subtitle: string;
  badge: string;
  badgeColor: string;
  action: string;
}

interface UpcomingEventItem {
  id: string;
  title: string;
  subtitle: string;
  dateBadge: string;
  category: string;
  color: string;
}

function formatClassBadge(clsStr?: string): string {
  if (!clsStr) return '8-A';
  const m = clsStr.match(/(?:Class\s*)?(\d+)\s*[-—–\s]?\s*([A-Za-z])?/i);
  if (m && m[1]) {
    return m[2] ? `${m[1]}-${m[2].toUpperCase()}` : `${m[1]}`;
  }
  return clsStr.replace(/^Class\s*/i, '');
}

function formatRoomBadge(roomStr?: string): string {
  if (!roomStr) return 'R-108';
  if (/^Room\s*/i.test(roomStr)) {
    return roomStr.replace(/^Room\s*/i, 'R-');
  }
  return roomStr;
}

export default function TeacherLandingPage() {

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    await performSecureLogout('/login');
  };
  const [selectedStaffId, setSelectedStaffId] = useState<string>('');
  const [activeNav, setActiveNav] = useState('dashboard');
  const [showTeacherDropdown, setShowTeacherDropdown] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGridDay, setSelectedGridDay] = useState<string>('Tuesday');

  // Faculty Profile 360 State & Handlers
  const [facultyActiveTab, setFacultyActiveTab] = useState<'personal' | 'academic' | 'security' | 'employment'>('personal');
  const [facultyFullName, setFacultyFullName] = useState('');
  const [facultyPhone, setFacultyPhone] = useState('');
  const [facultyAltPhone, setFacultyAltPhone] = useState('');
  const [facultyEmail, setFacultyEmail] = useState('');
  const [facultyAddress, setFacultyAddress] = useState('');
  const [facultyEmergencyName, setFacultyEmergencyName] = useState('');
  const [facultyEmergencyRelation, setFacultyEmergencyRelation] = useState('');
  const [facultyEmergencyPhone, setFacultyEmergencyPhone] = useState('');
  const [facultyBloodGroup, setFacultyBloodGroup] = useState('');
  const [facultyDob, setFacultyDob] = useState('');
  const [facultyGender, setFacultyGender] = useState('');
  const [facultyLanguages, setFacultyLanguages] = useState('');
  const [facultyQualifications, setFacultyQualifications] = useState('');
  const [facultyBio, setFacultyBio] = useState('');
  const [facultyPrimarySubjects, setFacultyPrimarySubjects] = useState<string[]>([]);
  const [facultySecondarySubjects, setFacultySecondarySubjects] = useState<string[]>([]);
  const [facultyMaxPeriods, setFacultyMaxPeriods] = useState<number>(30);
  const [facultyNotes, setFacultyNotes] = useState('');
  const [isSavingFacultyProfile, setIsSavingFacultyProfile] = useState(false);
  const [facultyProfileSaved, setFacultyProfileSaved] = useState(false);
  const [facultyProfileError, setFacultyProfileError] = useState<string | null>(null);

  useEffect(() => {
    if (data?.teacher) {
      setFacultyFullName(data.teacher.full_name || '');
      setFacultyPhone(data.teacher.phone || '');
      setFacultyEmail(data.teacher.email || '');
      const pd = data.teacher.personal_details || {};
      const ad = data.teacher.academic_duties || {};
      setFacultyAltPhone(pd.alt_phone || '');
      setFacultyAddress(pd.address || '');
      setFacultyEmergencyName(pd.emergency_contact?.name || '');
      setFacultyEmergencyRelation(pd.emergency_contact?.relation || '');
      setFacultyEmergencyPhone(pd.emergency_contact?.phone || '');
      setFacultyBloodGroup(pd.blood_group || '');
      setFacultyDob(pd.dob || pd.date_of_birth || '');
      setFacultyGender(pd.gender || '');
      setFacultyLanguages(
        Array.isArray(pd.languages)
          ? pd.languages.join(', ')
          : typeof pd.languages === 'string'
          ? pd.languages
          : ''
      );
      setFacultyQualifications(pd.qualifications || '');
      setFacultyBio(pd.bio || '');
      setFacultyPrimarySubjects(
        Array.isArray(data.teacher.primary_subjects)
          ? data.teacher.primary_subjects
          : Array.isArray(ad.primary_subjects)
          ? ad.primary_subjects
          : []
      );
      setFacultySecondarySubjects(
        Array.isArray(data.teacher.secondary_subjects)
          ? data.teacher.secondary_subjects
          : Array.isArray(ad.secondary_subjects)
          ? ad.secondary_subjects
          : []
      );
      setFacultyMaxPeriods(Number(data.teacher.max_periods_per_week || ad.max_periods_per_week || 30));
      setFacultyNotes(ad.notes || '');
    }
  }, [data?.teacher]);

  const handleSaveFacultyProfile = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const currentTeacher = data?.teacher;
    if (!currentTeacher?.id) return;

    setIsSavingFacultyProfile(true);
    setFacultyProfileError(null);
    try {
      const langs = facultyLanguages
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch('/api/teacher/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: currentTeacher.id,
          full_name: facultyFullName,
          phone: facultyPhone,
          email: facultyEmail,
          primary_subjects: facultyPrimarySubjects,
          secondary_subjects: facultySecondarySubjects,
          max_periods_per_week: facultyMaxPeriods,
          notes: facultyNotes,
          personal_details: {
            dob: facultyDob || null,
            gender: facultyGender || null,
            languages: langs,
            alt_phone: facultyAltPhone,
            address: facultyAddress,
            emergency_contact: {
              name: facultyEmergencyName,
              relation: facultyEmergencyRelation,
              phone: facultyEmergencyPhone,
            },
            blood_group: facultyBloodGroup || null,
            qualifications: facultyQualifications,
            bio: facultyBio,
          },
        }),
      });
      const resJson = await res.json();
      if (resJson.success) {
        setFacultyProfileSaved(true);
        setTimeout(() => setFacultyProfileSaved(false), 2500);
        fetchDashboard(currentTeacher.id);
      } else {
        setFacultyProfileError(resJson.error || 'Failed to update faculty profile');
      }
    } catch (err: any) {
      setFacultyProfileError(err.message || 'Error communicating with profile server');
    } finally {
      setIsSavingFacultyProfile(false);
    }
  };

  // Faculty Password State & Handler
  const [currentFacultyPassword, setCurrentFacultyPassword] = useState('');
  const [newFacultyPassword, setNewFacultyPassword] = useState('');
  const [confirmFacultyPassword, setConfirmFacultyPassword] = useState('');
  const [showCurrentFacultyPass, setShowCurrentFacultyPass] = useState(false);
  const [showNewFacultyPass, setShowNewFacultyPass] = useState(false);
  const [showConfirmFacultyPass, setShowConfirmFacultyPass] = useState(false);
  const [isUpdatingFacultyPassword, setIsUpdatingFacultyPassword] = useState(false);
  const [facultyPasswordSuccess, setFacultyPasswordSuccess] = useState<string | null>(null);
  const [facultyPasswordError, setFacultyPasswordError] = useState<string | null>(null);

  const handleUpdateFacultyPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFacultyPasswordError(null);
    setFacultyPasswordSuccess(null);

    if (!currentFacultyPassword || !newFacultyPassword || !confirmFacultyPassword) {
      setFacultyPasswordError('All password fields are required.');
      return;
    }

    if (newFacultyPassword.length < 8) {
      setFacultyPasswordError('New password must be at least 8 characters long.');
      return;
    }

    if (newFacultyPassword !== confirmFacultyPassword) {
      setFacultyPasswordError('New password and confirmation do not match.');
      return;
    }

    setIsUpdatingFacultyPassword(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword: currentFacultyPassword,
          newPassword: newFacultyPassword,
          confirmPassword: confirmFacultyPassword,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setFacultyPasswordSuccess('Faculty password updated successfully! Temporary credentials cleared.');
        setCurrentFacultyPassword('');
        setNewFacultyPassword('');
        setConfirmFacultyPassword('');
        setTimeout(() => setFacultyPasswordSuccess(null), 4000);
      } else {
        setFacultyPasswordError(data.error || 'Failed to update password.');
      }
    } catch (err: any) {
      setFacultyPasswordError(err.message || 'Error communicating with security service.');
    } finally {
      setIsUpdatingFacultyPassword(false);
    }
  };

  // Attendance State
  const [selectedAttendanceClass, setSelectedAttendanceClass] = useState<string>('');
  const [attendanceDate, setAttendanceDate] = useState<string>('2026-11-20');
  const [selectedAttendancePeriod, setSelectedAttendancePeriod] = useState<string>('Full Day Morning Roll Call');
  const [attendanceRoster, setAttendanceRoster] = useState<Record<string, 'present' | 'absent' | 'late' | 'excused'>>({});
  const [attendanceSaving, setAttendanceSaving] = useState(false);
  const [attendanceSaved, setAttendanceSaved] = useState(false);

  // Assignment State
  const [showCreateAssignment, setShowCreateAssignment] = useState(false);
  const [assignmentForm, setAssignmentForm] = useState({
    title: '',
    subject: '',
    class_target: '',
    due_date: '2026-11-28',
    instructions: '',
  });
  const [assignmentCreating, setAssignmentCreating] = useState(false);
  const [assignmentCreated, setAssignmentCreated] = useState(false);

  // Leave State
  const [leaveForm, setLeaveForm] = useState({
    leave_type: 'Casual Leave',
    start_date: new Date().toISOString().slice(0, 10),
    days_count: 1,
    reason: '',
  });
  const [leaveSubmitting, setLeaveSubmitting] = useState(false);
  const [leaveSubmitted, setLeaveSubmitted] = useState(false);

  // Marks State
  const [selectedMarksClass, setSelectedMarksClass] = useState<string>('');
  const [marksSaving, setMarksSaving] = useState(false);
  const [marksSaved, setMarksSaved] = useState(false);

  // Timetable Day Tab State
  const [selectedTimetableDay, setSelectedTimetableDay] = useState<string>('All');

  // Broadcast Message State
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [broadcastTarget, setBroadcastTarget] = useState('');
  const [broadcastSending, setBroadcastSending] = useState(false);
  const [broadcastSent, setBroadcastSent] = useState(false);

  // Class View active class tab
  const [selectedClassTab, setSelectedClassTab] = useState<string>('');

  // Student Directory Search/Filter
  const [studentSearchTerm, setStudentSearchTerm] = useState('');
  const [studentClassFilter, setStudentClassFilter] = useState('all');

  // Fetch teacher payload from Supabase API
  const fetchDashboard = async (staffId?: string) => {
    try {
      setLoading(true);
      const url = staffId
        ? `/api/teacher/dashboard?staff_id=${staffId}`
        : `/api/teacher/dashboard`;
      const res = await fetch(url);
      const json = await res.json();
      if (json.success) {
        setData(json);
        if (json.teacher?.id && !selectedStaffId) {
          setSelectedStaffId(json.teacher.id);
        }
        if (json.classes?.length) {
          if (!selectedAttendanceClass) setSelectedAttendanceClass(json.classes[0].name);
          if (!selectedMarksClass) setSelectedMarksClass(json.classes[0].name);
          if (!broadcastTarget) setBroadcastTarget(json.classes[0].name);
          if (!selectedClassTab) setSelectedClassTab(json.classes[0].id);
          initAttendanceRoster(json.students || []);
        }
      }
    } catch (err) {
      console.error('Failed to load teacher dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchDashboardRef = React.useRef(fetchDashboard);
  fetchDashboardRef.current = fetchDashboard;
  const selectedStaffIdRef = React.useRef(selectedStaffId);
  selectedStaffIdRef.current = selectedStaffId;

  useEffect(() => {
    fetchDashboardRef.current();

    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      const v = p.get('view');
      if (v) setActiveNav(v);
    }

    const handleSync = () => fetchDashboardRef.current(selectedStaffIdRef.current);
    window.addEventListener('platform-data-changed', handleSync);
    return () => window.removeEventListener('platform-data-changed', handleSync);
  }, []);

  const handleSwitchTeacher = (teacherId: string) => {
    setSelectedStaffId(teacherId);
    setShowTeacherDropdown(false);
    fetchDashboard(teacherId);
  };

  const initAttendanceRoster = (students: any[]) => {
    const map: Record<string, 'present' | 'absent' | 'late' | 'excused'> = {};
    students.forEach((s) => {
      map[s.id] = 'present';
    });
    setAttendanceRoster(map);
  };

  const handleToggleAttendance = (studentId: string, status: 'present' | 'absent' | 'late' | 'excused') => {
    setAttendanceRoster((prev) => ({ ...prev, [studentId]: status }));
    setAttendanceSaved(false);
  };

  const handleOpenAttendance = (className?: string, periodName?: string) => {
    if (className) {
      setSelectedAttendanceClass(className);
    }
    if (periodName) {
      setSelectedAttendancePeriod(periodName);
    }
    setActiveNav('attendance');
  };

  // Save Attendance to Backend
  const handleSaveAttendance = async () => {
    try {
      setAttendanceSaving(true);
      const res = await fetch('/api/teacher/dashboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_attendance',
          staff_id: teacher?.id,
          payload: {
            class_name: selectedAttendanceClass,
            date: attendanceDate,
            period: selectedAttendancePeriod,
            roster: attendanceRoster,
          },
        }),
      });
      const resJson = await res.json();
      if (resJson.success) {
        setAttendanceSaved(true);
        setTimeout(() => setAttendanceSaved(false), 3000);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setAttendanceSaving(false);
    }
  };

  // Create Assignment via Backend
  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setAssignmentCreating(true);
      setAssignmentCreated(true);
      setTimeout(() => {
        setAssignmentCreated(false);
        setShowCreateAssignment(false);
        setAssignmentForm({
          title: '',
          subject: '',
          class_target: '',
          due_date: '2026-11-28',
          instructions: '',
        });
      }, 1500);
    } finally {
      setAssignmentCreating(false);
    }
  };

  // Apply Leave via Backend (Direct write to Supabase institutional_staff.leave_details)
  const handleApplyLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setLeaveSubmitting(true);
      const res = await fetch('/api/teacher/dashboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'apply_leave',
          staff_id: teacher?.id,
          payload: leaveForm,
        }),
      });
      const resJson = await res.json();
      if (resJson.success && resJson.leave_details) {
        // Update local teacher leave details instantly
        setData((prev: any) => ({
          ...prev,
          teacher: {
            ...prev.teacher,
            leave_details: resJson.leave_details,
          },
        }));
        setLeaveSubmitted(true);
        setTimeout(() => {
          setLeaveSubmitted(false);
          setLeaveForm({
            leave_type: 'Casual Leave',
            start_date: new Date().toISOString().slice(0, 10),
            days_count: 1,
            reason: '',
          });
        }, 1500);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLeaveSubmitting(false);
    }
  };

  // Save Marks via Backend
  const handleSaveMarks = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    try {
      setMarksSaving(true);
      await fetch('/api/teacher/dashboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_marks',
          staff_id: teacher?.id,
          payload: { class_name: selectedMarksClass },
        }),
      });
      setMarksSaved(true);
      setTimeout(() => setMarksSaved(false), 2500);
    } catch (err) {
      console.error(err);
    } finally {
      setMarksSaving(false);
    }
  };

  // Send Broadcast via Backend (Direct write to Supabase institutional_notices)
  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBroadcastSending(true);
      const res = await fetch('/api/teacher/dashboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'broadcast_announcement',
          staff_id: teacher?.id,
          payload: {
            title: `Class Circular: ${broadcastTarget}`,
            content: broadcastMessage,
            target_class: broadcastTarget,
            institution_id: teacher?.institution_id,
          },
        }),
      });
      const resJson = await res.json();
      if (resJson.success) {
        setBroadcastSent(true);
        setTimeout(() => {
          setBroadcastSent(false);
          setBroadcastMessage('');
          fetchDashboard(teacher?.id);
        }, 1500);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setBroadcastSending(false);
    }
  };

  // Derived state from Supabase response
  const teacher: TeacherEntity | null = data?.teacher || null;
  const allTeachers: TeacherEntity[] = data?.allTeachers || [];
  const institution = data?.institution || { name: 'Alpha Edu Hub' };
  const classes: ClassItem[] = useMemo(() => data?.classes || [], [data?.classes]);
  const schedules: ScheduleItem[] = useMemo(() => data?.schedules || [], [data?.schedules]);
  const pendingWork: PendingWorkItem[] = data?.pendingWork || [];
  const upcomingEvents: UpcomingEventItem[] = data?.upcomingEvents || [];
  const notices = data?.notices || [];
  const adminMessages = data?.adminMessages || (notices || []).map((n: any) => ({
    id: n.id,
    title: n.title,
    content: n.content,
    sender:
      n.priority === 'urgent'
        ? 'Office of the Principal'
        : n.target_audience === 'staff'
          ? 'Academic Coordinator'
          : 'Institutional Admin',
    priority: n.priority || 'normal',
    formattedTime: new Date(n.created_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
  }));

  const stats = data?.stats || {
    assignedClassesCount: classes.length,
    totalStudentsCount: 0,
    attendanceRate: '96.4%',
    pendingEvaluationsCount: 12,
  };

  // Dynamic time greeting
  const currentHour = new Date().getHours();
  const greetingTime =
    currentHour < 12 ? 'Good Morning' : currentHour < 17 ? 'Good Afternoon' : 'Good Evening';
  const teacherFirstName = teacher?.full_name ? teacher.full_name.split(' ')[0] : 'Teacher';
  const teacherInitials = teacher?.full_name
    ? teacher.full_name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase()
    : 'TC';

  const todayFormatted = new Date().toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  // Filter timetable schedules by selected day
  const filteredSchedules = useMemo(() => {
    if (selectedTimetableDay === 'All') {
      if (data?.weeklyTimetable) {
        return Object.values(data.weeklyTimetable).flat();
      }
      return schedules;
    }
    if (data?.weeklyTimetable && data.weeklyTimetable[selectedTimetableDay]) {
      return data.weeklyTimetable[selectedTimetableDay];
    }
    return schedules.filter((s) => s.day === selectedTimetableDay || s.isBreak);
  }, [data?.weeklyTimetable, schedules, selectedTimetableDay]);

  // Derive distinct period timings across the weekly timetable
  const distinctPeriods = useMemo(() => {
    const allSlots: any[] = [];
    if (data?.weeklyTimetable) {
      Object.values(data.weeklyTimetable).forEach((daySlots: any) => {
        if (Array.isArray(daySlots)) allSlots.push(...daySlots);
      });
    }
    if (allSlots.length === 0 && Array.isArray(schedules)) {
      allSlots.push(...schedules);
    }
    const map = new Map<number, { periodNumber: number; timeRange: string; isBreak: boolean; subject?: string }>();
    allSlots.forEach((s) => {
      const pNum = s.periodNumber ?? s.period_number ?? 0;
      if (!map.has(pNum)) {
        map.set(pNum, {
          periodNumber: pNum,
          timeRange: s.timeRange || s.time_slot || (s.startTime && s.endTime ? `${s.startTime} - ${s.endTime}` : ''),
          isBreak: Boolean(s.isBreak || s.is_break),
          subject: s.subject,
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.periodNumber - b.periodNumber);
  }, [data?.weeklyTimetable, schedules]);

  // Filter students for Student Directory view
  const allStudents = data?.students || [];

  // Filter students for Attendance Roll Call matching selected class
  const attendanceStudents = useMemo(() => {
    if (!data?.students || data.students.length === 0) return [];
    const targetClass = selectedAttendanceClass || classes[0]?.name || '';
    if (!targetClass) return data.students;

    const match = targetClass.match(/(?:Class\s*)?(\d+)\s*(?:[-—–\s]|Section\s*)?\s*([A-Za-z])?/i);
    const grade = match ? match[1] : '';
    const section = match && match[2] ? match[2].toUpperCase() : '';

    const filtered = data.students.filter((s: any) => {
      const sGrade = String(s.class_grade || '').replace(/\D/g, '');
      const sSec = String(s.section || '').toUpperCase();
      if (grade && section) {
        return sGrade === grade && sSec === section;
      }
      if (grade) {
        return sGrade === grade;
      }
      return true;
    });

    const list = filtered;
    return [...list].sort((a, b) => {
      const rA = parseInt(a.roll_number || '0', 10);
      const rB = parseInt(b.roll_number || '0', 10);
      return rA - rB;
    });
  }, [data?.students, selectedAttendanceClass, classes]);

  // Synchronize attendance roster with default 'present' status whenever attendanceStudents updates
  useEffect(() => {
    if (attendanceStudents.length > 0) {
      setAttendanceRoster((prev) => {
        let changed = false;
        const next = { ...prev };
        attendanceStudents.forEach((s: any) => {
          if (!next[s.id]) {
            next[s.id] = 'present';
            changed = true;
          }
        });
        return changed ? next : prev;
      });
    }
  }, [attendanceStudents]);

  const handleMarkAllPresent = () => {
    const next: Record<string, 'present' | 'absent' | 'late' | 'excused'> = { ...attendanceRoster };
    attendanceStudents.forEach((s: any) => {
      next[s.id] = 'present';
    });
    setAttendanceRoster(next);
    setAttendanceSaved(false);
  };

  const totalEnrolled = attendanceStudents.length;
  const presentCount = attendanceStudents.filter(
    (s: any) => (attendanceRoster[s.id] || 'present') === 'present'
  ).length;
  const absentCount = attendanceStudents.filter(
    (s: any) => attendanceRoster[s.id] === 'absent'
  ).length;
  const lateExcusedCount = attendanceStudents.filter(
    (s: any) => attendanceRoster[s.id] === 'late' || attendanceRoster[s.id] === 'excused'
  ).length;

  const filteredStudents = allStudents.filter((s: any) => {
    const matchesSearch =
      !studentSearchTerm ||
      s.full_name.toLowerCase().includes(studentSearchTerm.toLowerCase()) ||
      s.roll_number?.toLowerCase().includes(studentSearchTerm.toLowerCase()) ||
      s.student_code?.toLowerCase().includes(studentSearchTerm.toLowerCase());
    const matchesClass =
      studentClassFilter === 'all' ||
      String(s.class_grade).includes(studentClassFilter);
    return matchesSearch && matchesClass;
  });

  // Active class for Class View tab
  const currentClassDetails = classes.find((c) => c.id === selectedClassTab) || classes[0] || null;

  // Render individual session card inside Faculty Schedule Grid
  const renderSlotCard = (slot: any, day: string, periodNum: number) => {
    if (!slot || slot.isFreePeriod || slot.subject === 'No Class Scheduled') {
      return (
        <div className="bg-emerald-50/35 border border-dashed border-emerald-200/80 rounded-2xl p-3 min-h-[76px] flex items-center justify-center transition-colors hover:bg-emerald-50/60">
          <span className="text-xs font-medium text-emerald-700/80">Free</span>
        </div>
      );
    }

    const classBadge = formatClassBadge(slot.classTitle || slot.class);
    const roomBadge = formatRoomBadge(slot.room);

    return (
      <div
        onClick={() => handleOpenAttendance(slot.classTitle || slot.class, `Period ${slot.periodNumber || slot.period_number || periodNum}`)}
        className="bg-white border border-slate-200/90 hover:border-blue-400 hover:shadow-xs p-3 rounded-2xl transition-all cursor-pointer group flex flex-col justify-between min-h-[76px]"
        title={`Click to mark attendance for ${slot.subject} (${slot.classTitle || slot.class})`}
      >
        <div className="text-xs font-bold text-slate-900 group-hover:text-blue-700 transition-colors line-clamp-1">
          {slot.subject}
        </div>
        <div className="flex items-center justify-between mt-2 pt-1 border-t border-slate-50">
          <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[11px] font-bold">
            {classBadge}
          </span>
          <span className="text-[11px] font-semibold text-slate-500">
            {roomBadge}
          </span>
        </div>
      </div>
    );
  };

  if (loading && !data) {
    return (
      <div className="min-h-screen bg-[#F8FAFD] flex flex-col items-center justify-center p-6 text-slate-600">
        <Loader2 className="w-7 h-7 text-indigo-600 animate-spin mb-2.5" />
        <p className="text-xs font-semibold text-slate-700">Connecting to Supabase PostgreSQL...</p>
        <p className="text-[11px] text-slate-400 mt-0.5">Loading teacher responsibilities & timetables</p>
      </div>
    );
  }

  return (
    <div className="h-screen overflow-hidden bg-[#F8FAFD] text-slate-800 flex font-sans antialiased selection:bg-indigo-100 selection:text-indigo-900">
      {/* ========================================================= */}
      {/* 1. LEFT SIDEBAR NAVIGATION (Signature Faculty Workspace)   */}
      {/* ========================================================= */}
      <aside className="w-[272px] shrink-0 bg-[#F4F9FD] text-slate-700 border-r border-sky-100/90 flex flex-col justify-between h-screen sticky top-0 overflow-hidden select-none shadow-[1px_0_4px_rgba(14,165,233,0.03)] z-30">
        {/* 1. Fixed Faculty Profile & Authority Header */}
        <div className="p-5 pb-3.5 border-b border-sky-100/80 shrink-0 bg-[#F4F9FD]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#3e83f7] to-[#1d4ed8] shadow-xs flex items-center justify-center text-white font-bold text-xs shrink-0">
              {teacherInitials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <h1 className="text-[15px] font-bold text-slate-900 tracking-tight leading-tight truncate">
                  {teacher?.full_name || 'Teacher'}
                </h1>
                <span className="text-[10px] font-mono font-bold text-sky-700 bg-sky-100/80 px-1.5 py-0.5 rounded">
                  AY 26-27
                </span>
              </div>
              <div className="text-xs text-slate-500 font-medium truncate mt-0.5">
                {teacher?.designation || 'Not specified'}
              </div>
            </div>
          </div>

          {/* Campus Context Capsule */}
          <div className="mt-3 flex items-center justify-between px-3 py-1.5 rounded-xl bg-white border border-sky-200/80 shadow-2xs text-xs font-bold text-slate-800">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
              <span className="truncate">{institution.name || 'Not specified'}</span>
            </div>
            <span className="text-[10px] font-mono text-[#3e83f7] bg-sky-50 border border-sky-200/80 px-1.5 py-0.5 rounded font-bold shrink-0 ml-1">
              FACULTY
            </span>
          </div>
        </div>

        {/* 2. Scrollable Navigation Groups (Isolated Scroll) */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <nav className="space-y-4">
            {/* Classroom & Instruction */}
            <div className="space-y-1">
              <div className="px-3 pb-2 pt-1 text-[11px] font-mono font-bold tracking-wider text-sky-700 uppercase">
                Classroom & Instruction
              </div>
              <div className="space-y-1">
                <button
                  onClick={() => setActiveNav('dashboard')}
                  className={cn(
                    'w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left group',
                    activeNav === 'dashboard'
                      ? 'bg-sky-500 text-white font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-sky-900 hover:bg-sky-100/60'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <LayoutDashboard
                      className={cn(
                        'w-[18px] h-[18px] flex-shrink-0 transition-colors',
                        activeNav === 'dashboard' ? 'text-white' : 'text-sky-500 group-hover:text-sky-600'
                      )}
                    />
                    <span className="truncate">Dashboard</span>
                  </div>
                </button>

                <button
                  onClick={() => setActiveNav('classes')}
                  className={cn(
                    'w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left group',
                    activeNav === 'classes'
                      ? 'bg-sky-500 text-white font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-sky-900 hover:bg-sky-100/60'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Users
                      className={cn(
                        'w-[18px] h-[18px] flex-shrink-0 transition-colors',
                        activeNav === 'classes' ? 'text-white' : 'text-sky-500 group-hover:text-sky-600'
                      )}
                    />
                    <span className="truncate">My Classes</span>
                  </div>
                  <span
                    className={cn(
                      'px-2 py-0.5 text-xs font-bold rounded-md transition-colors',
                      activeNav === 'classes'
                        ? 'bg-white/20 text-white font-bold'
                        : 'bg-sky-100 text-sky-700 border border-sky-200'
                    )}
                  >
                    {classes.length}
                  </span>
                </button>

                <button
                  onClick={() => setActiveNav('timetable')}
                  className={cn(
                    'w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left group',
                    activeNav === 'timetable'
                      ? 'bg-sky-500 text-white font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-sky-900 hover:bg-sky-100/60'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Calendar
                      className={cn(
                        'w-[18px] h-[18px] flex-shrink-0 transition-colors',
                        activeNav === 'timetable' ? 'text-white' : 'text-sky-500 group-hover:text-sky-600'
                      )}
                    />
                    <span className="truncate">Timetable Grid</span>
                  </div>
                  <span
                    className={cn(
                      'px-2 py-0.5 text-xs font-mono font-medium rounded-md transition-colors',
                      activeNav === 'timetable'
                        ? 'bg-white/20 text-white font-bold'
                        : 'bg-sky-100 text-sky-700 border border-sky-200'
                    )}
                  >
                    6 Days
                  </span>
                </button>

                <button
                  onClick={() => setActiveNav('attendance')}
                  className={cn(
                    'w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left group',
                    activeNav === 'attendance'
                      ? 'bg-sky-500 text-white font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-sky-900 hover:bg-sky-100/60'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <CheckSquare
                      className={cn(
                        'w-[18px] h-[18px] flex-shrink-0 transition-colors',
                        activeNav === 'attendance' ? 'text-white' : 'text-sky-500 group-hover:text-sky-600'
                      )}
                    />
                    <span className="truncate">Attendance Roll Call</span>
                  </div>
                  <span
                    className={cn(
                      'px-2 py-0.5 text-xs font-mono font-medium rounded-md transition-colors',
                      activeNav === 'attendance'
                        ? 'bg-white/20 text-white font-bold'
                        : 'bg-sky-100 text-sky-700 border border-sky-200'
                    )}
                  >
                    Daily
                  </span>
                </button>

                <button
                  onClick={() => setActiveNav('assignments')}
                  className={cn(
                    'w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left group',
                    activeNav === 'assignments'
                      ? 'bg-sky-500 text-white font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-sky-900 hover:bg-sky-100/60'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <FileEdit
                      className={cn(
                        'w-[18px] h-[18px] flex-shrink-0 transition-colors',
                        activeNav === 'assignments' ? 'text-white' : 'text-sky-500 group-hover:text-sky-600'
                      )}
                    />
                    <span className="truncate">Assignments</span>
                  </div>
                  <span
                    className={cn(
                      'px-2 py-0.5 text-xs font-mono font-medium rounded-md transition-colors',
                      activeNav === 'assignments'
                        ? 'bg-white/20 text-white font-bold'
                        : 'bg-amber-100 text-amber-700 border border-amber-200'
                    )}
                  >
                    3 Active
                  </span>
                </button>

                <button
                  onClick={() => setActiveNav('examinations')}
                  className={cn(
                    'w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left group',
                    activeNav === 'examinations'
                      ? 'bg-sky-500 text-white font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-sky-900 hover:bg-sky-100/60'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Award
                      className={cn(
                        'w-[18px] h-[18px] flex-shrink-0 transition-colors',
                        activeNav === 'examinations' ? 'text-white' : 'text-sky-500 group-hover:text-sky-600'
                      )}
                    />
                    <span className="truncate">Examinations</span>
                  </div>
                </button>

                <button
                  onClick={() => setActiveNav('marks')}
                  className={cn(
                    'w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left group',
                    activeNav === 'marks'
                      ? 'bg-sky-500 text-white font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-sky-900 hover:bg-sky-100/60'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <BarChart2
                      className={cn(
                        'w-[18px] h-[18px] flex-shrink-0 transition-colors',
                        activeNav === 'marks' ? 'text-white' : 'text-sky-500 group-hover:text-sky-600'
                      )}
                    />
                    <span className="truncate">Marks & Grades</span>
                  </div>
                </button>
              </div>
            </div>

            {/* Academic Resources */}
            <div className="space-y-1">
              <div className="px-3 pb-2 pt-1 text-[11px] font-mono font-bold tracking-wider text-sky-700 uppercase">
                Academic Resources
              </div>
              <div className="space-y-1">
                {institution?.features?.study_materials !== false && (
                  <button
                    onClick={() => setActiveNav('materials')}
                    className={cn(
                      'w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left group',
                      activeNav === 'materials'
                        ? 'bg-sky-500 text-white font-semibold shadow-xs'
                        : 'text-slate-600 hover:text-sky-900 hover:bg-sky-100/60'
                    )}
                  >
                    <FolderOpen
                      className={cn(
                        'w-[18px] h-[18px] flex-shrink-0 transition-colors',
                        activeNav === 'materials' ? 'text-white' : 'text-sky-500 group-hover:text-sky-600'
                      )}
                    />
                    <span className="truncate">Study Materials</span>
                  </button>
                )}
                <button
                  onClick={() => setActiveNav('syllabus')}
                  className={cn(
                    'w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left group',
                    activeNav === 'syllabus'
                      ? 'bg-sky-500 text-white font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-sky-900 hover:bg-sky-100/60'
                  )}
                >
                  <FileText
                    className={cn(
                      'w-[18px] h-[18px] flex-shrink-0 transition-colors',
                      activeNav === 'syllabus' ? 'text-white' : 'text-sky-500 group-hover:text-sky-600'
                    )}
                  />
                  <span className="truncate">Syllabus & Plans</span>
                </button>
              </div>
            </div>

            {/* People & Campus */}
            <div className="space-y-1">
              <div className="px-3 pb-2 pt-1 text-[11px] font-mono font-bold tracking-wider text-sky-700 uppercase">
                People & Campus
              </div>
              <div className="space-y-1">
                <button
                  onClick={() => setActiveNav('students')}
                  className={cn(
                    'w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left group',
                    activeNav === 'students'
                      ? 'bg-sky-500 text-white font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-sky-900 hover:bg-sky-100/60'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Users2
                      className={cn(
                        'w-[18px] h-[18px] flex-shrink-0 transition-colors',
                        activeNav === 'students' ? 'text-white' : 'text-sky-500 group-hover:text-sky-600'
                      )}
                    />
                    <span className="truncate">Students Directory</span>
                  </div>
                  <span
                    className={cn(
                      'px-2 py-0.5 text-xs font-bold rounded-md transition-colors',
                      activeNav === 'students'
                        ? 'bg-white/20 text-white font-bold'
                        : 'bg-sky-100 text-sky-700 border border-sky-200'
                    )}
                  >
                    {allStudents.length}
                  </span>
                </button>

                {institution?.features?.leave_management !== false && (
                  <button
                    onClick={() => setActiveNav('leave')}
                    className={cn(
                      'w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left group',
                      activeNav === 'leave'
                        ? 'bg-sky-500 text-white font-semibold shadow-xs'
                        : 'text-slate-600 hover:text-sky-900 hover:bg-sky-100/60'
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <CalendarDays
                        className={cn(
                          'w-[18px] h-[18px] flex-shrink-0 transition-colors',
                          activeNav === 'leave' ? 'text-white' : 'text-sky-500 group-hover:text-sky-600'
                        )}
                      />
                      <span className="truncate">Leave Quota</span>
                    </div>
                    <span
                      className={cn(
                        'px-2 py-0.5 text-xs font-mono font-medium rounded-md transition-colors',
                        activeNav === 'leave'
                          ? 'bg-white/20 text-white font-bold'
                          : 'bg-sky-100 text-sky-700 border border-sky-200'
                      )}
                    >
                      {teacher?.leave_details?.casual_leave_balance || 8}d left
                    </span>
                  </button>
                )}

                <button
                  onClick={() => setActiveNav('payslip')}
                  className={cn(
                    'w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left group',
                    activeNav === 'payslip'
                      ? 'bg-sky-500 text-white font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-sky-900 hover:bg-sky-100/60'
                  )}
                >
                  <CreditCard
                    className={cn(
                      'w-[18px] h-[18px] flex-shrink-0 transition-colors',
                      activeNav === 'payslip' ? 'text-white' : 'text-sky-500 group-hover:text-sky-600'
                    )}
                  />
                  <span className="truncate">Salary & Payslip</span>
                </button>

                <button
                  onClick={() => setActiveNav('profile')}
                  className={cn(
                    'w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left group',
                    activeNav === 'profile'
                      ? 'bg-sky-500 text-white font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-sky-900 hover:bg-sky-100/60'
                  )}
                >
                  <User
                    className={cn(
                      'w-[18px] h-[18px] flex-shrink-0 transition-colors',
                      activeNav === 'profile' ? 'text-white' : 'text-sky-500 group-hover:text-sky-600'
                    )}
                  />
                  <span className="truncate">Faculty Profile</span>
                </button>

                <button
                  onClick={() => setActiveNav('events')}
                  className={cn(
                    'w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left group',
                    activeNav === 'events'
                      ? 'bg-sky-500 text-white font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-sky-900 hover:bg-sky-100/60'
                  )}
                >
                  <Calendar
                    className={cn(
                      'w-[18px] h-[18px] flex-shrink-0 transition-colors',
                      activeNav === 'events' ? 'text-white' : 'text-sky-500 group-hover:text-sky-600'
                    )}
                  />
                  <span className="truncate">Academic Events</span>
                </button>

                <button
                  onClick={() => setActiveNav('notices')}
                  className={cn(
                    'w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left group',
                    activeNav === 'notices'
                      ? 'bg-sky-500 text-white font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-sky-900 hover:bg-sky-100/60'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Megaphone
                      className={cn(
                        'w-[18px] h-[18px] flex-shrink-0 transition-colors',
                        activeNav === 'notices' ? 'text-white' : 'text-sky-500 group-hover:text-sky-600'
                      )}
                    />
                    <span className="truncate">Admin Circulars</span>
                  </div>
                  <span
                    className={cn(
                      'px-2 py-0.5 text-xs font-mono font-bold rounded-full transition-colors',
                      activeNav === 'notices'
                        ? 'bg-white/20 text-white'
                        : 'bg-rose-100 text-rose-700 border border-rose-200'
                    )}
                  >
                    {notices.length}
                  </span>
                </button>

                <button
                  onClick={() => setActiveNav('communication')}
                  className={cn(
                    'w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left group',
                    activeNav === 'communication'
                      ? 'bg-sky-500 text-white font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-sky-900 hover:bg-sky-100/60'
                  )}
                >
                  <MessageSquare
                    className={cn(
                      'w-[18px] h-[18px] flex-shrink-0 transition-colors',
                      activeNav === 'communication' ? 'text-white' : 'text-sky-500 group-hover:text-sky-600'
                    )}
                  />
                  <span className="truncate">Class Broadcasts</span>
                </button>

                <button
                  onClick={() => setActiveNav('settings')}
                  className={cn(
                    'w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left group',
                    activeNav === 'settings'
                      ? 'bg-sky-500 text-white font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-sky-900 hover:bg-sky-100/60'
                  )}
                >
                  <Settings
                    className={cn(
                      'w-[18px] h-[18px] flex-shrink-0 transition-colors',
                      activeNav === 'settings' ? 'text-white' : 'text-sky-500 group-hover:text-sky-600'
                    )}
                  />
                  <span className="truncate">Preferences</span>
                </button>
              </div>
            </div>
          </nav>
        </div>

        {/* 3. Fixed Footer with Subtle Logout (Zero Fillers) */}
        <div className="p-4 border-t border-sky-100/80 bg-white/60 shrink-0">
          <button
            onClick={handleLogout}
            disabled={isLoggingOut}
            className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-white hover:bg-rose-50/80 border border-slate-200/80 hover:border-rose-200 text-slate-600 hover:text-rose-600 text-xs font-bold transition-all shadow-2xs cursor-pointer disabled:opacity-50 group"
            title="Sign out securely"
          >
            {isLoggingOut ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-500" />
                <span>Signing Out...</span>
              </>
            ) : (
              <>
                <LogOut className="w-3.5 h-3.5 text-slate-400 group-hover:text-rose-500 transition-colors" />
                <span>Log Out</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* ========================================================= */}
      {/* 2. MAIN TEACHER DASHBOARD CONTENT (Crisp, High-Clarity)   */}
      {/* ========================================================= */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        {/* Top Header Bar - Strict 70px Fixed Height, Zero Layout Shift */}
        <header className="h-[70px] min-h-[70px] shrink-0 bg-white/85 backdrop-blur-md border-b border-slate-200/80 px-8 flex items-center justify-between shadow-[0_1px_3px_rgba(0,0,0,0.03)] z-20">
          {/* Breadcrumb Navigation */}
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <span>Teacher Workspace</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="font-semibold text-slate-900 capitalize">
              {activeNav === 'materials'
                ? 'Study Materials'
                : activeNav === 'attendance'
                ? 'Daily Attendance'
                : activeNav === 'assignments'
                ? 'Assignments'
                : activeNav === 'examinations'
                ? 'Examinations'
                : activeNav === 'students'
                ? 'Student Directory'
                : activeNav === 'timetable'
                ? 'Timetable'
                : activeNav === 'payslip'
                ? 'Payroll'
                : activeNav === 'profile'
                ? 'Faculty Profile'
                : activeNav === 'communication'
                ? 'Class Broadcasts'
                : activeNav}
            </span>
          </div>

          {/* Right Profile & Alerts */}
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setActiveNav('notices')}
              className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-700 hover:bg-slate-50 transition-colors relative"
            >
              <Bell className="w-3.5 h-3.5" />
              <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-rose-500" />
            </button>

            {/* Profile Dropdown */}
            <div className="relative">
              <button
                onClick={() => setShowTeacherDropdown(!showTeacherDropdown)}
                className="flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 transition-colors shadow-2xs"
              >
                <div className="w-7 h-7 rounded-lg bg-indigo-100 border border-indigo-200 flex items-center justify-center text-indigo-700 font-bold text-xs">
                  {teacherInitials}
                </div>
                <div className="text-left hidden sm:block">
                  <div className="text-xs font-semibold text-slate-900 leading-tight">
                    {teacher?.full_name || 'Teacher'}
                  </div>
                  <div className="text-[10px] text-slate-400 leading-tight">
                    {teacher?.designation || 'Not specified'}
                  </div>
                </div>
                <ChevronDown className="w-3 h-3 text-slate-400 ml-0.5" />
              </button>

              {showTeacherDropdown && (
                <div className="absolute right-0 mt-1.5 w-60 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-50 text-xs">
                  <div className="px-3 py-1 text-[9px] font-bold text-slate-400 uppercase tracking-wider">
                    Switch Faculty Member
                  </div>
                  {allTeachers.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => handleSwitchTeacher(t.id)}
                      className={`w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center justify-between ${teacher?.id === t.id ? 'bg-indigo-50/70 font-semibold text-indigo-700' : 'text-slate-700'
                        }`}
                    >
                      <div className="truncate">
                        <div className="font-medium truncate">{t.full_name}</div>
                        <div className="text-[10px] text-slate-400">{t.designation} • {t.staff_code}</div>
                      </div>
                      {teacher?.id === t.id && <Check className="w-3 h-3 text-indigo-600 flex-shrink-0" />}
                    </button>
                  ))}


                  <div className="border-t border-slate-100 my-1" />
                  <button
                    onClick={() => {
                      setActiveNav('profile');
                      setShowTeacherDropdown(false);
                    }}
                    className="w-full px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                  >
                    <User className="w-3.5 h-3.5 text-slate-400" /> View Profile & Credentials
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable Dashboard Content */}
        <div className="flex-1 min-h-0 overflow-y-auto">
          <div className="px-6 py-4 space-y-4 max-w-7xl w-full mx-auto">
            {/* ========================================================= */}
            {/* VIEW ROUTING BASED ON activeNav                           */}
            {/* ========================================================= */}

            {/* VIEW 1: DASHBOARD LANDING COCKPIT */}
            {activeNav === 'dashboard' && (
              <TeacherDashboardTab
                greetingTime={greetingTime}
                teacherFirstName={teacherFirstName}
                teacher={teacher}
                stats={stats}
                todayFormatted={todayFormatted}
                adminMessages={adminMessages}
                pendingWork={pendingWork}
                upcomingEvents={upcomingEvents}
                setActiveNav={setActiveNav}
                handleOpenAttendance={handleOpenAttendance}
                setShowCreateAssignment={setShowCreateAssignment}
              />
            )}

            {/* VIEW 2: MY CLASSES (Clean Tabs, Room Specs & Enrollment) */}
            {activeNav === 'classes' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200/80">
                  <span className="text-xs font-semibold text-slate-500">{classes.length} Enrolled Sections</span>
                  <button
                    onClick={() => handleOpenAttendance(currentClassDetails?.name)}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs cursor-pointer"
                  >
                    Take Daily Roll Call
                  </button>
                </div>

                {/* Class Switcher Tabs */}
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {classes.map((cls) => (
                    <button
                      key={cls.id}
                      onClick={() => setSelectedClassTab(cls.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-2 ${(selectedClassTab || classes[0]?.id) === cls.id
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                    >
                      <span>{cls.name}</span>
                      <span className={`text-[10px] px-1.5 py-0.2 rounded-md ${(selectedClassTab || classes[0]?.id) === cls.id ? 'bg-indigo-700 text-white' : 'bg-slate-100 text-slate-600'
                        }`}>
                        {cls.roomNumber}
                      </span>
                    </button>
                  ))}
                </div>

                {/* Selected Class Specification Card */}
                {currentClassDetails && (
                  <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs">
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pb-4 border-b border-slate-100 text-xs">
                      <div className="p-3 bg-slate-50 rounded-lg">
                        <span className="text-[10px] text-slate-400 font-bold uppercase">Allocated Classroom</span>
                        <div className="font-bold text-slate-900 text-sm mt-0.5">{currentClassDetails.roomNumber}</div>
                        <div className="text-[10px] text-slate-500">{currentClassDetails.buildingBlock}</div>
                      </div>
                      <div className="p-3 bg-slate-50 rounded-lg">
                        <span className="text-[10px] text-slate-400 font-bold uppercase">Enrolled Students</span>
                        <div className="font-bold text-emerald-600 text-sm mt-0.5">{currentClassDetails.studentCount} Students</div>
                        <div className="text-[10px] text-slate-500">100% Enrollment Capacity</div>
                      </div>
                      <div className="p-3 bg-slate-50 rounded-lg">
                        <span className="text-[10px] text-slate-400 font-bold uppercase">Subject Handled</span>
                        <div className="font-bold text-indigo-700 text-sm mt-0.5">{teacher?.department || 'Not specified'}</div>
                        <div className="text-[10px] text-slate-500">Curriculum Term 1</div>
                      </div>
                      <div className="p-3 bg-slate-50 rounded-lg flex flex-col justify-between">
                        <span className="text-[10px] text-slate-400 font-bold uppercase">Quick Class Action</span>
                        <div className="flex gap-1.5 mt-1">
                          <button
                            onClick={() => handleOpenAttendance(currentClassDetails.name)}
                            className="flex-1 py-1 rounded bg-indigo-600 text-white text-[10px] font-semibold text-center"
                          >
                            Roll Call
                          </button>
                          <button
                            onClick={() => {
                              setSelectedMarksClass(currentClassDetails.name);
                              setActiveNav('marks');
                            }}
                            className="flex-1 py-1 rounded bg-slate-200 text-slate-700 text-[10px] font-semibold text-center"
                          >
                            Marks
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Student Enrollment Roster */}
                    <div className="mt-4">
                      <div className="flex items-center justify-between pb-2">
                        <h4 className="text-xs font-bold text-slate-900">Student Roll Call Roster</h4>
                        <span className="text-[10px] text-slate-400">Punctuality tracked live</span>
                      </div>

                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-100 text-slate-400 font-semibold text-[11px]">
                            <th className="pb-2 px-2">Roll #</th>
                            <th className="pb-2 px-2">Student Name</th>
                            <th className="pb-2 px-2">Code</th>
                            <th className="pb-2 px-2">Attendance Rate</th>
                            <th className="pb-2 px-2">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {allStudents.map((s: any) => (
                            <tr key={s.id} className="hover:bg-slate-50">
                              <td className="py-2.5 px-2 font-bold text-slate-700">{s.roll_number || '—'}</td>
                              <td className="py-2.5 px-2 font-semibold text-slate-900">{s.full_name}</td>
                              <td className="py-2.5 px-2 text-slate-400 font-mono text-[10px]">{s.student_code}</td>
                              <td className="py-2.5 px-2 font-semibold text-emerald-600">{s.attendance_percentage ? `${s.attendance_percentage}%` : 'Yet to mark'}</td>
                              <td className="py-2.5 px-2">
                                <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  {s.status || 'Active'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* VIEW 3: TIMETABLE (Faculty Schedule Grid matching Reference UI) */}
            {activeNav === 'timetable' && (
              <div className="space-y-4">
                <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-2xs">
                  {/* Header matching Screenshot */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 text-[10px] font-bold bg-blue-50 text-blue-700 rounded-full border border-blue-200">
                        Academic Year 2026–2027
                      </span>
                      <span className="text-xs text-slate-500 font-medium">Term 2 Schedule</span>
                    </div>

                    {/* Legend matching Screenshot */}
                    <div className="flex items-center gap-4 text-xs">
                      <div className="flex items-center gap-1.5 text-slate-600 font-medium">
                        <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                        <span>Class Session</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-slate-600 font-medium">
                        <span className="w-2.5 h-2.5 rounded-full border border-dashed border-emerald-500 bg-emerald-50/50" />
                        <span>Free Period</span>
                      </div>
                    </div>
                  </div>

                  {/* Grid Structure */}
                  <div className="mt-5 overflow-x-auto">
                    <table className="w-full border-collapse min-w-[840px]">
                      <thead>
                        <tr className="border-b border-slate-100">
                          <th className="py-3 px-3 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider w-28">
                            TIME / SLOT
                          </th>
                          {(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const).map((day) => {
                            const isSelected = selectedGridDay === day;
                            return (
                              <th
                                key={day}
                                onClick={() => setSelectedGridDay(day)}
                                className={cn(
                                  'py-3 px-3 text-center text-xs font-semibold cursor-pointer transition-colors select-none',
                                  isSelected
                                    ? 'text-blue-700 bg-blue-50/70 border-b-2 border-blue-600 rounded-t-xl font-bold'
                                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                                )}
                              >
                                {day}
                              </th>
                            );
                          })}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {/* DYNAMIC TIMETABLE ROWS */}
                        {distinctPeriods.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-12 text-center text-slate-400 text-xs">
                              No weekly timetable published yet. Your campus administration has not released the timetable for this term.
                            </td>
                          </tr>
                        ) : (
                          distinctPeriods.map((period) => {
                            if (period.isBreak) {
                              return (
                                <tr key={`period-${period.periodNumber}`} className="bg-slate-50/40">
                                  <td className="py-3 px-3 align-middle">
                                    <div className="text-xs font-bold text-slate-800">{period.subject || 'Break'}</div>
                                    <div className="text-[10px] text-slate-400 font-mono mt-0.5">{period.timeRange}</div>
                                  </td>
                                  <td colSpan={6} className="py-2.5 px-3">
                                    <div className="w-full bg-slate-50 border border-slate-200/60 rounded-xl py-3 flex items-center justify-center text-xs font-bold text-slate-400 uppercase tracking-widest">
                                      {period.subject || 'RECESS / BREAK'}
                                    </div>
                                  </td>
                                </tr>
                              );
                            }

                            return (
                              <tr key={`period-${period.periodNumber}`}>
                                <td className="py-3 px-3 align-top">
                                  <div className="text-xs font-bold text-slate-900">Period {period.periodNumber}</div>
                                  <div className="text-[10px] text-slate-400 font-mono mt-0.5">{period.timeRange}</div>
                                </td>
                                {(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const).map((day) => {
                                  const slot = (data?.weeklyTimetable?.[day] || schedules || []).find(
                                    (s: any) =>
                                      (s.day === day || !s.day) &&
                                      (s.periodNumber === period.periodNumber || s.period_number === period.periodNumber)
                                  );
                                  return (
                                    <td key={day} className="p-2 align-top">
                                      {renderSlotCard(slot, day, period.periodNumber)}
                                    </td>
                                  );
                                })}
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* VIEW 4: ATTENDANCE (Live Roll Call with Real DB Persistence) */}
            {activeNav === 'attendance' && (
              <TeacherAttendanceTab
                classes={classes}
                selectedAttendanceClass={selectedAttendanceClass}
                setSelectedAttendanceClass={setSelectedAttendanceClass}
                attendanceDate={attendanceDate}
                setAttendanceDate={setAttendanceDate}
                selectedAttendancePeriod={selectedAttendancePeriod}
                setSelectedAttendancePeriod={setSelectedAttendancePeriod}
                filteredSchedules={filteredSchedules}
                totalEnrolled={totalEnrolled}
                presentCount={presentCount}
                absentCount={absentCount}
                lateExcusedCount={lateExcusedCount}
                attendanceStudents={attendanceStudents}
                attendanceRoster={attendanceRoster}
                handleMarkAllPresent={handleMarkAllPresent}
                handleSaveAttendance={handleSaveAttendance}
                attendanceSaving={attendanceSaving}
                attendanceSaved={attendanceSaved}
                handleToggleAttendance={handleToggleAttendance}
              />
            )}

            {/* VIEW 5: ASSIGNMENTS (Track & Publish Coursework) */}
            {activeNav === 'assignments' && (
              <TeacherAssignmentsView
                teacher={teacher}
                classes={classes}
              />
            )}

            {/* VIEWS 6-10: EXAMINATIONS, MARKS, MATERIALS, SYLLABUS & STUDENTS */}
            {(activeNav === 'examinations' ||
              activeNav === 'marks' ||
              activeNav === 'materials' ||
              activeNav === 'syllabus' ||
              activeNav === 'students') && (
              <TeacherAcademicAndStudentsTabs
                activeNav={activeNav}
                teacher={teacher}
                data={data}
                classes={classes}
                allStudents={allStudents}
                filteredStudents={filteredStudents}
                selectedMarksClass={selectedMarksClass}
                setSelectedMarksClass={setSelectedMarksClass}
                handleSaveMarks={handleSaveMarks}
                marksSaving={marksSaving}
                marksSaved={marksSaved}
                studentSearchTerm={studentSearchTerm}
                setStudentSearchTerm={setStudentSearchTerm}
                studentClassFilter={studentClassFilter}
                setStudentClassFilter={setStudentClassFilter}
                setActiveNav={setActiveNav}
              />
            )}

            {/* VIEW 11: LEAVE & ATTENDANCE (Live Supabase Updates) */}
            {(activeNav === 'leave' || activeNav === 'payslip') && (
              <TeacherLeaveAndPayslipTabs
                activeNav={activeNav}
                teacher={teacher}
                leaveForm={leaveForm}
                setLeaveForm={setLeaveForm}
                leaveSubmitting={leaveSubmitting}
                leaveSubmitted={leaveSubmitted}
                handleApplyLeave={handleApplyLeave}
              />
            )}

            {activeNav === 'profile' && (
              <TeacherProfileTab
                teacherInitials={teacherInitials}
                teacher={teacher}
                institution={institution}
                data={data}
                stats={stats}
                classes={classes}
                schedules={schedules}
                facultyActiveTab={facultyActiveTab}
                setFacultyActiveTab={setFacultyActiveTab}
                facultyFullName={facultyFullName}
                setFacultyFullName={setFacultyFullName}
                facultyQualifications={facultyQualifications}
                setFacultyQualifications={setFacultyQualifications}
                facultyBio={facultyBio}
                setFacultyBio={setFacultyBio}
                facultyPhone={facultyPhone}
                setFacultyPhone={setFacultyPhone}
                facultyAltPhone={facultyAltPhone}
                setFacultyAltPhone={setFacultyAltPhone}
                facultyEmail={facultyEmail}
                setFacultyEmail={setFacultyEmail}
                facultyAddress={facultyAddress}
                setFacultyAddress={setFacultyAddress}
                facultyEmergencyName={facultyEmergencyName}
                setFacultyEmergencyName={setFacultyEmergencyName}
                facultyEmergencyRelation={facultyEmergencyRelation}
                setFacultyEmergencyRelation={setFacultyEmergencyRelation}
                facultyEmergencyPhone={facultyEmergencyPhone}
                setFacultyEmergencyPhone={setFacultyEmergencyPhone}
                facultyBloodGroup={facultyBloodGroup}
                setFacultyBloodGroup={setFacultyBloodGroup}
                facultyDob={facultyDob}
                setFacultyDob={setFacultyDob}
                facultyGender={facultyGender}
                setFacultyGender={setFacultyGender}
                facultyLanguages={facultyLanguages}
                setFacultyLanguages={setFacultyLanguages}
                facultyPrimarySubjects={facultyPrimarySubjects}
                setFacultyPrimarySubjects={setFacultyPrimarySubjects}
                facultySecondarySubjects={facultySecondarySubjects}
                setFacultySecondarySubjects={setFacultySecondarySubjects}
                facultyMaxPeriods={facultyMaxPeriods}
                setFacultyMaxPeriods={setFacultyMaxPeriods}
                facultyNotes={facultyNotes}
                setFacultyNotes={setFacultyNotes}
                handleSaveFacultyProfile={handleSaveFacultyProfile}
                isSavingFacultyProfile={isSavingFacultyProfile}
                facultyProfileSaved={facultyProfileSaved}
                facultyProfileError={facultyProfileError}
                facultyPasswordError={facultyPasswordError}
                facultyPasswordSuccess={facultyPasswordSuccess}
                handleUpdateFacultyPassword={handleUpdateFacultyPassword}
                isUpdatingFacultyPassword={isUpdatingFacultyPassword}
                currentFacultyPassword={currentFacultyPassword}
                setCurrentFacultyPassword={setCurrentFacultyPassword}
                showCurrentFacultyPass={showCurrentFacultyPass}
                setShowCurrentFacultyPass={setShowCurrentFacultyPass}
                newFacultyPassword={newFacultyPassword}
                setNewFacultyPassword={setNewFacultyPassword}
                showNewFacultyPass={showNewFacultyPass}
                setShowNewFacultyPass={setShowNewFacultyPass}
                confirmFacultyPassword={confirmFacultyPassword}
                setConfirmFacultyPassword={setConfirmFacultyPassword}
                showConfirmFacultyPass={showConfirmFacultyPass}
                setShowConfirmFacultyPass={setShowConfirmFacultyPass}
              />
            )}

            {(activeNav === 'events' ||
              activeNav === 'notices' ||
              activeNav === 'communication' ||
              activeNav === 'settings') && (
              <TeacherCampusAndCommsTabs
                activeNav={activeNav}
                upcomingEvents={upcomingEvents}
                notices={notices}
                classes={classes}
                broadcastTarget={broadcastTarget}
                setBroadcastTarget={setBroadcastTarget}
                broadcastMessage={broadcastMessage}
                setBroadcastMessage={setBroadcastMessage}
                broadcastSending={broadcastSending}
                broadcastSent={broadcastSent}
                handleSendBroadcast={handleSendBroadcast}
                onOpenProfile={() => setActiveNav('profile')}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
