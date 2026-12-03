import { memoryStorage } from '../storage/memory-storage';
import { createCrossPromoStore } from './crosspromo-store';

it('records the dismissal time under dappgo-crosspromo', () => {
  const storage = memoryStorage();
  const store = createCrossPromoStore(() => storage);
  expect(store.getState().dismissedAt).toBe(0);
  store.getState().dismiss(1234);
  expect(store.getState().dismissedAt).toBe(1234);
  expect(JSON.parse(storage.data.get('dappgo-crosspromo')!)).toEqual({ state: { dismissedAt: 1234 }, version: 1 });
});

it('migrates a bad old value to never dismissed', () => {
  const storage = memoryStorage({ 'dappgo-crosspromo': JSON.stringify({ version: 0, state: { dismissedAt: 'soon' } }) });
  expect(createCrossPromoStore(() => storage).getState().dismissedAt).toBe(0);
});
