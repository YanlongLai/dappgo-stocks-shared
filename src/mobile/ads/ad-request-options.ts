import type { AdConsentSnapshot } from './consent';

/** 'deferred': the system has not asked yet and this app open will not ask; non-personalized ads may load. */
export type TrackingAuthorization = 'pending' | 'deferred' | 'granted' | 'denied' | 'unavailable-or-error';
export type TrackingAdConsent = AdConsentSnapshot & Readonly<{
  trackingAuthorized?: boolean;
  requestEpoch?: number;
  trackingStatus?: TrackingAuthorization;
  /**
   * False only when UMP says consent is not required: there is no TCF answer there, so a missing
   * personalization purpose is not a refusal. Anything else keeps the purposes binding.
   */
  purposesApply?: boolean;
}>;

/**
 * UMP consent is required on every platform. On iOS, foreground requests wait
 * only while ATT is pending; granted, denied (including restricted),
 * deferred and unavailable/error states may request ads.
 */
export function canUseAdRequest(consent: TrackingAdConsent, platform: string, foreground: boolean): boolean {
  return consent.canRequestAds && (platform !== 'ios' || (
    foreground && (consent.trackingStatus ?? 'pending') !== 'pending'
  ));
}

/**
 * iOS: personalized ads need ATT, plus the ad-personalization purposes where UMP requires consent. A US-state
 * opt-out (GPP) is read and applied by the ads SDK itself.
 */
export function adRequestOptions(consent: TrackingAdConsent, platform: string) {
  return platform === 'ios'
    ? { requestNonPersonalizedAdsOnly: consent.trackingAuthorized !== true ||
      (consent.purposesApply !== false && consent.adPersonalization !== true) }
    : undefined;
}

export function adRequestIdentity(consent: TrackingAdConsent): string {
  return JSON.stringify([
    consent.canRequestAds, consent.adStorage, consent.adUserData, consent.adPersonalization,
    consent.trackingAuthorized, consent.trackingStatus, consent.requestEpoch, consent.purposesApply !== false,
  ]);
}
