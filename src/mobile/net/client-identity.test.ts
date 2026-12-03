import { buildClientHeaders, clientChannel, isOwnHost, withClientHeaders, type ClientInfo } from './client-identity';

const info: ClientInfo = { app: 'USStocks', version: '1.8.5', build: '68', os: 'ios', osVersion: '18.1', channel: 'release' };

describe('client identity headers', () => {
  it('formats the User-Agent and X-DappGo-Client headers', () => {
    expect(buildClientHeaders(info)).toEqual({
      'User-Agent': 'DappGo-USStocks/1.8.5 (ios 18.1; build 68; release)',
      'X-DappGo-Client': 'USStocks/1.8.5/release',
    });
    expect(buildClientHeaders({ ...info, os: 'android', osVersion: '16', build: '40', channel: 'dev' })['User-Agent'])
      .toBe('DappGo-USStocks/1.8.5 (android 16; build 40; dev)');
  });

  it('maps __DEV__ to the dev channel and everything else to release', () => {
    expect(clientChannel(true)).toBe('dev');
    expect(clientChannel(false)).toBe('release');
  });

  it('keeps header values to safe tokens with no identifiers', () => {
    const headers = buildClientHeaders({ ...info, version: '1.8.5 (x)', build: '', osVersion: '18.1;evil' });
    expect(headers['User-Agent']).toBe('DappGo-USStocks/1.8.5x (ios 18.1evil; build 0; release)');
    expect(headers['X-DappGo-Client']).toBe('USStocks/1.8.5x/release');
  });

  it('scopes to dappgo.com and its subdomains over HTTPS only', () => {
    for (const url of ['https://data.dappgo.com/v1/x', 'https://dappgo.com/', 'https://rss.dappgo.com', 'HTTPS://DATA.DAPPGO.COM:443/a?b']) {
      expect(isOwnHost(url)).toBe(true);
    }
    for (const url of ['http://data.dappgo.com/v1', 'https://api.revenuecat.com/v1', 'https://googleads.g.doubleclick.net/',
      'https://firebaseinstallations.googleapis.com', 'https://evil-dappgo.com/', 'https://dappgo.com.evil.net/',
      'https://user@dappgo.com.evil.net/', 'not a url']) {
      expect(isOwnHost(url)).toBe(false);
    }
  });
});

describe('withClientHeaders', () => {
  const headers = buildClientHeaders(info);
  const sent = (mock: jest.Mock) => (mock.mock.calls[0] as unknown[])[1] as { headers?: Headers } | undefined;
  const sentHeaders = (mock: jest.Mock) => sent(mock)?.headers as Headers;

  it('adds both headers to own-host requests and keeps caller headers', async () => {
    const base = jest.fn(async () => new Response('{}'));
    await withClientHeaders(base as unknown as typeof fetch, headers)('https://data.dappgo.com/v1/a', { headers: { Accept: 'application/json' } });
    const h = sentHeaders(base);
    expect(h.get('user-agent')).toBe(headers['User-Agent']);
    expect(h.get('x-dappgo-client')).toBe('USStocks/1.8.5/release');
    expect(h.get('accept')).toBe('application/json');
  });

  it('never touches third-party requests', async () => {
    const base = jest.fn(async () => new Response('{}'));
    const init = { headers: { Accept: 'x' } };
    await withClientHeaders(base as unknown as typeof fetch, headers)('https://api.revenuecat.com/v1/subscribers', init);
    expect(sent(base)).toBe(init);
  });

  it('does not override a caller-provided User-Agent', async () => {
    const base = jest.fn(async () => new Response('{}'));
    await withClientHeaders(base as unknown as typeof fetch, headers)('https://data.dappgo.com/', { headers: { 'User-Agent': 'custom' } });
    expect(sentHeaders(base).get('user-agent')).toBe('custom');
  });
});
