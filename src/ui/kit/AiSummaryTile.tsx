import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View, useWindowDimensions,
  type LayoutChangeEvent, type StyleProp, type TextStyle, type ViewStyle,
} from 'react-native';
import type { SummaryRewardOffer } from '../../mobile/ads/ai-summary-rewarded-types';
import { isChineseText, noteKeyPoints } from '../../mobile/ai-key-points/model';
import { FullTextToggle, KeyPoints, type KeyPointsTheme } from '../ai-key-points/KeyPoints';
import { scaleSize, useUITheme } from './theme';
import { tileTextStyles } from './styles';
import { useReduceMotion } from './useReduceMotion';

/**
 * How the app opens the summary. The functions are the app's ad module
 * (shared `mobile/ads/ai-summary-interstitial`, or an app adapter around it);
 * the kit never imports an ad module itself.
 */
export interface AiSummaryReveal {
  /** True while a rewarded ad is ready; the button then says "Watch ad to unlock". */
  offersAd: () => boolean;
  /** Runs only from the user's tap. Resolve true to open the summary. */
  request: (offer: SummaryRewardOffer) => boolean | Promise<boolean>;
  /** Called once per reveal. */
  onRevealed?: () => void;
}

/** Styles the app's markdown renderer applies to the summary body. */
export interface AiSummaryBodyStyles {
  body: TextStyle;
  strong: TextStyle;
  paragraph: TextStyle;
}

export interface AiSummaryTileProps {
  /** The summary, already localized for display. Empty shows `emptyMessage`. */
  content: string;
  /** App UI language (e.g. 'zh-Hant'); part of the reveal key and gates Chinese key points. */
  language: string;
  /** 重點 shown first after the reveal (Chinese only). Omit to derive them; pass [] for the whole text. */
  keyPoints?: readonly string[] | null;
  /** E.g. the ticker; a new identity closes the summary. */
  identity?: string;
  showHeading?: boolean;
  compact?: boolean;
  disclaimer?: string;
  emptyMessage?: string;
  style?: StyleProp<ViewStyle>;
  reveal: AiSummaryReveal;
  /** "Remove ads" choice offered with the ad prompt; read at tap time. Null when purchases are off. */
  removeAds?: () => { label: string; open: () => void } | null;
  /** Shown under the tile while the button offers an ad (the app's RemoveAdsLink). */
  removeAdsLink?: ReactNode;
  /** Shown under the tile whenever there is a summary (the app's content-language note). */
  footer?: ReactNode;
  /** Renders the summary body (the app's markdown renderer). */
  renderBody: (text: string, styles: AiSummaryBodyStyles) => ReactNode;
  testID?: string;
}

/** Rough reading time; metadata only, so the summary body stays unmounted before the reveal. */
export function estimateReadMinutes(text: string): number {
  const cjk = (text.match(/[㐀-鿿豈-﫿]/g) ?? []).length;
  const words = text.replace(/[㐀-鿿豈-﫿]/g, ' ').split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(cjk / 400 + words / 200));
}

/** Rewarded inventory loads asynchronously: the button rechecks this often, this many times. */
export const OFFER_RECHECK_MS = 2000;
export const OFFER_RECHECK_TIMES = 30;
const OPEN_MS = 320;
const CLOSE_MS = 180;

/**
 * The AI summary as one tile: a label, a one-line teaser over a faded
 * placeholder (no AI text is mounted before the reveal) and one explicit
 * button. When a rewarded ad is ready the button says so; the ad only ever
 * starts from that tap. After the reveal the same tile unfolds; Chinese
 * summaries open on up to three key points with the full text one tap further.
 */
