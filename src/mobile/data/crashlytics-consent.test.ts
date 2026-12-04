const mockSetCrashlyticsCollectionEnabled = jest.fn();
const mockSetAttribute = jest.fn();
const mockRecordError = jest.fn();
const mockCrashlyticsFactory = jest.fn();
let mockHydrated = false;
let mockConsent = false;
const mockConsentListeners = new Set<() => void>();
let mockAdConsent = { ready: true, analyticsStorage: true };
const mockAdConsentListeners = new Set<() => void>();

import { createCrashlyticsConsent } from './crashlytics-consent';

function make() {
  return createCrashlyticsConsent({
    loadCrashlytics: () => mockCrashlyticsFactory(),
    analyticsSwitch: {
      get: () => mockConsent,
      hydrated: () => mockHydrated,
      subscribe: (listener: () => void) => { mockConsentListeners.add(listener); return () => { mockConsentListeners.delete(listener); }; },
    },
    adConsent: {
      get: () => mockAdConsent,
      subscribe: (listener: () => void) => { mockAdConsentListeners.add(listener); return () => { mockAdConsentListeners.delete(listener); }; },
    },
  });
}

async function flushConsentQueue(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

describe('Crashlytics consent boundary', () => {
  const publishAdConsent = (next: { ready: boolean; analyticsStorage: boolean }) => {
    mockAdConsent = next;
    mockAdConsentListeners.forEach((listener) => listener());
  };
  beforeEach(() => {
    mockHydrated = false;
    mockConsent = false;
    mockConsentListeners.clear();
    mockAdConsent = { ready: true, analyticsStorage: true };
    mockAdConsentListeners.clear();
    mockSetCrashlyticsCollectionEnabled.mockReset().mockResolvedValue(null);
    mockSetAttribute.mockReset().mockResolvedValue(null);
    mockRecordError.mockReset();
    mockCrashlyticsFactory.mockReset().mockReturnValue({
      setCrashlyticsCollectionEnabled: mockSetCrashlyticsCollectionEnabled,
      setAttribute: mockSetAttribute,
      recordError: mockRecordError,
    });
  });

  it('stays disabled before hydration and follows consent changes', async () => {
    const crashlytics = make();
    const stop = crashlytics.initializeCrashlyticsConsent();
    await flushConsentQueue();

    expect(mockSetCrashlyticsCollectionEnabled).toHaveBeenCalledWith(false);
    expect(mockSetCrashlyticsCollectionEnabled).not.toHaveBeenCalledWith(true);

    mockHydrated = true;
    mockConsent = true;
    mockConsentListeners.forEach((listener) => listener());
    await flushConsentQueue();
    expect(mockSetCrashlyticsCollectionEnabled).toHaveBeenLastCalledWith(true);

    mockConsent = false;
    mockConsentListeners.forEach((listener) => listener());
    await flushConsentQueue();
    expect(mockSetCrashlyticsCollectionEnabled).toHaveBeenLastCalledWith(false);
    stop();
  });

  it('records only the allowed screen attribute after consent', () => {
    mockHydrated = true;
    mockConsent = true;
    const crashlytics = make();
    const error = new Error('render failed');

    crashlytics.recordError(error, 'dashboard');

    expect(mockSetAttribute).toHaveBeenCalledWith('screen', 'dashboard');
    expect(mockRecordError).toHaveBeenCalledTimes(1);
    expect(mockRecordError).toHaveBeenCalledWith(error);
  });

  it('stays off in a GDPR region until the UMP answer allows analytics, even with the switch on', async () => {
    mockHydrated = true;
    mockConsent = true;
    mockAdConsent = { ready: false, analyticsStorage: false };
    const crashlytics = make();
    const stop = crashlytics.initializeCrashlyticsConsent();
    await flushConsentQueue();
    expect(mockSetCrashlyticsCollectionEnabled).toHaveBeenLastCalledWith(false);

    // Consent owed or "Do not consent": the snapshot is ready but analytics is denied.
    publishAdConsent({ ready: true, analyticsStorage: false });
    await flushConsentQueue();
    expect(mockSetCrashlyticsCollectionEnabled).not.toHaveBeenCalledWith(true);
    crashlytics.recordError(new Error('before consent'), 'test');
    expect(mockRecordError).not.toHaveBeenCalled();

    // Consent with purpose 1.
    publishAdConsent({ ready: true, analyticsStorage: true });
    await flushConsentQueue();
    expect(mockSetCrashlyticsCollectionEnabled).toHaveBeenLastCalledWith(true);

    // Withdrawal in the privacy options turns it off again.
    publishAdConsent({ ready: true, analyticsStorage: false });
    await flushConsentQueue();
    await flushConsentQueue();
    expect(mockSetCrashlyticsCollectionEnabled).toHaveBeenLastCalledWith(false);
    stop();
  });

  it('keeps the Settings switch OFF in charge even when consent allows analytics', async () => {
    mockHydrated = true;
    mockConsent = false;
    publishAdConsent({ ready: true, analyticsStorage: true });
    const crashlytics = make();
    const stop = crashlytics.initializeCrashlyticsConsent();
    await flushConsentQueue();
    expect(mockSetCrashlyticsCollectionEnabled).not.toHaveBeenCalledWith(true);
    crashlytics.recordError(new Error('switch off'), 'test');
    expect(mockRecordError).not.toHaveBeenCalled();
    stop();
  });

  it('unsubscribes from both consent sources on stop', () => {
    const crashlytics = make();
    const stop = crashlytics.initializeCrashlyticsConsent();
    expect(mockConsentListeners.size).toBe(1);
    expect(mockAdConsentListeners.size).toBe(1);
    stop();
    expect(mockConsentListeners.size).toBe(0);
    expect(mockAdConsentListeners.size).toBe(0);
  });
});

describe('without native Crashlytics', () => {
  it('does nothing and never throws', () => {
    const none = createCrashlyticsConsent({
      loadCrashlytics: () => { throw new Error('no module'); },
      analyticsSwitch: { get: () => true, hydrated: () => true, subscribe: () => () => undefined },
      adConsent: { get: () => ({ ready: true, analyticsStorage: true }), subscribe: () => () => undefined },
    });
    expect(() => none.initializeCrashlyticsConsent()()).not.toThrow();
    expect(() => none.recordError(new Error('x'))).not.toThrow();
  });
});
