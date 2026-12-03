import test from 'node:test';
import assert from 'node:assert/strict';

import { signSupabaseMobileClaim } from '@/lib/auth/mobileSupabaseClaim';
import { dispatchInstitutionalPush } from '../../insititutional-stuct/src/lib/pushNotifications';

test('signSupabaseMobileClaim returns null when userId or institutionId is absent', async () => {
  const noInst = await signSupabaseMobileClaim({
    userId: '11111111-1111-4111-8111-111111111111',
    institutionId: null,
    role: 'STUDENT',
  });
  assert.equal(noInst, null);

  const noUser = await signSupabaseMobileClaim({
    userId: '',
    institutionId: '22222222-2222-4222-8222-222222222222',
    role: 'TEACHER',
  });
  assert.equal(noUser, null);
});

test('dispatchInstitutionalPush safely no-ops when required fields are blank', async () => {
  const res = await dispatchInstitutionalPush({
    institutionId: '',
    title: 'Test',
    body: 'Body',
    category: 'circular',
  });
  assert.deepEqual(res, { sent: 0, skipped: 0 });
});
