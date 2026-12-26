'use client';

import React from 'react';
import Link from 'next/link';
import { ShieldOff, ArrowLeft, Lock } from 'lucide-react';
import { MODULE_REGISTRY, type ModuleKey } from '@/lib/auth/module-registry';

export interface ModuleDisabledStateProps {
  moduleKey?: ModuleKey | string;
  title?: string;
  description?: string;
  variant?: 'module_disabled' | 'forbidden';
  backHref?: string;
  backLabel?: string;
}

export const ModuleDisabledState: React.FC<ModuleDisabledStateProps> = ({
  moduleKey,
  title,
  description,
  variant = 'module_disabled',
  backHref = '/institution',
  backLabel = 'Back to Dashboard',
}) => {
  const meta =
    moduleKey && moduleKey in MODULE_REGISTRY
      ? MODULE_REGISTRY[moduleKey as ModuleKey]
      : undefined;

  const heading =
    title ||
    (variant === 'forbidden'
      ? 'Access Restricted'
      : `${meta?.label || 'Module'} Not Enabled`);

  const body =
    description ||
    (variant === 'forbidden'
      ? 'Your current role does not have permission to view this workspace. Contact your Institution Admin if you need access.'
      : 'This module has not been activated for your institution by Alpha Edu Hub Super Admin. Existing historical records remain safely preserved.');

  const Icon = variant === 'forbidden' ? Lock : ShieldOff;

  return (
    <div className="flex min-h-[360px] w-full items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200/80 bg-white p-8 text-center shadow-sm">
        <div
          className={`mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl ${
            variant === 'forbidden'
              ? 'bg-amber-50 text-amber-600'
              : 'bg-slate-100 text-slate-600'
          }`}
        >
          <Icon className="h-7 w-7" strokeWidth={1.75} />
        </div>
        <h2 className="text-lg font-semibold text-slate-900">{heading}</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">{body}</p>
        {meta && variant === 'module_disabled' && (
          <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
            Module key: <code className="font-mono text-slate-800">{meta.key}</code>
          </div>
        )}
        <div className="mt-6 flex items-center justify-center">
          <Link
            href={backHref}
            className="inline-flex items-center gap-2 rounded-xl bg-[#185adb] px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-[#144bb8]"
          >
            <ArrowLeft className="h-4 w-4" />
            {backLabel}
          </Link>
        </div>
      </div>
    </div>
  );
};

export default ModuleDisabledState;
