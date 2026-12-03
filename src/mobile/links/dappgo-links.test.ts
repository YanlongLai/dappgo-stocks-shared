import {
  APP_CAMPAIGN_SLUG,
  buildCrossPromoUrl,
  buildLandingUrl,
  buildShareLandingUrl,
  withShareLandingLink,
} from './dappgo-links';

const US_IOS = 'https://apps.apple.com/us/app/us-stocks/id6768116546';
const US_PLAY = 'https://play.google.com/store/apps/details?id=com.dappgo.usstocksapp';

describe('dappgo-links', () => {
  it('builds the share landing url with the app/share source', () => {
    expect(buildShareLandingUrl('tw-stocks')).toBe('https://dappgo.com/tw-stocks?utm_source=app&utm_medium=share');
    expect(buildShareLandingUrl('us-stocks')).toBe('https://dappgo.com/us-stocks?utm_source=app&utm_medium=share');
    expect(buildShareLandingUrl('options')).toBe('https://dappgo.com/options?utm_source=app&utm_medium=share');
  });

  it('appends the landing link on its own final line, once', () => {
    const out = withShareLandingLink('Hello\nbye\n\n', 'tw-stocks');
    expect(out).toBe('Hello\nbye\n\nhttps://dappgo.com/tw-stocks?utm_source=app&utm_medium=share');
    expect(withShareLandingLink(out, 'tw-stocks')).toBe(out);
  });

  it('keeps an existing web link and puts the landing link after it', () => {
    const lines = withShareLandingLink('x\n\nhttps://stocks.dappgo.com/tw/stock/2330', 'tw-stocks').split('\n');
    expect(lines[2]).toBe('https://stocks.dappgo.com/tw/stock/2330');
    expect(lines[lines.length - 1]).toMatch(/^https:\/\/dappgo\.com\/tw-stocks\?/);
  });

  it('tags the App Store link with ct and keeps one query string', () => {
    expect(buildCrossPromoUrl('us-stocks', US_IOS, 'tw-stocks', 'ios'))
      .toBe('https://apps.apple.com/us/app/us-stocks/id6768116546?ct=app-tw-crosspromo&mt=8');
    expect(buildCrossPromoUrl('us-stocks', `${US_IOS}?x=1`, 'tw-stocks', 'ios')).not.toContain('x=1');
  });

  it('tags the Google Play link with an encoded referrer', () => {
    expect(buildCrossPromoUrl('us-stocks', US_PLAY, 'tw-stocks', 'android'))
      .toBe(`${US_PLAY}&referrer=utm_source%3Dapp%26utm_medium%3Dtw-crosspromo`);
  });

  it('sends web and other platforms to the landing page', () => {
    expect(buildCrossPromoUrl('us-stocks', 'https://stocks.dappgo.com/us/', 'tw-stocks', 'web'))
      .toBe('https://dappgo.com/us-stocks?utm_source=app&utm_medium=crosspromo');
    expect(buildLandingUrl('options', 'crosspromo')).toBe('https://dappgo.com/options?utm_source=app&utm_medium=crosspromo');
  });

  it('keeps every iOS campaign name within the App Store limit', () => {
    for (const from of Object.keys(APP_CAMPAIGN_SLUG) as Array<keyof typeof APP_CAMPAIGN_SLUG>) {
      const url = buildCrossPromoUrl('options', 'https://apps.apple.com/app/id6768116720', from, 'ios');
      expect(url.match(/ct=([^&]+)/)![1].length).toBeLessThanOrEqual(40);
    }
  });
});
