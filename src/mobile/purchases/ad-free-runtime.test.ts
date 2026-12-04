import { APP_PROFILES } from '../__fixtures__/app-profiles';
import type { AppProfile } from '../app-profile';
import type { AdFreeStore } from './ad-free-catalog';
import { createAdFreeRuntime, type AdFreeRuntimeDeps } from './ad-free-runtime';
import { isStoreOperationInProgress } from './store-operation';
import { createFakeRevenueCat, lifetimePackage, STORE_ERRORS, type FakeRevenueCat } from './testing/fake-revenuecat';

/**
 * Contract tests for the purchase runtime every app uses: each app profile, both stores, and every
 * test-or-real label the device can have. The store is the in-memory fake; nothing is ever charged.
 */

const PRO = 'pro';
const LABELS = ['dev', 'test_device', 'internal', 'testflight', 'production'] as const;
type Label = typeof LABELS[number];

type Setup = {
  profile?: AppProfile; store?: AdFreeStore | null; label?: Label; active?: string[];
  apiKey?: string | undefined; noSdk?: boolean; proOffering?: boolean; updateAllowed?: () => boolean;
  recovery?: AdFreeRuntimeDeps['proOfferingRecovery'];
};

function setup(input: Setup = {}) {
  const profile = input.profile ?? APP_PROFILES[0];
  let store: AdFreeStore | null = input.store === undefined ? 'ios' : input.store;
  const label: Label = input.label ?? 'production';
  const productId = store ? profile.adFreeProduct[store] : 'none';
  const proPkg = { identifier: '$rc_monthly', packageType: 'MONTHLY', product: { identifier: 'pro.monthly', priceString: '$2.99' } };
  const fake = createFakeRevenueCat({
    active: input.active,
    entitlementFor: (id) => (id === 'pro.monthly' ? PRO : profile.adFreeProduct.entitlement),
    offerings: {
      current: { identifier: 'default', availablePackages: [lifetimePackage(productId)] },
      all: input.proOffering === false ? {} : { [PRO]: { identifier: PRO, availablePackages: [proPkg] } },
    },
  });
  const pro = { entitled: false, offering: null as unknown, applied: 0 };
  const sync = jest.fn(async () => undefined);
  const tagged: string[] = [];
  const runtime = createAdFreeRuntime({
    profile,
    store: () => store,
    loadPurchases: () => (input.noSdk ? null : fake.api),
    apiKey: () => ('apiKey' in input ? input.apiKey : 'appl_test'),
    // Mirrors @dappgo/revenuecat-env: a Test Lab device never configures; everything else is configured and tagged.
    revenueCat: {
      isAllowed: () => label !== 'test_device',
      configure: (api, configuration) => {
        if (label === 'test_device') return { configured: false };
        api.configure(configuration);
        void api.setAttributes?.({ env: label });
        tagged.push(label);
        return { configured: true };
      },
    },
    pro: {
      offeringId: PRO,
      applyCustomerInfo: (info) => { pro.applied++; pro.entitled = Boolean(info.entitlements?.active?.[PRO]); },
      setOffering: (offering) => { pro.offering = offering; },
      isEntitledNow: () => pro.entitled,
    },
    isUpdateAccessAllowed: input.updateAllowed ?? (() => true),
    syncAppleStorePurchases: sync,
    proOfferingRecovery: input.recovery,
    wait: async () => undefined,
  });
  return { runtime, fake, pro, sync, tagged, profile, setStore: (s: AdFreeStore | null) => { store = s; } };
}

const CASES = APP_PROFILES.flatMap((profile) => (['ios', 'android'] as const).map((store) => ({ app: profile.app, profile, store })));

