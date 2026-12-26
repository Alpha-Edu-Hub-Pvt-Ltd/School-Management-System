'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  Plus, X, Loader2, RefreshCw, Trash2, CheckCircle2,
  AlertCircle, ExternalLink, Search, Copy, UserPlus,
  ArrowRightLeft, ArrowLeft, Hash, Clock, Send, Mail, CreditCard, Activity, Settings2, FileSpreadsheet
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';
import { useRoleAuth } from '@/context/RoleAuthContext';
import { FloatingActionDock } from '@/components/institution/FloatingActionDock';
import { ClassWorkspaceModals } from '@/components/institution/classes/ClassWorkspaceModals';
import { ClassAcademicsTab, ClassTimetableTab } from '@/components/institution/classes/ClassAcademicsAndTimetableTabs';
import { ClassSetupPanel, BatchConfigurePayload } from '@/components/institution/classes/ClassSetupPanel';
import { ClassActivityAndExportsTab } from '@/components/institution/classes/ClassActivityAndExportsTab';
import { ClassExportModal } from '@/components/institution/classes/ClassExportModal';
import { AcademicSettingsWorkspace } from '@/components/institution/classes/AcademicSettingsWorkspace';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

function extractGradeNumber(grade: string): number {
  const lower = String(grade || '').trim().toLowerCase();
  if (lower === 'nursery') return -2;
  if (lower === 'lkg') return -1;
  if (lower === 'ukg') return 0;
  const m = lower.match(/(\d+)/);
  return m ? parseInt(m[1], 10) : -10;
}

function compareByRollNumber(
  a: { roll_number?: string | number | null; student_name?: string | null },
  b: { roll_number?: string | number | null; student_name?: string | null }
): number {
  const ra = String(a.roll_number ?? '').trim();
  const rb = String(b.roll_number ?? '').trim();
  if (!ra && !rb) {
    return String(a.student_name || '').localeCompare(String(b.student_name || ''), undefined, {
      sensitivity: 'base',
    });
  }
  if (!ra) return 1;
  if (!rb) return -1;
  const cmp = ra.localeCompare(rb, undefined, { numeric: true, sensitivity: 'base' });
  if (cmp !== 0) return cmp;
  return String(a.student_name || '').localeCompare(String(b.student_name || ''), undefined, {
    sensitivity: 'base',
  });
}

