import { AppState, Platform } from 'react-native';

/** Only call from an explicit purchase/restore gesture; Apple may ask for sign-in. */
export async function syncAppleStorePurchases(): Promise<void> {
  if (Platform.OS !== 'ios') return;
  if (AppState.currentState !== 'active') {
    throw Object.assign(new Error('Open the app before synchronizing purchases.'), { code: 'ERR_STORE_SYNC_NOT_ACTIVE' });
  }
  // Resolve lazily so Android/web never load an Apple-only native module.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { requireOptionalNativeModule } = require('expo-modules-core') as {
    requireOptionalNativeModule<T>(name: string): T | null;
  };
  const store = requireOptionalNativeModule<{ sync(): Promise<void> }>('DappGoStoreSync');
  if (!store) {
    throw Object.assign(new Error('Store synchronization is unavailable in this build.'), { code: 'ERR_STORE_SYNC_UNAVAILABLE' });
  }
  await store.sync();
}
