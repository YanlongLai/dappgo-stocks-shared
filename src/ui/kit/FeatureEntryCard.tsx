import React, { memo, useCallback, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import { GuideSection } from './GuideSection';
import { sectionIcon, type SectionKind } from './section-icons';
import { useCardGapBelow } from './section-context';
import { CARD_PRESSED_OPACITY, CARD_RADIUS, cardSurface, readableOn, type ShadowPlatform } from './styles';
import { createThemedStyles, scaleSize, useUITheme } from './theme';

/**
 * The featured-entry accent: one deep blue for every app (2.0.8 「重點入口」),
 * lighter in dark mode so the 3 pt line keeps contrast on a dark card.
 */
export const FEATURE_ACCENT = { light: '#1E3A8A', dark: '#6B8EF0' } as const;

export function featureAccent(isDark: boolean): string {
  return isDark ? FEATURE_ACCENT.dark : FEATURE_ACCENT.light;
}

export interface FeatureEntryBadge {
  /** 「免費試用 7 天」 (a button) or 「試用剩 5 天」 (a plain tag, no onPress). */
  label: string;
  /** Makes the badge a real button with its own action (e.g. start the trial). */
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

export interface FeatureEntryCardProps {
  /** Section kind for the icon (e.g. 'valuation'). */
  kind: SectionKind;
  title: string;
  /** One line, e.g. 「25 檔中 8 檔低於估值區間」. */
  summary?: string;
  /** Trailing call to action without the chevron, e.g. 「看估值」. */
  cta: string;
  /** Opens the feature; the whole card is the target. */
  onPress: () => void;
  badge?: FeatureEntryBadge;
  /** Override the deep-blue accent line (and the badge fill). */
  accentColor?: string;
  accessibilityHint?: string;
  /**
   * Icon + title inside the card (default true, the 0.55.0 form). False when
   * a SectionHeader above already shows them (FeatureSection does this): the
   * card's first line is then the summary with the CTA on its right. The title
   * still leads the card's screen-reader label.
   */
  inlineTitle?: boolean;
  testID?: string;
}

const platform: ShadowPlatform = Platform.OS === 'android' ? 'android' : 'ios';

const useStyles = createThemedStyles(({ colors, isDark, readingScale: r }) => ({
  card: {
    borderRadius: CARD_RADIUS,
    ...cardSurface('default', colors, isDark, platform, StyleSheet.hairlineWidth),
    borderLeftWidth: 3, // the accent line; colour set per render
  },
  main: { paddingVertical: 12, paddingLeft: 12, paddingRight: 12, minHeight: 44 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { flex: 1, fontSize: scaleSize(16, r), fontWeight: '700', color: colors.textHeading },
  cta: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  ctaText: { fontSize: scaleSize(14, r), fontWeight: '600' },
  summaryLead: { flex: 1, fontSize: scaleSize(14, r), lineHeight: scaleSize(20, r), color: colors.text },
  summary: { marginTop: 4, fontSize: scaleSize(14, r), lineHeight: scaleSize(20, r), color: colors.text },
  badgeRow: { flexDirection: 'row', paddingLeft: 12, paddingRight: 12, paddingBottom: 12 },
  badgeButton: { minHeight: 40, paddingHorizontal: 16, borderRadius: 20, justifyContent: 'center' },
  badgeButtonText: { fontSize: scaleSize(14, r), fontWeight: '700' },
  badgeTag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, borderWidth: 1 },
  badgeTagText: { fontSize: scaleSize(13, r), fontWeight: '600' },
}) as const);

/**
 * 「重點入口」: a card with a 3 pt deep-blue line on the left, the section
 * icon and title, one summary line, a trailing 「看估值 ›」 and an optional
 * badge, which is a real button when it has `onPress` (and a separate
 * screen-reader element). Tapping anywhere else opens the feature.
 */
function FeatureEntryCardImpl({
  kind, title, summary, cta, onPress, badge, accentColor, accessibilityHint, inlineTitle = true, testID = 'feature-entry',
}: FeatureEntryCardProps) {
  const theme = useUITheme();
  const s = useStyles(theme);
  const gap = useCardGapBelow();
  const accent = accentColor ?? featureAccent(theme.isDark);
  const label = [title, summary, cta].filter(Boolean).join(', ');
  // Pressing the card or its main area dims the whole card (the badge dims only itself).
  const [pressed, setPressed] = useState(false);
  const pressIn = useCallback(() => setPressed(true), []);
  const pressOut = useCallback(() => setPressed(false), []);
  const ctaView = (
    <View style={s.cta}>
      <Text style={[s.ctaText, { color: accent }]}>{cta}</Text>
      {theme.icon({ name: 'chevron-forward', size: 14, color: accent })}
    </View>
  );
  return (
    // The whole card opens the feature; its own screen-reader elements are the two buttons inside.
    <Pressable
      style={[s.card, { borderLeftColor: accent, marginBottom: gap }, pressed && { opacity: CARD_PRESSED_OPACITY }]}
      onPress={onPress}
      onPressIn={pressIn}
      onPressOut={pressOut}
      accessible={false}
      testID={testID}
    >
      <Pressable
        style={s.main}
        onPress={onPress}
        onPressIn={pressIn}
        onPressOut={pressOut}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={accessibilityHint}
        testID={`${testID}-main`}
      >
        {inlineTitle ? (
          <>
            <View style={s.head}>
              {theme.icon({ name: sectionIcon(kind), size: 18, color: accent })}
              <Text style={s.title} numberOfLines={1}>{title}</Text>
              {ctaView}
            </View>
            {summary ? <Text style={s.summary} numberOfLines={2}>{summary}</Text> : null}
          </>
        ) : (
          <View style={s.head}>
            <Text style={s.summaryLead} numberOfLines={2}>{summary ?? ''}</Text>
            {ctaView}
          </View>
        )}
      </Pressable>
      {badge ? (
        <View style={s.badgeRow}>
          {badge.onPress ? (
            <TouchableOpacity
              style={[s.badgeButton, { backgroundColor: accent }]}
              onPress={badge.onPress}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel={badge.accessibilityLabel ?? badge.label}
              accessibilityHint={badge.accessibilityHint}
              testID={`${testID}-badge`}
            >
              <Text style={[s.badgeButtonText, { color: readableOn(accent) }]}>{badge.label}</Text>
            </TouchableOpacity>
          ) : (
            <View style={[s.badgeTag, { borderColor: accent }]} testID={`${testID}-badge`}>
              <Text style={[s.badgeTagText, { color: accent }]}>{badge.label}</Text>
            </View>
          )}
        </View>
      ) : null}
    </Pressable>
  );
}

export const FeatureEntryCard = memo(FeatureEntryCardImpl);

export interface FeatureSectionProps extends Omit<FeatureEntryCardProps, 'inlineTitle' | 'testID'> {
  /** Tour target id: the section is a GuideSection target. */
  id?: string;
  /** Glossary term for the header ⓘ. */
  info?: string;
  infoSource?: string;
  /** Space below (default SECTION_GAP; 0 inside a SectionStack). */
  gapBelow?: number;
  viewRef?: (node: View | null) => void;
  /** Outer style (horizontal margins). */
  style?: StyleProp<ViewStyle>;
  /** Section testID (default 'feature-section'); the card is `${testID}-card`. */
  testID?: string;
}

/**
 * 「重點入口」 as a section (0.55.2, recommended): the section's icon and title
 * in a SectionHeader, like every other section, above the featured card (deep
 * blue line, summary with 「看估值 ›」, badge). Spacing is the section rhythm.
 *
 *   <FeatureSection kind="valuation" title="估值" summary="25 檔中 8 檔低於估值區間"
 *     cta="看估值" onPress={openValuation} badge={{ label: '免費試用 7 天', onPress: startTrial }} />
 */
function FeatureSectionImpl({
  id, info, infoSource, gapBelow, viewRef, style, testID = 'feature-section', ...card
}: FeatureSectionProps) {
  return (
    <GuideSection
      id={id}
      header={{ kind: card.kind, title: card.title, info, infoSource, testID: `${testID}-header` }}
      gapBelow={gapBelow}
      viewRef={viewRef}
      style={style}
      testID={testID}
    >
      <FeatureEntryCard {...card} inlineTitle={false} testID={`${testID}-card`} />
    </GuideSection>
  );
}

export const FeatureSection = memo(FeatureSectionImpl);
