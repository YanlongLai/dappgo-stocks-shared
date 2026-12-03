import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

/** True while iOS "Reduce Transparency" is on (or before it is known), so glass stays opt-in. */
export function useReduceTransparency(): boolean {
  const [reduce, setReduce] = useState(true);
  useEffect(() => {
    if (Platform.OS !== 'ios') return undefined;
    let alive = true;
    AccessibilityInfo.isReduceTransparencyEnabled()
      .then((on) => { if (alive) setReduce(on); })
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setReduce);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduce;
}
