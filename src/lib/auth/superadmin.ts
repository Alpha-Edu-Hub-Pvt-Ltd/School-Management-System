export function getAuthorizedSuperAdminEmails(): Set<string> {
  return new Set((process.env.SUPERADMIN_GOOGLE_EMAILS ?? '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean));
}

export function isAuthorizedSuperAdminEmail(email: string | null | undefined): boolean {
  return Boolean(email && getAuthorizedSuperAdminEmails().has(email.trim().toLowerCase()));
}
