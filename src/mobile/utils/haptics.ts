import { Platform } from 'react-native';

/**
 * Trigger a light haptic feedback on button press.
 * Gracefully falls back to no-op if expo-haptics is unavailable.
 */
export async function lightHaptic(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const Haptics = require('expo-haptics');
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  } catch {
    // expo-haptics not available — silently ignore
  }
}

/**
 * Trigger a medium haptic feedback.
 */
export async function mediumHaptic(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const Haptics = require('expo-haptics');
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  } catch {
    // silently ignore
  }
}

/**
 * Trigger a selection haptic — used for tab switches / chip toggles.
 * Lighter than impact and more semantically correct for selection.
 */
export async function selectionHaptic(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const Haptics = require('expo-haptics');
    await Haptics.selectionAsync();
  } catch {
    // silently ignore
  }
}

/**
 * Trigger a success notification haptic — for completed actions
 * such as adding to watchlist or successful save.
 */
export async function successHaptic(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const Haptics = require('expo-haptics');
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  } catch {
    // silently ignore
  }
}

/**
 * Trigger a warning notification haptic — for destructive confirmations
 * (e.g. removing from watchlist, clearing cache).
 */
export async function warningHaptic(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const Haptics = require('expo-haptics');
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  } catch {
    // silently ignore
  }
}
