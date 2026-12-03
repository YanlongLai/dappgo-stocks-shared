/**
 * QA/dev builds show release notes and developer tools. Apps compute
 * `isTestBuild(__DEV__, process.env.EXPO_PUBLIC_APP_BUILD_PROFILE)` themselves.
 */
export function isTestBuild(isDevelopment: boolean, profile?: string): boolean {
  // A production artifact remains production in TestFlight and Play internal testing.
  if (profile === 'production') return false;
  return isDevelopment || profile === 'internal' || profile === 'local';
}
