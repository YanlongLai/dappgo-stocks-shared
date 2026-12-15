/**
 * Crash reports carry no watchlist, account or typed content. An error's message can (a ticker in a URL, an email
 * in a validation text), so only its type, a code and the stack are kept. The engine's own TypeError and
 * ReferenceError texts stay, without the quoted parts.
 */
const CODE = /^[A-Za-z][A-Za-z0-9_\-/]{0,60}$/;

export function scrubError(error: Error): Error {
  const name = /^[A-Za-z]{1,40}$/.test(error.name ?? '') ? error.name : 'Error';
  const code = (error as { code?: unknown }).code;
  const parts = [name];
  if (typeof code === 'string' && CODE.test(code)) parts.push(code);
  if ((name === 'TypeError' || name === 'ReferenceError') && !/https?:|@|\d{3,}/.test(error.message)) {
    parts.push(error.message.replace(/'[^']*'|"[^"]*"|`[^`]*`/g, '?').slice(0, 120));
  }
  const clean = new Error(parts.join(': '));
  clean.name = name;
  const frames = String(error.stack ?? '').split('\n').filter((line) => /^\s+at .+[:(]|@.*:\d+:\d+$|^\s+at .+native/.test(line));
  clean.stack = [`${name}: ${clean.message}`, ...frames].join('\n');
  return clean;
}

/** Static screen names only: tickers, ids and queries in a route become `:id`. */
export function scrubScreen(screen: string): string {
  const path = screen.split(/[?#]/)[0];
  if (!/^[\w\-./()[\]:^=]{1,80}$/.test(path)) return 'unnamed';
  return path.split('/').map((part) => (/^[A-Z0-9.^=\-]+$/.test(part) || /\d{3,}/.test(part) ? ':id' : part)).join('/');
}

type ErrorUtilsLike = { getGlobalHandler(): (error: unknown, fatal?: boolean) => unknown; setGlobalHandler(handler: (error: unknown, fatal?: boolean) => unknown): void };

/** Uncaught JS errors reach Crashlytics through the global handler: clean them before it. Release builds only. */
export function scrubUncaughtErrors(): void {
  const scope = globalThis as { ErrorUtils?: ErrorUtilsLike; __DEV__?: boolean };
  if (!scope.ErrorUtils || scope.__DEV__) return;
  const next = scope.ErrorUtils.getGlobalHandler();
  scope.ErrorUtils.setGlobalHandler((error, fatal) => next(error instanceof Error ? scrubError(error) : new Error('NonError'), fatal));
}
