import { create } from 'zustand';
import type { AdFreeSource } from './ad-free-events';
import { markReviewPaywallShown } from '../review/review-session';

/**
 * The two ways into a purchase screen (remove-ads sheet, Pro paywall). Neither ever starts a
 * store payment, and neither opens for a user who already has what it sells. The app passes
 * its entitlement checks, its RevenueCat gate (@dappgo/revenuecat-env) and its analytics.
 */

/** Where the user asked for Pro. Sent with every paywall event. */
export type ProPaywallSource =
  | 'valuation_hub' | 'valuation_detail' | 'valuation_track' | 'dashboard_card' | 'stock_card' | 'settings' | 'ad_free_sheet';

export interface AdFreeSheetState {
  /** Entry that opened the sheet; null when closed. */
  source: AdFreeSource | null;
  nudgeVisible: boolean;
  open: (source: AdFreeSource) => void;
  close: () => void;
  setNudgeVisible: (visible: boolean) => void;
}

export interface AdFreeSheetDeps {
  isRevenueCatAllowed(): boolean;
  isAdFreeEntitledNow(): boolean;
  isProEntitledNow(): boolean;
  /** analytics: adfree_entry_tap { source } */
  logEntryTap(source: AdFreeSource): void;
}

export function createAdFreeSheet(deps: AdFreeSheetDeps) {
  const useAdFreeSheetStore = create<AdFreeSheetState>((set) => ({
    source: null,
    nudgeVisible: false,
    open: (source) => set({ source, nudgeVisible: false }),
    close: () => set({ source: null }),
    setNudgeVisible: (nudgeVisible) => set({ nudgeVisible: nudgeVisible && deps.isRevenueCatAllowed() }),
  }));

  /** Single way into the purchase sheet. Never starts a store payment and never opens for an entitled user. */
  function openAdFreeSheet(source: AdFreeSource): void {
    // A Pro subscriber already has no ads: never offer them the remove-ads purchase.
    if (deps.isAdFreeEntitledNow() || deps.isProEntitledNow() || !deps.isRevenueCatAllowed()) return;
    deps.logEntryTap(source);
    markReviewPaywallShown();
    useAdFreeSheetStore.getState().open(source);
  }

  function closeAdFreeSheet(): void {
    useAdFreeSheetStore.getState().close();
  }

  return { useAdFreeSheetStore, openAdFreeSheet, closeAdFreeSheet };
}

export interface ProPaywallState {
  source: ProPaywallSource | null;
  open: (source: ProPaywallSource) => void;
  close: () => void;
}

export interface ProPaywallDeps {
  isRevenueCatAllowed(): boolean;
  isProEntitledNow(): boolean;
  /** analytics: pro_paywall_entry_tap { source } */
  logEntryTap(source: ProPaywallSource): void;
}

export function createProPaywall(deps: ProPaywallDeps) {
  const useProPaywallStore = create<ProPaywallState>((set) => ({
    source: null,
    open: (source) => set({ source }),
    close: () => set({ source: null }),
  }));

  /** Single way into the Pro paywall. Never starts a payment and never opens for a subscriber. */
  function openProPaywall(source: ProPaywallSource): void {
    if (deps.isProEntitledNow() || !deps.isRevenueCatAllowed()) return;
    deps.logEntryTap(source);
    markReviewPaywallShown();
    useProPaywallStore.getState().open(source);
  }

  function closeProPaywall(): void {
    useProPaywallStore.getState().close();
  }

  return { useProPaywallStore, openProPaywall, closeProPaywall };
}
