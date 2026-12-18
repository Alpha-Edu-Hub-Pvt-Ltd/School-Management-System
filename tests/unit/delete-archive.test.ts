import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ArchiveRecordBodySchema,
  ArchiveRecordIdSchema,
  ArchiveRecordParamsSchema,
  matchesDeleteConfirmation,
} from '@/lib/validations/archive';
import { translations } from '@/lib/i18n';

test('ArchiveRecordIdSchema and ArchiveRecordParamsSchema accept valid UUIDs and reject malformed or oversized inputs', () => {
  const validId = '11111111-1111-4111-8111-111111111111';
  assert.equal(ArchiveRecordIdSchema.safeParse(validId).success, true);
  assert.equal(ArchiveRecordIdSchema.safeParse(`  ${validId.toUpperCase()}  `).success, true);
  assert.equal(ArchiveRecordParamsSchema.safeParse({ id: validId }).success, true);

  const invalidCases = [
    '',
    '   ',
    'not-a-uuid',
    'FAC-2026-001',
    '11111111-1111-4111-8111-11111111111',
    `${validId}-extra`,
    'a'.repeat(128),
    "11111111-1111-4111-8111-111111111111' OR '1'='1",
  ];

  for (const invalid of invalidCases) {
    assert.equal(
      ArchiveRecordIdSchema.safeParse(invalid).success,
      false,
      `Expected id "${invalid}" to be rejected`
    );
    assert.equal(
      ArchiveRecordParamsSchema.safeParse({ id: invalid }).success,
      false,
      `Expected params id "${invalid}" to be rejected`
    );
  }
});

test('ArchiveRecordBodySchema accepts empty/valid confirmName and rejects spoofed or invalid fields', () => {
  assert.equal(ArchiveRecordBodySchema.safeParse({}).success, true);
  assert.equal(ArchiveRecordBodySchema.safeParse({ confirmName: 'Aarav Sharma' }).success, true);

  assert.equal(ArchiveRecordBodySchema.safeParse({ confirmName: '' }).success, false);
  assert.equal(ArchiveRecordBodySchema.safeParse({ confirmName: '   ' }).success, false);
  assert.equal(ArchiveRecordBodySchema.safeParse({ confirmName: 'a'.repeat(256) }).success, false);
  assert.equal(
    ArchiveRecordBodySchema.safeParse({ tenantId: '22222222-2222-4222-8222-222222222222' }).success,
    false
  );
});

test('matchesDeleteConfirmation requires an exact case-sensitive match against the entity name', () => {
  assert.equal(matchesDeleteConfirmation('Aarav Sharma', 'Aarav Sharma'), true);
  assert.equal(matchesDeleteConfirmation('  Aarav Sharma  ', 'Aarav Sharma'), true);
  assert.equal(matchesDeleteConfirmation('Dr. Meera Nair', 'Dr. Meera Nair'), true);

  assert.equal(matchesDeleteConfirmation('aarav sharma', 'Aarav Sharma'), false);
  assert.equal(matchesDeleteConfirmation('AARAV SHARMA', 'Aarav Sharma'), false);
  assert.equal(matchesDeleteConfirmation('Aarav', 'Aarav Sharma'), false);
  assert.equal(matchesDeleteConfirmation('Aarav  Sharma', 'Aarav Sharma'), false);
  assert.equal(matchesDeleteConfirmation('', 'Aarav Sharma'), false);
  assert.equal(matchesDeleteConfirmation('   ', 'Aarav Sharma'), false);
  assert.equal(matchesDeleteConfirmation('', ''), false);
  assert.equal(matchesDeleteConfirmation('   ', '   '), false);
});

test('i18n dictionaries for en and kn include all required delete confirmation keys', () => {
  for (const lang of ['en', 'kn'] as const) {
    const dict = translations[lang];
    assert.ok(dict.common.delete.trim().length > 0);
    assert.ok(dict.common.cancel.trim().length > 0);
    assert.ok(dict.common.deleting.trim().length > 0);
    assert.ok(dict.common.close.trim().length > 0);

    for (const section of ['students', 'staff'] as const) {
      const del = dict[section].delete;
      assert.ok(del.title.includes('{name}'), `${lang}.${section}.delete.title must include {name}`);
      assert.ok(
        del.confirmInstruction.includes('{name}'),
        `${lang}.${section}.delete.confirmInstruction must include {name}`
      );
      assert.ok(del.button.trim().length > 0);
      assert.ok(del.confirmButton.trim().length > 0);
      assert.ok(del.note.trim().length > 0);
      assert.ok(del.success.trim().length > 0);
      assert.ok(del.error.trim().length > 0);
    }
  }
});
