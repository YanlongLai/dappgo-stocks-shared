import type { StateStorage } from 'zustand/middleware';

/**
 * The storage an app hands to shared stores: AsyncStorage on native, localStorage-backed on web.
 * Each app passes its own (platform/storage), so keys stay per app.
 */
export type KeyValueStorage = StateStorage;
export type GetStorage = () => KeyValueStorage;
