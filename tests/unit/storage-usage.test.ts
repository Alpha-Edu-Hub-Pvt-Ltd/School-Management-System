import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_INSTITUTION_STORAGE_GB,
  formatStorageBytes,
  resolveInstitutionStorageQuotaGb,
} from '@/lib/storage/usage';

describe('institution storage usage helpers', () => {
  it('defaults storage quota to 100 GB when unset or invalid', () => {
    assert.equal(resolveInstitutionStorageQuotaGb(null), DEFAULT_INSTITUTION_STORAGE_GB);
    assert.equal(resolveInstitutionStorageQuotaGb({}), 100);
    assert.equal(resolveInstitutionStorageQuotaGb('not-json'), 100);
    assert.equal(resolveInstitutionStorageQuotaGb({ max_storage_gb: -5 }), 100);
    assert.equal(resolveInstitutionStorageQuotaGb({ max_storage_gb: 0 }), 100);
  });

  it('reads extended storage quota from notes JSON or metadata object', () => {
    assert.equal(resolveInstitutionStorageQuotaGb({ max_storage_gb: 250 }), 250);
    assert.equal(
      resolveInstitutionStorageQuotaGb(JSON.stringify({ max_storage_gb: 500 })),
      500
    );
  });

  it('formats byte counts cleanly in MB and GB', () => {
    assert.equal(formatStorageBytes(0), '0 MB');
    assert.equal(formatStorageBytes(512 * 1024), '0.5 MB');
    assert.equal(formatStorageBytes(12.5 * 1024 * 1024), '12.5 MB');
    assert.equal(formatStorageBytes(2.5 * 1024 * 1024 * 1024), '2.50 GB');
  });
});
