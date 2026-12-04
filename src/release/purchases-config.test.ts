/* eslint-disable @typescript-eslint/no-require-imports */
const { assertPurchasesConfig, assertNativeReleasePurchases } = require('./purchases-config.cjs') as {
  assertPurchasesConfig(env: Record<string, string | undefined>, platform?: string): void;
  assertNativeReleasePurchases(env: Record<string, string | undefined>): void;
};
const valid = { EXPO_PUBLIC_REVENUECAT_IOS_API_KEY: 'appl_123abc', EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY: 'goog_456def' };

test('store releases require both platform SDK configurations', () => {
  expect(() => assertPurchasesConfig(valid)).not.toThrow();
  for (const name of Object.keys(valid)) {
    const env: Record<string, string | undefined> = { ...valid }; delete env[name];
    expect(() => assertPurchasesConfig(env)).toThrow(new RegExp(name));
  }
});

test('rejects Test Store, wrong-platform, whitespace and placeholder keys without leaking values', () => {
  for (const value of ['test_123abc', 'appl_123abc', ' goog_456def', 'goog_example', 'secret_value']) {
    let message = '';
    try { assertPurchasesConfig({ ...valid, EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY: value }); } catch (e) { message = (e as Error).message; }
    expect(message).not.toBe('');
    expect(message).not.toContain(value);
  }
});

test('any one production marker enforces the keys', () => {
  for (const marker of ['EXPO_PUBLIC_ADS_MODE', 'EXPO_PUBLIC_ADS_BUILD_PROFILE', 'EAS_BUILD_PROFILE']) {
    expect(() => assertNativeReleasePurchases({ [marker]: 'production' })).toThrow();
    expect(() => assertNativeReleasePurchases({ ...valid, [marker]: 'production' })).not.toThrow();
  }
});

test('web and ordinary development need no native purchase keys', () => {
  expect(() => assertNativeReleasePurchases({})).not.toThrow();
  expect(() => assertNativeReleasePurchases({ DAPPGO_BUILD_TARGET: 'web', EAS_BUILD_PROFILE: 'production' })).not.toThrow();
});

test('a platform archive check needs only its own key', () => {
  expect(() => assertPurchasesConfig({ EXPO_PUBLIC_REVENUECAT_IOS_API_KEY: valid.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY }, 'ios')).not.toThrow();
  expect(() => assertPurchasesConfig(valid, 'unknown')).toThrow();
});
