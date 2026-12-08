'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  BookOpen, Plus, Check, X, Loader2, RefreshCw, Trash2, CheckCircle2,
  AlertCircle, ArrowUpRight, ExternalLink, Search, Copy, UserPlus,
  ArrowRightLeft, Hash, Clock, Send, Mail, CreditCard, Activity
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';
import { ClassWorkspaceModals, STANDARD_GRADES } from '@/components/institution/classes/ClassWorkspaceModals';
import { ClassAcademicsTab, ClassTimetableTab, ClassPromoteTab } from '@/components/institution/classes/ClassAcademicsAndTimetableTabs';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

function extractGradeNumber(grade: string): number {
  const m = String(grade || '').match(/(\d+)/);
  return m ? parseInt(m[1], 10) : -1;
}

export default function ClassesDirectoryPage() {
  const { institution } = useInstitution();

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

  const [selectedClassId, setSelectedClassId] = useState('');
  const [activeSessionYear, setActiveSessionYear] = useState('2026-2027');
  const [mainTab, setMainTab] = useState<'roster' | 'academics' | 'timetable' | 'promote'>('roster');
  const [rosterSubTab, setRosterSubTab] = useState<'active' | 'invited' | 'archived'>('active');

  const [inlineError, setInlineError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Modals & Drawers
  const [isGradeSetupOpen, setIsGradeSetupOpen] = useState(false);
  const [selectedSetupGrades, setSelectedSetupGrades] = useState<Record<string, boolean>>({});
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

  // Roster Search, Quick Filter & Child Pulse Drawer
  const [rosterSearch, setRosterSearch] = useState('');
  const [rosterFilter, setRosterFilter] = useState<'all' | 'low_att' | 'pending_tasks' | 'fee_due' | 'alerts'>('all');
  const [inspectedStudent, setInspectedStudent] = useState<any | null>(null);

  // Academics State (Homeroom + Subjects Chip Editor + Room + Fee Plan)
  const [academicsForm, setAcademicsForm] = useState({
    class_label: '',
    room_number: '',
    academic_year: '',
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

  // Promote Tab State
  const [promoteForm, setPromoteForm] = useState({
    target_class_id: '',
    target_academic_year: `${new Date().getFullYear() + 1}-${new Date().getFullYear() + 2}`,
    reset_fees: true,
  });
  const [promoteCheckedIds, setPromoteCheckedIds] = useState<Record<string, boolean>>({});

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
        if (list.length > 0 && (!selectedClassId || !list.some((c: any) => c.id === selectedClassId))) {
          setSelectedClassId(list[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [institution?.id]);

  // Support deep link from Cmd+K search (?classId=...)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      const cid = sp.get('classId');
      if (cid && classes.some((c) => c.id === cid)) {
        setSelectedClassId(cid);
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
    setRosterFilter('all');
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
      homeroom_teacher_id: currentClass.homeroom_teacher_id || '',
      subjects: Array.isArray(currentClass.subjects) ? currentClass.subjects : [],
    });

    const other = classes.find((c) => c.id !== currentClass.id);
    const yrParts = String(activeSessionYear || '2026-2027').split('-').map((n) => parseInt(n, 10));
    const nextYear = yrParts.length === 2 && !isNaN(yrParts[0]) && !isNaN(yrParts[1])
      ? `${yrParts[0] + 1}-${yrParts[1] + 1}`
      : `${new Date().getFullYear() + 1}-${new Date().getFullYear() + 2}`;
    setPromoteForm({
      target_class_id: other?.id || currentClass.id,
      target_academic_year: nextYear,
      reset_fees: true,
    });
  }, [currentClass?.id, classes.length]);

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
    () => classEnrollments.filter((e) => e.status === 'ACTIVE'),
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
    return activeRoster.filter((en) => {
      const stu = en.student;
      if (q) {
        const hit =
          String(en.student_name || '').toLowerCase().includes(q) ||
          String(en.student_code || '').toLowerCase().includes(q) ||
          String(en.roll_number || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (rosterFilter === 'low_att') {
        const pct = stu?.attendance_metrics?.percentage;
        return pct !== null && pct !== undefined && Number(pct) < 75;
      }
      if (rosterFilter === 'pending_tasks') {
        return classAssignmentsCount > 0 && Number(stu?.assignment_metrics?.attempted_count || 0) < classAssignmentsCount;
      }
      if (rosterFilter === 'fee_due') {
        return stu && (stu.fee_status !== 'paid' || Number(stu.fee_amount_due || 0) > 0);
      }
      if (rosterFilter === 'alerts') {
        return Boolean(
          (stu?.discipline_metrics?.open_grievances || 0) > 0 ||
          (stu?.leave_metrics?.pending_count || 0) > 0
        );
      }
      return true;
    });
  }, [activeRoster, rosterSearch, rosterFilter, classAssignmentsCount]);

  // Default all active roster students checked for Promote checklist
  useEffect(() => {
    const next: Record<string, boolean> = {};
    activeRoster.forEach((e) => { next[e.student_id] = true; });
    setPromoteCheckedIds(next);
  }, [currentClass?.id, activeRoster.length]);

  const archivedRoster = useMemo(
    () => classEnrollments.filter((e) => e.status === 'ARCHIVED'),
    [classEnrollments]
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
  const handleConfigureGrades = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosen = STANDARD_GRADES.filter((g) => selectedSetupGrades[g] && !existingGradesSet.has(g.toLowerCase()));
    if (chosen.length === 0) {
      notify('Select at least one grade', 'error');
      return;
    }
    try {
      setBusy('configure');
      const res = await fetch('/api/institution/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'configure_grades', grades: chosen }),
      });
      const json = await res.json();
      if (json.success) {
        setIsGradeSetupOpen(false);
        setSelectedSetupGrades({});
        if (json.classes?.[0]?.id) setSelectedClassId(json.classes[0].id);
        notify(json.message);
        await fetchData();
      } else {
        notify(json.error || 'Setup failed', 'error');
      }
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
        setRosterSubTab(mode === 'invite' ? 'invited' : 'active');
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
          subjects: academicsForm.subjects,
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

  const handlePromoteSelected = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentClass || !promoteForm.target_class_id || !promoteForm.target_academic_year.trim()) return;
    const selectedIds = activeRoster.filter((r) => promoteCheckedIds[r.student_id]).map((r) => r.student_id);
    if (selectedIds.length === 0) {
      notify('Select at least one student', 'error');
      return;
    }
    try {
      setBusy('promote');
      const res = await fetch('/api/institution/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'promote_batch',
          source_class_id: currentClass.id,
          target_class_id: promoteForm.target_class_id,
          target_academic_year: promoteForm.target_academic_year.trim(),
          student_ids: selectedIds,
          reset_fees: promoteForm.reset_fees,
        }),
      });
      const json = await res.json();
      if (json.success) {
        notify(json.message);
        await fetchData();
      } else {
        notify(json.error || 'Promotion failed', 'error');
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
    const initial: Record<string, boolean> = {};
    STANDARD_GRADES.forEach((g) => {
      initial[g] = !existingGradesSet.has(g.toLowerCase());
    });
    setSelectedSetupGrades(initial);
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

      {/* Action Toolbar */}
      <div className="flex items-center justify-between gap-3 flex-wrap pb-2 border-b border-slate-200/70">
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-1 rounded-full bg-white border border-slate-200 text-slate-700 text-xs font-medium">
            {groupedGrades.length} Grades
          </span>
          <span className="px-2.5 py-1 rounded-full bg-white border border-slate-200 text-slate-700 text-xs font-medium">
            {classes.length} Sections
          </span>
          <span className="px-2.5 py-1 rounded-full bg-sky-50 text-[#185adb] border border-sky-200 text-xs font-medium">
            {activeSessionYear}
          </span>
        </div>

        <div className="flex items-center gap-2">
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
              'p-2 rounded-xl border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#185adb]/40 cursor-pointer transition-colors',
              transferMode
                ? 'bg-sky-50 border-[#185adb] text-[#185adb]'
                : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-500'
            )}
            title={transferMode ? 'Exit Transfer Mode' : 'Toggle Student Transfer Mode'}
            aria-pressed={transferMode}
          >
            <ArrowRightLeft className="w-4 h-4" />
          </button>
          <button
            onClick={fetchData}
            className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#185adb]/40 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} />
          </button>
          <button
            onClick={openGradeSetupModal}
            className="px-4 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-semibold flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#185adb]/40 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Configure Grades</span>
          </button>
        </div>
      </div>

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

      {/* Skeleton Loading State */}
      {loading && classes.length === 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 animate-pulse">
          <div className="lg:col-span-4 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-32 bg-white rounded-2xl border border-slate-200" />
            ))}
          </div>
          <div className="lg:col-span-8 h-96 bg-white rounded-2xl border border-slate-200" />
        </div>
      ) : classes.length === 0 ? (
        /* ONE-GO INITIAL GRADE SETUP (Class 5 - Class 12) */
        <form
          onSubmit={handleConfigureGrades}
          className="bg-white rounded-2xl p-6 border border-slate-200 max-w-2xl mx-auto space-y-5"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-100 text-[#185adb] flex items-center justify-center">
                <BookOpen className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Configure Grades</h2>
                <span className="text-[11px] text-slate-500">Creates Section A per grade</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const allChecked = STANDARD_GRADES.every((g) => selectedSetupGrades[g]);
                const next: Record<string, boolean> = {};
                STANDARD_GRADES.forEach((g) => { next[g] = !allChecked; });
                setSelectedSetupGrades(next);
              }}
              className="text-xs font-medium text-[#185adb] hover:underline cursor-pointer"
            >
              Toggle All
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {STANDARD_GRADES.map((grade) => {
              const checked = Boolean(selectedSetupGrades[grade]);
              return (
                <button
                  key={grade}
                  type="button"
                  onClick={() => setSelectedSetupGrades((prev) => ({ ...prev, [grade]: !prev[grade] }))}
                  className={cn(
                    'px-3.5 py-3 rounded-xl border text-left transition-all flex items-center justify-between cursor-pointer',
                    checked
                      ? 'bg-sky-50/80 border-[#185adb] text-[#185adb]'
                      : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-white'
                  )}
                >
                  <span className="text-xs font-semibold">{grade}</span>
                  <div
                    className={cn(
                      'w-4 h-4 rounded-md border flex items-center justify-center',
                      checked ? 'bg-[#185adb] border-[#185adb] text-white' : 'border-slate-300 bg-white'
                    )}
                  >
                    {checked && <Check className="w-3 h-3" />}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-100">
            <button
              type="submit"
              disabled={busy === 'configure'}
              className="px-5 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              {busy === 'configure' ? 'Creating...' : 'Create Grades'}
            </button>
          </div>
        </form>
      ) : (
        /* GRADE-GROUPED LIST + 4-TAB CLASS COMMAND CENTER */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Grade Groups */}
          <div className="lg:col-span-4 space-y-3.5">
            {groupedGrades.map(({ grade, sections }) => {
              const isAdding = busy === `add-${grade}`;
              return (
                <div key={grade} className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-900">{grade}</span>
                      <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[10px] font-medium text-slate-600">
                        {sections.length} {sections.length === 1 ? 'Section' : 'Sections'}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={isAdding}
                      onClick={() => handleAutoAddSection(grade)}
                      title={`Add next section to ${grade}`}
                      className="w-7 h-7 rounded-lg bg-white border border-slate-200 hover:border-[#185adb] hover:text-[#185adb] text-slate-600 flex items-center justify-center transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#185adb]/40 cursor-pointer"
                    >
                      {isAdding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  <div className="p-2.5 space-y-2">
                    {sections.map((cls) => {
                      const active = currentClass?.id === cls.id;
                      const hasHomeroom = Boolean(cls.homeroom_teacher_id);
                      return (
                        <div
                          key={cls.id}
                          onClick={() => setSelectedClassId(cls.id)}
                          className={cn(
                            'p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2',
                            active
                              ? 'bg-sky-50/70 border-[#185adb] shadow-2xs'
                              : 'bg-white border-slate-200/80 hover:border-slate-300 hover:bg-slate-50/40'
                          )}
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-semibold text-slate-900">
                                Section {cls.section}
                              </span>
                              {cls.room_number && (
                                <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-[10px] font-mono text-slate-600">
                                  Room {cls.room_number}
                                </span>
                              )}
                              <span className="px-1.5 py-0.5 rounded-md bg-sky-50 text-[#185adb] text-[10px] font-medium">
                                {cls.active_count || 0} Students
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 text-[11px]">
                              {hasHomeroom ? (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  <span className="text-slate-700 font-medium truncate">
                                    {cls.homeroom_teacher_name || 'Assigned'}
                                  </span>
                                </>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200/70 text-[10px] font-medium">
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
                            className="p-1.5 rounded-lg text-slate-300 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right: 4-Tab Class Command Center */}
          {currentClass && (
            <div className="lg:col-span-8 space-y-4">
              {/* Compact Summary Header */}
              <div className="bg-white rounded-2xl p-4 border border-slate-200 flex flex-wrap items-center justify-between gap-4 text-xs">
                <div className="flex items-center gap-4 flex-wrap">
                  <div>
                    <span className="text-[10px] font-medium text-slate-400 uppercase block">Class</span>
                    <span className="text-sm font-semibold text-slate-900">
                      {currentClass.class_label || `${currentClass.class_grade}-${currentClass.section}`}
                    </span>
                  </div>
                  <div className="h-7 w-px bg-slate-200 hidden sm:block" />
                  <div>
                    <span className="text-[10px] font-medium text-slate-400 uppercase block">Homeroom</span>
                    <div className="flex items-center gap-1 mt-0.5">
                      {currentClass.homeroom_teacher_id && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      )}
                      <span className="font-semibold text-slate-800">
                        {currentClass.homeroom_teacher_name || 'Unassigned'}
                      </span>
                    </div>
                  </div>
                  <div className="h-7 w-px bg-slate-200 hidden sm:block" />
                  <div>
                    <span className="text-[10px] font-medium text-slate-400 uppercase block">Enrolled</span>
                    <span className="font-semibold text-emerald-700">{currentClass.active_count || 0} Active</span>
                  </div>
                  <div className="h-7 w-px bg-slate-200 hidden sm:block" />
                  <div>
                    <span className="text-[10px] font-medium text-slate-400 uppercase block">Fee Plan</span>
                    <Link
                      href="/institution/fees"
                      className="font-semibold text-[#185adb] hover:underline inline-flex items-center gap-1"
                    >
                      <span>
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
                  className="px-3 py-1.5 rounded-xl text-red-600 hover:bg-red-50 border border-transparent hover:border-red-200 text-xs font-medium cursor-pointer"
                >
                  Delete
                </button>
              </div>

              {/* 4 Concise Workspace Tabs */}
              <div className="flex items-center gap-1 bg-white p-1 rounded-2xl border border-slate-200 overflow-x-auto">
                {[
                  { id: 'roster', label: 'Roster' },
                  { id: 'academics', label: 'Academics' },
                  { id: 'timetable', label: 'Timetable' },
                  { id: 'promote', label: 'Promote' },
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setMainTab(t.id as any)}
                    className={cn(
                      'px-4 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#185adb]/40 cursor-pointer',
                      mainTab === t.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* TAB 1: ROSTER */}
              {mainTab === 'roster' && (
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  {/* Roster Toolbar */}
                  <div className="p-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs">
                      {[
                        { id: 'active', label: `Active (${activeRoster.length})` },
                        { id: 'archived', label: `Archived (${archivedRoster.length})` },
                      ].map((sp) => (
                        <button
                          key={sp.id}
                          onClick={() => setRosterSubTab(sp.id as any)}
                          className={cn(
                            'px-3 py-1 rounded-lg font-medium transition-colors cursor-pointer',
                            rosterSubTab === sp.id ? 'bg-white text-slate-900 shadow-2xs font-semibold' : 'text-slate-600 hover:text-slate-900'
                          )}
                        >
                          {sp.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {rosterSubTab === 'active' && (
                        <>
                          <button
                            type="button"
                            disabled={activeRoster.length === 0 || busy === 'autoroll'}
                            onClick={handleAutoRollNumbers}
                            className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                          >
                            <Hash className="w-3.5 h-3.5" />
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
                              className="px-3 py-1.5 rounded-xl border border-sky-200 bg-sky-50 text-[#185adb] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                            >
                              <ArrowRightLeft className="w-3.5 h-3.5" />
                              <span>Transfer ({selectedTransferIds.length})</span>
                            </button>
                          )}
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setAddSearch('');
                          setSelectedAddIds({});
                          setIsAddDrawerOpen(true);
                        }}
                        className="px-3.5 py-1.5 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Add Students</span>
                      </button>
                    </div>
                  </div>

                  {/* Class Child Monitoring Health Strip & Filter Bar */}
                  {rosterSubTab === 'active' && activeRoster.length > 0 && (
                    <div className="px-3.5 py-3 bg-slate-50/70 border-b border-slate-100 space-y-2.5">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                        <div className="bg-white rounded-xl px-3 py-2 border border-slate-200/80">
                          <span className="text-[10px] font-medium text-slate-400 uppercase block">Class Attendance</span>
                          <div className="flex items-baseline gap-1.5 mt-0.5">
                            <span className="text-sm font-bold text-slate-900">
                              {rosterSummary.avgAttPct !== null ? `${rosterSummary.avgAttPct}%` : '—'}
                            </span>
                            {rosterSummary.lowAttCount > 0 && (
                              <span className="text-[10px] font-semibold text-red-600">
                                {rosterSummary.lowAttCount} &lt;75%
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="bg-white rounded-xl px-3 py-2 border border-slate-200/80">
                          <span className="text-[10px] font-medium text-slate-400 uppercase block">Assignments Attempted</span>
                          <div className="flex items-baseline gap-1.5 mt-0.5">
                            <span className="text-sm font-bold text-slate-900">
                              {classAssignmentsCount > 0
                                ? `${rosterSummary.attemptedTotal}/${rosterSummary.expectedAttempts}`
                                : `${rosterSummary.attemptedTotal}`}
                            </span>
                            <span className="text-[10px] text-slate-500">
                              ({classAssignmentsCount} issued{rosterSummary.attemptRatePct !== null ? ` • ${rosterSummary.attemptRatePct}%` : ''})
                            </span>
                          </div>
                        </div>

                        <div className="bg-white rounded-xl px-3 py-2 border border-slate-200/80">
                          <span className="text-[10px] font-medium text-slate-400 uppercase block">Exam Average</span>
                          <div className="flex items-baseline gap-1.5 mt-0.5">
                            <span className="text-sm font-bold text-slate-900">
                              {rosterSummary.avgExamPct !== null ? `${rosterSummary.avgExamPct}%` : '—'}
                            </span>
                            <span className="text-[10px] text-slate-400">class mean</span>
                          </div>
                        </div>

                        <div className="bg-white rounded-xl px-3 py-2 border border-slate-200/80">
                          <span className="text-[10px] font-medium text-slate-400 uppercase block">Fees &amp; Alerts</span>
                          <div className="flex items-center gap-2 mt-0.5">
                            <span className={cn('text-xs font-bold', rosterSummary.feeDueCount > 0 ? 'text-amber-600' : 'text-emerald-600')}>
                              {rosterSummary.feeDueCount > 0 ? `${rosterSummary.feeDueCount} Due` : 'Fees Clear'}
                            </span>
                            <span className="text-slate-300">•</span>
                            <span className={cn('text-xs font-semibold', rosterSummary.alertsCount > 0 ? 'text-red-600' : 'text-slate-500')}>
                              {rosterSummary.alertsCount} Flag{rosterSummary.alertsCount === 1 ? '' : 's'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="relative w-full sm:w-56">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={rosterSearch}
                            onChange={(e) => setRosterSearch(e.target.value)}
                            placeholder="Filter student, roll #, code..."
                            className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg text-[11px] focus:outline-none focus:border-[#185adb]"
                          />
                        </div>

                        <div className="flex items-center gap-1 flex-wrap text-[11px]">
                          {[
                            { id: 'all', label: 'All' },
                            { id: 'low_att', label: 'Low Att <75%' },
                            { id: 'pending_tasks', label: 'Pending Tasks' },
                            { id: 'fee_due', label: 'Fee Due' },
                            { id: 'alerts', label: 'Flags / Leaves' },
                          ].map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => setRosterFilter(f.id as any)}
                              className={cn(
                                'px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer border',
                                rosterFilter === f.id
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                              )}
                            >
                              {f.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Sub-tab tables */}
                  {rosterSubTab === 'active' && (
                    activeRoster.length === 0 ? (
                      <div className="py-12 text-center text-xs text-slate-500">No Active Students</div>
                    ) : filteredActiveRoster.length === 0 ? (
                      <div className="py-10 text-center text-xs text-slate-500">
                        No students match the current filter.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-500 uppercase">
                            <tr>
                              {transferMode && (
                                <th className="px-3 py-2.5 w-9">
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
                              <th className="px-3 py-2.5">Roll</th>
                              <th className="px-3 py-2.5">Student</th>
                              <th className="px-3 py-2.5">Attendance</th>
                              <th className="px-3 py-2.5">Assignments</th>
                              <th className="px-3 py-2.5">Exams</th>
                              <th className="px-3 py-2.5">Fees</th>
                              <th className="px-3 py-2.5">Flags &amp; Notes</th>
                              <th className="px-3 py-2.5 text-right">Pulse</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredActiveRoster.map((en) => {
                              const stu = en.student || {};
                              const att = stu.attendance_metrics || {};
                              const assign = stu.assignment_metrics || {};
                              const exam = stu.exam_metrics || {};
                              const leaves = stu.leave_metrics || {};
                              const disc = stu.discipline_metrics || {};
                              const attPct = att.percentage !== null && att.percentage !== undefined ? Number(att.percentage) : null;
                              const attempted = Number(assign.attempted_count || 0);
                              const assignPct = classAssignmentsCount > 0 ? Math.min(100, Math.round((attempted / classAssignmentsCount) * 100)) : 0;
                              const dueAmt = Number(stu.fee_amount_due || 0);
                              const feePaid = stu.fee_status === 'paid' && dueAmt <= 0;

                              return (
                                <tr key={en.id} className="hover:bg-slate-50/60">
                                  {transferMode && (
                                    <td className="px-3 py-2.5">
                                      <input
                                        type="checkbox"
                                        checked={Boolean(selectedRosterIds[en.student_id])}
                                        onChange={(e) => setSelectedRosterIds({ ...selectedRosterIds, [en.student_id]: e.target.checked })}
                                      />
                                    </td>
                                  )}
                                  <td className="px-3 py-2.5 font-mono font-semibold text-slate-700 whitespace-nowrap">
                                    {en.roll_number || '—'}
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <Link href={`/institution/students/${en.student_id}`} className="font-semibold text-slate-900 hover:text-[#185adb] block">
                                      {en.student_name}
                                    </Link>
                                    <span className="text-[10px] font-mono text-slate-400">{en.student_code}</span>
                                  </td>
                                  <td className="px-3 py-2.5 whitespace-nowrap">
                                    <div className="flex items-center gap-1.5">
                                      <span
                                        className={cn(
                                          'px-2 py-0.5 rounded-full text-[11px] font-semibold',
                                          attPct === null
                                            ? 'bg-slate-100 text-slate-500'
                                            : attPct >= 85
                                            ? 'bg-emerald-50 text-emerald-700'
                                            : attPct >= 75
                                            ? 'bg-amber-50 text-amber-700'
                                            : 'bg-red-50 text-red-700'
                                        )}
                                      >
                                        {attPct !== null ? `${attPct}%` : '—'}
                                      </span>
                                      {Number(att.total_days || 0) > 0 && (
                                        <span className="text-[10px] text-slate-500 font-mono">
                                          {att.present_days}/{att.total_days}d
                                        </span>
                                      )}
                                    </div>
                                    {att.last_status && (
                                      <div className="text-[10px] text-slate-400 mt-0.5">
                                        Last: <span className={cn('font-medium', att.last_status === 'ABSENT' ? 'text-red-600' : 'text-slate-600')}>{att.last_status}</span>
                                      </div>
                                    )}
                                  </td>
                                  <td className="px-3 py-2.5 whitespace-nowrap">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-semibold text-slate-800 font-mono">
                                        {attempted}{classAssignmentsCount > 0 ? `/${classAssignmentsCount}` : ''}
                                      </span>
                                      {assign.avg_score_pct !== null && assign.avg_score_pct !== undefined && (
                                        <span className="text-[10px] font-medium text-[#185adb]">
                                          ({assign.avg_score_pct}%)
                                        </span>
                                      )}
                                    </div>
                                    {classAssignmentsCount > 0 && (
                                      <div className="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1">
                                        <div
                                          className={cn(
                                            'h-full rounded-full',
                                            assignPct >= 80 ? 'bg-emerald-500' : assignPct >= 50 ? 'bg-sky-500' : 'bg-amber-500'
                                          )}
                                          style={{ width: `${assignPct}%` }}
                                        />
                                      </div>
                                    )}
                                  </td>
                                  <td className="px-3 py-2.5 whitespace-nowrap">
                                    {exam.avg_percentage !== null && exam.avg_percentage !== undefined ? (
                                      <div>
                                        <span className="font-semibold text-slate-800">{exam.avg_percentage}%</span>
                                        <span className="text-[10px] text-slate-400 block">
                                          {exam.papers_passed}/{exam.papers_graded} pass
                                        </span>
                                      </div>
                                    ) : (
                                      <span className="text-slate-400">—</span>
                                    )}
                                  </td>
                                  <td className="px-3 py-2.5 whitespace-nowrap">
                                    <span
                                      className={cn(
                                        'px-2 py-0.5 rounded-full text-[10px] font-semibold',
                                        feePaid ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                                      )}
                                    >
                                      {feePaid ? 'Paid' : dueAmt > 0 ? `Due ₹${dueAmt.toLocaleString('en-IN')}` : (stu.fee_status || 'Due')}
                                    </span>
                                  </td>
                                  <td className="px-3 py-2.5 whitespace-nowrap">
                                    <div className="flex items-center gap-1 flex-wrap">
                                      {(disc.open_grievances || 0) > 0 && (
                                        <span className="px-1.5 py-0.5 rounded bg-red-50 text-red-700 text-[10px] font-semibold">
                                          {disc.open_grievances} Flag
                                        </span>
                                      )}
                                      {(leaves.pending_count || 0) > 0 && (
                                        <span className="px-1.5 py-0.5 rounded bg-sky-50 text-[#185adb] text-[10px] font-semibold">
                                          {leaves.pending_count} Leave
                                        </span>
                                      )}
                                      {(disc.remarks_count || 0) > 0 && (
                                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium">
                                          {disc.remarks_count} Note{disc.remarks_count === 1 ? '' : 's'}
                                        </span>
                                      )}
                                      {(disc.open_grievances || 0) === 0 && (leaves.pending_count || 0) === 0 && (disc.remarks_count || 0) === 0 && (
                                        <span className="text-[10px] text-slate-400">Normal</span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5 text-right whitespace-nowrap">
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
                                        className="p-1.5 rounded-lg text-slate-500 hover:text-[#185adb] hover:bg-sky-50 cursor-pointer"
                                        title="View Child Class Pulse"
                                      >
                                        <Activity className="w-3.5 h-3.5" />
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
                                          className="px-2 py-1 rounded-lg text-[11px] font-medium text-[#185adb] hover:bg-sky-50 cursor-pointer"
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
                    )
                  )}

                  {rosterSubTab === 'archived' && (
                    archivedRoster.length === 0 ? (
                      <div className="py-12 text-center text-xs text-slate-500">No Archived Students</div>
                    ) : (
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-500 uppercase">
                          <tr>
                            <th className="px-4 py-2.5">Student</th>
                            <th className="px-4 py-2.5">Code</th>
                            <th className="px-4 py-2.5">Session</th>
                            <th className="px-4 py-2.5">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {archivedRoster.map((en) => (
                            <tr key={en.id}>
                              <td className="px-4 py-2.5 font-semibold text-slate-800">{en.student_name}</td>
                              <td className="px-4 py-2.5 font-mono text-slate-500">{en.student_code}</td>
                              <td className="px-4 py-2.5 font-mono text-slate-500">{en.academic_year || '—'}</td>
                              <td className="px-4 py-2.5">
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-semibold">
                                  ARCHIVED
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )
                  )}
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

              {/* TAB 4: PROMOTE (Year-End Batch Rollover) */}
              {mainTab === 'promote' && (
                <ClassPromoteTab
                  activeRoster={activeRoster}
                  promoteCheckedIds={promoteCheckedIds}
                  setPromoteCheckedIds={setPromoteCheckedIds}
                  promoteForm={promoteForm}
                  setPromoteForm={setPromoteForm}
                  classes={classes}
                  busy={busy}
                  handlePromoteSelected={handlePromoteSelected}
                />
              )}
            </div>
          )}
        </div>
      )}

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
        selectedSetupGrades={selectedSetupGrades}
        setSelectedSetupGrades={setSelectedSetupGrades}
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
