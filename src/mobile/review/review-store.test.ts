import { memoryStorage } from '../storage/memory-storage';
import { createReviewPromptStore } from './review-store';

const DAY = 24 * 60 * 60 * 1000;
const t0 = new Date(2026, 11, 3, 10).getTime();

it('counts one active day per local day and persists under dappgo-review-prompt', () => {
  const storage = memoryStorage();
  const store = createReviewPromptStore(() => storage);
  store.getState().recordAppOpen(t0);
  store.getState().recordAppOpen(t0 + 60_000);
  store.getState().recordAppOpen(t0 + DAY);
  store.getState().recordContentView();
  store.getState().recordRequest(t0 + DAY);
  expect(store.getState()).toMatchObject({ daysActive: 2, contentViews: 1, requestCount: 1, lastRequestAt: t0 + DAY });
  const saved = JSON.parse(storage.data.get('dappgo-review-prompt')!);
  expect(saved.version).toBe(1);
  expect(saved.state).toEqual({ daysActive: 2, contentViews: 1, requestCount: 1, lastRequestAt: t0 + DAY, lastActiveDay: expect.any(String) });
});

it('hydrates saved counters and reset clears them', () => {
  const storage = memoryStorage({ 'dappgo-review-prompt': JSON.stringify({ version: 1, state: { daysActive: 4, contentViews: 9, requestCount: 1, lastRequestAt: 5, lastActiveDay: 'x' } }) });
  const store = createReviewPromptStore(() => storage);
  expect(store.getState()).toMatchObject({ daysActive: 4, contentViews: 9, requestCount: 1 });
  store.getState().reset();
  expect(store.getState()).toMatchObject({ daysActive: 0, contentViews: 0, requestCount: 0, lastRequestAt: 0, lastActiveDay: '' });
});

it('migrates an old or broken record to safe counters', () => {
  const storage = memoryStorage({ 'dappgo-review-prompt': JSON.stringify({ version: 0, state: { daysActive: -3, contentViews: 'a', requestCount: 2.7 } }) });
  const store = createReviewPromptStore(() => storage);
  expect(store.getState()).toMatchObject({ daysActive: 0, contentViews: 0, requestCount: 2, lastRequestAt: 0, lastActiveDay: '' });
});
