import type { AppProfile } from '../app-profile';
import { createAdFreeCatalog, type AdFreeStore } from './ad-free-catalog';
import { presentAdFreePrice, type AdFreePricePresentation } from './ad-free-price';
import { reconcileCustomerInfo } from './ad-free-reconciliation';
import {
  canRequestAdsForEntitlement as canRequestAdsForEntitlementState,
  INITIAL_AD_FREE_SNAPSHOT,
  isAdFreeEntitled,
  type AdFreeSnapshot,
} from './ad-free-state';
import {
  appleRecoveryErrorCode, createEntitlementPolicy, isStoreCancellation,
  type CustomerInfo, type PurchasesPackage,
} from './entitlement';
import { runStoreOperation } from './store-operation';

export type { AdFreeSnapshot } from './ad-free-state';

/**
 * The ad-free / Pro purchase runtime every app shares: one RevenueCat configuration, one customer
 * listener, purchase, restore, Apple receipt recovery and post-purchase reconciliation.
 *
 * Everything the app owns is injected: the native SDK (loaded lazily), the platform, API keys,
 * the RevenueCat test-traffic guard (@dappgo/revenuecat-env), the Pro state and the version gate.
 * Tests drive it with `createFakeRevenueCat()` (./testing/fake-revenuecat) instead of a store.
 */

/** Structural view of a RevenueCat offering; the whole object is handed to the Paywall untouched. */
export type AdFreeOffering = { identifier?: string; availablePackages?: PurchasesPackage[]; metadata?: Record<string, unknown> };

/** The subset of `react-native-purchases`' default export the runtime uses. */
export type PurchasesApi = {
  configure(configuration: { apiKey: string }): void;
  getCustomerInfo(): Promise<CustomerInfo>;
  getAppUserID?(): Promise<string>;
  invalidateCustomerInfoCache?(): Promise<void>;
  getOfferings(): Promise<{ current?: AdFreeOffering | null; all?: Record<string, AdFreeOffering> }>;
  getProducts?(productIdentifiers: string[], type?: string): Promise<{ identifier: string }[]>;
  purchasePackage(packageToPurchase: PurchasesPackage): Promise<{ customerInfo?: CustomerInfo; productIdentifier?: string }>;
  restorePurchases(): Promise<CustomerInfo>;
  addCustomerInfoUpdateListener?(listener: (info: CustomerInfo) => void): void;
  setAttributes?(attributes: Record<string, string | null>): Promise<void>;
  syncAttributesAndOfferingsIfNeeded?(): Promise<unknown>;
};

type StoreError = { code?: string | number; readableErrorCode?: string; underlyingErrorMessage?: string; message?: string };

export type AdFreeRuntimeDeps = {
  profile: AppProfile;
  /** 'ios' | 'android' on a native build; null on web. Read on every call (tests switch it). */
  store: () => AdFreeStore | null;
  /** Lazily load `react-native-purchases`; null when the native module is missing. */
  loadPurchases: () => PurchasesApi | null;
  /** RevenueCat public SDK key for the store (EXPO_PUBLIC_REVENUECAT_*_API_KEY). */
  apiKey: (store: AdFreeStore) => string | undefined;
  /** @dappgo/revenuecat-env: false on Android Test Lab devices; configure tags the customer's `env`. */
  revenueCat: {
    isAllowed: () => boolean;
    configure: (api: PurchasesApi, configuration: { apiKey: string }) => { configured: boolean };
  };
  /** DappGo Pro state (createProState); Pro also removes ads. */
  pro: {
    offeringId: string;
    applyCustomerInfo: (info: CustomerInfo) => void;
    setOffering: (offering: AdFreeOffering | null) => void;
    isEntitledNow: () => boolean;
  };
  /** A version the server withdrew may not start a store operation. */
  isUpdateAccessAllowed: () => boolean;
  /** Ask StoreKit for a fresh receipt (iOS only, explicit gesture only). */
  syncAppleStorePurchases: () => Promise<void>;
  /** EXPO_PUBLIC_REVENUECAT_PAYWALL_OFFERING: a non-current offering for prototypes/QA. */
  paywallOfferingOverride?: () => string | undefined;
  /** Unit tests of ad code run without a store client: let them request ads. */
  bypassAdGate?: () => boolean;
  /**
   * Retry once when RevenueCat leaves the `pro` offering out (a transient StoreKit failure made the
   * Pro paywall say "not available", App Review 2.1) and report which store products failed.
   */
  proOfferingRecovery?: {
    storeProductIds: Readonly<Record<AdFreeStore, readonly string[]>>;
    log: (event: 'pro_offering_recovered' | 'pro_offering_missing', params: Record<string, string | number>) => void;
    retryMs?: number;
  };
  /** Test seam for the reconciliation and retry delays. */
  wait?: (ms: number) => Promise<void>;
};

