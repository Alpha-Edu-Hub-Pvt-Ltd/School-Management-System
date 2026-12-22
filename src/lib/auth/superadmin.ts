export function getRootOwnerEmail(): string {
  return (process.env.ROOT_OWNER_EMAIL || '').trim().toLowerCase();
}

export function isRootOwnerEmail(email: string | null | undefined): boolean {
  const configured = getRootOwnerEmail();
  return Boolean(configured && email && email.trim().toLowerCase() === configured);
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
