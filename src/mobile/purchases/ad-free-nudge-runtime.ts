import {
  parseAdFreeNudgeState, recordAdFreeIntroShown, recordAdFreeNudgeDismissed, recordAdFreeNudgeShown,
  shouldOpenAdFreeIntro, shouldShowAdFreeNudge, type AdFreeNudgeState,
} from './ad-free-nudge';
import type { AdFreeSource } from './ad-free-events';
import type { AdFreeSheetState } from './purchase-entry';
import type { AdFreeIntroGate } from './ad-free-intro-gate';
import type { GetStorage } from '../storage/key-value-storage';

/** What the remove-ads nudge needs from the app. */
export interface AdFreeNudgeDeps {
  /** Per-app storage key, e.g. '@dappgo/us-stocks/ad-free-nudge/v1'. */
  storageKey: string;
  getStorage: GetStorage;
  /** Platform.OS === 'web' (no ads, no nudge). */
  isWeb(): boolean;
  /** Ad-free or Pro. */
  isEntitled(): boolean;
  sheet: { getState(): AdFreeSheetState; openAdFreeSheet(source: AdFreeSource): void };
  gate: Pick<AdFreeIntroGate, 'isOnboardingComplete' | 'canOpenAdFreeIntroNow'>;
  /** analytics: adfree_nudge_dismiss {} */
  logNudgeDismiss(): void;
}

export interface AdFreeNudge {
  /** Called when a full-screen interstitial closes: maybe show the bottom card. */
  onInterstitialClosed(now?: number): Promise<void>;
  /**
   * Called when an app-open or interstitial ad closes. Opens the full remove-ads sheet once per
   * install, but never during onboarding and never in the first session: until then the intro is
   * deferred (no card either) and opens at the first full-screen ad after that. Once it has been
   * shown, only interstitials may show the small card (7-day rule).
   */
  onFullscreenAdClosed(format: 'app_open' | 'interstitial', now?: number): Promise<void>;
  dismissAdFreeNudge(): Promise<void>;
  /** Test seam: drop the in-memory copy so storage is read again. */
  resetAdFreeNudgeForTests(): void;
}

export function createAdFreeNudge(deps: AdFreeNudgeDeps): AdFreeNudge {
  let state: AdFreeNudgeState | null = null;
  let queue: Promise<unknown> = Promise.resolve();

  async function load(): Promise<AdFreeNudgeState> {
    if (state) return state;
    try { state = parseAdFreeNudgeState(await deps.getStorage().getItem(deps.storageKey)); }
    catch { state = parseAdFreeNudgeState(null); }
    return state;
  }

  function save(next: AdFreeNudgeState): void {
    state = next;
    queue = queue.catch(() => undefined).then(() => deps.getStorage().setItem(deps.storageKey, JSON.stringify(next)));
    void queue.catch(() => undefined);
  }

  async function onInterstitialClosed(now: number = Date.now()): Promise<void> {
    if (deps.isWeb()) return;
    try {
      const current = await load();
      const store = deps.sheet.getState();
      if (store.nudgeVisible || store.source) return;
      if (!shouldShowAdFreeNudge({ entitled: deps.isEntitled(), now, state: current })) return;
      save(recordAdFreeNudgeShown(current, now));
      store.setNudgeVisible(true);
    } catch { /* A card is never worth surfacing an error. */ }
  }

  async function onFullscreenAdClosed(format: 'app_open' | 'interstitial', now: number = Date.now()): Promise<void> {
    if (deps.isWeb()) return;
    try {
      const current = await load();
      const store = deps.sheet.getState();
      if (store.nudgeVisible || store.source) return;
      if (!deps.gate.isOnboardingComplete()) return;
      if (shouldOpenAdFreeIntro({ entitled: deps.isEntitled(), state: current })) {
        if (!deps.gate.canOpenAdFreeIntroNow()) return; // deferred, not spent: introShownAt stays null
        save(recordAdFreeIntroShown(current, now));
        deps.sheet.openAdFreeSheet('auto');
        return;
      }
    } catch { return; }
    if (format === 'interstitial') await onInterstitialClosed(now);
  }

  async function dismissAdFreeNudge(): Promise<void> {
    deps.sheet.getState().setNudgeVisible(false);
    deps.logNudgeDismiss();
    save(recordAdFreeNudgeDismissed(await load()));
  }

  function resetAdFreeNudgeForTests(): void { state = null; queue = Promise.resolve(); }

  return { onInterstitialClosed, onFullscreenAdClosed, dismissAdFreeNudge, resetAdFreeNudgeForTests };
}
