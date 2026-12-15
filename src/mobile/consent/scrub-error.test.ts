import { scrubError, scrubScreen, scrubUncaughtErrors } from './scrub-error';

it('keeps type, code and stack; drops the content', () => {
  const e = Object.assign(new Error('https://api/x?sym=NVDA me@x.io\nat home (my note)'), { code: 'gateway/timeout' });
  const clean = scrubError(e);
  expect(clean.message).toBe('Error: gateway/timeout');
  expect(clean.stack).not.toMatch(/NVDA|me@x|my note/);
  expect(clean.stack).toMatch(/\n\s+at .*scrub-error\.test/);
  expect(scrubError(Object.assign(new Error('x'), { code: 'NVDA me@x.io' })).message).toBe('Error');
});

it('engine messages stay readable without quoted parts', () => {
  expect(scrubError(new TypeError("Cannot read property 'NVDA' of undefined")).message).toBe('TypeError: Cannot read property ? of undefined');
  expect(scrubError(new TypeError('bad 2330')).message).toBe('TypeError');
  expect(scrubError(new SyntaxError('Unexpected token my note')).message).toBe('SyntaxError');
});

it('screens are static names', () => {
  expect(scrubScreen('settings/about')).toBe('settings/about');
  expect(scrubScreen('stock/2330.TW/news?q=a')).toBe('stock/:id/news');
  expect(scrubScreen('my note here')).toBe('unnamed');
});

it('uncaught errors are cleaned before the installed handler, not in development', () => {
  const scope = globalThis as Record<string, unknown>;
  const seen: string[] = [];
  let handler: (e: unknown, f?: boolean) => unknown = (e) => seen.push((e as Error).message);
  scope.ErrorUtils = { getGlobalHandler: () => handler, setGlobalHandler: (h: typeof handler) => { handler = h; } };
  scope.__DEV__ = true; scrubUncaughtErrors(); handler(new Error('note')); 
  scope.__DEV__ = false; scrubUncaughtErrors(); handler(new Error('note'), true); handler('note');
  delete scope.ErrorUtils; delete scope.__DEV__;
  expect(seen).toEqual(['note', 'Error', 'NonError']);
});
