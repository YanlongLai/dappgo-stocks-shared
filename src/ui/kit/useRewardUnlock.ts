import { useCallback, useEffect, useRef, useState } from 'react';
import type { SummaryRewardOffer } from '../../mobile/ads/ai-summary-rewarded-types';

/**
 * How the app opens the summary. The functions are the app's ad module
 * (shared `mobile/ads/ai-summary-interstitial`, or an app adapter around it);
 * the kit never imports an ad module itself.
 */
export interface AiSummaryReveal {
  /** True while a rewarded ad is ready; the button then says "Watch ad to unlock". */
  offersAd: () => boolean;
  /** Runs only from the user's tap. Resolve true to open the summary. */
  request: (offer: SummaryRewardOffer) => boolean | Promise<boolean>;
  /** Called once per reveal. */
  onRevealed?: () => void;
}

/** Rewarded inventory loads asynchronously: the button rechecks this often, this many times. */
export const OFFER_RECHECK_MS = 2000;
export const OFFER_RECHECK_TIMES = 30;

export type RewardOfferTexts = Omit<SummaryRewardOffer, 'isCurrent' | 'optedIn'>;

/** Content opened since the app started. The reward texts promise it until the app is closed, so a fold or a page change keeps it. */
const unlocked = new Set<string>();
const UNLOCKED_KEPT = 200;
export function resetRewardUnlocksForTests(): void { unlocked.clear(); }

export interface RewardUnlock {
  /** This content was opened before in this run of the app: open it without asking. */
  unlocked: boolean;
  /** An ad is ready: say so on the button before the tap. */
  offersAd: boolean;
  /**
   * From a tap only. `onAllowed` runs when the content may open: the ad was
   * earned, none was due, or the ad failed. Not after a cancel, nor when the
   * content changed or the card went away meanwhile. `optedIn` (default
   * `offersAd`): the user already agreed to the ad, so the ad module must not
   * ask again.
   */
  unlock: (offer: RewardOfferTexts, onAllowed: () => void, optedIn?: boolean) => void;
}

/** The one rewarded unlock of the kit, behind AiSummaryTile and ConclusionCard. */
export function useRewardUnlock({ reveal, contentKey, opened }: {
  reveal: AiSummaryReveal | null;
  /** Identity of the content; an unlock for other content is dropped. */
  contentKey: string;
  opened: boolean;
}): RewardUnlock {
  const latest = useRef({ reveal, contentKey, opened });
  latest.current = { reveal, contentKey, opened };
  const mounted = useRef(true);
  const pending = useRef(false);
  const [offersAd, setOffersAd] = useState(false);
  const offersAdRef = useRef(false);
  offersAdRef.current = offersAd;
  const known = unlocked.has(contentKey);
  const active = reveal != null && !opened && !known;

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    if (!active) { setOffersAd(false); return; }
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    const check = () => {
      let ready = false;
      try { ready = latest.current.reveal?.offersAd() ?? false; } catch { ready = false; }
      setOffersAd(ready);
      if (!ready && ++attempts < OFFER_RECHECK_TIMES) timer = setTimeout(check, OFFER_RECHECK_MS);
    };
    check();
    return () => { if (timer) clearTimeout(timer); };
  }, [active, contentKey]);

  const unlock = useCallback<RewardUnlock['unlock']>((offer, onAllowed, optedIn) => {
    const { reveal: source, contentKey: key } = latest.current;
    if (!source || pending.current || latest.current.opened) return;
    if (unlocked.has(key)) { onAllowed(); return; }
    pending.current = true;
    const isCurrent = () => mounted.current && key === latest.current.contentKey && !latest.current.opened;
    const finish = (allowed: boolean) => {
      pending.current = false;
      if (!isCurrent() || !allowed) return;
      if (unlocked.size >= UNLOCKED_KEPT) unlocked.delete(unlocked.values().next().value!);
      unlocked.add(key);
      onAllowed();
      latest.current.reveal?.onRevealed?.();
    };
    try {
      const result = source.request({ ...offer, isCurrent, optedIn: optedIn ?? offersAdRef.current });
      if (typeof result === 'boolean') finish(result);
      else void result.then(finish, () => finish(true));
    } catch { finish(true); }
  }, []);

  return { unlocked: known, offersAd: offersAd && !known, unlock };
}
