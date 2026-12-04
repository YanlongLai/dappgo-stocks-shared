describe('explicit Apple synchronization bridge', () => {
  afterEach(() => {
    jest.resetModules();
    jest.dontMock('react-native');
    jest.dontMock('expo-modules-core');
  });
  function prepare(os: string, state = 'active', available = true) {
    jest.resetModules();
    const sync = jest.fn().mockResolvedValue(undefined);
    const resolve = jest.fn(() => available ? { sync } : null);
    jest.doMock('react-native', () => ({ Platform: { OS: os }, AppState: { currentState: state } }));
    jest.doMock('expo-modules-core', () => ({ requireOptionalNativeModule: resolve }), { virtual: true });
    return { sync, resolve, run: (require('./apple-store-sync') as typeof import('./apple-store-sync')).syncAppleStorePurchases };
  }
  test.each(['android', 'web'])('%s never resolves an Apple native module', async (os) => {
    const { run, sync, resolve } = prepare(os);
    await run();
    expect(resolve).not.toHaveBeenCalled();
    expect(sync).not.toHaveBeenCalled();
  });
  test.each(['background', 'inactive'])('does not authenticate when %s', async (state) => {
    const { run, resolve } = prepare('ios', state);
    await expect(run()).rejects.toMatchObject({ code: 'ERR_STORE_SYNC_NOT_ACTIVE' });
    expect(resolve).not.toHaveBeenCalled();
  });
  test('active iOS delegates once to the native Apple sync', async () => {
    const { run, sync, resolve } = prepare('ios');
    await run();
    expect(resolve).toHaveBeenCalledWith('DappGoStoreSync');
    expect(sync).toHaveBeenCalledTimes(1);
  });
  test('missing bridge is reported, never silently treated as successful', async () => {
    const { run } = prepare('ios', 'active', false);
    await expect(run()).rejects.toMatchObject({ code: 'ERR_STORE_SYNC_UNAVAILABLE' });
  });
});
