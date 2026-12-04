import { memoryStorage } from '../storage/memory-storage';
import { createProState } from './pro-state';

const AsyncStorage = memoryStorage();
const {
  __resetProForTests, applyProCustomerInfo, getProOffering, getProSnapshot, hydratePro, isProEntitledNow, setProOffering,
  subscribePro,
} = createProState(() => AsyncStorage);

const active = { entitlements: { active: { pro: { productIdentifier: 'com.dappgo.usstocksapp.pro.monthly', willRenew: true, periodType: 'NORMAL' } } } };
const HOUR = 60 * 60 * 1000;

beforeEach(async () => { __resetProForTests(); AsyncStorage.data.clear(); jest.useRealTimers(); });

test('a CustomerInfo with the pro entitlement unlocks Pro and notifies observers', () => {
  const seen: string[] = [];
  subscribePro(() => seen.push(getProSnapshot().status));
  expect(isProEntitledNow()).toBe(false);
  applyProCustomerInfo(active);
  expect(isProEntitledNow()).toBe(true);
  applyProCustomerInfo({ entitlements: { active: { ad_free: {} } } });
  expect(isProEntitledNow()).toBe(false);
  expect(seen).toEqual(['entitled_verified', 'free_verified']);
});

test('the last verified subscription is trusted offline for 72 hours only', async () => {
  applyProCustomerInfo(active);
  await Promise.resolve();
  const verifiedAt = getProSnapshot().verifiedAt!;
  __resetProForTests();
  expect(isProEntitledNow()).toBe(false);
  await hydratePro();
  expect(getProSnapshot().status).toBe('entitled_verified');
  expect(isProEntitledNow(verifiedAt + 72 * HOUR)).toBe(true);
  expect(isProEntitledNow(verifiedAt + 72 * HOUR + 1)).toBe(false);
});

test('a fresh store read is never overwritten by the stored snapshot', async () => {
  await AsyncStorage.setItem('@dappgo/pro-snapshot/v1', JSON.stringify({ status: 'entitled_verified', verifiedAt: Date.now() }));
  applyProCustomerInfo({});
  await hydratePro();
  expect(getProSnapshot().status).toBe('free_verified');
  expect(isProEntitledNow()).toBe(false);
});

test('corrupt storage leaves Pro locked', async () => {
  await AsyncStorage.setItem('@dappgo/pro-snapshot/v1', '{not json');
  await hydratePro();
  expect(getProSnapshot().status).toBe('unknown');
  await AsyncStorage.setItem('@dappgo/pro-snapshot/v1', JSON.stringify({ status: 'entitled_verified' }));
  __resetProForTests();
  await hydratePro();
  expect(isProEntitledNow()).toBe(false);
});

test('the pro offering is kept for the paywall and observers hear about it', () => {
  let calls = 0;
  subscribePro(() => { calls += 1; });
  const offering = { identifier: 'pro', availablePackages: [] };
  setProOffering(offering);
  setProOffering(offering);
  expect(getProOffering()).toBe(offering);
  expect(calls).toBe(1);
});
