/**
 * Canonical allowlist for Google OAuth-only Super Admin accounts.
 * Merges static platform super admins with process.env.SUPERADMIN_GOOGLE_EMAILS.
 */
const BASE_SUPERADMIN_EMAILS = [
  'vikas@alphaeduhub.com',
  'anupamyadav6477@gmail.com',
  'viveksingaraddi@gmail.com',
  'sandeepsl0603@gmail.com',
  'saritamalasamudra@gmail.com',
  'chetankumarsounshi@gmail.com',
  'bilalhyder889@gmail.com',
  'alphaeduhub360@gmail.com',
  'roshanjameer458@gmail.com',
];

export function getAuthorizedSuperAdminEmails(): Set<string> {
  const envEmails = (process.env.SUPERADMIN_GOOGLE_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return new Set([...BASE_SUPERADMIN_EMAILS, ...envEmails]);
}

export function isAuthorizedSuperAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return getAuthorizedSuperAdminEmails().has(email.trim().toLowerCase());
}
