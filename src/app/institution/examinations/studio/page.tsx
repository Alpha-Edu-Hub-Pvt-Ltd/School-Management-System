'use client';

import React, { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  AlertCircle,
  BookOpen,
  Calendar,
  MapPin,
  UserCheck,
  Award,
  Plus,
  Copy,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';
import { invalidateClientNavCache } from '@/lib/client-cache';
import { EXAM_PHASES, EXAM_STATUSES } from '@/components/institution/examinations/ExaminationModals';
import { StudioScheduleAndHalls } from '@/components/institution/examinations/StudioScheduleAndHalls';
import { StudioDutiesAndPublish } from '@/components/institution/examinations/StudioDutiesAndPublish';

interface ClassSubjectDraft {
  subject_id?: string | null;
  name: string;
  code: string;
  max_marks: number;
  passing_marks: number;
  exam_mode: string;
}

const STEPS = [
  { id: 1 as const, label: 'Exam & Classes', icon: Award },
  { id: 2 as const, label: 'Class Subjects', icon: BookOpen },
  { id: 3 as const, label: 'Datesheet & Rooms', icon: Calendar },
  { id: 4 as const, label: 'Halls & Seating', icon: MapPin },
  { id: 5 as const, label: 'Duties & Publish', icon: UserCheck },
];

function ExaminationStudioContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { institution } = useInstitution();

  const initialExamId = searchParams?.get('examId') || '';
  const initialStepParam = Number(searchParams?.get('step') || '1');
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(
    [1, 2, 3, 4, 5].includes(initialStepParam) ? (initialStepParam as 1 | 2 | 3 | 4 | 5) : 1
  );

  const [examId, setExamId] = useState<string>(initialExamId);
  const [exams, setExams] = useState<any[]>([]);
  const [rooms, setRooms] = useState<any[]>([]);
  const [duties, setDuties] = useState<any[]>([]);
  const [faculty, setFaculty] = useState<any[]>([]);
  const [gradingScales, setGradingScales] = useState<any[]>([]);
  const [classConfigs, setClassConfigs] = useState<any[]>([]);
  const [classSubjects, setClassSubjects] = useState<any[]>([]);
  const [subjectsCatalog, setSubjectsCatalog] = useState<any[]>([]);
  const [seatingData, setSeatingData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const currentYear = new Date().getFullYear();
  const yearOptions = [
    `${currentYear}-${currentYear + 1}`,
    `${currentYear - 1}-${currentYear}`,
    `${currentYear + 1}-${currentYear + 2}`,
  ];

  // Step 1 Form
  const [form, setForm] = useState({
    title: '',
    academic_year: `${currentYear}-${currentYear + 1}`,
    phase: 'Mid-Term Examination',
    grading_scale_name: 'CBSE 9-Point Scale',
    weightage: 100,
    start_date: '',
    end_date: '',
    status: 'Scheduled',
    instructions: '',
    target_class_ids: [] as string[],
    auto_generate_papers: true,
  });

  // Step 2: Per-Class Subject Selection map keyed by canonical class_id
  const [activeClassId, setActiveClassId] = useState<string>('');
  const [perClassSubjects, setPerClassSubjects] = useState<Record<string, ClassSubjectDraft[]>>({});
  const [customSub, setCustomSub] = useState({ name: '', max_marks: 100, passing_marks: 33, exam_mode: 'Written' });

  const notify = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 4000);
  };

  const loadStudioData = async () => {
    try {
      const [examRes, roomRes] = await Promise.all([
        fetch('/api/institution/examinations').then((r) => r.json()),
        fetch('/api/institution/examinations/rooms').then((r) => r.json()),
      ]);
      if (examRes.success) {
        setExams(examRes.examinations || []);
        setDuties(examRes.duties || []);
        setFaculty(examRes.faculty || []);
        setGradingScales(examRes.gradingScales || []);
        const cfgs = Array.isArray(examRes.classConfigs) ? examRes.classConfigs : [];
        const cSubs = Array.isArray(examRes.classSubjects) ? examRes.classSubjects : [];
        setClassConfigs(cfgs);
        setClassSubjects(cSubs);
        setSubjectsCatalog(Array.isArray(examRes.subjectsCatalog) ? examRes.subjectsCatalog : []);

        const targetId = examId || initialExamId;
        if (targetId) {
          const found = (examRes.examinations || []).find((e: any) => e.id === targetId);
          if (found) {
            hydrateFromExam(found, cfgs, cSubs);
          }
        }
      }
      if (roomRes.success && Array.isArray(roomRes.rooms)) {
        setRooms(roomRes.rooms);
      }
    } finally {
      setLoading(false);
    }
  };

  const fetchSeating = async (id: string) => {
    if (!id) return;
    const res = await fetch(`/api/institution/examinations/seating?exam_id=${id}`).then((r) => r.json());
    if (res.success) setSeatingData(res.seating || []);
  };

  const hydrateFromExam = (ex: any, cfgs: any[], cSubs: any[]) => {
    const grades: string[] = Array.isArray(ex.target_grades) ? ex.target_grades : [];
    const secs: string[] = Array.isArray(ex.sections) ? ex.sections : ['A'];
    const matchedIds = cfgs
      .filter(
        (cc) =>
          grades.some((g) => g.toLowerCase() === String(cc.assigned_grade || '').toLowerCase()) &&
          secs.some((s) => s.toUpperCase() === String(cc.assigned_section || 'A').toUpperCase())
      )
      .map((cc) => cc.id);

    setForm((prev) => ({
      ...prev,
      title: ex.title || '',
      academic_year: ex.academic_year || prev.academic_year,
      phase: ex.phase || 'Mid-Term Examination',
      grading_scale_name: ex.grading_scale_name || 'CBSE 9-Point Scale',
      weightage: Number(ex.weightage) || 100,
      start_date: ex.start_date ? String(ex.start_date).slice(0, 10) : '',
      end_date: ex.end_date ? String(ex.end_date).slice(0, 10) : '',
      status: ex.status || 'Scheduled',
      instructions: ex.instructions || '',
      target_class_ids: matchedIds.length > 0 ? matchedIds : prev.target_class_ids,
    }));

    // Build perClassSubjects from existing exam papers first, falling back to institutional_class_subjects
    const papersList: any[] = Array.isArray(ex.papers) ? ex.papers : [];
    const nextMap: Record<string, ClassSubjectDraft[]> = {};
    for (const cid of matchedIds) {
      const clsPapers = papersList.filter((p) => p.class_id === cid);
      if (clsPapers.length > 0) {
        nextMap[cid] = clsPapers.map((p) => ({
          subject_id: p.subject_id || null,
          name: p.subject,
          code: p.paper_code || p.subject.slice(0, 4).toUpperCase(),
          max_marks: Number(p.max_marks) || 100,
          passing_marks: p.passing_marks !== undefined ? Number(p.passing_marks) : 33,
          exam_mode: p.exam_mode || 'Written',
        }));
      } else {
        const mapped = cSubs.filter((cs) => cs.class_id === cid);
        nextMap[cid] = mapped.map((m) => ({
          subject_id: m.subject_id,
          name: m.subject_name,
          code: m.subject_code || m.subject_name.slice(0, 4).toUpperCase(),
          max_marks: Number(m.max_marks) || 100,
          passing_marks: m.passing_marks !== undefined ? Number(m.passing_marks) : 33,
          exam_mode: 'Written',
        }));
      }
    }
    setPerClassSubjects((prev) => (Object.keys(prev).length > 0 ? prev : nextMap));
    if (matchedIds[0]) setActiveClassId((prev) => prev || matchedIds[0]);
  };

  const loadStudioRef = useRef(loadStudioData);
  loadStudioRef.current = loadStudioData;

  useEffect(() => {
    loadStudioRef.current();
  }, [institution?.id]);

  useEffect(() => {
    if (examId) fetchSeating(examId);
  }, [examId]);

  const currentExam = useMemo(() => exams.find((e) => e.id === examId) || null, [exams, examId]);
  const selectedClasses = useMemo(
    () => classConfigs.filter((c) => form.target_class_ids.includes(c.id)),
    [classConfigs, form.target_class_ids]
  );

  // Ensure any newly checked class gets initialized from its mapped institutional_class_subjects
  const ensureClassInitialized = (classIds: string[]) => {
    setPerClassSubjects((prev) => {
      const next = { ...prev };
      for (const cid of classIds) {
        if (!next[cid]) {
          const mapped = classSubjects.filter((cs) => cs.class_id === cid);
          next[cid] = mapped.map((m) => ({
            subject_id: m.subject_id,
            name: m.subject_name,
            code: m.subject_code || m.subject_name.slice(0, 4).toUpperCase(),
            max_marks: Number(m.max_marks) || 100,
            passing_marks: m.passing_marks !== undefined ? Number(m.passing_marks) : 33,
            exam_mode: 'Written',
          }));
        }
      }
      return next;
    });
  };

  const toggleTargetClass = (cid: string) => {
    const exists = form.target_class_ids.includes(cid);
    const nextIds = exists
      ? form.target_class_ids.filter((id) => id !== cid)
      : [...form.target_class_ids, cid];
    setForm({ ...form, target_class_ids: nextIds });
    if (!exists) {
      ensureClassInitialized([cid]);
      if (!activeClassId) setActiveClassId(cid);
    }
  };

  const handleGoToStep2 = () => {
    if (!form.title.trim()) return notify('Enter an Examination Title first.', 'error');
    if (form.target_class_ids.length === 0) return notify('Select at least one class/section.', 'error');
    if (form.status !== 'Draft' && (!form.start_date || !form.end_date)) {
      return notify('Start Date and End Date are required unless saved as Draft.', 'error');
    }
    if (form.start_date && form.end_date && new Date(form.end_date) < new Date(form.start_date)) {
      return notify('End Date cannot be earlier than Start Date.', 'error');
    }
    ensureClassInitialized(form.target_class_ids);
    if (!activeClassId || !form.target_class_ids.includes(activeClassId)) {
      setActiveClassId(form.target_class_ids[0]);
    }
    setStep(2);
  };

  const handleSaveExamAndBuildDatesheet = async () => {
    const selectedClsObjs = classConfigs.filter((c) => form.target_class_ids.includes(c.id));
    if (selectedClsObjs.length === 0) {
      return notify('Select at least one class.', 'error');
    }
    const unionSubjectsMap = new Map<string, ClassSubjectDraft>();
    for (const cid of form.target_class_ids) {
      for (const s of perClassSubjects[cid] || []) {
        if (!unionSubjectsMap.has(s.name.toLowerCase())) {
          unionSubjectsMap.set(s.name.toLowerCase(), s);
        }
      }
    }
    const unionSubjects = Array.from(unionSubjectsMap.values());
    if (form.status !== 'Draft' && unionSubjects.length === 0) {
      return notify('Assign at least one subject to at least one class before scheduling.', 'error');
    }
    for (const sub of unionSubjects) {
      const maxM = Number(sub.max_marks);
      const passM = Number(sub.passing_marks);
      if (!Number.isFinite(maxM) || maxM <= 0 || !Number.isFinite(passM) || passM < 0 || passM > maxM) {
        return notify(`Invalid marks for ${sub.name}: passing marks must be between 0 and max marks (${maxM}).`, 'error');
      }
    }

    const derivedGrades = Array.from(new Set(selectedClsObjs.map((c) => c.assigned_grade)));
    const derivedSections = Array.from(new Set(selectedClsObjs.map((c) => c.assigned_section || 'A')));

    try {
      setBusyAction('save_exam');
      const isEdit = Boolean(examId);
      const res = await fetch('/api/institution/examinations', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isEdit ? { id: examId } : {}),
          title: form.title.trim(),
          academic_year: form.academic_year,
          phase: form.phase,
          grading_scale_name: form.grading_scale_name,
          weightage: form.weightage,
          start_date: form.start_date || null,
          end_date: form.end_date || null,
          status: form.status,
          instructions: form.instructions,
          target_class_ids: form.target_class_ids,
          target_grades: derivedGrades,
          sections: derivedSections,
          subjects: unionSubjects,
          per_class_subjects: perClassSubjects,
          auto_generate_papers: !isEdit && form.auto_generate_papers,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        return notify(json.error || 'Failed to save examination', 'error');
      }

      const savedId = json.examination?.id || examId;
      if (isEdit && savedId) {
        // Also create any newly added class-subject papers that aren't scheduled yet
        const existingPapers: any[] = currentExam?.papers || [];
        for (const cid of form.target_class_ids) {
          const clsObj = classConfigs.find((c) => c.id === cid);
          if (!clsObj) continue;
          const wantedSubs = perClassSubjects[cid] || [];
          for (const sub of wantedSubs) {
            const already = existingPapers.some(
              (p) =>
                String(p.class_grade).toLowerCase() === String(clsObj.assigned_grade).toLowerCase() &&
                String(p.section || 'A').toUpperCase() === String(clsObj.assigned_section || 'A').toUpperCase() &&
                String(p.subject || '').toLowerCase() === sub.name.toLowerCase()
            );
            if (!already) {
              const paperRes = await fetch('/api/institution/examinations/papers', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  exam_id: savedId,
                  class_id: clsObj.id,
                  class_grade: clsObj.assigned_grade,
                  section: clsObj.assigned_section || 'A',
                  subject: sub.name,
                  subject_id: sub.subject_id || null,
                  max_marks: sub.max_marks,
                  passing_marks: sub.passing_marks,
                  exam_mode: sub.exam_mode || 'Written',
                  exam_date: form.start_date || new Date().toISOString().slice(0, 10),
                  start_time: '09:00 AM',
                  end_time: '12:00 PM',
                  duration_minutes: 180,
                }),
              });
              const paperJson = await paperRes.json().catch(() => null);
              if (!paperRes.ok || !paperJson?.success) {
                return notify(paperJson?.error || `Failed to schedule ${sub.name} for ${clsObj.class_label}.`, 'error');
              }
            }
          }
        }
      }

      setExamId(savedId);
      invalidateClientNavCache('exams_');
      await loadStudioData();
      if (savedId) {
        router.replace(`/institution/examinations/studio?examId=${savedId}&step=3`);
      }
      setStep(3);
      notify(isEdit ? 'Examination & per-class subjects synced.' : 'Examination created & datesheet scaffolded.');
    } finally {
      setBusyAction(null);
    }
  };

  // Step 2 helper: toggle subject for active class
  const activeClassSubjects = useMemo(
    () => perClassSubjects[activeClassId] || [],
    [perClassSubjects, activeClassId]
  );
  const activeClassObj = classConfigs.find((c) => c.id === activeClassId);
  const candidateCatalog = useMemo(() => {
    const byName = new Map<string, ClassSubjectDraft>();
    classSubjects
      .filter((cs) => cs.class_id === activeClassId)
      .forEach((m) =>
        byName.set(m.subject_name.toLowerCase(), {
          subject_id: m.subject_id,
          name: m.subject_name,
          code: m.subject_code || m.subject_name.slice(0, 4).toUpperCase(),
          max_marks: Number(m.max_marks) || 100,
          passing_marks: m.passing_marks !== undefined ? Number(m.passing_marks) : 33,
          exam_mode: 'Written',
        })
      );
    subjectsCatalog.forEach((s) => {
      if (!byName.has(s.name.toLowerCase())) {
        byName.set(s.name.toLowerCase(), {
          subject_id: s.id,
          name: s.name,
          code: s.code || s.name.slice(0, 4).toUpperCase(),
          max_marks: Number(s.default_max_marks) || 100,
          passing_marks: s.default_passing_marks !== undefined ? Number(s.default_passing_marks) : 33,
          exam_mode: 'Written',
        });
      }
    });
    activeClassSubjects.forEach((s) => {
      if (!byName.has(s.name.toLowerCase())) {
        byName.set(s.name.toLowerCase(), s);
      }
    });
    return Array.from(byName.values());
  }, [activeClassId, classSubjects, subjectsCatalog, activeClassSubjects]);

  const toggleSubjectForActiveClass = (item: ClassSubjectDraft) => {
    setPerClassSubjects((prev) => {
      const curr = prev[activeClassId] || [];
      const exists = curr.some((s) => s.name.toLowerCase() === item.name.toLowerCase());
      return {
        ...prev,
        [activeClassId]: exists
          ? curr.filter((s) => s.name.toLowerCase() !== item.name.toLowerCase())
          : [...curr, item],
      };
    });
  };

  const updateClassSubjectField = (subName: string, patch: Partial<ClassSubjectDraft>) => {
    setPerClassSubjects((prev) => ({
      ...prev,
      [activeClassId]: (prev[activeClassId] || []).map((s) =>
        s.name.toLowerCase() === subName.toLowerCase() ? { ...s, ...patch } : s
      ),
    }));
  };

  const handleCopyToSameGrade = () => {
    if (!activeClassObj) return;
    const sameGradeIds = form.target_class_ids.filter((cid) => {
      const c = classConfigs.find((x) => x.id === cid);
      return c && c.assigned_grade === activeClassObj.assigned_grade && cid !== activeClassId;
    });
    if (sameGradeIds.length === 0) {
      return notify(`No other sections of ${activeClassObj.assigned_grade} are selected.`, 'error');
    }
    setPerClassSubjects((prev) => {
      const next = { ...prev };
      sameGradeIds.forEach((cid) => {
        next[cid] = activeClassSubjects.map((s) => ({ ...s }));
      });
      return next;
    });
    notify(`Copied ${activeClassSubjects.length} subjects to ${sameGradeIds.length} sibling section(s).`);
  };

  const handleAddCustomSubject = (e: React.FormEvent) => {
    e.preventDefault();
    const nm = customSub.name.trim();
    if (!nm || !activeClassId) return;
    const maxM = Number(customSub.max_marks) || 100;
    const passM = Number(customSub.passing_marks);
    if (maxM <= 0 || !Number.isFinite(passM) || passM < 0 || passM > maxM) {
      return notify('Passing marks must be between 0 and Max marks.', 'error');
    }
    if (activeClassSubjects.some((s) => s.name.toLowerCase() === nm.toLowerCase())) {
      return notify(`${nm} is already assigned to this class.`, 'error');
    }
    setPerClassSubjects((prev) => ({
      ...prev,
      [activeClassId]: [
        ...(prev[activeClassId] || []),
        {
          name: nm,
          code: nm.slice(0, 4).toUpperCase(),
          max_marks: maxM,
          passing_marks: passM,
          exam_mode: customSub.exam_mode || 'Written',
        },
      ],
    }));
    setCustomSub({ name: '', max_marks: 100, passing_marks: 33, exam_mode: 'Written' });
  };

  if (loading) {
    return (
      <div className="py-24 text-center text-xs text-slate-500">
        <Loader2 className="w-6 h-6 animate-spin text-[#185adb] mx-auto mb-2" />
        Loading Examination Studio...
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-28">
      {toast && (
        <div
          role="alert"
          className={cn(
            'fixed top-6 right-6 z-50 px-4 py-3 rounded-2xl shadow-lg flex items-center gap-2 text-xs font-medium border',
            toast.type === 'success' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-red-50 text-red-800 border-red-200'
          )}
        >
          {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <AlertCircle className="w-4 h-4 text-red-600" />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Top Studio Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/70">
        <div className="flex items-center gap-3">
          <Link
            href="/institution/examinations"
            className="text-xs font-medium text-slate-600 hover:text-[#185adb] flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Examinations</span>
          </Link>
          <span className="text-slate-300">/</span>
          <span className="text-sm font-semibold text-slate-900">
            {form.title || 'New Examination Studio'}
          </span>
          {currentExam && (
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-sky-50 text-[#185adb] border border-sky-200">
              {currentExam.status}
            </span>
          )}
        </div>
      </div>

      {/* 5-Screen Progress Stepper */}
      <div className="bg-white rounded-2xl border border-slate-200 p-2 grid grid-cols-2 sm:grid-cols-5 gap-1.5">
        {STEPS.map((st) => {
          const Icon = st.icon;
          const isCurrent = step === st.id;
          const lockedUntilSaved = st.id >= 3 && !examId;
          return (
            <button
              key={st.id}
              type="button"
              disabled={lockedUntilSaved}
              onClick={() => {
                if (st.id === 2 && form.target_class_ids.length > 0) {
                  ensureClassInitialized(form.target_class_ids);
                  if (!activeClassId) setActiveClassId(form.target_class_ids[0]);
                }
                setStep(st.id);
              }}
              className={cn(
                'px-3 py-2.5 rounded-xl text-xs font-medium flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed',
                isCurrent
                  ? 'bg-[#185adb] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-50'
              )}
            >
              <span
                className={cn(
                  'w-5 h-5 rounded-full text-[10px] font-semibold flex items-center justify-center',
                  isCurrent ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                )}
              >
                {st.id}
              </span>
              <Icon className="w-3.5 h-3.5 hidden lg:block" />
              <span className="truncate">{st.label}</span>
            </button>
          );
        })}
      </div>

      {/* SCREEN 1: EXAM DETAILS & CANONICAL CLASSES */}
      {step === 1 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-6 text-xs">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Step 1 · Examination Identity &amp; Canonical Classes</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Define exam schedule metadata and pick the exact canonical classes &amp; sections participating.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block font-medium text-slate-700 mb-1">Examination Title *</label>
              <input
                type="text"
                placeholder="e.g. Half-Yearly Examination 2026"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Academic Session</label>
              <select
                value={form.academic_year}
                onChange={(e) => setForm({ ...form, academic_year: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Exam Phase</label>
              <select
                value={form.phase}
                onChange={(e) => setForm({ ...form, phase: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
              >
                {EXAM_PHASES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Grading Scale</label>
              <select
                value={form.grading_scale_name}
                onChange={(e) => setForm({ ...form, grading_scale_name: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
              >
                <option value="CBSE 9-Point Scale">CBSE 9-Point Scale</option>
                {gradingScales.map((gs) => (
                  <option key={gs.id} value={gs.scale_name}>{gs.scale_name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Weightage (%)</label>
              <input
                type="number"
                min={1}
                max={100}
                value={form.weightage}
                onChange={(e) => setForm({ ...form, weightage: Number(e.target.value) || 100 })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl tabular-nums"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Start Date {form.status !== 'Draft' && '*'}</label>
              <input
                type="date"
                value={form.start_date}
                onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">End Date {form.status !== 'Draft' && '*'}</label>
              <input
                type="date"
                value={form.end_date}
                onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Lifecycle Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
              >
                {EXAM_STATUSES.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Canonical Class & Section Selector */}
          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-800">
                Select Participating Classes &amp; Sections * ({form.target_class_ids.length} selected)
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const allIds = classConfigs.map((c) => c.id);
                    setForm({ ...form, target_class_ids: allIds });
                    ensureClassInitialized(allIds);
                  }}
                  className="text-[#185adb] font-medium hover:underline cursor-pointer"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, target_class_ids: [] })}
                  className="text-slate-500 hover:underline cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>

            {classConfigs.length === 0 ? (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800">
                No canonical classes configured yet. <Link href="/institution/classes" className="underline font-medium">Create classes first</Link>.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                {classConfigs.map((cls) => {
                  const active = form.target_class_ids.includes(cls.id);
                  const mappedCount = classSubjects.filter((cs) => cs.class_id === cls.id).length;
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => toggleTargetClass(cls.id)}
                      className={cn(
                        'p-3 rounded-xl border text-left transition-all cursor-pointer flex items-start justify-between gap-2',
                        active
                          ? 'bg-sky-50/70 border-[#185adb] ring-1 ring-[#185adb]/20'
                          : 'bg-slate-50/60 border-slate-200 hover:border-slate-300'
                      )}
                    >
                      <div>
                        <div className="font-semibold text-slate-900">
                          {cls.class_label || `${cls.assigned_grade} — ${cls.assigned_section}`}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {cls.student_count || 0} students · {mappedCount} mapped subjects
                        </div>
                      </div>
                      <span
                        className={cn(
                          'w-4 h-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5',
                          active ? 'bg-[#185adb] border-[#185adb] text-white' : 'border-slate-300 bg-white'
                        )}
                      >
                        {active && <Check className="w-2.5 h-2.5" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-slate-100">
            <label className="block font-medium text-slate-700 mb-1">Admit Card Instructions</label>
            <textarea
              rows={2}
              value={form.instructions}
              onChange={(e) => setForm({ ...form, instructions: e.target.value })}
              placeholder="Hall ticket instructions displayed on Student Admit Cards..."
              className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
            />
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={handleGoToStep2}
              className="px-5 py-2.5 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <span>Next: Configure Subjects per Class</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* SCREEN 2: PER-CLASS SUBJECT SELECTION & MARKING RULES */}
      {step === 2 && (
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Class Selector Rail */}
            <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5 h-fit">
              <div className="font-semibold text-slate-900">Selected Classes ({selectedClasses.length})</div>
              <p className="text-[11px] text-slate-500">
                Select each class to customize its exact examination subjects and max/pass marks.
              </p>
              <div className="space-y-1.5">
                {selectedClasses.map((cls) => {
                  const subCount = (perClassSubjects[cls.id] || []).length;
                  const isActive = cls.id === activeClassId;
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => setActiveClassId(cls.id)}
                      className={cn(
                        'w-full px-3 py-2.5 rounded-xl border text-left flex items-center justify-between cursor-pointer transition-all',
                        isActive
                          ? 'bg-[#185adb] text-white border-[#185adb]'
                          : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                      )}
                    >
                      <span className="font-medium">{cls.class_label || `${cls.assigned_grade} — ${cls.assigned_section}`}</span>
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded-full text-[10px] font-medium tabular-nums',
                          isActive ? 'bg-white/20 text-white' : 'bg-white border border-slate-200 text-slate-600'
                        )}
                      >
                        {subCount} subjects
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Class Subjects Editor */}
            <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Subjects for {activeClassObj?.class_label || 'Selected Class'} ({activeClassSubjects.length} included)
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Only checked subjects will appear on this class&apos;s datesheet and mark-entry sheet.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyToSameGrade}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy to Same Grade</span>
                </button>
              </div>

              {/* Candidate Subject Checklist with Per-Class Max/Pass/Mode */}
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {candidateCatalog.length === 0 ? (
                  <div className="p-6 text-center text-slate-500">
                    No catalog subjects found for this class yet. Add subjects below.
                  </div>
                ) : (
                  candidateCatalog.map((cand) => {
                    const activeItem = activeClassSubjects.find(
                      (s) => s.name.toLowerCase() === cand.name.toLowerCase()
                    );
                    const checked = Boolean(activeItem);
                    const display = activeItem || cand;
                    return (
                      <div
                        key={cand.name}
                        className={cn(
                          'p-3 flex flex-wrap items-center justify-between gap-3',
                          checked ? 'bg-sky-50/30' : 'bg-white'
                        )}
                      >
                        <label className="flex items-center gap-2.5 cursor-pointer min-w-[180px]">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSubjectForActiveClass(cand)}
                            className="rounded border-slate-300"
                          />
                          <div>
                            <div className="font-medium text-slate-900">{cand.name}</div>
                            <div className="text-[10.5px] font-mono text-slate-400">{cand.code}</div>
                          </div>
                        </label>

                        {checked && (
                          <div className="flex items-center gap-2">
                            <div>
                              <span className="text-[10px] text-slate-400 block">Mode</span>
                              <select
                                value={display.exam_mode || 'Written'}
                                onChange={(e) => updateClassSubjectField(cand.name, { exam_mode: e.target.value })}
                                className="px-2 py-1 bg-white border border-slate-200 rounded-lg"
                              >
                                <option value="Written">Written</option>
                                <option value="Practical">Practical</option>
                                <option value="Viva">Viva</option>
                                <option value="Online">Online</option>
                              </select>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-400 block">Max</span>
                              <input
                                type="number"
                                min={1}
                                value={display.max_marks}
                                onChange={(e) =>
                                  updateClassSubjectField(cand.name, { max_marks: Number(e.target.value) || 100 })
                                }
                                className="w-16 px-2 py-1 bg-white border border-slate-200 rounded-lg tabular-nums"
                              />
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-400 block">Pass</span>
                              <input
                                type="number"
                                min={0}
                                value={display.passing_marks}
                                onChange={(e) =>
                                  updateClassSubjectField(cand.name, { passing_marks: Number(e.target.value) })
                                }
                                className="w-14 px-2 py-1 bg-white border border-slate-200 rounded-lg tabular-nums"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Inline Add Subject Form */}
              <form onSubmit={handleAddCustomSubject} className="pt-2 flex flex-wrap items-end gap-2">
                <div className="flex-1 min-w-[180px]">
                  <label className="block font-medium text-slate-700 mb-1">Add Custom Subject to {activeClassObj?.assigned_grade}</label>
                  <input
                    type="text"
                    placeholder="e.g. Computer Applications"
                    value={customSub.name}
                    onChange={(e) => setCustomSub({ ...customSub, name: e.target.value })}
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Max</label>
                  <input
                    type="number"
                    value={customSub.max_marks}
                    onChange={(e) => setCustomSub({ ...customSub, max_marks: Number(e.target.value) })}
                    className="w-16 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Pass</label>
                  <input
                    type="number"
                    value={customSub.passing_marks}
                    onChange={(e) => setCustomSub({ ...customSub, passing_marks: Number(e.target.value) })}
                    className="w-16 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white font-medium flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </form>
            </div>
          </div>

          {/* Step 2 Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back: Exam &amp; Classes</span>
            </button>
            <div className="flex items-center gap-3">
              {!examId && (
                <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.auto_generate_papers}
                    onChange={(e) => setForm({ ...form, auto_generate_papers: e.target.checked })}
                    className="rounded border-slate-300"
                  />
                  <span>Auto-scaffold initial paper dates</span>
                </label>
              )}
              <button
                type="button"
                disabled={busyAction === 'save_exam'}
                onClick={handleSaveExamAndBuildDatesheet}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{busyAction === 'save_exam' ? 'Saving & Scaffolding...' : 'Save Exam & Build Datesheet'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SCREEN 3 & 4 */}
      {(step === 3 || step === 4) && currentExam && (
        <StudioScheduleAndHalls
          step={step}
          setStep={setStep}
          currentExam={currentExam}
          papers={currentExam.papers || []}
          rooms={rooms}
          classConfigs={classConfigs}
          subjectsCatalog={subjectsCatalog}
          seatingData={seatingData}
          busyAction={busyAction}
          notify={notify}
          onRefresh={loadStudioData}
          onRefreshSeating={fetchSeating}
        />
      )}

      {/* SCREEN 5 */}
      {step === 5 && currentExam && (
        <StudioDutiesAndPublish
          setStep={setStep}
          currentExam={currentExam}
          papers={currentExam.papers || []}
          duties={duties}
          rooms={rooms}
          faculty={faculty}
          seatingCount={seatingData.length}
          notify={notify}
          onRefresh={loadStudioData}
        />
      )}
    </div>
  );
}

export default function ExaminationStudioPage() {
  return (
    <Suspense
      fallback={
        <div className="py-24 text-center text-xs text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin text-[#185adb] mx-auto mb-2" />
          Loading Studio...
        </div>
      }
    >
      <ExaminationStudioContent />
    </Suspense>
  );
}
