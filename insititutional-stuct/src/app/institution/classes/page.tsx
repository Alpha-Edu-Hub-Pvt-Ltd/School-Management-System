'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  BookOpen, Plus, Users, CreditCard, Mail, Check, X,
  Loader2, RefreshCw, Trash2, CheckCircle2, AlertCircle, ArrowUpRight, ExternalLink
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

  const [selectedClassId, setSelectedClassId] = useState('');
  const [activeSessionYear, setActiveSessionYear] = useState('2026-2027');
  const [subTab, setSubTab] = useState<'roster' | 'edit' | 'batch' | 'invites' | 'fees'>('roster');
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // One-Go Initial Grade Setup State (Grades Class 5 - Class 12)
  const [isGradeSetupOpen, setIsGradeSetupOpen] = useState(false);
  const [selectedSetupGrades, setSelectedSetupGrades] = useState<Record<string, boolean>>({});

  // Delete Confirmation Modal State
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);

  // Promote Batch Modal
  const [isPromoteOpen, setIsPromoteOpen] = useState(false);
  const [promoteForm, setPromoteForm] = useState({
    target_class_id: '',
    target_academic_year: `${new Date().getFullYear() + 1}-${new Date().getFullYear() + 2}`,
    reset_fees: true,
  });

  // Batch Invite / Enroll State
  const [studentFilter, setStudentFilter] = useState<'unassigned' | 'all'>('unassigned');
  const [selectedStudentIds, setSelectedStudentIds] = useState<Record<string, boolean>>({});
  const [rollNumbers, setRollNumbers] = useState<Record<string, string>>({});

  // Invite Faculty Modal
  const [isInviteTeacherOpen, setIsInviteTeacherOpen] = useState(false);
  const [teacherInviteForm, setTeacherInviteForm] = useState({
    invitee_id: '',
    role: 'HOMEROOM' as 'HOMEROOM' | 'SUBJECT_TEACHER',
    subjectsText: '',
  });

  // Fee Structure Form
  const [feeForm, setFeeForm] = useState({
    tuition_fee: 0,
    development_fee: 0,
    laboratory_fee: 0,
    library_fee: 0,
    sports_activity_fee: 0,
  });

  // Edit Class Form
  const [editForm, setEditForm] = useState({
    class_label: '',
    room_number: '',
    academic_year: '',
    subjectsText: '',
    homeroom_teacher_id: '',
  });

  const notify = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 4000);
  };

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

  // Group classes by canonical class_grade (Class 12 -> Class 5, sections A..Z)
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

  // Sync forms when selected class changes
  useEffect(() => {
    if (!currentClass) return;
    const fs = currentClass.fee_structure;
    setFeeForm({
      tuition_fee: Number(fs?.tuition_fee || 0),
      development_fee: Number(fs?.development_fee || 0),
      laboratory_fee: Number(fs?.laboratory_fee || 0),
      library_fee: Number(fs?.library_fee || 0),
      sports_activity_fee: Number(fs?.sports_activity_fee || 0),
    });
    setEditForm({
      class_label: currentClass.class_label || `${currentClass.class_grade}-${currentClass.section}`,
      room_number: currentClass.room_number || '',
      academic_year: currentClass.academic_year || activeSessionYear,
      subjectsText: Array.isArray(currentClass.subjects) ? currentClass.subjects.join(', ') : '',
      homeroom_teacher_id: currentClass.homeroom_teacher_id || '',
    });
  }, [currentClass?.id, currentClass?.room_number, currentClass?.homeroom_teacher_id, currentClass?.academic_year]);

  const classEnrollments = useMemo(() => {
    if (!currentClass) return [];
    const fromTable = enrollments.filter((e) => e.class_id === currentClass.id);
    const seenStudentIds = new Set(fromTable.map((e) => e.student_id));
    const fallbackDirect = students
      .filter((s) => s.class_id === currentClass.id && !seenStudentIds.has(s.id))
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

  const classInvitations = useMemo(
    () => (currentClass ? invitations.filter((i) => i.class_id === currentClass.id) : []),
    [invitations, currentClass]
  );

  const candidateStudents = useMemo(() => {
    if (!currentClass) return [];
    const activeIdsInClass = new Set(
      classEnrollments.filter((e) => e.status === 'ACTIVE').map((e) => e.student_id)
    );
    return students.filter((s) => {
      if (activeIdsInClass.has(s.id)) return false;
      if (studentFilter === 'unassigned') return !s.class_id;
      return true;
    });
  }, [students, classEnrollments, studentFilter, currentClass]);

  const selectedList = useMemo(
    () => candidateStudents.filter((s) => selectedStudentIds[s.id]),
    [candidateStudents, selectedStudentIds]
  );

  // One-go batch setup for Grades Class 5 .. Class 12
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

  // Automatic successive section assignment (+ button on Grade header, zero picker)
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

  const handleBatchInvite = async () => {
    if (!currentClass || selectedList.length === 0) return;
    try {
      setBusy('invite');
      const invitees = selectedList.map((stu) => ({
        invitee_type: 'STUDENT',
        invitee_id: stu.id,
        invitee_name: stu.full_name,
        invitee_email: stu.student_email || '',
        role: 'STUDENT',
        roll_number: rollNumbers[stu.id] || stu.roll_number || null,
      }));
      const res = await fetch('/api/institution/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'batch_invite', class_id: currentClass.id, invitees }),
      });
      const json = await res.json();
      if (json.success) {
        setSelectedStudentIds({});
        notify(json.message);
        await fetchData();
      } else {
        notify(json.error, 'error');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleBatchEnrollDirect = async () => {
    if (!currentClass || selectedList.length === 0) return;
    try {
      setBusy('enroll');
      const payload = selectedList.map((stu) => ({
        student_id: stu.id,
        roll_number: rollNumbers[stu.id] || stu.roll_number || null,
      }));
      const res = await fetch('/api/institution/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'batch_enroll_direct', class_id: currentClass.id, students: payload }),
      });
      const json = await res.json();
      if (json.success) {
        setSelectedStudentIds({});
        notify(json.message);
        await fetchData();
      } else {
        notify(json.error, 'error');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleAutoRollNumbers = () => {
    const next: Record<string, string> = { ...rollNumbers };
    let seq = classEnrollments.filter((e) => e.status === 'ACTIVE').length + 1;
    candidateStudents.forEach((stu) => {
      if (selectedStudentIds[stu.id]) {
        next[stu.id] = String(seq++).padStart(2, '0');
      }
    });
    setRollNumbers(next);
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
        notify(json.error, 'error');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleUpdateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentClass) return;
    try {
      setBusy('update');
      const subjects = editForm.subjectsText.split(',').map((s) => s.trim()).filter(Boolean);

      // Enforce homeroom uniqueness (uq_inst_homeroom_teacher) before/alongside class metadata save
      const hrRes = await fetch('/api/institution/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'assign_homeroom',
          class_id: currentClass.id,
          homeroom_teacher_id: editForm.homeroom_teacher_id || null,
          transfer_homeroom: false,
        }),
      }).then((r) => r.json());

      if (!hrRes.success) {
        notify(hrRes.error || 'Homeroom assignment conflict', 'error');
        return;
      }

      const updRes = await fetch('/api/institution/classes', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: currentClass.id,
          class_label: editForm.class_label,
          room_number: editForm.room_number,
          academic_year: editForm.academic_year,
          subjects,
        }),
      }).then((r) => r.json());

      if (updRes.success) {
        notify('Class saved');
        await fetchData();
      } else {
        notify(updRes.error, 'error');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleInviteTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentClass || !teacherInviteForm.invitee_id) return;
    const t = teachers.find((x) => x.id === teacherInviteForm.invitee_id);
    if (!t) return;
    try {
      setBusy('invite_teacher');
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
              role: teacherInviteForm.role,
              subjects: teacherInviteForm.subjectsText.split(',').map((s) => s.trim()).filter(Boolean),
            },
          ],
        }),
      });
      const json = await res.json();
      if (json.success) {
        setIsInviteTeacherOpen(false);
        notify('Teacher invited');
        await fetchData();
      } else {
        notify(json.error, 'error');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleArchiveEnrollment = async (enrollmentId: string) => {
    const res = await fetch('/api/institution/classes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'archive_enrollment', enrollment_id: enrollmentId }),
    });
    const json = await res.json();
    if (json.success) {
      notify('Archived');
      await fetchData();
    }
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

  const openPromoteModal = () => {
    const otherClass = classes.find((c) => c.id !== currentClass?.id);
    const yrParts = String(activeSessionYear || '2026-2027').split('-').map((n) => parseInt(n, 10));
    const nextYear = yrParts.length === 2 && !isNaN(yrParts[0]) && !isNaN(yrParts[1])
      ? `${yrParts[0] + 1}-${yrParts[1] + 1}`
      : `${new Date().getFullYear() + 1}-${new Date().getFullYear() + 2}`;
    setPromoteForm({
      target_class_id: otherClass?.id || currentClass?.id || '',
      target_academic_year: nextYear,
      reset_fees: true,
    });
    setIsPromoteOpen(true);
  };

  const handlePromoteBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentClass || !promoteForm.target_class_id || !promoteForm.target_academic_year.trim()) return;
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
          reset_fees: promoteForm.reset_fees,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setIsPromoteOpen(false);
        notify(json.message);
        await fetchData();
      } else {
        notify(json.error, 'error');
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
            className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} />
          </button>
          {currentClass && (
            <button
              onClick={openPromoteModal}
              className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowUpRight className="w-4 h-4 text-emerald-600" />
              <span>Promote</span>
            </button>
          )}
          <button
            onClick={openGradeSetupModal}
            className="px-4 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Configure Grades</span>
          </button>
        </div>
      </div>

      {/* Main View */}
      {loading && classes.length === 0 ? (
        <div className="py-20 text-center text-xs text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#185adb]" />
          Loading...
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
        /* GRADE-GROUPED DIRECTORY + SELECTED SECTION DOSSIER */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Grade Groups & Section Cards */}
          <div className="lg:col-span-5 space-y-3.5">
            {groupedGrades.map(({ grade, sections }) => {
              const isAdding = busy === `add-${grade}`;
              return (
                <div key={grade} className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden">
                  {/* Grade Group Header with Zero-Picker Auto '+' Button */}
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
                      className="w-7 h-7 rounded-lg bg-white border border-slate-200 hover:border-[#185adb] hover:text-[#185adb] text-slate-600 flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {isAdding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  {/* Section Cards */}
                  <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
                    {sections.map((cls) => {
                      const active = currentClass?.id === cls.id;
                      const hasHomeroom = Boolean(cls.homeroom_teacher_id);
                      return (
                        <div
                          key={cls.id}
                          onClick={() => setSelectedClassId(cls.id)}
                          className={cn(
                            'p-3 rounded-xl border transition-all cursor-pointer group flex items-center justify-between gap-2',
                            active
                              ? 'bg-sky-50/70 border-[#185adb] shadow-2xs'
                              : 'bg-white border-slate-200/80 hover:border-slate-300 hover:bg-slate-50/40'
                          )}
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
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

          {/* Right: Class Detail Workspace */}
          {currentClass && (
            <div className="lg:col-span-7 space-y-4">
              {/* Summary Card */}
              <div className="bg-white rounded-2xl p-4 border border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="text-[10px] font-medium text-slate-400 uppercase block">Class</span>
                  <span className="text-sm font-semibold text-slate-900">
                    {currentClass.class_label || `${currentClass.class_grade}-${currentClass.section}`}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-medium text-slate-400 uppercase block">Homeroom</span>
                  <div className="flex items-center gap-1 mt-0.5">
                    {currentClass.homeroom_teacher_id && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    )}
                    <span className="font-semibold text-slate-800 truncate">
                      {currentClass.homeroom_teacher_name || 'Unassigned'}
                    </span>
                  </div>
                </div>
                <div>
                  <span className="text-[10px] font-medium text-slate-400 uppercase block">Students</span>
                  <span className="font-semibold text-emerald-700">{currentClass.active_count || 0} Active</span>
                </div>
                <div>
                  <span className="text-[10px] font-medium text-slate-400 uppercase block">Annual Fee</span>
                  <Link
                    href="/institution/fees"
                    className="font-semibold text-[#185adb] hover:underline inline-flex items-center gap-1"
                  >
                    <span>
                      {currentClass.fee_structure
                        ? `₹${Number(currentClass.fee_structure.total_annual_fee).toLocaleString('en-IN')}`
                        : 'Set Fee'}
                    </span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>
              </div>

              {/* Sub Tabs */}
              <div className="flex items-center gap-1 bg-white p-1 rounded-2xl border border-slate-200 overflow-x-auto">
                {[
                  { id: 'roster', label: 'Students' },
                  { id: 'edit', label: 'Edit Class' },
                  { id: 'batch', label: 'Batch Invite' },
                  { id: 'invites', label: 'Invitations' },
                  { id: 'fees', label: 'Fee Structure' },
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setSubTab(t.id as any)}
                    className={cn(
                      'px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer',
                      subTab === t.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* TAB: ROSTER */}
              {subTab === 'roster' && (
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  {classEnrollments.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-500">No Students</div>
                  ) : (
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-500 uppercase">
                        <tr>
                          <th className="px-4 py-2.5">Roll</th>
                          <th className="px-4 py-2.5">Student</th>
                          <th className="px-4 py-2.5">Code</th>
                          <th className="px-4 py-2.5">Status</th>
                          <th className="px-4 py-2.5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {classEnrollments.map((en) => (
                          <tr key={en.id}>
                            <td className="px-4 py-2.5 font-mono font-semibold">{en.roll_number || '—'}</td>
                            <td className="px-4 py-2.5 font-semibold text-slate-900">{en.student_name}</td>
                            <td className="px-4 py-2.5 font-mono text-slate-500">{en.student_code}</td>
                            <td className="px-4 py-2.5">
                              <span
                                className={cn(
                                  'px-2 py-0.5 rounded-full text-[10px] font-semibold',
                                  en.status === 'ACTIVE' && 'bg-emerald-50 text-emerald-700',
                                  en.status === 'INVITED' && 'bg-amber-50 text-amber-700',
                                  en.status === 'ARCHIVED' && 'bg-slate-100 text-slate-500'
                                )}
                              >
                                {en.status}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              {en.status === 'ACTIVE' && !en._directOnly && (
                                <button
                                  onClick={() => handleArchiveEnrollment(en.id)}
                                  className="px-2 py-1 rounded-lg text-[11px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                                >
                                  Archive
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {/* TAB: EDIT CLASS */}
              {subTab === 'edit' && (
                <form onSubmit={handleUpdateClass} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Label</label>
                      <input
                        type="text"
                        value={editForm.class_label}
                        onChange={(e) => setEditForm({ ...editForm, class_label: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Room</label>
                      <input
                        type="text"
                        value={editForm.room_number}
                        onChange={(e) => setEditForm({ ...editForm, room_number: e.target.value })}
                        placeholder="e.g. 101"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Homeroom Faculty</label>
                      <select
                        value={editForm.homeroom_teacher_id}
                        onChange={(e) => setEditForm({ ...editForm, homeroom_teacher_id: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                      >
                        <option value="">Unassigned</option>
                        {teachers.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.full_name} ({t.staff_code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Academic Year</label>
                      <input
                        type="text"
                        value={editForm.academic_year}
                        onChange={(e) => setEditForm({ ...editForm, academic_year: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Subjects (comma-separated)</label>
                    <input
                      type="text"
                      value={editForm.subjectsText}
                      onChange={(e) => setEditForm({ ...editForm, subjectsText: e.target.value })}
                      placeholder="Mathematics, Science, English"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                    />
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(currentClass)}
                      className="px-3 py-2 rounded-xl text-red-600 hover:bg-red-50 font-semibold cursor-pointer"
                    >
                      Delete Class
                    </button>
                    <button
                      type="submit"
                      disabled={busy === 'update'}
                      className="px-5 py-2 rounded-xl bg-[#185adb] text-white font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {busy === 'update' ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </form>
              )}

              {/* TAB: BATCH INVITE / ENROLL */}
              {subTab === 'batch' && (
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setStudentFilter('unassigned')}
                        className={cn(
                          'px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer',
                          studentFilter === 'unassigned' ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 text-slate-600 border-slate-200'
                        )}
                      >
                        Unassigned
                      </button>
                      <button
                        onClick={() => setStudentFilter('all')}
                        className={cn(
                          'px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer',
                          studentFilter === 'all' ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 text-slate-600 border-slate-200'
                        )}
                      >
                        All Students
                      </button>
                      <button
                        onClick={handleAutoRollNumbers}
                        disabled={selectedList.length === 0}
                        className="px-3 py-1 rounded-lg text-xs font-medium border border-slate-200 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                      >
                        Auto Roll #
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={handleBatchInvite}
                        disabled={selectedList.length === 0 || busy === 'invite'}
                        className="px-3.5 py-1.5 rounded-xl border border-sky-200 bg-sky-50 text-[#185adb] text-xs font-semibold disabled:opacity-40 cursor-pointer"
                      >
                        {busy === 'invite' ? 'Sending...' : `Invite (${selectedList.length})`}
                      </button>
                      <button
                        onClick={handleBatchEnrollDirect}
                        disabled={selectedList.length === 0 || busy === 'enroll'}
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
                      >
                        {busy === 'enroll' ? 'Enrolling...' : `Enroll Active (${selectedList.length})`}
                      </button>
                    </div>
                  </div>

                  <div className="border border-slate-200 rounded-xl overflow-hidden max-h-[380px] overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-500 uppercase sticky top-0">
                        <tr>
                          <th className="px-3 py-2 w-10">
                            <input
                              type="checkbox"
                              checked={candidateStudents.length > 0 && candidateStudents.every((s) => selectedStudentIds[s.id])}
                              onChange={(e) => {
                                const next: Record<string, boolean> = {};
                                if (e.target.checked) candidateStudents.forEach((s) => { next[s.id] = true; });
                                setSelectedStudentIds(next);
                              }}
                            />
                          </th>
                          <th className="px-3 py-2">Student</th>
                          <th className="px-3 py-2">Code</th>
                          <th className="px-3 py-2">Current Class</th>
                          <th className="px-3 py-2 w-24">Roll #</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {candidateStudents.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-8 text-center text-slate-400">
                              No Students
                            </td>
                          </tr>
                        ) : (
                          candidateStudents.map((stu) => (
                            <tr key={stu.id}>
                              <td className="px-3 py-2">
                                <input
                                  type="checkbox"
                                  checked={Boolean(selectedStudentIds[stu.id])}
                                  onChange={(e) => setSelectedStudentIds({ ...selectedStudentIds, [stu.id]: e.target.checked })}
                                />
                              </td>
                              <td className="px-3 py-2 font-semibold text-slate-900">{stu.full_name}</td>
                              <td className="px-3 py-2 font-mono text-slate-500">{stu.student_code}</td>
                              <td className="px-3 py-2 text-slate-600">
                                {stu.class_grade ? `${stu.class_grade}-${stu.section}` : 'Unassigned'}
                              </td>
                              <td className="px-3 py-2">
                                <input
                                  type="text"
                                  value={rollNumbers[stu.id] || ''}
                                  onChange={(e) => setRollNumbers({ ...rollNumbers, [stu.id]: e.target.value })}
                                  placeholder="Roll"
                                  className="w-16 px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg font-mono text-xs"
                                />
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* TAB: INVITATIONS */}
              {subTab === 'invites' && (
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800">Invitations ({classInvitations.length})</span>
                    <button
                      onClick={() => {
                        setTeacherInviteForm({ invitee_id: teachers[0]?.id || '', role: 'HOMEROOM', subjectsText: '' });
                        setIsInviteTeacherOpen(true);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#185adb] text-white text-xs font-semibold cursor-pointer"
                    >
                      Invite Faculty
                    </button>
                  </div>

                  {classInvitations.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400">No Invitations</div>
                  ) : (
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-500 uppercase">
                        <tr>
                          <th className="px-3 py-2">Invitee</th>
                          <th className="px-3 py-2">Role</th>
                          <th className="px-3 py-2">Code</th>
                          <th className="px-3 py-2">Status</th>
                          <th className="px-3 py-2 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {classInvitations.map((inv) => (
                          <tr key={inv.id}>
                            <td className="px-3 py-2 font-semibold text-slate-900">{inv.invitee_name || inv.invitee_email}</td>
                            <td className="px-3 py-2 text-slate-600">{inv.invitee_type} • {inv.role}</td>
                            <td className="px-3 py-2 font-mono font-semibold text-[#185adb]">{inv.invite_code}</td>
                            <td className="px-3 py-2">
                              <span
                                className={cn(
                                  'px-2 py-0.5 rounded-full text-[10px] font-semibold',
                                  inv.status === 'PENDING' && 'bg-amber-50 text-amber-700',
                                  inv.status === 'ACCEPTED' && 'bg-emerald-50 text-emerald-700',
                                  inv.status === 'CANCELLED' && 'bg-slate-100 text-slate-500'
                                )}
                              >
                                {inv.status}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-right">
                              {inv.status === 'PENDING' && (
                                <button
                                  onClick={() => handleCancelInvitation(inv.id)}
                                  className="text-red-500 hover:underline text-[11px] font-medium cursor-pointer"
                                >
                                  Cancel
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {/* TAB: FEE STRUCTURE */}
              {subTab === 'fees' && (
                <form onSubmit={handleSaveFeeStructure} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900">Fee Structure</span>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-semibold text-emerald-700">
                        Total: ₹{totalFeePreview.toLocaleString('en-IN')}
                      </span>
                      <Link href="/institution/fees" className="text-xs font-medium text-[#185adb] hover:underline">
                        Open Fees
                      </Link>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {[
                      { key: 'tuition_fee', label: 'Tuition Fee' },
                      { key: 'development_fee', label: 'Development Fee' },
                      { key: 'laboratory_fee', label: 'Lab Fee' },
                      { key: 'library_fee', label: 'Library Fee' },
                      { key: 'sports_activity_fee', label: 'Sports Fee' },
                    ].map((f) => (
                      <div key={f.key}>
                        <label className="block font-semibold text-slate-700 mb-1">{f.label}</label>
                        <input
                          type="number"
                          min={0}
                          value={(feeForm as any)[f.key]}
                          onChange={(e) => setFeeForm({ ...feeForm, [f.key]: Number(e.target.value) })}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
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
                      {busy === 'fees' ? 'Saving...' : 'Save Fees'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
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

      {/* MODAL: INVITE FACULTY */}
      {isInviteTeacherOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Invite Faculty</h3>
              <button onClick={() => setIsInviteTeacherOpen(false)} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleInviteTeacher} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Faculty *</label>
                <select
                  required
                  value={teacherInviteForm.invitee_id}
                  onChange={(e) => setTeacherInviteForm({ ...teacherInviteForm, invitee_id: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                >
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.full_name} ({t.staff_code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Role</label>
                <select
                  value={teacherInviteForm.role}
                  onChange={(e) => setTeacherInviteForm({ ...teacherInviteForm, role: e.target.value as any })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                >
                  <option value="HOMEROOM">HOMEROOM</option>
                  <option value="SUBJECT_TEACHER">SUBJECT_TEACHER</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Subjects</label>
                <input
                  type="text"
                  value={teacherInviteForm.subjectsText}
                  onChange={(e) => setTeacherInviteForm({ ...teacherInviteForm, subjectsText: e.target.value })}
                  placeholder="Mathematics, Physics"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button type="button" onClick={() => setIsInviteTeacherOpen(false)} className="px-4 py-2 rounded-xl text-slate-600 cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={busy === 'invite_teacher'} className="px-5 py-2 rounded-xl bg-[#185adb] text-white font-semibold cursor-pointer">
                  Send Invite
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: PROMOTE BATCH */}
      {isPromoteOpen && currentClass && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Promote Batch</h3>
              <button onClick={() => setIsPromoteOpen(false)} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handlePromoteBatch} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">From Class</label>
                <div className="px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl font-semibold text-slate-700">
                  {currentClass.class_label || `${currentClass.class_grade}-${currentClass.section}`} ({currentClass.active_count} Active)
                </div>
              </div>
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
              <label className="flex items-center gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={promoteForm.reset_fees}
                  onChange={(e) => setPromoteForm({ ...promoteForm, reset_fees: e.target.checked })}
                  className="rounded border-slate-300"
                />
                <span className="font-medium text-slate-700">Apply Target Fees</span>
              </label>
              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button type="button" onClick={() => setIsPromoteOpen(false)} className="px-4 py-2 rounded-xl text-slate-600 cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={busy === 'promote'} className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer">
                  {busy === 'promote' ? 'Promoting...' : 'Promote'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
