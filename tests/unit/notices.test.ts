import test from 'node:test';
import assert from 'node:assert/strict';

import {
  getNoticeAudienceLabel,
  normalizeNoticeAudience,
  normalizeOptionalBannerField,
  resolveNoticePushTargets,
} from '@/lib/notices';

test('normalizeNoticeAudience strictly separates students, teachers, and both', () => {
  assert.equal(normalizeNoticeAudience('students'), 'students');
  assert.equal(normalizeNoticeAudience('Student'), 'students');
  assert.equal(normalizeNoticeAudience('teachers'), 'teachers');
  assert.equal(normalizeNoticeAudience('staff'), 'teachers');
  assert.equal(normalizeNoticeAudience('faculty'), 'teachers');
  assert.equal(normalizeNoticeAudience('both'), 'all');
  assert.equal(normalizeNoticeAudience('all'), 'all');
  assert.equal(normalizeNoticeAudience(undefined), 'all');
});

test('normalizeOptionalBannerField keeps blank values null instead of auto-filling defaults', () => {
  assert.equal(normalizeOptionalBannerField(''), null);
  assert.equal(normalizeOptionalBannerField('   '), null);
  assert.equal(normalizeOptionalBannerField(undefined), null);
  assert.equal(normalizeOptionalBannerField(null), null);
  assert.equal(normalizeOptionalBannerField('  Fee Due Soon  '), 'Fee Due Soon');
});

test('resolveNoticePushTargets routes push notifications strictly to selected role and home/notices', () => {
  assert.deepEqual(resolveNoticePushTargets('students', false), {
    targetRoles: ['STUDENT'],
    route: '/(student)/notices',
  });
  assert.deepEqual(resolveNoticePushTargets('students', true), {
    targetRoles: ['STUDENT'],
    route: '/(student)/(tabs)/home',
  });
  assert.deepEqual(resolveNoticePushTargets('teachers', false), {
    targetRoles: ['TEACHER'],
    route: '/(teacher)/notices',
  });
  assert.deepEqual(resolveNoticePushTargets('teachers', true), {
    targetRoles: ['TEACHER'],
    route: '/(teacher)/(tabs)/home',
  });
  assert.deepEqual(resolveNoticePushTargets('both', false), {
    targetRoles: ['STUDENT', 'TEACHER'],
    route: '/notices',
  });
  assert.equal(getNoticeAudienceLabel('students'), 'Students Only');
  assert.equal(getNoticeAudienceLabel('teachers'), 'Teachers Only');
  assert.equal(getNoticeAudienceLabel('all'), 'Both (Students & Teachers)');
});
