export const ROOT_OWNER_EMAIL = 'anupamyadav6477@gmail.com';
export const ROOT_OWNER_EMAILS = [
  'anupamyadav6477@gmail.com',
  'alphaeduhub360@gmail.com',
] as const;

export function getRootOwnerEmail(): string {
  return (process.env.ROOT_OWNER_EMAIL?.trim() || ROOT_OWNER_EMAIL).toLowerCase();
}

export function getRootOwnerEmails(): Set<string> {
  const envList = (process.env.ROOT_OWNER_EMAIL || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return new Set(
    envList.length > 0 ? envList : ROOT_OWNER_EMAILS.map((e) => e.toLowerCase())
  );
}

export function isRootOwnerEmail(email: string | null | undefined): boolean {
  return Boolean(email && getRootOwnerEmails().has(email.trim().toLowerCase()));
}

export function getAuthorizedSuperAdminEmails(): Set<string> {
  return new Set((process.env.SUPERADMIN_GOOGLE_EMAILS ?? '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean));
}

export function isAuthorizedSuperAdminEmail(email: string | null | undefined): boolean {
  return Boolean(email && getAuthorizedSuperAdminEmails().has(email.trim().toLowerCase()));
}
