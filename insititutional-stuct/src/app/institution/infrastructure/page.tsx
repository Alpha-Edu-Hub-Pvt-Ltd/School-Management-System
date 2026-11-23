'use client';

import React, { useState, useEffect } from 'react';
import {
  Building2,
  Plus,
  Search,
  Filter,
  Grid,
  List,
  CheckCircle2,
  AlertCircle,
  Monitor,
  FlaskConical,
  BookOpen,
  Library,
  Briefcase,
  Award,
  Layers,
  Sparkles,
  Edit2,
  Trash2,
  X,
  Loader2,
  RefreshCw,
  Users,
  Eye,
  SlidersHorizontal,
  Shield,
  HelpCircle,
  Tv,
  Wind,
  Video,
  Accessibility,
} from 'lucide-react';
import { InfrastructureSpace, InfrastructureSummary, SpaceType } from '@/types';
import { useInstitution } from '@/context/InstitutionContext';
import { getClientNavCache, setClientNavCache, hasClientNavCache, invalidateClientNavCache } from '@/lib/client-cache';

export default function InfrastructurePage() {
  const { institution } = useInstitution();
  const [spaces, setSpaces] = useState<InfrastructureSpace[]>([]);
  const [summary, setSummary] = useState<InfrastructureSummary>({
    totalSpaces: 0,
    totalRegularCapacity: 0,
    totalExamCapacity: 0,
    classroomCount: 0,
    labCount: 0,
    staffWorkstationsCount: 0,
    smartSpacesCount: 0,
  });
  const [distinctBlocks, setDistinctBlocks] = useState<string[]>([]);
  const [distinctFloors, setDistinctFloors] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [selectedBlock, setSelectedBlock] = useState<string>('all');
  const [selectedFloor, setSelectedFloor] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'table' | 'exam'>('grid');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSpace, setEditingSpace] = useState<InfrastructureSpace | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [scaffolding, setScaffolding] = useState(false);

  // Form State
  const initialFormState = {
    room_number: '',
    name: '',
    space_type: 'classroom' as SpaceType,
    building_block: 'Academic Block A',
    floor_number: 'Ground Floor',
    assigned_grade: '',
    assigned_section: '',
    standard_capacity: 40,
    exam_capacity: 20,
    exam_rows: 5,
    exam_columns: 4,
    has_smartboard: false,
    has_projector: false,
    has_air_conditioning: false,
    has_lab_stations: false,
    lab_workstation_count: 0,
    is_wheelchair_accessible: true,
    has_cctv_surveillance: false,
    staff_workstations_count: 0,
    nearest_restroom_distance_m: 20,
    status: 'operational' as 'operational' | 'under_maintenance' | 'reserved_for_exams' | 'decommissioned',
    notes: '',
  };

  const [formData, setFormData] = useState(initialFormState);

  const cacheKey = `infra_${institution?.id || 'default'}_${searchQuery}_${selectedType}_${selectedBlock}_${selectedFloor}`;

  // Fetch Infrastructure Data from Supabase
  const fetchInfrastructure = async (force = false) => {
    try {
      if (!force && hasClientNavCache(cacheKey)) {
        const cached = getClientNavCache<any>(cacheKey);
        if (cached) {
          setSpaces(cached.spaces || []);
          if (cached.summary) setSummary(cached.summary);
          if (cached.distinctBlocks) setDistinctBlocks(cached.distinctBlocks);
          if (cached.distinctFloors) setDistinctFloors(cached.distinctFloors);
          setLoading(false);
          return;
        }
      }
      setLoading(true);
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (selectedType !== 'all') params.append('space_type', selectedType);
      if (selectedBlock !== 'all') params.append('block', selectedBlock);
      if (selectedFloor !== 'all') params.append('floor', selectedFloor);

      const res = await fetch(`/api/institution/infrastructure?${params.toString()}`);
      const data = await res.json();
      if (data.success) {
        setClientNavCache(cacheKey, data);
        setSpaces(data.spaces || []);
        if (data.summary) setSummary(data.summary);
        if (data.distinctBlocks) setDistinctBlocks(data.distinctBlocks);
        if (data.distinctFloors) setDistinctFloors(data.distinctFloors);
      }
    } catch (err) {
      console.error('Failed to load infrastructure spaces:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (hasClientNavCache(cacheKey)) {
      const cached = getClientNavCache<any>(cacheKey);
      if (cached) {
        setSpaces(cached.spaces || []);
        if (cached.summary) setSummary(cached.summary);
        if (cached.distinctBlocks) setDistinctBlocks(cached.distinctBlocks);
        if (cached.distinctFloors) setDistinctFloors(cached.distinctFloors);
        setLoading(false);
        return;
      }
    }
    fetchInfrastructure();

    const handleDataChanged = () => {
      invalidateClientNavCache('infra_');
      fetchInfrastructure(true);
    };
    window.addEventListener('platform-data-changed', handleDataChanged);
    return () => window.removeEventListener('platform-data-changed', handleDataChanged);
  }, [institution?.id, searchQuery, selectedType, selectedBlock, selectedFloor]);

  // Open Add Modal
  const handleOpenAddModal = () => {
    setEditingSpace(null);
    setFormData(initialFormState);
    setIsModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEditModal = (space: InfrastructureSpace) => {
    setEditingSpace(space);
    setFormData({
      room_number: space.room_number,
      name: space.name,
      space_type: space.space_type,
      building_block: space.building_block,
      floor_number: space.floor_number,
      assigned_grade: space.assigned_grade || '',
      assigned_section: space.assigned_section || '',
      standard_capacity: space.standard_capacity,
      exam_capacity: space.exam_capacity,
      exam_rows: space.exam_rows,
      exam_columns: space.exam_columns,
      has_smartboard: space.has_smartboard,
      has_projector: space.has_projector,
      has_air_conditioning: space.has_air_conditioning,
      has_lab_stations: space.has_lab_stations,
      lab_workstation_count: space.lab_workstation_count,
      is_wheelchair_accessible: space.is_wheelchair_accessible,
      has_cctv_surveillance: space.has_cctv_surveillance,
      staff_workstations_count: space.staff_workstations_count,
      nearest_restroom_distance_m: space.nearest_restroom_distance_m || 20,
      status: space.status,
      notes: space.notes || '',
    });
    setIsModalOpen(true);
  };

  // Submit Add or Edit
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.room_number.trim() || !formData.name.trim()) return;

    try {
      setSubmitting(true);
      const url = editingSpace
        ? `/api/institution/infrastructure/${editingSpace.id}`
        : `/api/institution/infrastructure`;
      const method = editingSpace ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      const data = await res.json();
      if (data.success) {
        setIsModalOpen(false);
        fetchInfrastructure();
        window.dispatchEvent(new CustomEvent('platform-data-changed'));
      } else {
        alert(data.error || 'Failed to save space');
      }
    } catch (err: any) {
      alert('Error saving space: ' + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Delete Space
  const handleDelete = async (space: InfrastructureSpace) => {
    if (!confirm(`Are you sure you want to remove space "${space.room_number} - ${space.name}"?`)) {
      return;
    }

    try {
      const res = await fetch(`/api/institution/infrastructure/${space.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (data.success) {
        fetchInfrastructure();
        window.dispatchEvent(new CustomEvent('platform-data-changed'));
      }
    } catch (err) {
      console.error('Failed to delete space:', err);
    }
  };

  // 1-Click Template Scaffold
  const handleScaffoldTemplate = async () => {
    if (!confirm('Provision standard campus layout into Supabase? This will add standard academic classrooms, STEM labs, staff rooms, and exam hall.')) {
      return;
    }

    try {
      setScaffolding(true);
      const res = await fetch('/api/institution/infrastructure/scaffold', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        fetchInfrastructure();
        window.dispatchEvent(new CustomEvent('platform-data-changed'));
      } else {
        alert(data.error || 'Scaffolding failed');
      }
    } catch (err: any) {
      alert('Scaffold error: ' + err.message);
    } finally {
      setScaffolding(false);
    }
  };

  // Helper for Space Type Badges & Icons
  const getSpaceTypeMeta = (type: SpaceType) => {
    switch (type) {
      case 'classroom':
        return { label: 'Classroom', icon: BookOpen, color: 'text-indigo-600 bg-indigo-50 border-indigo-200' };
      case 'science_lab':
        return { label: 'Science Lab', icon: FlaskConical, color: 'text-emerald-600 bg-emerald-50 border-emerald-200' };
      case 'computer_lab':
        return { label: 'Computer Lab', icon: Monitor, color: 'text-sky-600 bg-sky-50 border-sky-200' };
      case 'library':
        return { label: 'Library', icon: Library, color: 'text-amber-600 bg-amber-50 border-amber-200' };
      case 'staff_room':
        return { label: 'Staff Lounge', icon: Briefcase, color: 'text-purple-600 bg-purple-50 border-purple-200' };
      case 'exam_hall':
        return { label: 'Examination Hall', icon: Award, color: 'text-rose-600 bg-rose-50 border-rose-200' };
      case 'restroom':
        return { label: 'Restroom', icon: Sparkles, color: 'text-slate-600 bg-slate-100 border-slate-200' };
      default:
        return { label: 'Facility', icon: Building2, color: 'text-slate-600 bg-slate-50 border-slate-200' };
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs text-slate-400 font-medium tracking-wide">
            Campus Physical Architecture
          </span>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
            Campus Infrastructure & Facilities
          </h1>
          <p className="text-xs text-slate-500 font-normal mt-0.5">
            Zoning directory, seating capacities, equipment readiness, and examination flow layouts for {institution?.name || 'your institution'}.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {spaces.length === 0 && (
            <button
              onClick={handleScaffoldTemplate}
              disabled={scaffolding}
              className="px-3.5 py-2 bg-white border border-indigo-200 text-indigo-600 hover:bg-indigo-50/80 rounded-xl text-xs font-semibold shadow-2xs transition-all flex items-center gap-2"
            >
              {scaffolding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-indigo-500" />}
              <span>Scaffold Standard Campus</span>
            </button>
          )}

          <button
            onClick={() => fetchInfrastructure()}
            title="Refresh database records"
            className="p-2 bg-white border border-slate-200/90 rounded-xl text-slate-500 hover:text-indigo-600 hover:bg-slate-50 shadow-2xs transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-indigo-600' : ''}`} />
          </button>

          <button
            onClick={handleOpenAddModal}
            className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-semibold shadow-xs hover:bg-indigo-700 transition-colors flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Space</span>
          </button>
        </div>
      </div>

      {/* 2. Top Summary Metrics Banner */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs">
          <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
            Total Spaces
          </span>
          <div className="text-xl font-bold text-slate-900 mt-1">
            {summary.totalSpaces}
          </div>
          <span className="text-[10px] text-slate-500 block mt-0.5">
            {distinctBlocks.length || 0} Block{distinctBlocks.length === 1 ? '' : 's'} registered
          </span>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs">
          <span className="text-[10px] uppercase font-bold text-indigo-500 tracking-wider block">
            Regular Seating
          </span>
          <div className="text-xl font-bold text-indigo-950 mt-1">
            {summary.totalRegularCapacity.toLocaleString('en-IN')}
          </div>
          <span className="text-[10px] text-indigo-600 block mt-0.5">
            Standard classroom desks
          </span>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs">
          <span className="text-[10px] uppercase font-bold text-emerald-600 tracking-wider block">
            Exam Capacity
          </span>
          <div className="text-xl font-bold text-emerald-950 mt-1">
            {summary.totalExamCapacity.toLocaleString('en-IN')}
          </div>
          <span className="text-[10px] text-emerald-700 block mt-0.5">
            Alternate spaced benches
          </span>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs">
          <span className="text-[10px] uppercase font-bold text-sky-600 tracking-wider block">
            Laboratories
          </span>
          <div className="text-xl font-bold text-sky-950 mt-1">
            {summary.labCount}
          </div>
          <span className="text-[10px] text-sky-700 block mt-0.5">
            STEM & Computer labs
          </span>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs">
          <span className="text-[10px] uppercase font-bold text-purple-600 tracking-wider block">
            Faculty Desks
          </span>
          <div className="text-xl font-bold text-purple-950 mt-1">
            {summary.staffWorkstationsCount}
          </div>
          <span className="text-[10px] text-purple-700 block mt-0.5">
            Dedicated staff stations
          </span>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs">
          <span className="text-[10px] uppercase font-bold text-amber-600 tracking-wider block">
            Smart Spaces
          </span>
          <div className="text-xl font-bold text-amber-950 mt-1">
            {summary.smartSpacesCount}
          </div>
          <span className="text-[10px] text-amber-700 block mt-0.5">
            Smartboard & projector
          </span>
        </div>
      </div>

      {/* 3. Filters, Search & View Modes */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200/80 shadow-2xs">
        {/* Search */}
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search room number, space name, assigned class, or block..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800 placeholder:text-slate-400 font-normal"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Space Type Filter */}
          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="all">All Space Types</option>
            <option value="classroom">Classrooms</option>
            <option value="science_lab">Science Labs</option>
            <option value="computer_lab">Computer Labs</option>
            <option value="library">Library</option>
            <option value="staff_room">Staff Rooms</option>
            <option value="exam_hall">Exam Halls</option>
            <option value="restroom">Restrooms</option>
          </select>

          {/* Building Block Filter */}
          {distinctBlocks.length > 0 && (
            <select
              value={selectedBlock}
              onChange={(e) => setSelectedBlock(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="all">All Blocks</option>
              {distinctBlocks.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          )}

          {/* Floor Level Filter */}
          {distinctFloors.length > 0 && (
            <select
              value={selectedFloor}
              onChange={(e) => setSelectedFloor(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="all">All Floors</option>
              {distinctFloors.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          )}

          {/* View Mode Toggle Buttons */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200/60">
            <button
              onClick={() => setViewMode('grid')}
              title="Architectural Grid View"
              className={`p-1.5 rounded-lg text-xs font-semibold transition-all ${
                viewMode === 'grid'
                  ? 'bg-white text-indigo-600 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setViewMode('table')}
              title="Enterprise Table View"
              className={`p-1.5 rounded-lg text-xs font-semibold transition-all ${
                viewMode === 'table'
                  ? 'bg-white text-indigo-600 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <List className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setViewMode('exam')}
              title="Examination & Seating Matrix View"
              className={`p-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1 ${
                viewMode === 'exam'
                  ? 'bg-white text-emerald-700 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Award className="w-3.5 h-3.5 text-emerald-600" />
              <span className="text-[11px] hidden sm:inline">Exam Matrix</span>
            </button>
          </div>
        </div>
      </div>

      {/* 4. Main Body: Grid View, Table View, or Exam Matrix View */}
      {loading ? (
        <div className="h-64 flex flex-col items-center justify-center text-slate-400 bg-white rounded-2xl border border-slate-200">
          <Loader2 className="w-7 h-7 animate-spin mb-2 text-indigo-600" />
          <p className="text-xs font-medium">Querying campus infrastructure directory...</p>
        </div>
      ) : spaces.length === 0 && (summary.totalSpaces > 0 || searchQuery || selectedType !== 'all' || selectedBlock !== 'all' || selectedFloor !== 'all') ? (
        /* Search / Filter Empty State */
        <div className="h-64 flex flex-col items-center justify-center text-center p-8 bg-white rounded-3xl border border-slate-200/90 shadow-2xs">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 mb-3">
            <Search className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-bold text-slate-900 tracking-tight">No matching campus spaces found</h3>
          <p className="text-xs text-slate-500 max-w-sm mt-1 mb-4 leading-relaxed">
            No rooms matched your search &ldquo;{searchQuery}&rdquo; or filter parameters. Try clearing the filters to view all configured spaces.
          </p>
          <button
            onClick={() => {
              setSearchQuery('');
              setSelectedType('all');
              setSelectedBlock('all');
              setSelectedFloor('all');
            }}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors"
          >
            Clear Active Filters
          </button>
        </div>
      ) : spaces.length === 0 ? (
        /* Empty State */
        <div className="h-96 flex flex-col items-center justify-center text-center p-8 bg-white rounded-3xl border border-slate-200/90 shadow-2xs">
          <div className="w-14 h-14 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 mb-4">
            <Building2 className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-slate-900 tracking-tight">
            No Infrastructure Configured Yet
          </h3>
          <p className="text-xs text-slate-500 max-w-md mt-1 mb-6 leading-relaxed">
            Begin by adding rooms, classrooms, laboratories, and staff spaces from scratch, or provision a standard campus layout to start scheduling classes and planning examinations.
          </p>
          <div className="flex items-center gap-3">
            <button
              onClick={handleScaffoldTemplate}
              disabled={scaffolding}
              className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors flex items-center gap-1.5 disabled:opacity-50"
            >
              {scaffolding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-indigo-200" />}
              <span>Scaffold Standard Campus</span>
            </button>
            <button
              onClick={handleOpenAddModal}
              className="px-4 py-2.5 bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Space Manually</span>
            </button>
          </div>
        </div>
      ) : viewMode === 'grid' ? (
        /* VIEW 1: Architectural Cards Grid */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {spaces.map((space) => {
            const meta = getSpaceTypeMeta(space.space_type);
            const Icon = meta.icon;

            return (
              <div
                key={space.id}
                className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs hover:shadow-sm hover:border-indigo-300 transition-all flex flex-col justify-between group"
              >
                <div>
                  {/* Card Top: Code & Badges */}
                  <div className="flex items-start justify-between gap-2 mb-2.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-900 border border-slate-200">
                        {space.room_number}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border flex items-center gap-1 ${meta.color}`}
                      >
                        <Icon className="w-2.5 h-2.5" />
                        <span>{meta.label}</span>
                      </span>
                    </div>

                    <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={() => handleOpenEditModal(space)}
                        title="Edit Space"
                        className="p-1 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-slate-50"
                      >
                        <Edit2 className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => handleDelete(space)}
                        title="Delete Space"
                        className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {/* Room Name */}
                  <h3 className="text-sm font-bold text-slate-900 tracking-tight leading-snug">
                    {space.name}
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {space.building_block} • {space.floor_number}
                  </p>

                  {/* Class Linkage (Homeroom) */}
                  {space.assigned_grade && (
                    <div className="mt-2.5 px-2.5 py-1 rounded-lg bg-indigo-50/70 border border-indigo-100/80 text-[10px] font-medium text-indigo-900 flex items-center justify-between">
                      <span>Designated Homeroom:</span>
                      <span className="font-bold">
                        Class {space.assigned_grade} {space.assigned_section ? `(${space.assigned_section})` : ''}
                      </span>
                    </div>
                  )}

                  {/* Seating Metrics */}
                  <div className="mt-3 grid grid-cols-2 gap-2 pt-2.5 border-t border-slate-100">
                    <div className="bg-slate-50 rounded-xl p-2 text-center">
                      <span className="text-[9px] uppercase font-bold text-slate-400 block tracking-wider">
                        Standard Desks
                      </span>
                      <span className="text-sm font-bold text-slate-800 mt-0.5 block">
                        {space.standard_capacity}
                      </span>
                    </div>
                    <div className="bg-emerald-50/60 rounded-xl p-2 text-center border border-emerald-100/60">
                      <span className="text-[9px] uppercase font-bold text-emerald-600 block tracking-wider">
                        Exam Seats
                      </span>
                      <span className="text-sm font-bold text-emerald-950 mt-0.5 block">
                        {space.exam_capacity}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Facilities & Equipment Badges Footer */}
                <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                  {space.has_smartboard && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                      <Tv className="w-2.5 h-2.5 text-indigo-600" />
                      Smartboard
                    </span>
                  )}
                  {space.has_projector && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                      <Monitor className="w-2.5 h-2.5 text-slate-600" />
                      Projector
                    </span>
                  )}
                  {space.has_air_conditioning && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                      <Wind className="w-2.5 h-2.5 text-sky-600" />
                      AC
                    </span>
                  )}
                  {space.has_cctv_surveillance && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                      <Video className="w-2.5 h-2.5 text-rose-600" />
                      CCTV
                    </span>
                  )}
                  {space.staff_workstations_count > 0 && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-100">
                      <Briefcase className="w-2.5 h-2.5" />
                      {space.staff_workstations_count} Faculty Desks
                    </span>
                  )}
                  {space.is_wheelchair_accessible && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600" title="Wheelchair Accessible">
                      <Accessibility className="w-2.5 h-2.5 text-emerald-600" />
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : viewMode === 'table' ? (
        /* VIEW 2: Dense Enterprise Table View */
        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="px-4 py-3">Room / Code</th>
                  <th className="px-4 py-3">Space Name</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Location (Block & Floor)</th>
                  <th className="px-4 py-3">Class Cohort</th>
                  <th className="px-4 py-3 text-center">Regular Cap.</th>
                  <th className="px-4 py-3 text-center">Exam Cap.</th>
                  <th className="px-4 py-3">Equipment</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {spaces.map((space) => {
                  const meta = getSpaceTypeMeta(space.space_type);
                  const Icon = meta.icon;

                  return (
                    <tr key={space.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3 font-mono font-bold text-slate-900">
                        {space.room_number}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-800">
                        {space.name}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${meta.color}`}>
                          <Icon className="w-2.5 h-2.5" />
                          <span>{meta.label}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {space.building_block} • <span className="text-slate-400">{space.floor_number}</span>
                      </td>
                      <td className="px-4 py-3">
                        {space.assigned_grade ? (
                          <span className="font-semibold text-indigo-600">
                            Class {space.assigned_grade} {space.assigned_section ? `(${space.assigned_section})` : ''}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic">Shared / General</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center font-bold text-slate-800">
                        {space.standard_capacity}
                      </td>
                      <td className="px-4 py-3 text-center font-bold text-emerald-700 bg-emerald-50/40">
                        {space.exam_capacity}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1 text-[11px] text-slate-500">
                          {space.has_smartboard && <span title="Smartboard" className="px-1 bg-indigo-50 text-indigo-700 rounded font-semibold text-[9px]">Smart</span>}
                          {space.has_projector && <span title="Projector" className="px-1 bg-slate-100 text-slate-700 rounded font-semibold text-[9px]">Proj</span>}
                          {space.has_air_conditioning && <span title="Air Conditioned" className="px-1 bg-sky-50 text-sky-700 rounded font-semibold text-[9px]">AC</span>}
                          {space.has_cctv_surveillance && <span title="CCTV" className="px-1 bg-rose-50 text-rose-700 rounded font-semibold text-[9px]">CCTV</span>}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => handleOpenEditModal(space)}
                            className="p-1 text-slate-400 hover:text-indigo-600 transition-colors"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(space)}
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
        </div>
      ) : (
        /* VIEW 3: Examination & Seating Matrix View */
        <div className="space-y-4">
          {/* Automated Examination Readiness Matrix Banner */}
          <div className="bg-gradient-to-r from-emerald-50/90 via-emerald-50/60 to-teal-50/90 border border-emerald-200/90 rounded-2xl p-4.5 text-xs text-emerald-950 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-2xs">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-emerald-950 tracking-tight">
                  Automated Examination Readiness Matrix
                </span>
                <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-800 rounded-full border border-emerald-200">
                  Ready for Term Tests
                </span>
              </div>
              <p className="text-emerald-800/90 text-xs leading-relaxed max-w-2xl">
                Displays sanitized alternate-desk seating capacities, complete invigilation bench grids (Rows × Columns), and surveillance coverage for upcoming examination cycles.
              </p>
              {/* Seating Map Legend */}
              <div className="flex flex-wrap items-center gap-3.5 pt-1.5 text-[11px] font-medium text-emerald-900">
                <span className="flex items-center gap-1.5">
                  <span className="w-3.5 h-3 rounded bg-emerald-200 border border-emerald-400 inline-block shadow-2xs" />
                  Active Candidate Desk
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3.5 h-3 rounded bg-slate-100 border border-dashed border-slate-300 inline-block" />
                  Buffer / Empty Spacing
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-4 h-2.5 rounded bg-slate-800 inline-block" />
                  Invigilator Podium
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3.5 bg-white/90 backdrop-blur-xs px-4 py-2.5 rounded-xl border border-emerald-200/90 shadow-2xs self-start md:self-auto shrink-0">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Exam Halls</span>
                <span className="text-base font-extrabold text-slate-900">
                  {spaces.filter((s) => (s.exam_capacity || 0) > 0).length}
                </span>
              </div>
              <div className="w-px h-7 bg-slate-200" />
              <div>
                <span className="text-[10px] uppercase font-bold text-emerald-600 block tracking-wider">Total Exam Slots</span>
                <span className="text-base font-extrabold text-emerald-950">{summary.totalExamCapacity}</span>
              </div>
              <div className="w-px h-7 bg-slate-200" />
              <div>
                <span className="text-[10px] uppercase font-bold text-indigo-500 block tracking-wider">Invigilator Need</span>
                <span className="text-base font-extrabold text-indigo-950">
                  {spaces.filter((s) => (s.exam_capacity || 0) > 0).length} Staff
                </span>
                <span className="text-[9px] text-slate-400 block font-medium">1 per active hall</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {spaces.map((space) => {
              const rows = space.exam_rows && space.exam_rows > 0 ? space.exam_rows : 5;
              const cols = space.exam_columns && space.exam_columns > 0 ? space.exam_columns : 4;
              const totalDesks = rows * cols;
              const activeSeats = Math.min(space.exam_capacity || totalDesks, totalDesks);

              return (
                <div
                  key={space.id}
                  className="bg-white rounded-2xl border border-slate-200/80 p-4.5 shadow-2xs hover:shadow-sm hover:border-emerald-300 transition-all space-y-3.5 flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    {/* Header: Room Number, Name, Surveillance & Quick Edit */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-900 border border-emerald-200">
                          {space.room_number}
                        </span>
                        <div>
                          <h4 className="text-xs font-bold text-slate-900 truncate max-w-[150px]">
                            {space.name}
                          </h4>
                          <span className="text-[10px] text-slate-400 block -mt-0.5">
                            {space.building_block}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 border ${
                            space.has_cctv_surveillance
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-50 text-slate-600 border-slate-200'
                          }`}
                        >
                          {space.has_cctv_surveillance ? (
                            <>
                              <Video className="w-2.5 h-2.5 text-emerald-600" />
                              <span>CCTV Active</span>
                            </>
                          ) : (
                            <>
                              <Eye className="w-2.5 h-2.5 text-slate-400" />
                              <span>Standard Hall</span>
                            </>
                          )}
                        </span>
                        <button
                          onClick={() => handleOpenEditModal(space)}
                          title="Configure Seating & Exam Grid"
                          className="p-1 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-slate-50 transition-colors"
                        >
                          <Edit2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {/* Exam Spacing Comparison Banner */}
                    <div className="bg-slate-50/80 p-2.5 rounded-xl border border-slate-100 flex items-center justify-between text-center">
                      <div>
                        <span className="text-[9px] uppercase font-bold text-slate-400 block tracking-wider">Class Seats</span>
                        <span className="text-sm font-bold text-slate-800">{space.standard_capacity}</span>
                      </div>
                      <span className="text-slate-300 font-bold">→</span>
                      <div className="bg-emerald-100/70 px-2.5 py-1 rounded-lg border border-emerald-200">
                        <span className="text-[9px] uppercase font-bold text-emerald-800 block tracking-wider">Exam Spacing</span>
                        <span className="text-sm font-extrabold text-emerald-950">{space.exam_capacity}</span>
                      </div>
                      <div className="w-px h-6 bg-slate-200" />
                      <div>
                        <span className="text-[9px] uppercase font-bold text-slate-400 block tracking-wider">Bench Grid</span>
                        <span className="text-xs font-bold text-slate-700">
                          {rows}R × {cols}C
                        </span>
                      </div>
                    </div>

                    {/* Bench Grid Simulation Preview */}
                    <div>
                      <div className="flex items-center justify-between text-[10px] mb-1.5">
                        <span className="font-semibold text-slate-600">
                          Seating Layout ({rows} Rows × {cols} Cols):
                        </span>
                        <span className="text-emerald-700 font-bold font-mono text-[10px]">
                          {activeSeats} / {totalDesks} Desks
                        </span>
                      </div>

                      <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200/70 space-y-2">
                        {/* Orientation: Front Teacher Desk & Invigilator Podium */}
                        <div className="w-full py-1 px-2 bg-slate-800 text-slate-200 rounded-md text-[9px] font-bold uppercase tracking-wider text-center flex items-center justify-center gap-1.5 shadow-2xs">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                          Front: Teacher Desk & Invigilator Podium
                        </div>

                        {/* Complete Desks Grid - Exact count rendering every single desk */}
                        <div
                          className="grid gap-1.5"
                          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
                        >
                          {Array.from({ length: totalDesks }).map((_, bi) => {
                            const seatNumber = bi + 1;
                            const isActive = seatNumber <= activeSeats;
                            const rowNum = Math.floor(bi / cols) + 1;
                            const colNum = (bi % cols) + 1;

                            return isActive ? (
                              <div
                                key={bi}
                                title={`Desk #${seatNumber} (Row ${rowNum}, Column ${colNum}) - Active Candidate`}
                                className="h-6 bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 rounded-md text-[10px] font-mono font-bold text-emerald-900 flex items-center justify-center transition-all shadow-2xs cursor-default select-none"
                              >
                                {seatNumber}
                              </div>
                            ) : (
                              <div
                                key={bi}
                                title={`Buffer Spot (Row ${rowNum}, Column ${colNum}) - Alternate Empty Spacing`}
                                className="h-6 bg-slate-100/90 border border-dashed border-slate-300 rounded-md text-[9px] font-mono font-medium text-slate-400 flex items-center justify-center cursor-default select-none"
                              >
                                —
                              </div>
                            );
                          })}
                        </div>

                        {/* Orientation: Rear / Entrance */}
                        <div className="flex items-center justify-between text-[9px] text-slate-400 pt-1 font-medium border-t border-slate-200/50">
                          <span>🚪 Entryway</span>
                          <span>Windows / Natural Light 🪟</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
                    <span className="text-slate-500 font-medium">
                      Invigilation: <span className="font-bold text-slate-800">1 Invigilator Required</span>
                    </span>
                    <span className="font-mono text-[10px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 font-semibold">
                      100% Spaced
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 5. Add / Edit Space Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold tracking-tight">
                  {editingSpace ? 'Edit Campus Space' : 'Provision New Campus Space'}
                </h3>
                <p className="text-[11px] text-slate-400">
                  Configure physical attributes, exam capacities, and equipment.
                </p>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body Form */}
            <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto text-xs">
              {/* Row 1: Code & Name */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Room Code / Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.room_number}
                    onChange={(e) => setFormData({ ...formData, room_number: e.target.value })}
                    placeholder="e.g. 101, LAB-01, LIB-MAIN"
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-slate-800 font-medium"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Space Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g. Senior Physics Lab, Class 10-A"
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-slate-800 font-medium"
                  />
                </div>
              </div>

              {/* Row 2: Type, Block, Floor */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Space Type
                  </label>
                  <select
                    value={formData.space_type}
                    onChange={(e) => setFormData({ ...formData, space_type: e.target.value as SpaceType })}
                    className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 font-medium"
                  >
                    <option value="classroom">Classroom</option>
                    <option value="science_lab">Science Lab</option>
                    <option value="computer_lab">Computer Lab</option>
                    <option value="library">Library</option>
                    <option value="staff_room">Staff Room</option>
                    <option value="exam_hall">Exam Hall</option>
                    <option value="restroom">Restroom</option>
                    <option value="cafeteria">Cafeteria</option>
                    <option value="sports_facility">Sports Facility</option>
                    <option value="auditorium">Auditorium</option>
                    <option value="admin_office">Administrative Office</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Building Block / Wing
                  </label>
                  <input
                    type="text"
                    value={formData.building_block}
                    onChange={(e) => setFormData({ ...formData, building_block: e.target.value })}
                    placeholder="e.g. Academic Block A"
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-slate-800 font-medium"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Floor Level
                  </label>
                  <input
                    type="text"
                    value={formData.floor_number}
                    onChange={(e) => setFormData({ ...formData, floor_number: e.target.value })}
                    placeholder="e.g. Ground Floor, 1st Floor"
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-slate-800 font-medium"
                  />
                </div>
              </div>

              {/* Row 3: Class Cohort Homeroom Linkage */}
              <div className="p-3 bg-indigo-50/50 rounded-xl border border-indigo-100">
                <span className="font-bold text-indigo-900 block mb-2">
                  Designated Homeroom Class (Optional)
                </span>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 block mb-1">
                      Grade / Class
                    </label>
                    <input
                      type="text"
                      value={formData.assigned_grade}
                      onChange={(e) => setFormData({ ...formData, assigned_grade: e.target.value })}
                      placeholder="e.g. 10, 9, 11-Science"
                      className="w-full px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 block mb-1">
                      Section
                    </label>
                    <input
                      type="text"
                      value={formData.assigned_section}
                      onChange={(e) => setFormData({ ...formData, assigned_section: e.target.value })}
                      placeholder="e.g. A, B, C"
                      className="w-full px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-slate-800"
                    />
                  </div>
                </div>
              </div>

              {/* Row 4: Seating & Exam Capacity */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-900 block">
                  Seating Limits & Examination Bench Layout
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="text-[10px] font-semibold text-slate-600 block">Regular Desks</label>
                    <input
                      type="number"
                      value={formData.standard_capacity}
                      onChange={(e) => setFormData({ ...formData, standard_capacity: parseInt(e.target.value, 10) || 0 })}
                      className="w-full px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-slate-800 font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-emerald-700 block">Exam Seats</label>
                    <input
                      type="number"
                      value={formData.exam_capacity}
                      onChange={(e) => setFormData({ ...formData, exam_capacity: parseInt(e.target.value, 10) || 0 })}
                      className="w-full px-2.5 py-1 bg-white border border-emerald-300 rounded-lg text-emerald-950 font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-slate-600 block">Bench Rows</label>
                    <input
                      type="number"
                      value={formData.exam_rows}
                      onChange={(e) => setFormData({ ...formData, exam_rows: parseInt(e.target.value, 10) || 1 })}
                      className="w-full px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-slate-800 font-medium"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-slate-600 block">Bench Columns</label>
                    <input
                      type="number"
                      value={formData.exam_columns}
                      onChange={(e) => setFormData({ ...formData, exam_columns: parseInt(e.target.value, 10) || 1 })}
                      className="w-full px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-slate-800 font-medium"
                    />
                  </div>
                </div>
                <div className="text-[11px] text-slate-500 flex items-center justify-between pt-1 border-t border-slate-200/60">
                  <span>
                    Simulated Bench Grid: <strong className="text-slate-800 font-mono">{formData.exam_rows} Rows × {formData.exam_columns} Cols = {formData.exam_rows * formData.exam_columns} Desks</strong>
                  </span>
                  <span className="text-emerald-700 font-bold font-mono">
                    {formData.exam_capacity} Active Candidates
                  </span>
                </div>
              </div>

              {/* Row 5: Equipment & Facilities Checklist */}
              <div>
                <label className="font-semibold text-slate-700 block mb-2">
                  Installed Equipment & Facilities
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex items-center gap-2 p-2 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-100 transition-colors">
                    <input
                      type="checkbox"
                      checked={formData.has_smartboard}
                      onChange={(e) => setFormData({ ...formData, has_smartboard: e.target.checked })}
                      className="rounded text-indigo-600"
                    />
                    <span className="text-[11px] font-medium text-slate-700">Interactive Smartboard</span>
                  </label>

                  <label className="flex items-center gap-2 p-2 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-100 transition-colors">
                    <input
                      type="checkbox"
                      checked={formData.has_projector}
                      onChange={(e) => setFormData({ ...formData, has_projector: e.target.checked })}
                      className="rounded text-indigo-600"
                    />
                    <span className="text-[11px] font-medium text-slate-700">Digital Projector</span>
                  </label>

                  <label className="flex items-center gap-2 p-2 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-100 transition-colors">
                    <input
                      type="checkbox"
                      checked={formData.has_air_conditioning}
                      onChange={(e) => setFormData({ ...formData, has_air_conditioning: e.target.checked })}
                      className="rounded text-indigo-600"
                    />
                    <span className="text-[11px] font-medium text-slate-700">Air Conditioning (AC)</span>
                  </label>

                  <label className="flex items-center gap-2 p-2 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-100 transition-colors">
                    <input
                      type="checkbox"
                      checked={formData.has_cctv_surveillance}
                      onChange={(e) => setFormData({ ...formData, has_cctv_surveillance: e.target.checked })}
                      className="rounded text-indigo-600"
                    />
                    <span className="text-[11px] font-medium text-slate-700">CCTV Invigilation</span>
                  </label>
                </div>
              </div>

              {/* Row 6: Faculty Workstations & Restroom Proximity */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Faculty Workstations / Desks
                  </label>
                  <input
                    type="number"
                    value={formData.staff_workstations_count}
                    onChange={(e) => setFormData({ ...formData, staff_workstations_count: parseInt(e.target.value, 10) || 0 })}
                    placeholder="0 if general classroom"
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-slate-800 font-medium"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Distance to Nearest Restroom (Meters)
                  </label>
                  <input
                    type="number"
                    value={formData.nearest_restroom_distance_m}
                    onChange={(e) => setFormData({ ...formData, nearest_restroom_distance_m: parseInt(e.target.value, 10) || 0 })}
                    placeholder="e.g. 15"
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-slate-800 font-medium"
                  />
                </div>
              </div>

              {/* Modal Actions */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs font-semibold transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-semibold shadow-xs hover:bg-indigo-700 transition-colors flex items-center gap-1.5 disabled:opacity-50"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingSpace ? 'Update Space' : 'Provision Space'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
