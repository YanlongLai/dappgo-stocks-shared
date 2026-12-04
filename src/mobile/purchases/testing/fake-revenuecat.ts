import type { CustomerInfo, PurchasesPackage } from '../entitlement';
import type { AdFreeOffering, PurchasesApi } from '../ad-free-runtime';

/**
 * In-memory RevenueCat for tests: no store, no network, never charges. Script what the store does
 * next (`nextPurchase`, `nextRestore`, …), then drive the app's purchase code and read `calls`.
 *
 * Every app's purchase tests use this one fake, so a store behaviour is described once
 * (cancel = code 1, payment pending = code 20, receipt problem = code 8) for all apps.
 */

export type StoreOutcome =
  | 'success'
  /** The store charged but RevenueCat has not granted the entitlement yet (it arrives on a later read). */
  | 'success-late'
  /** The store charged, the SDK call still reported an error (code 8 on iOS). */
  | { error: string | number; grantsAnyway?: boolean };

export const STORE_ERRORS = Object.freeze({
  cancelled: { error: '1' },
  paymentPending: { error: '20' },
  receipt: { error: '8' },
  network: { error: '10' },
} as const);

export type FakeRevenueCatOptions = {
  /** Entitlement ids active at start (e.g. ['ad_free'] for an existing buyer). */
  active?: string[];
  /** Offerings: current plus `all`. Defaults to none (an empty store). */
  offerings?: { current?: AdFreeOffering | null; all?: Record<string, AdFreeOffering> };
  /** Entitlement a purchase of this product grants. */
  entitlementFor: (productIdentifier: string) => string;
  appUserId?: string;
};

export function lifetimePackage(productIdentifier: string, priceString = '$4.99', packageType = 'LIFETIME'): PurchasesPackage {
  return { identifier: '$rc_lifetime', packageType, product: { identifier: productIdentifier, priceString, price: Number(priceString.replace(/[^0-9.]/g, '')) || undefined } };
}

export function createFakeRevenueCat(options: FakeRevenueCatOptions) {
  const calls: string[] = [];
  const active = new Set(options.active ?? []);
  /** Entitlements granted by the store but not yet visible to reads (`success-late`). */
  const late = new Set<string>();
  let customerListener: ((info: CustomerInfo) => void) | null = null;
  let configuredWith: string | null = null;
  const attributes: Record<string, string | null> = {};

  const script = {
    nextPurchase: 'success' as StoreOutcome,
    /** Restore finds the purchases listed here (e.g. a previous buyer on a new phone). */
    restoreFinds: [] as string[],
    restoreError: null as null | { code: string | number },
    /** The next N customer-info reads fail (transient network). */
    failCustomerInfoReads: 0,
    /** The restore call returns a cached paid CustomerInfo while a fresh read is free. */
    staleRestoreCache: false,
    failOfferings: false,
    getProducts: [] as string[],
  };

  const info = (): CustomerInfo => ({ entitlements: { active: Object.fromEntries([...active].map((id) => [id, { identifier: id, isActive: true }])) } });

  function readable(): CustomerInfo {
    for (const id of late) active.add(id);
    late.clear();
    return info();
  }

  const api: PurchasesApi = {
    configure: ({ apiKey }) => { configuredWith = apiKey; calls.push('configure'); },
    async getCustomerInfo() {
      calls.push('getCustomerInfo');
      if (script.failCustomerInfoReads > 0) { script.failCustomerInfoReads--; throw Object.assign(new Error('network'), { code: '10' }); }
      return readable();
    },
    async getAppUserID() { return options.appUserId ?? '$RCAnonymousID:fake'; },
    async invalidateCustomerInfoCache() { calls.push('invalidate'); },
    async getOfferings() {
      calls.push('getOfferings');
      if (script.failOfferings) throw Object.assign(new Error('offerings'), { code: '23' });
      return { current: options.offerings?.current ?? null, all: options.offerings?.all ?? {} };
    },
    async getProducts(ids) { calls.push(`getProducts:${ids.join(',')}`); return script.getProducts.filter((id) => ids.includes(id)).map((identifier) => ({ identifier })); },
    async purchasePackage(pkg) {
      const product = pkg.product?.identifier ?? pkg.identifier;
      calls.push(`purchase:${product}`);
      const outcome = script.nextPurchase;
      const entitlement = options.entitlementFor(product);
      if (outcome === 'success') { active.add(entitlement); return { customerInfo: info(), productIdentifier: product }; }
      if (outcome === 'success-late') { late.add(entitlement); return { customerInfo: info(), productIdentifier: product }; }
      if (outcome.grantsAnyway) late.add(entitlement);
      throw Object.assign(new Error(`store error ${outcome.error}`), { code: outcome.error, userCancelled: outcome.error === '1' || undefined });
    },
    async restorePurchases() {
      calls.push('restore');
      if (script.restoreError) throw Object.assign(new Error('restore'), script.restoreError);
      if (script.staleRestoreCache) return { entitlements: { active: Object.fromEntries(script.restoreFinds.map((id) => [id, {}])) } };
      for (const id of script.restoreFinds) active.add(id);
      return info();
    },
    addCustomerInfoUpdateListener(listener) { calls.push('listen'); customerListener = listener; },
    async setAttributes(values) { Object.assign(attributes, values); calls.push(`setAttributes:${JSON.stringify(values)}`); },
    async syncAttributesAndOfferingsIfNeeded() { calls.push('syncAttributes'); return {}; },
  };

  return {
    api,
    calls,
    script,
    attributes,
    get configuredWith() { return configuredWith; },
    isActive: (entitlement: string) => active.has(entitlement),
    /** The store refunded or revoked a purchase: RevenueCat pushes the new CustomerInfo. */
    revoke(entitlement: string) { active.delete(entitlement); customerListener?.(info()); },
    /** A purchase made elsewhere (another device, the dashboard) reaches this customer. */
    grant(entitlement: string) { active.add(entitlement); customerListener?.(info()); },
    /** Store calls only (no reads), for "no store call happened" assertions. */
    storeCalls: () => calls.filter((c) => c === 'configure' || c === 'restore' || c.startsWith('purchase:')),
  };
}

export type FakeRevenueCat = ReturnType<typeof createFakeRevenueCat>;
