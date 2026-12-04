/**
 * Official DappGo social accounts shown in Settings → "Follow DappGo".
 * English apps (US Stocks, Options) use the English accounts; the TW app uses
 * the 繁中 accounts. An account whose profile URL is not confirmed is left out.
 */
export type FollowNetwork = 'threads' | 'instagram' | 'facebook' | 'linkedin' | 'youtube';

export interface FollowLink {
  network: FollowNetwork;
  label: string;
  url: string;
  icon: 'logo-instagram' | 'logo-facebook' | 'logo-linkedin' | 'logo-youtube' | 'at-outline';
}

export type FollowVariant = 'en' | 'zh-tw';

const EN: FollowLink[] = [
  { network: 'threads', label: 'Threads', url: 'https://www.threads.com/@dappgo', icon: 'at-outline' },
  { network: 'instagram', label: 'Instagram', url: 'https://www.instagram.com/dappgo/', icon: 'logo-instagram' },
  { network: 'facebook', label: 'Facebook', url: 'https://www.facebook.com/dappgo', icon: 'logo-facebook' },
  { network: 'linkedin', label: 'LinkedIn', url: 'https://www.linkedin.com/company/dappgo/', icon: 'logo-linkedin' },
  { network: 'youtube', label: 'YouTube', url: 'https://www.youtube.com/@dappgo', icon: 'logo-youtube' },
];

// Facebook 繁中 page URL is not confirmed yet, so it is intentionally absent.
const ZH_TW: FollowLink[] = [
  { network: 'threads', label: 'Threads', url: 'https://www.threads.com/@dappgo.tw', icon: 'at-outline' },
  { network: 'instagram', label: 'Instagram', url: 'https://www.instagram.com/dappgo_tw/', icon: 'logo-instagram' },
  { network: 'linkedin', label: 'LinkedIn', url: 'https://www.linkedin.com/company/dappgo-tw/', icon: 'logo-linkedin' },
  { network: 'youtube', label: 'YouTube', url: 'https://www.youtube.com/@dappgotw', icon: 'logo-youtube' },
];

export function getFollowLinks(variant: FollowVariant): readonly FollowLink[] {
  return variant === 'zh-tw' ? ZH_TW : EN;
}
