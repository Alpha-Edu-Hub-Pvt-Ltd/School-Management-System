'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bus,
  CheckCircle2,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  Route,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToast } from '@/context/ToastContext';

export type TransportSection = 'buses' | 'routes' | 'drivers' | 'logs';

export function TransportDirectoryView({ section }: { section: TransportSection }) {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);

  const [buses, setBuses] = useState<any[]>([]);
  const [routes, setRoutes] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [activeTrips, setActiveTrips] = useState<any[]>([]);
  const [activityLogs, setActivityLogs] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [staff, setStaff] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);

  const [logSearch, setLogSearch] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [isBusModalOpen, setIsBusModalOpen] = useState(false);
  const [isRouteModalOpen, setIsRouteModalOpen] = useState(false);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [isDriverModalOpen, setIsDriverModalOpen] = useState(false);
  const [lastOnboardedCreds, setLastOnboardedCreds] = useState<any>(null);

  const [driverForm, setDriverForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    role_title: 'Driver / Conductor',
    license_number: '',
    monthly_salary: '18000',
  });

  const [busForm, setBusForm] = useState({
    bus_number: '',
    registration_plate: '',
    capacity: '40',
    driver_name: '',
    driver_phone: '',
    conductor_staff_id: '',
  });

  const [routeForm, setRouteForm] = useState({
    bus_id: '',
    route_name: '',
    checkpoints_text: '',
    monthly_transport_fee: '',
  });

  const [assignForm, setAssignForm] = useState({
    student_id: '',
    route_id: '',
    pickup_stop_name: '',
    drop_stop_name: '',
  });

  const loadTransport = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/institution/transport', { cache: 'no-store' });
      const json = await res.json();
      if (json.success) {
        setBuses(json.buses || []);
        setRoutes(json.routes || []);
        setAssignments(json.assignments || []);
        setActiveTrips(json.activeTrips || []);
        setActivityLogs(json.activityLogs || []);
        setStudents(json.students || []);
        setStaff(json.staff || []);
        setDrivers(json.drivers || []);
      }
    } catch {
      showToast('Failed to load transport directory.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTransport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleOnboardDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusy('driver');
      const res = await fetch('/api/institution/transport', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'onboard_driver', ...driverForm }),
      });
      const json = await res.json();
      if (json.success) {
        setIsDriverModalOpen(false);
        setDriverForm({
          full_name: '',
          email: '',
          phone: '',
          role_title: 'Driver / Conductor',
          license_number: '',
          monthly_salary: '18000',
        });
        setLastOnboardedCreds({ name: json.driver?.full_name, ...json.credentials });
        showToast('Driver / Conductor onboarded', 'success');
        await loadTransport();
      } else {
        showToast(json.error || 'Failed to onboard driver', 'error');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleCreateBus = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusy('bus');
      const res = await fetch('/api/institution/transport', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create_bus', ...busForm }),
      });
      const json = await res.json();
      if (json.success) {
        setIsBusModalOpen(false);
        setBusForm({ bus_number: '', registration_plate: '', capacity: '40', driver_name: '', driver_phone: '', conductor_staff_id: '' });
        showToast('Bus saved', 'success');
        await loadTransport();
      } else {
        showToast(json.error || 'Failed to save bus', 'error');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleCreateRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    const stops = routeForm.checkpoints_text
      .split(/\n|,/)
      .map((s) => s.trim())
      .filter(Boolean);
    try {
      setBusy('route');
      const res = await fetch('/api/institution/transport', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_route',
          bus_id: routeForm.bus_id || null,
          route_name: routeForm.route_name,
          stops,
          monthly_transport_fee: Number(routeForm.monthly_transport_fee) || 0,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setIsRouteModalOpen(false);
        setRouteForm({ bus_id: '', route_name: '', checkpoints_text: '', monthly_transport_fee: '' });
        showToast('Route & checkpoints created', 'success');
        await loadTransport();
      } else {
        showToast(json.error || 'Failed to create route', 'error');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleAssignStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusy('assign');
      const res = await fetch('/api/institution/transport', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'assign_student', ...assignForm }),
      });
      const json = await res.json();
      if (json.success) {
        setIsAssignModalOpen(false);
        setAssignForm({ student_id: '', route_id: '', pickup_stop_name: '', drop_stop_name: '' });
        showToast('Student assigned to route', 'success');
        await loadTransport();
      } else {
        showToast(json.error || 'Failed to assign student', 'error');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleDelete = async (kind: 'bus' | 'route' | 'assignment', id: string) => {
    try {
      const res = await fetch(`/api/institution/transport?kind=${kind}&id=${id}`, { method: 'DELETE' });
      const json = await res.json();
      if (json.success) {
        showToast('Removed', 'success');
        await loadTransport();
      }
    } catch {
      showToast('Delete failed', 'error');
    }
  };

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    if (!q) return activityLogs;
    return activityLogs.filter(
      (l) =>
        String(l.bus_number || '').toLowerCase().includes(q) ||
        String(l.actor_name || '').toLowerCase().includes(q) ||
        String(l.checkpoint_name || '').toLowerCase().includes(q) ||
        String(l.action || '').toLowerCase().includes(q)
    );
  }, [activityLogs, logSearch]);

  return (
    <div className="space-y-4 pb-16 max-w-7xl mx-auto">
      {/* Colored Dashboard-Style KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-cyan-500 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex items-center justify-between">
          <div>
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Fleet Buses</span>
            <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{buses.length}</div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-cyan-50 border border-cyan-100 flex items-center justify-center text-[#0284c7]">
            <Bus className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-indigo-500 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex items-center justify-between">
          <div>
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Active Routes</span>
            <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{routes.length}</div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
            <Route className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-emerald-500 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex items-center justify-between">
          <div>
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-600 flex items-center gap-1.5">
              <span>Trips Live</span>
              {activeTrips.length > 0 && <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />}
            </span>
            <div className="text-2xl font-bold text-emerald-600 tabular-nums mt-1">{activeTrips.length}</div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600">
            <Activity className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-sky-500 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex items-center justify-between">
          <div>
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Enrolled Riders</span>
            <div className="text-2xl font-bold text-[#185adb] tabular-nums mt-1">{assignments.length}</div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center text-[#185adb]">
            <Users className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Contextual Action Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/90 px-4 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs">
          <span className="px-2.5 py-1 rounded-lg bg-cyan-50 text-[#0284c7] border border-cyan-200/70 font-semibold">
            {section === 'buses'
              ? `Fleet Roster (${buses.length})`
              : section === 'routes'
              ? `Routes (${routes.length}) · Riders (${assignments.length})`
              : section === 'drivers'
              ? `Transport Crew (${drivers.length})`
              : `Checkpoint Feed (${activityLogs.length})`}
          </span>
          {section === 'logs' && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Filter bus, conductor, stop..."
                className="h-8 pl-8 pr-3 rounded-lg bg-slate-50 border border-slate-200 text-xs w-52 focus:outline-none focus:border-[#0284c7]"
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={loadTransport}
            className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
          </button>
          <button
            type="button"
            onClick={() => setIsDriverModalOpen(true)}
            className="h-8 px-3 rounded-lg border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-indigo-700 font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Onboard Driver</span>
          </button>
          <button
            type="button"
            onClick={() => setIsBusModalOpen(true)}
            className="h-8 px-3 rounded-lg border border-cyan-200 bg-cyan-50/70 hover:bg-cyan-100 text-[#0284c7] font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Bus</span>
          </button>
          <button
            type="button"
            onClick={() => setIsRouteModalOpen(true)}
            className="h-8 px-3 rounded-lg border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-emerald-700 font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>Add Route</span>
          </button>
          <button
            type="button"
            onClick={() => setIsAssignModalOpen(true)}
            className="h-8 px-3.5 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Assign Student</span>
          </button>
        </div>
      </div>

      {/* Main Sub-Directory Content */}
      {loading && buses.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 py-14 text-center text-xs text-slate-400">
          <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#0284c7]" />
          <span>Loading transport directory...</span>
        </div>
      ) : section === 'buses' ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3">Bus #</th>
                <th className="px-4 py-3">Plate &amp; Capacity</th>
                <th className="px-4 py-3">Driver</th>
                <th className="px-4 py-3">Conductor</th>
                <th className="px-4 py-3">Live Checkpoint</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {buses.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-slate-400">
                    No buses configured yet.
                  </td>
                </tr>
              ) : (
                buses.map((b) => {
                  const live = activeTrips.find((t) => t.bus_id === b.id);
                  return (
                    <tr key={b.id} className="hover:bg-cyan-50/25 transition-colors">
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-50 text-[#0284c7] border border-cyan-200/70 font-bold text-xs">
                          <Bus className="w-3.5 h-3.5" />
                          <span>{b.bus_number}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        <span className="font-mono font-semibold text-slate-900">{b.registration_plate || '—'}</span>
                        <span className="ml-2 px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-medium">
                          {b.capacity} seats
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-800">
                        {b.driver_name || '—'}
                        {b.driver_phone && <span className="text-slate-400 font-mono ml-1">({b.driver_phone})</span>}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {b.conductor_name ? (
                          <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-medium">
                            {b.conductor_name}
                          </span>
                        ) : (
                          <span className="text-slate-400">Unassigned</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {live ? (
                          <span
                            className={cn(
                              'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border',
                              live.status === 'EMERGENCY'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            )}
                          >
                            <span
                              className={cn(
                                'w-2 h-2 rounded-full animate-pulse',
                                live.status === 'EMERGENCY' ? 'bg-rose-500' : 'bg-emerald-500'
                              )}
                            />
                            <span>{live.current_checkpoint || live.trip_type}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500 text-xs font-medium">
                            Idle
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete('bus', b.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : section === 'routes' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {routes.length === 0 ? (
              <div className="col-span-full bg-white rounded-2xl border border-slate-200/90 py-10 text-center text-xs text-slate-400">
                No routes configured yet.
              </div>
            ) : (
              routes.map((r) => (
                <div
                  key={r.id}
                  className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-cyan-500 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">{r.route_name}</h4>
                      <div className="flex items-center gap-2 mt-1 text-xs">
                        <span className="px-2 py-0.5 rounded-md bg-cyan-50 text-[#0284c7] font-semibold">
                          {r.bus_number || 'Unassigned Bus'}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 font-mono font-semibold">
                          ₹{Number(r.monthly_transport_fee || 0).toLocaleString('en-IN')}/mo
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete('route', r.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    {(Array.isArray(r.stops) ? r.stops : []).map((st: any, idx: number) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200/80 text-slate-700 font-medium"
                      >
                        <span className="w-4 h-4 rounded-full bg-cyan-100 text-[#0284c7] text-[10px] font-bold flex items-center justify-center">
                          {idx + 1}
                        </span>
                        <span>{st.name}</span>
                      </span>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>

          {assignments.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-x-auto">
              <div className="px-4 py-3 border-b border-slate-100 text-xs font-bold text-slate-800">
                Assigned Student Riders ({assignments.length})
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-2.5">Student</th>
                    <th className="px-4 py-2.5">Class</th>
                    <th className="px-4 py-2.5">Route / Bus</th>
                    <th className="px-4 py-2.5">Pickup / Drop</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {assignments.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-2.5 font-semibold text-slate-900">
                        {a.student_name} <span className="font-mono text-slate-400">({a.student_code})</span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{a.class_grade}-{a.section}</td>
                      <td className="px-4 py-2.5 text-slate-700 font-medium">{a.route_name} ({a.bus_number || '—'})</td>
                      <td className="px-4 py-2.5 text-slate-600">{a.pickup_stop_name || '—'} / {a.drop_stop_name || '—'}</td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete('assignment', a.id)}
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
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
        </div>
      ) : section === 'drivers' ? (
        <div className="space-y-3">
          {lastOnboardedCreds && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl px-4 py-3 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-semibold">{lastOnboardedCreds.name}</span> onboarded — Login ID:{' '}
                <span className="font-mono font-semibold">{lastOnboardedCreds.username}</span> · Temp Password:{' '}
                <span className="font-mono font-semibold">{lastOnboardedCreds.temporary_password}</span>
                {lastOnboardedCreds.email_dispatched ? ' (Credentials emailed)' : ''}
              </div>
              <button
                type="button"
                onClick={() => setLastOnboardedCreds(null)}
                className="text-emerald-700 hover:text-emerald-900 font-medium cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Driver / Conductor</th>
                  <th className="px-4 py-3">Role &amp; License</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">App Login ID</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {drivers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-400">
                      No drivers or conductors onboarded yet.
                    </td>
                  </tr>
                ) : (
                  drivers.map((drv) => (
                    <tr key={drv.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {drv.full_name}{' '}
                        <span className="font-mono text-[11px] text-slate-400">({drv.staff_code})</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-medium">
                          {drv.designation || 'Driver / Conductor'}
                        </span>
                        {drv.employment_details?.license_number && (
                          <span className="ml-2 font-mono text-[11px] text-slate-500">
                            DL: {drv.employment_details.license_number}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700">{drv.phone || '—'}</td>
                      <td className="px-4 py-3 font-mono text-[11px] text-[#0284c7]">
                        {drv.account_access?.login_username || drv.email}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                          <CheckCircle2 className="w-3 h-3" /> Active
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3">Time</th>
                <th className="px-4 py-3">Bus #</th>
                <th className="px-4 py-3">Conductor</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Checkpoint / Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-400">
                    No conductor checkpoint updates match your filter.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {new Date(log.logged_at).toLocaleString('en-GB', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="px-2 py-0.5 rounded-md bg-cyan-50 text-[#0284c7] font-bold">
                        {log.bus_number}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-800">{log.actor_name}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className={cn(
                          'px-2.5 py-0.5 rounded-full text-[11px] font-semibold border',
                          log.action === 'SOS_ALERT'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : log.action === 'START_TRIP'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : log.action === 'END_TRIP'
                            ? 'bg-slate-100 text-slate-700 border-slate-200'
                            : 'bg-sky-50 text-[#185adb] border-sky-200'
                        )}
                      >
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {log.checkpoint_name || '—'}
                      {log.notes ? ` · ${log.notes}` : ''}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Bus Modal */}
      {isBusModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4" onClick={() => setIsBusModalOpen(false)}>
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Add / Update Bus</h3>
              <button type="button" onClick={() => setIsBusModalOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleCreateBus} className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Bus Number *</label>
                  <input type="text" required value={busForm.bus_number} onChange={(e) => setBusForm({ ...busForm, bus_number: e.target.value })} placeholder="Bus-01" className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Capacity</label>
                  <input type="number" min="1" value={busForm.capacity} onChange={(e) => setBusForm({ ...busForm, capacity: e.target.value })} className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Registration Plate</label>
                <input type="text" value={busForm.registration_plate} onChange={(e) => setBusForm({ ...busForm, registration_plate: e.target.value })} placeholder="Vehicle plate number" className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
              </div>
              {drivers.length > 0 && (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Select Onboarded Driver (Optional)</label>
                  <select
                    value=""
                    onChange={(e) => {
                      const drv = drivers.find((d) => d.id === e.target.value);
                      if (drv) {
                        setBusForm({
                          ...busForm,
                          driver_name: drv.full_name || '',
                          driver_phone: drv.phone || '',
                        });
                      }
                    }}
                    className="w-full h-9 px-2.5 border border-slate-200 rounded-lg"
                  >
                    <option value="">Choose onboarded driver to auto-fill...</option>
                    {drivers.map((drv) => (
                      <option key={drv.id} value={drv.id}>
                        {drv.full_name} ({drv.phone || drv.staff_code})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Driver Name</label>
                  <input type="text" value={busForm.driver_name} onChange={(e) => setBusForm({ ...busForm, driver_name: e.target.value })} placeholder="Driver name" className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Driver Phone</label>
                  <input type="text" value={busForm.driver_phone} onChange={(e) => setBusForm({ ...busForm, driver_phone: e.target.value })} placeholder="Phone number" className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Default Conductor (Optional)</label>
                <select value={busForm.conductor_staff_id} onChange={(e) => setBusForm({ ...busForm, conductor_staff_id: e.target.value })} className="w-full h-9 px-2.5 border border-slate-200 rounded-lg">
                  <option value="">Any / Switchable</option>
                  {(drivers.length > 0 ? drivers : staff).map((stf) => (
                    <option key={stf.id} value={stf.id}>{stf.full_name} ({stf.staff_code})</option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setIsBusModalOpen(false)} className="h-8 px-3 rounded-lg border border-slate-200 cursor-pointer">Cancel</button>
                <button type="submit" disabled={busy === 'bus'} className="h-8 px-4 rounded-lg bg-[#0284c7] text-white font-semibold cursor-pointer">{busy === 'bus' ? 'Saving...' : 'Save Bus'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Route Modal */}
      {isRouteModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4" onClick={() => setIsRouteModalOpen(false)}>
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Create Route &amp; Checkpoints</h3>
              <button type="button" onClick={() => setIsRouteModalOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleCreateRoute} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Route Name *</label>
                <input type="text" required value={routeForm.route_name} onChange={(e) => setRouteForm({ ...routeForm, route_name: e.target.value })} placeholder="Route name" className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Assigned Bus</label>
                  <select value={routeForm.bus_id} onChange={(e) => setRouteForm({ ...routeForm, bus_id: e.target.value })} className="w-full h-9 px-2.5 border border-slate-200 rounded-lg">
                    <option value="">Select Bus</option>
                    {buses.map((b) => (
                      <option key={b.id} value={b.id}>{b.bus_number}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Monthly Fee (₹)</label>
                  <input type="number" min="0" value={routeForm.monthly_transport_fee} onChange={(e) => setRouteForm({ ...routeForm, monthly_transport_fee: e.target.value })} placeholder="0" className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Ordered Checkpoints (one per line or comma-separated) *</label>
                <textarea rows={4} required value={routeForm.checkpoints_text} onChange={(e) => setRouteForm({ ...routeForm, checkpoints_text: e.target.value })} placeholder="Start Depot, Main Chowk, Civil Lines, Campus Gate" className="w-full p-2.5 border border-slate-200 rounded-lg" />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setIsRouteModalOpen(false)} className="h-8 px-3 rounded-lg border border-slate-200 cursor-pointer">Cancel</button>
                <button type="submit" disabled={busy === 'route'} className="h-8 px-4 rounded-lg bg-[#0284c7] text-white font-semibold cursor-pointer">{busy === 'route' ? 'Saving...' : 'Save Route'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Student Modal */}
      {isAssignModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4" onClick={() => setIsAssignModalOpen(false)}>
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Assign Student to Route</h3>
              <button type="button" onClick={() => setIsAssignModalOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleAssignStudent} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Student *</label>
                <select required value={assignForm.student_id} onChange={(e) => setAssignForm({ ...assignForm, student_id: e.target.value })} className="w-full h-9 px-2.5 border border-slate-200 rounded-lg">
                  <option value="">Select Student</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>{s.full_name} ({s.student_code})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Route *</label>
                <select required value={assignForm.route_id} onChange={(e) => setAssignForm({ ...assignForm, route_id: e.target.value })} className="w-full h-9 px-2.5 border border-slate-200 rounded-lg">
                  <option value="">Select Route</option>
                  {routes.map((r) => (
                    <option key={r.id} value={r.id}>{r.route_name} ({r.bus_number || 'No Bus'})</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Pickup Checkpoint</label>
                  <input type="text" value={assignForm.pickup_stop_name} onChange={(e) => setAssignForm({ ...assignForm, pickup_stop_name: e.target.value })} placeholder="Pickup stop" className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Drop Checkpoint</label>
                  <input type="text" value={assignForm.drop_stop_name} onChange={(e) => setAssignForm({ ...assignForm, drop_stop_name: e.target.value })} placeholder="Drop stop" className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setIsAssignModalOpen(false)} className="h-8 px-3 rounded-lg border border-slate-200 cursor-pointer">Cancel</button>
                <button type="submit" disabled={busy === 'assign'} className="h-8 px-4 rounded-lg bg-[#0284c7] text-white font-semibold cursor-pointer">{busy === 'assign' ? 'Saving...' : 'Assign'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Onboard Driver / Conductor Modal */}
      {isDriverModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4" onClick={() => setIsDriverModalOpen(false)}>
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Onboard Driver / Conductor</h3>
              <button type="button" onClick={() => setIsDriverModalOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleOnboardDriver} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Full Name *</label>
                <input type="text" required value={driverForm.full_name} onChange={(e) => setDriverForm({ ...driverForm, full_name: e.target.value })} placeholder="Full name" className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Email *</label>
                  <input type="email" required value={driverForm.email} onChange={(e) => setDriverForm({ ...driverForm, email: e.target.value })} placeholder="Email address" className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Phone *</label>
                  <input type="text" required value={driverForm.phone} onChange={(e) => setDriverForm({ ...driverForm, phone: e.target.value })} placeholder="Phone number" className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Role</label>
                  <select value={driverForm.role_title} onChange={(e) => setDriverForm({ ...driverForm, role_title: e.target.value })} className="w-full h-9 px-2.5 border border-slate-200 rounded-lg">
                    <option value="Driver / Conductor">Driver / Conductor</option>
                    <option value="Bus Driver">Bus Driver</option>
                    <option value="Bus Conductor">Bus Conductor</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Driving License #</label>
                  <input type="text" value={driverForm.license_number} onChange={(e) => setDriverForm({ ...driverForm, license_number: e.target.value })} placeholder="Optional" className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Monthly Salary (₹)</label>
                <input type="number" min="0" value={driverForm.monthly_salary} onChange={(e) => setDriverForm({ ...driverForm, monthly_salary: e.target.value })} className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setIsDriverModalOpen(false)} className="h-8 px-3 rounded-lg border border-slate-200 cursor-pointer">Cancel</button>
                <button type="submit" disabled={busy === 'driver'} className="h-8 px-4 rounded-lg bg-[#0284c7] text-white font-semibold cursor-pointer">{busy === 'driver' ? 'Onboarding...' : 'Onboard Driver'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
