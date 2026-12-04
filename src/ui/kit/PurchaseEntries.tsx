import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { adClearance, useBottomLayoutStore } from '../../mobile/purchases/ad-free-layout';
import { Card } from './Card';
import { scaleSize } from './styles';
import { useUITheme } from './theme';

/**
 * The ways into a purchase that every app shows: the Pro card in Settings, the small
 * "Remove ads" link next to banners, and the card after an interstitial. Views only:
 * the app decides whether purchases are allowed on this device and what a tap opens.
 * None of them ever starts a payment; they only open the app's paywall or sheet.
 */

// ---------- Pro card (Settings) ----------

export interface ProPurchaseCardViewProps {
  /** The subscription is active (or trusted offline). */
  entitled: boolean;
  /** Opens the app's Pro paywall. */
  onOpenPaywall: () => void;
}

export function ProPurchaseCardView({ entitled, onOpenPaywall }: ProPurchaseCardViewProps) {
  const { colors, t, icon, readingScale: r } = useUITheme();
  return (
    <Card testID="pro-purchase-card" style={styles.proCard}>
      <View style={styles.headingRow}>
        <View style={[styles.proIcon, { backgroundColor: colors.accent + '1c' }]}>
          {icon({ name: entitled ? 'checkmark-circle' : 'star-outline', size: 22, color: colors.accent })}
        </View>
        <View style={styles.copy}>
          <Text style={{ fontSize: scaleSize(17, r), fontWeight: '700', color: colors.textHeading }}>{t('pro.settingsTitle')}</Text>
          <Text style={{ fontSize: scaleSize(12, r), fontWeight: '600', letterSpacing: 0.4, lineHeight: scaleSize(18, r), color: colors.textMuted }}>
            {entitled ? t('pro.settingsActive') : t('pro.settingsSubtitle')}
          </Text>
        </View>
      </View>
      {!entitled && (
        <Pressable
          testID="pro-open-paywall"
          onPress={onOpenPaywall}
          accessibilityRole="button"
          accessibilityLabel={t('valuationPro.locked.cta')}
          style={[styles.proAction, { backgroundColor: colors.accent }]}
        >
          <Text numberOfLines={1} style={{ fontSize: scaleSize(15, r), lineHeight: scaleSize(22.5, r), color: '#fff', fontWeight: '700', textAlign: 'center' }}>
            {t('valuationPro.locked.cta')}
          </Text>
        </Pressable>
      )}
    </Card>
  );
}

// ---------- "Remove ads" link ----------

/** Touch height of the link itself. */
export const REMOVE_ADS_LINK_HEIGHT = 24;
/** Empty space between the link's touch area and the ad: an app control must never invite an ad tap. */
export const REMOVE_ADS_AD_GAP = 8;
/** Height of the opaque strip that carries the link above a bottom banner. */
export const REMOVE_ADS_STRIP_HEIGHT = REMOVE_ADS_LINK_HEIGHT + REMOVE_ADS_AD_GAP;

export interface RemoveAdsLinkViewProps {
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}

/** Small "Remove ads" text link. No hitSlop: its touch area is exactly its box, never over an ad. */
export function RemoveAdsLinkView({ onPress, style }: RemoveAdsLinkViewProps) {
  const { colors, t } = useUITheme();
  return (
    <View style={[styles.linkRow, style]} pointerEvents="box-none">
      <Pressable testID="remove-ads-link" onPress={onPress} style={styles.linkPress}
        accessibilityRole="link" accessibilityLabel={t('adFree.removeAdsLink')}>
        <Text style={[styles.linkText, { color: colors.textMuted }]}>{t('adFree.removeAdsLink')}</Text>
      </Pressable>
    </View>
  );
}

/** Link shown directly under an inline banner: the gap above it keeps the link's touch area away from the ad. */
export const INLINE_REMOVE_ADS_STYLE: ViewStyle = { paddingTop: REMOVE_ADS_AD_GAP };

export interface RemoveAdsStripViewProps {
  left: number;
  right: number;
  bottom: number;
  /** The link inside the strip (the app's RemoveAdsLink, which checks whether purchases are allowed). */
  children: React.ReactNode;
}

/** Opaque strip above a bottom banner: link at the top, an empty gap toward the ad. */
export function RemoveAdsStripView({ left, right, bottom, children }: RemoveAdsStripViewProps) {
  const { colors } = useUITheme();
  const ref = useRef<View>(null);
  const setAdTopWindowY = useBottomLayoutStore((state) => state.setAdTopWindowY);
  // Publish where the strip really is on screen so other overlays (the post-interstitial card) can stay clear of the ad.
  const measure = useCallback(() => { ref.current?.measureInWindow?.((_x, y) => { if (Number.isFinite(y)) setAdTopWindowY(y); }); }, [setAdTopWindowY]);
  useEffect(() => { measure(); return () => setAdTopWindowY(null); }, [measure, bottom, setAdTopWindowY]);
  return (
    <View ref={ref} onLayout={measure} testID="remove-ads-strip" pointerEvents="box-none"
      style={[styles.strip, { left, right, bottom, height: REMOVE_ADS_STRIP_HEIGHT, backgroundColor: colors.background }]}>
      {children}
    </View>
  );
}

// ---------- Card after an interstitial ----------

