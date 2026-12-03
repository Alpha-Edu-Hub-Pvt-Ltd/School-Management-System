/**
 * Strips credential secrets (bcrypt hash and any legacy plaintext temporary_password)
 * from account_access JSONB payloads before returning records from API responses.
 */
export function sanitizeAccountAccess(accountAccess: unknown): Record<string, any> | unknown {
  if (!accountAccess) return accountAccess;
  let parsed = accountAccess;
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return accountAccess;
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return parsed;
  }
  const { password_hash: _hash, temporary_password: _temp, ...safeAccess } = parsed as Record<string, any>;
  return safeAccess;
}

export function sanitizeRecordAccountAccess<T extends Record<string, any>>(record: T): T {
  if (!record || typeof record !== 'object' || !('account_access' in record)) {
    return record;
  }
  return {
    ...record,
    account_access: sanitizeAccountAccess(record.account_access),
  };
}
