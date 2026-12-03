import { isTestBuild } from './build-profile';

it('shows release notes only in QA/dev builds, including when stored developer mode exists', () => {
  expect(isTestBuild(false, 'production')).toBe(false);
  expect(isTestBuild(true, 'production')).toBe(false);
  expect(isTestBuild(false, undefined)).toBe(false);
  expect(isTestBuild(false, 'unknown')).toBe(false);
  expect(isTestBuild(false, 'internal')).toBe(true);
  expect(isTestBuild(false, 'local')).toBe(true);
  expect(isTestBuild(true, undefined)).toBe(true);
});
