/**
 * Contract: every event this package still emits (monetization.ts, ad-free-events.ts) is either part of the
 * app-kit v1 vocabulary with compatible params, or a legacy name listed for dual-send. Fails if the two drift.
 */
import { EVENT_NAMES, EVENT_RULES, LEGACY_EVENT_NAMES, isEventName, resolveBuildChannel as kitChannel, priceTier as kitTier } from '@dappgo/analytics-events';
import { MONETIZATION_EVENT_NAMES, monetizationEvent, priceTier, resolveBuildChannel, BUILD_CHANNELS, PAYWALL_KINDS, PURCHASE_RESULTS } from './monetization';
import { AD_FREE_EVENT_NAMES } from '../mobile/purchases/ad-free-events';

describe('shared ↔ @dappgo/analytics-events', () => {
  it('every shared monetization event is a v1 event, and its params are v1 params', () => {
    const samples: Record<string, Record<string, string>> = {
      paywall_view: { source: 'settings', paywall_kind: 'rc_ui' },
      offer_tap: { product: 'p', price_tier: 'low', source: 's', paywall_kind: 'custom' },
      purchase_start: { product: 'p', paywall_kind: 'rc_ui' },
      purchase_result: { product: 'p', result: 'success', paywall_kind: 'rc_ui' },
      restore_tap: { source: 'settings' },
      trial_start: { market: 'us' }, trial_view: { market: 'tw' }, trial_expired: { market: 'options' },
      trial_to_purchase: { market: 'us', product: 'p' },
    };
    for (const name of MONETIZATION_EVENT_NAMES) {
      expect(isEventName(name)).toBe(true);
      const { params } = monetizationEvent(name, samples[name] as never, 'production');
      const allowed = new Set([...Object.keys(EVENT_RULES[name as keyof typeof EVENT_RULES]), 'build_channel']);
      for (const key of Object.keys(params)) expect([name, allowed.has(key)]).toEqual([name, true]);
    }
  });

  it('ad-free event names are listed as legacy for every stock app (dual-sent for one release)', () => {
    for (const app of ['us-stocks', 'tw-stocks', 'options']) {
      const legacy = new Set(LEGACY_EVENT_NAMES[app]);
      for (const name of ['adfree_sheet_view', 'adfree_purchase_start', 'adfree_purchase_success', 'adfree_purchase_cancel', 'adfree_purchase_fail', 'adfree_restore_result']) {
        expect([app, name, legacy.has(name)]).toEqual([app, name, true]);
      }
    }
    for (const name of AD_FREE_EVENT_NAMES) expect(EVENT_NAMES).not.toContain(name);
  });

  it('constants and helpers are the app-kit ones', () => {
    expect([...BUILD_CHANNELS]).toEqual(['dev', 'internal', 'testflight', 'production']);
    expect([...PAYWALL_KINDS]).toEqual(['rc_ui', 'custom']);
    expect([...PURCHASE_RESULTS]).toEqual(['success', 'cancel', 'fail', 'pending']);
    for (const input of [{ isDev: true }, { isDev: false, isTestFlight: true }, { isDev: false, profile: 'preview' }, { isDev: false }]) {
      expect(resolveBuildChannel(input)).toBe(kitChannel(input));
    }
    for (const usd of [0.99, 4.99, 20, 0, null]) expect(priceTier(usd)).toBe(kitTier(usd));
  });
});
