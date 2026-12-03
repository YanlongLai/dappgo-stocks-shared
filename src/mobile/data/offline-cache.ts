/**
 * Persistent offline cache on the app's key-value storage (AsyncStorage on native).
 * Survives app restarts; used as fallback when network fetch fails.
 */
import type { GetStorage } from '../storage/key-value-storage';

export interface CacheEntry<T> {
  data: T;
  fetchedAt: number; // ms epoch
}

export interface OfflineCache {
  /** Save data; silently swallows storage errors to avoid disrupting the caller. */
  saveCache<T>(key: string, data: T): Promise<void>;
  /** Load data; null if the key is missing or the stored value cannot be parsed. */
  loadCache<T>(key: string): Promise<CacheEntry<T> | null>;
}

export function createOfflineCache(getStorage: GetStorage): OfflineCache {
  return {
    async saveCache<T>(key: string, data: T): Promise<void> {
      try {
        const entry: CacheEntry<T> = { data, fetchedAt: Date.now() };
        await getStorage().setItem(key, JSON.stringify(entry));
      } catch {
        // Storage quota or serialisation error — best-effort only.
      }
    },
    async loadCache<T>(key: string): Promise<CacheEntry<T> | null> {
      try {
        const raw = await getStorage().getItem(key);
        if (!raw) return null;
        const entry = JSON.parse(raw) as CacheEntry<T>;
        if (typeof entry.fetchedAt !== 'number' || entry.data === undefined) {
          return null;
        }
        return entry;
      } catch {
        return null;
      }
    },
  };
}
