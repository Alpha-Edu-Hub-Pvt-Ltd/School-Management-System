'use client';

import React, { useEffect, useState } from 'react';
import {
  Bus,
  CheckCircle2,
  Loader2,
  MapPin,
  Plus,
  Route,
  Trash2,
  UserPlus,
  X,
  Activity,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToast } from '@/context/ToastContext';

export default function InstitutionTransportPage() {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'buses' | 'routes' | 'drivers' | 'logs'>('buses');

  const [buses, setBuses] = useState<any[]>([]);
  const [routes, setRoutes] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [activeTrips, setActiveTrips] = useState<any[]>([]);
  const [activityLogs, setActivityLogs] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [staff, setStaff] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);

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
      const res = await fetch('/api/institution/transport');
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
        setTab('drivers');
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

  return (
    <div className="space-y-4 pb-16">
      {/* Top KPI + Actions Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-slate-200/90 px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <span className="text-xs font-medium text-slate-500 block">Fleet Buses</span>
          <span className="text-lg font-semibold text-slate-900 tabular-nums mt-1 block">{buses.length}</span>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/90 px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <span className="text-xs font-medium text-slate-500 block">Active Routes</span>
          <span className="text-lg font-semibold text-slate-900 tabular-nums mt-1 block">{routes.length}</span>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/90 px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <span className="text-xs font-medium text-slate-500 block">Trips In Progress</span>
          <span className="text-lg font-semibold text-emerald-700 tabular-nums mt-1 block">{activeTrips.length}</span>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/90 px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <span className="text-xs font-medium text-slate-500 block">Enrolled Riders</span>
          <span className="text-lg font-semibold text-[#185adb] tabular-nums mt-1 block">{assignments.length}</span>
        </div>
      </div>

      {/* Tabs + Action Buttons */}
      <div className="bg-white rounded-xl border border-slate-200/90 px-4 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-xs">
          {[
            { id: 'buses', label: 'Buses & Live Status', icon: Bus },
            { id: 'routes', label: 'Routes & Checkpoints', icon: Route },
            { id: 'drivers', label: `Drivers & Conductors (${drivers.length})`, icon: UserPlus },
            { id: 'logs', label: `Conductor Log (${activityLogs.length})`, icon: Activity },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as any)}
                className={cn(
                  'px-3 py-1.5 rounded-md font-medium flex items-center gap-1.5 cursor-pointer transition-colors',
                  tab === item.id ? 'bg-white text-slate-900 shadow-2xs font-semibold' : 'text-slate-600 hover:text-slate-900'
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setIsDriverModalOpen(true)}
            className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Onboard Driver</span>
          </button>
          <button
            type="button"
            onClick={() => setIsBusModalOpen(true)}
            className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Bus</span>
          </button>
          <button
            type="button"
            onClick={() => setIsRouteModalOpen(true)}
            className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>Add Route</span>
          </button>
          <button
            type="button"
            onClick={() => setIsAssignModalOpen(true)}
            className="h-8 px-3.5 rounded-lg bg-[#185adb] hover:bg-[#1344a8] text-white font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Assign Student</span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200/90 py-14 text-center text-xs text-slate-400">
          <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#185adb]" />
          <span>Loading transport directory...</span>
        </div>
      ) : tab === 'buses' ? (
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              <tr>
                <th className="px-4 py-2.5">Bus #</th>
                <th className="px-4 py-2.5">Plate &amp; Capacity</th>
                <th className="px-4 py-2.5">Driver</th>
                <th className="px-4 py-2.5">Conductor</th>
                <th className="px-4 py-2.5">Live Checkpoint</th>
                <th className="px-4 py-2.5 text-right">Action</th>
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
                    <tr key={b.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{b.bus_number}</td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">
                        <span className="font-mono">{b.registration_plate || '—'}</span> · {b.capacity} seats
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-700">
                        {b.driver_name || '—'}{b.driver_phone ? ` (${b.driver_phone})` : ''}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-700">{b.conductor_name || 'Unassigned'}</td>
                      <td className="px-4 py-2.5">
                        {live ? (
                          <span
                            className={cn(
                              'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-medium',
                              live.status === 'EMERGENCY'
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-emerald-50 text-emerald-700'
                            )}
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>{live.current_checkpoint || live.trip_type}</span>
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">Idle</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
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
      ) : tab === 'routes' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {routes.length === 0 ? (
              <div className="col-span-full bg-white rounded-xl border border-slate-200/90 py-10 text-center text-xs text-slate-400">
                No routes configured yet.
              </div>
            ) : (
              routes.map((r) => (
                <div key={r.id} className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900">{r.route_name}</h4>
                      <span className="text-xs text-slate-500">
                        {r.bus_number || 'Unassigned Bus'} · ₹{Number(r.monthly_transport_fee || 0).toLocaleString('en-IN')}/mo
                      </span>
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
                      <span key={idx} className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium">
                        {idx + 1}. {st.name}
                      </span>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>

          {assignments.length > 0 && (
            <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-x-auto">
              <div className="px-4 py-2.5 border-b border-slate-100 text-xs font-semibold text-slate-800">
                Assigned Students ({assignments.length})
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-2">Student</th>
                    <th className="px-4 py-2">Class</th>
                    <th className="px-4 py-2">Route / Bus</th>
                    <th className="px-4 py-2">Pickup / Drop</th>
                    <th className="px-4 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {assignments.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-2 font-medium text-slate-900">
                        {a.student_name} <span className="font-mono text-slate-400">({a.student_code})</span>
                      </td>
                      <td className="px-4 py-2 text-slate-600">{a.class_grade}-{a.section}</td>
                      <td className="px-4 py-2 text-slate-700">{a.route_name} ({a.bus_number || '—'})</td>
                      <td className="px-4 py-2 text-slate-600">{a.pickup_stop_name || '—'} / {a.drop_stop_name || '—'}</td>
                      <td className="px-4 py-2 text-right">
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
      ) : tab === 'drivers' ? (
        <div className="space-y-3">
          {lastOnboardedCreds && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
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
          <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-2.5">Driver / Conductor</th>
                  <th className="px-4 py-2.5">Role &amp; License</th>
                  <th className="px-4 py-2.5">Phone</th>
                  <th className="px-4 py-2.5">App Login ID</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {drivers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-400">
                      No drivers or conductors onboarded yet. Click &quot;Onboard Driver&quot; to add transport staff.
                    </td>
                  </tr>
                ) : (
                  drivers.map((drv) => (
                    <tr key={drv.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-2.5 font-semibold text-slate-900">
                        {drv.full_name}{' '}
                        <span className="font-mono text-[11px] text-slate-400">({drv.staff_code})</span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">
                        {drv.designation || 'Driver / Conductor'}
                        {drv.employment_details?.license_number
                          ? ` · DL: ${drv.employment_details.license_number}`
                          : ''}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{drv.phone || '—'}</td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600">
                        {drv.account_access?.login_username || drv.email}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[11px] font-medium">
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
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              <tr>
                <th className="px-4 py-2.5">Time</th>
                <th className="px-4 py-2.5">Bus #</th>
                <th className="px-4 py-2.5">Conductor (Updated By)</th>
                <th className="px-4 py-2.5">Action</th>
                <th className="px-4 py-2.5">Checkpoint / Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activityLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-400">
                    No conductor checkpoint updates recorded yet.
                  </td>
                </tr>
              ) : (
                activityLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-2 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {new Date(log.logged_at).toLocaleString('en-GB', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="px-4 py-2 font-semibold text-slate-900">{log.bus_number}</td>
                    <td className="px-4 py-2 font-medium text-slate-800">{log.actor_name}</td>
                    <td className="px-4 py-2">
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded text-[11px] font-semibold',
                          log.action === 'SOS_ALERT'
                            ? 'bg-rose-50 text-rose-700'
                            : log.action === 'START_TRIP'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-sky-50 text-[#185adb]'
                        )}
                      >
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-slate-600">
                      {log.checkpoint_name || '—'}{log.notes ? ` · ${log.notes}` : ''}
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
          <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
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
                <button type="submit" disabled={busy === 'bus'} className="h-8 px-4 rounded-lg bg-[#185adb] text-white font-semibold cursor-pointer">{busy === 'bus' ? 'Saving...' : 'Save Bus'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Route Modal */}
      {isRouteModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4" onClick={() => setIsRouteModalOpen(false)}>
          <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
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
                <button type="submit" disabled={busy === 'route'} className="h-8 px-4 rounded-lg bg-[#185adb] text-white font-semibold cursor-pointer">{busy === 'route' ? 'Saving...' : 'Save Route'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Student Modal */}
      {isAssignModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4" onClick={() => setIsAssignModalOpen(false)}>
          <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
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
                <button type="submit" disabled={busy === 'assign'} className="h-8 px-4 rounded-lg bg-[#185adb] text-white font-semibold cursor-pointer">{busy === 'assign' ? 'Saving...' : 'Assign'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Onboard Driver / Conductor Modal */}
      {isDriverModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4" onClick={() => setIsDriverModalOpen(false)}>
          <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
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
                <button type="submit" disabled={busy === 'driver'} className="h-8 px-4 rounded-lg bg-[#185adb] text-white font-semibold cursor-pointer">{busy === 'driver' ? 'Onboarding...' : 'Onboard Driver'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
