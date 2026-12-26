'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { ShieldCheck, Users, Loader2, UserPlus } from 'lucide-react';
import { RoleMatrixEditor, type RoleRecord, type PermissionCatalogItem } from '@/components/erp/access/RoleMatrixEditor';
import { StaffRolesDrawer } from '@/components/erp/access/StaffRolesDrawer';
import { CreateDepartmentStaffModal } from '@/components/erp/access/CreateDepartmentStaffModal';
import { PermissionGate } from '@/components/shared/PermissionGate';
import { useRoleAuth } from '@/context/RoleAuthContext';

interface StaffRow {
  id: string;
  full_name: string;
  email: string;
  designation: string | null;
  department: string | null;
  status: string;
}

export default function InstitutionAccessPage() {
  const { enabledModules } = useRoleAuth();
  const [tab, setTab] = useState<'roles' | 'staff'>('roles');
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [catalog, setCatalog] = useState<PermissionCatalogItem[]>([]);
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [activeStaff, setActiveStaff] = useState<StaffRow | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [rRes, pRes, sRes] = await Promise.all([
        fetch('/api/institution/roles', { cache: 'no-store' }),
        fetch('/api/institution/permissions', { cache: 'no-store' }),
        fetch('/api/institution/staff', { cache: 'no-store' }),
      ]);
      const [rData, pData, sData] = await Promise.all([
        rRes.json().catch(() => ({})),
        pRes.json().catch(() => ({})),
        sRes.json().catch(() => ({})),
      ]);
      if (rData.success) setRoles(rData.roles || []);
      if (pData.success) setCatalog(pData.permissions || []);
      if (sData.success) setStaff(sData.staff || sData.data || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  return (
    <PermissionGate permission="rbac:view" showForbiddenState>
      <div className="space-y-6 p-4 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
              <ShieldCheck className="h-6 w-6 text-[#185adb]" />
              Access Control & Roles
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Manage custom roles, granular permissions, multi-department staff assignments, and instant revocation.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#185adb] px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#144bb8]"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Create Staff Account
            </button>
            <div className="flex gap-2 rounded-xl border border-slate-200 bg-white p-1">
              <button
                type="button"
                onClick={() => setTab('roles')}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  tab === 'roles' ? 'bg-[#185adb] text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                Role Matrix
              </button>
              <button
                type="button"
                onClick={() => setTab('staff')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  tab === 'staff' ? 'bg-[#185adb] text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                Staff Assignments
              </button>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#185adb]" />
            Loading access matrix...
          </div>
        ) : tab === 'roles' ? (
          <RoleMatrixEditor roles={roles} catalog={catalog} onRefresh={loadAll} />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Staff Member</th>
                  <th className="px-4 py-3 font-semibold">Designation</th>
                  <th className="px-4 py-3 font-semibold">Department</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {staff.map((member) => (
                  <tr key={member.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{member.full_name}</div>
                      <div className="text-[11px] text-slate-500">{member.email}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{member.designation || '—'}</td>
                    <td className="px-4 py-3 text-slate-700">{member.department || '—'}</td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium capitalize text-slate-700">
                        {member.status || 'active'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setActiveStaff(member)}
                        className="rounded-xl bg-[#185adb]/10 px-3 py-1.5 text-xs font-semibold text-[#185adb] hover:bg-[#185adb]/20"
                      >
                        Manage Roles
                      </button>
                    </td>
                  </tr>
                ))}
                {staff.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                      No staff records found yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {activeStaff && (
          <StaffRolesDrawer
            staffId={activeStaff.id}
            staffName={activeStaff.full_name}
            roles={roles}
            onClose={() => setActiveStaff(null)}
            onSaved={loadAll}
          />
        )}

        {showCreateModal && (
          <CreateDepartmentStaffModal
            roles={roles}
            enabledModules={enabledModules}
            onClose={() => setShowCreateModal(false)}
            onCreated={loadAll}
          />
        )}
      </div>
    </PermissionGate>
  );
}
