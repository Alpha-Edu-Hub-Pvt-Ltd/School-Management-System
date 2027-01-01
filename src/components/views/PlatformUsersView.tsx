'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Users2,
  Plus,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  Check,
  Lock,
} from 'lucide-react';
import {
  PLATFORM_PERMISSIONS,
  PLATFORM_PERMISSION_LABELS,
  PLATFORM_ROLES,
  PLATFORM_ROLE_LABELS,
  PLATFORM_STATUSES,
  type PlatformPermission,
  type PlatformRole,
  type PlatformStatus,
} from '@/lib/auth/platform-users';

interface PlatformUser {
  id: string;
  name: string;
  email: string;
  roleKey: string;
  role: string;
  initials: string;
  status: string;
  access: string;
  accessScope: string;
  permissions: PlatformPermission[];
  isRootOwner: boolean;
  loginAllowlisted: boolean;
  invitedByEmail: string | null;
  invitedAt: string | null;
  lastActive: string;
}

const STATUS_STYLES: Record<string, { badge: string; dot: string; label: string }> = {
  active: {
    badge: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    dot: 'bg-emerald-500',
    label: 'Active',
  },
  invited: {
    badge: 'text-amber-700 bg-amber-50 border-amber-200',
    dot: 'bg-amber-500',
    label: 'Invited',
  },
  suspended: {
    badge: 'text-rose-700 bg-rose-50 border-rose-200',
    dot: 'bg-rose-500',
    label: 'Suspended',
  },
  inactive: {
    badge: 'text-slate-600 bg-slate-100 border-slate-200',
    dot: 'bg-slate-400',
    label: 'Inactive',
  },
};

function getStatusMeta(status: string) {
  const key = String(status || '').trim().toLowerCase();
  return (
    STATUS_STYLES[key] || {
      badge: 'text-slate-600 bg-slate-100 border-slate-200',
      dot: 'bg-slate-400',
      label: status || 'Unknown',
    }
  );
}

