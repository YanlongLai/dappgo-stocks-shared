import {
  INITIAL_PRO_SNAPSHOT, isProEntitled, proSnapshotFromCustomerInfo, restoreProSnapshot,
  type ProSnapshot,
} from './pro';
import type { CustomerInfo } from './entitlement';
import type { GetStorage } from '../storage/key-value-storage';

/**
 * DappGo Pro subscription state for one app. RevenueCat is owned by the app's ad-free module
 * (one SDK configuration, one listener); it hands every CustomerInfo and the `pro` offering
 * to this state. Nothing here talks to the store.
 */
export type ProOffering = { identifier?: string; availablePackages?: unknown[]; metadata?: Record<string, unknown> };

/** Same key in every app (each app has its own storage sandbox). */
export const PRO_SNAPSHOT_STORAGE_KEY = '@dappgo/pro-snapshot/v1';

export interface ProState {
  /** Called by the RevenueCat owner for every CustomerInfo it reads or receives. */
  applyProCustomerInfo(info: CustomerInfo): void;
  /** Offline start: trust the last verified snapshot until RevenueCat answers (72 hours at most). */
  hydratePro(): Promise<void>;
  setProOffering(next: ProOffering | null): void;
  getProOffering(): ProOffering | null;
  getProSnapshot(): ProSnapshot;
  subscribePro(listener: () => void): () => void;
  isProEntitledNow(now?: number): boolean;
  /** Test-only reset. */
  __resetProForTests(): void;
}

export function createProState(getStorage: GetStorage): ProState {
  const listeners = new Set<() => void>();
  let snapshot: ProSnapshot = INITIAL_PRO_SNAPSHOT;
  let offering: ProOffering | null = null;
  let hydration: Promise<void> | null = null;

  function publish(next: ProSnapshot): void {
    snapshot = Object.freeze(next);
    for (const listener of listeners) {
      try { listener(); } catch { /* observers cannot interrupt purchase state */ }
    }
  }

  return {
    applyProCustomerInfo(info) {
      publish(proSnapshotFromCustomerInfo(info, Date.now()));
      void Promise.resolve(getStorage().setItem(PRO_SNAPSHOT_STORAGE_KEY, JSON.stringify(snapshot))).catch(() => undefined);
    },
    hydratePro() {
      hydration ??= (async () => {
        try {
          const raw = await getStorage().getItem(PRO_SNAPSHOT_STORAGE_KEY);
          // A fresh RevenueCat read that arrived first always wins.
          if (raw && snapshot.status === 'unknown') publish(restoreProSnapshot(JSON.parse(raw)));
        } catch { /* unreadable storage means "unknown" */ }
      })();
      return hydration;
    },
    setProOffering(next) {
      if (offering === next) return;
      offering = next;
      publish({ ...snapshot });
    },
    getProOffering: () => offering,
    getProSnapshot: () => snapshot,
    subscribePro(listener) {
      listeners.add(listener); return () => { listeners.delete(listener); };
    },
    isProEntitledNow: (now = Date.now()) => isProEntitled(snapshot, now),
    __resetProForTests() {
      snapshot = INITIAL_PRO_SNAPSHOT; offering = null; hydration = null; listeners.clear();
    },
  };
}
