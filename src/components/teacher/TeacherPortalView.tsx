'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  LayoutDashboard,
  Calendar,
  CheckSquare,
  FileEdit,
  Award,
  BarChart2,
  FolderOpen,
  Users2,
  CalendarDays,
  CreditCard,
  User,
  Megaphone,
  MessageSquare,
  Bell,
  ChevronDown,
  Users,
  Check,
  Loader2,
  ShieldCheck,
  LogOut,
  AlertCircle,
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
  if (!clsStr) return '—';
  const m = clsStr.match(/(?:Class\s*)?(\d+)\s*[-—–\s]?\s*([A-Za-z])?/i);
  if (m && m[1]) {
    return m[2] ? `${m[1]}-${m[2].toUpperCase()}` : `${m[1]}`;
  }
  return clsStr.replace(/^Class\s*/i, '');
}

function formatRoomBadge(roomStr?: string): string {
  if (!roomStr) return '—';
  if (/^Room\s*/i.test(roomStr)) {
    return roomStr.replace(/^Room\s*/i, 'R-');
  }
  return roomStr;
}

export default function TeacherLandingPage() {

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    await performSecureLogout('/login');
  };
  const [selectedStaffId, setSelectedStaffId] = useState<string>('');
  const [activeNav, setActiveNav] = useState('dashboard');
  const [showTeacherDropdown, setShowTeacherDropdown] = useState(false);
  const [selectedGridDay, setSelectedGridDay] = useState<string>(() => {
    const day = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][
      new Date().getDay()
    ];
    return day === 'Sunday' ? 'Monday' : day;
  });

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
  const [attendanceDate, setAttendanceDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [selectedAttendancePeriod, setSelectedAttendancePeriod] = useState<string>('Full Day Morning Roll Call');
  const [attendanceRoster, setAttendanceRoster] = useState<Record<string, 'present' | 'absent' | 'late' | 'excused'>>({});
  const [attendanceSaving, setAttendanceSaving] = useState(false);
  const [attendanceSaved, setAttendanceSaved] = useState(false);
  const [attendanceError, setAttendanceError] = useState<string | null>(null);

  // Signal to open the Create Assignment modal inside TeacherAssignmentsView
  const [openCreateAssignmentSignal, setOpenCreateAssignmentSignal] = useState(0);

  // Leave State
  const [leaveForm, setLeaveForm] = useState({
    leave_type: 'Casual Leave',
    start_date: new Date().toISOString().slice(0, 10),
    days_count: 1,
    reason: '',
  });
  const [leaveSubmitting, setLeaveSubmitting] = useState(false);
  const [leaveSubmitted, setLeaveSubmitted] = useState(false);
  const [leaveError, setLeaveError] = useState<string | null>(null);

  // Marks State
  const [selectedMarksClass, setSelectedMarksClass] = useState<string>('');

  // Broadcast Message State
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [broadcastTarget, setBroadcastTarget] = useState('');
  const [broadcastSending, setBroadcastSending] = useState(false);
  const [broadcastSent, setBroadcastSent] = useState(false);
  const [broadcastError, setBroadcastError] = useState<string | null>(null);

  // Class View active class tab
  const [selectedClassTab, setSelectedClassTab] = useState<string>('');

  // Student Directory Search/Filter
  const [studentSearchTerm, setStudentSearchTerm] = useState('');
  const [studentClassFilter, setStudentClassFilter] = useState('all');

  // Fetch teacher payload from Supabase API
  const fetchDashboard = async (staffId?: string) => {
    try {
      setLoading(true);
      setDashboardError(null);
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
      } else {
        setDashboardError(json.error || `Failed to load faculty data (HTTP ${res.status})`);
      }
    } catch (err: any) {
      console.error('Failed to load teacher dashboard:', err);
      setDashboardError(err?.message || 'Unable to reach faculty database service.');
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

  // Save Attendance to teacher-scoped Backend API
  const handleSaveAttendance = async () => {
    const records = attendanceStudents.map((s: any) => ({
      student_id: s.id,
      status: (attendanceRoster[s.id] || 'present').toUpperCase(),
    }));
    if (records.length === 0) {
      setAttendanceError('No students available in this class to mark attendance.');
      return;
    }

    try {
      setAttendanceSaving(true);
      setAttendanceError(null);
      const res = await fetch('/api/teacher/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          staff_id: teacher?.id,
          date: attendanceDate,
          records,
        }),
      });
      const resJson = await res.json();
      if (res.ok && resJson.success) {
        setAttendanceSaved(true);
        setTimeout(() => setAttendanceSaved(false), 3000);
        fetchDashboard(teacher?.id);
      } else {
        setAttendanceError(resJson.error || 'Failed to save attendance.');
      }
    } catch (err: any) {
      setAttendanceError(err?.message || 'Network error while saving attendance.');
    } finally {
      setAttendanceSaving(false);
    }
  };

  // Apply Leave via Backend
  const handleApplyLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setLeaveSubmitting(true);
      setLeaveError(null);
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
      if (res.ok && resJson.success && resJson.leave_details) {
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
      } else {
        setLeaveError(resJson.error || 'Failed to submit leave application.');
      }
    } catch (err: any) {
      setLeaveError(err?.message || 'Network error while submitting leave application.');
    } finally {
      setLeaveSubmitting(false);
    }
  };

  // Send Broadcast via Backend
  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBroadcastSending(true);
      setBroadcastError(null);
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
      if (res.ok && resJson.success) {
        setBroadcastSent(true);
        setTimeout(() => {
          setBroadcastSent(false);
          setBroadcastMessage('');
          fetchDashboard(teacher?.id);
        }, 1500);
      } else {
        setBroadcastError(resJson.error || 'Failed to publish broadcast.');
      }
    } catch (err: any) {
      setBroadcastError(err?.message || 'Network error while publishing broadcast.');
    } finally {
      setBroadcastSending(false);
    }
  };

  // Derived state from API response
  const teacher: TeacherEntity | null = data?.teacher || null;
  const allTeachers: TeacherEntity[] = data?.allTeachers || [];
  const institution = data?.institution || { name: 'Campus' };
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
    attendanceRate: '—',
    pendingEvaluationsCount: 0,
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

  // Schedules for the active attendance period selector
  const filteredSchedules = useMemo(() => {
    if (data?.weeklyTimetable) {
      return Object.values(data.weeklyTimetable).flat();
    }
    return schedules;
  }, [data?.weeklyTimetable, schedules]);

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
        <p className="text-xs font-semibold text-slate-700">Loading faculty portal...</p>
        <p className="text-[11px] text-slate-400 mt-0.5">Fetching your classes, schedule &amp; tasks</p>
      </div>
    );
  }

  const navBtnClass = (id: string) =>
    cn(
      'w-full flex items-center justify-between px-3.5 py-2 rounded-xl text-xs font-semibold transition-all text-left group cursor-pointer',
      activeNav === id
        ? 'bg-[#059669] text-white shadow-xs shadow-emerald-500/20'
        : 'text-slate-600 hover:text-slate-900 hover:bg-white/90'
    );

  const navIconClass = (id: string) =>
    cn(
      'w-4 h-4 shrink-0 transition-colors',
      activeNav === id ? 'text-white' : 'text-emerald-600 group-hover:text-emerald-700'
    );

  const navBadgeClass = (id: string) =>
    cn(
      'px-2 py-0.5 text-[10px] font-bold rounded-full transition-colors',
      activeNav === id
        ? 'bg-white/25 text-white'
        : 'bg-emerald-100 text-[#059669] border border-emerald-200/70'
    );

  const activeDirectoryTitle =
    activeNav === 'dashboard'
      ? 'Dashboard'
      : activeNav === 'classes'
        ? 'My Classes'
        : activeNav === 'materials'
          ? 'Study Materials'
          : activeNav === 'attendance'
            ? 'Daily Attendance'
            : activeNav === 'assignments'
              ? 'Assignments'
              : activeNav === 'examinations'
                ? 'Examinations'
                : activeNav === 'marks'
                  ? 'Marks & Grades'
                  : activeNav === 'students'
                    ? 'Student Directory'
                      : activeNav === 'timetable'
                        ? 'Timetable'
                        : activeNav === 'leave'
                          ? 'Leave Quota'
                          : activeNav === 'payslip'
                            ? 'Salary & Payslip'
                            : activeNav === 'profile'
                              ? 'Faculty Profile'
                              : activeNav === 'events'
                                ? 'Academic Events'
                                : activeNav === 'notices'
                                  ? 'Admin Circulars'
                                  : activeNav === 'communication'
                                    ? 'Class Broadcasts'
                                    : 'Dashboard';

  return (
    <div className="h-screen overflow-hidden bg-[#F8FCFA] text-slate-800 flex font-sans antialiased selection:bg-emerald-100 selection:text-emerald-900">
      {/* ========================================================= */}
      {/* 1. LEFT SIDEBAR NAVIGATION (Signature Faculty Workspace)   */}
      {/* ========================================================= */}
      <aside className="w-[272px] shrink-0 bg-[#F3FBF7] text-slate-700 border-r border-emerald-100/90 flex flex-col justify-between h-screen sticky top-0 overflow-hidden select-none shadow-[1px_0_4px_rgba(15,23,42,0.03)] z-20">
        {/* 1. Signature Brand & Role Authority Header */}
        <div className="p-5 pb-3.5 border-b border-emerald-100/90 shrink-0 bg-[#F3FBF7]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#059669] shadow-xs flex items-center justify-center text-white font-bold text-base shrink-0">
              α
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <h1 className="text-[15px] font-bold text-slate-900 tracking-tight leading-tight truncate">
                  {institution?.app_display_name || institution?.name || 'Campus'}
                </h1>
                {institution?.current_academic_year && (
                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded text-emerald-800 bg-emerald-100/80">
                    {institution.current_academic_year}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 mt-1">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold tracking-wider uppercase border bg-emerald-50 border-emerald-200/80 text-[#059669]">
                  <ShieldCheck className="w-3 h-3 text-[#059669]" />
                  FACULTY PORTAL
                </span>
              </div>
            </div>
          </div>

          {/* Pinned School Context */}
          <div className="mt-3">
            <div className="w-full flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-slate-200/80 shadow-2xs text-xs font-bold text-slate-800">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
              <span className="truncate">{institution.name || 'Campus'}</span>
            </div>
          </div>
        </div>

        {/* 2. Scrollable Navigation List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <nav className="space-y-4">
            {/* Classroom & Instruction */}
            <div className="space-y-1">
              <div className="px-3 pb-1.5 text-[10.5px] font-mono font-bold tracking-wider uppercase text-emerald-800">
                Classroom &amp; Instruction
              </div>
              <div className="space-y-1">
                <button type="button" onClick={() => setActiveNav('dashboard')} className={navBtnClass('dashboard')}>
                  <div className="flex items-center gap-3 min-w-0">
                    <LayoutDashboard className={navIconClass('dashboard')} />
                    <span className="truncate">Dashboard</span>
                  </div>
                </button>

                <button type="button" onClick={() => setActiveNav('classes')} className={navBtnClass('classes')}>
                  <div className="flex items-center gap-3 min-w-0">
                    <Users className={navIconClass('classes')} />
                    <span className="truncate">My Classes</span>
                  </div>
                  <span className={navBadgeClass('classes')}>{classes.length}</span>
                </button>

                <button type="button" onClick={() => setActiveNav('timetable')} className={navBtnClass('timetable')}>
                  <div className="flex items-center gap-3 min-w-0">
                    <Calendar className={navIconClass('timetable')} />
                    <span className="truncate">Timetable</span>
                  </div>
                </button>

                <button type="button" onClick={() => setActiveNav('attendance')} className={navBtnClass('attendance')}>
                  <div className="flex items-center gap-3 min-w-0">
                    <CheckSquare className={navIconClass('attendance')} />
                    <span className="truncate">Attendance Roll Call</span>
                  </div>
                </button>

                <button type="button" onClick={() => setActiveNav('assignments')} className={navBtnClass('assignments')}>
                  <div className="flex items-center gap-3 min-w-0">
                    <FileEdit className={navIconClass('assignments')} />
                    <span className="truncate">Assignments</span>
                  </div>
                </button>

                <button type="button" onClick={() => setActiveNav('examinations')} className={navBtnClass('examinations')}>
                  <div className="flex items-center gap-3 min-w-0">
                    <Award className={navIconClass('examinations')} />
                    <span className="truncate">Examinations</span>
                  </div>
                </button>

                <button type="button" onClick={() => setActiveNav('marks')} className={navBtnClass('marks')}>
                  <div className="flex items-center gap-3 min-w-0">
                    <BarChart2 className={navIconClass('marks')} />
                    <span className="truncate">Marks &amp; Grades</span>
                  </div>
                </button>
              </div>
            </div>

            {/* Academic Resources */}
            <div className="space-y-1">
              <div className="px-3 pb-1.5 text-[10.5px] font-mono font-bold tracking-wider uppercase text-emerald-800">
                Academic Resources
              </div>
              <div className="space-y-1">
                {institution?.features?.study_materials !== false && (
                  <button type="button" onClick={() => setActiveNav('materials')} className={navBtnClass('materials')}>
                    <div className="flex items-center gap-3 min-w-0">
                      <FolderOpen className={navIconClass('materials')} />
                      <span className="truncate">Study Materials</span>
                    </div>
                  </button>
                )}
              </div>
            </div>

            {/* People & Campus */}
            <div className="space-y-1">
              <div className="px-3 pb-1.5 text-[10.5px] font-mono font-bold tracking-wider uppercase text-emerald-800">
                People &amp; Campus
              </div>
              <div className="space-y-1">
                <button type="button" onClick={() => setActiveNav('students')} className={navBtnClass('students')}>
                  <div className="flex items-center gap-3 min-w-0">
                    <Users2 className={navIconClass('students')} />
                    <span className="truncate">Students Directory</span>
                  </div>
                  <span className={navBadgeClass('students')}>{allStudents.length}</span>
                </button>

                {institution?.features?.leave_management !== false && (
                  <button type="button" onClick={() => setActiveNav('leave')} className={navBtnClass('leave')}>
                    <div className="flex items-center gap-3 min-w-0">
                      <CalendarDays className={navIconClass('leave')} />
                      <span className="truncate">Leave Quota</span>
                    </div>
                    {typeof teacher?.leave_details?.casual_leave_balance === 'number' && (
                      <span className={navBadgeClass('leave')}>
                        {teacher.leave_details.casual_leave_balance}d
                      </span>
                    )}
                  </button>
                )}

                <button type="button" onClick={() => setActiveNav('payslip')} className={navBtnClass('payslip')}>
                  <div className="flex items-center gap-3 min-w-0">
                    <CreditCard className={navIconClass('payslip')} />
                    <span className="truncate">Salary &amp; Payslip</span>
                  </div>
                </button>

                <button type="button" onClick={() => setActiveNav('profile')} className={navBtnClass('profile')}>
                  <div className="flex items-center gap-3 min-w-0">
                    <User className={navIconClass('profile')} />
                    <span className="truncate">Faculty Profile</span>
                  </div>
                </button>

                <button type="button" onClick={() => setActiveNav('events')} className={navBtnClass('events')}>
                  <div className="flex items-center gap-3 min-w-0">
                    <Calendar className={navIconClass('events')} />
                    <span className="truncate">Academic Events</span>
                  </div>
                </button>

                <button type="button" onClick={() => setActiveNav('notices')} className={navBtnClass('notices')}>
                  <div className="flex items-center gap-3 min-w-0">
                    <Megaphone className={navIconClass('notices')} />
                    <span className="truncate">Admin Circulars</span>
                  </div>
                  {notices.length > 0 && <span className={navBadgeClass('notices')}>{notices.length}</span>}
                </button>

                <button type="button" onClick={() => setActiveNav('communication')} className={navBtnClass('communication')}>
                  <div className="flex items-center gap-3 min-w-0">
                    <MessageSquare className={navIconClass('communication')} />
                    <span className="truncate">Class Broadcasts</span>
                  </div>
                </button>
              </div>
            </div>
          </nav>
        </div>

        {/* 3. Fixed Footer */}
        <div className="p-4 border-t border-emerald-100/90 bg-white/60 shrink-0">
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
        {/* Top Header Bar - Matching Institutional Portal TopNav */}
        <header className="min-h-[70px] h-auto shrink-0 border-b border-slate-200/80 bg-white/90 backdrop-blur-md px-4 sm:px-8 py-2.5 flex items-center justify-between shadow-[0_1px_2px_rgba(15,23,42,0.03)] z-20 select-none flex-wrap gap-2.5">
          {/* 1. Platform Breadcrumb Navigation */}
          <div className="flex items-center gap-2.5 text-xs font-medium text-slate-500">
            <div className="w-7 h-7 rounded-xl border bg-emerald-50 border-emerald-200/80 text-[#059669] flex items-center justify-center font-bold shadow-2xs">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <span className="font-semibold text-slate-900 tracking-tight text-sm">
              {activeDirectoryTitle}
            </span>
            <span className="text-slate-300 font-mono">/</span>
            <span className="font-semibold px-2.5 py-0.5 rounded-full border text-[#059669] bg-emerald-50 border-emerald-100">
              Faculty Portal
            </span>
          </div>

          {/* 2. Right Side Context & User Controls */}
          <div className="flex items-center flex-wrap gap-2 sm:gap-2.5">
            {/* Daily Date */}
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200/80 rounded-xl text-xs font-medium text-slate-700 shadow-2xs">
              <Calendar className="w-3.5 h-3.5 text-emerald-600" />
              <span>{todayFormatted}</span>
            </div>

            <button
              type="button"
              onClick={() => setActiveNav('notices')}
              className="w-9 h-9 rounded-xl border border-slate-200/80 bg-white flex items-center justify-center text-slate-500 hover:text-slate-700 hover:bg-slate-50 transition-colors relative shadow-2xs cursor-pointer"
              aria-label="Notices"
            >
              <Bell className="w-4 h-4" />
              {notices.length > 0 && (
                <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-rose-500" />
              )}
            </button>

            {/* Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowTeacherDropdown(!showTeacherDropdown)}
                className="flex items-center gap-2.5 h-10 pl-2 pr-3.5 rounded-2xl bg-white border border-slate-200/90 hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
              >
                <div className="w-7 h-7 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-xs">
                  {teacherInitials}
                </div>
                <div className="text-left hidden sm:block">
                  <span className="text-xs font-semibold text-slate-800 max-w-[150px] truncate block">
                    {teacher?.full_name || 'Teacher'}
                  </span>
                </div>
                <ChevronDown className="w-3 h-3 text-slate-400" />
              </button>

              {showTeacherDropdown && (
                <div className="absolute right-0 mt-1.5 w-60 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-50 text-xs">
                  {allTeachers.length > 1 && (
                    <>
                      <div className="px-3 py-1 text-[9px] font-bold text-slate-400 uppercase tracking-wider">
                        Switch Faculty Member
                      </div>
                      {allTeachers.map((t) => (
                        <button
                          key={t.id}
                          onClick={() => handleSwitchTeacher(t.id)}
                          className={`w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center justify-between ${teacher?.id === t.id ? 'bg-emerald-50/70 font-semibold text-emerald-700' : 'text-slate-700'
                            }`}
                        >
                          <div className="truncate">
                            <div className="font-medium truncate">{t.full_name}</div>
                            <div className="text-[10px] text-slate-400">{t.designation} • {t.staff_code}</div>
                          </div>
                          {teacher?.id === t.id && <Check className="w-3 h-3 text-emerald-600 flex-shrink-0" />}
                        </button>
                      ))}
                      <div className="border-t border-slate-100 my-1" />
                    </>
                  )}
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
            {dashboardError && (
              <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
                <div className="flex items-center gap-2 font-medium">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                  <span>{dashboardError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => fetchDashboard(selectedStaffId || undefined)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-700 cursor-pointer shrink-0"
                >
                  <RefreshCw className="h-3 w-3" />
                  Retry
                </button>
              </div>
            )}

            {/* VIEW 1: DASHBOARD LANDING COCKPIT */}
            {activeNav === 'dashboard' && (
              <TeacherDashboardTab
                greetingTime={greetingTime}
                teacherFirstName={teacherFirstName}
                teacher={teacher}
                stats={stats}
                adminMessages={adminMessages}
                pendingWork={pendingWork}
                upcomingEvents={upcomingEvents}
                setActiveNav={setActiveNav}
                handleOpenAttendance={handleOpenAttendance}
                onOpenCreateAssignment={() => {
                  setActiveNav('assignments');
                  setOpenCreateAssignmentSignal((n) => n + 1);
                }}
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
                        <div className="text-[10px] text-slate-500">
                          {(currentClassDetails as any).isHomeroom ? 'Homeroom Class' : 'Assigned Section'}
                        </div>
                      </div>
                      <div className="p-3 bg-slate-50 rounded-lg">
                        <span className="text-[10px] text-slate-400 font-bold uppercase">Subject Handled</span>
                        <div className="font-bold text-indigo-700 text-sm mt-0.5">
                          {(currentClassDetails as any).subject || teacher?.department || 'Not specified'}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {institution?.current_academic_year || 'Current Session'}
                        </div>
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
                          {(currentClassDetails.students || []).length === 0 ? (
                            <tr>
                              <td colSpan={5} className="py-6 text-center text-slate-400">
                                No students enrolled in this section yet.
                              </td>
                            </tr>
                          ) : (
                            (currentClassDetails.students || []).map((s: any) => (
                              <tr key={s.id} className="hover:bg-slate-50">
                                <td className="py-2.5 px-2 font-bold text-slate-700">{s.roll_number || '—'}</td>
                                <td className="py-2.5 px-2 font-semibold text-slate-900">{s.full_name}</td>
                                <td className="py-2.5 px-2 text-slate-400 font-mono text-[10px]">{s.student_code}</td>
                                <td className="py-2.5 px-2 font-semibold text-emerald-600">{s.attendance_percentage != null ? `${s.attendance_percentage}%` : 'Yet to mark'}</td>
                                <td className="py-2.5 px-2">
                                  <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    {s.status || 'Active'}
                                  </span>
                                </td>
                              </tr>
                            ))
                          )}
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
                      <span className="px-2.5 py-0.5 text-[10px] font-bold bg-emerald-50 text-emerald-700 rounded-full border border-emerald-200">
                        {institution?.current_academic_year || 'Current Session'}
                      </span>
                      <span className="text-xs text-slate-500 font-medium">Weekly Schedule</span>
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
              <div className="space-y-3">
                {attendanceError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{attendanceError}</span>
                  </div>
                )}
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
              </div>
            )}

            {/* VIEW 5: ASSIGNMENTS (Track & Publish Coursework) */}
            {activeNav === 'assignments' && (
              <TeacherAssignmentsView
                teacher={teacher}
                classes={classes}
                openCreateSignal={openCreateAssignmentSignal}
              />
            )}

            {/* VIEWS 6-9: EXAMINATIONS, MARKS, MATERIALS & STUDENTS */}
            {(activeNav === 'examinations' ||
              activeNav === 'marks' ||
              activeNav === 'materials' ||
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
                studentSearchTerm={studentSearchTerm}
                setStudentSearchTerm={setStudentSearchTerm}
                studentClassFilter={studentClassFilter}
                setStudentClassFilter={setStudentClassFilter}
                setActiveNav={setActiveNav}
              />
            )}

            {/* VIEW 11: LEAVE & PAYSLIP */}
            {(activeNav === 'leave' || activeNav === 'payslip') && (
              <TeacherLeaveAndPayslipTabs
                activeNav={activeNav}
                teacher={teacher}
                institution={institution}
                leaveHistory={data?.leaveHistory || []}
                homeroomPendingLeaves={data?.homeroomPendingLeaves || []}
                payslips={data?.payslips || []}
                leaveForm={leaveForm}
                setLeaveForm={setLeaveForm}
                leaveSubmitting={leaveSubmitting}
                leaveSubmitted={leaveSubmitted}
                leaveError={leaveError}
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
              activeNav === 'communication') && (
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
                broadcastError={broadcastError}
                handleSendBroadcast={handleSendBroadcast}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
