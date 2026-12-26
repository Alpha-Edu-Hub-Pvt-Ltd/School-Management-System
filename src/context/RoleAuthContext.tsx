'use client';

import React, { createContext, useContext, useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { UserRole, Permission, ROLE_PERMISSIONS } from '@/lib/auth/rbac';
import type { UserSession } from '@/lib/auth/rbac';
import { getDefaultModuleState, type ModuleKey } from '@/lib/auth/module-registry';
import type { WorkspaceOption } from '@/components/shared/WorkspaceSwitcher';
import { useToast } from './ToastContext';

interface RoleAuthContextType {
  user: (Pick<UserSession, 'userId' | 'name' | 'email' | 'role'> & { isRootOwner?: boolean; institutionId?: string | null }) | null;
  role: UserRole | null;
  isRootOwner: boolean;
  permissions: readonly Permission[];
  erpPermissions: readonly string[];
  enabledModules: Record<string, boolean>;
  roleSlugs: readonly string[];
  workspaces: WorkspaceOption[];
  activeWorkspace: string | null;
  hasPerm: (perm: Permission) => boolean;
  hasErpPerm: (permCode: string | string[], mode?: 'any' | 'all') => boolean;
  isModuleEnabled: (moduleKey: ModuleKey) => boolean;
  switchRole: (role: UserRole) => Promise<void>;
  switchWorkspace: (workspaceKey: string) => Promise<void>;
  refreshSession: () => Promise<void>;
  isLoading: boolean;
}

const RoleAuthContext = createContext<RoleAuthContextType | undefined>(undefined);

const UnauthorizedAlertHandler: React.FC = () => {
  const searchParams = useSearchParams();
  const { error } = useToast();

  useEffect(() => {
    if (searchParams.get('unauthorized') === '1') {
      error('Access Restricted: Your active role does not possess permissions for that portal.');
    }
  }, [searchParams, error]);

  return null;
};

export const RoleAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<RoleAuthContextType['user']>(null);
  const [erpPermissions, setErpPermissions] = useState<string[]>([]);
  const [enabledModules, setEnabledModules] = useState<Record<string, boolean>>({});
  const [roleSlugs, setRoleSlugs] = useState<string[]>([]);
  const [workspaces, setWorkspaces] = useState<WorkspaceOption[]>([]);
  const [activeWorkspace, setActiveWorkspace] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();
  const { success, error: toastError } = useToast();

  const applySessionPayload = (data: any) => {
    if (data?.success && data?.authenticated && data?.user) {
      setUser(data.user);
      setErpPermissions(Array.isArray(data.erpPermissions) ? data.erpPermissions : []);
      setEnabledModules(data.enabledModules && typeof data.enabledModules === 'object' ? data.enabledModules : {});
      setRoleSlugs(Array.isArray(data.roleSlugs) ? data.roleSlugs : []);
      setWorkspaces(Array.isArray(data.workspaces) ? data.workspaces : []);
      setActiveWorkspace(typeof data.activeWorkspace === 'string' ? data.activeWorkspace : null);
    } else {
      setUser(null);
      setErpPermissions([]);
      setEnabledModules({});
      setRoleSlugs([]);
      setWorkspaces([]);
      setActiveWorkspace(null);
    }
  };

  const fetchSession = async () => {
    try {
      let res = await fetch('/api/auth/session', { cache: 'no-store' });
      let data = await res.json();

      if (data.success && !data.authenticated && data.refreshAvailable === true) {
        const refresh = await fetch('/api/auth/refresh', {
          method: 'POST',
          cache: 'no-store',
        });
        if (refresh.ok) {
          res = await fetch('/api/auth/session', { cache: 'no-store' });
          data = await res.json();
        }
      }

      applySessionPayload(data);
    } catch (err) {
      console.error('Failed to load role auth session:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchSession();
  }, []);

  const permissions = user ? ROLE_PERMISSIONS[user.role] ?? [] : [];

  const hasPerm = (perm: Permission): boolean => {
    return permissions.includes(perm);
  };

  const hasErpPerm = (permCode: string | string[], mode: 'any' | 'all' = 'any'): boolean => {
    if (!user) return false;
    if (user.role === 'super_admin' || user.role === 'institution_admin') return true;
    const set = new Set(erpPermissions);
    if (set.has('*')) return true;
    const list = Array.isArray(permCode) ? permCode : [permCode];
    const check = (code: string) => {
      if (set.has(code)) return true;
      const mod = code.split(':')[0];
      return Boolean(mod && set.has(`${mod}:*`));
    };
    return mode === 'all' ? list.every(check) : list.some(check);
  };

  const isModuleEnabled = (moduleKey: ModuleKey): boolean => {
    if (Object.prototype.hasOwnProperty.call(enabledModules, moduleKey)) {
      return enabledModules[moduleKey] === true;
    }
    return getDefaultModuleState(moduleKey);
  };

  const switchRole = async (targetRole: UserRole) => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/auth/switch-role', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: targetRole }),
      });
      const data = await res.json();

      if (data.success && data.user) {
        setUser(data.user);
        success(`Active Security Context switched to: ${targetRole.replace('_', ' ').toUpperCase()}`);
        if (data.destinationUrl) {
          router.push(data.destinationUrl);
        }
      } else {
        toastError(data.error || 'Failed to switch role');
      }
    } catch {
      toastError('Network error during role authentication transition');
    } finally {
      setIsLoading(false);
    }
  };

  const switchWorkspace = async (workspaceKey: string) => {
    try {
      const res = await fetch('/api/auth/workspace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspace: workspaceKey }),
      });
      const data = await res.json();
      if (data.success && data.destinationUrl) {
        setActiveWorkspace(data.activeWorkspace || workspaceKey);
        router.push(data.destinationUrl);
        router.refresh();
      } else {
        toastError(data.error || 'Unable to switch workspace');
      }
    } catch {
      toastError('Network error switching workspace');
    }
  };

  return (
    <RoleAuthContext.Provider
      value={{
        user,
        role: user?.role ?? null,
        isRootOwner: Boolean(user?.isRootOwner),
        permissions,
        erpPermissions,
        enabledModules,
        roleSlugs,
        workspaces,
        activeWorkspace,
        hasPerm,
        hasErpPerm,
        isModuleEnabled,
        switchRole,
        switchWorkspace,
        refreshSession: fetchSession,
        isLoading,
      }}
    >
      <Suspense fallback={null}>
        <UnauthorizedAlertHandler />
      </Suspense>
      {children}
    </RoleAuthContext.Provider>
  );
};

export const useRoleAuth = () => {
  const context = useContext(RoleAuthContext);
  if (!context) {
    throw new Error('useRoleAuth must be used within a RoleAuthProvider');
  }
  return context;
};
