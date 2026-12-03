const mockPlatform = { OS: 'ios' as string };
jest.mock('react-native', () => ({ Platform: mockPlatform }));
const mockHaptics = {
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
};
jest.mock('expo-haptics', () => mockHaptics, { virtual: true });

import { lightHaptic, mediumHaptic, selectionHaptic, successHaptic, warningHaptic } from './haptics';

beforeEach(() => { jest.clearAllMocks(); mockPlatform.OS = 'ios'; });

it('maps each helper to its expo-haptics call', async () => {
  await lightHaptic();
  await mediumHaptic();
  await selectionHaptic();
  await successHaptic();
  await warningHaptic();
  expect(mockHaptics.impactAsync.mock.calls).toEqual([['light'], ['medium']]);
  expect(mockHaptics.selectionAsync).toHaveBeenCalledTimes(1);
  expect(mockHaptics.notificationAsync.mock.calls).toEqual([['success'], ['warning']]);
});

it('does nothing on web', async () => {
  mockPlatform.OS = 'web';
  await lightHaptic();
  await selectionHaptic();
  expect(mockHaptics.impactAsync).not.toHaveBeenCalled();
  expect(mockHaptics.selectionAsync).not.toHaveBeenCalled();
});

it('swallows haptic failures', async () => {
  mockHaptics.impactAsync.mockImplementationOnce(() => Promise.reject(new Error('no engine')));
  await expect(lightHaptic()).resolves.toBeUndefined();
});
