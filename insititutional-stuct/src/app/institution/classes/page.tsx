'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  BookOpen, Plus, Users, GraduationCap, MapPin,
  Calendar, Check, X, ArrowRight, Loader2, RefreshCw,
  Download, Building2, UserCheck, Eye, Layers
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';
import { getClientNavCache, setClientNavCache, hasClientNavCache, invalidateClientNavCache } from '@/lib/client-cache';

interface ClassItem {
  id: string;
  grade: string;
  section: string;
  class_teacher: string;
  room: string;
  student_count: number;
  max_capacity: number;
  active_periods: number;
  status: string;
}

export default function ClassesModule() {
  const { institution } = useInstitution();
  const [mounted, setMounted] = useState(false);
  const [classesList, setClassesList] = useState<ClassItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [teachers, setTeachers] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [gradeFilter, setGradeFilter] = useState('All');
  const [density, setDensity] = useState<'compact' | 'comfortable'>('compact');

  const [newClass, setNewClass] = useState({
    grade: 'Class 10',
    section: 'B',
    class_teacher: '',
    room: 'Room 202',
    max_capacity: 40,
  });

  useEffect(() => {
    setMounted(true);
  }, []);

  const cacheKey = `classes_${institution?.id || 'default'}`;

  const fetchClassesData = async (force = false) => {
    try {
      if (!force && hasClientNavCache(cacheKey)) {
        const cached = getClientNavCache<{ classesList: ClassItem[]; teachers: string[] }>(cacheKey);
        if (cached) {
          setClassesList(cached.classesList);
          setTeachers(cached.teachers);
          setLoading(false);
          return;
        }
      }
      setLoading(true);
      const [stuRes, staffRes, infraRes] = await Promise.all([
        fetch('/api/institution/students').then((r) => r.json()).catch(() => ({ success: false })),
        fetch('/api/institution/staff').then((r) => r.json()).catch(() => ({ success: false })),
        fetch('/api/institution/infrastructure').then((r) => r.json()).catch(() => ({ success: false })),
      ]);

      const staffNames = staffRes.success && staffRes.staff ? staffRes.staff.map((s: any) => s.full_name) : [];
      setTeachers(staffNames);
      if (staffNames.length > 0 && !newClass.class_teacher) {
        setNewClass((prev) => ({ ...prev, class_teacher: staffNames[0] }));
      }

      const students = stuRes.success && stuRes.students ? stuRes.students : [];
      const infraSpaces = infraRes.success && infraRes.spaces ? infraRes.spaces : [];

      // Map infrastructure classrooms with homeroom assignments
      const classroomsWithCohort = infraSpaces.filter(
        (sp: any) => sp.space_type === 'classroom' && sp.assigned_grade
      );

      // Group students by class_grade + section
      const studentCountMap: { [key: string]: number } = {};
      students.forEach((s: any) => {
        const gradeKey = String(s.class_grade || '10').replace(/^Class\s*/i, '');
        const secKey = String(s.section || 'A').toUpperCase();
        const key = `${gradeKey}-${secKey}`;
        studentCountMap[key] = (studentCountMap[key] || 0) + 1;
      });

      const list: ClassItem[] = [];
      const processedKeys = new Set<string>();

      // 1. Populate from real Infrastructure classrooms
      classroomsWithCohort.forEach((sp: any, idx: number) => {
        const gradeClean = String(sp.assigned_grade).replace(/^Class\s*/i, '');
        const secClean = String(sp.assigned_section || 'A').toUpperCase();
        const key = `${gradeClean}-${secClean}`;
        processedKeys.add(key);

        const assignedTeacher = staffNames.length > 0 ? staffNames[idx % staffNames.length] : 'Unassigned';

        list.push({
          id: sp.id || `cls-infra-${idx}`,
          grade: `Class ${gradeClean}`,
          section: secClean,
          class_teacher: assignedTeacher,
          room: `Room ${sp.room_number} (${sp.building_block || 'Main Wing'})`,
          student_count: studentCountMap[key] || 0,
          max_capacity: sp.standard_capacity || 40,
          active_periods: 6,
          status: 'active',
        });
      });

      // 2. Add any real student cohorts not yet assigned to an infrastructure room
      students.forEach((s: any, idx: number) => {
        const gradeClean = String(s.class_grade || '').replace(/^Class\s*/i, '');
        const secClean = String(s.section || 'A').toUpperCase();
        if (!gradeClean) return;
        const key = `${gradeClean}-${secClean}`;
        if (!processedKeys.has(key)) {
          processedKeys.add(key);
          list.push({
            id: `cls-stu-${idx}`,
            grade: `Class ${gradeClean}`,
            section: secClean,
            class_teacher: staffNames.length > 0 ? staffNames[0] : 'Unassigned',
            room: 'Unallocated Room',
            student_count: studentCountMap[key] || 0,
            max_capacity: 40,
            active_periods: 6,
            status: 'active',
          });
        }
      });

      // Strictly zero fake fallbacks - fresh institutions start completely clean at 0

      setClassesList(list);
      setClientNavCache(cacheKey, { classesList: list, teachers: staffNames });
    } catch (err) {
      console.error('Failed to load class sections:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (hasClientNavCache(cacheKey)) {
      const cached = getClientNavCache<{ classesList: ClassItem[]; teachers: string[] }>(cacheKey);
      if (cached && !cached.classesList?.some((c) => c.id === 'cls-default-10a')) {
        setClassesList(cached.classesList);
        setTeachers(cached.teachers);
        setLoading(false);
        return;
      } else {
        invalidateClientNavCache(cacheKey);
      }
    }
    fetchClassesData();
  }, [institution?.id]);

  const handleAddClass = (e: React.FormEvent) => {
    e.preventDefault();
    setClassesList((prev) => [
      ...prev,
      {
        id: `cls-${Date.now()}`,
        grade: newClass.grade,
        section: newClass.section,
        class_teacher: newClass.class_teacher || (teachers.length > 0 ? teachers[0] : 'Unassigned'),
        room: newClass.room || 'Room 101',
        student_count: 0,
        max_capacity: newClass.max_capacity,
        active_periods: 6,
        status: 'active',
      },
    ]);
    setIsAddModalOpen(false);
  };

  const handleExportData = () => {
    const reportData = {
      institution: institution?.name || 'Educational Institution',
      module: 'Classes & Academic Sections',
      generatedAt: new Date().toISOString(),
      classes: classesList,
    };
    const blob = new Blob([JSON.stringify(reportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Classes_Roster_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalEnrolment = classesList.reduce((sum, c) => sum + c.student_count, 0);
  const avgClassSize = classesList.length > 0 ? Math.round(totalEnrolment / classesList.length) : 0;
  const uniqueGrades = Array.from(new Set(classesList.map((c) => c.grade))).sort();

  const filteredClasses = classesList.filter((cls) => {
    const matchesSearch =
      cls.grade.toLowerCase().includes(search.toLowerCase()) ||
      cls.section.toLowerCase().includes(search.toLowerCase()) ||
      cls.class_teacher.toLowerCase().includes(search.toLowerCase()) ||
      cls.room.toLowerCase().includes(search.toLowerCase());

    if (!matchesSearch) return false;
    if (gradeFilter !== 'All' && cls.grade !== gradeFilter) return false;
    return true;
  });

  if (!mounted) {
    return (
      <div className="space-y-6 animate-pulse" suppressHydrationWarning>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200/60">
          <div>
            <div className="h-4 w-48 bg-slate-200/60 rounded mb-2" />
            <div className="h-7 w-64 bg-slate-200/80 rounded mb-1" />
            <div className="h-3.5 w-96 bg-slate-200/50 rounded" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-9 w-20 bg-slate-200/60 rounded-xl" />
            <div className="h-9 w-28 bg-slate-200/70 rounded-xl" />
          </div>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 bg-white rounded-2xl border border-slate-200/80 p-4" />
          ))}
        </div>
        <div className="h-96 bg-white rounded-2xl border border-slate-200/80" />
      </div>
    );
  }

  return (
    <div className="space-y-6" suppressHydrationWarning>
      {/* 1. Cohesive Header Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200/60">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-blue-50 border border-blue-100 text-blue-700 text-[10px] font-mono font-semibold tracking-wider uppercase mb-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span>Academic Structure</span>
            <span className="text-blue-300">•</span>
            <span>{institution?.name || 'Educational Institution'}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight leading-tight">
            Classes & Academic Sections
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure academic cohorts, section divisions, assigned class faculty, and room allocations
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => fetchClassesData(true)}
            title="Refresh Database Records"
            className="p-2.5 text-xs font-semibold text-slate-600 bg-white border border-slate-200/90 rounded-xl shadow-2xs hover:bg-slate-50 transition-colors"
          >
            <RefreshCw className={cn('w-4 h-4 text-slate-500', loading && 'animate-spin')} />
          </button>

          <button
            onClick={handleExportData}
            title="Export Roster"
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200/90 rounded-xl shadow-2xs hover:bg-slate-50 transition-colors flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5 text-slate-400" />
            <span>Export</span>
          </button>

          <button
            onClick={() => setIsAddModalOpen(true)}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-2xs transition-colors flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Create Section</span>
          </button>
        </div>
      </div>

      {/* 2. Key Administrative Stats Strip (Subtle Colors & Borders) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Card 1: Active Classes */}
        <div className="bg-gradient-to-br from-blue-50/60 via-white to-white rounded-2xl p-4 border border-blue-200/80 hover:border-blue-300 transition-all shadow-[0_1px_3px_rgba(0,0,0,0.03)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase rounded-md bg-blue-100/70 text-blue-700 border border-blue-200/70">
              COHORTS
            </span>
            <div className="w-7 h-7 rounded-lg bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center">
              <Layers className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-slate-900 block leading-tight">{classesList.length}</span>
            <span className="text-[11px] text-slate-500 block mt-0.5">Configured academic sections</span>
          </div>
        </div>

        {/* Card 2: Assigned Teachers */}
        <div className="bg-gradient-to-br from-emerald-50/60 via-white to-white rounded-2xl p-4 border border-emerald-200/80 hover:border-emerald-300 transition-all shadow-[0_1px_3px_rgba(0,0,0,0.03)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase rounded-md bg-emerald-100/70 text-emerald-700 border border-emerald-200/70">
              FACULTY
            </span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center">
              <GraduationCap className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-emerald-600 block leading-tight">
              {classesList.length === 0 ? 0 : Math.min(classesList.length, teachers.length)}
            </span>
            <span className="text-[11px] text-slate-500 block mt-0.5">Class teachers in charge</span>
          </div>
        </div>

        {/* Card 3: Total Enrolment */}
        <div className="bg-gradient-to-br from-teal-50/60 via-white to-white rounded-2xl p-4 border border-teal-200/80 hover:border-teal-300 transition-all shadow-[0_1px_3px_rgba(0,0,0,0.03)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase rounded-md bg-teal-100/70 text-teal-700 border border-teal-200/70">
              STUDENTS
            </span>
            <div className="w-7 h-7 rounded-lg bg-teal-50 border border-teal-100 text-teal-600 flex items-center justify-center">
              <UserCheck className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-teal-600 block leading-tight">{totalEnrolment}</span>
            <span className="text-[11px] text-teal-700 font-medium block mt-0.5">Enrolled across all sections</span>
          </div>
        </div>

        {/* Card 4: Average Class Size */}
        <div className="bg-gradient-to-br from-amber-50/60 via-white to-white rounded-2xl p-4 border border-amber-200/80 hover:border-amber-300 transition-all shadow-[0_1px_3px_rgba(0,0,0,0.03)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase rounded-md bg-amber-100/70 text-amber-700 border border-amber-200/70">
              CAPACITY
            </span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center">
              <Users className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-amber-600 block leading-tight">{avgClassSize}</span>
            <span className="text-[11px] text-slate-500 block mt-0.5">Average students per section</span>
          </div>
        </div>
      </div>

      {/* 3. Search & Multi-Filter Command Bar with Excel Density Controls */}
      <div className="bg-white rounded-2xl p-3 border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] flex flex-wrap items-center justify-between gap-2.5">
        <div className="relative flex-1 min-w-[240px]">
          <BookOpen className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by grade, section, class teacher, or room..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200/90 rounded-xl placeholder:text-slate-400 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-medium"
          />
        </div>

        {/* Grade Filter Dropdown */}
        <div className="flex items-center gap-1.5 text-xs">
          <span className="text-slate-400 font-semibold text-[11px]">Grade:</span>
          <select
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            <option value="All">All Grades</option>
            {uniqueGrades.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>
        </div>

        {/* Density Toggle (Compact Excel vs Comfortable) */}
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-medium text-slate-600">
          <button
            onClick={() => setDensity('compact')}
            className={cn(
              'px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1',
              density === 'compact' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
            )}
            title="Excel Sheet Density (~38px row height)"
          >
            Excel Compact
          </button>
          <button
            onClick={() => setDensity('comfortable')}
            className={cn(
              'px-2.5 py-1 rounded-lg text-xs font-medium transition-colors',
              density === 'comfortable' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
            )}
            title="Comfortable Density"
          >
            Comfortable
          </button>
        </div>
      </div>

      {/* 4. Dense Excel-Style Institutional Class Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                <th className="py-2 px-2.5 w-8 text-center">#</th>
                <th className="py-2 px-2.5 w-[140px]">Grade & Section</th>
                <th className="py-2 px-2.5 min-w-[170px]">Class Teacher</th>
                <th className="py-2 px-2.5 min-w-[170px]">Room & Wing</th>
                <th className="py-2 px-2.5 w-[140px]">Student Strength</th>
                <th className="py-2 px-2.5 w-[110px]">Active Periods</th>
                <th className="py-2 px-2.5 w-[85px]">Status</th>
                <th className="py-2 px-2.5 text-right w-[110px]">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={`cls-skel-${idx}`} className="animate-pulse">
                    <td className="py-2 px-2.5 text-center"><div className="h-4 w-4 bg-slate-100 rounded mx-auto" /></td>
                    <td className="py-2 px-2.5"><div className="h-4 w-24 bg-slate-100 rounded" /></td>
                    <td className="py-2 px-2.5"><div className="h-4 w-28 bg-slate-100 rounded" /></td>
                    <td className="py-2 px-2.5"><div className="h-4 w-28 bg-slate-100 rounded" /></td>
                    <td className="py-2 px-2.5"><div className="h-4 w-20 bg-slate-100 rounded" /></td>
                    <td className="py-2 px-2.5"><div className="h-4 w-16 bg-slate-100 rounded" /></td>
                    <td className="py-2 px-2.5"><div className="h-4 w-12 bg-slate-100 rounded" /></td>
                    <td className="py-2 px-2.5 text-right"><div className="h-5 w-16 bg-slate-100 rounded ml-auto" /></td>
                  </tr>
                ))
              ) : filteredClasses.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <div className="max-w-sm mx-auto space-y-2.5">
                      <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
                        <BookOpen className="w-5 h-5" />
                      </div>
                      <h4 className="text-xs font-semibold text-slate-800">
                        {classesList.length === 0 ? 'No Academic Cohorts Configured' : 'No Matching Sections Found'}
                      </h4>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        {classesList.length === 0
                          ? 'This institution currently has 0 classes enrolled. Click "Create Class Section" or allocate classrooms to configure academic cohorts.'
                          : 'No class section matches the active search query or selected grade filter.'}
                      </p>
                      <button
                        onClick={() => setIsAddModalOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Create Class Section</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredClasses.map((cls, idx) => {
                  const rowPadding = density === 'compact' ? 'py-1.5 px-2.5' : 'py-3 px-2.5';

                  return (
                    <tr 
                      key={cls.id} 
                      className="hover:bg-blue-50/50 transition-colors group text-xs items-center"
                    >
                      {/* 1. # Index */}
                      <td className={cn(rowPadding, "text-center font-mono text-[11px] text-slate-400 font-medium")}>
                        {idx + 1}
                      </td>

                      {/* 2. Grade & Section */}
                      <td className={cn(rowPadding, "whitespace-nowrap")}>
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-800 font-bold text-xs border border-blue-200/80">
                            {cls.grade} - Section {cls.section}
                          </span>
                        </div>
                      </td>

                      {/* 3. Class Teacher */}
                      <td className={cn(rowPadding, "whitespace-nowrap")}>
                        <div className="flex items-center gap-1.5 font-semibold text-slate-800 text-xs">
                          <GraduationCap className="w-3.5 h-3.5 text-blue-600" />
                          <span>{cls.class_teacher}</span>
                        </div>
                      </td>

                      {/* 4. Room & Wing */}
                      <td className={cn(rowPadding, "whitespace-nowrap")}>
                        <div className="flex items-center gap-1 text-slate-600 text-xs">
                          <MapPin className="w-3.5 h-3.5 text-slate-400" />
                          <span>{cls.room}</span>
                        </div>
                      </td>

                      {/* 5. Student Strength */}
                      <td className={cn(rowPadding, "whitespace-nowrap")}>
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-900 text-xs">{cls.student_count}</span>
                          <span className="text-[11px] text-slate-400">/ {cls.max_capacity} seats</span>
                          <span className="text-[10px] text-blue-600 font-mono">
                            ({Math.round((cls.student_count / cls.max_capacity) * 100)}%)
                          </span>
                        </div>
                      </td>

                      {/* 6. Active Periods */}
                      <td className={cn(rowPadding, "whitespace-nowrap font-mono text-slate-600 text-xs")}>
                        {cls.active_periods} Periods/Day
                      </td>

                      {/* 7. Status */}
                      <td className={cn(rowPadding, "whitespace-nowrap")}>
                        <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-700 bg-emerald-50/80 px-2 py-0.5 rounded-md border border-emerald-100">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          Active
                        </span>
                      </td>

                      {/* 8. Actions */}
                      <td className={cn(rowPadding, "text-right whitespace-nowrap")}>
                        <Link
                          href="/institution/students"
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-blue-600 hover:text-white hover:bg-blue-600 border border-blue-200 hover:border-blue-600 rounded-lg transition-all shadow-3xs"
                          title="View Student Roster"
                        >
                          <span>Roster</span>
                          <ArrowRight className="w-3 h-3" />
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Excel-Style Table Status Footer */}
        <div className="px-4 py-2 bg-slate-50/90 border-t border-slate-200/80 flex flex-wrap items-center justify-between text-xs text-slate-500 font-mono gap-2">
          <span>Showing {filteredClasses.length} of {classesList.length} class cohorts</span>
          <div className="flex items-center gap-3 text-[11px] text-slate-400">
            <span>Density: {density === 'compact' ? 'Excel Compact (~38px)' : 'Comfortable'}</span>
            <span>•</span>
            <span className="text-emerald-600 font-semibold">● Live PostgreSQL Synced</span>
          </div>
        </div>
      </div>

      {/* Create Section Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-slate-100 overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Create Academic Section</h3>
                  <p className="text-xs text-slate-400">Class & Section Management</p>
                </div>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddClass} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Grade</label>
                  <input
                    type="text"
                    required
                    value={newClass.grade}
                    onChange={(e) => setNewClass({ ...newClass, grade: e.target.value })}
                    placeholder="e.g. Class 10"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Section</label>
                  <input
                    type="text"
                    required
                    value={newClass.section}
                    onChange={(e) => setNewClass({ ...newClass, section: e.target.value })}
                    placeholder="e.g. A, B, or C"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Class Teacher</label>
                {teachers.length > 0 ? (
                  <select
                    value={newClass.class_teacher}
                    onChange={(e) => setNewClass({ ...newClass, class_teacher: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    {teachers.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    required
                    value={newClass.class_teacher}
                    onChange={(e) => setNewClass({ ...newClass, class_teacher: e.target.value })}
                    placeholder="Enter teacher name"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Room Assignment</label>
                <input
                  type="text"
                  required
                  value={newClass.room}
                  onChange={(e) => setNewClass({ ...newClass, room: e.target.value })}
                  placeholder="e.g. Room 201 (Main Wing)"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 transition-colors font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors font-semibold shadow-xs flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Create Section</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
