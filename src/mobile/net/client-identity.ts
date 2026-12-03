/**
 * App identity on requests to DappGo's own hosts, so Cloudflare can tell the apps apart:
 *   User-Agent: DappGo-<App>/<version> (<ios|android> <osVersion>; build <build>; <channel>)
 *   X-DappGo-Client: <App>/<version>/<channel>
 * Never sent to third parties (ads, RevenueCat, Firebase, stores) and never carries user or device IDs.
 */
export type ClientChannel = 'dev' | 'release';
export type ClientInfo = {
  app: string;
  version: string;
  build: string;
  os: 'ios' | 'android';
  osVersion: string;
  channel: ClientChannel;
};
export type ClientHeaders = { 'User-Agent': string; 'X-DappGo-Client': string };

/** `dev` for __DEV__ (Metro/local) builds, `release` otherwise. */
export function clientChannel(isDev: boolean): ClientChannel {
  return isDev ? 'dev' : 'release';
}

// Header values stay plain ASCII tokens: no spaces, parentheses or separators can leak in from config.
const token = (value: string, fallback: string) => {
  const clean = String(value ?? '').trim().replace(/[^A-Za-z0-9._-]/g, '');
  return clean || fallback;
};

export function buildClientHeaders(info: ClientInfo): ClientHeaders {
  const app = token(info.app, 'App');
  const version = token(info.version, '0');
  const build = token(info.build, '0');
  const osVersion = token(info.osVersion, '0');
  const os = info.os === 'ios' ? 'ios' : 'android';
  return {
    'User-Agent': `DappGo-${app}/${version} (${os} ${osVersion}; build ${build}; ${info.channel})`,
    'X-DappGo-Client': `${app}/${version}/${info.channel}`,
  };
}

/** Own hosts only: dappgo.com and its subdomains, over HTTPS. */
export function isOwnHost(url: string): boolean {
  const match = /^https:\/\/([^/?#:@]+)(?::\d+)?(?:[/?#]|$)/i.exec(url.trim());
  if (!match) return false;
  const host = match[1].toLowerCase().replace(/\.$/, '');
  return host === 'dappgo.com' || host.endsWith('.dappgo.com');
}

type FetchInput = Parameters<typeof fetch>[0];
type FetchInit = Parameters<typeof fetch>[1];

function requestUrl(input: FetchInput): string {
  if (typeof input === 'string') return input;
  if (input && typeof (input as { url?: unknown }).url === 'string') return (input as { url: string }).url;
  return String(input);
}

/** Wraps fetch: own-host requests get the identity headers unless the caller already set them. */
export function withClientHeaders(fetchImpl: typeof fetch, headers: ClientHeaders): typeof fetch {
  const wrapped = (input: FetchInput, init?: FetchInit) => {
    if (!isOwnHost(requestUrl(input))) return fetchImpl(input, init);
    const merged = new Headers((init?.headers ?? (typeof input === 'object' && input && 'headers' in input
      ? (input as Request).headers : undefined)) as HeadersInit | undefined);
    for (const [name, value] of Object.entries(headers)) if (!merged.has(name)) merged.set(name, value);
    return fetchImpl(input, { ...init, headers: merged });
  };
  return wrapped as typeof fetch;
}
