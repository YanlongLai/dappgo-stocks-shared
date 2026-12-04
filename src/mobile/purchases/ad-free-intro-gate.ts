/**
 * The remove-ads intro never opens during onboarding or in an install's first session (launch).
 * The launch count is set by the full-screen ad runtime once its storage has hydrated; 0 means unknown.
 */
export interface OnboardingSettings {
  /** False until the app's settings store has loaded from storage. */
  hasHydrated(): boolean;
  hasCompletedOnboarding(): boolean;
}

export interface AdFreeIntroGate {
  setAppLaunchCount(count: number): void;
  /** True only once settings have hydrated and the user has finished (or skipped) onboarding. */
  isOnboardingComplete(): boolean;
  canOpenAdFreeIntroNow(): boolean;
  /** Test seam. */
  resetAdFreeIntroGateForTests(): void;
}

export function createAdFreeIntroGate(settings: OnboardingSettings): AdFreeIntroGate {
  let launchCount = 0;
  const isOnboardingComplete = (): boolean => {
    try {
      if (!settings.hasHydrated()) return false;
      return settings.hasCompletedOnboarding() === true;
    } catch { return false; }
  };
  return {
    setAppLaunchCount(count) {
      launchCount = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
    },
    isOnboardingComplete,
    canOpenAdFreeIntroNow: () => isOnboardingComplete() && launchCount >= 2,
    resetAdFreeIntroGateForTests() { launchCount = 0; },
  };
}
