'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Briefcase,
  CalendarClock,
  Check,
  Edit3,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToast } from '@/context/ToastContext';
import { invalidateClientNavCache } from '@/lib/client-cache';

interface AcademicSettingsWorkspaceProps {
  onBackToClasses: () => void;
  onUpdated?: () => void;
}

interface UniversalSubject {
  id: string;
  name: string;
  code: string;
  category: string;
  default_max_marks: number | string;
  default_passing_marks: number | string;
  is_elective?: boolean;
  assigned_classes_count?: number;
  assigned_class_ids?: string[];
}

interface UniversalDesignation {
  id: string;
  name: string;
  staff_type: string;
  department?: string | null;
  staff_count?: number;
}

interface ClassOption {
  id: string;
  class_grade: string;
  section: string;
  class_label?: string | null;
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

export function AcademicSettingsWorkspace({
  onBackToClasses,
  onUpdated,
}: AcademicSettingsWorkspaceProps) {
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'subjects' | 'designations' | 'session'>('subjects');

  const [institution, setInstitution] = useState<any>(null);
  const [subjects, setSubjects] = useState<UniversalSubject[]>([]);
  const [designations, setDesignations] = useState<UniversalDesignation[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [gradingScales, setGradingScales] = useState<any[]>([]);

  // Subject search & creation
  const [subjectSearch, setSubjectSearch] = useState('');
  const [newSubject, setNewSubject] = useState({
    name: '',
    code: '',
    category: 'Core',
    default_max_marks: 100,
    default_passing_marks: 33,
    periods_per_week: 5,
    is_elective: false,
  });
  const [applyClassIds, setApplyClassIds] = useState<string[]>([]);

  // Subject inline edit
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [editSubjectForm, setEditSubjectForm] = useState({
    name: '',
    code: '',
    category: 'Core',
    default_max_marks: 100,
    default_passing_marks: 33,
    is_elective: false,
  });

  // Bulk class mapping modal/drawer for existing subject
  const [mappingSubject, setMappingSubject] = useState<UniversalSubject | null>(null);
  const [mappingClassIds, setMappingClassIds] = useState<string[]>([]);
  const [mappingPeriods, setMappingPeriods] = useState(5);

  // Designation creation & inline edit
  const [newDesig, setNewDesig] = useState({
    name: '',
    staff_type: 'Teacher',
    department: '',
  });
  const [editingDesigId, setEditingDesigId] = useState<string | null>(null);
  const [editDesigForm, setEditDesigForm] = useState({
    name: '',
    staff_type: 'Teacher',
    department: '',
  });

  // Session & Schedule defaults
  const [sessionForm, setSessionForm] = useState({
    current_academic_year: '2026-2027',
    working_days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as string[],
    saturday_periods: 4,
  });

  const loadSettings = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/institution/academic-settings', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to load academic settings');
      }
      setInstitution(data.institution || null);
      setSubjects(data.subjects || []);
      setDesignations(data.designations || []);
      setClasses(data.classes || []);
      setGradingScales(data.gradingScales || []);

