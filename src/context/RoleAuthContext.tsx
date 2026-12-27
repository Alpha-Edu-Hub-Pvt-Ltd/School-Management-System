'use client';

import React, { createContext, useContext, useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { UserRole, Permission, ROLE_PERMISSIONS } from '@/lib/auth/rbac';
import type { UserSession } from '@/lib/auth/rbac';
import { useToast } from './ToastContext';

interface RoleAuthContextType {
  user: (Pick<UserSession, 'userId' | 'name' | 'email' | 'role'> & {
    isRootOwner?: boolean;
    mustChangePassword?: boolean;
  }) | null;
  role: UserRole | null;
  isRootOwner: boolean;
  permissions: readonly Permission[];
  hasPerm: (perm: Permission) => boolean;
  switchRole: (role: UserRole) => Promise<void>;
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

let inFlightSessionFetch: Promise<any> | null = null;

async function fetchSessionDeduplicated() {
  if (!inFlightSessionFetch) {
    inFlightSessionFetch = (async () => {
      let res = await fetch('/api/auth/session', { cache: 'no-store' });
      let data = await res.json();

      // If the access JWT has expired but the HttpOnly refresh cookie is still
      // valid, rotate it once and retry session resolution without interrupting
      // the current portal.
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
      return data;
    })().finally(() => {
      inFlightSessionFetch = null;
    });
  }
  return inFlightSessionFetch;
}

export const RoleAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<RoleAuthContextType['user']>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();
  const { success, error: toastError } = useToast();

  const fetchSession = async () => {
    try {
      const data = await fetchSessionDeduplicated();
      setUser(data.success && data.authenticated ? data.user : null);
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
    } catch (err: any) {
      toastError('Network error during role authentication transition');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <RoleAuthContext.Provider
      value={{
        user,
        role: user?.role ?? null,
        isRootOwner: Boolean(user?.isRootOwner),
        permissions,
        hasPerm,
        switchRole,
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

export const useRoleAuth = (): RoleAuthContextType => {
  const ctx = useContext(RoleAuthContext);
  if (!ctx) {
    throw new Error('useRoleAuth must be used within a RoleAuthProvider');
  }
  return ctx;
};
