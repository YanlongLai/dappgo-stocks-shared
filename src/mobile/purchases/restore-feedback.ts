import { Alert, Platform, ToastAndroid } from 'react-native';

/**
 * Restore feedback shown while the native Paywall is on screen.
 * Exception to showDappGoModal: its host sits below the native Paywall.
 * iOS alerts use their own window above it. Android's Paywall is a separate
 * Activity, so only a toast is visible there; a toast shows two lines at most,
 * so it carries one short line (the title unless the caller passes another).
 */
export function showRestoreFeedback(title: string, body: string, done: string, androidText: string = title): void {
  if (Platform.OS === 'ios') {
    Alert.alert(title, body, [{ text: done }]);
  } else if (Platform.OS === 'android') {
    ToastAndroid.showWithGravity(androidText, ToastAndroid.LONG, ToastAndroid.BOTTOM);
  }
}
