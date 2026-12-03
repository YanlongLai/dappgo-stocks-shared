/**
 * Paywall funnel and trial events (1.12.0 plan §3.6). One catalogue for the
 * three stock apps and Number RPG: same names, same params. Revenue comes from
 * RevenueCat; these events record intent before the purchase, joined on
 * `product`.
 *
 * Callers send nothing when analytics consent is off (the apps' existing
 * `analyticsEnabled` gate) and never attach personal data or stock lists.
 */

// The app event vocabulary now lives in dappgo-app-kit `@dappgo/analytics-events` (PR 17,
// DEPLOY_ENGINE_DECOUPLING_20261203), used by all five apps. The shared constants come from there;
// this module keeps the 1.12/2.0 MonetizationEventMap for apps that have not switched yet.
// New code: import { analyticsEvent, createPaywallFunnel, ... } from '@dappgo/analytics-events'.
import {
  BUILD_CHANNELS, PAYWALL_KINDS, PURCHASE_RESULTS,
  priceTier as kitPriceTier, resolveBuildChannel as kitResolveBuildChannel,
  type BuildChannel, type PaywallKind, type PurchaseResult,
} from '@dappgo/analytics-events';

export { BUILD_CHANNELS, PAYWALL_KINDS, PURCHASE_RESULTS };
export type { BuildChannel, PaywallKind, PurchaseResult };

export const TRIAL_MARKETS = ['us', 'tw', 'options'] as const;
export type TrialMarket = typeof TRIAL_MARKETS[number];

export type MonetizationEventMap = {
  /** A paywall or shop screen was shown. source: e.g. valuation_tile, ai_summary, settings, out_of_lives, shop_tab. */
  paywall_view: { source: string; paywall_kind: PaywallKind };
  /** A plan or product was tapped. */
  offer_tap: { product: string; price_tier: string; source: string; paywall_kind: PaywallKind };
  /** The system payment sheet opened. */
  purchase_start: { product: string; paywall_kind: PaywallKind };
  /** The payment ended. */
  purchase_result: { product: string; result: PurchaseResult; paywall_kind: PaywallKind };
  restore_tap: { source: string };
  /** Stock apps: the valuation trial started. */
  trial_start: { market: TrialMarket };
  /** Stock apps: valuation opened during the trial (at most once a day; see shouldLogTrialView). */
  trial_view: { market: TrialMarket };
  /** Stock apps: first open after the trial ended. */
  trial_expired: { market: TrialMarket };
  /** Stock apps: purchase during or after the trial. */
  trial_to_purchase: { market: TrialMarket; product: string };
};
export type MonetizationEventName = keyof MonetizationEventMap;

export const MONETIZATION_EVENT_NAMES: readonly MonetizationEventName[] = [
  'paywall_view', 'offer_tap', 'purchase_start', 'purchase_result', 'restore_tap',
  'trial_start', 'trial_view', 'trial_expired', 'trial_to_purchase',
];

/** Firebase limits: names ≤ 40 chars, param values ≤ 100 chars. */
const MAX_VALUE = 100;
/** Identifiers only: lowercase letters, digits, _ . - (a product id or a source slug, never free text). */
const SAFE = /^[a-z0-9_.\-]+$/;

function clean(key: string, value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const v = value.trim().toLowerCase().slice(0, MAX_VALUE);
  if (!v || !SAFE.test(v)) return key === 'source' ? 'unknown' : null;
  return v;
}

/**
 * Build one event's payload. Every event carries `build_channel` so internal
 * and TestFlight data never mix with production. Unknown keys are dropped;
 * values that are not plain identifiers become 'unknown' (source) or are dropped.
 */
export function monetizationEvent<N extends MonetizationEventName>(
  name: N,
  params: MonetizationEventMap[N],
  buildChannel: BuildChannel,
): { name: N; params: Record<string, string> } {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) {
    if (key === 'result' && !(PURCHASE_RESULTS as readonly string[]).includes(String(value))) continue;
    if (key === 'paywall_kind' && !(PAYWALL_KINDS as readonly string[]).includes(String(value))) continue;
    if (key === 'market' && !(TRIAL_MARKETS as readonly string[]).includes(String(value))) continue;
    const v = clean(key, value);
    if (v !== null) out[key] = v;
  }
  out.build_channel = (BUILD_CHANNELS as readonly string[]).includes(buildChannel) ? buildChannel : 'dev';
  return { name, params: out };
}

/**
 * Pick the channel from what the app knows at runtime: a dev build, the EAS
 * profile, and (iOS) whether the receipt is a sandbox one (TestFlight).
 */
export function resolveBuildChannel(input: { isDev: boolean; profile?: string | null; isTestFlight?: boolean | null }): BuildChannel {
  return kitResolveBuildChannel(input);
}

/** trial_view goes out at most once per local calendar day. */
export function shouldLogTrialView(lastLoggedDay: string | null, now: Date = new Date()): { log: boolean; day: string } {
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return { log: lastLoggedDay !== day, day };
}

/** Price tier for offer_tap without sending the localized price: 'low' < 3, 'mid' < 10, 'high' otherwise (USD-equivalent). */
export function priceTier(usd: number | null | undefined): string {
  return kitPriceTier(usd);
}

/**
 * Trial requests say which kind of build sent them (2.0.1) so the gateway can
 * count test and real users apart. Only the channel word — never an id.
 */
export const CHANNEL_HEADER = 'X-DappGo-Channel';
export function channelHeader(channel: BuildChannel): Record<string, string> {
  return { [CHANNEL_HEADER]: (BUILD_CHANNELS as readonly string[]).includes(channel) ? channel : 'dev' };
}
