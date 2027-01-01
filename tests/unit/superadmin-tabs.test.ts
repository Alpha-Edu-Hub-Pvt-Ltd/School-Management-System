import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSuperAdminProvisionUrl,
  buildSuperAdminTabUrl,
  DEFAULT_SUPERADMIN_TAB,
  isNavigationTab,
  NAVIGATION_TABS,
  resolveSuperAdminTab,
  ROOT_OWNER_ONLY_TABS,
} from '@/lib/superadmin-tabs';

describe('superadmin-tabs', () => {
  it('validates all known navigation tabs and rejects unknown values', () => {
    for (const tab of NAVIGATION_TABS) {
      assert.equal(isNavigationTab(tab), true);
    }

    assert.equal(isNavigationTab(null), false);
    assert.equal(isNavigationTab(undefined), false);
    assert.equal(isNavigationTab(''), false);
    assert.equal(isNavigationTab('PAYMENTS'), false);
    assert.equal(isNavigationTab('non-existent'), false);
  });

  it('resolves valid standard tabs regardless of root-owner status', () => {
    const standardTabs = NAVIGATION_TABS.filter((tab) => !ROOT_OWNER_ONLY_TABS.has(tab));
    for (const tab of standardTabs) {
      assert.equal(resolveSuperAdminTab(tab, { isRootOwner: false }), tab);
      assert.equal(resolveSuperAdminTab(tab, { isRootOwner: true }), tab);
    }
  });

  it('falls back to dashboard for empty, whitespace, or invalid tab values', () => {
    assert.equal(resolveSuperAdminTab(null, { isRootOwner: true }), DEFAULT_SUPERADMIN_TAB);
    assert.equal(resolveSuperAdminTab('', { isRootOwner: true }), DEFAULT_SUPERADMIN_TAB);
    assert.equal(resolveSuperAdminTab('   ', { isRootOwner: true }), DEFAULT_SUPERADMIN_TAB);
    assert.equal(resolveSuperAdminTab('unknown-module', { isRootOwner: true }), DEFAULT_SUPERADMIN_TAB);
    assert.equal(resolveSuperAdminTab(' institutions ', { isRootOwner: false }), 'institutions');
  });

  it('guards root-owner-only tabs once auth resolves while preserving them during loading', () => {
    for (const tab of ROOT_OWNER_ONLY_TABS) {
      assert.equal(
        resolveSuperAdminTab(tab, { isRootOwner: false, isAuthLoading: false }),
        DEFAULT_SUPERADMIN_TAB
      );
      assert.equal(
        resolveSuperAdminTab(tab, { isRootOwner: false, isAuthLoading: true }),
        tab
      );
      assert.equal(
        resolveSuperAdminTab(tab, { isRootOwner: true, isAuthLoading: false }),
        tab
      );
    }
  });

  it('builds clean tab URLs while preserving unrelated search params', () => {
    assert.equal(
      buildSuperAdminTabUrl('/new-superadmin', '', 'payments'),
      '/new-superadmin?tab=payments'
    );
    assert.equal(
      buildSuperAdminTabUrl('/new-superadmin', 'tab=payments&filter=active', 'institutions'),
      '/new-superadmin?tab=institutions&filter=active'
    );
    assert.equal(
      buildSuperAdminTabUrl('/new-superadmin', 'tab=payments', 'dashboard'),
      '/new-superadmin'
    );
    assert.equal(
      buildSuperAdminTabUrl('/new-superadmin', 'tab=backups&foo=bar', 'dashboard'),
      '/new-superadmin?foo=bar'
    );
    assert.equal(
      buildSuperAdminTabUrl('/new-superadmin', 'tab=institutions&provision=1', 'payments'),
      '/new-superadmin?tab=payments'
    );
  });

  it('builds provisioning URLs while preserving active tab and search params', () => {
    assert.equal(
      buildSuperAdminProvisionUrl('/new-superadmin', '', true),
      '/new-superadmin?provision=1'
    );
    assert.equal(
      buildSuperAdminProvisionUrl('/new-superadmin', 'tab=institutions', true),
      '/new-superadmin?tab=institutions&provision=1'
    );
    assert.equal(
      buildSuperAdminProvisionUrl('/new-superadmin', 'tab=institutions&provision=1', false),
      '/new-superadmin?tab=institutions'
    );
    assert.equal(
      buildSuperAdminProvisionUrl('/new-superadmin', 'provision=1', false),
      '/new-superadmin'
    );
  });
});