describe.each(CASES)('$app on $store', ({ profile, store }) => {
  const entitlement = profile.adFreeProduct.entitlement;

  test('launch: configures once, reads the customer, sells the app\'s own lifetime product', async () => {
    const { runtime, fake } = setup({ profile, store });
    await runtime.initializeAdFree();
    await runtime.initializeAdFree();
    expect(fake.calls.filter((c) => c === 'configure')).toHaveLength(1);
    expect(runtime.getAdFreeSnapshot()).toMatchObject({ status: 'free_verified', purchaseStatus: 'idle', localizedPrice: '$4.99' });
    expect(runtime.getAdFreeProductId()).toBe(profile.adFreeProduct[store]);
    expect(runtime.canRequestAdsForEntitlement()).toBe(true);
  });

  test('buy: success removes ads at once', async () => {
    const { runtime, fake } = setup({ profile, store });
    await runtime.purchaseAdFree();
    expect(fake.calls).toContain(`purchase:${profile.adFreeProduct[store]}`);
    expect(runtime.getAdFreeSnapshot()).toMatchObject({ status: 'entitled_verified', purchaseStatus: 'idle', errorCode: null });
    expect(runtime.isAdFreeEntitledNow()).toBe(true);
    expect(runtime.canRequestAdsForEntitlement()).toBe(false);
    expect(isStoreOperationInProgress()).toBe(false);
  });

  test('buy: the entitlement arrives a moment after the store charged (reconciled, not pending)', async () => {
    const { runtime, fake } = setup({ profile, store });
    fake.script.nextPurchase = 'success-late';
    await runtime.purchaseAdFree();
    expect(runtime.getAdFreeSnapshot().status).toBe('entitled_verified');
  });

  test('buy: cancel is quiet — no error, still free, ads continue', async () => {
    const { runtime, fake } = setup({ profile, store });
    fake.script.nextPurchase = STORE_ERRORS.cancelled;
    await runtime.purchaseAdFree();
    expect(runtime.getAdFreeSnapshot()).toMatchObject({ status: 'free_verified', purchaseStatus: 'idle', errorCode: null });
    expect(fake.isActive(entitlement)).toBe(false);
  });

  test('buy: payment pending (Ask to Buy, slow card) shows pending, never success', async () => {
    const { runtime, fake } = setup({ profile, store });
    fake.script.nextPurchase = STORE_ERRORS.paymentPending;
    await runtime.purchaseAdFree();
    expect(runtime.getAdFreeSnapshot()).toMatchObject({ status: 'free_verified', purchaseStatus: 'pending', errorCode: '20' });
  });

  test('buy: a network error is a failure the user can retry', async () => {
    const { runtime, fake } = setup({ profile, store });
    fake.script.nextPurchase = STORE_ERRORS.network;
    await runtime.purchaseAdFree();
    expect(runtime.getAdFreeSnapshot()).toMatchObject({ status: 'free_verified', purchaseStatus: 'failed', errorCode: '10' });
  });

  test('buy: the store charged but the SDK reported an error — the purchase still counts', async () => {
    const { runtime, fake } = setup({ profile, store });
    fake.script.nextPurchase = { error: '10', grantsAnyway: true };
    await runtime.purchaseAdFree();
    expect(runtime.getAdFreeSnapshot()).toMatchObject({ status: 'entitled_verified', purchaseStatus: 'idle' });
  });

  test('buy: two quick presses start one payment', async () => {
    const { runtime, fake } = setup({ profile, store });
    await Promise.all([runtime.purchaseAdFree(), runtime.purchaseAdFree()]);
    expect(fake.calls.filter((c) => c.startsWith('purchase:'))).toHaveLength(1);
  });

  test('buy and restore are refused, without a store call, once the version is withdrawn', async () => {
    const { runtime, fake } = setup({ profile, store, updateAllowed: () => false });
    await runtime.purchaseAdFree();
    await runtime.restoreAdFree();
    expect(fake.storeCalls()).toEqual([]);
  });

  test('restore: a previous buyer on a new phone gets ad-free back', async () => {
    const { runtime, fake, sync } = setup({ profile, store });
    fake.script.restoreFinds = [entitlement];
    await runtime.restoreAdFree();
    expect(runtime.getAdFreeSnapshot()).toMatchObject({ status: 'entitled_verified', purchaseStatus: 'idle' });
    expect(sync).toHaveBeenCalledTimes(store === 'ios' ? 1 : 0);
  });

  test('restore: nothing to restore says so and stays free', async () => {
    const { runtime } = setup({ profile, store });
    await runtime.restoreAdFree();
    expect(runtime.getAdFreeSnapshot()).toMatchObject({ status: 'free_verified', purchaseStatus: 'idle', errorCode: 'entitlement-not-found' });
  });

  test('restore: a cached paid answer is not trusted — only a fresh read unlocks', async () => {
    const { runtime, fake } = setup({ profile, store });
    fake.script.restoreFinds = [entitlement];
    fake.script.staleRestoreCache = true;
    await runtime.restoreAdFree();
    expect(runtime.isAdFreeEntitledNow()).toBe(false);
  });

  test('restore: cached paid answer while RevenueCat cannot be reached — still locked, shown as failed', async () => {
    const { runtime, fake } = setup({ profile, store });
    await runtime.initializeAdFree();
    fake.script.restoreFinds = [entitlement];
    fake.script.staleRestoreCache = true;
    fake.script.failCustomerInfoReads = 99;
    await runtime.restoreAdFree();
    expect(runtime.isAdFreeEntitledNow()).toBe(false);
    expect(runtime.getAdFreeSnapshot().purchaseStatus).toBe('failed');
  });

  test('restore: a store error fails visibly', async () => {
    const { runtime, fake } = setup({ profile, store });
    fake.script.restoreError = { code: '10' };
    await runtime.restoreAdFree();
    expect(runtime.getAdFreeSnapshot().purchaseStatus).toBe('failed');
  });

  test('refund or revoke: ads come back as soon as RevenueCat says so', async () => {
    const { runtime, fake } = setup({ profile, store, active: [entitlement] });
    await runtime.initializeAdFree();
    expect(runtime.canRequestAdsForEntitlement()).toBe(false);
    fake.revoke(entitlement);
    expect(runtime.getAdFreeSnapshot().status).toBe('free_verified');
    expect(runtime.canRequestAdsForEntitlement()).toBe(true);
  });

  test('a purchase made elsewhere reaches this phone through the customer listener', async () => {
    const { runtime, fake } = setup({ profile, store });
    await runtime.initializeAdFree();
    fake.grant(entitlement);
    expect(runtime.isAdFreeEntitledNow()).toBe(true);
  });

  test('Pro subscribers see no ads even without the ad-free purchase', async () => {
    const { runtime } = setup({ profile, store, active: [PRO] });
    await runtime.initializeAdFree();
    expect(runtime.isAdFreeEntitledNow()).toBe(false);
    expect(runtime.canRequestAdsForEntitlement()).toBe(false);
  });

  test('confirming a purchase reads the active entitlement', async () => {
    const { runtime } = setup({ profile, store, active: [PRO] });
    expect(await runtime.getActiveEntitlement(PRO)).toEqual(expect.objectContaining({ identifier: PRO }));
    expect(await runtime.getActiveEntitlement(entitlement)).toBeNull();
  });
});

