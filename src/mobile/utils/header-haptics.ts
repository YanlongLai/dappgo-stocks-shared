import { lightHaptic } from './haptics';

/** Anything with `back()`: expo-router's router, or a navigation object. */
export interface BackRouter {
  back(): void;
}

/**
 * Returns a back-navigation handler that fires a light haptic before
 * calling router.back().  Single source of truth for all screen headers.
 */
export function backWithHaptic(router: BackRouter): () => void {
  return () => {
    void lightHaptic();
    router.back();
  };
}
