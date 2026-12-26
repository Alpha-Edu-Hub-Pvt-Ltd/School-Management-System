export const ROOT_OWNER_EMAIL = 'anupamyadav6477@gmail.com';
export const MODULE_OWNER_EMAIL = 'alphaeduhub360@gmail.com';

export function getRootOwnerEmail(): string {
  return (process.env.ROOT_OWNER_EMAIL?.trim() || ROOT_OWNER_EMAIL).toLowerCase();
}

export function isRootOwnerEmail(email: string | null | undefined): boolean {
  return Boolean(email && email.trim().toLowerCase() === getRootOwnerEmail());
}

export function getModuleOwnerEmail(): string {
  return (process.env.MODULE_OWNER_EMAIL?.trim() || MODULE_OWNER_EMAIL).toLowerCase();
}

export function isModuleOwnerEmail(email: string | null | undefined): boolean {
  return Boolean(email && email.trim().toLowerCase() === getModuleOwnerEmail());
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
