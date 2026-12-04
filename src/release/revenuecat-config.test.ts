/* eslint-disable @typescript-eslint/no-require-imports */
const { checkRevenueCatConfig, snapshotFromApi } = require('./revenuecat-config.cjs');
const US = require('./__fixtures__/revenuecat-us-20261204.json');

/** US Stocks production as read on 2026-12-04 (read-only snapshot). */
const expected = {
  bundleId: 'com.dappgo.usstocksapp',
  packageName: 'com.dappgo.usstocksapp',
  adFree: {
    entitlement: 'ad_free', ios: 'com.dappgo.usstocksapp.removeads.lifetime', android: 'remove_ads_lifetime',
    regular: { ios: 'com.dappgo.usstocksapp.removeads.lifetime.regular', android: 'remove_ads_lifetime_regular' },
  },
  pro: { entitlement: 'pro', offering: 'pro', ios: ['com.dappgo.usstocksapp.pro.monthly', 'com.dappgo.usstocksapp.pro.annual'], android: ['pro:monthly', 'pro:annual'] },
};
const clone = () => JSON.parse(JSON.stringify(US));
const codes = (snapshot: unknown, exp = expected) => checkRevenueCatConfig(exp, snapshot).map((p: { code: string }) => p.code);

test('production US Stocks matches the code: no problems', () => {
  expect(checkRevenueCatConfig(expected, US)).toEqual([]);
});

test('an ad-free product that unlocks nothing is an error', () => {
  const s = clone();
  const e = s.entitlements.find((x: { lookup_key: string }) => x.lookup_key === 'ad_free');
  e.products = e.products.filter((p: { store_identifier: string }) => p.store_identifier !== 'remove_ads_lifetime');
  expect(codes(s)).toEqual(['ad-free-product-unattached']);
});

test('no current offering, or one without the lifetime product, breaks the purchase sheet', () => {
  const none = clone();
  none.offerings.forEach((o: { is_current: boolean }) => { o.is_current = false; });
  expect(codes(none)).toContain('no-current-offering');
  const empty = clone();
  const current = empty.offerings.find((o: { is_current: boolean }) => o.is_current);
  current.packages = current.packages.filter((p: { lookup_key: string }) => p.lookup_key === 'lifetime_regular');
  expect(codes(empty)).toEqual(['current-offering-no-lifetime', 'current-offering-no-lifetime']);
});

test('missing regular reference price is only a warning', () => {
  const s = clone();
  const current = s.offerings.find((o: { is_current: boolean }) => o.is_current);
  current.packages = current.packages.filter((p: { lookup_key: string }) => p.lookup_key !== 'lifetime_regular');
  const problems = checkRevenueCatConfig(expected, s);
  expect(problems.every((p: { level: string }) => p.level === 'warn')).toBe(true);
  expect(problems).toHaveLength(2);
});

test('Pro: missing offering, a store with no product, or a sold product that unlocks nothing', () => {
  const gone = clone();
  gone.offerings = gone.offerings.filter((o: { lookup_key: string }) => o.lookup_key !== 'pro');
  expect(codes(gone)).toEqual(['pro-offering-missing']);

  const androidless = clone();
  const pro = androidless.offerings.find((o: { lookup_key: string }) => o.lookup_key === 'pro');
  pro.packages.forEach((pkg: { products: { store_identifier: string }[] }) => { pkg.products = pkg.products.filter((p) => !p.store_identifier.startsWith('pro:')); });
  expect(codes(androidless)).toEqual(['pro-offering-store-empty', 'pro-product-not-sold', 'pro-product-not-sold']);

  const unattached = clone();
  const ent = unattached.entitlements.find((x: { lookup_key: string }) => x.lookup_key === 'pro');
  ent.products = ent.products.filter((p: { store_identifier: string }) => p.store_identifier !== 'pro:annual');
  expect(codes(unattached)).toEqual(['pro-product-unattached']);
});

test('wrong bundle id or package name is caught', () => {
  expect(codes(US, { ...expected, bundleId: 'com.dappgo.other' })).toContain('ios-app-missing');
  expect(codes(US, { ...expected, packageName: 'com.dappgo.other' })).toContain('android-app-missing');
});

test('snapshotFromApi keeps only what the check needs', () => {
  const snap = snapshotFromApi({
    apps: { items: [{ id: 'a1', type: 'app_store', app_store: { bundle_id: 'b' }, secret_field: 'x' }] },
    entitlements: { items: [{ lookup_key: 'ad_free', products: { items: [{ store_identifier: 'p', app_id: 'a1', type: 'one_time', display_name: 'x' }] } }] },
    offerings: { items: [{ lookup_key: 'default', is_current: true, packages: { items: [{ lookup_key: '$rc_lifetime', products: { items: [{ product: { store_identifier: 'p', app_id: 'a1', type: 'one_time' } }] } }] } }] },
  }, { projectId: 'proj', fetchedAt: '2026-12-04' });
  expect(snap).toEqual({
    project_id: 'proj', fetched_at: '2026-12-04',
    apps: [{ id: 'a1', type: 'app_store', bundle_id: 'b', package_name: null }],
    entitlements: [{ lookup_key: 'ad_free', state: 'active', products: [{ store_identifier: 'p', app_id: 'a1', type: 'one_time' }] }],
    offerings: [{ lookup_key: 'default', is_current: true, state: 'active', packages: [{ lookup_key: '$rc_lifetime', products: [{ store_identifier: 'p', app_id: 'a1', type: 'one_time' }] }] }],
  });
});
