'use client';

import React, { useState } from 'react';
import { Shield, Save, Plus, Loader2 } from 'lucide-react';

export interface RoleRecord {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  workspace_key: string;
  is_system: boolean;
  permission_codes: string[];
  assigned_staff_count?: number;
}

export interface PermissionCatalogItem {
  id: string;
  code: string;
  module_key: string;
  action: string;
  is_sensitive: boolean;
}

interface RoleMatrixEditorProps {
  roles: RoleRecord[];
  catalog: PermissionCatalogItem[];
  onRefresh: () => Promise<void>;
}

const ACTIONS = ['view', 'create', 'edit', 'archive', 'approve', 'reject', 'export', 'print', 'publish', 'manage'];

export const RoleMatrixEditor: React.FC<RoleMatrixEditorProps> = ({
  roles,
  catalog,
  onRefresh,
}) => {
  const [selectedId, setSelectedId] = useState<string>(roles[0]?.id || '');
  const [draftPerms, setDraftPerms] = useState<Set<string>>(new Set(roles[0]?.permission_codes || []));
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newWorkspace, setNewWorkspace] = useState('institution');
  const [feedback, setFeedback] = useState<string | null>(null);

  const selected = roles.find((r) => r.id === selectedId) || roles[0];

  const selectRole = (role: RoleRecord) => {
    setSelectedId(role.id);
    setDraftPerms(new Set(role.permission_codes || []));
    setFeedback(null);
  };

  const togglePerm = (code: string) => {
    if (selected?.is_system) return;
    setDraftPerms((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  const modules = Array.from(new Set(catalog.map((c) => c.module_key))).sort();

  const handleSave = async () => {
    if (!selected || selected.is_system) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/institution/roles/${selected.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ permission_codes: Array.from(draftPerms) }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setFeedback('Permissions saved and active sessions invalidated.');
        await onRefresh();
      } else {
        setFeedback(data.error || 'Failed to save role permissions.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/institution/roles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName.trim(),
          workspace_key: newWorkspace,
          permission_codes: [],
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setNewName('');
        setFeedback(`Created custom role "${data.role.name}".`);
        await onRefresh();
        setSelectedId(data.role.id);
        setDraftPerms(new Set());
      } else {
        setFeedback(data.error || 'Could not create custom role.');
      }
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900">Roles</h3>
          <div className="mt-3 space-y-1.5">
            {roles.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => selectRole(r)}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition ${
                  selected?.id === r.id
                    ? 'bg-[#185adb]/10 font-semibold text-[#185adb]'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="truncate">{r.name}</span>
                <span className="ml-2 shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600">
                  {r.is_system ? 'System' : 'Custom'}
                </span>
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleCreateRole} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <Plus className="h-3.5 w-3.5" />
            New Custom Role
          </h4>
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="e.g. Fee Auditor"
            className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#185adb] focus:outline-none"
          />
          <select
            value={newWorkspace}
            onChange={(e) => setNewWorkspace(e.target.value)}
            className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#185adb] focus:outline-none"
          >
            <option value="institution">Institution Workspace</option>
            <option value="finance">Finance Workspace</option>
            <option value="admissions">Admissions Workspace</option>
            <option value="academics">Academics Workspace</option>
            <option value="examinations">Examinations Workspace</option>
            <option value="hr">HR Workspace</option>
            <option value="library">Library Workspace</option>
          </select>
          <button
            type="submit"
            disabled={creating || !newName.trim()}
            className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#185adb] px-3 py-2 text-xs font-semibold text-white hover:bg-[#144bb8] disabled:opacity-60"
          >
            {creating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Create Role
          </button>
        </form>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Shield className="h-4 w-4 text-[#185adb]" />
              {selected?.name || 'Select a role'}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {selected?.is_system
                ? 'System templates are read-only. Create a custom role to tailor permissions.'
                : 'Toggle granular module actions and save to bump permission version immediately.'}
            </p>
          </div>
          {!selected?.is_system && (
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#185adb] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#144bb8] disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Save Matrix
            </button>
          )}
        </div>

        {feedback && (
          <div className="mt-3 rounded-xl bg-blue-50 px-3 py-2 text-xs font-medium text-[#185adb]">
            {feedback}
          </div>
        )}

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] uppercase text-slate-400">
                <th className="py-2 pr-3 font-semibold">Module</th>
                {ACTIONS.map((a) => (
                  <th key={a} className="px-1.5 py-2 text-center font-semibold">
                    {a.slice(0, 4)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {modules.map((mod) => (
                <tr key={mod} className="hover:bg-slate-50/70">
                  <td className="py-2 pr-3 font-medium text-slate-800">{mod.replace(/_/g, ' ')}</td>
                  {ACTIONS.map((action) => {
                    const code = `${mod}:${action}`;
                    const checked = selected?.is_system
                      ? (selected.permission_codes || []).includes(code)
                      : draftPerms.has(code);
                    return (
                      <td key={code} className="px-1.5 py-2 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={Boolean(selected?.is_system)}
                          onChange={() => togglePerm(code)}
                          aria-label={code}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-[#185adb] focus:ring-[#185adb]"
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default RoleMatrixEditor;
