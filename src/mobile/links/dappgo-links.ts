/**
 * Campaign-tagged DappGo links for in-app traffic (share and cross-promotion).
 *
 * The dappgo.com landing pages do not read any query parameter yet (their store links are static,
 * `ct=web-<page>-<position>`), so shared landing links carry the standard UTM pair
 * `utm_source=app&utm_medium=share`. Direct store links mirror the website's store-links.js:
 * App Store `ct=app-<from>-<position>`, Google Play `referrer=utm_source=app&utm_medium=<from>-<position>`.
 */
import type { DappGoApp } from '../../dappgo-products';

export const CAMPAIGN_SOURCE = 'app';
export type LinkPosition = 'share' | 'crosspromo';
export type LinkPlatform = 'ios' | 'android' | 'web' | string;

/** Landing pages on dappgo.com, one per app. */
export const LANDING_URLS: Record<DappGoApp, string> = {
  'tw-stocks': 'https://dappgo.com/tw-stocks',
  'us-stocks': 'https://dappgo.com/us-stocks',
  options: 'https://dappgo.com/options',
};

/** Short slug of the app that sends the traffic, used inside ct / utm_medium. */
export const APP_CAMPAIGN_SLUG: Record<DappGoApp, string> = {
  'tw-stocks': 'tw',
  'us-stocks': 'us',
  options: 'options',
};

/** App Store campaign names are limited to 40 characters. */
const CT_MAX = 40;

/** `https://dappgo.com/tw-stocks?utm_source=app&utm_medium=share` */
export function buildLandingUrl(app: DappGoApp, position: LinkPosition): string {
  return `${LANDING_URLS[app]}?utm_source=${CAMPAIGN_SOURCE}&utm_medium=${position}`;
}

/** The link appended to every shared text. */
export function buildShareLandingUrl(app: DappGoApp): string {
  return buildLandingUrl(app, 'share');
}

/** Append the landing link on its own line at the end of a share message. */
export function withShareLandingLink(text: string, app: DappGoApp): string {
  const url = buildShareLandingUrl(app);
  const body = text.replace(/\s+$/, '');
  return body.includes(url) ? body : `${body}\n\n${url}`;
}

/**
 * Destination for a cross-promo tap: the store page (App Store on iOS, Google Play on Android) of
 * `targetStoreUrl` tagged with the sending app, or the target's landing page on every other platform.
 */
export function buildCrossPromoUrl(
  target: DappGoApp,
  targetStoreUrl: string,
  from: DappGoApp,
  platform: LinkPlatform,
): string {
  const medium = `${APP_CAMPAIGN_SLUG[from]}-crosspromo`;
  if (platform === 'ios') {
    const ct = `${CAMPAIGN_SOURCE}-${medium}`;
    if (ct.length > CT_MAX) throw new Error(`App Store campaign longer than ${CT_MAX} characters: ${ct}`);
    const base = targetStoreUrl.split('?')[0];
    return `${base}?ct=${ct}&mt=8`;
  }
  if (platform === 'android') {
    const referrer = encodeURIComponent(`utm_source=${CAMPAIGN_SOURCE}&utm_medium=${medium}`);
    const joiner = targetStoreUrl.includes('?') ? '&' : '?';
    return `${targetStoreUrl}${joiner}referrer=${referrer}`;
  }
  return buildLandingUrl(target, 'crosspromo');
}
