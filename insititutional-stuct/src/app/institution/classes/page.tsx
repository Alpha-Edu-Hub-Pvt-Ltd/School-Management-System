'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  BookOpen, Plus, Check, X, Loader2, RefreshCw, Trash2, CheckCircle2,
  AlertCircle, ArrowUpRight, ExternalLink, Search, Copy, UserPlus,
  ArrowRightLeft, Hash, Clock, Send, Mail, CreditCard
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';

const STANDARD_GRADES = [
  'Class 5',
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
];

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

  // Transfer Active Students Modal
  const [selectedRosterIds, setSelectedRosterIds] = useState<Record<string, boolean>>({});
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [transferTargetClassId, setTransferTargetClassId] = useState('');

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
    return [...fromTable, ...fallbackDirect];
  }, [enrollments, students, currentClass]);

  const activeRoster = useMemo(
    () => classEnrollments.filter((e) => e.status === 'ACTIVE'),
    [classEnrollments]
  );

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
          room_number: slotForm.room_number || currentClass.room_number || 'TBD',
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
                        { id: 'invited', label: `Invited (${pendingStudentInvites.length})` },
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

                          {selectedTransferIds.length > 0 && (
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

                  {/* Sub-tab tables */}
                  {rosterSubTab === 'active' && (
                    activeRoster.length === 0 ? (
                      <div className="py-12 text-center text-xs text-slate-500">No Active Students</div>
                    ) : (
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-500 uppercase">
                          <tr>
                            <th className="px-3.5 py-2.5 w-10">
                              <input
                                type="checkbox"
                                checked={activeRoster.length > 0 && activeRoster.every((r) => selectedRosterIds[r.student_id])}
                                onChange={(e) => {
                                  const next: Record<string, boolean> = {};
                                  if (e.target.checked) activeRoster.forEach((r) => { next[r.student_id] = true; });
                                  setSelectedRosterIds(next);
                                }}
                              />
                            </th>
                            <th className="px-3.5 py-2.5">Roll #</th>
                            <th className="px-3.5 py-2.5">Student</th>
                            <th className="px-3.5 py-2.5">Code</th>
                            <th className="px-3.5 py-2.5 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {activeRoster.map((en) => (
                            <tr key={en.id} className="hover:bg-slate-50/50">
                              <td className="px-3.5 py-2.5">
                                <input
                                  type="checkbox"
                                  checked={Boolean(selectedRosterIds[en.student_id])}
                                  onChange={(e) => setSelectedRosterIds({ ...selectedRosterIds, [en.student_id]: e.target.checked })}
                                />
                              </td>
                              <td className="px-3.5 py-2.5 font-mono font-semibold text-slate-700">{en.roll_number || '—'}</td>
                              <td className="px-3.5 py-2.5 font-semibold text-slate-900">
                                <Link href={`/institution/students/${en.student_id}`} className="hover:text-[#185adb]">
                                  {en.student_name}
                                </Link>
                              </td>
                              <td className="px-3.5 py-2.5 font-mono text-slate-500">{en.student_code}</td>
                              <td className="px-3.5 py-2.5 text-right">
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
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )
                  )}

                  {rosterSubTab === 'invited' && (
                    pendingStudentInvites.length === 0 ? (
                      <div className="py-12 text-center text-xs text-slate-500">No Pending Invites</div>
                    ) : (
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-500 uppercase">
                          <tr>
                            <th className="px-4 py-2.5">Student</th>
                            <th className="px-4 py-2.5">Invite Code</th>
                            <th className="px-4 py-2.5">Status</th>
                            <th className="px-4 py-2.5 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {pendingStudentInvites.map((inv) => (
                            <tr key={inv.id}>
                              <td className="px-4 py-2.5 font-semibold text-slate-900">{inv.invitee_name || inv.invitee_email}</td>
                              <td className="px-4 py-2.5">
                                <button
                                  type="button"
                                  onClick={() => handleCopyInviteCode(inv.invite_code)}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200 font-mono font-semibold text-[#185adb] hover:bg-sky-100 cursor-pointer"
                                >
                                  <span>{inv.invite_code}</span>
                                  {copiedCode === inv.invite_code ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                                </button>
                              </td>
                              <td className="px-4 py-2.5">
                                <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[10px] font-semibold">
                                  PENDING
                                </span>
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                <button
                                  type="button"
                                  onClick={() => handleCancelInvitation(inv.id)}
                                  className="text-red-500 hover:underline text-[11px] font-medium cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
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
                <div className="space-y-4">
                  <form onSubmit={handleSaveAcademics} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Label</label>
                        <input
                          type="text"
                          value={academicsForm.class_label}
                          onChange={(e) => setAcademicsForm({ ...academicsForm, class_label: e.target.value })}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Room</label>
                        <input
                          type="text"
                          value={academicsForm.room_number}
                          onChange={(e) => setAcademicsForm({ ...academicsForm, room_number: e.target.value })}
                          placeholder="e.g. 101"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Session</label>
                        <input
                          type="text"
                          value={academicsForm.academic_year}
                          onChange={(e) => setAcademicsForm({ ...academicsForm, academic_year: e.target.value })}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                        />
                      </div>
                    </div>

                    {/* Homeroom Teacher Picker + Direct Invite */}
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Homeroom Teacher</label>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={academicsForm.homeroom_teacher_id}
                          onChange={(e) => setAcademicsForm({ ...academicsForm, homeroom_teacher_id: e.target.value })}
                          className="flex-1 min-w-[200px] px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                        >
                          <option value="">Unassigned</option>
                          {teachers.map((t) => {
                            const occupied = teacherHomeroomMap.get(t.id);
                            const busyOther = occupied && occupied.id !== currentClass.id;
                            return (
                              <option key={t.id} value={t.id}>
                                {t.full_name} ({t.staff_code}){busyOther ? ` • Assigned: ${occupied.class_label || `${occupied.class_grade}-${occupied.section}`}` : ''}
                              </option>
                            );
                          })}
                        </select>
                        <button
                          type="button"
                          disabled={!academicsForm.homeroom_teacher_id || busy === 'invite_hr'}
                          onClick={handleInviteHomeroomTeacher}
                          className="px-3.5 py-2 rounded-xl border border-sky-200 bg-sky-50 text-[#185adb] font-semibold disabled:opacity-40 flex items-center gap-1.5 cursor-pointer"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          <span>{busy === 'invite_hr' ? 'Sending...' : 'Send Invite'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Subjects Tag Chip Editor */}
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1.5">Subjects</label>
                      <div className="flex flex-wrap items-center gap-1.5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl">
                        {academicsForm.subjects.map((sub) => (
                          <span
                            key={sub}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-800 font-medium"
                          >
                            <span>{sub}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setAcademicsForm((prev) => ({
                                  ...prev,
                                  subjects: prev.subjects.filter((s) => s !== sub),
                                }))
                              }
                              className="text-slate-400 hover:text-red-500 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={subjectDraft}
                            onChange={(e) => setSubjectDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                addSubjectChip();
                              }
                            }}
                            placeholder="Add subject..."
                            className="px-2 py-1 bg-transparent text-xs outline-none min-w-[120px]"
                          />
                          {subjectDraft.trim() && (
                            <button
                              type="button"
                              onClick={addSubjectChip}
                              className="px-2 py-0.5 rounded-md bg-[#185adb] text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Add
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-end pt-2 border-t border-slate-100">
                      <button
                        type="submit"
                        disabled={busy === 'academics'}
                        className="px-5 py-2 rounded-xl bg-[#185adb] text-white font-semibold disabled:opacity-50 cursor-pointer"
                      >
                        {busy === 'academics' ? 'Saving...' : 'Save Academics'}
                      </button>
                    </div>
                  </form>

                    {/* Fee Plan linked to class_id */}
                    <form onSubmit={handleSaveFeeStructure} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <CreditCard className="w-4 h-4 text-[#185adb]" />
                        <span className="text-sm font-semibold text-slate-900">Class Fee Plan</span>
                      </div>
                      <span className="text-sm font-semibold text-emerald-700">
                        ₹{totalFeePreview.toLocaleString('en-IN')} / yr
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                      {[
                        { key: 'tuition_fee', label: 'Tuition' },
                        { key: 'development_fee', label: 'Development' },
                        { key: 'laboratory_fee', label: 'Lab' },
                        { key: 'library_fee', label: 'Library' },
                        { key: 'sports_activity_fee', label: 'Sports' },
                      ].map((f) => (
                        <div key={f.key}>
                          <label className="block font-medium text-slate-600 mb-1">{f.label}</label>
                          <input
                            type="number"
                            min={0}
                            value={(feeForm as any)[f.key]}
                            onChange={(e) => setFeeForm({ ...feeForm, [f.key]: Number(e.target.value) })}
                            className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={busy === 'fees'}
                        className="px-5 py-2 rounded-xl bg-[#185adb] text-white font-semibold disabled:opacity-50 cursor-pointer"
                      >
                        {busy === 'fees' ? 'Saving...' : 'Save Fee Plan'}
                      </button>
                    </div>
                  </form>

                  {/* Canonical Subject Curriculum for this Class (Drives Timetable & Exam Papers) */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-xs">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <BookOpen className="w-4 h-4 text-[#185adb]" />
                        <span className="text-sm font-semibold text-slate-900">Class Curriculum ({currentClassSubjects.length})</span>
                      </div>
                      {subjectsCatalog.length < 5 && (
                        <button
                          type="button"
                          onClick={handleSeedStandardSubjects}
                          disabled={busy === 'seed_sub'}
                          className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
                        >
                          {busy === 'seed_sub' ? 'Loading...' : 'Load Standard'}
                        </button>
                      )}
                    </div>

                    {currentClassSubjects.length > 0 && (
                      <div className="border border-slate-200 rounded-xl overflow-hidden">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-500 uppercase">
                            <tr>
                              <th className="px-3 py-2">Subject</th>
                              <th className="px-3 py-2">Faculty</th>
                              <th className="px-3 py-2">Wkly</th>
                              <th className="px-3 py-2">Pass / Max</th>
                              <th className="px-3 py-2 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {currentClassSubjects.map((cs) => (
                              <tr key={cs.id}>
                                <td className="px-3 py-2 font-semibold text-slate-900">
                                  {cs.subject_name} <span className="text-[10px] font-mono text-slate-400">({cs.subject_code})</span>
                                </td>
                                <td className="px-3 py-2 text-slate-600">{cs.resolved_teacher_name || cs.teacher_name || 'Unassigned'}</td>
                                <td className="px-3 py-2 font-mono">{cs.periods_per_week || 5}/wk</td>
                                <td className="px-3 py-2 font-mono">{cs.passing_marks} / {cs.max_marks}</td>
                                <td className="px-3 py-2 text-right">
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveClassSubject(cs.id)}
                                    className="text-red-500 hover:bg-red-50 p-1 rounded cursor-pointer"
                                    title="Remove subject"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    <form onSubmit={handleMapClassSubject} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end pt-2 border-t border-slate-100">
                      <div className="sm:col-span-3">
                        <label className="block text-[10px] font-semibold text-slate-500 mb-1">Subject</label>
                        {subjectsCatalog.length > 0 ? (
                          <select
                            value={curriculumForm.subject_id}
                            onChange={(e) => {
                              const picked = subjectsCatalog.find((s) => s.id === e.target.value);
                              setCurriculumForm({
                                ...curriculumForm,
                                subject_id: e.target.value,
                                subject_name: picked ? '' : curriculumForm.subject_name,
                                max_marks: picked ? Number(picked.default_max_marks) || 100 : curriculumForm.max_marks,
                                passing_marks: picked ? Number(picked.default_passing_marks) || 33 : curriculumForm.passing_marks,
                              });
                            }}
                            className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                          >
                            <option value="">Custom Subject...</option>
                            {subjectsCatalog.map((s) => (
                              <option key={s.id} value={s.id}>{s.name} ({s.code})</option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            placeholder="e.g. Mathematics"
                            value={curriculumForm.subject_name}
                            onChange={(e) => setCurriculumForm({ ...curriculumForm, subject_name: e.target.value })}
                            className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                          />
                        )}
                      </div>
                      {subjectsCatalog.length > 0 && !curriculumForm.subject_id && (
                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-semibold text-slate-500 mb-1">Custom Name</label>
                          <input
                            type="text"
                            placeholder="New subject"
                            value={curriculumForm.subject_name}
                            onChange={(e) => setCurriculumForm({ ...curriculumForm, subject_name: e.target.value })}
                            className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                          />
                        </div>
                      )}
                      <div className={cn(subjectsCatalog.length > 0 && !curriculumForm.subject_id ? 'sm:col-span-3' : 'sm:col-span-4')}>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-1">Faculty</label>
                        <select
                          value={curriculumForm.teacher_id}
                          onChange={(e) => setCurriculumForm({ ...curriculumForm, teacher_id: e.target.value })}
                          className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                        >
                          <option value="">Any Faculty</option>
                          {(() => {
                            const matched = curriculumForm.subject_id
                              ? teachers.filter((t) => Array.isArray(t.subject_ids) && t.subject_ids.includes(curriculumForm.subject_id))
                              : [];
                            const list = matched.length > 0 ? matched : teachers;
                            return list.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.full_name}{matched.length > 0 ? ' ✓' : ''}
                              </option>
                            ));
                          })()}
                        </select>
                      </div>
                      <div className="sm:col-span-1">
                        <label className="block text-[10px] font-semibold text-slate-500 mb-1">Max</label>
                        <input
                          type="number"
                          value={curriculumForm.max_marks}
                          onChange={(e) => setCurriculumForm({ ...curriculumForm, max_marks: Number(e.target.value) })}
                          className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <label className="block text-[10px] font-semibold text-slate-500 mb-1">Pass</label>
                        <input
                          type="number"
                          value={curriculumForm.passing_marks}
                          onChange={(e) => setCurriculumForm({ ...curriculumForm, passing_marks: Number(e.target.value) })}
                          className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <label className="block text-[10px] font-semibold text-slate-500 mb-1">Wkly</label>
                        <input
                          type="number"
                          min={1}
                          max={15}
                          value={curriculumForm.periods_per_week}
                          onChange={(e) => setCurriculumForm({ ...curriculumForm, periods_per_week: Number(e.target.value) })}
                          className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                        />
                      </div>
                      <div className={cn(subjectsCatalog.length > 0 && !curriculumForm.subject_id ? 'sm:col-span-1' : 'sm:col-span-2')}>
                        <button
                          type="submit"
                          disabled={busy === 'map_sub'}
                          className="w-full py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Map
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              {/* TAB 3: TIMETABLE (Mon-Sat x Bell Slots with Live Clash Filter) */}
              {mainTab === 'timetable' && (
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-[#185adb]" />
                      <span className="text-xs font-semibold text-slate-900">Weekly Grid</span>
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded-full text-[10px] font-semibold border',
                          classTimetableStatus === 'published'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        )}
                      >
                        {classTimetableStatus === 'published' ? 'Published' : classTimetableStatus === 'draft' ? 'Draft' : 'Empty'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <Link
                        href="/institution/timetable"
                        className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700"
                      >
                        Bell Slots
                      </Link>
                      <button
                        type="button"
                        disabled={classTimetableSlots.length === 0 || busy === 'pub_tt'}
                        onClick={handleToggleTimetablePublish}
                        className={cn(
                          'px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer',
                          classTimetableStatus === 'published'
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-[#185adb] text-white hover:bg-[#1344a8]'
                        )}
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{classTimetableStatus === 'published' ? 'Set Draft' : 'Publish'}</span>
                      </button>
                    </div>
                  </div>

                  {periodSlots.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-500 space-y-2">
                      <div>No Bell Slots Configured</div>
                      <Link href="/institution/timetable" className="text-[#185adb] font-semibold hover:underline inline-block">
                        Configure Bell Slots
                      </Link>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-[11px] border-collapse">
                        <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-500 uppercase">
                          <tr>
                            <th className="px-3 py-2.5 w-28">Period</th>
                            {WEEKDAYS.map((d) => (
                              <th key={d} className="px-2.5 py-2.5">{d.slice(0, 3)}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {periodSlots.map((p) => {
                            if (p.is_break) {
                              return (
                                <tr key={p.id || p.slot_order} className="bg-amber-50/40">
                                  <td className="px-3 py-2 font-medium text-amber-800">
                                    {p.break_name || p.label}
                                    <span className="block text-[9px] text-amber-600 font-mono">
                                      {p.start_time} – {p.end_time}
                                    </span>
                                  </td>
                                  <td colSpan={6} className="px-3 py-2 text-center text-[10px] text-amber-700 font-medium">
                                    Recess
                                  </td>
                                </tr>
                              );
                            }

                            return (
                              <tr key={p.id || p.slot_order}>
                                <td className="px-3 py-2 bg-slate-50/40 border-r border-slate-100">
                                  <div className="font-semibold text-slate-800">{p.label}</div>
                                  <div className="text-[9px] text-slate-400 font-mono">
                                    {p.start_time} – {p.end_time}
                                  </div>
                                </td>
                                {WEEKDAYS.map((day) => {
                                  const existing = classTimetableSlots.find(
                                    (s) => s.day_of_week === day && Number(s.period_number) === Number(p.slot_order)
                                  );
                                  return (
                                    <td key={day} className="p-1.5 border-r border-slate-100 align-top min-w-[110px]">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const firstMapped = currentClassSubjects[0];
                                          setSlotForm({
                                            subject: existing?.subject || firstMapped?.subject_name || academicsForm.subjects[0] || '',
                                            subject_id: existing?.subject_id || firstMapped?.subject_id || '',
                                            teacher_id: existing?.teacher_id || firstMapped?.teacher_id || '',
                                            room_number: existing?.room_number || currentClass.room_number || '',
                                            status: existing?.status === 'published' ? 'published' : 'draft',
                                          });
                                          setEditingCell({ day, period: p, existing });
                                        }}
                                        className={cn(
                                          'w-full text-left p-2 rounded-lg border transition-all min-h-[52px] cursor-pointer',
                                          existing
                                            ? 'bg-sky-50/60 border-sky-200 hover:border-[#185adb]'
                                            : 'bg-slate-50/50 border-dashed border-slate-200 hover:border-slate-300 text-slate-400 flex items-center justify-center'
                                        )}
                                      >
                                        {existing ? (
                                          <div className="space-y-0.5">
                                            <div className="font-semibold text-slate-900 truncate">{existing.subject}</div>
                                            <div className="text-[10px] text-slate-600 truncate">{existing.teacher_name}</div>
                                            {existing.room_number && existing.room_number !== 'TBD' && (
                                              <div className="text-[9px] font-mono text-slate-400">Room {existing.room_number}</div>
                                            )}
                                          </div>
                                        ) : (
                                          <Plus className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                    </td>
                                  );
                                })}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: PROMOTE (Year-End Batch Rollover) */}
              {mainTab === 'promote' && (
                <form onSubmit={handlePromoteSelected} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2">
                      <ArrowUpRight className="w-4 h-4 text-emerald-600" />
                      <span className="text-sm font-semibold text-slate-900">Promote Batch</span>
                    </div>
                    <span className="text-xs font-medium text-slate-500">
                      {activeRoster.filter((r) => promoteCheckedIds[r.student_id]).length} / {activeRoster.length} Selected
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Target Class *</label>
                      <select
                        required
                        value={promoteForm.target_class_id}
                        onChange={(e) => setPromoteForm({ ...promoteForm, target_class_id: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                      >
                        {classes.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.class_label || `${c.class_grade}-${c.section}`}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">New Session *</label>
                      <input
                        type="text"
                        required
                        value={promoteForm.target_academic_year}
                        onChange={(e) => setPromoteForm({ ...promoteForm, target_academic_year: e.target.value })}
                        placeholder="2027-2028"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                      />
                    </div>
                  </div>

                  <div className="border border-slate-200 rounded-xl overflow-hidden max-h-[260px] overflow-y-auto">
                    {activeRoster.length === 0 ? (
                      <div className="py-8 text-center text-slate-400">No Active Students</div>
                    ) : (
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-500 uppercase sticky top-0">
                          <tr>
                            <th className="px-3 py-2 w-10">
                              <input
                                type="checkbox"
                                checked={activeRoster.length > 0 && activeRoster.every((r) => promoteCheckedIds[r.student_id])}
                                onChange={(e) => {
                                  const next: Record<string, boolean> = {};
                                  if (e.target.checked) activeRoster.forEach((r) => { next[r.student_id] = true; });
                                  setPromoteCheckedIds(next);
                                }}
                              />
                            </th>
                            <th className="px-3 py-2">Roll</th>
                            <th className="px-3 py-2">Student</th>
                            <th className="px-3 py-2">Code</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {activeRoster.map((en) => (
                            <tr key={en.id}>
                              <td className="px-3 py-2">
                                <input
                                  type="checkbox"
                                  checked={Boolean(promoteCheckedIds[en.student_id])}
                                  onChange={(e) =>
                                    setPromoteCheckedIds({ ...promoteCheckedIds, [en.student_id]: e.target.checked })
                                  }
                                />
                              </td>
                              <td className="px-3 py-2 font-mono">{en.roll_number || '—'}</td>
                              <td className="px-3 py-2 font-semibold text-slate-900">{en.student_name}</td>
                              <td className="px-3 py-2 font-mono text-slate-500">{en.student_code}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 flex-wrap gap-3">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={promoteForm.reset_fees}
                        onChange={(e) => setPromoteForm({ ...promoteForm, reset_fees: e.target.checked })}
                        className="rounded border-slate-300"
                      />
                      <span className="font-medium text-slate-700">Apply Target Fees</span>
                    </label>

                    <button
                      type="submit"
                      disabled={busy === 'promote' || activeRoster.length === 0}
                      className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      {busy === 'promote' ? 'Promoting...' : 'Promote Selected'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      )}

      {/* SLIDE-OVER DRAWER: ADD STUDENTS (Unassigned Students) */}
      {isAddDrawerOpen && currentClass && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-xs">
          <div className="bg-white w-full max-w-lg h-full shadow-2xl border-l border-slate-200 flex flex-col">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Add Students</h3>
                <span className="text-[11px] text-slate-500">
                  {currentClass.class_label || `${currentClass.class_grade}-${currentClass.section}`}
                </span>
              </div>
              <button onClick={() => setIsAddDrawerOpen(false)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 border-b border-slate-100 flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={addSearch}
                  onChange={(e) => setAddSearch(e.target.value)}
                  placeholder="Search unassigned students..."
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#185adb]"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  const allChecked = unassignedStudents.length > 0 && unassignedStudents.every((s) => selectedAddIds[s.id]);
                  const next: Record<string, boolean> = {};
                  if (!allChecked) unassignedStudents.forEach((s) => { next[s.id] = true; });
                  setSelectedAddIds(next);
                }}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Select All
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {unassignedStudents.length === 0 ? (
                <div className="py-16 text-center text-xs text-slate-400">No Unassigned Students</div>
              ) : (
                unassignedStudents.map((stu) => (
                  <label
                    key={stu.id}
                    className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 cursor-pointer text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedAddIds[stu.id])}
                        onChange={(e) => setSelectedAddIds({ ...selectedAddIds, [stu.id]: e.target.checked })}
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">{stu.full_name}</div>
                        <div className="text-[11px] text-slate-400 font-mono">{stu.student_code}</div>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-medium shrink-0">
                      Unassigned
                    </span>
                  </label>
                ))
              )}
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600">{selectedAddList.length} Selected</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={selectedAddList.length === 0 || busy === 'invite'}
                  onClick={() => handleAddStudentsAction('invite')}
                  className="px-3.5 py-2 rounded-xl border border-sky-200 bg-sky-50 text-[#185adb] text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  {busy === 'invite' ? 'Sending...' : 'Send Invites'}
                </button>
                <button
                  type="button"
                  disabled={selectedAddList.length === 0 || busy === 'direct'}
                  onClick={() => handleAddStudentsAction('direct')}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  {busy === 'direct' ? 'Enrolling...' : 'Direct Enroll'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: TIMETABLE SLOT EDITOR (With Live Teacher & Room Availability Filter) */}
      {editingCell && currentClass && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Assign Period</h3>
                <span className="text-[11px] text-slate-500">
                  {editingCell.day} • {editingCell.period.label}
                </span>
              </div>
              <button onClick={() => setEditingCell(null)} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSlot} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Subject *</label>
                {currentClassSubjects.length > 0 ? (
                  <select
                    required
                    value={slotForm.subject_id || slotForm.subject}
                    onChange={(e) => {
                      const val = e.target.value;
                      const mapped = currentClassSubjects.find((cs) => cs.subject_id === val || cs.subject_name === val);
                      if (mapped) {
                        setSlotForm((prev) => ({
                          ...prev,
                          subject_id: mapped.subject_id,
                          subject: mapped.subject_name,
                          teacher_id: mapped.teacher_id && !slotOccupancy.busyTeachers.has(mapped.teacher_id) ? mapped.teacher_id : prev.teacher_id,
                        }));
                      } else {
                        setSlotForm((prev) => ({ ...prev, subject_id: '', subject: val }));
                      }
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                  >
                    <option value="">Select Class Subject</option>
                    {currentClassSubjects.map((cs) => (
                      <option key={cs.id} value={cs.subject_id}>
                        {cs.subject_name} ({cs.subject_code})
                      </option>
                    ))}
                  </select>
                ) : (
                  <>
                    <input
                      type="text"
                      required
                      list="class-subjects-list"
                      value={slotForm.subject}
                      onChange={(e) => setSlotForm({ ...slotForm, subject: e.target.value, subject_id: '' })}
                      placeholder="Mathematics"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                    />
                    <datalist id="class-subjects-list">
                      {academicsForm.subjects.map((sub) => (
                        <option key={sub} value={sub} />
                      ))}
                    </datalist>
                  </>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Faculty *</label>
                <select
                  required
                  value={slotForm.teacher_id}
                  onChange={(e) => setSlotForm({ ...slotForm, teacher_id: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                >
                  <option value="">Select Faculty</option>
                  {(() => {
                    const matched = slotForm.subject_id
                      ? teachers.filter((t) => Array.isArray(t.subject_ids) && t.subject_ids.includes(slotForm.subject_id))
                      : [];
                    const list = matched.length > 0 ? matched : teachers;
                    return list.map((t) => {
                      const bookedIn = slotOccupancy.busyTeachers.get(t.id);
                      return (
                        <option key={t.id} value={t.id} disabled={Boolean(bookedIn)}>
                          {t.full_name}{matched.length > 0 ? ' ✓' : ''}{bookedIn ? ` (Booked: ${bookedIn})` : ''}
                        </option>
                      );
                    });
                  })()}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Room</label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={slotForm.room_number}
                    onChange={(e) => setSlotForm({ ...slotForm, room_number: e.target.value })}
                    placeholder="Room #"
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  />
                  <select
                    value={slotForm.room_number}
                    onChange={(e) => setSlotForm({ ...slotForm, room_number: e.target.value })}
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  >
                    <option value="">Pick Room</option>
                    {distinctRooms.map((r) => {
                      const bookedIn = slotOccupancy.busyRooms.get(r);
                      return (
                        <option key={r} value={r} disabled={Boolean(bookedIn)}>
                          {r}{bookedIn ? ` (Booked: ${bookedIn})` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                {editingCell.existing?.id ? (
                  <button
                    type="button"
                    disabled={busy === 'clear_slot'}
                    onClick={handleClearSlot}
                    className="px-3 py-2 rounded-xl text-red-600 hover:bg-red-50 font-semibold cursor-pointer"
                  >
                    Clear
                  </button>
                ) : (
                  <div />
                )}
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setEditingCell(null)} className="px-4 py-2 rounded-xl text-slate-600 cursor-pointer">
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy === 'save_slot'}
                    className="px-5 py-2 rounded-xl bg-[#185adb] text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {busy === 'save_slot' ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: TRANSFER STUDENTS */}
      {isTransferOpen && currentClass && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Transfer Students</h3>
              <button onClick={() => setIsTransferOpen(false)} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleTransferStudents} className="p-5 space-y-4 text-xs">
              <div className="px-3 py-2 rounded-xl bg-slate-100 text-slate-700 font-medium">
                Moving {selectedTransferIds.length} student(s) from {currentClass.class_label || `${currentClass.class_grade}-${currentClass.section}`}
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Target Class *</label>
                <select
                  required
                  value={transferTargetClassId}
                  onChange={(e) => setTransferTargetClassId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                >
                  <option value="">Select Class</option>
                  {classes
                    .filter((c) => c.id !== currentClass.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.class_label || `${c.class_grade}-${c.section}`}
                      </option>
                    ))}
                </select>
              </div>
              <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
                <button type="button" onClick={() => setIsTransferOpen(false)} className="px-4 py-2 rounded-xl text-slate-600 cursor-pointer">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy === 'transfer' || !transferTargetClassId}
                  className="px-5 py-2 rounded-xl bg-[#185adb] text-white font-semibold cursor-pointer disabled:opacity-40"
                >
                  {busy === 'transfer' ? 'Moving...' : 'Transfer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CONFIGURE GRADES (Grades Class 5 - Class 12) */}
      {isGradeSetupOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Configure Grades</h3>
              <button onClick={() => setIsGradeSetupOpen(false)} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfigureGrades} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {STANDARD_GRADES.map((grade) => {
                  const alreadyExists = existingGradesSet.has(grade.toLowerCase());
                  const checked = alreadyExists || Boolean(selectedSetupGrades[grade]);
                  return (
                    <button
                      key={grade}
                      type="button"
                      disabled={alreadyExists}
                      onClick={() => setSelectedSetupGrades((prev) => ({ ...prev, [grade]: !prev[grade] }))}
                      className={cn(
                        'px-3 py-2.5 rounded-xl border text-left flex items-center justify-between transition-all',
                        alreadyExists
                          ? 'bg-emerald-50/60 border-emerald-200 text-emerald-700 cursor-not-allowed'
                          : checked
                          ? 'bg-sky-50/80 border-[#185adb] text-[#185adb] cursor-pointer'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-white cursor-pointer'
                      )}
                    >
                      <span className="font-semibold">{grade}</span>
                      <div
                        className={cn(
                          'w-4 h-4 rounded-md border flex items-center justify-center',
                          alreadyExists
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : checked
                            ? 'bg-[#185adb] border-[#185adb] text-white'
                            : 'border-slate-300 bg-white'
                        )}
                      >
                        {checked && <Check className="w-3 h-3" />}
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button type="button" onClick={() => setIsGradeSetupOpen(false)} className="px-4 py-2 rounded-xl text-slate-600 cursor-pointer">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy === 'configure'}
                  className="px-5 py-2 rounded-xl bg-[#185adb] text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {busy === 'configure' ? 'Adding...' : 'Add Grades'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: DELETE CONFIRMATION */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Delete Class</h3>
              <button onClick={() => setDeleteTarget(null)} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <div className="font-semibold text-slate-900">
                Delete {deleteTarget.class_label || `${deleteTarget.class_grade}-${deleteTarget.section}`}?
              </div>
              {Number(deleteTarget.active_count || 0) > 0 ? (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 font-medium">
                  {deleteTarget.active_count} enrolled student{deleteTarget.active_count === 1 ? '' : 's'} will be unassigned.
                </div>
              ) : (
                <div className="text-slate-500">This removes the section permanently.</div>
              )}
              <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
                <button type="button" onClick={() => setDeleteTarget(null)} className="px-4 py-2 rounded-xl text-slate-600 cursor-pointer">
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy === 'delete'}
                  onClick={handleConfirmDelete}
                  className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {busy === 'delete' ? 'Deleting...' : 'Delete'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
