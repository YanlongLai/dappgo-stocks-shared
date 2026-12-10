import React, { isValidElement, memo, type ReactElement, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { GuideTarget } from './GuideTour';
import { SectionHeader, type SectionHeaderProps } from './SectionHeader';
import { SectionBodyContext } from './section-context';
import { CARD_GAP_BELOW, CARD_RADIUS } from './styles';

export interface GuideSectionProps {
  /** Tour target id. Without one the section renders the same, with no target. */
  id?: string;
  /** SectionHeader props, or the app's own header element (e.g. its SectionHeader wrapper). */
  header: SectionHeaderProps | ReactElement;
  children: ReactNode;
  /** Space below the section, outside the framed block (default CARD_GAP_BELOW, 12). */
  gapBelow?: number;
  /** Space between the body's children (default CARD_GAP_BELOW, 12: the gap cards had before). */
  bodyGap?: number;
  /** Corner radius of the framed block (default the kit card radius). */
  radius?: number;
  /** Outer wrapper style (horizontal margins, flex). Do not add a bottom margin: use `gapBelow`. */
  style?: StyleProp<ViewStyle>;
  /** Receives the framed View (header to last card), e.g. `useSeenOnScreen(...)`. */
  viewRef?: (node: View | null) => void;
  testID?: string;
}

/**
 * A section as one tour unit: header + body, framed exactly from the top of
 * the header to the bottom of the last body element.
 *
 *   <GuideSection id="dashboard.market" header={{ kind: 'market', title: t('section.todayMarket') }}>
 *     <VerdictTile … />
 *   </GuideSection>
 *
 * Layout (the same with or without a GuideProvider):
 *
 *   View  (style, marginBottom: gapBelow)        ← spacing lives here, outside the frame
 *     View  (GuideTarget, kind 'section')         ← measured block
 *       header
 *       View (gap: bodyGap)                       ← body; kit Cards drop their own marginBottom
 *
 * Body children should not carry their own bottom margin (kit `Card` and
 * `FeatureEntryCard` drop theirs here); a last child's margin would be framed.
 * Tour steps point only at a GuideSection or a fixed header control.
 */
function GuideSectionImpl({
  id, header, children, gapBelow = CARD_GAP_BELOW, bodyGap = CARD_GAP_BELOW, radius = CARD_RADIUS, style, viewRef, testID,
}: GuideSectionProps) {
  const head = isValidElement(header) ? header : <SectionHeader {...(header as SectionHeaderProps)} />;
  const block = (
    <>
      {head}
      <View style={{ gap: bodyGap }} testID={testID ? `${testID}-body` : undefined}>
        <SectionBodyContext.Provider value>{children}</SectionBodyContext.Provider>
      </View>
    </>
  );
  return (
    <View style={[style, { marginBottom: gapBelow }]} testID={testID}>
      {id != null ? (
        <GuideTarget id={id} kind="section" radius={radius} viewRef={viewRef}>{block}</GuideTarget>
      ) : (
        <View ref={viewRef} collapsable={false}>{block}</View>
      )}
    </View>
  );
}

export const GuideSection = memo(GuideSectionImpl);
