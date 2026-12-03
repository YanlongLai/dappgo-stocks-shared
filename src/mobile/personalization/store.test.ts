import { memoryStorage } from '../storage/memory-storage';
import { createPersonalizationStore, PERSONALIZATION_KEY, PERSONALIZATION_MARKS_KEY } from './store';

it('records habits under this app key and clear also drops the marks baseline', () => {
  const storage = memoryStorage({ [PERSONALIZATION_MARKS_KEY]: '{"x":1}' });
  const store = createPersonalizationStore(() => storage);
  store.getState().search('tsmc');
  store.getState().view('nvda');
  expect(PERSONALIZATION_KEY).toBe('dappgo.personalization.v1');
  const saved = JSON.parse(storage.data.get(PERSONALIZATION_KEY)!);
  expect(saved.version).toBe(1);
  expect(JSON.stringify(saved.state)).toContain('NVDA');
  store.getState().clear();
  expect(storage.data.has(PERSONALIZATION_MARKS_KEY)).toBe(false);
});

it('turning personalization off drops the marks baseline', () => {
  const storage = memoryStorage({ [PERSONALIZATION_MARKS_KEY]: '{}' });
  const store = createPersonalizationStore(() => storage);
  store.getState().setEnabled(false);
  expect(store.getState().enabled).toBe(false);
  expect(storage.data.has(PERSONALIZATION_MARKS_KEY)).toBe(false);
});
