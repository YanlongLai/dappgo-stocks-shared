import { useSyncExternalStore } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { isAdNoticeVisible, subscribeAdNotice } from '../../mobile/ads/ad-notice';
import { scaleSize } from './styles';
import { useUITheme } from './theme';

/**
 * Full-screen "ad coming up" notice painted above every screen for the short
 * moment before a timed interstitial. A plain absolute view, not a Modal, so
 * it is gone before the ad SDK presents its own view controller.
 */
export function AdNoticeOverlay() {
  const visible = useSyncExternalStore(subscribeAdNotice, isAdNoticeVisible, isAdNoticeVisible);
  const { colors, t, readingScale } = useUITheme();
  if (!visible) return null;
  return (
    <View style={[styles.root, { backgroundColor: colors.background }]} accessibilityViewIsModal accessibilityLiveRegion="polite">
      <Text style={{ fontSize: scaleSize(17, readingScale), fontWeight: '700', color: colors.textHeading }} accessibilityRole="alert">
        {t('adNotice.upcoming')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', zIndex: 1000, elevation: 1000 },
});
