import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { NotedModal } from './NotedModal';
import { scaleSize } from './styles';
import { useUITheme } from './theme';

export type AdFreeSheetMode = 'loading' | 'unavailable' | 'pending' | 'success';

export interface AdFreeSheetViewProps {
  /** The Paywall itself is presented natively by RevenueCat; this shell shows only the states around it. */
  visible: boolean;
  mode: AdFreeSheetMode;
  onClose: () => void;
  /** Device bottom safe-area inset (the app reads it from react-native-safe-area-context). */
  bottomInset?: number;
  /** Colour of the success check; default `positive` (TW passes its green `success`). */
  successColor?: string;
}

/** Taps inside the panel must not reach the dismissing backdrop. */
const swallowPress = () => undefined;

/**
 * Shell around the natively presented RevenueCat Paywall: the one-time success
 * confirmation, and a closable notice while the offering loads or when the
 * Paywall cannot be shown. Shown only in those states, never over the Paywall.
 */
export function AdFreeSheetView({ visible, mode, onClose, bottomInset = 0, successColor }: AdFreeSheetViewProps) {
  const { colors, t, icon, readingScale: r } = useUITheme();
  const ok = successColor ?? colors.positive;
  const title = { fontSize: scaleSize(20, r), fontWeight: '700' as const, textAlign: 'center' as const, color: colors.textHeading };
  const body = { fontSize: scaleSize(15, r), fontWeight: '500' as const, lineHeight: scaleSize(22, r), textAlign: 'center' as const, color: colors.textMuted };
  const primaryText = { fontSize: scaleSize(15, r), lineHeight: scaleSize(22.5, r), color: '#fff', fontWeight: '700' as const, textAlign: 'center' as const };

  const content = mode === 'success' ? (
    <View testID="ad-free-success" style={styles.centerBox}>
      <View style={[styles.iconCircle, { backgroundColor: ok + '1c' }]}>
        {icon({ name: 'checkmark-circle', size: 34, color: ok })}
      </View>
      <Text accessibilityRole="header" style={title}>{t('adFree.successTitle')}</Text>
      <Text style={body}>{t('adFree.successBody')}</Text>
      <Pressable testID="ad-free-success-done" onPress={onClose} accessibilityRole="button" style={[styles.primary, { backgroundColor: colors.accent }]}>
        <Text style={primaryText}>{t('adFree.done')}</Text>
      </Pressable>
    </View>
  ) : (
    <View testID={mode === 'pending' ? 'ad-free-pending' : 'ad-free-paywall-unavailable'} style={styles.centerBox}>
      {mode === 'loading' ? <ActivityIndicator color={colors.accent} /> : null}
      <Text style={body}>{mode === 'loading' ? t('adFree.priceLoading') : mode === 'pending' ? t('adFree.pending') : t('adFree.sdkUnavailable')}</Text>
      <Pressable
        testID="ad-free-sheet-close"
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={t('adFree.close')}
        style={[styles.primary, { backgroundColor: colors.accent }]}
      >
        <Text style={primaryText}>{t('adFree.close')}</Text>
      </Pressable>
    </View>
  );

  return (
    <NotedModal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose} accessibilityViewIsModal>
      <Pressable testID="ad-free-sheet-backdrop" style={styles.backdrop} onPress={onClose} accessibilityLabel={t('adFree.close')}>
        <Pressable
          testID="ad-free-sheet"
          onPress={swallowPress}
          style={[styles.sheet, { backgroundColor: colors.surfaceCard, paddingBottom: Math.max(bottomInset, 12) }]}
        >
          {content}
        </Pressable>
      </Pressable>
    </NotedModal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { width: '100%', maxWidth: 560, minHeight: 300, borderTopLeftRadius: 22, borderTopRightRadius: 22, overflow: 'hidden' },
  centerBox: { alignItems: 'center', justifyContent: 'center', gap: 12, padding: 16, paddingVertical: 32 },
  iconCircle: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  primary: { minHeight: 50, minWidth: 200, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
});
