const rn = { Platform: { OS: 'ios', Version: '17.0' }, AppState: { currentState: 'active' } };
jest.mock('react-native', () => rn);
const api = {
  isAvailable: jest.fn(() => true),
  getTrackingPermissionsAsync: jest.fn(),
  requestTrackingPermissionsAsync: jest.fn(),
};
jest.mock('expo-tracking-transparency', () => api, { virtual: true });
jest.mock('../utils/native-presentation', () => ({ withNativePresentation: (run: () => Promise<unknown>) => run() }));

import { resetTrackingAuthorizationForTests, resolveTrackingAuthorization } from './tracking-authorization';

beforeEach(() => {
  jest.clearAllMocks();
  resetTrackingAuthorizationForTests();
  Object.assign(rn.Platform, { OS: 'ios', Version: '17.0' });
  rn.AppState.currentState = 'active';
  api.isAvailable.mockReturnValue(true);
});

test('android, web and iOS before 14.5 are not iOS tracking permission', async () => {
  rn.Platform.OS = 'android';
  await expect(resolveTrackingAuthorization()).resolves.toBe('unavailable-or-error');
  Object.assign(rn.Platform, { OS: 'ios', Version: '14.4' });
  await expect(resolveTrackingAuthorization()).resolves.toBe('unavailable-or-error');
  expect(api.getTrackingPermissionsAsync).not.toHaveBeenCalled();
});

test('never asks while the app is not in the foreground', async () => {
  rn.AppState.currentState = 'background';
  await expect(resolveTrackingAuthorization()).resolves.toBe('pending');
  expect(api.requestTrackingPermissionsAsync).not.toHaveBeenCalled();
});

test('asks once when undetermined, then reads the answer', async () => {
  api.getTrackingPermissionsAsync
    .mockResolvedValueOnce({ status: 'undetermined', canAskAgain: true })
    .mockResolvedValueOnce({ status: 'granted' });
  api.requestTrackingPermissionsAsync.mockResolvedValue({ status: 'granted' });
  await expect(resolveTrackingAuthorization()).resolves.toBe('granted');
  api.getTrackingPermissionsAsync.mockResolvedValue({ status: 'undetermined', canAskAgain: true });
  await expect(resolveTrackingAuthorization()).resolves.toBe('pending');
  expect(api.requestTrackingPermissionsAsync).toHaveBeenCalledTimes(1);
});

test('denied and restricted read as denied; a failing module reads as unavailable', async () => {
  api.getTrackingPermissionsAsync.mockResolvedValueOnce({ status: 'restricted' });
  await expect(resolveTrackingAuthorization()).resolves.toBe('denied');
  api.isAvailable.mockImplementation(() => { throw new Error('no module'); });
  await expect(resolveTrackingAuthorization()).resolves.toBe('unavailable-or-error');
});
