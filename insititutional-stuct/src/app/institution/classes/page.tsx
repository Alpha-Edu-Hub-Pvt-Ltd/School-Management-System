'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  BookOpen, Plus, Users, UserCheck, CreditCard, Mail, Check, X,
  Loader2, RefreshCw, Trash2, CheckCircle2, AlertCircle, Archive, Send, ArrowUpRight
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';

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
  const [subTab, setSubTab] = useState<'roster' | 'batch' | 'invites' | 'fees' | 'settings'>('roster');
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // Promote Batch Modal
  const [isPromoteOpen, setIsPromoteOpen] = useState(false);
  const [promoteForm, setPromoteForm] = useState({
    target_class_id: '',
    target_academic_year: `${new Date().getFullYear() + 1}-${new Date().getFullYear() + 2}`,
    reset_fees: true,
  });

  // Create Class Modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newClass, setNewClass] = useState({
    class_grade: '',
    section: 'A',
    room_number: '',
    academic_year: `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`,
    homeroom_teacher_id: '',
    subjectsText: '',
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
        setClasses(json.classes || []);
        setStudents(json.students || []);
        setTeachers(json.teachers || []);
        setEnrollments(json.enrollments || []);
        setInvitations(json.invitations || []);
        if (json.classes?.length > 0 && (!selectedClassId || !json.classes.some((c: any) => c.id === selectedClassId))) {
          setSelectedClassId(json.classes[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [institution?.id]);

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
      academic_year: currentClass.academic_year || `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`,
      subjectsText: Array.isArray(currentClass.subjects) ? currentClass.subjects.join(', ') : '',
      homeroom_teacher_id: currentClass.homeroom_teacher_id || '',
    });
  }, [currentClass?.id]);

  const classEnrollments = useMemo(
    () => enrollments.filter((e) => e.class_id === currentClass?.id),
    [enrollments, currentClass?.id]
  );

  const classInvitations = useMemo(
    () => invitations.filter((i) => i.class_id === currentClass?.id),
    [invitations, currentClass?.id]
  );

  const candidateStudents = useMemo(() => {
    if (studentFilter === 'unassigned') {
      return students.filter((s) => !s.class_id && !s.class_grade);
    }
    return students;
  }, [students, studentFilter]);

  const selectedList = useMemo(
    () => students.filter((s) => selectedStudentIds[s.id]),
    [students, selectedStudentIds]
  );

  // Actions
  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusy('create');
      const subjects = newClass.subjectsText.split(',').map((s) => s.trim()).filter(Boolean);
      const res = await fetch('/api/institution/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_class',
          class_grade: newClass.class_grade,
          section: newClass.section,
          room_number: newClass.room_number,
          academic_year: newClass.academic_year,
          homeroom_teacher_id: newClass.homeroom_teacher_id || null,
          transfer_homeroom: true,
          subjects,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setIsCreateOpen(false);
        setNewClass({ ...newClass, class_grade: '', room_number: '', subjectsText: '', homeroom_teacher_id: '' });
        if (json.classItem?.id) setSelectedClassId(json.classItem.id);
        notify(json.message);
        await fetchData();
      } else {
        notify(json.error, 'error');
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
      const [updRes, hrRes] = await Promise.all([
        fetch('/api/institution/classes', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: currentClass.id,
            class_label: editForm.class_label,
            room_number: editForm.room_number,
            academic_year: editForm.academic_year,
            subjects,
          }),
        }).then((r) => r.json()),
        fetch('/api/institution/classes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'assign_homeroom',
            class_id: currentClass.id,
            homeroom_teacher_id: editForm.homeroom_teacher_id || null,
            transfer_homeroom: true,
          }),
        }).then((r) => r.json()),
      ]);
      if (updRes.success && hrRes.success) {
        notify('Class saved');
        await fetchData();
      } else {
        notify(updRes.error || hrRes.error, 'error');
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
      const subjects = teacherInviteForm.subjectsText.split(',').map((s) => s.trim()).filter(Boolean);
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
              subjects,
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

  const handleDeleteClass = async () => {
    if (!currentClass || !confirm(`Delete ${currentClass.class_label || currentClass.class_grade}?`)) return;
    const res = await fetch(`/api/institution/classes?id=${currentClass.id}`, { method: 'DELETE' });
    const json = await res.json();
    if (json.success) {
      setSelectedClassId('');
      notify('Class deleted');
      await fetchData();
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
            'fixed top-6 right-6 z-50 px-4 py-3 rounded-2xl shadow-lg flex items-center gap-2 text-xs font-bold border',
            toast.type === 'success' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-red-50 text-red-800 border-red-200'
          )}
        >
          {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <AlertCircle className="w-4 h-4 text-red-600" />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Header */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-lg font-black text-slate-900">Classes</h1>
          <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-bold">
            {classes.length}
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-sky-50 text-[#185adb] border border-sky-200 text-xs font-bold">
            {activeSessionYear}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchData}
            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600"
            title="Refresh"
          >
            <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} />
          </button>
          {currentClass && (
            <button
              onClick={openPromoteModal}
              className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center gap-1.5"
            >
              <ArrowUpRight className="w-4 h-4 text-emerald-600" />
              <span>Promote</span>
            </button>
          )}
          <button
            onClick={() => setIsCreateOpen(true)}
            className="px-4 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-bold flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>New Class</span>
          </button>
        </div>
      </div>

      {/* Main Split View */}
      {loading && classes.length === 0 ? (
        <div className="py-20 text-center text-xs text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#185adb]" />
          Loading...
        </div>
      ) : classes.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 border border-slate-200 text-center space-y-3">
          <BookOpen className="w-8 h-8 text-slate-300 mx-auto" />
          <div className="text-sm font-bold text-slate-800">No Classes</div>
          <button
            onClick={() => setIsCreateOpen(true)}
            className="px-4 py-2 rounded-xl bg-[#185adb] text-white text-xs font-bold"
          >
            New Class
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Class Selector List */}
          <div className="lg:col-span-4 space-y-2">
            {classes.map((cls) => {
              const active = currentClass?.id === cls.id;
              return (
                <button
                  key={cls.id}
                  onClick={() => setSelectedClassId(cls.id)}
                  className={cn(
                    'w-full text-left p-3.5 rounded-2xl border transition-all',
                    active ? 'bg-sky-50/70 border-[#185adb] shadow-2xs' : 'bg-white border-slate-200 hover:bg-slate-50'
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-extrabold text-slate-900">
                      {cls.class_label || `${cls.class_grade}-${cls.section}`}
                    </span>
                    <span className="text-[11px] font-mono font-bold text-slate-600">
                      {cls.room_number ? `Room ${cls.room_number}` : 'No Room'}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                    <span className="truncate">{cls.homeroom_teacher_name || 'No Homeroom'}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-bold text-emerald-700">{cls.active_count} Active</span>
                      {cls.invited_count > 0 && <span className="font-bold text-amber-600">{cls.invited_count} Pending</span>}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Class Detail Workspace */}
          {currentClass && (
            <div className="lg:col-span-8 space-y-4">
              {/* Summary Strip */}
              <div className="bg-white rounded-2xl p-4 border border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Class</span>
                  <span className="text-sm font-black text-slate-900">{currentClass.class_label || `${currentClass.class_grade}-${currentClass.section}`}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Homeroom</span>
                  <span className="font-bold text-slate-800 truncate block">{currentClass.homeroom_teacher_name || 'Unassigned'}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Students</span>
                  <span className="font-bold text-emerald-700">{currentClass.active_count} Active</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Annual Fee</span>
                  <span className="font-bold text-slate-900">
                    {currentClass.fee_structure ? `₹${Number(currentClass.fee_structure.total_annual_fee).toLocaleString('en-IN')}` : 'Unset'}
                  </span>
                </div>
              </div>

              {/* Sub Tabs */}
              <div className="flex items-center gap-1 bg-white p-1 rounded-2xl border border-slate-200 overflow-x-auto">
                {[
                  { id: 'roster', label: 'Roster' },
                  { id: 'batch', label: 'Batch Invite' },
                  { id: 'invites', label: 'Invitations' },
                  { id: 'fees', label: 'Fee Structure' },
                  { id: 'settings', label: 'Settings' },
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setSubTab(t.id as any)}
                    className={cn(
                      'px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap',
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
                    <div className="py-12 text-center text-xs text-slate-500">No Enrollments</div>
                  ) : (
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase">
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
                            <td className="px-4 py-2.5 font-mono font-bold">{en.roll_number || '—'}</td>
                            <td className="px-4 py-2.5 font-bold text-slate-900">{en.student_name}</td>
                            <td className="px-4 py-2.5 font-mono text-slate-500">{en.student_code}</td>
                            <td className="px-4 py-2.5">
                              <span className={cn(
                                'px-2 py-0.5 rounded-full text-[10px] font-bold',
                                en.status === 'ACTIVE' && 'bg-emerald-50 text-emerald-700',
                                en.status === 'INVITED' && 'bg-amber-50 text-amber-700',
                                en.status === 'ARCHIVED' && 'bg-slate-100 text-slate-500'
                              )}>
                                {en.status}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              {en.status === 'ACTIVE' && (
                                <button
                                  onClick={() => handleArchiveEnrollment(en.id)}
                                  className="px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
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

              {/* TAB: BATCH INVITE / ENROLL */}
              {subTab === 'batch' && (
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setStudentFilter('unassigned')}
                        className={cn('px-3 py-1 rounded-lg text-xs font-bold border', studentFilter === 'unassigned' ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 text-slate-600 border-slate-200')}
                      >
                        Unassigned
                      </button>
                      <button
                        onClick={() => setStudentFilter('all')}
                        className={cn('px-3 py-1 rounded-lg text-xs font-bold border', studentFilter === 'all' ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 text-slate-600 border-slate-200')}
                      >
                        All Students
                      </button>
                      <button
                        onClick={handleAutoRollNumbers}
                        disabled={selectedList.length === 0}
                        className="px-3 py-1 rounded-lg text-xs font-semibold border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
                      >
                        Auto Roll #
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={handleBatchInvite}
                        disabled={selectedList.length === 0 || busy === 'invite'}
                        className="px-3.5 py-1.5 rounded-xl border border-sky-200 bg-sky-50 text-[#185adb] text-xs font-bold disabled:opacity-40"
                      >
                        {busy === 'invite' ? 'Sending...' : `Invite (${selectedList.length})`}
                      </button>
                      <button
                        onClick={handleBatchEnrollDirect}
                        disabled={selectedList.length === 0 || busy === 'enroll'}
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold disabled:opacity-40"
                      >
                        {busy === 'enroll' ? 'Enrolling...' : `Enroll Active (${selectedList.length})`}
                      </button>
                    </div>
                  </div>

                  <div className="border border-slate-200 rounded-xl overflow-hidden max-h-[380px] overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase sticky top-0">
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
                          <tr><td colSpan={5} className="py-8 text-center text-slate-400">No Students</td></tr>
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
                              <td className="px-3 py-2 font-bold text-slate-900">{stu.full_name}</td>
                              <td className="px-3 py-2 font-mono text-slate-500">{stu.student_code}</td>
                              <td className="px-3 py-2 text-slate-600">{stu.class_grade ? `${stu.class_grade}-${stu.section}` : 'Unassigned'}</td>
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
                    <span className="text-xs font-bold text-slate-800">Invitations ({classInvitations.length})</span>
                    <button
                      onClick={() => {
                        setTeacherInviteForm({ invitee_id: teachers[0]?.id || '', role: 'HOMEROOM', subjectsText: '' });
                        setIsInviteTeacherOpen(true);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#185adb] text-white text-xs font-bold"
                    >
                      Invite Faculty
                    </button>
                  </div>

                  {classInvitations.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400">No Invitations</div>
                  ) : (
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase">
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
                            <td className="px-3 py-2 font-bold text-slate-900">{inv.invitee_name || inv.invitee_email}</td>
                            <td className="px-3 py-2 text-slate-600">{inv.invitee_type} • {inv.role}</td>
                            <td className="px-3 py-2 font-mono font-bold text-[#185adb]">{inv.invite_code}</td>
                            <td className="px-3 py-2">
                              <span className={cn(
                                'px-2 py-0.5 rounded-full text-[10px] font-bold',
                                inv.status === 'PENDING' && 'bg-amber-50 text-amber-700',
                                inv.status === 'ACCEPTED' && 'bg-emerald-50 text-emerald-700',
                                inv.status === 'CANCELLED' && 'bg-slate-100 text-slate-500'
                              )}>
                                {inv.status}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-right">
                              {inv.status === 'PENDING' && (
                                <button
                                  onClick={() => handleCancelInvitation(inv.id)}
                                  className="text-red-500 hover:underline text-[11px] font-semibold"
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
                    <span className="text-sm font-bold text-slate-900">Fee Structure</span>
                    <span className="text-sm font-black text-emerald-700">Total: ₹{totalFeePreview.toLocaleString('en-IN')}</span>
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
                        <label className="block font-bold text-slate-700 mb-1">{f.label}</label>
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
                      className="px-5 py-2 rounded-xl bg-[#185adb] text-white font-bold disabled:opacity-50"
                    >
                      {busy === 'fees' ? 'Saving...' : 'Save Fees'}
                    </button>
                  </div>
                </form>
              )}

              {/* TAB: SETTINGS */}
              {subTab === 'settings' && (
                <form onSubmit={handleUpdateClass} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Label</label>
                      <input
                        type="text"
                        value={editForm.class_label}
                        onChange={(e) => setEditForm({ ...editForm, class_label: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Room</label>
                      <input
                        type="text"
                        value={editForm.room_number}
                        onChange={(e) => setEditForm({ ...editForm, room_number: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Homeroom Faculty</label>
                      <select
                        value={editForm.homeroom_teacher_id}
                        onChange={(e) => setEditForm({ ...editForm, homeroom_teacher_id: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                      >
                        <option value="">Unassigned</option>
                        {teachers.map((t) => (
                          <option key={t.id} value={t.id}>{t.full_name} ({t.staff_code})</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Academic Year</label>
                      <input
                        type="text"
                        value={editForm.academic_year}
                        onChange={(e) => setEditForm({ ...editForm, academic_year: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Subjects (comma-separated)</label>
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
                      onClick={handleDeleteClass}
                      className="px-3 py-2 rounded-xl text-red-600 hover:bg-red-50 font-bold"
                    >
                      Delete Class
                    </button>
                    <button
                      type="submit"
                      disabled={busy === 'update'}
                      className="px-5 py-2 rounded-xl bg-[#185adb] text-white font-bold"
                    >
                      {busy === 'update' ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      )}

      {/* MODAL: CREATE CLASS */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">New Class</h3>
              <button onClick={() => setIsCreateOpen(false)} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateClass} className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Grade *</label>
                  <input
                    type="text"
                    required
                    value={newClass.class_grade}
                    onChange={(e) => setNewClass({ ...newClass, class_grade: e.target.value })}
                    placeholder="Class 10"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Section *</label>
                  <input
                    type="text"
                    required
                    value={newClass.section}
                    onChange={(e) => setNewClass({ ...newClass, section: e.target.value })}
                    placeholder="A"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Room</label>
                  <input
                    type="text"
                    value={newClass.room_number}
                    onChange={(e) => setNewClass({ ...newClass, room_number: e.target.value })}
                    placeholder="101"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Academic Year</label>
                  <input
                    type="text"
                    value={newClass.academic_year}
                    onChange={(e) => setNewClass({ ...newClass, academic_year: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Homeroom Faculty</label>
                <select
                  value={newClass.homeroom_teacher_id}
                  onChange={(e) => setNewClass({ ...newClass, homeroom_teacher_id: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                >
                  <option value="">Unassigned</option>
                  {teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Subjects (comma-separated)</label>
                <input
                  type="text"
                  value={newClass.subjectsText}
                  onChange={(e) => setNewClass({ ...newClass, subjectsText: e.target.value })}
                  placeholder="Mathematics, Science, English"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button type="button" onClick={() => setIsCreateOpen(false)} className="px-4 py-2 rounded-xl text-slate-600">Cancel</button>
                <button type="submit" disabled={busy === 'create'} className="px-5 py-2 rounded-xl bg-[#185adb] text-white font-bold">
                  {busy === 'create' ? 'Creating...' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: INVITE FACULTY */}
      {isInviteTeacherOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">Invite Faculty</h3>
              <button onClick={() => setIsInviteTeacherOpen(false)} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleInviteTeacher} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Faculty *</label>
                <select
                  required
                  value={teacherInviteForm.invitee_id}
                  onChange={(e) => setTeacherInviteForm({ ...teacherInviteForm, invitee_id: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                >
                  {teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name} ({t.staff_code})</option>)}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Role</label>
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
                <label className="block font-bold text-slate-700 mb-1">Subjects</label>
                <input
                  type="text"
                  value={teacherInviteForm.subjectsText}
                  onChange={(e) => setTeacherInviteForm({ ...teacherInviteForm, subjectsText: e.target.value })}
                  placeholder="Mathematics, Physics"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button type="button" onClick={() => setIsInviteTeacherOpen(false)} className="px-4 py-2 rounded-xl text-slate-600">Cancel</button>
                <button type="submit" disabled={busy === 'invite_teacher'} className="px-5 py-2 rounded-xl bg-[#185adb] text-white font-bold">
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
              <h3 className="text-sm font-extrabold text-slate-900">Promote Batch</h3>
              <button onClick={() => setIsPromoteOpen(false)} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handlePromoteBatch} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">From Class</label>
                <div className="px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl font-bold text-slate-700">
                  {currentClass.class_label || `${currentClass.class_grade}-${currentClass.section}`} ({currentClass.active_count} Active)
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Target Class *</label>
                <select
                  required
                  value={promoteForm.target_class_id}
                  onChange={(e) => setPromoteForm({ ...promoteForm, target_class_id: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.class_label || `${c.class_grade}-${c.section}`}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">New Session *</label>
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
                <span className="font-semibold text-slate-700">Apply Target Fees</span>
              </label>
              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button type="button" onClick={() => setIsPromoteOpen(false)} className="px-4 py-2 rounded-xl text-slate-600">Cancel</button>
                <button type="submit" disabled={busy === 'promote'} className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold">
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