      const cfg = data.timetableConfig || {};
      const parsedDays = Array.isArray(cfg.working_days) && cfg.working_days.length > 0
        ? cfg.working_days
        : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      setSessionForm({
        current_academic_year: data.institution?.current_academic_year || '2026-2027',
        working_days: parsedDays,
        saturday_periods: typeof cfg.saturday_periods === 'number' ? cfg.saturday_periods : 4,
      });
    } catch (err: any) {
      showToast(err?.message || 'Failed to load academic settings', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const notifyParentSync = () => {
    invalidateClientNavCache('institution_staff');
    if (institution?.id) {
      invalidateClientNavCache(`institution_staff_${institution.id}`);
    }
    window.dispatchEvent(new CustomEvent('platform-data-changed'));
    onUpdated?.();
  };

  const filteredSubjects = useMemo(() => {
    const q = subjectSearch.trim().toLowerCase();
    if (!q) return subjects;
    return subjects.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        String(s.code || '').toLowerCase().includes(q) ||
        String(s.category || '').toLowerCase().includes(q)
    );
  }, [subjects, subjectSearch]);

  const handleCreateUniversalSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubject.name.trim()) return;
    try {
      setBusy('create_subject');
      const res = await fetch('/api/institution/academic-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_subject_universal',
          ...newSubject,
          apply_class_ids: applyClassIds,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to create subject');

      showToast(data.message || 'Universal subject created', 'success');
      setNewSubject({
        name: '',
        code: '',
        category: 'Core',
        default_max_marks: 100,
        default_passing_marks: 33,
        periods_per_week: 5,
        is_elective: false,
      });
      setApplyClassIds([]);
      await loadSettings();
      notifyParentSync();
    } catch (err: any) {
      showToast(err?.message || 'Failed to create subject', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleSeedStandardSubjects = async () => {
    try {
      setBusy('seed_subjects');
      const res = await fetch('/api/institution/subjects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'seed_defaults' }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to load standard subjects');
      showToast(data.message || 'Standard subjects loaded', 'success');
      await loadSettings();
      notifyParentSync();
    } catch (err: any) {
      showToast(err?.message || 'Failed to load standard subjects', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleSaveSubjectEdit = async (id: string) => {
    try {
      setBusy(`save_sub_${id}`);
      const res = await fetch('/api/institution/subjects', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          name: editSubjectForm.name.trim(),
          code: editSubjectForm.code.trim().toUpperCase(),
          category: editSubjectForm.category,
          default_max_marks: Number(editSubjectForm.default_max_marks) || 100,
          default_passing_marks: Number(editSubjectForm.default_passing_marks) || 33,
          is_elective: editSubjectForm.is_elective,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to update subject');
      showToast(data.message || 'Subject updated across institution', 'success');
      setEditingSubjectId(null);
      await loadSettings();
      notifyParentSync();
    } catch (err: any) {
      showToast(err?.message || 'Failed to update subject', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleArchiveSubject = async (sub: UniversalSubject) => {
    try {
      setBusy(`del_sub_${sub.id}`);
      const res = await fetch(`/api/institution/subjects?id=${sub.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to remove subject');
      showToast(`Removed subject "${sub.name}"`, 'success');
      await loadSettings();
      notifyParentSync();
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete subject', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleBulkMapSave = async () => {
    if (!mappingSubject || mappingClassIds.length === 0) return;
    try {
      setBusy('bulk_map');
      const res = await fetch('/api/institution/academic-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'bulk_map_subject',
          subject_id: mappingSubject.id,
          class_ids: mappingClassIds,
          periods_per_week: mappingPeriods,
          max_marks: Number(mappingSubject.default_max_marks) || 100,
          passing_marks: Number(mappingSubject.default_passing_marks) || 33,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to map subject');
      showToast(data.message || 'Mapped subject to classes', 'success');
      setMappingSubject(null);
      await loadSettings();
      notifyParentSync();
    } catch (err: any) {
      showToast(err?.message || 'Failed to map classes', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleCreateDesignation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDesig.name.trim()) return;
    try {
      setBusy('create_desig');
      const res = await fetch('/api/institution/academic-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_designation',
          name: newDesig.name.trim(),
          staff_type: newDesig.staff_type,
          department: newDesig.department.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to add designation');
      showToast(data.message || 'Designation added', 'success');
      setNewDesig({ name: '', staff_type: 'Teacher', department: '' });
      await loadSettings();
      notifyParentSync();
    } catch (err: any) {
      showToast(err?.message || 'Failed to add designation', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleSeedDesignations = async () => {
    try {
      setBusy('seed_desig');
      const res = await fetch('/api/institution/academic-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'seed_default_designations' }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to load designations');
      showToast(data.message || 'Standard designations loaded', 'success');
      await loadSettings();
      notifyParentSync();
    } catch (err: any) {
      showToast(err?.message || 'Failed to load designations', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleSaveDesigEdit = async (id: string) => {
    try {
      setBusy(`save_desig_${id}`);
      const res = await fetch('/api/institution/academic-settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          name: editDesigForm.name.trim(),
          staff_type: editDesigForm.staff_type,
          department: editDesigForm.department.trim() || null,
          propagate_to_staff: true,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to update designation');
      showToast(data.message || 'Designation updated', 'success');
      setEditingDesigId(null);
      await loadSettings();
      notifyParentSync();
    } catch (err: any) {
      showToast(err?.message || 'Failed to update designation', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleDeleteDesig = async (desig: UniversalDesignation) => {
    try {
      setBusy(`del_desig_${desig.id}`);
      const res = await fetch(`/api/institution/academic-settings?designation_id=${desig.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to remove designation');
      showToast(`Removed designation "${desig.name}"`, 'success');
      await loadSettings();
      notifyParentSync();
    } catch (err: any) {
      showToast(err?.message || 'Failed to remove designation', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleSaveSessionDefaults = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusy('save_session');
      const res = await fetch('/api/institution/academic-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_academic_defaults',
          current_academic_year: sessionForm.current_academic_year,
          working_days: sessionForm.working_days,
          saturday_periods: sessionForm.saturday_periods,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to save session defaults');
      showToast('Session & weekly schedule defaults saved', 'success');
      await loadSettings();
      notifyParentSync();
    } catch (err: any) {
      showToast(err?.message || 'Failed to save defaults', 'error');
    } finally {
      setBusy(null);
    }
  };

  const selectClassPreset = (preset: 'all' | '5_8' | '9_10' | '11_12' | 'clear') => {
    if (preset === 'clear') {
      setApplyClassIds([]);
      return;
    }
    if (preset === 'all') {
      setApplyClassIds(classes.map((c) => c.id));
      return;
    }
    const matching = classes
      .filter((c) => {
        const m = String(c.class_grade || '').match(/(\d+)/);
        const n = m ? parseInt(m[1], 10) : 0;
        if (preset === '5_8') return n >= 5 && n <= 8;
        if (preset === '9_10') return n >= 9 && n <= 10;
        if (preset === '11_12') return n >= 11 && n <= 12;
        return false;
      })
      .map((c) => c.id);
    setApplyClassIds(matching);
  };

  return (
    <div className="space-y-5">
      {/* Workspace Banner & Section Switcher */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBackToClasses}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Classes</span>
            </button>
            <span className="text-[11px] font-semibold text-[#185adb] bg-sky-50 border border-sky-200 px-2.5 py-0.5 rounded-full">
              Institution-Wide Catalog
            </span>
          </div>
          <h2 className="text-lg font-bold text-slate-900">Academic Settings &amp; Universal Catalogs</h2>
          <p className="text-xs text-slate-500">
            Create and edit universal subjects, faculty designations, and academic session rules once—every dropdown across Classes, Staff Onboarding, Timetable, and Exams updates automatically.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setActiveTab('subjects')}
            className={cn(
              'px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors',
              activeTab === 'subjects'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-50 border border-slate-200 text-slate-600 hover:bg-white'
            )}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Subjects ({subjects.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('designations')}
            className={cn(
              'px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors',
              activeTab === 'designations'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-50 border border-slate-200 text-slate-600 hover:bg-white'
            )}
          >
            <Briefcase className="w-3.5 h-3.5" />
            <span>Designations ({designations.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('session')}
            className={cn(
              'px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors',
              activeTab === 'session'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-50 border border-slate-200 text-slate-600 hover:bg-white'
            )}
          >
            <CalendarClock className="w-3.5 h-3.5" />
            <span>Session &amp; Week</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="h-5 w-48 skel-bar" />
          <div className="h-24 w-full skel-bar rounded-xl" />
          <div className="h-40 w-full skel-bar rounded-xl" />
        </div>
      ) : activeTab === 'subjects' ? (
        <div className="space-y-5">
          {/* Create Universal Subject + Multi-Class Quick Map */}
          <form onSubmit={handleCreateUniversalSubject} className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#185adb]" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Create Universal Subject</h3>
                  <p className="text-[11px] text-slate-500">
                    Add to your campus catalog and optionally attach to multiple classes at once
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busy === 'seed_subjects'}
                onClick={handleSeedStandardSubjects}
                className="px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[#185adb] font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{busy === 'seed_subjects' ? 'Loading...' : 'Load Standard Subjects'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-3">
                <label className="block font-semibold text-slate-700 mb-1">Subject Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Mathematics"
                  value={newSubject.name}
                  onChange={(e) => {
                    const name = e.target.value;
                    setNewSubject((prev) => ({
                      ...prev,
                      name,
                      code:
                        prev.code === '' || prev.code === prev.name.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase()
                          ? name.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase()
                          : prev.code,
                    }));
                  }}
                  className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Code</label>
                <input
                  type="text"
                  placeholder="MATH"
                  value={newSubject.code}
                  onChange={(e) => setNewSubject({ ...newSubject, code: e.target.value.toUpperCase() })}
                  className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-xl font-mono uppercase focus:outline-none focus:border-[#185adb]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Category</label>
                <select
                  value={newSubject.category}
                  onChange={(e) => setNewSubject({ ...newSubject, category: e.target.value })}
                  className="w-full h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-xl"
                >
                  <option value="Core">Core</option>
                  <option value="Language">Language</option>
                  <option value="Elective">Elective</option>
                  <option value="Practical">Practical / Lab</option>
                  <option value="Co-Curricular">Co-Curricular</option>
                </select>
              </div>

              <div className="sm:col-span-1">
                <label className="block font-semibold text-slate-700 mb-1">Max</label>
                <input
                  type="number"
                  min={1}
                  value={newSubject.default_max_marks}
                  onChange={(e) => setNewSubject({ ...newSubject, default_max_marks: Number(e.target.value) || 100 })}
                  className="w-full h-9 px-2 bg-slate-50 border border-slate-200 rounded-xl text-center font-mono"
                />
              </div>

              <div className="sm:col-span-1">
                <label className="block font-semibold text-slate-700 mb-1">Pass</label>
                <input
                  type="number"
                  min={0}
                  value={newSubject.default_passing_marks}
                  onChange={(e) => setNewSubject({ ...newSubject, default_passing_marks: Number(e.target.value) || 0 })}
                  className="w-full h-9 px-2 bg-slate-50 border border-slate-200 rounded-xl text-center font-mono"
                />
              </div>

              <div className="sm:col-span-1">
                <label className="block font-semibold text-slate-700 mb-1">Periods/Wk</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={newSubject.periods_per_week}
                  onChange={(e) => setNewSubject({ ...newSubject, periods_per_week: Number(e.target.value) || 5 })}
                  className="w-full h-9 px-2 bg-slate-50 border border-slate-200 rounded-xl text-center font-mono"
                />
              </div>

              <div className="sm:col-span-2 flex items-center gap-3 h-9">
                <label className="flex items-center gap-1.5 text-slate-700 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newSubject.is_elective}
                    onChange={(e) => setNewSubject({ ...newSubject, is_elective: e.target.checked })}
                    className="rounded border-slate-300 text-[#185adb]"
                  />
                  <span>Elective</span>
                </label>
              </div>
            </div>

            {/* Optional instant mapping to classes */}
            {classes.length > 0 && (
              <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-200/80 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-700">
                    Map Immediately to Classes ({applyClassIds.length} selected)
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                    <button type="button" onClick={() => selectClassPreset('all')} className="px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:border-[#185adb] text-slate-700 cursor-pointer">
                      All ({classes.length})
                    </button>
                    <button type="button" onClick={() => selectClassPreset('5_8')} className="px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:border-[#185adb] text-slate-700 cursor-pointer">
                      Class 5–8
                    </button>
                    <button type="button" onClick={() => selectClassPreset('9_10')} className="px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:border-[#185adb] text-slate-700 cursor-pointer">
                      Class 9–10
                    </button>
                    <button type="button" onClick={() => selectClassPreset('11_12')} className="px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:border-[#185adb] text-slate-700 cursor-pointer">
                      Class 11–12
                    </button>
                    {applyClassIds.length > 0 && (
                      <button type="button" onClick={() => selectClassPreset('clear')} className="px-2 py-0.5 rounded-md text-slate-500 hover:text-red-600 cursor-pointer">
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {classes.map((cls) => {
                    const checked = applyClassIds.includes(cls.id);
                    const label = cls.class_label || `${cls.class_grade}-${cls.section}`;
                    return (
                      <button
                        key={cls.id}
                        type="button"
                        onClick={() =>
                          setApplyClassIds((prev) =>
                            prev.includes(cls.id) ? prev.filter((id) => id !== cls.id) : [...prev, cls.id]
                          )
                        }
                        className={cn(
                          'px-2.5 py-1 rounded-lg border text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors',
                          checked
                            ? 'bg-[#185adb] border-[#185adb] text-white'
                            : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                        )}
                      >
                        {checked && <Check className="w-3 h-3" />}
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy === 'create_subject'}
                className="px-4 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white font-semibold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {busy === 'create_subject' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                <span>
                  {applyClassIds.length > 0
                    ? `Create & Map to ${applyClassIds.length} Class(es)`
                    : 'Create Universal Subject'}
                </span>
              </button>
            </div>
          </form>

          {/* Subjects Catalog List */}
          <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden text-xs">
            <div className="px-5 py-3.5 bg-slate-50/70 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#185adb]" />
                <span className="text-sm font-semibold text-slate-900">
                  All Campus Subjects ({filteredSubjects.length})
                </span>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search subject, code, category..."
                  value={subjectSearch}
                  onChange={(e) => setSubjectSearch(e.target.value)}
                  className="w-full h-8 pl-8 pr-3 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#185adb]"
                />
              </div>
            </div>

            {filteredSubjects.length === 0 ? (
              <div className="p-10 text-center text-slate-400">
                No subjects created yet. Create a universal subject above or load the standard subject pack.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-2.5">Subject Name</th>
                      <th className="px-4 py-2.5">Code</th>
                      <th className="px-4 py-2.5">Category</th>
                      <th className="px-4 py-2.5">Default Marks (Pass/Max)</th>
                      <th className="px-4 py-2.5">Mapped Classes</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredSubjects.map((sub) => {
                      const isEditing = editingSubjectId === sub.id;
                      return (
                        <tr key={sub.id} className="hover:bg-slate-50/50">
                          <td className="px-4 py-2.5 font-semibold text-slate-900">
                            {isEditing ? (
                              <input
                                type="text"
                                value={editSubjectForm.name}
                                onChange={(e) => setEditSubjectForm({ ...editSubjectForm, name: e.target.value })}
                                className="h-8 px-2.5 bg-white border border-[#185adb] rounded-lg w-44"
                              />
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <span>{sub.name}</span>
                                {sub.is_elective && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-medium">
                                    Elective
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-slate-600">
                            {isEditing ? (
                              <input
                                type="text"
                                value={editSubjectForm.code}
                                onChange={(e) => setEditSubjectForm({ ...editSubjectForm, code: e.target.value.toUpperCase() })}
                                className="h-8 px-2 bg-white border border-slate-300 rounded-lg w-20 font-mono uppercase"
                              />
                            ) : (
                              sub.code || '—'
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-slate-600">
                            {isEditing ? (
                              <select
                                value={editSubjectForm.category}
                                onChange={(e) => setEditSubjectForm({ ...editSubjectForm, category: e.target.value })}
                                className="h-8 px-2 bg-white border border-slate-300 rounded-lg"
                              >
                                <option value="Core">Core</option>
                                <option value="Language">Language</option>
                                <option value="Elective">Elective</option>
                                <option value="Practical">Practical</option>
                                <option value="Co-Curricular">Co-Curricular</option>
                              </select>
                            ) : (
                              sub.category || 'Core'
                            )}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-slate-700">
                            {isEditing ? (
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  value={editSubjectForm.default_passing_marks}
                                  onChange={(e) => setEditSubjectForm({ ...editSubjectForm, default_passing_marks: Number(e.target.value) || 0 })}
                                  className="h-8 w-14 px-1.5 bg-white border border-slate-300 rounded-lg text-center"
                                />
                                <span>/</span>
                                <input
                                  type="number"
                                  value={editSubjectForm.default_max_marks}
                                  onChange={(e) => setEditSubjectForm({ ...editSubjectForm, default_max_marks: Number(e.target.value) || 100 })}
                                  className="h-8 w-14 px-1.5 bg-white border border-slate-300 rounded-lg text-center"
                                />
                              </div>
                            ) : (
                              `${sub.default_passing_marks ?? 33} / ${sub.default_max_marks ?? 100}`
                            )}
                          </td>
                          <td className="px-4 py-2.5">
                            <button
                              type="button"
                              onClick={() => {
                                setMappingSubject(sub);
                                setMappingClassIds(Array.isArray(sub.assigned_class_ids) ? sub.assigned_class_ids : []);
                                setMappingPeriods(5);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-[#185adb] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Layers className="w-3 h-3" />
                              <span>{sub.assigned_classes_count || 0} Classes</span>
                            </button>
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap">
                            {isEditing ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busy === `save_sub_${sub.id}`}
                                  onClick={() => handleSaveSubjectEdit(sub.id)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingSubjectId(null)}
                                  className="px-2 py-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingSubjectId(sub.id);
                                    setEditSubjectForm({
                                      name: sub.name,
                                      code: sub.code || '',
                                      category: sub.category || 'Core',
                                      default_max_marks: Number(sub.default_max_marks || 100),
                                      default_passing_marks: Number(sub.default_passing_marks ?? 33),
                                      is_elective: Boolean(sub.is_elective),
                                    });
                                  }}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-[#185adb] hover:bg-sky-50 cursor-pointer"
                                  title="Edit Subject Globally"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={busy === `del_sub_${sub.id}`}
                                  onClick={() => handleArchiveSubject(sub)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                  title="Remove Subject"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Bulk Map Classes Panel */}
          {mappingSubject && (
            <div className="bg-white rounded-2xl border-2 border-[#185adb]/30 p-5 space-y-4 text-xs shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Map &ldquo;{mappingSubject.name}&rdquo; to Classes
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Check all classes/sections that should include {mappingSubject.name} in their curriculum
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMappingSubject(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {classes.map((cls) => {
                  const active = mappingClassIds.includes(cls.id);
                  const label = cls.class_label || `${cls.class_grade}-${cls.section}`;
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() =>
                        setMappingClassIds((prev) =>
                          prev.includes(cls.id) ? prev.filter((id) => id !== cls.id) : [...prev, cls.id]
                        )
                      }
                      className={cn(
                        'px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer',
                        active
                          ? 'bg-[#185adb] border-[#185adb] text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-white'
                      )}
                    >
                      {active && <Check className="w-3.5 h-3.5" />}
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMappingClassIds(classes.map((c) => c.id))}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 font-medium cursor-pointer"
                  >
                    Select All Classes
                  </button>
                  <label className="flex items-center gap-1.5 text-slate-600 ml-2">
                    <span>Periods / Wk:</span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={mappingPeriods}
                      onChange={(e) => setMappingPeriods(Number(e.target.value) || 5)}
                      className="w-14 h-7 px-2 border border-slate-200 rounded-lg text-center font-mono"
                    />
                  </label>
                </div>

                <button
                  type="button"
                  disabled={busy === 'bulk_map' || mappingClassIds.length === 0}
                  onClick={handleBulkMapSave}
                  className="px-4 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {busy === 'bulk_map' ? 'Applying...' : `Apply to ${mappingClassIds.length} Class(es)`}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : activeTab === 'designations' ? (
        <div className="space-y-5">
          {/* Create Universal Designation */}
          <form onSubmit={handleCreateDesignation} className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-[#185adb]" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Create Faculty Designation</h3>
                  <p className="text-[11px] text-slate-500">
                    Automatically populates Staff Onboarding, Directory Quick-Edit, and Faculty Dossiers
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busy === 'seed_desig'}
                onClick={handleSeedDesignations}
                className="px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[#185adb] font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{busy === 'seed_desig' ? 'Loading...' : 'Load Standard Designations'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-5">
                <label className="block font-semibold text-slate-700 mb-1">Designation Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. PGT Physics, TGT Mathematics, Academic Coordinator"
                  value={newDesig.name}
                  onChange={(e) => setNewDesig({ ...newDesig, name: e.target.value })}
                  className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block font-semibold text-slate-700 mb-1">Default Staff Role</label>
                <select
                  value={newDesig.staff_type}
                  onChange={(e) => setNewDesig({ ...newDesig, staff_type: e.target.value })}
                  className="w-full h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-xl"
                >
                  <option value="Teacher">Teacher / Faculty</option>
                  <option value="HOD">Head of Department (HOD)</option>
                  <option value="Coordinator">Academic Coordinator</option>
                  <option value="Administrative">Administrative</option>
                  <option value="Support">Support</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Linked Subject (Optional)</label>
                <select
                  value={newDesig.department}
                  onChange={(e) => setNewDesig({ ...newDesig, department: e.target.value })}
                  className="w-full h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-xl"
                >
                  <option value="">Any Subject</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.name}>{s.name}</option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={busy === 'create_desig'}
                  className="w-full h-9 px-3 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {busy === 'create_desig' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  <span>Add Designation</span>
                </button>
              </div>
            </div>
          </form>

          {/* Designations Table */}
          <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden text-xs">
            <div className="px-5 py-3.5 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900">
                Faculty Designations ({designations.length})
              </span>
              <button
                type="button"
                onClick={loadSettings}
                className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-slate-700 cursor-pointer"
                title="Refresh"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>

            {designations.length === 0 ? (
              <div className="p-10 text-center text-slate-400">
                No custom designations configured yet. Add one above or load standard designations.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-2.5">Designation</th>
                      <th className="px-4 py-2.5">Staff Role</th>
                      <th className="px-4 py-2.5">Linked Subject / Dept</th>
                      <th className="px-4 py-2.5">Assigned Staff</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {designations.map((d) => {
                      const isEditing = editingDesigId === d.id;
                      return (
                        <tr key={d.id} className="hover:bg-slate-50/50">
                          <td className="px-4 py-2.5 font-semibold text-slate-900">
                            {isEditing ? (
                              <input
                                type="text"
                                value={editDesigForm.name}
                                onChange={(e) => setEditDesigForm({ ...editDesigForm, name: e.target.value })}
                                className="h-8 px-2.5 bg-white border border-[#185adb] rounded-lg w-56"
                              />
                            ) : (
                              d.name
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-slate-600">
                            {isEditing ? (
                              <select
                                value={editDesigForm.staff_type}
                                onChange={(e) => setEditDesigForm({ ...editDesigForm, staff_type: e.target.value })}
                                className="h-8 px-2 bg-white border border-slate-300 rounded-lg"
                              >
                                <option value="Teacher">Teacher</option>
                                <option value="HOD">HOD</option>
                                <option value="Coordinator">Coordinator</option>
                                <option value="Administrative">Administrative</option>
                                <option value="Support">Support</option>
                              </select>
                            ) : (
                              d.staff_type || 'Teacher'
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-slate-600">
                            {isEditing ? (
                              <input
                                type="text"
                                value={editDesigForm.department}
                                onChange={(e) => setEditDesigForm({ ...editDesigForm, department: e.target.value })}
                                placeholder="Any"
                                className="h-8 px-2 bg-white border border-slate-300 rounded-lg w-36"
                              />
                            ) : (
                              d.department || '—'
                            )}
                          </td>
                          <td className="px-4 py-2.5">
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-mono text-[11px]">
                              {d.staff_count || 0} faculty
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap">
                            {isEditing ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busy === `save_desig_${d.id}`}
                                  onClick={() => handleSaveDesigEdit(d.id)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingDesigId(null)}
                                  className="px-2 py-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingDesigId(d.id);
                                    setEditDesigForm({
                                      name: d.name,
                                      staff_type: d.staff_type || 'Teacher',
                                      department: d.department || '',
                                    });
                                  }}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-[#185adb] hover:bg-sky-50 cursor-pointer"
                                  title="Edit Designation"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={busy === `del_desig_${d.id}`}
                                  onClick={() => handleDeleteDesig(d)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                  title="Remove Designation"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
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
      ) : (
        /* Tab 3: Academic Session & Weekly Schedule Defaults */
        <form onSubmit={handleSaveSessionDefaults} className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-5 text-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Session &amp; Working Week Defaults</h3>
              <p className="text-[11px] text-slate-500">
                Set active academic session and weekly working days for timetable generation &amp; academic reporting
              </p>
            </div>
            <button
              type="submit"
              disabled={busy === 'save_session'}
              className="px-4 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{busy === 'save_session' ? 'Saving...' : 'Save Session Rules'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Active Academic Session</label>
              <input
                type="text"
                placeholder="2026-2027"
                value={sessionForm.current_academic_year}
                onChange={(e) => setSessionForm({ ...sessionForm, current_academic_year: e.target.value })}
                className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:outline-none focus:border-[#185adb]"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Saturday Half-Day Periods</label>
              <input
                type="number"
                min={0}
                max={10}
                value={sessionForm.saturday_periods}
                onChange={(e) => setSessionForm({ ...sessionForm, saturday_periods: Number(e.target.value) || 0 })}
                className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:outline-none focus:border-[#185adb]"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="block font-semibold text-slate-700">Active Working Days</label>
            <div className="flex flex-wrap gap-2">
              {WEEKDAYS.map((day) => {
                const active = sessionForm.working_days.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() =>
                      setSessionForm((prev) => ({
                        ...prev,
                        working_days: prev.working_days.includes(day)
                          ? prev.working_days.filter((d) => d !== day)
                          : [...prev.working_days, day],
                      }))
                    }
                    className={cn(
                      'px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer',
                      active
                        ? 'bg-[#185adb] border-[#185adb] text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-white'
                    )}
                  >
                    {active && <Check className="w-3.5 h-3.5" />}
                    <span>{day}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {gradingScales.length > 0 && (
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="font-semibold text-slate-800">Configured Grading Scale</div>
              <div className="flex flex-wrap gap-2">
                {gradingScales.map((gs) => (
                  <span key={gs.id} className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 font-mono text-[11px]">
                    {gs.grade_letter}: {gs.min_percentage}%–{gs.max_percentage}%
                  </span>
                ))}
              </div>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
