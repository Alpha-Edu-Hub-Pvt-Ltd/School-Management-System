'use client';

import React, { useState, useEffect } from 'react';
import {
  FileEdit,
  Upload,
  Plus,
  Search,
  Download,
  Loader2,
  Trash2,
  X,
  AlertCircle,
} from 'lucide-react';

import { uploadToR2, getDownloadUrl, StorageError } from '@/lib/storage/client';

interface TeacherAssignmentsViewProps {
  teacher: any;
  classes: any[];
  openCreateSignal?: number;
}

export function TeacherAssignmentsView({ teacher, classes, openCreateSignal }: TeacherAssignmentsViewProps) {
  // Assignments state & filters
  const [assignmentsList, setAssignmentsList] = useState<any[]>([]);
  const [assignmentsLoading, setAssignmentsLoading] = useState(false);
  const [assignmentsSummary, setAssignmentsSummary] = useState({
    activeCount: 0,
    totalAssignments: 0,
    totalSubmissions: 0,
    totalStudents: 0,
    submissionRate: 100,
    pendingEvaluationCount: 0,
  });
  const [assignmentSearchQuery, setAssignmentSearchQuery] = useState('');
  const [assignmentStatusFilter, setAssignmentStatusFilter] = useState<'all' | 'active' | 'due_this_week' | 'graded'>('all');
  const [assignmentClassFilter, setAssignmentClassFilter] = useState<string>('all');

  const defaultSubject = String(teacher?.primary_subjects?.[0] || teacher?.department || '').trim();
  const defaultClass = classes[0]?.name || '';

  // Create Assignment Modal
  const [showCreateAssignment, setShowCreateAssignment] = useState(false);
  const [assignmentForm, setAssignmentForm] = useState({
    title: '',
    subject: defaultSubject,
    class_target: defaultClass,
    assignment_type: 'homework',
    due_date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    max_marks: 20,
    instructions: '',
    description: '',
  });
  const [assignmentCreating, setAssignmentCreating] = useState(false);
  const [assignmentCreated, setAssignmentCreated] = useState(false);
  const [assignmentError, setAssignmentError] = useState<string | null>(null);
  const [assignmentFiles, setAssignmentFiles] = useState<File[]>([]);
  const [assignmentUploadPct, setAssignmentUploadPct] = useState(0);
  const assignmentFileRef = React.useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (openCreateSignal && openCreateSignal > 0) {
      setAssignmentForm({
        title: '',
        subject: defaultSubject,
        class_target: assignmentClassFilter !== 'all' ? assignmentClassFilter : defaultClass,
        assignment_type: 'homework',
        due_date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
        max_marks: 20,
        instructions: '',
        description: '',
      });
      setShowCreateAssignment(true);
    }
  }, [openCreateSignal, defaultSubject, defaultClass, assignmentClassFilter]);

  // Grade Submissions Modal
  const [evaluatingAssignment, setEvaluatingAssignment] = useState<any | null>(null);
  const [gradingStudents, setGradingStudents] = useState<any[]>([]);
  const [gradingLoading, setGradingLoading] = useState(false);
  const [studentScores, setStudentScores] = useState<Record<string, { marks: number | ''; remarks: string; submitted: boolean }>>({});
  const [savingGrades, setSavingGrades] = useState(false);

  // Fetch assignments from database
  const fetchAssignments = async () => {
    try {
      setAssignmentsLoading(true);
      const params = new URLSearchParams();
      if (teacher?.id) params.append('teacher_id', teacher.id);
      if (assignmentClassFilter !== 'all') params.append('class_target', assignmentClassFilter);
      if (assignmentStatusFilter !== 'all') params.append('status', assignmentStatusFilter);
      if (assignmentSearchQuery) params.append('search', assignmentSearchQuery);

      const res = await fetch(`/api/teacher/assignments?${params.toString()}`);
      const d = await res.json();
      if (d.success) {
        setAssignmentsList(d.assignments || []);
        if (d.summary) setAssignmentsSummary(d.summary);
      }
    } catch (err) {
      console.error('Failed to load assignments:', err);
    } finally {
      setAssignmentsLoading(false);
    }
  };

  const fetchAssignmentsRef = React.useRef(fetchAssignments);
  fetchAssignmentsRef.current = fetchAssignments;

  useEffect(() => {
    fetchAssignmentsRef.current();
  }, [teacher?.id, assignmentClassFilter, assignmentStatusFilter, assignmentSearchQuery]);
  const openAttachment = async (key: string) => {
    const win = window.open('', '_blank');
    try {
      const signed = await getDownloadUrl(key);
      if (win) {
        win.opener = null;
        win.location.href = signed;
      } else {
        window.location.href = signed;
      }
    } catch {
      win?.close();
      setAssignmentError('Could not open this file. Storage may not be configured in this environment.');
    }
  };

  // Create Assignment via API
  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignmentForm.title.trim()) return;

    try {
      setAssignmentCreating(true);
      const targetClass =
        assignmentForm.class_target ||
        (assignmentClassFilter !== 'all' ? assignmentClassFilter : defaultClass);
      if (!targetClass) {
        setAssignmentError('Please select a target class.');
        setAssignmentCreating(false);
        return;
      }

      const attachments: { key: string; name: string; size: number; type: string }[] = [];
      try {
        for (let i = 0; i < assignmentFiles.length; i++) {
          const up = await uploadToR2(assignmentFiles[i], 'assignments', (pct) =>
            setAssignmentUploadPct(Math.round(((i + pct / 100) / assignmentFiles.length) * 100))
          );
          attachments.push({ key: up.key, name: up.filename, size: up.size, type: up.contentType });
        }
      } catch (uploadErr) {
        setAssignmentError(
          uploadErr instanceof StorageError ? uploadErr.message : 'File upload failed. Please try again.'
        );
        setAssignmentCreating(false);
        return;
      }

      const res = await fetch('/api/teacher/assignments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teacher_id: teacher?.id,
          title: assignmentForm.title,
          description: assignmentForm.description || assignmentForm.instructions,
          class_target: targetClass,
          subject: assignmentForm.subject || defaultSubject || 'General',
          assignment_type: assignmentForm.assignment_type || 'homework',
          due_date: assignmentForm.due_date,
          max_marks: assignmentForm.max_marks || 20,
          instructions: assignmentForm.instructions || '',
          attachments,          
        }),
      });

      const resData = await res.json();
      if (resData.success) {
        setAssignmentCreated(true);
        setTimeout(() => {
          setAssignmentCreated(false);
          setShowCreateAssignment(false);
          setAssignmentFiles([]);
          setAssignmentUploadPct(0);          
          setAssignmentForm({
            title: '',
            subject: defaultSubject,
            class_target: assignmentClassFilter !== 'all' ? assignmentClassFilter : defaultClass,
            assignment_type: 'homework',
            due_date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
            max_marks: 20,
            instructions: '',
            description: '',
          });
        }, 1200);
        fetchAssignments();
      } else {
        setAssignmentError(resData.error || 'Failed to publish assignment');
      }
    } catch (err) {
      console.error(err);
      setAssignmentError('Error creating assignment');
    } finally {
      setAssignmentCreating(false);
    }
  };

  // Open Grade Modal
  const handleOpenGradeModal = async (asg: any) => {
    try {
      setEvaluatingAssignment(asg);
      setGradingLoading(true);
      const res = await fetch(`/api/teacher/assignments/${asg.id}`);
      const d = await res.json();
      if (d.success) {
        setGradingStudents(d.students || []);
        const scores: Record<string, { marks: number | ''; remarks: string; submitted: boolean }> = {};
        const existingSubmissions = Array.isArray(asg.submissions) ? asg.submissions : [];
        (d.students || []).forEach((s: any) => {
          const prev = existingSubmissions.find((sub: any) => sub.student_id === s.id);
          scores[s.id] = {
            marks: prev && prev.marks != null ? Number(prev.marks) : '',
            remarks: prev?.remarks ?? '',
            submitted: prev ? Boolean(prev.submitted) : false,
          };
        });
        setStudentScores(scores);
      }
    } catch (err) {
      console.error('Error fetching assignment submissions:', err);
    } finally {
      setGradingLoading(false);
    }
  };

  // Save Grades
  const handleSaveGrades = async () => {
    if (!evaluatingAssignment) return;
    try {
      setSavingGrades(true);
      const submissionsArray = gradingStudents.map((s: any) => ({
        student_id: s.id,
        student_name: s.full_name,
        roll_number: s.roll_number,
        marks: studentScores[s.id]?.marks === '' || studentScores[s.id]?.marks == null ? 0 : Number(studentScores[s.id].marks),
        remarks: studentScores[s.id]?.remarks ?? '',
        submitted: studentScores[s.id]?.submitted ?? false,
        evaluated_at: new Date().toISOString(),
      }));

      const submittedCount = submissionsArray.filter((s) => s.submitted).length;

      const res = await fetch(`/api/teacher/assignments/${evaluatingAssignment.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          evaluated_count: submissionsArray.length,
          total_submissions: submittedCount,
          submissions: submissionsArray,
          status: 'graded',
        }),
      });

      const d = await res.json();
      if (d.success) {
        setAssignmentError(null);
        setEvaluatingAssignment(null);
        fetchAssignments();
      } else {
        setAssignmentError(d.error || 'Failed to save grades');
      }
    } catch (err) {
      console.error('Error saving grades:', err);
      setAssignmentError('Failed to save grades');
    } finally {
      setSavingGrades(false);
    }
  };

  // Delete Assignment
  const handleDeleteAssignment = async (asg: any) => {
    if (!confirm(`Are you sure you want to delete assignment "${asg.title}"?`)) return;
    try {
      const res = await fetch(`/api/teacher/assignments/${asg.id}`, {
        method: 'DELETE',
      });
      const d = await res.json();
      if (d.success) {
        fetchAssignments();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Export CSV
  const handleExportCSV = () => {
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      ['Title,Class,Subject,Due Date,Submissions,Status']
        .concat(
          assignmentsList.map(
            (a) =>
              `"${a.title}","${a.class_target}","${a.subject}","${a.due_date}","${a.total_submissions}/${a.total_students}","${a.status}"`
          )
        )
        .join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `assignments_${teacher?.full_name?.replace(/\s+/g, '_') || 'roster'}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-4">
      {assignmentError && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{assignmentError}</span>
          </div>
          <button type="button" onClick={() => setAssignmentError(null)} className="text-rose-500 hover:text-rose-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {/* Controls Bar */}
      <div className="flex items-center justify-between gap-4 pb-2 border-b border-slate-200/80">
        <span className="px-2.5 py-0.5 text-[10px] font-bold bg-emerald-50 text-emerald-700 rounded-full border border-emerald-200">
          Academic Term Active
        </span>
        <div className="flex items-center gap-2">
          <button
            onClick={handleExportCSV}
            className="px-3 py-1.5 bg-white border border-slate-200/90 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold shadow-2xs flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Export</span>
          </button>
          <button
            onClick={() => {
              setAssignmentForm({
                title: '',
                subject: defaultSubject,
                class_target: assignmentClassFilter !== 'all' ? assignmentClassFilter : defaultClass,
                assignment_type: 'homework',
                due_date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
                max_marks: 20,
                instructions: '',
                description: '',
              });
              setShowCreateAssignment(true);
            }}
            className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Assignment</span>
          </button>
        </div>
      </div>

      {/* 2. Top Summary Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
          <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
            Active Assignments
          </span>
          <div className="text-xl font-bold text-slate-900 mt-1">
            {assignmentsSummary.activeCount}
          </div>
          <span className="text-[10px] text-slate-500 block mt-0.5">
            Curriculum tasks underway
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
          <span className="text-[10px] uppercase font-bold text-emerald-600 tracking-wider block">
            Submission Rate
          </span>
          <div className="text-xl font-bold text-emerald-950 mt-1">
            {assignmentsSummary.submissionRate}%
          </div>
          <span className="text-[10px] text-emerald-700 block mt-0.5">
            {assignmentsSummary.totalSubmissions} of {assignmentsSummary.totalStudents} submitted
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
          <span className="text-[10px] uppercase font-bold text-indigo-500 tracking-wider block">
            Pending Evaluation
          </span>
          <div className="text-xl font-bold text-indigo-950 mt-1">
            {assignmentsSummary.pendingEvaluationCount}
          </div>
          <span className="text-[10px] text-indigo-600 block mt-0.5">
            Awaiting teacher grading
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
          <span className="text-[10px] uppercase font-bold text-amber-600 tracking-wider block">
            Concerned Class Directory
          </span>
          <div className="text-base font-bold text-slate-900 mt-1 truncate">
            {assignmentClassFilter === 'all'
              ? `${classes.length} Classes Assigned`
              : assignmentClassFilter}
          </div>
          <span className="text-[10px] text-slate-500 block mt-0.5 truncate">
            {assignmentClassFilter === 'all'
              ? 'Displaying all sections'
              : 'Filtered class coursework'}
          </span>
        </div>
      </div>

      {/* 3. Filter, Search & Class Directory Dropdown */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200/80 shadow-2xs">
        {/* Search */}
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={assignmentSearchQuery}
            onChange={(e) => setAssignmentSearchQuery(e.target.value)}
            placeholder="Filter assignments by topic, chapter, or instructions..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-slate-800 placeholder:text-slate-400"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Concerned Class Directory Dropdown */}
          <select
            value={assignmentClassFilter}
            onChange={(e) => setAssignmentClassFilter(e.target.value)}
            className="px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          >
            <option value="all">All Assigned Classes ({classes.length})</option>
            {classes.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name} ({c.studentCount} Students)
              </option>
            ))}
          </select>

          {/* Status Pills */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200/60 text-xs">
            <button
              onClick={() => setAssignmentStatusFilter('all')}
              className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
                assignmentStatusFilter === 'all'
                  ? 'bg-white text-slate-900 shadow-2xs font-bold'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              All Tasks
            </button>
            <button
              onClick={() => setAssignmentStatusFilter('active')}
              className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
                assignmentStatusFilter === 'active'
                  ? 'bg-white text-emerald-700 shadow-2xs font-bold'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Active
            </button>
            <button
              onClick={() => setAssignmentStatusFilter('due_this_week')}
              className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
                assignmentStatusFilter === 'due_this_week'
                  ? 'bg-white text-amber-700 shadow-2xs font-bold'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Due This Week
            </button>
            <button
              onClick={() => setAssignmentStatusFilter('graded')}
              className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
                assignmentStatusFilter === 'graded'
                  ? 'bg-white text-indigo-700 shadow-2xs font-bold'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Graded
            </button>
          </div>
        </div>
      </div>

      {/* 4. Assignments Directory Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs">
        {assignmentsLoading ? (
          <div className="h-64 flex flex-col items-center justify-center text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin text-emerald-600 mb-2" />
            <p className="text-xs font-medium">Synchronizing assignments from database...</p>
          </div>
        ) : assignmentsList.length === 0 ? (
          <div className="h-64 flex flex-col items-center justify-center text-center p-8">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 mb-3">
              <FileEdit className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">
              No assignments published for this filter
            </h3>
            <p className="text-xs text-slate-500 mt-1 mb-4 max-w-sm">
              {assignmentClassFilter !== 'all'
                ? `No coursework has been posted for ${assignmentClassFilter} yet.`
                : 'You have no homework or assignments matching your search criteria.'}
            </p>
            <button
              onClick={() => {
                setAssignmentForm({
                  title: '',
                  subject: defaultSubject,
                  class_target: assignmentClassFilter !== 'all' ? assignmentClassFilter : defaultClass,
                  assignment_type: 'homework',
                  due_date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
                  max_marks: 20,
                  instructions: '',
                  description: '',
                });
                setShowCreateAssignment(true);
              }}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl transition-colors flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create First Assignment</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="px-4 py-3">Assignment Topic</th>
                  <th className="px-4 py-3">Class</th>
                  <th className="px-4 py-3">Subject & Teacher</th>
                  <th className="px-4 py-3">Assigned Date</th>
                  <th className="px-4 py-3">Due Date</th>
                  <th className="px-4 py-3">Submissions</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Evaluation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {assignmentsList.map((asg) => {
                  const totalStu = Number(asg.total_students || 1);
                  const totalSubs = Number(asg.total_submissions || 0);
                  const rate = Math.round((totalSubs / totalStu) * 100);
                  const isGraded = asg.status === 'graded' || (Number(asg.evaluated_count || 0) >= totalSubs && totalSubs > 0);

                  const formattedAssigned = asg.assigned_date
                    ? new Date(asg.assigned_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
                    : 'Recent';

                  const formattedDue = asg.due_date
                    ? new Date(asg.due_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
                    : 'Upcoming';

                  return (
                    <tr key={asg.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Topic & Description */}
                      <td className="px-4 py-3 max-w-[280px]">
                        <div className="font-bold text-slate-900 leading-snug">
                          {asg.title}
                        </div>
                        {asg.description && (
                          <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                            {asg.description}
                          </p>
                        )}
                        {Array.isArray(asg.attachments) && asg.attachments.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-1">
                            {asg.attachments.map((att: any, i: number) =>
                              att?.key ? (
                                <button
                                  key={`${att.key}-${i}`}
                                  type="button"
                                  onClick={() => openAttachment(att.key)}
                                  className="text-[10px] font-semibold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded hover:underline cursor-pointer"
                                >
                                  {att.name || 'Attachment'}
                                </button>
                              ) : null
                            )}
                          </div>
                        )}                        
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-[9px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                            Max: {asg.max_marks || 20} marks
                          </span>
                          <span className="text-[9px] font-semibold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded uppercase">
                            {asg.assignment_type || 'Homework'}
                          </span>
                        </div>
                      </td>

                      {/* Class */}
                      <td className="px-4 py-3">
                        <span className="inline-flex font-semibold text-xs px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200">
                          {asg.class_target}
                        </span>
                      </td>

                      {/* Subject & Teacher */}
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-800">
                          {asg.subject}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Teacher: {asg.teacher_name}
                        </div>
                      </td>

                      {/* Assigned Date */}
                      <td className="px-4 py-3 text-slate-600 font-mono text-[11px]">
                        {formattedAssigned}
                      </td>

                      {/* Due Date */}
                      <td className="px-4 py-3">
                        <span className="font-mono text-[11px] text-slate-700 block">
                          {formattedDue}
                        </span>
                      </td>

                      {/* Submissions */}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-16 bg-slate-100 rounded-full h-1.5 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${rate === 100 ? 'bg-emerald-500' : 'bg-indigo-500'}`}
                              style={{ width: `${Math.min(rate, 100)}%` }}
                            />
                          </div>
                          <span className="text-[11px] font-bold font-mono text-slate-700">
                            {totalSubs}/{totalStu}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400 block mt-0.5">
                          {rate}% submitted
                        </span>
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isGraded
                              ? 'bg-indigo-100 text-indigo-800'
                              : asg.status === 'active'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-current" />
                          <span>{isGraded ? 'Graded' : 'Active'}</span>
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleOpenGradeModal(asg)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                              isGraded
                                ? 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                            }`}
                          >
                            {isGraded ? 'Review Grades' : 'Grade Submissions'}
                          </button>
                          <button
                            onClick={() => handleDeleteAssignment(asg)}
                            title="Delete Assignment"
                            className="p-1 text-slate-400 hover:text-rose-600 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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

      {/* 5. Create Assignment Modal */}
      {showCreateAssignment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold tracking-tight">
                  Publish Homework & Course Assignment
                </h3>
                <p className="text-[11px] text-slate-400">
                  Assign chapter exercises and problem sets to your designated class directory.
                </p>
              </div>
              <button
                onClick={() => setShowCreateAssignment(false)}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateAssignment} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Assignment Title / Topic *
                </label>
                <input
                  required
                  type="text"
                  value={assignmentForm.title}
                  onChange={(e) => setAssignmentForm({ ...assignmentForm, title: e.target.value })}
                  placeholder="Chapter 4: Quadratic Equations - Exercise 4.2"
                  className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 text-slate-800 font-medium"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Concerned Target Class *
                  </label>
                  <select
                    value={assignmentForm.class_target || classes[0]?.name}
                    onChange={(e) => setAssignmentForm({ ...assignmentForm, class_target: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name} ({c.studentCount} Students)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Subject *
                  </label>
                  <input
                    type="text"
                    required
                    value={assignmentForm.subject}
                    onChange={(e) => setAssignmentForm({ ...assignmentForm, subject: e.target.value })}
                    placeholder="Subject name"
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Assignment Type
                  </label>
                  <select
                    value={assignmentForm.assignment_type}
                    onChange={(e) => setAssignmentForm({ ...assignmentForm, assignment_type: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium"
                  >
                    <option value="homework">Homework</option>
                    <option value="problem_set">Problem Set</option>
                    <option value="project">Project Work</option>
                    <option value="lab_report">Lab Report</option>
                    <option value="quiz">Weekly Quiz</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Submission Due Date *
                  </label>
                  <input
                    required
                    type="date"
                    value={assignmentForm.due_date}
                    onChange={(e) => setAssignmentForm({ ...assignmentForm, due_date: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Max Marks
                  </label>
                  <input
                    type="number"
                    min="5"
                    max="100"
                    value={assignmentForm.max_marks}
                    onChange={(e) => setAssignmentForm({ ...assignmentForm, max_marks: parseInt(e.target.value, 10) || 20 })}
                    className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Description & Learning Objectives
                </label>
                <textarea
                  rows={2}
                  value={assignmentForm.description}
                  onChange={(e) => setAssignmentForm({ ...assignmentForm, description: e.target.value })}
                  placeholder="Provide chapter context, problem questions, or key theorems covered..."
                  className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 resize-none font-normal"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Submission Instructions for Students
                </label>
                <input
                  type="text"
                  value={assignmentForm.instructions}
                  onChange={(e) => setAssignmentForm({ ...assignmentForm, instructions: e.target.value })}
                  placeholder="Submit handwritten notebook solutions before morning roll call."
                  className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-normal"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Attachments (optional)</label>
                <input
                  ref={assignmentFileRef}
                  type="file"
                  multiple
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.csv,.xls,.xlsx,.docx,.pptx,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const picked = Array.from(e.target.files || []);
                    e.target.value = '';
                    setAssignmentFiles((prev) => [...prev, ...picked].slice(0, 5));
                  }}
                />
                <button
                  type="button"
                  onClick={() => assignmentFileRef.current?.click()}
                  className="w-full px-3 py-2 border border-dashed border-slate-300 rounded-lg text-slate-600 hover:bg-slate-50 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Add files (up to 5, 10 MB each)</span>
                </button>
                {assignmentFiles.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {assignmentFiles.map((f, i) => (
                      <li
                        key={`${f.name}-${i}`}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-700"
                      >
                        <span className="truncate">{f.name}</span>
                        <button
                          type="button"
                          onClick={() => setAssignmentFiles((prev) => prev.filter((_, idx) => idx !== i))}
                          className="text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {assignmentCreating && assignmentFiles.length > 0 && (
                  <p className="text-[10px] text-slate-500 mt-1">Uploading {assignmentUploadPct}%</p>
                )}
              </div>

              {assignmentError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{assignmentError}</span>
                  </div>
                  <button type="button" onClick={() => setAssignmentError(null)} className="text-rose-500 hover:text-rose-800">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setAssignmentError(null);
                    setShowCreateAssignment(false);
                  }}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={assignmentCreating}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold shadow-xs flex items-center gap-2"
                >
                  {assignmentCreating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{assignmentCreated ? 'Published!' : 'Publish to Class Directory'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. Grade Submissions Modal */}
      {evaluatingAssignment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-2xl w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold tracking-tight">
                  Grade Submissions: {evaluatingAssignment.title}
                </h3>
                <p className="text-[11px] text-slate-400">
                  {evaluatingAssignment.class_target} • Max Marks: {evaluatingAssignment.max_marks || 20}
                </p>
              </div>
              <button
                onClick={() => setEvaluatingAssignment(null)}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto text-xs">
              {gradingLoading ? (
                <div className="h-48 flex flex-col items-center justify-center text-slate-400">
                  <Loader2 className="w-6 h-6 animate-spin text-emerald-600 mb-2" />
                  <p className="text-xs font-medium">Loading enrolled class roster...</p>
                </div>
              ) : gradingStudents.length === 0 ? (
                <div className="h-32 flex items-center justify-center text-slate-400">
                  No students found enrolled in this class.
                </div>
              ) : (
                <div className="border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100">
                  <div className="bg-slate-50 px-3.5 py-2 font-semibold text-slate-600 grid grid-cols-12 gap-2 text-[11px]">
                    <span className="col-span-1">Roll</span>
                    <span className="col-span-4">Student Name</span>
                    <span className="col-span-2 text-center">Submitted</span>
                    <span className="col-span-2 text-center">Marks (/{evaluatingAssignment.max_marks || 20})</span>
                    <span className="col-span-3">Remarks / Feedback</span>
                  </div>

                  {gradingStudents.map((s) => {
                    const entry = studentScores[s.id] || { marks: '' as const, remarks: '', submitted: false };

                    return (
                      <div key={s.id} className="px-3.5 py-2.5 grid grid-cols-12 gap-2 items-center hover:bg-slate-50/50">
                        <span className="col-span-1 font-mono font-bold text-slate-500">
                          #{s.roll_number || '—'}
                        </span>
                        <div className="col-span-4 font-semibold text-slate-900 truncate">
                          {s.full_name}
                          <span className="block text-[10px] text-slate-400 font-normal">
                            {s.student_code}
                          </span>
                        </div>
                        <div className="col-span-2 text-center">
                          <input
                            type="checkbox"
                            checked={entry.submitted}
                            onChange={(e) => {
                              setStudentScores({
                                ...studentScores,
                                [s.id]: { ...entry, submitted: e.target.checked },
                              });
                            }}
                            className="rounded text-emerald-600 focus:ring-emerald-500"
                          />
                        </div>
                        <div className="col-span-2 text-center">
                          <input
                            type="number"
                            min="0"
                            max={evaluatingAssignment.max_marks || 20}
                            value={entry.marks}
                            placeholder="—"
                            onChange={(e) => {
                              const raw = e.target.value;
                              setStudentScores({
                                ...studentScores,
                                [s.id]: { ...entry, marks: raw === '' ? '' : (parseInt(raw, 10) || 0) },
                              });
                            }}
                            className="w-16 px-2 py-1 text-center bg-slate-50 border border-slate-200 rounded-lg font-bold text-slate-800"
                          />
                        </div>
                        <div className="col-span-3">
                          <input
                            type="text"
                            value={entry.remarks}
                            onChange={(e) => {
                              setStudentScores({
                                ...studentScores,
                                [s.id]: { ...entry, remarks: e.target.value },
                              });
                            }}
                            placeholder="Add remarks..."
                            className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 text-[11px]"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <span className="text-[11px] text-slate-500">
                  Grading {gradingStudents.length} candidates for {evaluatingAssignment.class_target}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEvaluatingAssignment(null)}
                    className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveGrades}
                    disabled={savingGrades || gradingStudents.length === 0}
                    className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold shadow-xs flex items-center gap-2"
                  >
                    {savingGrades && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Save & Finalize Evaluation</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
