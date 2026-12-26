'use client';

import React from 'react';
import { useRoleAuth } from '@/context/RoleAuthContext';
import { ModuleDisabledState } from './ModuleDisabledState';

export interface PermissionGateProps {
  /** One or more granular permission codes (e.g. 'finance:approve') */
  permission: string | string[];
  /** When array is supplied: 'any' (default) or 'all' */
  mode?: 'any' | 'all';
  /** Optional explicit permission set override (e.g. from server props or tests) */
  grantedPermissions?: readonly string[] | null;
  /** If true, renders full forbidden card instead of hiding silently */
  showForbiddenState?: boolean;
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

export function checkGranularPermissions(
  required: string | string[],
  granted: readonly string[],
  mode: 'any' | 'all' = 'any',
  isAdminBypass = false
): boolean {
  if (isAdminBypass) return true;
  const list = Array.isArray(required) ? required : [required];
  if (list.length === 0) return true;
  const set = new Set(granted);
  if (set.has('*')) return true;
  const matches = (code: string) => {
    if (set.has(code)) return true;
    const mod = code.split(':')[0];
    return Boolean(mod && set.has(`${mod}:*`));
  };
  return mode === 'all' ? list.every(matches) : list.some(matches);
}

/**
 * UI guard checking dynamic ERP permission codes (fail-closed).
 * Backend endpoints independently enforce 7-step authorization.
 */
export const PermissionGate: React.FC<PermissionGateProps> = ({
  permission,
  mode = 'any',
  grantedPermissions,
  showForbiddenState = false,
  fallback = null,
  children,
}) => {
  const auth = useRoleAuth();
  const extAuth = auth as unknown as { erpPermissions?: readonly string[] };
  const effectiveGranted =
    grantedPermissions ?? extAuth.erpPermissions ?? (auth.permissions as readonly string[]);
  const isAdminBypass = auth.role === 'super_admin' || auth.role === 'institution_admin';

  const allowed = checkGranularPermissions(permission, effectiveGranted, mode, isAdminBypass);
  if (!allowed) {
    if (fallback !== null) return <>{fallback}</>;
    if (showForbiddenState) {
      return <ModuleDisabledState variant="forbidden" />;
    }
    return null;
  }

  return <>{children}</>;
};

export default PermissionGate;