export function AiSummaryTile({
  content, language, keyPoints, identity = '', showHeading = true, compact = false, disclaimer, emptyMessage, style,
  reveal, removeAds, removeAdsLink, footer, renderBody, testID,
}: AiSummaryTileProps) {
  const { colors, readingScale: r, t, icon } = useUITheme();
  const tileText = useMemo(() => tileTextStyles(r), [r]);
  // iOS can retain a native Text measurement after Dynamic Type changes.
  // Refresh text nodes only; the reveal state and paper stay mounted on resize.
  const { fontScale } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const text = content.trim();
  const contentKey = `${identity}\u0000${language}\u0000${text}`;
  const [openedKey, setOpenedKey] = useState<string | null>(null);
  const points = useMemo(() => {
    // Points only where the text itself is Chinese (US/Options engines write English).
    if (!String(language).startsWith('zh') || !isChineseText(text)) return [];
    return keyPoints ? [...keyPoints] : noteKeyPoints(text);
  }, [keyPoints, language, text]);
  const [fullOpen, setFullOpen] = useState(false);
  const body = useMemo<TextStyle>(() => ({ fontSize: scaleSize(14, r), lineHeight: scaleSize(22, r) }), [r]);
  const keyPointsTheme = useMemo<KeyPointsTheme>(() => ({
    textHeading: colors.textHeading,
    textMuted: colors.textMuted,
    accent: colors.accent,
    text: { label: tileText.label, body: { ...body, fontWeight: '600' } },
  }), [body, colors.accent, colors.textHeading, colors.textMuted, tileText.label]);
  const bodyStyles = useMemo<AiSummaryBodyStyles>(() => ({
    body: { ...body, color: colors.text },
    strong: { color: colors.textHeading, fontWeight: '700' },
    paragraph: { color: colors.text, marginVertical: 2 },
  }), [body, colors.text, colors.textHeading]);
  const opened = openedKey === contentKey && text.length > 0;
  const height = useRef(new Animated.Value(0)).current;
  const unfold = useRef(new Animated.Value(0)).current;
  const completing = useRef(false);
  const closing = useRef(false);
  const awaitingReward = useRef(false);
  const measuredHeight = useRef(0);
  const mounted = useRef(true);
  const openedRef = useRef(opened);
  openedRef.current = opened;
  const revealRef = useRef(reveal);
  revealRef.current = reveal;
  const removeAdsRef = useRef(removeAds);
  removeAdsRef.current = removeAds;
  // The button is the rewarded opt-in, so its label says so before the tap.
  const [offersAd, setOffersAd] = useState(false);
  const offersAdRef = useRef(false);
  offersAdRef.current = offersAd;
  useEffect(() => {
    if (opened) { setOffersAd(false); return; }
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    const check = () => {
      let ready = false;
      try { ready = revealRef.current.offersAd(); } catch { ready = false; }
      setOffersAd(ready);
      if (!ready && ++attempts < OFFER_RECHECK_TIMES) timer = setTimeout(check, OFFER_RECHECK_MS);
    };
    check();
    return () => { if (timer) clearTimeout(timer); };
  }, [opened, contentKey]);
  const latest = useRef({ contentKey, reduceMotion, t });
  latest.current = { contentKey, reduceMotion, t };

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      height.stopAnimation();
      unfold.stopAnimation();
    };
  }, [height, unfold]);

  // Content/locale changes close immediately. Window dimensions are not a key:
  // rotating or folding must retain an already revealed card and its content.
  useLayoutEffect(() => {
    completing.current = false;
    closing.current = false;
    measuredHeight.current = 0;
    height.stopAnimation();
    unfold.stopAnimation();
    height.setValue(0);
    unfold.setValue(0);
    setOpenedKey(null);
    setFullOpen(false);
  }, [contentKey, height, unfold]);

  /** Only an explicit tap (or the assistive action) gets here; nothing reveals on its own. */
  const complete = useCallback(() => {
    if (openedRef.current || completing.current || awaitingReward.current) return;
    const key = latest.current.contentKey;
    const tr = latest.current.t;
    completing.current = true;
    awaitingReward.current = true;
    const isCurrent = () => mounted.current && key === latest.current.contentKey && !openedRef.current;
    const finish = (allowed: boolean) => {
      awaitingReward.current = false;
      completing.current = false;
      if (!isCurrent() || !allowed) return;
      openedRef.current = true;
      setOpenedKey(key);
      revealRef.current.onRevealed?.();
      AccessibilityInfo.announceForAccessibility(latest.current.t('aiSummary.revealed'));
    };
    try {
      const remove = removeAdsRef.current?.() ?? null;
      const result = revealRef.current.request({
        title: tr('aiSummary.reveal'), message: tr('aiSummary.rewardMessage'),
        watch: tr('aiSummary.rewardWatch'), cancel: tr('aiSummary.rewardCancel'), isCurrent,
        optedIn: offersAdRef.current,
        removeAds: remove?.label, onRemoveAds: remove?.open,
      });
      if (typeof result === 'boolean') finish(result);
      else void result.then(finish, () => finish(true));
    } catch { finish(true); }
  }, []);

  const onPaperLayout = useCallback((event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.height;
    if (!openedRef.current || closing.current || contentKey !== latest.current.contentKey ||
        !Number.isFinite(next) || next <= 0 || Math.abs(next - measuredHeight.current) < 0.5) return;
    measuredHeight.current = next;
    const duration = latest.current.reduceMotion ? 0 : OPEN_MS;
    Animated.parallel([
      Animated.timing(height, { toValue: next, duration, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
      Animated.timing(unfold, { toValue: 1, duration, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
    ]).start();
  }, [contentKey, height, unfold]);

  const collapse = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    const key = latest.current.contentKey;
    const duration = latest.current.reduceMotion ? 0 : CLOSE_MS;
    Animated.parallel([
      Animated.timing(height, { toValue: 0, duration, useNativeDriver: false }),
      Animated.timing(unfold, { toValue: 0, duration, useNativeDriver: false }),
    ]).start(({ finished }) => {
      if (!finished || !mounted.current || key !== latest.current.contentKey) return;
      measuredHeight.current = 0;
      closing.current = false;
      openedRef.current = false;
      setOpenedKey(null);
      setFullOpen(false);
    });
  }, [height, unfold]);

  // The reveal opens on the points, so the estimate is for those (the full text is optional).
  const readTime = text ? t('aiSummary.readTime').replace('{n}', String(estimateReadMinutes(points.length ? points.join('') : text))) : '';
  const unlockLabel = t(offersAd ? 'aiSummary.watchAdToUnlock' : 'aiSummary.showSummary');
  // Inside a parent card (showHeading={false}) the tile drops its own surface and label: no card in a card.
  const embedded = !showHeading;
  const surface = embedded ? styles.embedded : [styles.tile, { backgroundColor: colors.card }];
  const label = (
    <View style={styles.labelRow}>
      {embedded ? <View style={styles.flex} /> : (
        <>
          {icon({ name: 'sparkles-outline', size: 14, color: colors.textMuted })}
          <Text key={`ai-summary-label-${fontScale}`} style={[tileText.label, styles.flex, { color: colors.textMuted }]} numberOfLines={1}>{t('aiSummary.title')}</Text>
        </>
      )}
      {readTime && !opened ? <Text key={`ai-summary-read-${fontScale}`} style={[tileText.label, { color: colors.textMuted }]} numberOfLines={1}>{readTime}</Text> : null}
    </View>
  );
  return (
    <View style={style} testID={testID}>
      {showHeading && compact ? (
        <View style={styles.compactHeading}>
          {icon({ name: 'sparkles-outline', size: 18, color: colors.textMuted })}
          <Text key={`ai-summary-compact-heading-${fontScale}`} style={[styles.headingText, { fontSize: scaleSize(17, r), color: colors.textHeading }]}>{t('aiSummary.title')}</Text>
        </View>
      ) : null}
      {!text ? (
        <View style={surface}>
          {showHeading && !compact ? label : null}
          <Text key={`ai-summary-empty-${fontScale}`} style={[tileText.sub, { color: colors.textMuted }]}>{emptyMessage ?? t('aiSummary.unavailable')}</Text>
        </View>
      ) : !opened ? (
        <View
          testID="ai-summary-slider"
          accessible
          accessibilityRole="button"
          accessibilityLabel={`${t('aiSummary.title')}. ${t('aiSummary.ready')}. ${readTime}`}
          accessibilityHint={unlockLabel}
          accessibilityActions={[{ name: 'activate', label: t('aiSummary.reveal') }]}
          onAccessibilityAction={({ nativeEvent }) => { if (nativeEvent.actionName === 'activate') complete(); }}
          style={surface}
        >
          {compact ? null : label}
          <Text key={`ai-summary-ready-${fontScale}`} style={[tileText.rowTitle, { color: colors.textHeading }]} numberOfLines={1}>{t('aiSummary.ready')}</Text>
          {/* A faded placeholder, not the summary: the body stays unmounted until the reveal. */}
          <View accessible={false} style={styles.preview}>
            <View style={[styles.previewLine, { backgroundColor: colors.textMuted, width: '92%' }]} />
            <View style={[styles.previewLine, { backgroundColor: colors.textMuted, width: '64%' }]} />
          </View>
          <Pressable
            onPress={() => complete()}
            accessibilityRole="button"
            accessibilityLabel={unlockLabel}
            testID="ai-summary-unlock"
            style={({ pressed }) => [styles.button, { borderColor: colors.accent }, pressed && styles.pressed]}
          >
            {offersAd ? icon({ name: 'play-circle-outline', size: 16, color: colors.accent }) : null}
            <Text key={`ai-summary-unlock-${fontScale}`} style={[tileText.rowTitle, { color: colors.accent }]} numberOfLines={1}>{unlockLabel}</Text>
          </Pressable>
        </View>
      ) : (
        <View style={surface}>
          <View style={styles.revealedHeader}>
            <View style={styles.flex}>{showHeading && !compact ? label : <Text key={`ai-summary-revealed-${fontScale}`} style={[tileText.label, { color: colors.textMuted }]}>{t('aiSummary.revealed')}</Text>}</View>
            <Pressable onPress={collapse} accessibilityRole="button" accessibilityLabel={t('aiSummary.collapse')} accessibilityState={{ expanded: true }} hitSlop={8} style={styles.collapse}>
              {icon({ name: 'chevron-up', size: 22, color: colors.textMuted })}
            </Pressable>
          </View>
          <Animated.View testID="ai-summary-paper" style={[styles.paperClip, { height }]}>
            <Animated.View
              testID="ai-summary-paper-body"
              onLayout={onPaperLayout}
              style={[styles.paper, {
                opacity: unfold,
                transform: [{ translateY: unfold.interpolate({ inputRange: [0, 1], outputRange: [-10, 0] }) }],
              }]}
            >
              {points.length ? (
                <>
                  <KeyPoints key={`ai-key-points-${fontScale}`} points={points} title={t('aiSummary.keyPoints')} theme={keyPointsTheme} />
                  <FullTextToggle
                    expanded={fullOpen}
                    onToggle={() => setFullOpen((open) => !open)}
                    showLabel={t('aiSummary.showFull')}
                    hideLabel={t('aiSummary.hideFull')}
                    theme={keyPointsTheme}
                  />
                </>
              ) : null}
              {!points.length || fullOpen ? <React.Fragment key={`ai-summary-body-${fontScale}`}>{renderBody(text, bodyStyles)}</React.Fragment> : null}
              {disclaimer ? <Text key={`ai-summary-disclaimer-${fontScale}`} style={[styles.disclaimer, { fontSize: scaleSize(12, r), color: colors.textMuted }]}>{disclaimer}</Text> : null}
            </Animated.View>
          </Animated.View>
        </View>
      )}
      {!opened && text && offersAd ? removeAdsLink ?? null : null}
      {text ? footer ?? null : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  compactHeading: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10, flexWrap: 'wrap' },
  headingText: { flexShrink: 1, fontWeight: '700' },
  tile: { borderRadius: 16, padding: 12, gap: 8, marginBottom: 8 },
  embedded: { gap: 8 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  preview: { gap: 6, opacity: 0.18 },
  previewLine: { height: 8, borderRadius: 4 },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 40, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, marginTop: 2 },
  pressed: { opacity: 0.6 },
  revealedHeader: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 8 },
  collapse: { width: 44, minHeight: 36, alignItems: 'center', justifyContent: 'center', marginRight: -10 },
  paperClip: { overflow: 'hidden' },
  paper: { position: 'absolute', top: 0, left: 0, right: 0 },
  disclaimer: { marginTop: 14 },
});
