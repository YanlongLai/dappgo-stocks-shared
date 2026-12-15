import React, { memo, useContext, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { CardGlow, useSvgId } from './CardGlow';
import { FlipFaceContext } from './flip-context';
import { INFO_CARD_PADDING, INFO_CARD_RADIUS, iconTileColors, infoCardShadow, type CardRank } from './info-card-style';
import { backSurface } from './inverted-theme';
import { SectionBodyContext } from './section-context';
import { sectionIcon } from './section-icons';
import type { SectionHeaderIcon } from './SectionHeader';
import { SECTION_GAP, type ShadowPlatform } from './styles';
import { createThemedStyles, scaleSize, useUITheme } from './theme';
import { useLargeText } from './useLargeText';

export type InfoCardProps = SectionHeaderIcon & {
  title: string;
  /** One short line under the title, e.g. 「AI · 08:30 更新」. */
  subtitle?: string;
  /** Right end of the title row: a 「先看」 tag, a FlipHint, a switch. Under the title at large text sizes. */
  right?: ReactNode;
  /** `right` is only an icon or icon button: it stays beside the title at every text size. */
  rightIsIcon?: boolean;
  /**
   * Importance on the page: 1 (the one card to read first) to 4 (default, no
   * glow). Only the top cards of a page get 1–3, never list rows. Inside a
   * FlipCard it is the FlipCard's rank.
   */
  rank?: CardRank;
  /** Glow colour; default the app's accent. */
  glowColor?: string;
  children?: ReactNode;
  /** Outer view. The gap below is 24, or 0 inside a GuideSection body and a FlipCard. */
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

const platform: ShadowPlatform = Platform.OS === 'android' ? 'android' : Platform.OS === 'ios' ? 'ios' : 'web';
const TILE = 32;

const useStyles = createThemedStyles(({ colors, isDark, readingScale: r }) => ({
  gap: { marginBottom: SECTION_GAP },
  fill: { flexGrow: 1 },
  card: {
    padding: INFO_CARD_PADDING, borderRadius: INFO_CARD_RADIUS, borderWidth: 1,
    borderColor: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(20,24,60,0.06)', backgroundColor: colors.card,
  },
  shadow: infoCardShadow(isDark, platform),
  litEdge: { position: 'absolute', top: 0, left: INFO_CARD_RADIUS / 2, right: INFO_CARD_RADIUS / 2, height: 1, backgroundColor: 'rgba(255,255,255,0.08)' },
  backFill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: INFO_CARD_RADIUS - 1, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: TILE },
  headLarge: { alignItems: 'flex-start' },
  headGap: { marginBottom: 12 },
  texts: { flex: 1, minWidth: 0 },
  title: { fontSize: scaleSize(14, r), fontWeight: '600', letterSpacing: 0.2, color: colors.textMuted },
  subtitle: { fontSize: scaleSize(12, r), marginTop: 1, color: colors.textMuted },
  right: { flexShrink: 0, maxWidth: '50%', alignItems: 'flex-end' },
  rightBelow: { alignItems: 'flex-start', marginTop: 8 },
}) as const);

function IconTile({ icon, rank, glass }: { icon: string; rank: CardRank; glass: boolean }) {
  const theme = useUITheme();
  const id = useSvgId('tile');
  const tile = iconTileColors(theme.colors, theme.isDark, rank, glass);
  const isGlass = tile.from !== tile.to;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[t.tile, { backgroundColor: tile.from }, tile.border != null && { borderWidth: 1, borderColor: tile.border }, tile.shadow && platform !== 'android' && t.tileShadow]}
    >
      {isGlass ? (
        <View style={t.tileFill} pointerEvents="none">
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={tile.from} />
                <Stop offset="1" stopColor={tile.to} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill={`url(#${id})`} />
          </Svg>
        </View>
      ) : null}
      {theme.icon({ name: icon, size: 17, color: tile.icon })}
    </View>
  );
}

/** Gradient of a flipped card's back. */
function BackFill() {
  const { colors, isDark } = useUITheme();
  const id = useSvgId('back');
  const { from, to, tint, tintOpacity } = backSurface(colors, isDark);
  return (
    <Svg width="100%" height="100%">
      <Defs>
        <LinearGradient id={`${id}a`} x1="0.2" y1="0" x2="0.8" y2="1">
          <Stop offset="0" stopColor={from} />
          <Stop offset="1" stopColor={to} />
        </LinearGradient>
        <RadialGradient id={`${id}b`} cx="100%" cy="0%" r="70%">
          <Stop offset="0" stopColor={tint} stopOpacity={tintOpacity} />
          <Stop offset="1" stopColor={tint} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id}a)`} />
      <Rect width="100%" height="100%" fill={`url(#${id}b)`} />
    </Svg>
  );
}

/**
 * The content card of the 2.1.0 pages: icon, small muted title, body. Pure
 * card colour; importance shows as a glow behind the card, never as a tint.
 */
function InfoCardImpl({ title, subtitle, right, rightIsIcon = false, rank: ownRank = 4, glowColor, children, style, testID, kind, icon }: InfoCardProps) {
  const theme = useUITheme();
  const s = useStyles(theme);
  const large = useLargeText();
  const below = large && !rightIsIcon;
  const flip = useContext(FlipFaceContext);
  const inSection = useContext(SectionBodyContext);
  const rank = flip?.rank ?? ownRank;
  const back = flip?.face === 'back';
  // Android draws an elevation shadow wrongly while its view turns in 3D.
  const shadow = !(flip && platform === 'android');
  const hasBody = React.Children.toArray(children).length > 0;

  return (
    <View testID={testID} style={[flip ? s.fill : !inSection && s.gap, style]}>
      {rank < 4 && !flip ? <CardGlow rank={rank} color={glowColor ?? theme.colors.accent} testID={testID ? `${testID}-glow` : undefined} /> : null}
      <View style={[s.card, shadow && s.shadow, flip && s.fill]}>
        {back ? <View pointerEvents="none" style={s.backFill}><BackFill /></View> : null}
        {theme.isDark ? <View pointerEvents="none" style={s.litEdge} /> : null}
        <View style={hasBody && s.headGap}>
          <View style={[s.head, large && s.headLarge]}>
            <IconTile icon={kind != null ? sectionIcon(kind) : icon} rank={rank} glass={back} />
            <View style={s.texts}>
              <Text style={s.title} accessibilityRole="header">{title}</Text>
              {subtitle ? <Text style={s.subtitle}>{subtitle}</Text> : null}
            </View>
            {right != null && !below ? <View style={s.right}>{right}</View> : null}
          </View>
          {right != null && below ? <View style={s.rightBelow}>{right}</View> : null}
        </View>
        {/* Cards and flip cards inside the body follow their own rules again. */}
        <FlipFaceContext.Provider value={null}>
          <SectionBodyContext.Provider value={false}>{children}</SectionBodyContext.Provider>
        </FlipFaceContext.Provider>
      </View>
    </View>
  );
}

export const InfoCard = memo(InfoCardImpl);

const t = StyleSheet.create({
  tile: { width: TILE, height: TILE, borderRadius: 9, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  tileFill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 8, overflow: 'hidden' },
  tileShadow: { shadowColor: '#313aaa', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.12, shadowRadius: 3 },
});
