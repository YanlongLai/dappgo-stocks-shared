import { createAdFreeIntroGate } from './ad-free-intro-gate';

it('opens only after onboarding, hydration and a second launch', () => {
  const settings = { hydrated: false, done: false };
  const gate = createAdFreeIntroGate({ hasHydrated: () => settings.hydrated, hasCompletedOnboarding: () => settings.done });
  gate.setAppLaunchCount(3);
  expect(gate.canOpenAdFreeIntroNow()).toBe(false);
  settings.hydrated = true;
  expect(gate.isOnboardingComplete()).toBe(false);
  settings.done = true;
  expect(gate.canOpenAdFreeIntroNow()).toBe(true);
  gate.setAppLaunchCount(1.9);
  expect(gate.canOpenAdFreeIntroNow()).toBe(false);
  gate.setAppLaunchCount(Number.NaN);
  expect(gate.canOpenAdFreeIntroNow()).toBe(false);
});

it('a throwing settings store means onboarding is not complete', () => {
  const gate = createAdFreeIntroGate({ hasHydrated: () => { throw new Error('x'); }, hasCompletedOnboarding: () => true });
  gate.setAppLaunchCount(5);
  expect(gate.canOpenAdFreeIntroNow()).toBe(false);
});
