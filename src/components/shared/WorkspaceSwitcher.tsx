'use client';

import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check, Briefcase } from 'lucide-react';
import { useRouter } from 'next/navigation';

export interface WorkspaceOption {
  key: string;
  label: string;
  href: string;
  roleSlug?: string;
}

export interface WorkspaceSwitcherProps {
  workspaces: WorkspaceOption[];
  activeWorkspace?: string | null;
  onSwitch?: (workspaceKey: string) => Promise<void> | void;
  className?: string;
}

/**
 * Compact header switcher for multi-role employees (e.g. Teacher + Exam Controller).
 * Renders nothing when a user has 0 or 1 authorized workspace.
 */
export const WorkspaceSwitcher: React.FC<WorkspaceSwitcherProps> = ({
  workspaces,
  activeWorkspace,
  onSwitch,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (!workspaces || workspaces.length <= 1) return null;

  const current =
    workspaces.find((w) => w.key === activeWorkspace) || workspaces[0];

  const handleSelect = async (option: WorkspaceOption) => {
    setOpen(false);
    if (option.key === current?.key) return;
    setSwitching(option.key);
    try {
      if (onSwitch) {
        await onSwitch(option.key);
      } else {
        const res = await fetch('/api/auth/workspace', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ workspace: option.key }),
        });
        if (res.ok) {
          router.push(option.href);
          router.refresh();
        }
      }
    } finally {
      setSwitching(null);
    }
  };

  return (
    <div ref={menuRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        disabled={Boolean(switching)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition hover:border-[#3e83f7]/50 hover:text-[#185adb] disabled:opacity-60"
      >
        <Briefcase className="h-3.5 w-3.5 text-[#185adb]" />
        <span className="max-w-[140px] truncate">
          {switching ? 'Switching...' : current?.label || 'Workspace'}
        </span>
        <ChevronDown className={`h-3.5 w-3.5 transition ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute right-0 z-50 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg"
        >
          <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Switch Workspace
          </div>
          {workspaces.map((option) => {
            const isActive = option.key === current?.key;
            return (
              <button
                key={option.key}
                type="button"
                role="option"
                aria-selected={isActive}
                onClick={() => handleSelect(option)}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${
                  isActive
                    ? 'bg-[#185adb]/10 font-semibold text-[#185adb]'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="truncate">{option.label}</span>
                {isActive && <Check className="h-3.5 w-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default WorkspaceSwitcher;
