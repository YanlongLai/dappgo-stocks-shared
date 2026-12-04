import { AppState, Platform } from 'react-native';
import { withNativePresentation } from '../utils/native-presentation';

/** The part of expo-tracking-transparency this uses (loaded lazily; the app owns the dependency). */
type Permission = { status: string; canAskAgain?: boolean };
type TrackingApi = {
  isAvailable(): boolean;
  getTrackingPermissionsAsync(): Promise<Permission>;
  requestTrackingPermissionsAsync(): Promise<Permission>;
};
let prompt: Promise<Permission | null> | null = null;
let promptAttempted = false;
export type TrackingAuthorization = 'pending' | 'granted' | 'denied' | 'unavailable-or-error';

/** Never read IDFA. Unsupported/error states are not iOS tracking permission. */
export async function resolveTrackingAuthorization(): Promise<TrackingAuthorization> {
  const iosVersion = Number.parseFloat(String(Platform.Version));
  if (Platform.OS !== 'ios' || !(iosVersion >= 14.5)) return 'unavailable-or-error';
  if (AppState.currentState !== 'active') return 'pending';
  try {
    const api = require('expo-tracking-transparency') as TrackingApi;
    if (!api.isAvailable()) return 'unavailable-or-error';
    let permission = await api.getTrackingPermissionsAsync();
    if (AppState.currentState !== 'active') return 'pending';
    if (permission.status === 'undetermined' && permission.canAskAgain === true) {
      if (!prompt && !promptAttempted) {
        promptAttempted = true;
        // Share only the system prompt, not foreground reads from older generations.
        prompt = withNativePresentation(() => api.requestTrackingPermissionsAsync()).catch(() => null);
        const owned = prompt;
        void owned.finally(() => { if (prompt === owned) prompt = null; });
      }
      if (prompt) {
        if (await prompt === null) return 'unavailable-or-error';
        // The app may have returned from Settings while the old prompt settled.
        permission = await api.getTrackingPermissionsAsync();
      }
    }
    if (AppState.currentState !== 'active') return 'pending';
    const status = String(permission.status);
    if (status === 'granted') return 'granted';
    if (status === 'denied' || status === 'restricted') return 'denied';
    return status === 'undetermined' ? 'pending' : 'unavailable-or-error';
  } catch {
    return 'unavailable-or-error';
  }
}

/** Test seam: forget the shared prompt and whether it was attempted. */
export function resetTrackingAuthorizationForTests(): void {
  prompt = null;
  promptAttempted = false;
}
