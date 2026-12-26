'use client';

import React, { useEffect, useState } from 'react';
import { X, Save, ShieldAlert, Loader2, KeyRound } from 'lucide-react';
import type { RoleRecord } from './RoleMatrixEditor';

interface StaffRolesDrawerProps {
  staffId: string;
  staffName: string;
  roles: RoleRecord[];
  onClose: () => void;
  onSaved?: () => void;
}

export const StaffRolesDrawer: React.FC<StaffRolesDrawerProps> = ({
  staffId,
  staffName,
  roles,
  onClose,
  onSaved,
}) => {
  const [selectedRoleIds, setSelectedRoleIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(`/api/institution/staff/${staffId}/roles`, { cache: 'no-store' });
        const data = await res.json();
        if (active && res.ok && data.success) {
          setSelectedRoleIds(new Set((data.assignments || []).map((a: any) => a.role_id)));
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [staffId]);

  const toggle = (roleId: string) => {
    setSelectedRoleIds((prev) => {
      const next = new Set(prev);
      if (next.has(roleId)) next.delete(roleId);
      else next.add(roleId);
      return next;
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const list = Array.from(selectedRoleIds).map((role_id, idx) => ({
        role_id,
        is_primary: idx === 0,
      }));
      const res = await fetch(`/api/institution/staff/${staffId}/roles`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignments: list }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setMessage('Role assignments saved, active sessions revoked, and cache invalidated.');
        onSaved?.();
      } else {
        setMessage(data.error || 'Failed to update roles.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRevoke = async () => {
    setRevoking(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/institution/staff/${staffId}/access`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revoke_sessions: true, status: 'suspended' }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setMessage('Staff access suspended and all active sessions revoked.');
        onSaved?.();
      } else {
        setMessage(data.error || 'Failed to suspend staff access.');
      }
    } finally {
      setRevoking(false);
    }
  };

  const handleResetInvite = async () => {
    setResetting(true);
    setMessage(null);
    setInviteUrl(null);
    try {
      const res = await fetch(`/api/institution/staff/${staffId}/invite`, { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.success) {
        setInviteUrl(data.inviteUrl || null);
        setMessage('Access reset: old sessions revoked and new 48h password setup link generated.');
        onSaved?.();
      } else {
        setMessage(data.error || 'Failed to reset access.');
      }
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
      <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Manage Staff Access</h3>
            <p className="text-xs text-slate-500">{staffName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {message && (
            <div className="mb-4 rounded-xl bg-blue-50 px-3 py-2 text-xs font-medium text-[#185adb]">
              {message}
            </div>
          )}
          {inviteUrl && (
            <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-[11px] text-emerald-900 break-all">
              <strong className="block mb-1">48h Password Setup Link:</strong>
              <code className="font-mono">{inviteUrl}</code>
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-10 text-xs text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading assigned roles...
            </div>
          ) : (
            <div className="space-y-2">
              {roles
                .filter((r) => !['super_admin', 'institution_admin'].includes(r.slug))
                .map((r) => (
                  <label
                    key={r.id}
                    className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3 hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={selectedRoleIds.has(r.id)}
                      onChange={() => toggle(r.id)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#185adb]"
                    />
                    <div>
                      <div className="text-xs font-semibold text-slate-900">{r.name}</div>
                      <div className="text-[11px] text-slate-500">
                        Workspace: {r.workspace_key}
                      </div>
                    </div>
                  </label>
                ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 p-4">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleRevoke}
              disabled={revoking}
              className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2.5 py-2 text-[11px] font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Suspend
            </button>
            <button
              type="button"
              onClick={handleResetInvite}
              disabled={resetting}
              className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-60"
            >
              <KeyRound className="h-3.5 w-3.5" />
              Reset Link
            </button>
          </div>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#185adb] px-4 py-2 text-xs font-semibold text-white hover:bg-[#144bb8] disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Save Roles
          </button>
        </div>
      </div>
    </div>
  );
};

export default StaffRolesDrawer;
