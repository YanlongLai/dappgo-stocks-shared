/**
 * Production RevenueCat setup check, shared by every app. Read-only: it compares a snapshot of the
 * project (apps, entitlements, offerings with their packages and products) against what the app's
 * code sells and unlocks. Nothing here can change RevenueCat or buy anything.
 *
 * - `snapshotFromApi(api)` turns RevenueCat API v2 list responses into a small, stable snapshot
 *   (scripts/revenuecat-snapshot.mjs writes it; apps commit it and test against it in CI).
 * - `checkRevenueCatConfig(expected, snapshot)` returns problems: `error` breaks a purchase for real
 *   users, `warn` is worth a look. An empty error list means production matches the code.
 * Plain CommonJS: runs in Node and in Jest without a build.
 */

function items(list) { return Array.isArray(list?.items) ? list.items : []; }

function product(p) {
  return { store_identifier: p.store_identifier, app_id: p.app_id, type: p.type };
}

/** api: { apps, entitlements, offerings } as returned by /apps, /entitlements, /offerings?expand=items.package.product. */
function snapshotFromApi(api, meta = {}) {
  return {
    project_id: meta.projectId ?? null,
    fetched_at: meta.fetchedAt ?? null,
    apps: items(api.apps).map((a) => ({
      id: a.id, type: a.type,
      bundle_id: a.app_store?.bundle_id ?? null,
      package_name: a.play_store?.package_name ?? null,
    })),
    entitlements: items(api.entitlements).map((e) => ({
      lookup_key: e.lookup_key, state: e.state ?? 'active',
      products: items(e.products).map(product),
    })),
    offerings: items(api.offerings).map((o) => ({
      lookup_key: o.lookup_key, is_current: o.is_current === true, state: o.state ?? 'active',
      packages: items(o.packages).map((pkg) => ({
        lookup_key: pkg.lookup_key,
        products: items(pkg.products).map((entry) => product(entry.product ?? entry)),
      })),
    })),
  };
}

/**
 * expected: {
 *   bundleId, packageName,
 *   adFree: { entitlement, ios, android, regular: { ios, android } },
 *   pro?: { entitlement, offering, ios?: string[], android?: string[] }
 * }
 */
function checkRevenueCatConfig(expected, snapshot) {
  const problems = [];
  const error = (code, message) => problems.push({ level: 'error', code, message });
  const warn = (code, message) => problems.push({ level: 'warn', code, message });

  const ios = snapshot.apps.find((a) => a.type === 'app_store' && a.bundle_id === expected.bundleId);
  const android = snapshot.apps.find((a) => a.type === 'play_store' && a.package_name === expected.packageName);
  if (!ios) error('ios-app-missing', `No App Store app with bundle id ${expected.bundleId}`);
  if (!android) error('android-app-missing', `No Play Store app with package ${expected.packageName}`);
  const storeOf = (appId) => (appId === ios?.id ? 'ios' : appId === android?.id ? 'android' : 'other');
  const has = (list, id, store) => list.some((p) => p.store_identifier === id && storeOf(p.app_id) === store);

  const entitlement = (key) => snapshot.entitlements.find((e) => e.lookup_key === key && e.state !== 'inactive');
  const offering = (pred) => snapshot.offerings.find((o) => o.state !== 'inactive' && pred(o));

  // Ad-free: every product that can unlock it (selling and regular, both stores) is attached.
  const adFree = entitlement(expected.adFree.entitlement);
  if (!adFree) error('ad-free-entitlement-missing', `Entitlement ${expected.adFree.entitlement} is missing`);
  const adFreeIds = [
    ['ios', expected.adFree.ios], ['android', expected.adFree.android],
    ['ios', expected.adFree.regular.ios], ['android', expected.adFree.regular.android],
  ];
  if (adFree) {
    for (const [store, id] of adFreeIds) {
      if (!has(adFree.products, id, store)) error('ad-free-product-unattached', `${store} product ${id} does not unlock ${expected.adFree.entitlement}`);
    }
  }

  // Current offering: the app sells its lifetime product from here.
  const current = offering((o) => o.is_current);
  if (!current) error('no-current-offering', 'No current offering: the purchase sheet has nothing to sell');
  else {
    const sold = current.packages.filter((pkg) => pkg.lookup_key !== 'lifetime_regular').flatMap((pkg) => pkg.products);
    for (const store of ['ios', 'android']) {
      const ids = [expected.adFree[store], expected.adFree.regular[store]];
      if (!ids.some((id) => has(sold, id, store))) error('current-offering-no-lifetime', `Current offering sells no ${store} lifetime product (${ids.join(' or ')})`);
    }
    const regular = current.packages.find((pkg) => pkg.lookup_key === 'lifetime_regular');
    for (const store of ['ios', 'android']) {
      if (!regular || !has(regular.products, expected.adFree.regular[store], store)) {
        warn('no-regular-reference', `Current offering has no ${store} regular reference price (lifetime_regular)`);
      }
    }
    for (const p of current.packages.flatMap((pkg) => pkg.products)) {
      if (storeOf(p.app_id) === 'other') warn('foreign-product-in-current', `Current offering contains ${p.store_identifier} from another app (Test Store?)`);
    }
  }

  // Pro: the offering the Pro paywall opens, and every product in it unlocks Pro.
  if (expected.pro) {
    const proEntitlement = entitlement(expected.pro.entitlement);
    const proOffering = offering((o) => o.lookup_key === expected.pro.offering);
    if (!proEntitlement) error('pro-entitlement-missing', `Entitlement ${expected.pro.entitlement} is missing`);
    if (!proOffering) error('pro-offering-missing', `Offering ${expected.pro.offering} is missing: the Pro paywall says "not available"`);
    if (proEntitlement && proOffering) {
      const products = proOffering.packages.flatMap((pkg) => pkg.products);
      for (const store of ['ios', 'android']) {
        if (!products.some((p) => storeOf(p.app_id) === store)) error('pro-offering-store-empty', `Offering ${expected.pro.offering} has no ${store} product`);
        for (const id of expected.pro[store] ?? []) {
          if (!has(products, id, store)) error('pro-product-not-sold', `${store} Pro product ${id} is not in offering ${expected.pro.offering}`);
        }
      }
      for (const p of products) {
        if (storeOf(p.app_id) === 'other') continue;
        if (!has(proEntitlement.products, p.store_identifier, storeOf(p.app_id))) {
          error('pro-product-unattached', `${p.store_identifier} is sold in ${expected.pro.offering} but does not unlock ${expected.pro.entitlement}`);
        }
      }
    }
  }
  return problems;
}

module.exports = { snapshotFromApi, checkRevenueCatConfig };
