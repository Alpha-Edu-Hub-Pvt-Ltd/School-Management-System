/** True when a stored value is an R2 object key (not a legacy URL or base64). */
export function isR2Key(value: string | null | undefined): boolean {
  return !!value && value.startsWith('institutions/');
}

/** True when a key belongs to the given tenant and has no path tricks. */
export function isTenantKey(key: string, tenantId: string): boolean {
  return (
    key.startsWith(`institutions/${tenantId}/`) &&
    !key.includes('..') &&
    !key.includes('//')
  );
}

/** True when a key belongs to the tenant and sits inside the given folder. */
export function isTenantFolderKey(key: string, tenantId: string, folder: string): boolean {
  return isTenantKey(key, tenantId) && key.startsWith(`institutions/${tenantId}/${folder}/`);
}