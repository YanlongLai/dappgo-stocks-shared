/**
 * Per-session counts of displayed ads by format, checked against the app's static ad-format policy
 * (each app keeps its own AD_FORMAT_POLICY; Options' app-open cooldown differs). In memory only:
 * a fresh session starts when the app process starts.
 */
export type AdSessionFormat = 'appOpen' | 'interstitial' | 'rewarded' | 'collapsibleBanner';
export type AdSessionStats = { [Format in AdSessionFormat]: number };
export type AdFormatPolicy = { [Format in AdSessionFormat]: { enabled: boolean; maxPerSession: number } };

export interface AdSession {
  /** A fresh in-memory session starts when the app process starts. */
  beginAdSession(): void;
  resetAdSessionStats(): void;
  getAdSessionStats(): AdSessionStats;
  getAdSessionCount(format: AdSessionFormat): number;
  /** Policy modules use this before admitting a new opportunity. */
  canServeAdInSession(format: AdSessionFormat): boolean;
  /** Record one displayed/impressed ad for the current in-memory session. */
  incrementAdSession(format: AdSessionFormat): number;
  subscribeAdSessionStats(listener: () => void): () => void;
}

export function createAdSessionStats(policy: AdFormatPolicy): AdSession {
  const stats: AdSessionStats = { appOpen: 0, interstitial: 0, rewarded: 0, collapsibleBanner: 0 };
  let snapshot: AdSessionStats = { ...stats };
  const listeners = new Set<() => void>();

  function notify(): void {
    snapshot = { ...stats };
    for (const listener of listeners) {
      try { listener(); } catch { /* observers cannot interrupt ad display */ }
    }
  }
  function resetAdSessionStats(): void {
    for (const format of Object.keys(stats) as AdSessionFormat[]) stats[format] = 0;
    notify();
  }
  return {
    beginAdSession: resetAdSessionStats,
    resetAdSessionStats,
    getAdSessionStats: () => snapshot,
    getAdSessionCount: (format) => stats[format],
    canServeAdInSession(format) {
      const rule = policy[format];
      return rule.enabled && stats[format] < rule.maxPerSession;
    },
    incrementAdSession(format) {
      stats[format] += 1;
      notify();
      return stats[format];
    },
    subscribeAdSessionStats(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}