export const PlatformUsersView: React.FC = () => {
  const [users, setUsers] = useState<PlatformUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [selectedUserForPerms, setSelectedUserForPerms] = useState<PlatformUser | null>(null);
  const [toastMsg, setToastMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [inviteForm, setInviteForm] = useState<{
    name: string;
    email: string;
    role: PlatformRole;
    permissions: PlatformPermission[];
  }>({
    name: '',
    email: '',
    role: 'auditor',
    permissions: [],
  });

  const [editForm, setEditForm] = useState<{
    role: PlatformRole;
    status: PlatformStatus;
    permissions: PlatformPermission[];
  }>({
    role: 'auditor',
    status: 'active',
    permissions: [],
  });

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToastMsg({ type, text });
    setTimeout(() => {
      setToastMsg((curr) => (curr?.text === text ? null : curr));
    }, 5000);
  }, []);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch('/api/platform-users', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setLoadError(data.error || 'Unable to load platform users.');
        return;
      }
      setUsers(Array.isArray(data.users) ? data.users : []);
    } catch {
      setLoadError('Network error while loading platform users.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const togglePermission = (
    current: PlatformPermission[],
    perm: PlatformPermission
  ): PlatformPermission[] => {
    return current.includes(perm)
      ? current.filter((p) => p !== perm)
      : [...current, perm];
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteForm.name.trim() || !inviteForm.email.trim() || submitting) return;

    setSubmitting(true);
    try {
      const res = await fetch('/api/platform-users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({
          fullName: inviteForm.name.trim(),
          email: inviteForm.email.trim(),
          role: inviteForm.role,
          permissions: inviteForm.permissions,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast('error', data.error || 'Failed to save invitation record.');
        return;
      }

      if (data.user) {
        setUsers((prev) => [...prev, data.user]);
      } else {
        await loadUsers();
      }
      setIsInviteModalOpen(false);
      setInviteForm({ name: '', email: '', role: 'auditor', permissions: [] });
      showToast(
        'success',
        data.message || 'Invitation record saved with status "Invited". No email was sent automatically.'
      );
    } catch {
      showToast('error', 'Network error while saving invitation record.');
    } finally {
      setSubmitting(false);
    }
  };

  const openManageModal = (user: PlatformUser) => {
    const safeRole: PlatformRole = PLATFORM_ROLES.includes(user.roleKey as PlatformRole)
      ? (user.roleKey as PlatformRole)
      : 'auditor';
    const safeStatus: PlatformStatus = PLATFORM_STATUSES.includes(user.status as PlatformStatus)
      ? (user.status as PlatformStatus)
      : 'inactive';
    setEditForm({
      role: safeRole,
      status: safeStatus,
      permissions: [...(user.permissions || [])],
    });
    setSelectedUserForPerms(user);
  };

  const handleUpdatePerms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserForPerms || submitting) return;

    setSubmitting(true);
    try {
      const res = await fetch('/api/platform-users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({
          id: selectedUserForPerms.id,
          role: editForm.role,
          status: editForm.status,
          permissions: editForm.permissions,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast('error', data.error || 'Failed to update platform user.');
        return;
      }

      if (data.user) {
        setUsers((prev) =>
          prev.map((u) => (u.id === data.user.id ? data.user : u))
        );
      } else {
        await loadUsers();
      }
      setSelectedUserForPerms(null);
      showToast(
        data.revocationWarning ? 'error' : 'success',
        data.message || 'Platform user updated and active sessions revoked.'
      );
    } catch {
      showToast('error', 'Network error while updating platform user.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-slate-200/80">
        <p className="text-xs text-slate-500">
          Invitations are stored as <span className="font-semibold text-slate-700">Invited</span> records (no emails are sent automatically). Users must also be listed in <code className="text-[11px] bg-slate-100 px-1 py-0.5 rounded">SUPERADMIN_GOOGLE_EMAILS</code> to sign in via Google OAuth.
        </p>
        <button
          onClick={() => setIsInviteModalOpen(true)}
          className="px-4 py-2 text-xs font-semibold text-white bg-[#3e83f7] hover:bg-[#2563eb] rounded-xl shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer self-start sm:self-auto shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Invite Administrator</span>
        </button>
      </div>

      {toastMsg && (
        <div
          className={`p-3 border rounded-xl text-xs flex items-center gap-2 ${
            toastMsg.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {toastMsg.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
          )}
          <span>{toastMsg.text}</span>
        </div>
      )}

      {loadError && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
            {loadError}
          </span>
          <button
            onClick={() => void loadUsers()}
            className="px-3 py-1 bg-white border border-rose-200 rounded-lg font-semibold hover:bg-rose-100 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Users Table */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] overflow-hidden">
        {loading ? (
          <div className="py-12 flex justify-center items-center text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin text-[#3e83f7]" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50/60 border-b border-slate-100 text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Administrator</th>
                  <th className="py-3 px-4">Platform Role</th>
                  <th className="py-3 px-4">Assigned Permissions</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Last Active</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      No platform administrators found.
                    </td>
                  </tr>
                ) : (
                  users.map((u) => {
                    const statusMeta = getStatusMeta(u.status);
                    return (
                      <tr key={u.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-xl bg-sky-100 text-[#3e83f7] font-bold text-xs flex items-center justify-center">
                              {u.initials}
                            </div>
                            <div>
                              <p className="font-semibold text-slate-800 text-sm flex items-center gap-1.5">
                                <span>{u.name}</span>
                                {u.isRootOwner && (
                                  <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-slate-900 text-white">
                                    Root
                                  </span>
                                )}
                              </p>
                              <p className="text-[11px] text-slate-400">{u.email}</p>
                              {!u.loginAllowlisted && (
                                <p className="text-[10px] text-amber-600 font-medium mt-0.5">
                                  Not in Google OAuth allowlist
                                </p>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-sky-50 text-[#3e83f7] border border-sky-100">
                            {u.role}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-slate-600">
                          <div className="font-medium text-slate-700 mb-1">{u.accessScope}</div>
                          <div className="flex flex-wrap gap-1">
                            {u.permissions.length === 0 ? (
                              <span className="text-[10px] text-slate-400 italic">
                                No permissions assigned
                              </span>
                            ) : (
                              u.permissions.map((perm) => (
                                <span
                                  key={perm}
                                  className="px-1.5 py-0.5 text-[10px] rounded bg-slate-100 text-slate-600 border border-slate-200"
                                >
                                  {perm}
                                </span>
                              ))
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-semibold rounded-full border ${statusMeta.badge}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dot}`} />
                            {statusMeta.label}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-slate-500 font-medium">
                          {u.lastActive}
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          {u.isRootOwner ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                              <Lock className="w-3 h-3" />
                              Protected
                            </span>
                          ) : (
                            <button
                              onClick={() => openManageModal(u)}
                              className="text-xs font-semibold text-[#3e83f7] hover:text-[#2563eb] cursor-pointer"
                            >
                              Manage Permissions
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Invite Modal */}
      {isInviteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl border border-slate-100 overflow-hidden max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-2xl bg-sky-50 text-[#3e83f7] flex items-center justify-center">
                  <Users2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Invite Platform Administrator</h3>
                  <p className="text-xs text-slate-400">Saved as Invited — no email is sent automatically</p>
                </div>
              </div>
              <button
                onClick={() => setIsInviteModalOpen(false)}
                className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleInvite(e)} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={inviteForm.name}
                  onChange={(e) => setInviteForm({ ...inviteForm, name: e.target.value })}
                  placeholder="e.g. Administrator Full Name"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  value={inviteForm.email}
                  onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
                  placeholder="e.g. ops@alphaeduhub.com"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Assigned Role</label>
                <select
                  value={inviteForm.role}
                  onChange={(e) =>
                    setInviteForm({ ...inviteForm, role: e.target.value as PlatformRole })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                >
                  {PLATFORM_ROLES.map((roleKey) => (
                    <option key={roleKey} value={roleKey}>
                      {PLATFORM_ROLE_LABELS[roleKey]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-2">
                  Explicit Permissions (none granted by default)
                </label>
                <div className="space-y-2 border border-slate-200 rounded-xl p-3 bg-slate-50/50">
                  {PLATFORM_PERMISSIONS.map((perm) => (
                    <label
                      key={perm}
                      className="flex items-start gap-2.5 cursor-pointer select-none"
                    >
                      <input
                        type="checkbox"
                        checked={inviteForm.permissions.includes(perm)}
                        onChange={() =>
                          setInviteForm({
                            ...inviteForm,
                            permissions: togglePermission(inviteForm.permissions, perm),
                          })
                        }
                        className="mt-0.5 rounded border-slate-300 text-[#3e83f7]"
                      />
                      <span>
                        <span className="block font-semibold text-slate-700">
                          {PLATFORM_PERMISSION_LABELS[perm].label}
                        </span>
                        <span className="block text-[11px] text-slate-500">
                          {PLATFORM_PERMISSION_LABELS[perm].description}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800">
                Saving an invitation does <strong>not</strong> send an email or grant Google OAuth access. To allow sign-in, add the email to <code>SUPERADMIN_GOOGLE_EMAILS</code>.
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsInviteModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 transition-colors font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-[#3e83f7] text-white rounded-xl hover:bg-[#2563eb] transition-colors font-semibold shadow-xs flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  <span>Save Invitation</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage Permissions Modal */}
      {selectedUserForPerms && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl border border-slate-100 overflow-hidden max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-2xl bg-sky-50 text-[#3e83f7] flex items-center justify-center">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Manage Privileges</h3>
                  <p className="text-xs text-slate-400">
                    {selectedUserForPerms.name} · {selectedUserForPerms.email}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedUserForPerms(null)}
                className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleUpdatePerms(e)} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Platform Role</label>
                  <select
                    value={editForm.role}
                    onChange={(e) =>
                      setEditForm({ ...editForm, role: e.target.value as PlatformRole })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                  >
                    {PLATFORM_ROLES.map((roleKey) => (
                      <option key={roleKey} value={roleKey}>
                        {PLATFORM_ROLE_LABELS[roleKey]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Account Status</label>
                  <select
                    value={editForm.status}
                    onChange={(e) =>
                      setEditForm({ ...editForm, status: e.target.value as PlatformStatus })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                  >
                    {PLATFORM_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {getStatusMeta(st).label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-2">
                  Assigned Permissions (enforced live on backend APIs)
                </label>
                <div className="space-y-2 border border-slate-200 rounded-xl p-3 bg-slate-50/50">
                  {PLATFORM_PERMISSIONS.map((perm) => (
                    <label
                      key={perm}
                      className="flex items-start gap-2.5 cursor-pointer select-none"
                    >
                      <input
                        type="checkbox"
                        checked={editForm.permissions.includes(perm)}
                        onChange={() =>
                          setEditForm({
                            ...editForm,
                            permissions: togglePermission(editForm.permissions, perm),
                          })
                        }
                        className="mt-0.5 rounded border-slate-300 text-[#3e83f7]"
                      />
                      <span>
                        <span className="block font-semibold text-slate-700">
                          {PLATFORM_PERMISSION_LABELS[perm].label}
                        </span>
                        <span className="block text-[11px] text-slate-500">
                          {PLATFORM_PERMISSION_LABELS[perm].description}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-[11px] text-sky-900">
                Saving changes immediately revokes active sessions and refresh tokens for this user. Changes are written to the platform audit log.
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedUserForPerms(null)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 transition-colors font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-[#3e83f7] text-white rounded-xl hover:bg-[#2563eb] transition-colors font-semibold shadow-xs flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  <span>Update Permissions</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
