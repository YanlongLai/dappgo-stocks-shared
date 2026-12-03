import { getFollowLinks } from './follow-links';

describe('follow links', () => {
  it.each(['en', 'zh-tw'] as const)('%s links are unique https profile URLs', (variant) => {
    const links = getFollowLinks(variant);
    expect(links.length).toBeGreaterThanOrEqual(4);
    expect(new Set(links.map((l) => l.network)).size).toBe(links.length);
    for (const l of links) expect(l.url).toMatch(/^https:\/\/(www\.)?[a-z.]+\/[^\s]+$/);
  });

  it('uses the 繁中 accounts for the TW variant', () => {
    const urls = getFollowLinks('zh-tw').map((l) => l.url).join(' ');
    expect(urls).toContain('@dappgo.tw');
    // Instagram moved to a new account (Owner 2026-12-02); Threads keeps the dotted handle.
    expect(urls).toContain('https://www.instagram.com/dappgo_tw/');
    expect(urls).not.toContain('instagram.com/dappgo.tw');
    expect(urls).toContain('dappgo-tw');
    expect(urls).toContain('@dappgotw');
  });
});
