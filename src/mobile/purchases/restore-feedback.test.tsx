import { Alert, Platform, ToastAndroid } from 'react-native';
import { showRestoreFeedback } from './restore-feedback';

afterEach(() => jest.restoreAllMocks());

it('presents an iOS alert with the localized dismissal button', () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const toast = jest.spyOn(ToastAndroid, 'showWithGravity');
  showRestoreFeedback('找不到購買紀錄', '這台裝置登入的商店帳號沒有「移除廣告」的購買紀錄。', '完成');
  expect(alert).toHaveBeenCalledWith('找不到購買紀錄', '這台裝置登入的商店帳號沒有「移除廣告」的購買紀錄。', [{ text: '完成' }]);
  expect(toast).not.toHaveBeenCalled();
});

it('presents a long Android toast at the bottom', () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const alert = jest.spyOn(Alert, 'alert');
  const toast = jest.spyOn(ToastAndroid, 'showWithGravity').mockImplementation(() => {});
  showRestoreFeedback('Restore purchase', 'Please try again later.', 'Done');
  expect(toast).toHaveBeenLastCalledWith('Restore purchase', ToastAndroid.LONG, ToastAndroid.BOTTOM);
  showRestoreFeedback('Restore purchase', 'Please try again later.', 'Done', 'Please try again later.');
  expect(toast).toHaveBeenLastCalledWith('Please try again later.', ToastAndroid.LONG, ToastAndroid.BOTTOM);
  expect(alert).not.toHaveBeenCalled();
});

it.each(['web', 'windows', 'macos'] as const)('does nothing on %s', (platform) => {
  jest.replaceProperty(Platform, 'OS', platform);
  const alert = jest.spyOn(Alert, 'alert');
  const toast = jest.spyOn(ToastAndroid, 'showWithGravity');
  showRestoreFeedback('Title', 'Body', 'Done');
  expect(alert).not.toHaveBeenCalled();
  expect(toast).not.toHaveBeenCalled();
});