describe('test-or-real label (the same value RevenueCat and analytics get)', () => {
  test.each(LABELS.filter((l) => l !== 'test_device'))('%s: configures RevenueCat and tags env with the label', async (label) => {
    const { runtime, fake, tagged } = setup({ label });
    await runtime.initializeAdFree();
    expect(tagged).toEqual([label]);
    expect(fake.attributes.env).toBe(label);
    expect(runtime.getAdFreeSnapshot().status).toBe('free_verified');
  });

  test('test_device (Android Test Lab / Play pre-launch): no RevenueCat call at all, purchase UI hidden, no ads unlocked', async () => {
    const { runtime, fake } = setup({ label: 'test_device', store: 'android' });
    await runtime.initializeAdFree();
    await runtime.purchaseAdFree();
    await runtime.restoreAdFree();
    expect(fake.calls).toEqual([]);
    expect(runtime.isAdFreeStoreAllowed()).toBe(false);
    expect(runtime.getAdFreeSnapshot()).toMatchObject({ status: 'unavailable', errorCode: 'automated-test-device' });
    expect(runtime.canRequestAdsForEntitlement()).toBe(false);
    expect(await runtime.getAppUserId()).toBeNull();
  });
});

describe('setups that must fail closed', () => {
  test('a build without a RevenueCat key never configures and never shows ads it cannot verify', async () => {
    const { runtime, fake } = setup({ apiKey: undefined });
    await runtime.initializeAdFree();
    await runtime.purchaseAdFree();
    expect(fake.storeCalls()).toEqual([]);
    expect(runtime.getAdFreeSnapshot()).toMatchObject({ status: 'unavailable', errorCode: 'not-configured' });
    expect(runtime.canRequestAdsForEntitlement()).toBe(false);
  });

  test('missing native SDK', async () => {
    const { runtime } = setup({ noSdk: true });
    await runtime.initializeAdFree();
    expect(runtime.getAdFreeSnapshot()).toMatchObject({ status: 'unavailable', errorCode: 'sdk-unavailable' });
  });

  test('web has no store', async () => {
    const { runtime, fake } = setup({ store: null });
    await runtime.initializeAdFree();
    expect(fake.calls).toEqual([]);
    expect(runtime.getAdFreeProductId()).toBeNull();
  });

  test('customer read fails at launch: unavailable, no ads until verified', async () => {
    const { runtime, fake } = setup();
    fake.script.failCustomerInfoReads = 1;
    await runtime.initializeAdFree();
    expect(runtime.getAdFreeSnapshot()).toMatchObject({ status: 'unavailable', errorCode: 'customer-info-unavailable' });
    expect(runtime.canRequestAdsForEntitlement()).toBe(false);
  });

  test('offerings fail: no price, purchase reports the product unavailable without a store call', async () => {
    const { runtime, fake } = setup();
    fake.script.failOfferings = true;
    await runtime.purchaseAdFree();
    expect(fake.calls.some((c) => c.startsWith('purchase:'))).toBe(false);
    expect(runtime.getAdFreeSnapshot()).toMatchObject({ purchaseStatus: 'failed', errorCode: 'offerings-unavailable', localizedPrice: null });
  });
});