const NO_PRICING: AdFreePricePresentation = Object.freeze({ price: null, regularPrice: null, promoActive: false, promoEnds: null });
const defaultWait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function createAdFreeRuntime(deps: AdFreeRuntimeDeps) {
  const { customerInfoPatch, findLifetimePackage, findRegularPackage } = createEntitlementPolicy(deps.profile);
  const { productIdFor } = createAdFreeCatalog(deps.profile);
  const wait = deps.wait ?? defaultWait;
  const listeners = new Set<() => void>();
  let snapshot: AdFreeSnapshot = INITIAL_AD_FREE_SNAPSHOT;
  let initialization: Promise<void> | null = null;
  let purchases: PurchasesApi | null = null;
  let configured = false;
  let customerListenerRegistered = false;
  let lifetimePackage: PurchasesPackage | null = null;
  let pricing: AdFreePricePresentation = NO_PRICING;
  let paywallOffering: AdFreeOffering | null = null;
  let activeStoreAction: Promise<AdFreeSnapshot> | null = null;
  let proRecovery: Promise<boolean> | null = null;

  function publish(next: Partial<AdFreeSnapshot>): void {
    snapshot = Object.freeze({ ...snapshot, ...next, generation: snapshot.generation + 1 });
    for (const listener of listeners) {
      try { listener(); } catch { /* observers cannot interrupt purchase state */ }
    }
  }

  /**
   * False only on Android Firebase Test Lab / Play pre-launch devices: RevenueCat is never configured there,
   * so every store call is skipped and the purchase UI is hidden (the crawler must not create customers).
   */
  function isAdFreeStoreAllowed(): boolean { return deps.revenueCat.isAllowed(); }

  function getPurchasesApi(): PurchasesApi | null {
    if (!deps.store() || !isAdFreeStoreAllowed()) return null;
    if (purchases) return purchases;
    try { purchases = deps.loadPurchases(); } catch { purchases = null; }
    return purchases;
  }

  function syncCustomerInfo(info: CustomerInfo): void {
    // Pro first: ad surfaces re-check both entitlements when the ad-free snapshot publishes.
    deps.pro.applyCustomerInfo(info);
    publish(customerInfoPatch(info));
  }

  async function loadOfferings(): Promise<void> {
    if (!purchases) return;
    try {
      const offerings = await purchases.getOfferings();
      const store = deps.store();
      const override = deps.paywallOfferingOverride?.();
      const offering = (override ? offerings.all?.[override] : null) ?? offerings.current ?? null;
      paywallOffering = offering;
      deps.pro.setOffering(offerings.all?.[deps.pro.offeringId] ?? null);
      if (deps.proOfferingRecovery && !offerings.all?.[deps.pro.offeringId]) void recoverProOffering('launch');
      lifetimePackage = findLifetimePackage(offering?.availablePackages, store);
      // The regular package is a reference price only; a missing one leaves the selling price alone.
      pricing = presentAdFreePrice({
        selling: lifetimePackage,
        regular: findRegularPackage(offering?.availablePackages, store),
        metadata: offering?.metadata,
      });
      publish({ localizedPrice: lifetimePackage?.product?.priceString ?? null });
    } catch {
      lifetimePackage = null; pricing = NO_PRICING; paywallOffering = null; deps.pro.setOffering(null);
      publish({ localizedPrice: null, errorCode: 'offerings-unavailable' });
    }
  }

  /** Fetch the `pro` offering once more; if it is still missing, report which store products failed and why. */
  async function recoverProOffering(trigger: 'launch' | 'paywall'): Promise<boolean> {
    const recovery = deps.proOfferingRecovery;
    if (!recovery) return false;
    if (proRecovery) return proRecovery;
    proRecovery = (async () => {
      const api = purchases;
      if (!api) return false;
      await wait(recovery.retryMs ?? 1500);
      let fetchError: StoreError | null = null;
      try {
        await api.syncAttributesAndOfferingsIfNeeded?.();
        const again = await api.getOfferings();
        const pro = again.all?.[deps.pro.offeringId] ?? null;
        if (pro) { deps.pro.setOffering(pro); recovery.log('pro_offering_recovered', { trigger }); return true; }
      } catch (e) { fetchError = e as StoreError; }
      const store = deps.store();
      const ids = store ? recovery.storeProductIds[store] : [];
      let found: string[] = []; let productError: StoreError | null = null;
      try { found = (await api.getProducts?.([...ids], 'SUBSCRIPTION') ?? []).map((p) => p.identifier); } catch (e) { productError = e as StoreError; }
      const err = productError ?? fetchError;
      recovery.log('pro_offering_missing', {
        trigger,
        store: store ?? 'none',
        missing: ids.filter((id) => !found.includes(id)).join(',').slice(0, 100) || 'none',
        found_count: found.length,
        error_code: String(err?.readableErrorCode ?? err?.code ?? 'none').slice(0, 60),
        error_detail: String(err?.underlyingErrorMessage ?? err?.message ?? '').slice(0, 100),
      });
      return false;
    })();
    try { return await proRecovery; } finally { proRecovery = null; }
  }

  async function reconcileAfterStoreOperation(requireFreshRead = false): Promise<boolean> {
    if (!purchases) return false;
    let freshRead = false;
    const entitled = await reconcileCustomerInfo({
      readCustomerInfo: async () => {
        // A store operation or dashboard reset can make the SDK cache stale.
        await purchases!.invalidateCustomerInfoCache?.();
        const info = await purchases!.getCustomerInfo();
        freshRead = true;
        return info;
      },
      applyCustomerInfo: syncCustomerInfo,
      isEntitled: () => (!requireFreshRead || freshRead) && isAdFreeEntitledNow(),
      wait,
    });
    if (requireFreshRead && !freshRead) {
      throw Object.assign(new Error('Purchase status could not be verified.'), { code: 'customer-info-unavailable' });
    }
    return entitled;
  }

  async function restoreAndReconcile(): Promise<boolean> {
    // StoreKit may return a previously cached paid CustomerInfo after Apple history is cleared.
    // Only a fresh RevenueCat read may authorize the result of this explicit restore.
    await purchases!.restorePurchases();
    return reconcileAfterStoreOperation(true);
  }

  async function reconcileFreshAfterRecoveryError(): Promise<boolean> {
    try { return await reconcileAfterStoreOperation(true); } catch { return false; }
  }

  async function recoverAppleReceipt(): Promise<void> {
    publish({ purchaseStatus: 'restoring', errorCode: null });
    let appleSynced = false;
    try {
      await deps.syncAppleStorePurchases();
      appleSynced = true;
      if (!await restoreAndReconcile()) {
        // Refreshing an empty Apple history is successful, but grants no entitlement.
        // A new purchase always requires another explicit Buy press.
        publish({ purchaseStatus: 'idle', errorCode: 'store-synced' });
      }
    } catch (error) {
      if (isStoreCancellation(error)) publish({ purchaseStatus: 'idle', errorCode: 'store-sync-cancelled' });
      else if (!await reconcileFreshAfterRecoveryError()) {
        publish({ purchaseStatus: 'failed', errorCode: appleRecoveryErrorCode(error, appleSynced) });
      }
    }
  }

  function runAdFreeStoreAction(action: () => Promise<AdFreeSnapshot>): Promise<AdFreeSnapshot> {
    if (activeStoreAction) return activeStoreAction;
    const running = runStoreOperation(action);
    activeStoreAction = running;
    void running.finally(() => { if (activeStoreAction === running) activeStoreAction = null; }).catch(() => undefined);
    return running;
  }

  function getAdFreeSnapshot(): AdFreeSnapshot { return snapshot; }
  /** Store-derived price presentation; stable between offering loads. */
  function getAdFreePricing(): AdFreePricePresentation { return pricing; }
  /** Offering whose Paywall the purchase sheet presents; null until offerings have loaded. */
  function getAdFreePaywallOffering(): AdFreeOffering | null { return paywallOffering; }

  /** RevenueCat's active entitlement, read to confirm a purchase; null when inactive or unreadable. */
  async function getActiveEntitlement(entitlement: string): Promise<unknown> {
    try {
      await initializeAdFree();
      if (!configured) return null;
      const info = await getPurchasesApi()?.getCustomerInfo();
      return info?.entitlements?.active?.[entitlement] ?? null;
    } catch {
      return null;
    }
  }

  /** After the Paywall purchased or restored on its own: refresh entitlement from a fresh customer read. */
  async function refreshAdFreeAfterPaywall(): Promise<boolean> {
    await initializeAdFree();
    if (!purchases || !configured) return false;
    try { return await reconcileAfterStoreOperation(true); } catch { return false; }
  }

  function subscribeAdFree(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }

  /** RevenueCat App User ID for support and purchase checks; null when the store SDK is unavailable. */
  async function getAppUserId(): Promise<string | null> {
    try {
      await initializeAdFree();
      const api = getPurchasesApi();
      if (!configured || !api?.getAppUserID) return null;
      const id = await api.getAppUserID();
      return typeof id === 'string' && id ? id : null;
    } catch {
      return null;
    }
  }

  function isAdFreeEntitledNow(): boolean { return isAdFreeEntitled(snapshot.status); }

  function canRequestAdsForEntitlement(): boolean {
    if (deps.bypassAdGate?.()) return true;
    // DappGo Pro also removes ads. Fail closed until RevenueCat has resolved a verified free state.
    return canRequestAdsForEntitlementState(snapshot.status) && !deps.pro.isEntitledNow();
  }

  async function initializeAdFree(): Promise<void> {
    if (initialization) return initialization;
    initialization = (async () => {
      if (!isAdFreeStoreAllowed()) { publish({ status: 'unavailable', errorCode: 'automated-test-device' }); return; }
      const store = deps.store();
      const api = getPurchasesApi();
      const apiKey = store ? deps.apiKey(store) : undefined;
      if (!store || !api || !apiKey) {
        publish({ status: 'unavailable', errorCode: !apiKey ? 'not-configured' : 'sdk-unavailable' });
        return;
      }
      if (!configured) {
        // Skips configure on Test Lab devices; otherwise configures and tags the customer's env attribute.
        const rc = deps.revenueCat.configure(api, { apiKey });
        if (!rc.configured) { publish({ status: 'unavailable', errorCode: 'automated-test-device' }); return; }
        configured = true;
      }
      if (!customerListenerRegistered && api.addCustomerInfoUpdateListener) {
        api.addCustomerInfoUpdateListener(syncCustomerInfo);
        customerListenerRegistered = true;
      }
      try {
        syncCustomerInfo(await api.getCustomerInfo());
        await loadOfferings();
      } catch {
        publish({ status: 'unavailable', errorCode: 'customer-info-unavailable' });
      }
    })();
    try { await initialization; } finally { initialization = null; }
  }

  async function purchaseAdFreeInternal(): Promise<AdFreeSnapshot> {
    await initializeAdFree();
    if (!purchases || !configured || !lifetimePackage) {
      publish({ purchaseStatus: 'failed', errorCode: snapshot.errorCode ?? 'product-unavailable' });
      return snapshot;
    }
    publish({ purchaseStatus: 'purchasing', errorCode: null });
    try {
      const result = await purchases.purchasePackage(lifetimePackage);
      if (result.customerInfo) syncCustomerInfo(result.customerInfo);
      if (!isAdFreeEntitledNow()) {
        const reconciled = await reconcileAfterStoreOperation();
        if (!reconciled) publish({ purchaseStatus: 'pending', errorCode: 'entitlement-pending' });
      }
    } catch (error) {
      const code = String((error as { code?: unknown })?.code ?? 'purchase-failed');
      // RevenueCat cancellation uses code 1 (string or native number).
      if (isStoreCancellation(error)) publish({ purchaseStatus: 'idle', errorCode: null });
      else {
        // StoreKit/Play can finish the transaction while the SDK call reports
        // a transient error. Reconcile before exposing a terminal failure.
        const reconciled = await reconcileAfterStoreOperation();
        if (!reconciled && code === '8' && deps.store() === 'ios') {
          await recoverAppleReceipt();
        } else if (!reconciled) {
          const paymentPending = code === '20' || code === 'PAYMENT_PENDING_ERROR';
          publish({ purchaseStatus: paymentPending ? 'pending' : 'failed', errorCode: code });
        }
      }
    }
    return snapshot;
  }

  function purchaseAdFree(): Promise<AdFreeSnapshot> {
    // A queued press cannot cross a synchronously withdrawn version admission.
    if (!deps.isUpdateAccessAllowed()) return Promise.resolve(snapshot);
    return runAdFreeStoreAction(purchaseAdFreeInternal);
  }

  async function restoreAdFreeInternal(): Promise<AdFreeSnapshot> {
    await initializeAdFree();
    if (!purchases || !configured) {
      publish({ purchaseStatus: 'failed', errorCode: snapshot.errorCode ?? 'sdk-unavailable' });
      return snapshot;
    }
    publish({ purchaseStatus: 'restoring', errorCode: null });
    let appleSynced = false;
    try {
      // RevenueCat's StoreKit 2 restore does not force an Apple transaction refresh.
      if (deps.store() === 'ios') {
        await deps.syncAppleStorePurchases();
        appleSynced = true;
      }
      if (!await restoreAndReconcile()) publish({ purchaseStatus: 'idle', errorCode: 'entitlement-not-found' });
    } catch (error) {
      if (isStoreCancellation(error)) publish({ purchaseStatus: 'idle', errorCode: 'store-sync-cancelled' });
      else {
        const code = String((error as { code?: unknown })?.code ?? 'restore-failed');
        const reconciled = await reconcileFreshAfterRecoveryError();
        if (!reconciled) publish({ purchaseStatus: 'failed', errorCode: deps.store() === 'ios' ? appleRecoveryErrorCode(error, appleSynced) : code });
      }
    }
    return snapshot;
  }

  function restoreAdFree(): Promise<AdFreeSnapshot> {
    // A queued press cannot cross a synchronously withdrawn version admission.
    if (!deps.isUpdateAccessAllowed()) return Promise.resolve(snapshot);
    return runAdFreeStoreAction(restoreAdFreeInternal);
  }

  function getAdFreeProductId(): string | null {
    const store = deps.store();
    return store ? productIdFor(store) : null;
  }

  return {
    isAdFreeStoreAllowed,
    getAdFreeSnapshot,
    getAdFreePricing,
    getAdFreePaywallOffering,
    getActiveEntitlement,
    refreshAdFreeAfterPaywall,
    subscribeAdFree,
    getAppUserId,
    isAdFreeEntitledNow,
    canRequestAdsForEntitlement,
    initializeAdFree,
    purchaseAdFree,
    restoreAdFree,
    getAdFreeProductId,
    recoverProOffering,
  };
}

export type AdFreeRuntime = ReturnType<typeof createAdFreeRuntime>;
