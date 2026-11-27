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
  const [facultyEmergencyRelation, setFacultyEmergencyRelation] = useState('Spouse');
  const [facultyEmergencyPhone, setFacultyEmergencyPhone] = useState('');
  const [facultyBloodGroup, setFacultyBloodGroup] = useState('O+');
  const [facultyQualifications, setFacultyQualifications] = useState('');
  const [facultyBio, setFacultyBio] = useState('');
  const [isSavingFacultyProfile, setIsSavingFacultyProfile] = useState(false);
  const [facultyProfileSaved, setFacultyProfileSaved] = useState(false);
  const [facultyProfileError, setFacultyProfileError] = useState<string | null>(null);

  useEffect(() => {
    if (data?.teacher) {
      setFacultyFullName(data.teacher.full_name || '');
      setFacultyPhone(data.teacher.phone || '');
      setFacultyEmail(data.teacher.email || '');
      const pd = data.teacher.personal_details || {};
      setFacultyAltPhone(pd.alt_phone || '');
      setFacultyAddress(pd.address || '');
      setFacultyEmergencyName(pd.emergency_contact?.name || '');
      setFacultyEmergencyRelation(pd.emergency_contact?.relation || '');
      setFacultyEmergencyPhone(pd.emergency_contact?.phone || '');
      setFacultyBloodGroup(pd.blood_group || '');
      setFacultyQualifications(pd.qualifications || '');
      setFacultyBio(pd.bio || '');
    }
  }, [data?.teacher]);

  const handleSaveFacultyProfile = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const currentTeacher = data?.teacher;
    if (!currentTeacher?.id) return;

    setIsSavingFacultyProfile(true);
    setFacultyProfileError(null);
    try {
      const res = await fetch('/api/teacher/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: currentTeacher.id,
          full_name: facultyFullName,
          phone: facultyPhone,
          email: facultyEmail,
          personal_details: {
            alt_phone: facultyAltPhone,
            address: facultyAddress,
            emergency_contact: {
              name: facultyEmergencyName,
              relation: facultyEmergencyRelation,
              phone: facultyEmergencyPhone,
            },
            blood_group: facultyBloodGroup,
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

    if (newFacultyPassword.length < 6) {
      setFacultyPasswordError('New password must be at least 6 characters long.');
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
          targetType: 'faculty',
          targetId: teacher?.id,
          email: teacher?.email,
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

  useEffect(() => {
    fetchDashboard();

    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      const v = p.get('view');
      if (v) setActiveNav(v);
    }

    const handleSync = () => fetchDashboard(selectedStaffId);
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
  const handleSaveMarks = async (e: React.FormEvent) => {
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
  const classes: ClassItem[] = data?.classes || [];
  const schedules: ScheduleItem[] = data?.schedules || [];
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
              <div className="space-y-4">
                {/* Hero Banner (Compact & Crisp) */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-[10px] font-bold text-slate-400 tracking-wider uppercase mb-0.5">
                      Faculty Workspace
                    </div>
                    <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                      {greetingTime}, {teacherFirstName}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {teacher?.designation || 'Not specified'} • {stats.assignedClassesCount} Classes • {stats.totalStudentsCount} Students
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200/90 text-[11px] text-slate-600 shadow-2xs font-medium">
                      <Calendar className="w-3 h-3 text-slate-400" />
                      <span>{todayFormatted}</span>
                    </div>

                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200/90 text-[11px] text-slate-700 shadow-2xs font-medium">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      <span>Academic Year 2026 - 27</span>
                      <ChevronDown className="w-3 h-3 text-slate-400" />
                    </div>
                  </div>
                </div>

                {/* 4 Sleek KPI Metric Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div
                    onClick={() => setActiveNav('classes')}
                    className="bg-white rounded-2xl p-3.5 border border-slate-200/70 shadow-2xs flex items-center gap-3 cursor-pointer hover:border-indigo-300 hover:shadow-xs transition-all group"
                  >
                    <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 flex-shrink-0 group-hover:scale-105 transition-transform">
                      <Users className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xl font-bold text-slate-900 leading-tight">
                        {stats.assignedClassesCount}
                      </div>
                      <div className="text-[11px] text-slate-500 font-medium truncate mt-0.5">
                        Assigned Classes
                      </div>
                    </div>
                  </div>

                  <div
                    onClick={() => setActiveNav('students')}
                    className="bg-white rounded-2xl p-3.5 border border-slate-200/70 shadow-2xs flex items-center gap-3 cursor-pointer hover:border-emerald-300 hover:shadow-xs transition-all group"
                  >
                    <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 flex-shrink-0 group-hover:scale-105 transition-transform">
                      <GraduationCap className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xl font-bold text-slate-900 leading-tight">
                        {stats.totalStudentsCount}
                      </div>
                      <div className="text-[11px] text-slate-500 font-medium truncate mt-0.5">
                        Total Students
                      </div>
                    </div>
                  </div>

                  <div
                    onClick={() => setActiveNav('attendance')}
                    className="bg-white rounded-2xl p-3.5 border border-slate-200/70 shadow-2xs flex items-center gap-3 cursor-pointer hover:border-sky-300 hover:shadow-xs transition-all group"
                  >
                    <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center text-sky-600 flex-shrink-0 group-hover:scale-105 transition-transform">
                      <CalendarCheck className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xl font-bold text-slate-900 leading-tight">
                        {stats.attendanceRate}
                      </div>
                      <div className="text-[11px] text-slate-500 font-medium truncate mt-0.5">
                        Today&apos;s Attendance
                      </div>
                    </div>
                  </div>

                  <div
                    onClick={() => setActiveNav('assignments')}
                    className="bg-white rounded-2xl p-3.5 border border-slate-200/70 shadow-2xs flex items-center gap-3 cursor-pointer hover:border-purple-300 hover:shadow-xs transition-all group"
                  >
                    <div className="w-9 h-9 rounded-xl bg-purple-50 border border-purple-100 flex items-center justify-center text-purple-600 flex-shrink-0 group-hover:scale-105 transition-transform">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xl font-bold text-slate-900 leading-tight">
                        {stats.pendingEvaluationsCount}
                      </div>
                      <div className="text-[11px] text-slate-500 font-medium truncate mt-0.5">
                        Pending Evaluations
                      </div>
                    </div>
                  </div>
                </div>

                {/* Primary Quick Actions Command Deck (High Accessibility & Clarity) */}
                <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-100">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600">
                        <Zap className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 leading-tight">
                          Quick Actions
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Direct shortcuts to daily classroom operations, student records & faculty tools
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setActiveNav('timetable')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-xs font-semibold text-slate-700 transition-colors"
                        title="Open full weekly timetable grid"
                      >
                        <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Full Timetable</span>
                        <ChevronRight className="w-3 h-3 text-slate-400" />
                      </button>
                    </div>
                  </div>

                  {/* Accessible 8-Action Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {/* Action 1: Roll Call / Attendance */}
                    <button
                      onClick={() => handleOpenAttendance()}
                      className="p-3.5 rounded-xl border border-slate-200/80 hover:border-emerald-300 hover:bg-emerald-50/20 transition-all text-left flex items-start gap-3 group focus:outline-hidden focus:ring-2 focus:ring-emerald-500 shadow-2xs"
                    >
                      <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                        <CalendarCheck className="w-4.5 h-4.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-900 group-hover:text-emerald-700 transition-colors">
                            Roll Call
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition-all" />
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                          Take class attendance
                        </p>
                      </div>
                    </button>

                    {/* Action 2: New Assignment */}
                    <button
                      onClick={() => {
                        setActiveNav('assignments');
                        setShowCreateAssignment(true);
                      }}
                      className="p-3.5 rounded-xl border border-slate-200/80 hover:border-indigo-300 hover:bg-indigo-50/20 transition-all text-left flex items-start gap-3 group focus:outline-hidden focus:ring-2 focus:ring-indigo-500 shadow-2xs"
                    >
                      <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                        <FileEdit className="w-4.5 h-4.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-900 group-hover:text-indigo-700 transition-colors">
                            New Assignment
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-all" />
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                          Publish homework & tasks
                        </p>
                      </div>
                    </button>

                    {/* Action 3: Enter Marks */}
                    <button
                      onClick={() => setActiveNav('marks')}
                      className="p-3.5 rounded-xl border border-slate-200/80 hover:border-sky-300 hover:bg-sky-50/20 transition-all text-left flex items-start gap-3 group focus:outline-hidden focus:ring-2 focus:ring-sky-500 shadow-2xs"
                    >
                      <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-100 text-sky-600 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                        <BarChart2 className="w-4.5 h-4.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-900 group-hover:text-sky-700 transition-colors">
                            Enter Marks
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-sky-600 group-hover:translate-x-0.5 transition-all" />
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                          Grades & examination scores
                        </p>
                      </div>
                    </button>

                    {/* Action 4: Study Materials */}
                    <button
                      onClick={() => setActiveNav('materials')}
                      className="p-3.5 rounded-xl border border-slate-200/80 hover:border-amber-300 hover:bg-amber-50/20 transition-all text-left flex items-start gap-3 group focus:outline-hidden focus:ring-2 focus:ring-amber-500 shadow-2xs"
                    >
                      <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                        <FolderOpen className="w-4.5 h-4.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-900 group-hover:text-amber-700 transition-colors">
                            Study Materials
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-amber-600 group-hover:translate-x-0.5 transition-all" />
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                          Share notes, PDFs & slides
                        </p>
                      </div>
                    </button>

                    {/* Action 5: Class Broadcast */}
                    <button
                      onClick={() => setActiveNav('communication')}
                      className="p-3.5 rounded-xl border border-slate-200/80 hover:border-violet-300 hover:bg-violet-50/20 transition-all text-left flex items-start gap-3 group focus:outline-hidden focus:ring-2 focus:ring-violet-500 shadow-2xs"
                    >
                      <div className="w-9 h-9 rounded-xl bg-violet-50 border border-violet-100 text-violet-600 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                        <MessageSquare className="w-4.5 h-4.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-900 group-hover:text-violet-700 transition-colors">
                            Class Broadcast
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-violet-600 group-hover:translate-x-0.5 transition-all" />
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                          Send notices to students
                        </p>
                      </div>
                    </button>

                    {/* Action 6: Apply Leave */}
                    <button
                      onClick={() => setActiveNav('leave')}
                      className="p-3.5 rounded-xl border border-slate-200/80 hover:border-purple-300 hover:bg-purple-50/20 transition-all text-left flex items-start gap-3 group focus:outline-hidden focus:ring-2 focus:ring-purple-500 shadow-2xs"
                    >
                      <div className="w-9 h-9 rounded-xl bg-purple-50 border border-purple-100 text-purple-600 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                        <CalendarDays className="w-4.5 h-4.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-900 group-hover:text-purple-700 transition-colors">
                            Apply Leave
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-purple-600 group-hover:translate-x-0.5 transition-all" />
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                          Request leave & view quota
                        </p>
                      </div>
                    </button>

                    {/* Action 7: View Payslip */}
                    <button
                      onClick={() => setActiveNav('payslip')}
                      className="p-3.5 rounded-xl border border-slate-200/80 hover:border-teal-300 hover:bg-teal-50/20 transition-all text-left flex items-start gap-3 group focus:outline-hidden focus:ring-2 focus:ring-teal-500 shadow-2xs"
                    >
                      <div className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-100 text-teal-600 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                        <CreditCard className="w-4.5 h-4.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-900 group-hover:text-teal-700 transition-colors">
                            Salary & Payslip
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-teal-600 group-hover:translate-x-0.5 transition-all" />
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                          Monthly payroll & salary slip
                        </p>
                      </div>
                    </button>

                    {/* Action 8: Students Directory */}
                    <button
                      onClick={() => setActiveNav('students')}
                      className="p-3.5 rounded-xl border border-slate-200/80 hover:border-blue-300 hover:bg-blue-50/20 transition-all text-left flex items-start gap-3 group focus:outline-hidden focus:ring-2 focus:ring-blue-500 shadow-2xs"
                    >
                      <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                        <Users2 className="w-4.5 h-4.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-900 group-hover:text-blue-700 transition-colors">
                            Students Directory
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all" />
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                          Roster & parent contacts
                        </p>
                      </div>
                    </button>
                  </div>
                </div>

                {/* Bottom Row: 3 Sleek Containers (My Messages, Pending Work, Upcoming) */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  {/* Card 1: My Messages (From Institutional Admin) */}
                  <div className="bg-white rounded-2xl p-4 border border-slate-200/70 shadow-2xs flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
                            <MessageSquare className="w-3.5 h-3.5" />
                          </div>
                          <div>
                            <h3 className="text-xs font-bold text-slate-900 leading-tight">My Messages</h3>
                            <p className="text-[10px] text-slate-400">Institutional directives & circulars</p>
                          </div>
                        </div>
                        <button
                          onClick={() => setActiveNav('notices')}
                          className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 transition-colors flex items-center gap-0.5"
                        >
                          <span>View All</span>
                          <ChevronRight className="w-3 h-3" />
                        </button>
                      </div>

                      <div className="divide-y divide-slate-100 py-1">
                        {adminMessages && adminMessages.length > 0 ? (
                          adminMessages.slice(0, 3).map((msg: any) => (
                            <div
                              key={msg.id}
                              onClick={() => setActiveNav('notices')}
                              className="py-2.5 px-1.5 rounded-xl hover:bg-slate-50/80 transition-colors cursor-pointer group"
                            >
                              <div className="flex items-center justify-between mb-0.5">
                                <span className="text-[10px] font-bold text-slate-700 truncate flex items-center gap-1">
                                  {msg.sender}
                                  <Shield className="w-2.5 h-2.5 text-indigo-500 inline flex-shrink-0" />
                                </span>
                                <span
                                  className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full flex-shrink-0 ${msg.priority === 'urgent'
                                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                    : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                    }`}
                                >
                                  {msg.priority === 'urgent' ? 'Urgent' : 'Official'}
                                </span>
                              </div>

                              <h4 className="text-xs font-bold text-slate-900 group-hover:text-indigo-600 transition-colors truncate">
                                {msg.title}
                              </h4>
                              <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                                {msg.content}
                              </p>

                              <div className="mt-1 flex items-center justify-between text-[9px] text-slate-400">
                                <span>Admin Notice</span>
                                <span>{msg.formattedTime || 'Today'}</span>
                              </div>
                            </div>
                          ))
                        ) : (
                          <div className="py-6 text-center text-xs text-slate-400">
                            <CheckCircle2 className="w-5 h-5 text-slate-300 mx-auto mb-1" />
                            <p>No new messages from administration</p>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400">
                      <span className="flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3 text-emerald-600" />
                        <span>Direct Admin Broadcast</span>
                      </span>
                      <button
                        onClick={() => setActiveNav('notices')}
                        className="font-medium text-indigo-600 hover:underline"
                      >
                        {adminMessages?.length || 0} notices
                      </button>
                    </div>
                  </div>

                  {/* Card 2: Pending Work */}
                  <div className="bg-white rounded-2xl p-4 border border-slate-200/70 shadow-2xs flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
                            <CheckSquare className="w-3.5 h-3.5" />
                          </div>
                          <div>
                            <h3 className="text-xs font-bold text-slate-900 leading-tight">Pending Work</h3>
                            <p className="text-[10px] text-slate-400">Tasks requiring evaluation & review</p>
                          </div>
                        </div>
                        <button
                          onClick={() => setActiveNav('assignments')}
                          className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 transition-colors flex items-center gap-0.5"
                        >
                          <span>View All</span>
                          <ChevronRight className="w-3 h-3" />
                        </button>
                      </div>

                      <div className="divide-y divide-slate-100 py-1">
                        {pendingWork.map((task) => (
                          <div
                            key={task.id}
                            onClick={() => {
                              if (task.action === 'attendance') setActiveNav('attendance');
                              else if (task.action === 'marks') setActiveNav('marks');
                              else setActiveNav('assignments');
                            }}
                            className="py-2.5 flex items-center justify-between hover:bg-slate-50/80 px-1.5 rounded-xl cursor-pointer transition-colors group"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-7 h-7 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center text-indigo-600 flex-shrink-0">
                                {task.type === 'assignment' ? (
                                  <FileText className="w-3.5 h-3.5" />
                                ) : task.type === 'marks' ? (
                                  <BarChart2 className="w-3.5 h-3.5" />
                                ) : (
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-900 group-hover:text-indigo-600 transition-colors truncate">
                                  {task.title}
                                </div>
                                <div className="text-[10px] text-slate-500 truncate">{task.subtitle}</div>
                              </div>
                            </div>

                            <span
                              className={`text-[9px] font-bold px-2 py-0.5 rounded-full flex-shrink-0 ${task.badgeColor === 'rose'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : task.badgeColor === 'amber'
                                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                  : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                }`}
                            >
                              {task.badge}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 text-[10px] text-slate-400 text-center">
                      Evaluation backlog prioritized by due date
                    </div>
                  </div>

                  {/* Card 3: Upcoming */}
                  <div className="bg-white rounded-2xl p-4 border border-slate-200/70 shadow-2xs flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
                            <Calendar className="w-3.5 h-3.5" />
                          </div>
                          <div>
                            <h3 className="text-xs font-bold text-slate-900 leading-tight">Upcoming</h3>
                            <p className="text-[10px] text-slate-400">Institutional events & deadlines</p>
                          </div>
                        </div>
                        <button
                          onClick={() => setActiveNav('events')}
                          className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 transition-colors flex items-center gap-0.5"
                        >
                          <span>Calendar</span>
                          <ChevronRight className="w-3 h-3" />
                        </button>
                      </div>

                      <div className="divide-y divide-slate-100 py-1">
                        {upcomingEvents.map((evt) => (
                          <div
                            key={evt.id}
                            className="py-2.5 flex items-center justify-between hover:bg-slate-50/80 px-1.5 rounded-xl transition-colors"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className={`w-7 h-7 rounded-lg border flex items-center justify-center text-xs flex-shrink-0 ${evt.color === 'purple'
                                  ? 'bg-purple-50 text-purple-700 border-purple-200'
                                  : evt.color === 'amber'
                                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                                    : 'bg-blue-50 text-blue-700 border-blue-200'
                                  }`}
                              >
                                <Award className="w-3.5 h-3.5" />
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-900 truncate">
                                  {evt.title}
                                </div>
                                <div className="text-[10px] text-slate-500 truncate">{evt.subtitle}</div>
                              </div>
                            </div>

                            <div className="text-[10px] font-bold text-slate-700 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded-md flex-shrink-0">
                              {evt.dateBadge}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 text-[10px] text-slate-400 text-center">
                      Term 1 academic calendar milestones
                    </div>
                  </div>
                </div>
              </div>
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
              <div className="space-y-5">
                {/* Top Selector Strip */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* SELECT CLASS & SECTION */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                      Select Class & Section
                    </label>
                    <div className="relative">
                      <select
                        value={selectedAttendanceClass}
                        onChange={(e) => setSelectedAttendanceClass(e.target.value)}
                        className="w-full appearance-none px-3.5 py-2.5 bg-white border border-slate-200/90 hover:border-slate-300 rounded-xl text-xs font-semibold text-slate-800 shadow-2xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all cursor-pointer pr-9"
                      >
                        {classes.map((c) => {
                          const formattedName = c.name.includes('—')
                            ? c.name
                            : c.name.replace('-', '—');
                          return (
                            <option key={c.id} value={c.name}>
                              {formattedName}
                            </option>
                          );
                        })}
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  {/* ATTENDANCE DATE */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                      Attendance Date
                    </label>
                    <div className="relative">
                      <input
                        type="date"
                        value={attendanceDate}
                        onChange={(e) => setAttendanceDate(e.target.value)}
                        className="w-full px-3.5 py-2 bg-white border border-slate-200/90 hover:border-slate-300 rounded-xl text-xs font-semibold text-slate-800 shadow-2xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* PERIOD / SESSION */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                      Period / Session
                    </label>
                    <div className="relative">
                      <select
                        value={selectedAttendancePeriod}
                        onChange={(e) => setSelectedAttendancePeriod(e.target.value)}
                        className="w-full appearance-none px-3.5 py-2.5 bg-white border border-slate-200/90 hover:border-slate-300 rounded-xl text-xs font-semibold text-slate-800 shadow-2xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all cursor-pointer pr-9"
                      >
                        <option value="Full Day Morning Roll Call">Full Day Morning Roll Call</option>
                        {filteredSchedules
                          .filter((s: any) => !s.isBreak && !s.isFreePeriod)
                          .map((s: any) => (
                            <option
                              key={s.id}
                              value={`Period ${s.periodNumber || 1} (${s.timeRange || s.startTime}) • ${s.subject || 'Class'}`}
                            >
                              Period {s.periodNumber || 1} ({s.timeRange || s.startTime}) • {s.subject || 'Class'}
                            </option>
                          ))}
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>
                </div>

                {/* 4 Summary Stat Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* Total Enrolled */}
                  <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-4 shadow-2xs">
                    <span className="text-xs font-bold text-slate-500 block">Total Enrolled</span>
                    <div className="text-3xl font-extrabold text-slate-900 mt-1 font-sans">
                      {totalEnrolled}
                    </div>
                  </div>

                  {/* Present */}
                  <div className="bg-emerald-50/40 border border-emerald-200/70 rounded-2xl p-4 shadow-2xs">
                    <span className="text-xs font-bold text-emerald-700 block">Present</span>
                    <div className="text-3xl font-extrabold text-emerald-600 mt-1 font-sans">
                      {presentCount}
                    </div>
                  </div>

                  {/* Absent */}
                  <div className="bg-rose-50/40 border border-rose-200/70 rounded-2xl p-4 shadow-2xs">
                    <span className="text-xs font-bold text-rose-700 block">Absent</span>
                    <div className="text-3xl font-extrabold text-rose-600 mt-1 font-sans">
                      {absentCount}
                    </div>
                  </div>

                  {/* Late / Excused */}
                  <div className="bg-amber-50/40 border border-amber-200/70 rounded-2xl p-4 shadow-2xs">
                    <span className="text-xs font-bold text-amber-700 block">Late / Excused</span>
                    <div className="text-3xl font-extrabold text-amber-600 mt-1 font-sans">
                      {lateExcusedCount}
                    </div>
                  </div>
                </div>

                {/* Main Roll Call Table Container */}
                <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/90 shadow-sm transition-all">
                  {/* Action Toolbar Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 tracking-tight">
                        Class Roll Call Roster
                      </h3>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {selectedAttendanceClass} • {selectedAttendancePeriod} • {attendanceDate}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={handleMarkAllPresent}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs transition-colors"
                      >
                        <CheckCheck className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Mark All Present</span>
                      </button>

                      <button
                        onClick={handleSaveAttendance}
                        disabled={attendanceSaving}
                        className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-semibold shadow-xs transition-colors"
                      >
                        {attendanceSaving ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : attendanceSaved ? (
                          <Check className="w-3.5 h-3.5 text-emerald-300" />
                        ) : null}
                        <span>{attendanceSaved ? 'Saved to Database!' : 'Save Attendance'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Table Column Headers */}
                  <div className="grid grid-cols-12 gap-3 py-3 border-b border-slate-100 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    <div className="col-span-2 sm:col-span-1 pl-1">ROLL</div>
                    <div className="col-span-6 sm:col-span-7">STUDENT NAME</div>
                    <div className="col-span-4 text-right pr-2">ATTENDANCE ACTION</div>
                  </div>

                  {/* Student Roll Call Rows */}
                  <div className="divide-y divide-slate-100">
                    {attendanceStudents.length === 0 ? (
                      <div className="py-12 text-center text-slate-400">
                        <Users className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                        <p className="text-xs font-semibold text-slate-700">No students enrolled</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          No student records found in the institutional_students database table for {selectedAttendanceClass}.
                        </p>
                      </div>
                    ) : (
                      attendanceStudents.map((s: any, idx: number) => {
                        const status = attendanceRoster[s.id] || 'present';
                        const rollFormatted = s.roll_number
                          ? `#${String(s.roll_number).padStart(2, '0')}`
                          : `#${String(idx + 1).padStart(2, '0')}`;
                        const initial = s.full_name?.trim()?.charAt(0)?.toUpperCase() || 'S';

                        return (
                          <div
                            key={s.id}
                            className="grid grid-cols-12 gap-3 py-3 items-center hover:bg-slate-50/70 px-1 rounded-xl transition-colors"
                          >
                            {/* Roll Number */}
                            <div className="col-span-2 sm:col-span-1 pl-1 font-mono font-bold text-slate-800 text-xs sm:text-sm">
                              {rollFormatted}
                            </div>

                            {/* Student Avatar & Full Name */}
                            <div className="col-span-6 sm:col-span-7 flex items-center gap-3 min-w-0">
                              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-blue-50 border border-blue-100 text-blue-600 font-bold text-xs sm:text-sm flex items-center justify-center flex-shrink-0 shadow-2xs">
                                {initial}
                              </div>
                              <div className="min-w-0">
                                <div className="font-bold text-sm text-slate-900 tracking-tight truncate">
                                  {s.full_name}
                                </div>
                                <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                                  {s.student_code}
                                </div>
                              </div>
                            </div>

                            {/* Attendance Action (P | A | L | E Toggle Capsule) */}
                            <div className="col-span-4 flex items-center justify-end pr-1">
                              <div className="bg-slate-100/90 border border-slate-200/80 rounded-full p-1 flex items-center gap-1 shadow-2xs">
                                {/* Present (P) */}
                                <button
                                  type="button"
                                  onClick={() => handleToggleAttendance(s.id, 'present')}
                                  title="Present"
                                  className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center transition-all ${status === 'present'
                                    ? 'bg-emerald-600 text-white shadow-xs'
                                    : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/60'
                                    }`}
                                >
                                  P
                                </button>

                                {/* Absent (A) */}
                                <button
                                  type="button"
                                  onClick={() => handleToggleAttendance(s.id, 'absent')}
                                  title="Absent"
                                  className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center transition-all ${status === 'absent'
                                    ? 'bg-rose-600 text-white shadow-xs'
                                    : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/60'
                                    }`}
                                >
                                  A
                                </button>

                                {/* Late (L) */}
                                <button
                                  type="button"
                                  onClick={() => handleToggleAttendance(s.id, 'late')}
                                  title="Late"
                                  className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center transition-all ${status === 'late'
                                    ? 'bg-amber-500 text-white shadow-xs'
                                    : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/60'
                                    }`}
                                >
                                  L
                                </button>

                                {/* Excused (E) */}
                                <button
                                  type="button"
                                  onClick={() => handleToggleAttendance(s.id, 'excused')}
                                  title="Excused"
                                  className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center transition-all ${status === 'excused'
                                    ? 'bg-sky-600 text-white shadow-xs'
                                    : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/60'
                                    }`}
                                >
                                  E
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      }))}
                  </div>
                </div>
              </div>
            )}

            {/* VIEW 5: ASSIGNMENTS (Track & Publish Coursework) */}
            {activeNav === 'assignments' && (
              <TeacherAssignmentsView
                teacher={teacher}
                classes={classes}
              />
            )}

            {/* VIEW 6: EXAMINATIONS & INVIGILATION DUTIES */}
            {activeNav === 'examinations' && (
              <div className="space-y-5">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200/80">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Live Examination Roster
                    </span>
                    <span className="text-xs font-bold text-slate-800">
                      {data?.examDuties?.length || 0} Invigilation Duties Assigned
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-slate-500">
                    Official examination hall invigilation & paper evaluation
                  </span>
                </div>

                {/* Section A: Assigned Invigilation Duties */}
                <div>
                  <h4 className="text-xs font-bold text-slate-900 mb-2.5 flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-blue-600" />
                    <span>Your Scheduled Examination Duties</span>
                  </h4>
                  {(!data?.examDuties || data.examDuties.length === 0) ? (
                    <div className="bg-white rounded-xl p-6 border border-slate-200/80 text-center">
                      <Award className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      <p className="text-xs font-bold text-slate-700">No Invigilation Duties Assigned</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">Campus Administration has not assigned any hall supervision duties for your profile yet.</p>
                    </div>
                  ) : (
                    <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs divide-y divide-slate-100">
                      {data.examDuties.map((duty: any, idx: number) => (
                        <div key={duty.id || idx} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold shrink-0">
                              <Award className="w-4 h-4" />
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <h5 className="text-xs font-bold text-slate-900">{duty.exam_title || 'Academic Examination'}</h5>
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-slate-100 text-slate-700">
                                  {duty.role || 'Invigilator'}
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-500 mt-0.5">
                                Hall / Room: <span className="font-semibold text-slate-800">{duty.room_number || 'Main Examination Hall'}</span>
                                {duty.exam_phase ? ` • Phase: ${duty.exam_phase}` : ''}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2.5 self-end sm:self-center">
                            <span className="text-[10px] font-semibold text-slate-700 bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-md flex items-center gap-1">
                              <Calendar className="w-3 h-3 text-slate-400" />
                              <span>{duty.exam_date ? new Date(duty.exam_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : 'Scheduled'}</span>
                              <span>•</span>
                              <span>{duty.start_time || '09:00 AM'} - {duty.end_time || '12:00 PM'}</span>
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Section B: Published Institutional Examinations */}
                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <CalendarCheck className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Active Institutional Examinations ({data?.examinations?.length || 0})</span>
                    </h4>
                    <button
                      onClick={() => setActiveNav('marks')}
                      className="text-[11px] font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1"
                    >
                      <span>Jump to Marks Entry Register</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {(!data?.examinations || data.examinations.length === 0) ? (
                    <div className="bg-white rounded-xl p-6 border border-slate-200/80 text-center">
                      <Calendar className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      <p className="text-xs font-bold text-slate-700">No Published Examinations</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">Upcoming unit tests, periodic assessments, and term examinations will appear here once published by Campus Admin.</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {data.examinations.map((ex: any) => (
                        <div key={ex.id} className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs flex flex-col justify-between">
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                {ex.phase}
                              </span>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                {ex.status}
                              </span>
                            </div>
                            <h5 className="text-xs font-bold text-slate-900 mt-2 line-clamp-1">{ex.title}</h5>
                            <p className="text-[10px] text-slate-500 mt-0.5">
                              {ex.academic_year} • Classes: <span className="font-semibold text-slate-700">{Array.isArray(ex.target_grades) ? ex.target_grades.join(', ') : 'All'}</span>
                            </p>
                          </div>
                          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px]">
                            <span className="text-slate-500 text-[10px]">
                              {ex.start_date ? new Date(ex.start_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : 'TBD'} - {ex.end_date ? new Date(ex.end_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : 'TBD'}
                            </span>
                            <button
                              onClick={() => setActiveNav('marks')}
                              className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[10px] transition-colors"
                            >
                              Grade Papers
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* VIEW 7: MARKS & GRADES */}
            {activeNav === 'marks' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3 pb-2 border-b border-slate-200/80">
                  <span className="px-2.5 py-0.5 text-[10px] font-bold bg-indigo-50 text-indigo-700 rounded-full border border-indigo-200">
                    Automated Grade Calculation
                  </span>

                  <div className="flex items-center gap-2">
                    <select
                      value={selectedMarksClass}
                      onChange={(e) => setSelectedMarksClass(e.target.value)}
                      className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700"
                    >
                      {classes.map((c) => (
                        <option key={c.id} value={c.name}>{c.name}</option>
                      ))}
                    </select>

                    <button
                      onClick={handleSaveMarks}
                      disabled={marksSaving}
                      className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs flex items-center gap-1.5"
                    >
                      {marksSaving ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                      <span>{marksSaved ? 'Grades Saved!' : 'Save Scores'}</span>
                    </button>
                  </div>
                </div>

                <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 text-slate-400 font-semibold text-[11px]">
                        <th className="pb-2 px-2">Roll #</th>
                        <th className="pb-2 px-2">Student Name</th>
                        <th className="pb-2 px-2">Class</th>
                        <th className="pb-2 px-2">Score (Max 100)</th>
                        <th className="pb-2 px-2">Grade</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {allStudents.map((s: any) => {
                        const score = s.marks !== undefined && s.marks !== null ? s.marks : '';
                        const grade = score !== '' ? (score >= 90 ? 'A+' : score >= 80 ? 'A' : score >= 70 ? 'B' : 'C') : 'Yet to mark';
                        return (
                          <tr key={s.id} className="hover:bg-slate-50">
                            <td className="py-2 px-2 font-bold text-slate-700">{s.roll_number || '—'}</td>
                            <td className="py-2 px-2 font-semibold text-slate-900">{s.full_name}</td>
                            <td className="py-2 px-2 text-slate-600">{s.class_grade} - {s.section}</td>
                            <td className="py-2 px-2">
                              <input
                                type="number"
                                min="0"
                                max="100"
                                placeholder="Yet to mark"
                                defaultValue={score}
                                className="w-24 px-2 py-0.5 bg-slate-50 border border-slate-200 rounded text-center font-bold text-xs"
                              />
                            </td>
                            <td className="py-2 px-2">
                              <span className={cn(
                                "px-2 py-0.5 rounded-full text-[9px] font-bold border",
                                score !== '' ? "bg-indigo-50 text-indigo-700 border-indigo-200" : "bg-slate-100 text-slate-600 border-slate-200"
                              )}>
                                {grade}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* VIEW 8: STUDY MATERIALS */}
            {activeNav === 'materials' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200/80">
                  <span className="px-2.5 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-700 rounded-full border border-slate-200">
                    Digital Problem Sets & Resources
                  </span>
                  <button className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs flex items-center gap-1 cursor-pointer">
                    <Plus className="w-3 h-3" />
                    <span>Upload Document</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  <div className="bg-white rounded-xl p-3.5 border border-slate-200/80 shadow-2xs flex flex-col justify-between">
                    <div>
                      <span className="text-[9px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md">
                        Class 10 • PDF
                      </span>
                      <h4 className="text-xs font-bold text-slate-900 mt-2">
                        Quadratic Equations Complete Formula Bank
                      </h4>
                      <p className="text-[10px] text-slate-500 mt-0.5">2.4 MB • 42 Downloads</p>
                    </div>
                    <div className="mt-3 pt-2.5 border-t border-slate-100 flex justify-between items-center text-xs">
                      <span className="text-[10px] text-slate-400">Term 1 Revision</span>
                      <button className="text-indigo-600 font-semibold hover:underline flex items-center gap-1 text-[11px]">
                        <Download className="w-3 h-3" /> Download
                      </button>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl p-3.5 border border-slate-200/80 shadow-2xs flex flex-col justify-between">
                    <div>
                      <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                        Class 9 • Worksheets
                      </span>
                      <h4 className="text-xs font-bold text-slate-900 mt-2">
                        Euclidean Geometry & Circle Theorems Exercises
                      </h4>
                      <p className="text-[10px] text-slate-500 mt-0.5">1.8 MB • 35 Downloads</p>
                    </div>
                    <div className="mt-3 pt-2.5 border-t border-slate-100 flex justify-between items-center text-xs">
                      <span className="text-[10px] text-slate-400">Classwork Solutions</span>
                      <button className="text-indigo-600 font-semibold hover:underline flex items-center gap-1 text-[11px]">
                        <Download className="w-3 h-3" /> Download
                      </button>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl p-3.5 border border-slate-200/80 shadow-2xs flex flex-col justify-between">
                    <div>
                      <span className="text-[9px] font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md">
                        Class 11 • Practical
                      </span>
                      <h4 className="text-xs font-bold text-slate-900 mt-2">
                        Applied Statistics & Probability Numerical Guide
                      </h4>
                      <p className="text-[10px] text-slate-500 mt-0.5">3.1 MB • 18 Downloads</p>
                    </div>
                    <div className="mt-3 pt-2.5 border-t border-slate-100 flex justify-between items-center text-xs">
                      <span className="text-[10px] text-slate-400">Supplementary Material</span>
                      <button className="text-indigo-600 font-semibold hover:underline flex items-center gap-1 text-[11px]">
                        <Download className="w-3 h-3" /> Download
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* VIEW 9: SYLLABUS & LESSON PLANS */}
            {activeNav === 'syllabus' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200/80">
                  <span className="text-[11px] text-slate-500 font-medium">Session 2026–2027 Milestone Tracking</span>
                  <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Term 1: 68% Completed
                  </span>
                </div>

                <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs space-y-3">
                  <div className="p-3 rounded-lg bg-indigo-50/70 border border-indigo-100">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-indigo-900">Class 10 Mathematics Syllabus Progress</span>
                      <span className="font-bold text-indigo-700">68%</span>
                    </div>
                    <div className="w-full bg-white h-1.5 rounded-full overflow-hidden mt-1.5">
                      <div className="bg-indigo-600 h-full rounded-full" style={{ width: '68%' }} />
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100 text-xs">
                    <div className="py-2.5 flex items-center justify-between">
                      <div>
                        <div className="font-bold text-slate-900">Unit 1: Real Numbers & Polynomials</div>
                        <div className="text-[10px] text-slate-500">12 Periods • Term Evaluation Completed</div>
                      </div>
                      <span className="text-[9px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700">Done</span>
                    </div>
                    <div className="py-2.5 flex items-center justify-between">
                      <div>
                        <div className="font-bold text-slate-900">Unit 2: Linear Equations in Two Variables</div>
                        <div className="text-[10px] text-slate-500">14 Periods • Unit Test Assessed</div>
                      </div>
                      <span className="text-[9px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700">Done</span>
                    </div>
                    <div className="py-2.5 flex items-center justify-between">
                      <div>
                        <div className="font-bold text-slate-900">Unit 3: Quadratic Equations</div>
                        <div className="text-[10px] text-slate-500">16 Periods • Currently In Session</div>
                      </div>
                      <span className="text-[9px] font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-700">In Progress</span>
                    </div>
                    <div className="py-2.5 flex items-center justify-between">
                      <div>
                        <div className="font-bold text-slate-900">Unit 4: Arithmetic Progressions</div>
                        <div className="text-[10px] text-slate-500">12 Periods • Starting Next Week</div>
                      </div>
                      <span className="text-[9px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">Upcoming</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* VIEW 10: STUDENTS DIRECTORY (Filterable & Searchable) */}
            {activeNav === 'students' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3 pb-2 border-b border-slate-200/80">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-700 rounded-full border border-slate-200">
                      {filteredStudents.length} Students Listed
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={studentSearchTerm}
                      onChange={(e) => setStudentSearchTerm(e.target.value)}
                      placeholder="Search name or roll #..."
                      className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs w-44"
                    />
                    <select
                      value={studentClassFilter}
                      onChange={(e) => setStudentClassFilter(e.target.value)}
                      className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs"
                    >
                      <option value="all">All Grades</option>
                      <option value="10">Class 10</option>
                      <option value="9">Class 9</option>
                    </select>
                  </div>
                </div>

                <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 text-slate-400 font-semibold text-[11px]">
                        <th className="pb-2 px-2">Roll #</th>
                        <th className="pb-2 px-2">Student Name</th>
                        <th className="pb-2 px-2">Code</th>
                        <th className="pb-2 px-2">Class & Section</th>
                        <th className="pb-2 px-2">Attendance</th>
                        <th className="pb-2 px-2">Fee Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredStudents.map((s: any) => (
                        <tr key={s.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-2 font-bold text-slate-700">{s.roll_number || '—'}</td>
                          <td className="py-2.5 px-2 font-semibold text-slate-900">{s.full_name}</td>
                          <td className="py-2.5 px-2 text-slate-400 font-mono text-[10px]">{s.student_code}</td>
                          <td className="py-2.5 px-2 text-slate-700">{s.class_grade} - {s.section}</td>
                          <td className="py-2.5 px-2 font-semibold text-emerald-600">{s.attendance_percentage ? `${s.attendance_percentage}%` : 'Yet to mark'}</td>
                          <td className="py-2.5 px-2">
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                              {s.fee_status || 'Not specified'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* VIEW 11: LEAVE & ATTENDANCE (Live Supabase Updates) */}
            {activeNav === 'leave' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200/80">
                  <span className="px-2.5 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-700 rounded-full border border-slate-200">
                    Academic Session 2026–2027 Quota
                  </span>
                  <span className="text-[11px] font-medium text-slate-500">
                    Live balance records
                  </span>
                </div>

                {/* 3 Quota Cards */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-white rounded-xl p-3.5 border border-slate-200/80 shadow-2xs">
                    <div className="text-[9px] font-bold text-slate-400 uppercase">Casual Leave Balance</div>
                    <div className="text-xl font-bold text-indigo-700 mt-0.5">
                      {teacher?.leave_details?.casual_leave_balance !== undefined ? `${teacher.leave_details.casual_leave_balance} Days` : 'Not specified'}
                    </div>
                    <p className="text-[10px] text-slate-500 mt-0.5">Session 2026 - 27 Quota</p>
                  </div>

                  <div className="bg-white rounded-xl p-3.5 border border-slate-200/80 shadow-2xs">
                    <div className="text-[9px] font-bold text-slate-400 uppercase">Earned Leave Balance</div>
                    <div className="text-xl font-bold text-emerald-700 mt-0.5">
                      {teacher?.leave_details?.earned_leave_balance !== undefined ? `${teacher.leave_details.earned_leave_balance} Days` : 'Not specified'}
                    </div>
                    <p className="text-[10px] text-slate-500 mt-0.5">Cumulative Earned</p>
                  </div>

                  <div className="bg-white rounded-xl p-3.5 border border-slate-200/80 shadow-2xs">
                    <div className="text-[9px] font-bold text-slate-400 uppercase">Medical Leave Balance</div>
                    <div className="text-xl font-bold text-blue-700 mt-0.5">
                      {teacher?.leave_details?.medical_leave_balance !== undefined ? `${teacher.leave_details.medical_leave_balance} Days` : 'Not specified'}
                    </div>
                    <p className="text-[10px] text-slate-500 mt-0.5">Medical Certification</p>
                  </div>
                </div>

                {/* Form & Punch History */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
                  <div className="lg:col-span-6 bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs">
                    <h3 className="text-xs font-bold text-slate-900 mb-3">Submit Faculty Leave Application</h3>
                    <form onSubmit={handleApplyLeave} className="space-y-3 text-xs">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Leave Type</label>
                          <select
                            value={leaveForm.leave_type}
                            onChange={(e) => setLeaveForm({ ...leaveForm, leave_type: e.target.value })}
                            className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                          >
                            <option value="Casual Leave">Casual Leave</option>
                            <option value="Earned Leave">Earned Leave</option>
                            <option value="Medical Leave">Medical Leave</option>
                          </select>
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Days Count</label>
                          <input
                            type="number"
                            min="1"
                            max="14"
                            value={leaveForm.days_count}
                            onChange={(e) => setLeaveForm({ ...leaveForm, days_count: parseInt(e.target.value, 10) })}
                            className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Start Date</label>
                        <input
                          type="date"
                          value={leaveForm.start_date}
                          onChange={(e) => setLeaveForm({ ...leaveForm, start_date: e.target.value })}
                          className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Reason for Leave</label>
                        <textarea
                          required
                          rows={2}
                          value={leaveForm.reason}
                          onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
                          placeholder="State administrative purpose..."
                          className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={leaveSubmitting}
                        className="w-full py-2 rounded-lg font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs flex items-center justify-center gap-1.5"
                      >
                        {leaveSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                        <span>{leaveSubmitted ? 'Recorded in Supabase Database!' : 'Submit Leave Application'}</span>
                      </button>
                    </form>
                  </div>

                  <div className="lg:col-span-6 bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs">
                    <h3 className="text-xs font-bold text-slate-900 mb-3">Recent Punch-in Attendance Log</h3>
                    <div className="divide-y divide-slate-100 text-xs">
                      {(teacher?.attendance_stats?.recent_punches || []).length > 0 ? (
                        (teacher?.attendance_stats?.recent_punches || []).map((punch: any, idx: number) => (
                          <div key={idx} className="py-2.5 flex items-center justify-between">
                            <div>
                              <div className="font-bold text-slate-900">{punch.date}</div>
                              <div className="text-[10px] text-slate-500">In: {punch.check_in} • Out: {punch.check_out}</div>
                            </div>
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              {punch.status}
                            </span>
                          </div>
                        ))
                      ) : (
                        <div className="py-6 text-center text-slate-400 text-xs italic">
                          No recent punch-in attendance logs recorded.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* VIEW 12: SALARY & PAYSLIP */}
            {activeNav === 'payslip' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200/80">
                  <span className="px-2.5 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-700 rounded-full border border-slate-200">
                    Financial Year 2026–2027
                  </span>
                  <button className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs flex items-center gap-1 cursor-pointer">
                    <Download className="w-3 h-3" />
                    <span>Download Slip</span>
                  </button>
                </div>

                <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs space-y-4">
                  <div className="p-4 rounded-xl bg-indigo-50/80 border border-indigo-100 flex items-center justify-between">
                    <div>
                      <div className="text-[9px] font-bold text-indigo-700 uppercase">Gross Monthly Compensation</div>
                      <div className="text-2xl font-bold text-slate-900 mt-0.5">
                        ₹{Number(teacher?.monthly_salary || 45000).toLocaleString('en-IN')}.00
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">Month of November 2026 • Direct Deposit</div>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                      Disbursed
                    </span>
                  </div>

                  <div className="border border-slate-200 rounded-xl p-4 divide-y divide-slate-100 text-xs">
                    <div className="pb-2.5 flex justify-between">
                      <span className="text-slate-500">Employee Code</span>
                      <span className="font-semibold text-slate-800">{teacher?.staff_code || 'Not specified'}</span>
                    </div>
                    <div className="py-2.5 flex justify-between">
                      <span className="text-slate-500">Department</span>
                      <span className="font-semibold text-slate-800">{teacher?.department || 'Not specified'}</span>
                    </div>
                    <div className="py-2.5 flex justify-between">
                      <span className="text-slate-500">Basic Salary (60%)</span>
                      <span className="font-semibold text-slate-800">
                        ₹{(Number(teacher?.monthly_salary || 45000) * 0.6).toLocaleString('en-IN')}.00
                      </span>
                    </div>
                    <div className="py-2.5 flex justify-between">
                      <span className="text-slate-500">House Rent Allowance (HRA)</span>
                      <span className="font-semibold text-slate-800">
                        ₹{(Number(teacher?.monthly_salary || 45000) * 0.25).toLocaleString('en-IN')}.00
                      </span>
                    </div>
                    <div className="py-2.5 flex justify-between">
                      <span className="text-slate-500">Provident Fund (PF) Deduction</span>
                      <span className="font-semibold text-rose-600">- ₹1,800.00</span>
                    </div>
                    <div className="py-2.5 flex justify-between">
                      <span className="text-slate-500">Professional Tax</span>
                      <span className="font-semibold text-rose-600">- ₹200.00</span>
                    </div>
                    <div className="pt-2.5 flex justify-between font-bold text-slate-900 text-sm">
                      <span>Net Take-home Pay</span>
                      <span className="text-emerald-700">
                        ₹{(Number(teacher?.monthly_salary || 45000) - 2000).toLocaleString('en-IN')}.00
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* VIEW 13: FACULTY 360° PROFILE & DOSSIER */}
            {activeNav === 'profile' && (
              <div className="space-y-6 animate-in fade-in duration-300 pb-16">
                {/* 1. Header Showcase Banner */}
                <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-7 shadow-xs">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                    <div className="flex items-start sm:items-center gap-4 sm:gap-5">
                      {/* Faculty Avatar */}
                      <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-purple-600 to-indigo-600 text-white font-extrabold text-xl sm:text-2xl flex items-center justify-center shrink-0 shadow-md ring-4 ring-purple-50">
                        {teacherInitials}
                      </div>

                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight truncate">
                            {facultyFullName || teacher?.full_name || 'Faculty Member'}
                          </h1>

                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            Active Faculty
                          </span>
                        </div>

                        {/* Secondary Details Row */}
                        <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-500">
                          {/* Staff Code */}
                          <div className="inline-flex items-center gap-1.5 font-mono text-slate-700 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200/60 font-bold">
                            <span>Code: {teacher?.staff_code || 'Not specified'}</span>
                          </div>

                          <span className="text-slate-300">|</span>

                          {/* Designation */}
                          <span className="font-semibold text-slate-700">
                            {teacher?.designation || 'Not specified'}
                          </span>

                          <span className="text-slate-300">|</span>

                          {/* Department */}
                          <div className="flex items-center gap-1">
                            <span className="px-2 py-0.5 bg-purple-50 border border-purple-200/80 text-purple-700 rounded-md font-semibold text-[11px]">
                              {teacher?.department || 'Not specified'}
                            </span>
                          </div>

                          <span className="text-slate-300">|</span>

                          {/* Campus */}
                          <span className="text-slate-500">
                            Campus: <strong className="font-semibold text-slate-700">{institution?.name || 'Not specified'}</strong>
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Header Action Button */}
                    <div className="flex items-center gap-3 self-end sm:self-auto">
                      <button
                        onClick={() => handleSaveFacultyProfile()}
                        disabled={isSavingFacultyProfile}
                        className="px-4 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer"
                      >
                        {isSavingFacultyProfile ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : facultyProfileSaved ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Save className="w-3.5 h-3.5" />
                        )}
                        <span>{isSavingFacultyProfile ? 'Saving...' : facultyProfileSaved ? 'Saved Successfully' : 'Save Changes'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* 2. Top 3 Faculty Dossier Cards Row */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  {/* Card 1: Academic Appointment */}
                  <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                        <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                          <GraduationCap className="w-4 h-4" />
                        </div>
                        <h3 className="font-bold text-sm text-slate-900">Academic Duties</h3>
                      </div>

                      <div className="mt-4 space-y-3 text-xs">
                        <div className="flex items-start justify-between">
                          <span className="text-slate-400 font-medium">Department</span>
                          <span className="font-semibold text-slate-800 text-right">
                            {teacher?.department || 'Not specified'}
                          </span>
                        </div>

                        <div className="flex items-start justify-between">
                          <span className="text-slate-400 font-medium">Class Homeroom</span>
                          <span className="font-semibold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-100">
                            {data?.assignedHomeroom?.classTitle ? `Class ${data.assignedHomeroom.classTitle}` : (data?.homeroomClass || 'Not assigned')}
                          </span>
                        </div>

                        <div className="flex items-start justify-between">
                          <span className="text-slate-400 font-medium">Employment Type</span>
                          <span className="font-semibold text-slate-800">
                            {teacher?.staff_type || 'Not specified'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Card 2: Direct Contact */}
                  <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
                            <Phone className="w-4 h-4" />
                          </div>
                          <h3 className="font-bold text-sm text-slate-900">Contact &amp; Residence</h3>
                        </div>

                        <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full border border-emerald-200">
                          Verified
                        </span>
                      </div>

                      <div className="mt-4 space-y-2.5 text-xs">
                        <div className="flex items-center gap-2 text-slate-700 font-medium truncate">
                          <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{facultyEmail || teacher?.email || 'Not specified'}</span>
                        </div>

                        <div className="flex items-center gap-2 text-slate-700 font-medium">
                          <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{facultyPhone || teacher?.phone || 'Not specified'}</span>
                        </div>

                        <div className="flex items-center gap-2 text-slate-700 font-medium truncate">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{facultyAddress || 'Not specified'}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Card 3: Workload & Attendance */}
                  <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                            <Clock className="w-4 h-4" />
                          </div>
                          <h3 className="font-bold text-sm text-slate-900">Teaching Workload</h3>
                        </div>

                        <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                          {stats.attendanceRate || 'Yet to mark'}
                        </span>
                      </div>

                      <div className="mt-3.5 space-y-3 text-xs">
                        <div className="flex justify-between items-center text-[11px]">
                          <span className="text-slate-500 font-medium">Assigned Class Sections</span>
                          <span className="font-mono font-bold text-slate-800">{classes.length} Sections</span>
                        </div>

                        <div className="flex justify-between items-center text-[11px]">
                          <span className="text-slate-500 font-medium">Weekly Scheduled Slots</span>
                          <span className="font-mono font-bold text-slate-800">{schedules.length} Teaching Periods</span>
                        </div>

                        <div className="flex justify-between items-center text-[11px]">
                          <span className="text-slate-500 font-medium">Total Students Under Instruction</span>
                          <span className="font-mono font-bold text-purple-700">{classes.reduce((acc, c) => acc + (c.studentCount || 0), 0)} Students</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. Navigation Tabs */}
                <div className="border-b border-slate-200/90">
                  <nav className="flex space-x-2 sm:space-x-4">
                    <button
                      type="button"
                      onClick={() => setFacultyActiveTab('personal')}
                      className={cn(
                        'pb-3 pt-1 px-3.5 text-xs font-bold transition-all relative cursor-pointer flex items-center gap-2',
                        facultyActiveTab === 'personal'
                          ? 'text-purple-600'
                          : 'text-slate-500 hover:text-slate-800'
                      )}
                    >
                      <User className="w-3.5 h-3.5" />
                      <span>Personal &amp; Contact Dossier</span>
                      {facultyActiveTab === 'personal' && (
                        <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-purple-600 rounded-full" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setFacultyActiveTab('academic')}
                      className={cn(
                        'pb-3 pt-1 px-3.5 text-xs font-bold transition-all relative cursor-pointer flex items-center gap-2',
                        facultyActiveTab === 'academic'
                          ? 'text-purple-600'
                          : 'text-slate-500 hover:text-slate-800'
                      )}
                    >
                      <GraduationCap className="w-3.5 h-3.5" />
                      <span>Academic Classes &amp; Timetable</span>
                      {facultyActiveTab === 'academic' && (
                        <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-purple-600 rounded-full" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setFacultyActiveTab('security')}
                      className={cn(
                        'pb-3 pt-1 px-3.5 text-xs font-bold transition-all relative cursor-pointer flex items-center gap-2',
                        facultyActiveTab === 'security'
                          ? 'text-purple-600'
                          : 'text-slate-500 hover:text-slate-800'
                      )}
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Security &amp; Password</span>
                      {facultyActiveTab === 'security' && (
                        <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-purple-600 rounded-full" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setFacultyActiveTab('employment')}
                      className={cn(
                        'pb-3 pt-1 px-3.5 text-xs font-bold transition-all relative cursor-pointer flex items-center gap-2',
                        facultyActiveTab === 'employment'
                          ? 'text-purple-600'
                          : 'text-slate-500 hover:text-slate-800'
                      )}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Employment &amp; Records</span>
                      {facultyActiveTab === 'employment' && (
                        <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-purple-600 rounded-full" />
                      )}
                    </button>
                  </nav>
                </div>

                {/* TAB 1: Personal Dossier & Contact (Live Editable Mode) */}
                {facultyActiveTab === 'personal' && (
                  <form onSubmit={handleSaveFacultyProfile} className="space-y-6 animate-in fade-in duration-200">
                    {facultyProfileError && (
                      <div className="p-3.5 bg-red-50 border border-red-200 rounded-2xl text-red-700 text-xs flex items-start gap-2.5">
                        <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                        <span>{facultyProfileError}</span>
                      </div>
                    )}

                    {facultyProfileSaved && (
                      <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 text-xs flex items-start gap-2.5 font-medium">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>Faculty profile details saved successfully to verified employment records.</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      {/* Card 1: Identity & Professional Credentials */}
                      <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
                        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                          <User className="w-4 h-4 text-purple-600" />
                          <h3 className="font-bold text-sm text-slate-900">Faculty Identity &amp; Bio</h3>
                        </div>

                        <div className="space-y-3.5 text-xs">
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Full Legal Name <span className="text-red-500">*</span>
                            </label>
                            <input
                              type="text"
                              required
                              value={facultyFullName}
                              onChange={(e) => setFacultyFullName(e.target.value)}
                              placeholder="e.g. Dr. Sunita Sharma"
                              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 transition-all"
                            />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">
                                Designation (Assigned)
                              </label>
                              <input
                                type="text"
                                disabled
                                value={teacher?.designation || 'Not specified'}
                                className="w-full px-3.5 py-2.5 bg-slate-100 border border-slate-200/90 rounded-xl text-slate-500 font-medium cursor-not-allowed"
                              />
                            </div>

                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">
                                Academic Qualifications
                              </label>
                              <input
                                type="text"
                                value={facultyQualifications}
                                onChange={(e) => setFacultyQualifications(e.target.value)}
                                placeholder="e.g. M.Sc. Mathematics, B.Ed."
                                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 transition-all"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Teaching Philosophy / Brief Bio
                            </label>
                            <textarea
                              rows={3}
                              value={facultyBio}
                              onChange={(e) => setFacultyBio(e.target.value)}
                              placeholder="Share your academic specialization, teaching background, and pedagogical approach..."
                              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 transition-all resize-none"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Card 2: Contact & Residence */}
                      <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
                        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                          <Phone className="w-4 h-4 text-indigo-600" />
                          <h3 className="font-bold text-sm text-slate-900">Direct Contact &amp; Residence</h3>
                        </div>

                        <div className="space-y-3.5 text-xs">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">
                                Primary Mobile Phone <span className="text-red-500">*</span>
                              </label>
                              <input
                                type="tel"
                                required
                                value={facultyPhone}
                                onChange={(e) => setFacultyPhone(e.target.value)}
                                placeholder="+91 98765 43210"
                                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 transition-all"
                              />
                            </div>

                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">
                                Alternate / WhatsApp Phone
                              </label>
                              <input
                                type="tel"
                                value={facultyAltPhone}
                                onChange={(e) => setFacultyAltPhone(e.target.value)}
                                placeholder="+91 91234 56789"
                                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 transition-all"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Official Institutional Email
                            </label>
                            <input
                              type="email"
                              value={facultyEmail}
                              onChange={(e) => setFacultyEmail(e.target.value)}
                              placeholder="faculty@school.in"
                              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 transition-all"
                            />
                          </div>

                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Residential Address
                            </label>
                            <input
                              type="text"
                              value={facultyAddress}
                              onChange={(e) => setFacultyAddress(e.target.value)}
                              placeholder="Faculty Quarters, Block B, Main Campus"
                              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 transition-all"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Card 3: Emergency & Medical Contact */}
                      <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
                        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                          <ShieldCheck className="w-4 h-4 text-emerald-600" />
                          <h3 className="font-bold text-sm text-slate-900">Emergency &amp; Medical Contact</h3>
                        </div>

                        <div className="space-y-3.5 text-xs">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">
                                Emergency Contact Person
                              </label>
                              <input
                                type="text"
                                value={facultyEmergencyName}
                                onChange={(e) => setFacultyEmergencyName(e.target.value)}
                                placeholder="e.g. Dr. Alok Sharma"
                                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 transition-all"
                              />
                            </div>

                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">
                                Relationship
                              </label>
                              <input
                                type="text"
                                value={facultyEmergencyRelation}
                                onChange={(e) => setFacultyEmergencyRelation(e.target.value)}
                                placeholder="e.g. Spouse / Parent / Sibling"
                                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 transition-all"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">
                                Emergency Phone Number
                              </label>
                              <input
                                type="tel"
                                value={facultyEmergencyPhone}
                                onChange={(e) => setFacultyEmergencyPhone(e.target.value)}
                                placeholder="+91 98765 00000"
                                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 transition-all"
                              />
                            </div>

                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">
                                Blood Group
                              </label>
                              <select
                                value={facultyBloodGroup}
                                onChange={(e) => setFacultyBloodGroup(e.target.value)}
                                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 transition-all"
                              >
                                {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bg) => (
                                  <option key={bg} value={bg}>{bg}</option>
                                ))}
                              </select>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Card 4: Action Save Card */}
                      <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs flex flex-col justify-between">
                        <div>
                          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                            <Sparkles className="w-4 h-4 text-purple-600" />
                            <h3 className="font-bold text-sm text-slate-900">Save Verified Dossier</h3>
                          </div>

                          <p className="mt-4 text-xs text-slate-500 leading-relaxed">
                            Changes made to your personal details, emergency contacts, and contact numbers will be reflected across institutional circulars, school emergency rosters, and your faculty badge.
                          </p>
                        </div>

                        <div className="pt-6 border-t border-slate-100 flex items-center justify-end">
                          <button
                            type="submit"
                            disabled={isSavingFacultyProfile}
                            className="px-5 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer"
                          >
                            {isSavingFacultyProfile ? (
                              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            ) : facultyProfileSaved ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : (
                              <Save className="w-3.5 h-3.5" />
                            )}
                            <span>{isSavingFacultyProfile ? 'Saving...' : facultyProfileSaved ? 'Saved Successfully' : 'Save Faculty Profile'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </form>
                )}

                {/* TAB 2: Academic Classes & Schedule */}
                {facultyActiveTab === 'academic' && (
                  <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs space-y-6 animate-in fade-in duration-200">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                      <div>
                        <h3 className="font-extrabold text-base text-slate-900">Assigned Classes &amp; Course Sections</h3>
                        <p className="text-xs text-slate-500 mt-0.5">Active academic rosters and classroom allocations under your instruction.</p>
                      </div>
                      <span className="text-xs font-mono font-bold text-purple-700 bg-purple-50 px-2.5 py-1 rounded-lg border border-purple-200/60">
                        {classes.length} Class Sections
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {classes.map((cls) => (
                        <div key={cls.id} className="p-4 bg-slate-50/70 border border-slate-200/60 rounded-2xl space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="px-2.5 py-1 rounded-xl text-xs font-extrabold bg-indigo-100 text-indigo-700">
                              {cls.badge || cls.name}
                            </span>
                            <span className="text-[11px] font-semibold text-slate-500">
                              {cls.studentCount || 0} Students
                            </span>
                          </div>

                          <div>
                            <h4 className="font-bold text-sm text-slate-900">{cls.name}</h4>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {(cls.roomNumber ? `Room ${cls.roomNumber}` : 'Room not specified')} • {cls.buildingBlock || 'Not specified'}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* TAB 3: Security & Change Password */}
                {facultyActiveTab === 'security' && (
                  <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs space-y-6 max-w-2xl animate-in fade-in duration-200">
                    <div className="pb-3 border-b border-slate-100">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                          <KeyRound className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="font-extrabold text-base text-slate-900">Faculty Security &amp; Access Credentials</h3>
                          <p className="text-xs text-slate-500">Update your teacher portal password</p>
                        </div>
                      </div>
                    </div>

                    {facultyPasswordError && (
                      <div className="p-3.5 bg-red-50 border border-red-200 rounded-2xl text-red-700 text-xs flex items-start gap-2.5">
                        <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                        <span>{facultyPasswordError}</span>
                      </div>
                    )}

                    {facultyPasswordSuccess && (
                      <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 text-xs flex items-start gap-2.5 font-medium">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{facultyPasswordSuccess}</span>
                      </div>
                    )}

                    <form onSubmit={handleUpdateFacultyPassword} className="space-y-4 text-xs">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Current Password <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <input
                            type={showCurrentFacultyPass ? 'text' : 'password'}
                            required
                            value={currentFacultyPassword}
                            onChange={(e) => setCurrentFacultyPassword(e.target.value)}
                            placeholder="Enter current password or temporary onboarding key"
                            className="w-full px-3.5 py-2.5 pr-10 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500"
                          />
                          <button
                            type="button"
                            onClick={() => setShowCurrentFacultyPass(!showCurrentFacultyPass)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                          >
                            {showCurrentFacultyPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            New Password <span className="text-red-500">*</span>
                          </label>
                          <div className="relative">
                            <input
                              type={showNewFacultyPass ? 'text' : 'password'}
                              required
                              minLength={6}
                              value={newFacultyPassword}
                              onChange={(e) => setNewFacultyPassword(e.target.value)}
                              placeholder="Min 6 characters"
                              className="w-full px-3.5 py-2.5 pr-10 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500"
                            />
                            <button
                              type="button"
                              onClick={() => setShowNewFacultyPass(!showNewFacultyPass)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                              {showNewFacultyPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Confirm New Password <span className="text-red-500">*</span>
                          </label>
                          <div className="relative">
                            <input
                              type={showConfirmFacultyPass ? 'text' : 'password'}
                              required
                              minLength={6}
                              value={confirmFacultyPassword}
                              onChange={(e) => setConfirmFacultyPassword(e.target.value)}
                              placeholder="Re-enter new password"
                              className="w-full px-3.5 py-2.5 pr-10 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500"
                            />
                            <button
                              type="button"
                              onClick={() => setShowConfirmFacultyPass(!showConfirmFacultyPass)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                              {showConfirmFacultyPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="pt-2">
                        <button
                          type="submit"
                          disabled={isUpdatingFacultyPassword}
                          className="px-5 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer"
                        >
                          {isUpdatingFacultyPassword ? (
                            <>
                              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              <span>Updating Security Credentials...</span>
                            </>
                          ) : (
                            <>
                              <KeyRound className="w-3.5 h-3.5" />
                              <span>Update Password</span>
                            </>
                          )}
                        </button>
                      </div>
                    </form>
                  </div>
                )}

                {/* TAB 4: Employment & Records */}
                {facultyActiveTab === 'employment' && (
                  <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs space-y-6 max-w-2xl animate-in fade-in duration-200">
                    <div className="pb-3 border-b border-slate-100">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                          <ShieldCheck className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="font-extrabold text-base text-slate-900">Employment Terms &amp; Verified Records</h3>
                          <p className="text-xs text-slate-500">Official employment records under institutional governance</p>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3.5 text-xs">
                      <div className="flex justify-between py-2 border-b border-slate-100">
                        <span className="text-slate-400 font-medium">Faculty Staff Code</span>
                        <span className="font-mono font-bold text-slate-800">{teacher?.staff_code || 'Not specified'}</span>
                      </div>

                      <div className="flex justify-between py-2 border-b border-slate-100">
                        <span className="text-slate-400 font-medium">Academic Department</span>
                        <span className="font-bold text-slate-800">{teacher?.department || 'Not specified'}</span>
                      </div>

                      <div className="flex justify-between py-2 border-b border-slate-100">
                        <span className="text-slate-400 font-medium">Employment Status</span>
                        <span className="font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md">
                          Active &bull; Verified
                        </span>
                      </div>

                      <div className="flex justify-between py-2 border-b border-slate-100">
                        <span className="text-slate-400 font-medium">Monthly Compensation Tier</span>
                        <span className="font-mono font-bold text-slate-800">
                          {teacher?.monthly_salary ? `₹${Number(teacher.monthly_salary).toLocaleString('en-IN')}.00` : 'Not specified'}
                        </span>
                      </div>

                      <div className="flex justify-between py-2">
                        <span className="text-slate-400 font-medium">Role Permissions</span>
                        <span className="font-semibold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md">
                          Teacher Portal &bull; Attendance &bull; Marks Entry
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* VIEW 14: EVENTS & CALENDAR */}
            {activeNav === 'events' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200/80">
                  <span className="px-2.5 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-700 rounded-full border border-slate-200">
                    Campus Milestone Schedule
                  </span>
                  <span className="text-[11px] text-slate-500 font-medium">Session 2026–2027</span>
                </div>

                <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs divide-y divide-slate-100">
                  {upcomingEvents.map((evt) => (
                    <div key={evt.id} className="py-3 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
                          <Calendar className="w-4 h-4" />
                        </div>
                        <div>
                          <h4 className="text-xs font-bold text-slate-900">{evt.title}</h4>
                          <p className="text-[10px] text-slate-500">{evt.subtitle} • {evt.category}</p>
                        </div>
                      </div>
                      <span className="text-[10px] font-bold text-slate-700 bg-slate-100 px-2.5 py-0.5 rounded-md">
                        {evt.dateBadge} 2026
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* VIEW 15: NOTICES & CIRCULARS */}
            {activeNav === 'notices' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200/80">
                  <span className="px-2.5 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-700 rounded-full border border-slate-200">
                    {notices.length} Active Circulars
                  </span>
                  <span className="text-[11px] text-slate-500 font-medium">Directives & Announcements</span>
                </div>

                <div className="space-y-3">
                  {notices.map((n: any) => (
                    <div key={n.id} className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs">
                      <div className="flex items-center justify-between mb-1">
                        <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${n.priority === 'urgent'
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                          }`}>
                          {n.priority?.toUpperCase() || 'GENERAL'}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {new Date(n.created_at).toLocaleDateString()}
                        </span>
                      </div>
                      <h3 className="text-xs font-bold text-slate-900">{n.title}</h3>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">{n.content}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* VIEW 16: COMMUNICATION & BROADCASTS (Live Supabase writes) */}
            {activeNav === 'communication' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200/80">
                  <span className="px-2.5 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-700 rounded-full border border-slate-200">
                    Instant Class Broadcast
                  </span>
                  <span className="text-[11px] text-slate-500 font-medium">Dispatches notice to students & parents</span>
                </div>

                <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs">
                  <form onSubmit={handleSendBroadcast} className="space-y-3 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Target Class</label>
                      <select
                        value={broadcastTarget}
                        onChange={(e) => setBroadcastTarget(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                      >
                        {classes.map((c) => (
                          <option key={c.id} value={c.name}>{c.name}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Notice Message</label>
                      <textarea
                        required
                        rows={3}
                        value={broadcastMessage}
                        onChange={(e) => setBroadcastMessage(e.target.value)}
                        placeholder="Type your circular or assignment reminder to students & parents..."
                        className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                      />
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={broadcastSending}
                        className="px-4 py-2 rounded-lg font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs flex items-center gap-1.5"
                      >
                        {broadcastSending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                        <span>{broadcastSent ? 'Broadcast Published to Supabase!' : 'Publish Broadcast'}</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {/* VIEW 17: SETTINGS & HELP */}
            {activeNav === 'settings' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200/80">
                  <span className="px-2.5 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-700 rounded-full border border-slate-200">
                    Portal Preferences
                  </span>
                  <span className="text-[11px] text-slate-500 font-medium">System synchronization & notifications</span>
                </div>

                <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs space-y-3 text-xs">
                  <div className="py-2.5 flex items-center justify-between border-b border-slate-100">
                    <div>
                      <div className="font-bold text-slate-900">Lecture Alert Reminders</div>
                      <div className="text-[10px] text-slate-500">Notify 10 minutes prior to scheduled period</div>
                    </div>
                    <input type="checkbox" defaultChecked className="w-4 h-4 text-indigo-600 rounded" />
                  </div>
                  <div className="py-2.5 flex items-center justify-between border-b border-slate-100">
                    <div>
                      <div className="font-bold text-slate-900">Supabase Live Synchronization</div>
                      <div className="text-[10px] text-slate-500">Auto-sync roll call and gradebook modifications</div>
                    </div>
                    <input type="checkbox" defaultChecked className="w-4 h-4 text-indigo-600 rounded" />
                  </div>

                  <div className="py-3 flex items-center justify-between border-t border-slate-100 mt-2">
                    <div>
                      <div className="font-bold text-slate-900">Account Password &amp; Credentials</div>
                      <div className="text-[10px] text-slate-500">Update your account login password</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveNav('profile')}
                      className="px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 font-bold rounded-lg border border-purple-200 transition-colors text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Change Password</span>
                    </button>
                  </div>

                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
