import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** The system "Reduce Motion" setting; null until it has been read. Do not animate on null. */
export function useReduceMotionSetting(): boolean | null {
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((on) => { if (alive) setReduceMotion(on); })
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduceMotion;
}

/** True while the system "Reduce Motion" setting is on. */
export function useReduceMotion(): boolean {
  return useReduceMotionSetting() ?? false;
}
