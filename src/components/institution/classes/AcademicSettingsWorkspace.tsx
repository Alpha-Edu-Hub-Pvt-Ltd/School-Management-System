'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  Check,
  Edit3,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToast } from '@/context/ToastContext';
import { invalidateClientNavCache } from '@/lib/client-cache';

interface AcademicSettingsWorkspaceProps {
  onBackToClasses?: () => void;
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

interface FacultyAssignmentItem {
  id: string;
  staff_code?: string;
  full_name: string;
  email?: string;
  designation?: string;
  homeroom_classes: Array<{ id: string; label: string }>;
  subject_class_pairs: Array<{
    class_id: string;
    class_label: string;
    subject_id: string;
    subject_name: string;
  }>;
  duty_classes: string[];
  duty_subjects: string[];
}

function extractGradeNumber(grade: string): number {
  const m = String(grade || '').match(/(\d+)/);
  return m ? parseInt(m[1], 10) : 0;
}

export function AcademicSettingsWorkspace({
  onUpdated,
}: AcademicSettingsWorkspaceProps) {
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'subjects' | 'designations' | 'faculty'>('subjects');

  const [institution, setInstitution] = useState<any>(null);
  const [subjects, setSubjects] = useState<UniversalSubject[]>([]);
  const [designations, setDesignations] = useState<UniversalDesignation[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [faculty, setFaculty] = useState<FacultyAssignmentItem[]>([]);
  const [facultySearch, setFacultySearch] = useState('');
  const [editingFaculty, setEditingFaculty] = useState<FacultyAssignmentItem | null>(null);
  const [facClassIds, setFacClassIds] = useState<string[]>([]);
  const [facSubjectIds, setFacSubjectIds] = useState<string[]>([]);
  const [facPairs, setFacPairs] = useState<Array<{ class_id: string; subject_id: string }>>([]);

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

  // Bulk class mapping modal/panel for existing subject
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
      const sortedClasses = [...(data.classes || [])].sort((a, b) => {
        const ga = extractGradeNumber(a.class_grade);
        const gb = extractGradeNumber(b.class_grade);
        if (ga !== gb) return ga - gb;
        return String(a.section || '').localeCompare(String(b.section || ''));
      });
      setClasses(sortedClasses);
      setFaculty(data.faculty || []);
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

      showToast(data.message || 'Subject created', 'success');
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
      showToast(data.message || 'Subject updated', 'success');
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
        const n = extractGradeNumber(c.class_grade);
        if (preset === '5_8') return n >= 5 && n <= 8;
        if (preset === '9_10') return n >= 9 && n <= 10;
        if (preset === '11_12') return n >= 11 && n <= 12;
        return false;
      })
      .map((c) => c.id);
    setApplyClassIds(matching);
  };

  const openEditFaculty = (f: FacultyAssignmentItem) => {
    setEditingFaculty(f);
    // Match duty_classes + subject_class_pairs + homeroom_classes to active class IDs
    const matchedClassIds = new Set<string>();
    for (const h of f.homeroom_classes || []) matchedClassIds.add(h.id);
    for (const p of f.subject_class_pairs || []) matchedClassIds.add(p.class_id);
    for (const dc of f.duty_classes || []) {
      const m = String(dc || '').match(/(?:Class\s*)?(\d+)\s*[-\s]*([A-Za-z])?/i);
      if (m) {
        const g = m[1];
        const s = (m[2] || '').toUpperCase();
        const found = classes.find((c) => {
          const cg = String(extractGradeNumber(c.class_grade));
          const cs = String(c.section || '').toUpperCase();
          return cg === g && (!s || cs === s);
        });
        if (found) matchedClassIds.add(found.id);
      }
    }
    setFacClassIds(Array.from(matchedClassIds));

    const matchedSubjectIds = new Set<string>();
    for (const p of f.subject_class_pairs || []) {
      if (p.subject_id) matchedSubjectIds.add(p.subject_id);
    }
    for (const ds of f.duty_subjects || []) {
      const foundSub = subjects.find((s) => s.name.toLowerCase() === String(ds || '').trim().toLowerCase());
      if (foundSub) matchedSubjectIds.add(foundSub.id);
    }
    setFacSubjectIds(Array.from(matchedSubjectIds));

    setFacPairs(
      (f.subject_class_pairs || [])
        .filter((p) => p.class_id && p.subject_id)
        .map((p) => ({ class_id: p.class_id, subject_id: p.subject_id }))
    );
  };

  const handleSaveFacultyAssignments = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFaculty) return;
    setBusy('save_faculty');
    try {
      const res = await fetch('/api/institution/academic-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_faculty_assignments',
          staff_id: editingFaculty.id,
          class_ids: facClassIds,
          subject_ids: facSubjectIds,
          class_subject_pairs: facPairs,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to update faculty assignments');
      showToast(data.message || 'Faculty assignments updated', 'success');
      setEditingFaculty(null);
      await loadSettings();
      notifyParentSync();
    } catch (err: any) {
      showToast(err?.message || 'Unable to save faculty assignments', 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Compact Header & Tab Switcher */}
      <div className="bg-white rounded-2xl border border-slate-200/90 px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-base font-medium text-slate-900 tracking-tight">
          Academic Settings
        </h2>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('subjects')}
            className={cn(
              'px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors',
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
              'px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors',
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
            onClick={() => setActiveTab('faculty')}
            className={cn(
              'px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors',
              activeTab === 'faculty'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-50 border border-slate-200 text-slate-600 hover:bg-white'
            )}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Faculty ({faculty.length})</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="h-5 w-40 skel-bar" />
          <div className="h-24 w-full skel-bar rounded-xl" />
          <div className="h-40 w-full skel-bar rounded-xl" />
        </div>
      ) : activeTab === 'subjects' ? (
        <div className="space-y-5">
          {/* Create Universal Subject + Multi-Class Quick Map */}
          <form onSubmit={handleCreateUniversalSubject} className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4 text-xs">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <Plus className="w-4 h-4 text-[#185adb]" />
              <h3 className="text-sm font-medium text-slate-900">Create Subject</h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-3">
                <label className="block font-medium text-slate-700 mb-1">Subject Name *</label>
                <input
                  type="text"
                  required
                  placeholder="Subject name"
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
                <label className="block font-medium text-slate-700 mb-1">Code</label>
                <input
                  type="text"
                  placeholder="Code"
                  value={newSubject.code}
                  onChange={(e) => setNewSubject({ ...newSubject, code: e.target.value.toUpperCase() })}
                  className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-xl font-mono uppercase focus:outline-none focus:border-[#185adb]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">Category</label>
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
                <label className="block font-medium text-slate-700 mb-1">Max</label>
                <input
                  type="number"
                  min={1}
                  value={newSubject.default_max_marks}
                  onChange={(e) => setNewSubject({ ...newSubject, default_max_marks: Number(e.target.value) || 100 })}
                  className="w-full h-9 px-2 bg-slate-50 border border-slate-200 rounded-xl text-center font-mono"
                />
              </div>

              <div className="sm:col-span-1">
                <label className="block font-medium text-slate-700 mb-1">Pass</label>
                <input
                  type="number"
                  min={0}
                  value={newSubject.default_passing_marks}
                  onChange={(e) => setNewSubject({ ...newSubject, default_passing_marks: Number(e.target.value) || 0 })}
                  className="w-full h-9 px-2 bg-slate-50 border border-slate-200 rounded-xl text-center font-mono"
                />
              </div>

              <div className="sm:col-span-1">
                <label className="block font-medium text-slate-700 mb-1">Periods/Wk</label>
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

            {/* Optional instant mapping to classes (larger interactive pills) */}
            {classes.length > 0 && (
              <div className="p-4 rounded-xl bg-slate-50/70 border border-slate-200/80 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-slate-700">
                    Map Immediately to Classes ({applyClassIds.length} selected)
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap text-xs">
                    <button type="button" onClick={() => selectClassPreset('all')} className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-[#185adb] text-slate-700 cursor-pointer">
                      All ({classes.length})
                    </button>
                    <button type="button" onClick={() => selectClassPreset('5_8')} className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-[#185adb] text-slate-700 cursor-pointer">
                      Class 5–8
                    </button>
                    <button type="button" onClick={() => selectClassPreset('9_10')} className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-[#185adb] text-slate-700 cursor-pointer">
                      Class 9–10
                    </button>
                    <button type="button" onClick={() => selectClassPreset('11_12')} className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-[#185adb] text-slate-700 cursor-pointer">
                      Class 11–12
                    </button>
                    {applyClassIds.length > 0 && (
                      <button type="button" onClick={() => selectClassPreset('clear')} className="px-2.5 py-1 rounded-lg text-slate-500 hover:text-red-600 cursor-pointer">
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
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
                          'px-3.5 py-2 rounded-xl border text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors',
                          checked
                            ? 'bg-[#185adb] border-[#185adb] text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                        )}
                      >
                        {checked && <Check className="w-3.5 h-3.5" />}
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
                className="px-4 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white font-medium flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {busy === 'create_subject' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                <span>
                  {applyClassIds.length > 0
                    ? `Create & Map to ${applyClassIds.length} Class(es)`
                    : 'Create Subject'}
                </span>
              </button>
            </div>
          </form>

          {/* Subjects Catalog List */}
          <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden text-xs">
            <div className="px-5 py-3.5 bg-slate-50/70 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#185adb]" />
                <span className="text-sm font-medium text-slate-900">
                  Subjects ({filteredSubjects.length})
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
                No subjects created yet. Create a subject above.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-500 uppercase">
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
                          <td className="px-4 py-2.5 font-medium text-slate-900">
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
                              className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-[#185adb] font-medium inline-flex items-center gap-1 cursor-pointer"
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
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-medium cursor-pointer"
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
                <h4 className="text-sm font-medium text-slate-900">
                  Map &ldquo;{mappingSubject.name}&rdquo; to Classes
                </h4>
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
                        'px-3.5 py-2 rounded-xl border text-xs font-medium flex items-center gap-1.5 cursor-pointer',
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
                  className="px-4 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white font-medium disabled:opacity-50 cursor-pointer"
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
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <Briefcase className="w-4 h-4 text-[#185adb]" />
              <h3 className="text-sm font-medium text-slate-900">Create Designation</h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-5">
                <label className="block font-medium text-slate-700 mb-1">Designation Title *</label>
                <input
                  type="text"
                  required
                  placeholder="Designation title"
                  value={newDesig.name}
                  onChange={(e) => setNewDesig({ ...newDesig, name: e.target.value })}
                  className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block font-medium text-slate-700 mb-1">Default Staff Role</label>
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
                <label className="block font-medium text-slate-700 mb-1">Linked Subject (Optional)</label>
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
                  className="w-full h-9 px-3 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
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
              <span className="text-sm font-medium text-slate-900">
                Designations ({designations.length})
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
                No designations configured yet. Add one above.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-500 uppercase">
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
                          <td className="px-4 py-2.5 font-medium text-slate-900">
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
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-medium cursor-pointer"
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
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-medium text-slate-900">Faculty Class &amp; Subject Assignments</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Manage assigned classes and subjects per teacher. Updates sync directly to the Teacher Web &amp; Mobile App dashboards.
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={facultySearch}
                  onChange={(e) => setFacultySearch(e.target.value)}
                  placeholder="Search faculty or class..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#185adb]"
                />
              </div>
            </div>

            {faculty.length === 0 ? (
              <div className="py-8 text-center text-slate-400">
                No active faculty members found.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 text-[10.5px] font-mono font-semibold uppercase text-slate-500">
                      <th className="py-2.5 px-3">Faculty</th>
                      <th className="py-2.5 px-3">Designation</th>
                      <th className="py-2.5 px-3">Assigned Classes</th>
                      <th className="py-2.5 px-3">Subjects Taught</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {faculty
                      .filter((f) => {
                        const q = facultySearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          f.full_name.toLowerCase().includes(q) ||
                          String(f.staff_code || '').toLowerCase().includes(q) ||
                          String(f.designation || '').toLowerCase().includes(q)
                        );
                      })
                      .map((f) => {
                        const classLabels = Array.from(
                          new Set([
                            ...(f.homeroom_classes || []).map((h) => `${h.label} (Homeroom)`),
                            ...(f.subject_class_pairs || []).map((p) => p.class_label),
                            ...(f.duty_classes || []),
                          ])
                        );
                        const subjectLabels = Array.from(
                          new Set([
                            ...(f.subject_class_pairs || []).map((p) => `${p.subject_name} (${p.class_label})`),
                            ...(f.duty_subjects || []),
                          ])
                        );

                        return (
                          <tr key={f.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-3">
                              <div className="font-semibold text-slate-900">{f.full_name}</div>
                              <div className="text-[10.5px] font-mono text-slate-400">
                                {f.staff_code || f.email || '—'}
                              </div>
                            </td>
                            <td className="py-3 px-3 text-slate-600">{f.designation || 'Teacher'}</td>
                            <td className="py-3 px-3">
                              {classLabels.length === 0 ? (
                                <span className="text-slate-400">None assigned</span>
                              ) : (
                                <div className="flex flex-wrap gap-1">
                                  {classLabels.map((lbl) => (
                                    <span
                                      key={lbl}
                                      className="px-2 py-0.5 rounded-md bg-sky-50 text-[#185adb] border border-sky-200/70 text-[10.5px] font-medium"
                                    >
                                      {lbl}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3">
                              {subjectLabels.length === 0 ? (
                                <span className="text-slate-400">None assigned</span>
                              ) : (
                                <div className="flex flex-wrap gap-1">
                                  {subjectLabels.map((sub) => (
                                    <span
                                      key={sub}
                                      className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-[10.5px] font-medium"
                                    >
                                      {sub}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right">
                              <button
                                type="button"
                                onClick={() => openEditFaculty(f)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium cursor-pointer"
                              >
                                <Edit3 className="w-3 h-3 text-[#185adb]" />
                                Edit
                              </button>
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

      {/* Edit Faculty Class & Subject Assignments Modal */}
      {editingFaculty && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <form
            onSubmit={handleSaveFacultyAssignments}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Edit Faculty Assignments · {editingFaculty.full_name}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Select classes, subjects, and class-subject mappings. Reflects immediately on the Teacher App.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingFaculty(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 1. Assigned Classes */}
            <div className="space-y-2">
              <label className="font-semibold text-slate-700 block">Assigned Classes &amp; Sections</label>
              <div className="flex flex-wrap gap-2">
                {classes.map((c) => {
                  const active = facClassIds.includes(c.id);
                  const lbl = c.class_label || `${c.class_grade}-${c.section}`;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        setFacClassIds((prev) =>
                          prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id]
                        )
                      }
                      className={cn(
                        'px-3 py-1.5 rounded-xl border font-medium cursor-pointer transition-colors',
                        active
                          ? 'bg-[#185adb] text-white border-[#185adb]'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-white'
                      )}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Subjects Taught */}
            <div className="space-y-2">
              <label className="font-semibold text-slate-700 block">Subjects Taught</label>
              <div className="flex flex-wrap gap-2">
                {subjects.map((s) => {
                  const active = facSubjectIds.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() =>
                        setFacSubjectIds((prev) =>
                          prev.includes(s.id) ? prev.filter((x) => x !== s.id) : [...prev, s.id]
                        )
                      }
                      className={cn(
                        'px-3 py-1.5 rounded-xl border font-medium cursor-pointer transition-colors',
                        active
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-white'
                      )}
                    >
                      {s.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Specific Class + Subject Pairs */}
            {facClassIds.length > 0 && facSubjectIds.length > 0 && (
              <div className="space-y-2">
                <label className="font-semibold text-slate-700 block">
                  Class–Subject Teaching Matrix (Optional)
                </label>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2 max-h-48 overflow-y-auto">
                  {facClassIds.map((cid) => {
                    const cls = classes.find((c) => c.id === cid);
                    if (!cls) return null;
                    const clsLabel = cls.class_label || `${cls.class_grade}-${cls.section}`;
                    return (
                      <div key={cid} className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-800 w-24 shrink-0">{clsLabel}:</span>
                        {facSubjectIds.map((sid) => {
                          const sub = subjects.find((s) => s.id === sid);
                          if (!sub) return null;
                          const checked = facPairs.some(
                            (p) => p.class_id === cid && p.subject_id === sid
                          );
                          return (
                            <button
                              key={`${cid}-${sid}`}
                              type="button"
                              onClick={() =>
                                setFacPairs((prev) =>
                                  checked
                                    ? prev.filter((p) => !(p.class_id === cid && p.subject_id === sid))
                                    : [...prev, { class_id: cid, subject_id: sid }]
                                )
                              }
                              className={cn(
                                'px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer',
                                checked
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-white text-slate-600 border-slate-200'
                              )}
                            >
                              {checked ? '✓ ' : ''}
                              {sub.name}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditingFaculty(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy === 'save_faculty'}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#185adb] hover:bg-blue-700 text-white font-semibold cursor-pointer disabled:opacity-60"
              >
                {busy === 'save_faculty' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                Save Assignments
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
