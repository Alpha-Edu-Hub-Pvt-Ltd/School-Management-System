'use client';

import React from 'react';
import { getDefaultModuleState, type ModuleKey } from '@/lib/auth/module-registry';
import { useInstitution } from '@/context/InstitutionContext';
import { ModuleDisabledState } from './ModuleDisabledState';

export interface ModuleGateProps {
  moduleKey: ModuleKey;
  /** Optional explicit override map from RoleAuthContext or server props */
  enabledModules?: Record<string, boolean> | null;
  fallback?: React.ReactNode;
  backHref?: string;
  children: React.ReactNode;
}

export function isModuleEnabledFromMap(
  moduleKey: ModuleKey,
  features?: Record<string, unknown> | null
): boolean {
  if (features && typeof features[moduleKey] === 'boolean') {
    return features[moduleKey] as boolean;
  }
  return getDefaultModuleState(moduleKey);
}

/**
 * UI guard that hides/blocks content when an ERP module is disabled for the institution.
 * UX safeguard only — backend APIs enforce module gates independently.
 */
export const ModuleGate: React.FC<ModuleGateProps> = ({
  moduleKey,
  enabledModules,
  fallback,
  backHref,
  children,
}) => {
  const { institution } = useInstitution();
  const features =
    enabledModules ??
    ((institution as unknown as { features?: Record<string, unknown> | null } | null)?.features ??
      null);

  const enabled = isModuleEnabledFromMap(moduleKey, features);
  if (!enabled) {
    return fallback !== undefined ? (
      <>{fallback}</>
    ) : (
      <ModuleDisabledState moduleKey={moduleKey} backHref={backHref} />
    );
  }

  return <>{children}</>;
};

export default ModuleGate;
