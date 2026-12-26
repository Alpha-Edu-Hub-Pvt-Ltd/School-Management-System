/**
 * Secure End-to-End Logout Utility for Alpha Edu Hub
 *
 * 1. Calls server-side /api/auth/logout to revoke server sessions & delete HTTP-only cookies
 * 2. Revokes Supabase client session if available
 * 3. Clears all client-side auth cookies across root and domain
 * 4. Flushes sessionStorage and auth keys in localStorage
 * 5. Executes a non-cached hard redirect to /login
 */
export async function performSecureLogout(redirectTo: string = '/login'): Promise<void> {
  // 1. Notify server endpoint to revoke tokens and expire HTTP-only cookies
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
    }).catch(() => {});
  } catch {}

  // 2. Sign out Supabase auth session if configured in client
  try {
    if (typeof window !== 'undefined') {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
      const supabaseKey =
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
        '';
      if (supabaseUrl && supabaseKey) {
        const { createClient } = await import('@supabase/supabase-js');
        const supabase = createClient(supabaseUrl, supabaseKey);
        await supabase.auth.signOut().catch(() => {});
      }
    }
  } catch {}

  // 3. Purge all client-readable auth cookies synchronously
  try {
    if (typeof document !== 'undefined') {
      const authCookies = [
        'session_token',
        'alpha_session',
        'alpha_active_institution_id',
        'alpha_workspace',
        'aeh_session',
        'auth_token',
        'sb-access-token',
        'sb-refresh-token',
      ];
      authCookies.forEach((cookieName) => {
        document.cookie = `${cookieName}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; max-age=0; SameSite=Lax`;
        if (typeof window !== 'undefined' && window.location.hostname) {
          document.cookie = `${cookieName}=; path=/; domain=${window.location.hostname}; expires=Thu, 01 Jan 1970 00:00:00 GMT; max-age=0; SameSite=Lax`;
        }
      });
    }
  } catch {}

  try {
    const instCtx = await import('@/context/InstitutionContext');
    instCtx.clearInstitutionClientCache?.();
  } catch {}

  // 4. Purge client storage caches
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.clear();
    }
    if (typeof localStorage !== 'undefined') {
      Object.keys(localStorage).forEach((key) => {
        if (key.includes('supabase') || key.includes('auth') || key.includes('session') || key.includes('user')) {
          localStorage.removeItem(key);
        }
      });
    }
  } catch {}

  // 5. Hard navigate to login page, replacing history
  if (typeof window !== 'undefined') {
    window.location.replace(redirectTo);
  }
}
