import { lightHaptic } from './haptics';

/** Anything with `back()`: expo-router's router, or a navigation object. */
export interface BackRouter {
  back(): void;
  /** False when this screen is the first in the stack (opened from a notification or a link). */
  canGoBack?(): boolean;
  replace?(href: never): void;
}

/**
 * The one back action for every screen: a light haptic, then go back. When
 * there is nothing to go back to (the screen was opened from a notification
 * or a link), it goes to `home` instead of doing nothing.
 */
export function backWithHaptic(router: BackRouter, home?: string): () => void {
  return () => {
    void lightHaptic();
    if (home != null && router.replace && router.canGoBack && !router.canGoBack()) {
      router.replace(home as never);
      return;
    }
    router.back();
  };
}