const NUDGE_AUTO_HIDE_MS = 20_000;
/** Native tab bar height used when the focused screen is a tab. */
const TAB_BAR_HEIGHT = Platform.OS === 'ios' ? 49 : 64;
const CARD_GAP = 8;

export interface AdFreeNudgeCardViewProps {
  visible: boolean;
  /** The focused screen is a tab (the tab bar is below the content). */
  onTab: boolean;
  /** Device bottom safe-area inset. */
  bottomInset: number;
  /** Opens the purchase sheet. */
  onBuy: () => void;
  /** The close button: a real dismissal (counts toward not showing it again). */
  onDismiss: () => void;
  /** Shown: log the view. */
  onShown?: () => void;
  /** Ignored for 20 s: hide quietly; this is not a dismissal. */
  onAutoHide: () => void;
}

/** Dismissible card shown at the bottom after an interstitial closes. Never covers an ad or navigation. */
export function AdFreeNudgeCardView({ visible, onTab, bottomInset, onBuy, onDismiss, onShown, onAutoHide }: AdFreeNudgeCardViewProps) {
  const { colors, t, icon, readingScale: r } = useUITheme();
  const barHeight = useBottomLayoutStore((state) => state.barHeight);
  const adTop = useBottomLayoutStore((state) => state.adTop);
  const adTopWindowY = useBottomLayoutStore((state) => state.adTopWindowY);
  // The root overlay's own window frame turns the measured banner position into a distance from this overlay's bottom.
  const rootRef = useRef<View>(null);
  const [rootBottomY, setRootBottomY] = useState<number | null>(null);
  const measureRoot = useCallback(() => { rootRef.current?.measureInWindow?.((_x, y, _w, h) => { if (Number.isFinite(y + h)) setRootBottomY(y + h); }); }, []);
  const adTopFromRoot = adClearance({ rootBottomY, adTopWindowY, adTop });
  // Sit above the banner (with its link strip) when one is showing, otherwise above the focused screen's own
  // bottom bar (reported by its banner slot) or the tab bar on tab screens.
  const bar = onTab ? Math.max(barHeight ?? 0, bottomInset + TAB_BAR_HEIGHT) : (barHeight ?? bottomInset);
  const bottom = Math.max(bar, adTopFromRoot) + CARD_GAP;
  const shown = useRef(onShown); shown.current = onShown;
  const hide = useRef(onAutoHide); hide.current = onAutoHide;
  useEffect(() => {
    if (!visible) return;
    shown.current?.();
    const timer = setTimeout(() => hide.current(), NUDGE_AUTO_HIDE_MS);
    return () => clearTimeout(timer);
  }, [visible]);
  if (!visible) return null;
  return (
    <View ref={rootRef} onLayout={measureRoot} pointerEvents="box-none" style={styles.nudgeRoot}>
      <View testID="ad-free-nudge-position" pointerEvents="box-none" style={[styles.nudgeWrap, { bottom }]}>
        <View testID="ad-free-nudge" style={[styles.nudgeCard, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}>
          <View style={styles.nudgeCopy}>
            <Text style={{ fontSize: scaleSize(15, r), lineHeight: scaleSize(22.5, r), fontWeight: '700', color: colors.textHeading }}>{t('adFree.nudgeTitle')}</Text>
            <Text style={{ fontSize: scaleSize(12, r), fontWeight: '600', letterSpacing: 0.4, color: colors.textMuted }}>{t('adFree.nudgeBody')}</Text>
          </View>
          <Pressable testID="ad-free-nudge-action" onPress={onBuy} accessibilityRole="button"
            accessibilityLabel={t('adFree.removeAdsLink')} style={[styles.nudgeAction, { backgroundColor: colors.accent }]}>
            <Text numberOfLines={1} style={{ fontSize: scaleSize(12, r), letterSpacing: 0.4, color: '#fff', fontWeight: '700' }}>{t('adFree.removeAdsLink')}</Text>
          </Pressable>
          <Pressable testID="ad-free-nudge-dismiss" onPress={onDismiss} hitSlop={10}
            accessibilityRole="button" accessibilityLabel={t('adFree.close')}>
            {icon({ name: 'close', size: 20, color: colors.textMuted })}
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  proCard: { marginBottom: 12 },
  headingRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  proIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, gap: 3 },
  proAction: { minHeight: 42, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, marginTop: 12 },
  linkRow: { alignItems: 'center', justifyContent: 'center', minHeight: REMOVE_ADS_LINK_HEIGHT },
  linkPress: { minHeight: REMOVE_ADS_LINK_HEIGHT, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  linkText: { fontSize: 12, textDecorationLine: 'underline' },
  strip: { position: 'absolute', zIndex: 16, elevation: 16, alignItems: 'center', justifyContent: 'flex-start' },
  nudgeRoot: { ...StyleSheet.absoluteFillObject, zIndex: 30, elevation: 30 },
  nudgeWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: 12, zIndex: 30, elevation: 30 },
  nudgeCard: {
    width: '100%', maxWidth: 520, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12,
    borderRadius: 14, borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 4 },
  },
  nudgeCopy: { flex: 1, minWidth: 0, gap: 2 },
  nudgeAction: { borderRadius: 8, paddingHorizontal: 12, paddingVertical: 9, maxWidth: 140 },
});
