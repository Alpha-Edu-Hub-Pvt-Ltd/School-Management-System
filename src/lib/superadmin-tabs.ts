export const NAVIGATION_TABS = [
  'dashboard',
  'institutions',
  'onboarding',
  'payments',
  'analytics',
  'users',
  'settings',
  'audit-logs',
  'support',
  'backups',
  'destructive-finance',
  'root-audit',
] as const;

export type NavigationTab = (typeof NAVIGATION_TABS)[number];

export const DEFAULT_SUPERADMIN_TAB: NavigationTab = 'dashboard';

const VALID_TAB_SET: ReadonlySet<string> = new Set(NAVIGATION_TABS);

export const ROOT_OWNER_ONLY_TABS: ReadonlySet<NavigationTab> = new Set<NavigationTab>([
  'analytics',
  'users',
  'backups',
  'destructive-finance',
  'root-audit',
]);

export function isNavigationTab(value: string | null | undefined): value is NavigationTab {
  return typeof value === 'string' && VALID_TAB_SET.has(value);
}

/**
 * Resolves a raw `?tab=` query param into a safe `NavigationTab`.
 * During auth hydration (`isAuthLoading: true`), valid root-only tabs are
 * preserved so a Root Owner hard-refreshing e.g. `?tab=backups` is not
 * prematurely bounced to `dashboard` (views remain gated on `isRootOwner`).
 */
export function resolveSuperAdminTab(
  rawTab: string | null | undefined,
  options: { isRootOwner: boolean; isAuthLoading?: boolean }
): NavigationTab {
  const candidate = rawTab?.trim();
  if (!isNavigationTab(candidate)) {
    return DEFAULT_SUPERADMIN_TAB;
  }

  if (
    ROOT_OWNER_ONLY_TABS.has(candidate) &&
    !options.isRootOwner &&
    !options.isAuthLoading
  ) {
    return DEFAULT_SUPERADMIN_TAB;
  }

  return candidate;
}

export const PROVISION_QUERY_PARAM = 'provision';

/**
 * Builds the next URL for a Super Admin tab while preserving unrelated query
 * params. Removes `?tab=` when navigating to the default overview tab and
 * exits provisioning mode (`?provision=1`).
 */
export function buildSuperAdminTabUrl(
  pathname: string,
  currentSearchParams: URLSearchParams | string,
  tab: NavigationTab
): string {
  const params = new URLSearchParams(
    typeof currentSearchParams === 'string'
      ? currentSearchParams
      : currentSearchParams.toString()
  );

  params.delete(PROVISION_QUERY_PARAM);

  if (tab === DEFAULT_SUPERADMIN_TAB) {
    params.delete('tab');
  } else {
    params.set('tab', tab);
  }

  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}

/**
 * Builds the URL for opening or closing the Super Admin provisioning screen
 * while preserving the underlying `?tab=` and other search params.
 */
export function buildSuperAdminProvisionUrl(
  pathname: string,
  currentSearchParams: URLSearchParams | string,
  open: boolean
): string {
  const params = new URLSearchParams(
    typeof currentSearchParams === 'string'
      ? currentSearchParams
      : currentSearchParams.toString()
  );

  if (open) {
    params.set(PROVISION_QUERY_PARAM, '1');
  } else {
    params.delete(PROVISION_QUERY_PARAM);
  }

  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}