export default function ClassesDirectoryPage() {
  const { institution } = useInstitution();
  const { role } = useRoleAuth();
  const canAdministerClasses = !role || role === 'institution_admin' || role === 'super_admin';

  const [loading, setLoading] = useState(true);
  const [classes, setClasses] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [enrollments, setEnrollments] = useState<any[]>([]);
  const [invitations, setInvitations] = useState<any[]>([]);
  const [periodSlots, setPeriodSlots] = useState<any[]>([]);
  const [timetableSlots, setTimetableSlots] = useState<any[]>([]);
  const [subjectsCatalog, setSubjectsCatalog] = useState<any[]>([]);
  const [classSubjects, setClassSubjects] = useState<any[]>([]);
  const [examinations, setExaminations] = useState<any[]>([]);
  const [studentExamMarks, setStudentExamMarks] = useState<any[]>([]);
  const [studentLeaves, setStudentLeaves] = useState<any[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  const [selectedClassId, setSelectedClassId] = useState('');
  const [activeSessionYear, setActiveSessionYear] = useState('');
  const [mainTab, setMainTab] = useState<'roster' | 'academics' | 'timetable' | 'activity'>('roster');
  const [showAcademicSettings, setShowAcademicSettings] = useState(false);

  const [inlineError, setInlineError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Modals & Drawers
  const [isGradeSetupOpen, setIsGradeSetupOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);

  // Add Students Drawer
  const [isAddDrawerOpen, setIsAddDrawerOpen] = useState(false);
  const [addSearch, setAddSearch] = useState('');
  const [selectedAddIds, setSelectedAddIds] = useState<Record<string, boolean>>({});

  // Transfer Active Students Modal (Hidden behind toolbar toggle until toggled)
  const [transferMode, setTransferMode] = useState(false);
  const [selectedRosterIds, setSelectedRosterIds] = useState<Record<string, boolean>>({});
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [transferTargetClassId, setTransferTargetClassId] = useState('');

  // Roster Search & Child Pulse Drawer + Export Modal
  const [rosterSearch, setRosterSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [inspectedStudent, setInspectedStudent] = useState<any | null>(null);

  // Academics State (Homeroom + Subjects Chip Editor + Room + Capacity + Fee Plan)
  const [academicsForm, setAcademicsForm] = useState({
    class_label: '',
    room_number: '',
    academic_year: '',
    max_capacity: '' as string | number,
    homeroom_teacher_id: '',
    subjects: [] as string[],
  });
  const [subjectDraft, setSubjectDraft] = useState('');
  const [curriculumForm, setCurriculumForm] = useState({
    subject_id: '',
    subject_name: '',
    teacher_id: '',
    max_marks: 100,
    passing_marks: 33,
    periods_per_week: 5,
  });
  const [feeForm, setFeeForm] = useState({
    tuition_fee: 0,
    development_fee: 0,
    laboratory_fee: 0,
    library_fee: 0,
    sports_activity_fee: 0,
  });

  // Timetable Cell Editor Modal
  const [editingCell, setEditingCell] = useState<{ day: string; period: any; existing?: any } | null>(null);
  const [slotForm, setSlotForm] = useState({
    subject: '',
    subject_id: '',
    teacher_id: '',
    room_number: '',
    status: 'draft' as 'draft' | 'published',
  });

  const notify = (text: string, type: 'success' | 'error' = 'success') => {
    if (type === 'error') {
      setInlineError(text);
    } else {
      setInlineError(null);
    }
    setToast({ text, type });
    setTimeout(() => setToast(null), 4000);
  };

  // Esc closes any open drawer or modal
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsGradeSetupOpen(false);
        setDeleteTarget(null);
        setIsAddDrawerOpen(false);
        setIsTransferOpen(false);
        setEditingCell(null);
        setInspectedStudent(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/institution/classes');
      const json = await res.json();
      if (json.success) {
        if (json.currentAcademicYear) setActiveSessionYear(json.currentAcademicYear);
        const list = json.classes || [];
        setClasses(list);
        setStudents(json.students || []);
        setTeachers(json.teachers || []);
        setEnrollments(json.enrollments || []);
        setInvitations(json.invitations || []);
        setPeriodSlots(json.periodSlots || []);
        setTimetableSlots(json.timetableSlots || []);
        setSubjectsCatalog(json.subjectsCatalog || []);
        setClassSubjects(json.classSubjects || []);
        setExaminations(json.examinations || []);
        setStudentExamMarks(json.studentExamMarks || []);
        setStudentLeaves(json.studentLeaves || []);
        setAttendanceRecords(json.attendanceRecords || []);
        setAuditLogs(json.auditLogs || []);
        if (list.length > 0 && (!selectedClassId || !list.some((c: any) => c.id === selectedClassId))) {
          setSelectedClassId(list[0].id);
        }
      } else {
        setInlineError(json.error || 'Failed to load classes');
      }
    } catch (err: any) {
      setInlineError(err?.message || 'Unable to load classes from database');
    } finally {
      setLoading(false);
    }
  };

  const fetchDataRef = React.useRef(fetchData);
  fetchDataRef.current = fetchData;

  useEffect(() => {
    fetchDataRef.current();
  }, [institution?.id]);

  // Support deep link from Cmd+K search or Faculty roster (?classId=...&tab=academics)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      const cid = sp.get('classId');
      if (cid && classes.some((c) => c.id === cid)) {
        setSelectedClassId(cid);
      }
      const tab = sp.get('tab');
      if (tab === 'roster' || tab === 'academics' || tab === 'timetable' || tab === 'activity') {
        setMainTab(tab);
      }
    }
  }, [classes]);

  const groupedGrades = useMemo(() => {
    const map = new Map<string, any[]>();
    classes.forEach((cls) => {
      const g = cls.class_grade || 'Unassigned';
      const arr = map.get(g) || [];
      arr.push(cls);
      map.set(g, arr);
    });
    return Array.from(map.entries())
      .map(([grade, sections]) => ({
        grade,
        sections: [...sections].sort((a, b) =>
          String(a.section || '').localeCompare(String(b.section || ''))
        ),
      }))
      .sort((a, b) => {
        const na = extractGradeNumber(a.grade);
        const nb = extractGradeNumber(b.grade);
        if (na !== nb) return nb - na;
        return a.grade.localeCompare(b.grade);
      });
  }, [classes]);

  const existingGradesSet = useMemo(
    () => new Set(groupedGrades.map((g) => g.grade.toLowerCase())),
    [groupedGrades]
  );

  const currentClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) || classes[0] || null,
    [classes, selectedClassId]
  );

  // Map teacherId -> class assigned as homeroom (to show conflicts before clicking save)
  const teacherHomeroomMap = useMemo(() => {
    const map = new Map<string, any>();
    classes.forEach((c) => {
      if (c.homeroom_teacher_id) map.set(c.homeroom_teacher_id, c);
    });
    return map;
  }, [classes]);

  // Sync forms when current class changes
  useEffect(() => {
    if (!currentClass) return;
    setInlineError(null);
    setSelectedRosterIds({});
    setRosterSearch('');
    setSearchOpen(false);
    setInspectedStudent(null);
    const fs = currentClass.fee_structure;
    setFeeForm({
      tuition_fee: Number(fs?.tuition_fee || 0),
      development_fee: Number(fs?.development_fee || 0),
      laboratory_fee: Number(fs?.laboratory_fee || 0),
      library_fee: Number(fs?.library_fee || 0),
      sports_activity_fee: Number(fs?.sports_activity_fee || 0),
    });
    setAcademicsForm({
      class_label: currentClass.class_label || `${currentClass.class_grade}-${currentClass.section}`,
      room_number: currentClass.room_number || '',
      academic_year: currentClass.academic_year || activeSessionYear,
      max_capacity: currentClass.max_capacity ?? '',
      homeroom_teacher_id: currentClass.homeroom_teacher_id || '',
      subjects: Array.isArray(currentClass.subjects) ? currentClass.subjects : [],
    });
  }, [currentClass, activeSessionYear]);

  const studentById = useMemo(() => {
    const map = new Map<string, any>();
    students.forEach((s) => map.set(s.id, s));
    return map;
  }, [students]);

  const classEnrollments = useMemo(() => {
    if (!currentClass) return [];
    const fromTable = enrollments.filter((e) => e.class_id === currentClass.id);
    const seenIds = new Set(fromTable.map((e) => e.student_id));
    const fallbackDirect = students
      .filter((s) => s.class_id === currentClass.id && !seenIds.has(s.id))
      .map((s) => ({
        id: `stu-${s.id}`,
        student_id: s.id,
        student_name: s.full_name,
        student_code: s.student_code,
        roll_number: s.roll_number,
        status: 'ACTIVE',
        _directOnly: true,
      }));
    return [...fromTable, ...fallbackDirect].map((e) => ({
      ...e,
      student: studentById.get(e.student_id) || null,
    }));
  }, [enrollments, students, studentById, currentClass]);

  const activeRoster = useMemo(
    () =>
      classEnrollments
        .filter((e) => e.status === 'ACTIVE')
        .sort(compareByRollNumber),
    [classEnrollments]
  );

  const classAssignmentsCount = Number(currentClass?.assignments_count || 0);

  const rosterSummary = useMemo(() => {
    let attSum = 0;
    let attCount = 0;
    let lowAttCount = 0;
    let attemptedTotal = 0;
    let examSum = 0;
    let examCount = 0;
    let feeDueCount = 0;
    let alertsCount = 0;

    activeRoster.forEach((en) => {
      const stu = en.student;
      if (!stu) return;
      const attPct = stu.attendance_metrics?.percentage;
      if (attPct !== null && attPct !== undefined && !Number.isNaN(Number(attPct))) {
        attSum += Number(attPct);
        attCount += 1;
        if (Number(attPct) < 75) lowAttCount += 1;
      }
      attemptedTotal += Number(stu.assignment_metrics?.attempted_count || 0);
      const exPct = stu.exam_metrics?.avg_percentage;
      if (exPct !== null && exPct !== undefined && !Number.isNaN(Number(exPct))) {
        examSum += Number(exPct);
        examCount += 1;
      }
      if (stu.fee_status !== 'paid' || Number(stu.fee_amount_due || 0) > 0) feeDueCount += 1;
      if ((stu.discipline_metrics?.open_grievances || 0) > 0 || (stu.leave_metrics?.pending_count || 0) > 0) {
        alertsCount += 1;
      }
    });

    const expectedAttempts = classAssignmentsCount * activeRoster.length;
    return {
      avgAttPct: attCount > 0 ? Math.round((attSum / attCount) * 10) / 10 : null,
      lowAttCount,
      attemptedTotal,
      expectedAttempts,
      attemptRatePct: expectedAttempts > 0 ? Math.min(100, Math.round((attemptedTotal / expectedAttempts) * 100)) : null,
      avgExamPct: examCount > 0 ? Math.round((examSum / examCount) * 10) / 10 : null,
      feeDueCount,
      alertsCount,
    };
  }, [activeRoster, classAssignmentsCount]);

  const filteredActiveRoster = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    if (!q) return activeRoster;
    return activeRoster.filter((en) => (
      String(en.student_name || '').toLowerCase().includes(q) ||
      String(en.student_code || '').toLowerCase().includes(q) ||
      String(en.roll_number || '').toLowerCase().includes(q)
    ));
  }, [activeRoster, rosterSearch]);

  const activeRosterStudents = useMemo(
    () => activeRoster.map((en) => en.student).filter(Boolean),
    [activeRoster]
  );

  const pendingStudentInvites = useMemo(
    () =>
      currentClass
        ? invitations.filter(
            (i) => i.class_id === currentClass.id && i.invitee_type === 'STUDENT' && i.status === 'PENDING'
          )
        : [],
    [invitations, currentClass]
  );

  // Unassigned universal students (class_id IS NULL) for Add Students Drawer
  const unassignedStudents = useMemo(() => {
    const q = addSearch.toLowerCase().trim();
    return students.filter((s) => {
      if (s.class_id) return false;
      if (!q) return true;
      return (
        String(s.full_name || '').toLowerCase().includes(q) ||
        String(s.student_code || '').toLowerCase().includes(q) ||
        String(s.student_email || '').toLowerCase().includes(q)
      );
    });
  }, [students, addSearch]);

  const selectedAddList = useMemo(
    () => unassignedStudents.filter((s) => selectedAddIds[s.id]),
    [unassignedStudents, selectedAddIds]
  );

  const selectedTransferIds = useMemo(
    () => activeRoster.filter((e) => selectedRosterIds[e.student_id]).map((e) => e.student_id),
    [activeRoster, selectedRosterIds]
  );

  // Class Timetable Slots
  const classTimetableSlots = useMemo(() => {
    if (!currentClass) return [];
    const normG = String(currentClass.class_grade || '').replace(/^Class\s*/i, '').trim().toLowerCase();
    return timetableSlots.filter(
      (s) =>
        s.class_id === currentClass.id ||
        (String(s.grade || '').replace(/^Class\s*/i, '').trim().toLowerCase() === normG &&
          String(s.section || '').toUpperCase() === String(currentClass.section || '').toUpperCase())
    );
  }, [timetableSlots, currentClass]);

  const classTimetableStatus: 'published' | 'draft' | 'empty' = useMemo(() => {
    if (classTimetableSlots.length === 0) return 'empty';
    return classTimetableSlots.every((s) => s.status === 'published') ? 'published' : 'draft';
  }, [classTimetableSlots]);

  const distinctRooms = useMemo(() => {
    const set = new Set<string>();
    classes.forEach((c) => {
      if (c.room_number) set.add(String(c.room_number).trim());
    });
    if (academicsForm.room_number) set.add(academicsForm.room_number.trim());
    return Array.from(set).sort();
  }, [classes, academicsForm.room_number]);

  // Availability lookup for currently open (day, period) cell across all OTHER classes
  const slotOccupancy = useMemo(() => {
    const busyTeachers = new Map<string, string>();
    const busyRooms = new Map<string, string>();
    if (!editingCell || !currentClass) return { busyTeachers, busyRooms };

    const normG = String(currentClass.class_grade || '').replace(/^Class\s*/i, '').trim().toLowerCase();
    timetableSlots.forEach((s) => {
      if (s.is_break) return;
      if (s.day_of_week !== editingCell.day || Number(s.period_number) !== Number(editingCell.period.slot_order)) {
        return;
      }
      const sameClass =
        s.class_id === currentClass.id ||
        (String(s.grade || '').replace(/^Class\s*/i, '').trim().toLowerCase() === normG &&
          String(s.section || '').toUpperCase() === String(currentClass.section || '').toUpperCase());
      if (sameClass) return;

      if (s.teacher_id) busyTeachers.set(s.teacher_id, s.class_name || `${s.grade}-${s.section}`);
      if (s.room_number && s.room_number !== 'TBD') busyRooms.set(s.room_number, s.class_name || `${s.grade}-${s.section}`);
    });
    return { busyTeachers, busyRooms };
  }, [editingCell, currentClass, timetableSlots]);

  // API Handlers
  const handleConfigureGrades = async (payload: BatchConfigurePayload) => {
    if (!payload.grades || payload.grades.length === 0) {
      notify('Select at least one grade', 'error');
      return;
    }
    try {
      setBusy('configure');
      const res = await fetch('/api/institution/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'configure_grades', ...payload }),
      });
      const json = await res.json();
      if (json.success) {
        setIsGradeSetupOpen(false);
        if (json.classes?.[0]?.id) setSelectedClassId(json.classes[0].id);
        notify(json.message);
        await fetchData();
      } else {
        notify(json.error || 'Setup failed', 'error');
      }
    } catch (err: any) {
      notify(err?.message || 'Unable to save grades', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleAutoAddSection = async (grade: string) => {
    try {
      setBusy(`add-${grade}`);
      const res = await fetch('/api/institution/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'auto_add_section', class_grade: grade }),
      });
      const json = await res.json();
      if (json.success) {
        if (json.classItem?.id) setSelectedClassId(json.classItem.id);
        notify(json.message);
        await fetchData();
      } else {
        notify(json.error || 'Failed to add section', 'error');
      }
    } catch (err: any) {
      notify(err?.message || 'Unable to add section', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleAddStudentsAction = async (mode: 'invite' | 'direct') => {
    if (!currentClass || selectedAddList.length === 0) return;
    try {
      setBusy(mode);
      const res = await fetch('/api/institution/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          mode === 'invite'
            ? {
                action: 'batch_invite',
                class_id: currentClass.id,
                invitees: selectedAddList.map((stu) => ({
                  invitee_type: 'STUDENT',
                  invitee_id: stu.id,
                  invitee_name: stu.full_name,
                  invitee_email: stu.student_email || '',
                  role: 'STUDENT',
                  roll_number: stu.roll_number || null,
                })),
              }
            : {
                action: 'batch_enroll_direct',
                class_id: currentClass.id,
                students: selectedAddList.map((stu) => ({
                  student_id: stu.id,
                  roll_number: stu.roll_number || null,
                })),
              }
        ),
      });
      const json = await res.json();
      if (json.success) {
        setSelectedAddIds({});
        setIsAddDrawerOpen(false);
        notify(json.message);
        await fetchData();
      } else {
        notify(json.error || 'Action failed', 'error');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleAutoRollNumbers = async () => {
    if (!currentClass) return;
    try {
      setBusy('autoroll');
      const res = await fetch('/api/institution/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'auto_roll_numbers', class_id: currentClass.id }),
      });
      const json = await res.json();
      if (json.success) {
        notify(json.message);
        await fetchData();
      } else {
        notify(json.error || 'Failed', 'error');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleTransferStudents = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentClass || !transferTargetClassId || selectedTransferIds.length === 0) return;
    try {
      setBusy('transfer');
      const res = await fetch('/api/institution/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'transfer_students',
          source_class_id: currentClass.id,
          target_class_id: transferTargetClassId,
          student_ids: selectedTransferIds,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setIsTransferOpen(false);
        setSelectedRosterIds({});
        notify(json.message);
        await fetchData();
      } else {
        notify(json.error || 'Transfer failed', 'error');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleCopyInviteCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleCancelInvitation = async (invitationId: string) => {
    const res = await fetch('/api/institution/classes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'cancel_invitation', invitation_id: invitationId }),
    });
    const json = await res.json();
    if (json.success) {
      notify('Cancelled');
      await fetchData();
    }
  };

  const handleSaveAcademics = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentClass) return;
    try {
      setBusy('academics');
      const hrRes = await fetch('/api/institution/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'assign_homeroom',
          class_id: currentClass.id,
          homeroom_teacher_id: academicsForm.homeroom_teacher_id || null,
          transfer_homeroom: false,
        }),
      }).then((r) => r.json());

      if (!hrRes.success) {
        notify(hrRes.error || 'Homeroom conflict', 'error');
        return;
      }

      const updRes = await fetch('/api/institution/classes', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: currentClass.id,
          class_label: academicsForm.class_label,
          room_number: academicsForm.room_number,
          academic_year: academicsForm.academic_year,
          max_capacity: academicsForm.max_capacity === '' ? null : Number(academicsForm.max_capacity),
        }),
      }).then((r) => r.json());

      if (updRes.success) {
        notify('Academics saved');
        await fetchData();
      } else {
        notify(updRes.error || 'Save failed', 'error');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleInviteHomeroomTeacher = async () => {
    if (!currentClass || !academicsForm.homeroom_teacher_id) {
      notify('Select faculty first', 'error');
      return;
    }
    const t = teachers.find((x) => x.id === academicsForm.homeroom_teacher_id);
    if (!t) return;
    try {
      setBusy('invite_hr');
      const res = await fetch('/api/institution/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'batch_invite',
          class_id: currentClass.id,
          invitees: [
            {
              invitee_type: 'TEACHER',
              invitee_id: t.id,
              invitee_name: t.full_name,
              invitee_email: t.email,
              role: 'HOMEROOM',
              subjects: academicsForm.subjects,
            },
          ],
        }),
      });
      const json = await res.json();
      if (json.success) notify('Homeroom invite sent');
      else notify(json.error || 'Invite failed', 'error');
      await fetchData();
    } finally {
      setBusy(null);
    }
  };

  const handleSaveFeeStructure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentClass) return;
    try {
      setBusy('fees');
      const res = await fetch('/api/institution/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_fee_structure',
          class_id: currentClass.id,
          class_grade: currentClass.class_grade,
          academic_year: currentClass.academic_year,
          ...feeForm,
        }),
      });
      const json = await res.json();
      if (json.success) {
        notify(json.message);
        await fetchData();
      } else {
        notify(json.error || 'Save failed', 'error');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentClass || !editingCell || !slotForm.subject || !slotForm.teacher_id) return;
    const t = teachers.find((x) => x.id === slotForm.teacher_id);
    try {
      setBusy('save_slot');
      const res = await fetch('/api/institution/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_class_slot',
          class_id: currentClass.id,
          day_of_week: editingCell.day,
          period_number: editingCell.period.slot_order,
          start_time: editingCell.period.start_time,
          end_time: editingCell.period.end_time,
          subject: slotForm.subject,
          subject_id: slotForm.subject_id || null,
          teacher_id: slotForm.teacher_id,
          teacher_name: t?.full_name || 'Faculty',
          room_number: currentClass.room_number || 'TBD',
          status: slotForm.status,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setEditingCell(null);
        notify(json.message);
        await fetchData();
      } else {
        notify(json.error || 'Conflict detected', 'error');
      }
    } finally {
      setBusy(null);
    }
  };

  const currentClassSubjects = useMemo(() => {
    if (!currentClass) return [];
    return classSubjects.filter((cs) => cs.class_id === currentClass.id);
  }, [classSubjects, currentClass]);

  const handleSeedStandardSubjects = async () => {
    try {
      setBusy('seed_sub');
      const res = await fetch('/api/institution/subjects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'seed_defaults' }),
      });
      const json = await res.json();
      if (json.success) {
        notify(json.message);
        await fetchData();
      } else {
        notify(json.error || 'Failed to seed subjects', 'error');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleMapClassSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentClass) return;
    if (!curriculumForm.subject_id && !curriculumForm.subject_name.trim()) {
      return notify('Choose or enter a subject', 'error');
    }
    try {
      setBusy('map_sub');
      const res = await fetch('/api/institution/subjects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'assign_class_subject',
          class_id: currentClass.id,
          subject_id: curriculumForm.subject_id || null,
          subject_name: curriculumForm.subject_name.trim() || null,
          teacher_id: curriculumForm.teacher_id || null,
          max_marks: curriculumForm.max_marks,
          passing_marks: curriculumForm.passing_marks,
          periods_per_week: curriculumForm.periods_per_week,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setCurriculumForm({ subject_id: '', subject_name: '', teacher_id: '', max_marks: 100, passing_marks: 33, periods_per_week: 5 });
        notify(json.message);
        await fetchData();
      } else {
        notify(json.error || 'Mapping failed', 'error');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleRemoveClassSubject = async (classSubjectId: string) => {
    try {
      setBusy('del_sub');
      const res = await fetch(`/api/institution/subjects?class_subject_id=${classSubjectId}`, { method: 'DELETE' });
      const json = await res.json();
      if (json.success) {
        notify(json.message);
        await fetchData();
      } else {
        notify(json.error || 'Remove failed', 'error');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleClearSlot = async () => {
    if (!editingCell?.existing?.id) return;
    try {
      setBusy('clear_slot');
      const res = await fetch('/api/institution/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_class_slot', slot_id: editingCell.existing.id }),
      });
      const json = await res.json();
      if (json.success) {
        setEditingCell(null);
        notify('Slot cleared');
        await fetchData();
      }
    } finally {
      setBusy(null);
    }
  };

  const handleToggleTimetablePublish = async () => {
    if (!currentClass) return;
    const targetStatus = classTimetableStatus === 'published' ? 'draft' : 'published';
    try {
      setBusy('pub_tt');
      const res = await fetch('/api/institution/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'publish_class_timetable',
          class_id: currentClass.id,
          status: targetStatus,
        }),
      });
      const json = await res.json();
      if (json.success) {
        notify(json.message);
        await fetchData();
      } else {
        notify(json.error || 'Update failed', 'error');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setBusy('delete');
      const res = await fetch(`/api/institution/classes?id=${deleteTarget.id}`, { method: 'DELETE' });
      const json = await res.json();
      if (json.success) {
        if (selectedClassId === deleteTarget.id) setSelectedClassId('');
        setDeleteTarget(null);
        notify('Class deleted');
        await fetchData();
      } else {
        notify(json.error || 'Delete failed', 'error');
      }
    } finally {
      setBusy(null);
    }
  };

  const openGradeSetupModal = () => {
    setIsGradeSetupOpen(true);
  };

  const addSubjectChip = () => {
    const clean = subjectDraft.trim();
    if (!clean) return;
    if (!academicsForm.subjects.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setAcademicsForm((prev) => ({ ...prev, subjects: [...prev.subjects, clean] }));
    }
    setSubjectDraft('');
  };

  const totalFeePreview =
    Number(feeForm.tuition_fee || 0) +
    Number(feeForm.development_fee || 0) +
    Number(feeForm.laboratory_fee || 0) +
    Number(feeForm.library_fee || 0) +
    Number(feeForm.sports_activity_fee || 0);

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-12">
      {toast && (
        <div
          role="alert"
          className={cn(
            'fixed top-6 right-6 z-50 px-4 py-3 rounded-2xl shadow-lg flex items-center gap-2 text-xs font-semibold border',
            toast.type === 'success' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-red-50 text-red-800 border-red-200'
          )}
        >
          {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <AlertCircle className="w-4 h-4 text-red-600" />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Floating Action Dock */}
      <FloatingActionDock>
        {showAcademicSettings && (
          <button
            type="button"
            onClick={() => setShowAcademicSettings(false)}
            className="px-3 py-1.5 rounded-full hover:bg-slate-100 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
        )}
        {canAdministerClasses && (
          <button
            type="button"
            onClick={() => setShowAcademicSettings((prev) => !prev)}
            aria-pressed={showAcademicSettings}
            className={cn(
              'px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors',
              showAcademicSettings
                ? 'bg-slate-900 text-white'
                : 'hover:bg-slate-100 text-slate-700 hover:text-[#185adb]'
            )}
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>Academic Settings</span>
          </button>
        )}
        {canAdministerClasses && classes.length > 0 && !showAcademicSettings && (
          <button
            type="button"
            onClick={() => {
              const next = !transferMode;
              setTransferMode(next);
              if (!next) {
                setSelectedRosterIds({});
                setIsTransferOpen(false);
              }
            }}
            className={cn(
              'p-2 rounded-full cursor-pointer transition-colors',
              transferMode
                ? 'bg-sky-100 text-[#185adb]'
                : 'hover:bg-slate-100 text-slate-500'
            )}
            title={transferMode ? 'Exit Transfer Mode' : 'Toggle Student Transfer Mode'}
            aria-pressed={transferMode}
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          onClick={fetchData}
          className="p-2 rounded-full hover:bg-slate-100 text-slate-600 cursor-pointer"
          title="Refresh"
        >
          <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
        </button>
        {currentClass && !showAcademicSettings && (
          <button
            type="button"
            onClick={() => setIsExportModalOpen(true)}
            className="p-2 rounded-full hover:bg-slate-100 text-slate-600 hover:text-emerald-700 cursor-pointer transition-colors"
            title="Export Class Sheet & Results"
            aria-label="Export Class Sheet & Results"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
          </button>
        )}
        {canAdministerClasses && currentClass && !showAcademicSettings && (
          <button
            type="button"
            onClick={() => {
              setAddSearch('');
              setSelectedAddIds({});
              setIsAddDrawerOpen(true);
            }}
            className="px-3 py-1.5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <UserPlus className="w-3.5 h-3.5 text-[#185adb]" />
            <span>Add Students</span>
          </button>
        )}
        {canAdministerClasses && classes.length > 0 && !showAcademicSettings && (
          <button
            onClick={openGradeSetupModal}
            className="px-3.5 py-1.5 rounded-full bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Sections</span>
          </button>
        )}
      </FloatingActionDock>

      {/* Inline Constraint Error Banner */}
      {inlineError && (
        <div className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{inlineError}</span>
          </div>
          <button onClick={() => setInlineError(null)} className="text-red-500 hover:text-red-700 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Dedicated Full-Page Academic Settings Mode or Main Classes Workspace */}
      {showAcademicSettings ? (
        <AcademicSettingsWorkspace
          onBackToClasses={() => setShowAcademicSettings(false)}
          onUpdated={fetchData}
        />
      ) : loading && classes.length === 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[232px_minmax(0,1fr)] gap-4 items-start">
          <div className="space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="bg-white rounded-xl border border-slate-200 p-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="h-3.5 w-16 skel-bar" />
                  <div className="h-4 w-8 skel-bar rounded-full" />
                </div>
                <div className="h-11 w-full rounded-lg border border-slate-200/80 px-2.5 flex items-center justify-between">
                  <div className="h-3 w-20 skel-bar" />
                  <div className="h-3.5 w-8 skel-bar" />
                </div>
              </div>
            ))}
          </div>
          <div className="min-w-0 bg-white rounded-xl border border-slate-200 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="h-4 w-36 skel-bar" />
              <div className="h-7 w-24 skel-bar rounded-lg" />
            </div>
            <div className="divide-y divide-slate-100">
              {[1, 2, 3, 4].map((r) => (
                <div key={r} className="px-5 py-3.5 flex items-center gap-5">
                  <div className="h-3.5 w-12 skel-bar" />
                  <div className="h-3.5 w-36 skel-bar" />
                  <div className="h-3.5 w-20 skel-bar ml-auto" />
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : classes.length === 0 ? (
        /* ONE-GO INITIAL SCHOOL CLASS SETUP (Pre-Primary to Class 12 + Sections + Rooms) */
        <ClassSetupPanel
          mode="onboarding"
          existingGradeSet={existingGradesSet}
          sessionYear={activeSessionYear}
          busy={busy === 'configure'}
          onSubmit={handleConfigureGrades}
        />
      ) : (
        /* COMPACT GRADE-GROUPED LIST + SPACIOUS CLASS WORKSPACE */
        <div className="grid grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[232px_minmax(0,1fr)] gap-4 items-start">
          {/* Left: Compact Grade & Section Selector */}
          <div className="space-y-2.5">
            {groupedGrades.map(({ grade, sections }) => {
              const isAdding = busy === `add-${grade}`;
              return (
                <div key={grade} className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
                  <div className="px-3 py-2 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-semibold text-slate-900 truncate">{grade}</span>
                      <span className="px-1.5 py-0.5 rounded-md bg-white border border-slate-200/80 text-[10px] font-medium text-slate-500">
                        {sections.length}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={isAdding}
                      onClick={() => handleAutoAddSection(grade)}
                      title={`Add next section to ${grade}`}
                      className="w-6 h-6 rounded-md bg-white border border-slate-200 hover:border-[#185adb] hover:text-[#185adb] text-slate-500 flex items-center justify-center transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#185adb]/40 cursor-pointer shrink-0"
                    >
                      {isAdding ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                    </button>
                  </div>

                  <div className="p-2 space-y-1.5">
                    {sections.map((cls) => {
                      const active = currentClass?.id === cls.id;
                      const hasHomeroom = Boolean(cls.homeroom_teacher_id);
                      return (
                        <div
                          key={cls.id}
                          onClick={() => setSelectedClassId(cls.id)}
                          className={cn(
                            'group px-2.5 py-2 rounded-lg border transition-all cursor-pointer flex items-center justify-between gap-1.5',
                            active
                              ? 'bg-sky-50/80 border-[#185adb]'
                              : 'bg-white border-slate-200/70 hover:border-slate-300 hover:bg-slate-50/50'
                          )}
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-semibold text-slate-900 truncate">
                                Sec {cls.section}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-medium text-slate-600 tabular-nums shrink-0">
                                {cls.active_count || 0}
                              </span>
                              {cls.room_number && (
                                <span className="text-[10px] font-mono text-slate-400 truncate">
                                  · {cls.room_number}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1 text-[11px] min-w-0">
                              {hasHomeroom ? (
                                <>
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                                  <span className="text-slate-600 truncate">
                                    {cls.homeroom_teacher_name || 'Assigned'}
                                  </span>
                                </>
                              ) : (
                                <span className="text-amber-700 text-[10px] font-medium">
                                  Unassigned
                                </span>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteTarget(cls);
                            }}
                            title="Delete Class"
                            className="p-1 rounded-md text-slate-300 opacity-70 group-hover:opacity-100 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right: Spacious, Minimal Class Command Workspace */}
          {currentClass && (
            <div className="min-w-0 space-y-3.5">
              {/* Unified Class Header & Underline Navigation */}
              <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
                <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h2 className="text-base font-semibold text-slate-900 tracking-tight">
                        {currentClass.class_label || `${currentClass.class_grade}-${currentClass.section}`}
                      </h2>
                      {currentClass.room_number && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-xs font-medium text-slate-600">
                          Room {currentClass.room_number}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1.5">
                        {currentClass.homeroom_teacher_id ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        ) : (
                          <AlertCircle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        )}
                        <span className="text-slate-700 font-medium">
                          {currentClass.homeroom_teacher_name || 'No homeroom assigned'}
                        </span>
                      </span>
                      <span className="text-slate-300">•</span>
                      <span className="text-slate-700 font-medium tabular-nums">
                        {currentClass.active_count || 0} Active Students
                      </span>
                      <span className="text-slate-300">•</span>
                      <Link
                        href="/institution/fees"
                        className="inline-flex items-center gap-1 font-medium text-[#185adb] hover:underline"
                      >
                        <span>
                          Fee Plan:{' '}
                          {currentClass.fee_structure
                            ? `₹${Number(currentClass.fee_structure.total_annual_fee).toLocaleString('en-IN')}`
                            : 'Unset'}
                        </span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(currentClass)}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                  >
                    Delete Class
                  </button>
                </div>

                {/* Clean Underline Tabs */}
                <div className="px-5 border-t border-slate-100 bg-slate-50/40 flex items-center gap-6 overflow-x-auto">
                  {[
                    { id: 'roster', label: 'Students' },
                    { id: 'academics', label: 'Academics' },
                    { id: 'timetable', label: 'Timetable' },
                    { id: 'activity', label: 'Activity' },
                  ].map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setMainTab(t.id as any)}
                      className={cn(
                        'py-2.5 text-[13px] border-b-2 transition-colors whitespace-nowrap focus-visible:outline-none cursor-pointer',
                        mainTab === t.id
                          ? 'border-[#185adb] text-[#185adb] font-semibold'
                          : 'border-transparent text-slate-500 hover:text-slate-900 font-medium'
                      )}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* TAB 1: ROSTER */}
              {mainTab === 'roster' && (
                <div className="space-y-3.5">
                  {/* Minimal 4-Card Summary Strip */}
                  {activeRoster.length > 0 && (
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                      <div className="bg-white rounded-xl border border-slate-200/90 px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                        <span className="text-xs font-medium text-slate-500 block">Attendance</span>
                        <div className="flex items-baseline justify-between gap-2 mt-1">
                          <span className="text-lg font-semibold text-slate-900 tabular-nums">
                            {rosterSummary.avgAttPct !== null ? `${rosterSummary.avgAttPct}%` : '—'}
                          </span>
                          <span className={cn('text-xs font-medium', rosterSummary.lowAttCount > 0 ? 'text-red-600' : 'text-slate-400')}>
                            {rosterSummary.lowAttCount > 0 ? `${rosterSummary.lowAttCount} <75%` : 'All ≥75%'}
                          </span>
                        </div>
                      </div>

                      <div className="bg-white rounded-xl border border-slate-200/90 px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                        <span className="text-xs font-medium text-slate-500 block">Assignments</span>
                        <div className="flex items-baseline justify-between gap-2 mt-1">
                          <span className="text-lg font-semibold text-slate-900 tabular-nums">
                            {classAssignmentsCount > 0
                              ? `${rosterSummary.attemptedTotal}/${rosterSummary.expectedAttempts}`
                              : `${rosterSummary.attemptedTotal}`}
                          </span>
                          <span className="text-xs text-slate-500 tabular-nums">
                            {classAssignmentsCount} issued{rosterSummary.attemptRatePct !== null ? ` · ${rosterSummary.attemptRatePct}%` : ''}
                          </span>
                        </div>
                      </div>

                      <div className="bg-white rounded-xl border border-slate-200/90 px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                        <span className="text-xs font-medium text-slate-500 block">Exam Average</span>
                        <div className="flex items-baseline justify-between gap-2 mt-1">
                          <span className="text-lg font-semibold text-slate-900 tabular-nums">
                            {rosterSummary.avgExamPct !== null ? `${rosterSummary.avgExamPct}%` : '—'}
                          </span>
                          <span className="text-xs text-slate-400">Class mean</span>
                        </div>
                      </div>

                      <div className="bg-white rounded-xl border border-slate-200/90 px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                        <span className="text-xs font-medium text-slate-500 block">Fees &amp; Alerts</span>
                        <div className="flex items-baseline justify-between gap-2 mt-1">
                          <span className={cn('text-lg font-semibold tabular-nums', rosterSummary.feeDueCount > 0 ? 'text-amber-700' : 'text-emerald-700')}>
                            {rosterSummary.feeDueCount > 0 ? `${rosterSummary.feeDueCount} Due` : 'Clear'}
                          </span>
                          <span className={cn('text-xs font-medium', rosterSummary.alertsCount > 0 ? 'text-red-600' : 'text-slate-400')}>
                            {rosterSummary.alertsCount} Flag{rosterSummary.alertsCount === 1 ? '' : 's'}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Roster Table Card */}
                  <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
                    {/* Compact Toolbar */}
                    <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-slate-800">
                          Class Roster ({activeRoster.length})
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {activeRoster.length > 0 && (
                          searchOpen ? (
                            <div className="relative w-52 sm:w-60 transition-all">
                              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                              <input
                                type="text"
                                autoFocus
                                value={rosterSearch}
                                onChange={(e) => setRosterSearch(e.target.value)}
                                placeholder="Search name, roll #, ID"
                                className="w-full h-8 pl-8 pr-7 bg-white border border-[#185adb] rounded-lg text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#185adb]/15"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setRosterSearch('');
                                  setSearchOpen(false);
                                }}
                                className="p-1 text-slate-400 hover:text-slate-700 absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                                aria-label="Close search"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setSearchOpen(true)}
                              className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-800 flex items-center justify-center cursor-pointer transition-colors"
                              title="Search students"
                              aria-label="Search students"
                            >
                              <Search className="w-3.5 h-3.5" />
                            </button>
                          )
                        )}

                        <button
                          type="button"
                          disabled={activeRoster.length === 0 || busy === 'autoroll'}
                          onClick={handleAutoRollNumbers}
                          className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                        >
                          <Hash className="w-3.5 h-3.5 text-slate-500" />
                          <span>{busy === 'autoroll' ? 'Sorting...' : 'Auto Roll #'}</span>
                        </button>

                        {transferMode && selectedTransferIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const alt = classes.find((c) => c.id !== currentClass.id);
                              setTransferTargetClassId(alt?.id || '');
                              setIsTransferOpen(true);
                            }}
                            className="h-8 px-3 rounded-lg border border-sky-200 bg-sky-50 text-[#185adb] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                          >
                            <ArrowRightLeft className="w-3.5 h-3.5" />
                            <span>Transfer ({selectedTransferIds.length})</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Roster Table */}
                    {activeRoster.length === 0 ? (
                      <div className="py-10 text-center text-xs text-slate-500">No students enrolled yet</div>
                    ) : filteredActiveRoster.length === 0 ? (
                      <div className="py-8 text-center text-xs text-slate-500">
                        No students match &ldquo;{rosterSearch}&rdquo;.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left">
                          <thead className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                            <tr>
                              {transferMode && (
                                <th className="px-3.5 py-2 w-9">
                                  <input
                                    type="checkbox"
                                    checked={filteredActiveRoster.length > 0 && filteredActiveRoster.every((r) => selectedRosterIds[r.student_id])}
                                    onChange={(e) => {
                                      const next: Record<string, boolean> = { ...selectedRosterIds };
                                      filteredActiveRoster.forEach((r) => {
                                        if (e.target.checked) next[r.student_id] = true;
                                        else delete next[r.student_id];
                                      });
                                      setSelectedRosterIds(next);
                                    }}
                                  />
                                </th>
                              )}
                              <th className="px-3.5 py-2 w-14">Roll</th>
                              <th className="px-3.5 py-2">Student</th>
                              <th className="px-3.5 py-2">Attendance</th>
                              <th className="px-3.5 py-2">Assignments</th>
                              <th className="px-3.5 py-2">Exams</th>
                              <th className="px-3.5 py-2">Fees</th>
                              <th className="px-3.5 py-2">Alerts</th>
                              <th className="px-3.5 py-2 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-[13px]">
                            {filteredActiveRoster.map((en) => {
                              const stu = en.student || {};
                              const att = stu.attendance_metrics || {};
                              const assign = stu.assignment_metrics || {};
                              const exam = stu.exam_metrics || {};
                              const leaves = stu.leave_metrics || {};
                              const disc = stu.discipline_metrics || {};
                              const attPct = att.percentage !== null && att.percentage !== undefined ? Number(att.percentage) : null;
                              const attempted = Number(assign.attempted_count || 0);
                              const dueAmt = Number(stu.fee_amount_due || 0);
                              const feePaid = stu.fee_status === 'paid' && dueAmt <= 0;
                              const hasAlerts =
                                (disc.open_grievances || 0) > 0 ||
                                (leaves.pending_count || 0) > 0 ||
                                (disc.remarks_count || 0) > 0;

                              return (
                                <tr key={en.id} className="hover:bg-slate-50/70 transition-colors">
                                  {transferMode && (
                                    <td className="px-3.5 py-2">
                                      <input
                                        type="checkbox"
                                        checked={Boolean(selectedRosterIds[en.student_id])}
                                        onChange={(e) => setSelectedRosterIds({ ...selectedRosterIds, [en.student_id]: e.target.checked })}
                                      />
                                    </td>
                                  )}
                                  <td className="px-3.5 py-2 font-mono text-xs font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                                    {en.roll_number || '—'}
                                  </td>
                                  <td className="px-3.5 py-2 whitespace-nowrap">
                                    <Link href={`/institution/students/${en.student_id}`} className="font-medium text-slate-900 hover:text-[#185adb]">
                                      {en.student_name}
                                    </Link>
                                    <span className="text-[11px] font-mono text-slate-400 ml-2">{en.student_code}</span>
                                  </td>
                                  <td className="px-3.5 py-2 whitespace-nowrap">
                                    <span
                                      className={cn(
                                        'font-semibold tabular-nums',
                                        attPct === null
                                          ? 'text-slate-400 font-normal'
                                          : attPct >= 85
                                          ? 'text-emerald-700'
                                          : attPct >= 75
                                          ? 'text-amber-700'
                                          : 'text-red-600'
                                      )}
                                    >
                                      {attPct !== null ? `${attPct}%` : '—'}
                                    </span>
                                    {Number(att.total_days || 0) > 0 && (
                                      <span className="text-xs text-slate-400 font-mono ml-1.5">
                                        {att.present_days}/{att.total_days}d
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-3.5 py-2 whitespace-nowrap">
                                    <span className="font-medium text-slate-800 tabular-nums">
                                      {attempted}{classAssignmentsCount > 0 ? `/${classAssignmentsCount}` : ''}
                                    </span>
                                    {assign.avg_score_pct !== null && assign.avg_score_pct !== undefined && (
                                      <span className="text-xs font-medium text-[#185adb] ml-1.5 tabular-nums">
                                        {assign.avg_score_pct}%
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-3.5 py-2 whitespace-nowrap">
                                    {exam.avg_percentage !== null && exam.avg_percentage !== undefined ? (
                                      <div className="inline-flex items-baseline gap-1.5">
                                        <span className="font-semibold text-slate-900 tabular-nums">{exam.avg_percentage}%</span>
                                        <span className="text-xs text-slate-400">
                                          {exam.papers_passed}/{exam.papers_graded}
                                        </span>
                                      </div>
                                    ) : (
                                      <span className="text-slate-400">—</span>
                                    )}
                                  </td>
                                  <td className="px-3.5 py-2 whitespace-nowrap">
                                    <span
                                      className={cn(
                                        'px-2 py-0.5 rounded-md text-xs font-medium',
                                        feePaid
                                          ? 'bg-emerald-50 text-emerald-700'
                                          : dueAmt > 0
                                          ? 'bg-rose-50 text-rose-700'
                                          : 'bg-amber-50 text-amber-700'
                                      )}
                                    >
                                      {feePaid
                                        ? 'Paid'
                                        : dueAmt > 0
                                        ? `Due ₹${dueAmt.toLocaleString('en-IN')}`
                                        : String(stu.fee_status || '').toLowerCase() === 'partial'
                                        ? 'Partial'
                                        : 'Unpaid'}
                                    </span>
                                  </td>
                                  <td className="px-3.5 py-2 whitespace-nowrap">
                                    {hasAlerts ? (
                                      <div className="flex items-center gap-1">
                                        {(disc.open_grievances || 0) > 0 && (
                                          <span className="px-1.5 py-0.5 rounded bg-red-50 text-red-700 text-[11px] font-medium">
                                            {disc.open_grievances} Flag
                                          </span>
                                        )}
                                        {(leaves.pending_count || 0) > 0 && (
                                          <span className="px-1.5 py-0.5 rounded bg-sky-50 text-[#185adb] text-[11px] font-medium">
                                            {leaves.pending_count} Leave
                                          </span>
                                        )}
                                        {(disc.remarks_count || 0) > 0 && (
                                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px] font-medium">
                                            {disc.remarks_count} Note{disc.remarks_count === 1 ? '' : 's'}
                                          </span>
                                        )}
                                      </div>
                                    ) : (
                                      <span className="text-slate-400">—</span>
                                    )}
                                  </td>
                                  <td className="px-3.5 py-2 text-right whitespace-nowrap">
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => setInspectedStudent({
                                          ...stu,
                                          id: en.student_id,
                                          full_name: stu.full_name || en.student_name,
                                          student_code: stu.student_code || en.student_code,
                                          roll_number: stu.roll_number || en.roll_number,
                                        })}
                                        className="px-2 py-1 rounded-md text-xs font-medium text-slate-600 hover:text-[#185adb] hover:bg-sky-50 inline-flex items-center gap-1 cursor-pointer transition-colors"
                                        title="View Child Class Pulse"
                                      >
                                        <Activity className="w-3.5 h-3.5" />
                                        <span>Pulse</span>
                                      </button>
                                      {transferMode && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const alt = classes.find((c) => c.id !== currentClass.id);
                                            setSelectedRosterIds({ [en.student_id]: true });
                                            setTransferTargetClassId(alt?.id || '');
                                            setIsTransferOpen(true);
                                          }}
                                          className="px-2 py-1 rounded-md text-xs font-medium text-[#185adb] hover:bg-sky-50 cursor-pointer"
                                        >
                                          Transfer
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: ACADEMICS (Homeroom, Subjects Chips & Class Fee Plan) */}
              {mainTab === 'academics' && (
                <ClassAcademicsTab
                  currentClass={currentClass}
                  classes={classes}
                  teachers={teachers}
                  teacherHomeroomMap={teacherHomeroomMap}
                  academicsForm={academicsForm}
                  setAcademicsForm={setAcademicsForm}
                  subjectDraft={subjectDraft}
                  setSubjectDraft={setSubjectDraft}
                  addSubjectChip={addSubjectChip}
                  handleSaveAcademics={handleSaveAcademics}
                  handleInviteHomeroomTeacher={handleInviteHomeroomTeacher}
                  busy={busy}
                  feeForm={feeForm}
                  setFeeForm={setFeeForm}
                  totalFeePreview={totalFeePreview}
                  handleSaveFeeStructure={handleSaveFeeStructure}
                  currentClassSubjects={currentClassSubjects}
                  subjectsCatalog={subjectsCatalog}
                  handleSeedStandardSubjects={handleSeedStandardSubjects}
                  handleRemoveClassSubject={handleRemoveClassSubject}
                  handleMapClassSubject={handleMapClassSubject}
                  curriculumForm={curriculumForm}
                  setCurriculumForm={setCurriculumForm}
                  onOpenAcademicSettings={() => setShowAcademicSettings(true)}
                />
              )}

              {/* TAB 3: TIMETABLE (Mon-Sat x Bell Slots with Live Clash Filter) */}
              {mainTab === 'timetable' && (
                <ClassTimetableTab
                  classTimetableStatus={classTimetableStatus}
                  classTimetableSlots={classTimetableSlots}
                  busy={busy}
                  handleToggleTimetablePublish={handleToggleTimetablePublish}
                  periodSlots={periodSlots}
                  currentClassSubjects={currentClassSubjects}
                  academicsForm={academicsForm}
                  currentClass={currentClass}
                  setSlotForm={setSlotForm}
                  setEditingCell={setEditingCell}
                  onOpenAcademics={() => setMainTab('academics')}
                />
              )}

              {/* TAB 4: ACTIVITY */}
              {mainTab === 'activity' && (
                <ClassActivityAndExportsTab
                  currentClass={currentClass}
                  activeRosterStudents={activeRosterStudents}
                  examinations={examinations}
                  studentExamMarks={studentExamMarks}
                  studentLeaves={studentLeaves}
                  attendanceRecords={attendanceRecords}
                  auditLogs={auditLogs}
                  onRefresh={fetchData}
                  notify={notify}
                />
              )}
            </div>
          )}
        </div>
      )}

      <ClassExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        currentClass={currentClass}
        institutionName={institution?.name}
        activeRosterStudents={activeRosterStudents}
        examinations={examinations}
        studentExamMarks={studentExamMarks}
        notify={notify}
      />

      <ClassWorkspaceModals
        currentClass={currentClass}
        classes={classes}
        teachers={teachers}
        busy={busy}
        isAddDrawerOpen={isAddDrawerOpen}
        setIsAddDrawerOpen={setIsAddDrawerOpen}
        addSearch={addSearch}
        setAddSearch={setAddSearch}
        unassignedStudents={unassignedStudents}
        selectedAddIds={selectedAddIds}
        setSelectedAddIds={setSelectedAddIds}
        selectedAddList={selectedAddList}
        handleAddStudentsAction={handleAddStudentsAction}
        editingCell={editingCell}
        setEditingCell={setEditingCell}
        slotForm={slotForm}
        setSlotForm={setSlotForm}
        currentClassSubjects={currentClassSubjects}
        academicsSubjects={academicsForm.subjects}
        classTimetableSlots={classTimetableSlots}
        slotOccupancy={slotOccupancy}
        distinctRooms={distinctRooms}
        handleSaveSlot={handleSaveSlot}
        handleClearSlot={handleClearSlot}
        isTransferOpen={isTransferOpen}
        setIsTransferOpen={setIsTransferOpen}
        selectedTransferIds={selectedTransferIds}
        transferTargetClassId={transferTargetClassId}
        setTransferTargetClassId={setTransferTargetClassId}
        handleTransferStudents={handleTransferStudents}
        isGradeSetupOpen={isGradeSetupOpen}
        setIsGradeSetupOpen={setIsGradeSetupOpen}
        existingGradesSet={existingGradesSet}
        activeSessionYear={activeSessionYear}
        handleConfigureGrades={handleConfigureGrades}
        deleteTarget={deleteTarget}
        setDeleteTarget={setDeleteTarget}
        handleConfirmDelete={handleConfirmDelete}
        inspectedStudent={inspectedStudent}
        setInspectedStudent={setInspectedStudent}
      />
    </div>
  );
}
