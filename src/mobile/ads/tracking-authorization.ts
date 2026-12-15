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
export type TrackingAuthorization = 'pending' | 'deferred' | 'granted' | 'denied' | 'unavailable-or-error';

/** Decides when the system may ask (the prompt coordinator). Without it: at the first call, as before. */
export type TrackingPromptGate = {
  /** True takes the open's prompt slot; false defers the question to a later open. */
  claim: () => Promise<boolean>;
  /** Claimed, but the app left the foreground before the question could appear. */
  release: () => void;
};

/** Never read IDFA. Unsupported/error states are not iOS tracking permission. */
export async function resolveTrackingAuthorization(gate?: TrackingPromptGate): Promise<TrackingAuthorization> {
  const iosVersion = Number.parseFloat(String(Platform.Version));
  if (Platform.OS !== 'ios' || !(iosVersion >= 14.5)) return 'unavailable-or-error';
  if (AppState.currentState !== 'active') return 'pending';
  try {
    const api = require('expo-tracking-transparency') as TrackingApi;
    if (!api.isAvailable()) return 'unavailable-or-error';
    let permission = await api.getTrackingPermissionsAsync();
    if (AppState.currentState !== 'active') return 'pending';
    if (permission.status === 'undetermined' && permission.canAskAgain === true) {
      if (gate && !prompt && !promptAttempted) {
        if (!(await gate.claim())) return AppState.currentState === 'active' ? 'deferred' : 'pending';
        if (AppState.currentState !== 'active') { gate.release(); return 'pending'; }
      }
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
    // Asked in this run without an answer: with a gate, ads go on without personalization.
    return status === 'undetermined' ? (gate ? 'deferred' : 'pending') : 'unavailable-or-error';
  } catch {
    return 'unavailable-or-error';
  }
}

/** Test seam: forget the shared prompt and whether it was attempted. */
export function resetTrackingAuthorizationForTests(): void {
  prompt = null;
  promptAttempted = false;
}
