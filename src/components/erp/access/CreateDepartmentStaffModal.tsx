'use client';

import React, { useMemo, useState } from 'react';
import { X, UserPlus, Loader2, Copy, Check, ShieldCheck } from 'lucide-react';
import type { RoleRecord } from './RoleMatrixEditor';
import { isWorkspaceEnabledForTenant } from '@/lib/auth/staff-login';

interface CreateDepartmentStaffModalProps {
  roles: RoleRecord[];
  enabledModules: Record<string, boolean>;
  onClose: () => void;
  onCreated: () => void;
}

const ACTION_OPTIONS = ['view', 'create', 'edit', 'approve'] as const;

export const CreateDepartmentStaffModal: React.FC<CreateDepartmentStaffModalProps> = ({
  roles,
  enabledModules,
  onClose,
  onCreated,
}) => {
  const allowedRoles = useMemo(
    () =>
      roles.filter(
        (r) =>
          !['super_admin', 'institution_admin'].includes(r.slug) &&
          isWorkspaceEnabledForTenant(r.workspace_key, enabledModules)
      ),
    [roles, enabledModules]
  );

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [roleId, setRoleId] = useState(allowedRoles[0]?.id || '');
  const [selectedActions, setSelectedActions] = useState<Set<string>>(new Set(['view', 'create', 'edit']));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ loginId: string; inviteUrl: string; expiresAt: string } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const selectedRole = allowedRoles.find((r) => r.id === roleId) || null;

  const toggleAction = (action: string) => {
    setSelectedActions((prev) => {
      const next = new Set(prev);
      if (next.has(action)) next.delete(action);
      else next.add(action);
      return next;
    });
  };

  const handleCopy = async (val: string, key: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopied(key);
      setTimeout(() => setCopied(null), 2000);
    } catch {}
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!fullName.trim()) {
      setError('Full name is required.');
      return;
    }
    if (!selectedRole) {
      setError('Select an enabled department role.');
      return;
    }
    setSubmitting(true);
    try {
      const moduleKey = selectedRole.workspace_key === 'academics' ? 'core_academics' : selectedRole.workspace_key;
      const permissionCodes =
        moduleKey && !['teacher', 'institution'].includes(moduleKey)
          ? Array.from(selectedActions).map((a) => `${moduleKey}:${a}`)
          : [];

      const res = await fetch('/api/institution/staff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: fullName.trim(),
          email: email.trim() || undefined,
          phone: phone.trim() || undefined,
          department: selectedRole.name,
          department_slug: selectedRole.workspace_key || selectedRole.slug,
          designation: selectedRole.name,
          staff_type: selectedRole.workspace_key === 'teacher' ? 'Teacher' : 'Non-Teaching',
          role_id: selectedRole.id,
          permission_codes: permissionCodes,
          invite_mode: 'invite_link',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || 'Could not create department staff account.');
      } else {
        setResult({
          loginId: data.loginId || data.credentials?.username || '',
          inviteUrl: data.inviteUrl || '',
          expiresAt: data.inviteExpiresAt || '',
        });
        onCreated();
      }
    } catch {
      setError('Network error while creating account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-[#185adb]" />
            <div>
              <h3 className="text-base font-bold text-slate-900">Create Department Staff Account</h3>
              <p className="text-[11px] text-slate-500">
                Only modules enabled by Super Admin are selectable. Unique login ID generated server-side.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {result ? (
          <div className="space-y-4 p-5">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-950">
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-800">
                <ShieldCheck className="h-4 w-4" />
                Staff Account Created Successfully
              </div>
              <p className="mt-1">Share the generated Login ID and 48-hour password setup link securely with the employee.</p>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-500">Generated Login ID</div>
                  <code className="font-mono text-sm font-bold text-slate-900">{result.loginId}</code>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(result.loginId, 'login')}
                  className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
                >
                  {copied === 'login' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied === 'login' ? 'Copied' : 'Copy'}
                </button>
              </div>

              {result.inviteUrl && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-bold uppercase text-slate-500">48h Password Setup Link (Single-Use)</div>
                    <div className="truncate font-mono text-[11px] text-[#185adb]">{result.inviteUrl}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(result.inviteUrl, 'invite')}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
                  >
                    {copied === 'invite' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied === 'invite' ? 'Copied' : 'Copy'}
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-xl bg-[#185adb] py-2.5 text-xs font-bold text-white hover:bg-[#144bb8]"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 p-5 text-xs">
            {error && (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 font-medium text-red-700">
                {error}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block font-semibold text-slate-700">Full Name *</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Rohan Kulkarni"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 focus:border-[#185adb] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Email (optional)</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="For email invite (optional)"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 focus:border-[#185adb] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Phone (optional)</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 ..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 focus:border-[#185adb] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">Enabled Department & Role *</label>
              <select
                required
                value={roleId}
                onChange={(e) => setRoleId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 focus:border-[#185adb] focus:outline-none"
              >
                {allowedRoles.length === 0 ? (
                  <option value="">No enabled department roles</option>
                ) : (
                  allowedRoles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.workspace_key})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block font-semibold text-slate-700">Permitted Actions</label>
              <div className="flex flex-wrap gap-2">
                {ACTION_OPTIONS.map((action) => {
                  const active = selectedActions.has(action);
                  return (
                    <button
                      key={action}
                      type="button"
                      onClick={() => toggleAction(action)}
                      className={`rounded-full border px-3 py-1 font-semibold capitalize transition ${
                        active
                          ? 'border-[#185adb] bg-[#185adb] text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {action}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || allowedRoles.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#185adb] px-4 py-2 font-bold text-white hover:bg-[#144bb8] disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Create & Generate Invite
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default CreateDepartmentStaffModal;