describe('iOS receipt recovery (store error 8)', () => {
  test('after a fresh Apple receipt the purchase is found', async () => {
    const { runtime, fake, sync, profile } = setup({ store: 'ios' });
    fake.script.nextPurchase = STORE_ERRORS.receipt;
    fake.script.restoreFinds = [profile.adFreeProduct.entitlement];
    await runtime.purchaseAdFree();
    expect(sync).toHaveBeenCalledTimes(1);
    expect(runtime.getAdFreeSnapshot()).toMatchObject({ status: 'entitled_verified', purchaseStatus: 'idle' });
  });

  test('an empty Apple history is not a purchase: the user must press Buy again', async () => {
    const { runtime, fake } = setup({ store: 'ios' });
    fake.script.nextPurchase = STORE_ERRORS.receipt;
    await runtime.purchaseAdFree();
    expect(runtime.getAdFreeSnapshot()).toMatchObject({ status: 'free_verified', purchaseStatus: 'idle', errorCode: 'store-synced' });
    expect(fake.calls.filter((c) => c.startsWith('purchase:'))).toHaveLength(1);
  });

  test('Android does not run Apple recovery for code 8', async () => {
    const { runtime, fake, sync } = setup({ store: 'android' });
    fake.script.nextPurchase = STORE_ERRORS.receipt;
    await runtime.purchaseAdFree();
    expect(sync).not.toHaveBeenCalled();
    expect(runtime.getAdFreeSnapshot()).toMatchObject({ purchaseStatus: 'failed', errorCode: '8' });
  });
});

describe('Pro offering recovery (opt-in)', () => {
  const ids = { ios: ['pro.monthly', 'pro.annual'], android: ['pro:monthly'] } as const;

  test('off by default: a missing pro offering is just missing', async () => {
    const { runtime, fake, pro } = setup({ proOffering: false });
    await runtime.initializeAdFree();
    expect(pro.offering).toBeNull();
    expect(fake.calls.filter((c) => c === 'getOfferings')).toHaveLength(1);
  });

  test('still missing after a retry: reports which store products failed', async () => {
    const log = jest.fn();
    const { runtime, fake } = setup({ proOffering: false, recovery: { storeProductIds: ids, log } });
    fake.script.getProducts = ['pro.monthly'];
    await runtime.initializeAdFree();
    expect(await runtime.recoverProOffering('paywall')).toBe(false);
    expect(log).toHaveBeenCalledWith('pro_offering_missing', expect.objectContaining({ store: 'ios', missing: 'pro.annual', found_count: 1 }));
  });

  test('present: no retry', async () => {
    const log = jest.fn();
    const { runtime, fake, pro } = setup({ recovery: { storeProductIds: ids, log } });
    await runtime.initializeAdFree();
    expect(pro.offering).toEqual(expect.objectContaining({ identifier: PRO }));
    expect(fake.calls.filter((c) => c === 'getOfferings')).toHaveLength(1);
    expect(log).not.toHaveBeenCalled();
  });
});

describe('fake RevenueCat', () => {
  test('never charges: it has no payment path, only scripted outcomes', () => {
    const fake: FakeRevenueCat = createFakeRevenueCat({ entitlementFor: () => 'ad_free' });
    expect(Object.keys(fake.api).sort()).toEqual([
      'addCustomerInfoUpdateListener', 'configure', 'getAppUserID', 'getCustomerInfo', 'getOfferings', 'getProducts',
      'invalidateCustomerInfoCache', 'purchasePackage', 'restorePurchases', 'setAttributes', 'syncAttributesAndOfferingsIfNeeded',
    ]);
  });
});
