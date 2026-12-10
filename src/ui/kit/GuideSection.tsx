import React, { isValidElement, memo, useContext, type ReactElement, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { GuideTarget } from './GuideTour';
import { SectionHeader, type SectionHeaderProps } from './SectionHeader';
import { SectionBodyContext, SectionStackContext } from './section-context';
import { CARD_RADIUS, SECTION_BODY_GAP, SECTION_GAP } from './styles';

export interface GuideSectionProps {
  /** Tour target id. Without one the section renders the same, with no target. */
  id?: string;
  /** SectionHeader props, or the app's own header element (e.g. its SectionHeader wrapper). */
  header: SectionHeaderProps | ReactElement;
  children: ReactNode;
  /**
   * Space below the section, outside the framed block (default SECTION_GAP,
   * 12; 0 inside a SectionStack, which spaces its sections itself).
   */
  gapBelow?: number;
  /** Space between the body's children (default SECTION_BODY_GAP, 12: the gap cards had before). */
  bodyGap?: number;
  /** Corner radius of the framed block (default the kit card radius). */
  radius?: number;
  /** Outer wrapper style (horizontal margins, flex). Do not add a bottom margin: use `gapBelow`. */
  style?: StyleProp<ViewStyle>;
  /**
   * Kit cards in the body drop their bottom margin (default true). Every kit
   * card below the body does, also inside the app's own wrappers: wrap such a
   * subtree in `SectionBodyReset`, or pass false for the whole section.
   */
  flushCards?: boolean;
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
 *   View  (style, marginBottom: gapBelow)        ← SECTION_GAP, outside the frame
 *     View  (GuideTarget, kind 'section')         ← measured block
 *       header                                    ← kit SectionHeader ends with SECTION_HEADER_GAP
 *       View (gap: bodyGap)                       ← SECTION_BODY_GAP; kit Cards drop their own marginBottom
 *
 * An app header element must end with the same SECTION_HEADER_GAP (the kit
 * SectionHeader does); pass the kit header props when you can.
 *
 * Body children should not carry their own bottom margin (kit `Card` and
 * `FeatureEntryCard` drop theirs here); a last child's margin would be framed.
 * The flush rule reaches every kit card in the body (not only direct
 * children; a card nested inside another card keeps its margin). For a list
 * wrapper of cards use `<View style={{ gap: 12 }}>`, or `SectionBodyReset`
 * to give that subtree normal card margins again.
 * Tour steps point only at a GuideSection or a fixed header control.
 */
function GuideSectionImpl({
  id, header, children, gapBelow, bodyGap = SECTION_BODY_GAP, radius = CARD_RADIUS, flushCards = true, style, viewRef, testID,
}: GuideSectionProps) {
  const inStack = useContext(SectionStackContext);
  const below = gapBelow ?? (inStack ? 0 : SECTION_GAP);
  const head = isValidElement(header) ? header : <SectionHeader {...(header as SectionHeaderProps)} />;
  const block = (
    <>
      {head}
      <View style={{ gap: bodyGap }} testID={testID ? `${testID}-body` : undefined}>
        <SectionStackContext.Provider value={false}>
          <SectionBodyContext.Provider value={flushCards}>{children}</SectionBodyContext.Provider>
        </SectionStackContext.Provider>
      </View>
    </>
  );
  return (
    <View style={[style, { marginBottom: below }]} testID={testID}>
      {id != null ? (
        <GuideTarget id={id} kind="section" radius={radius} viewRef={viewRef}>{block}</GuideTarget>
      ) : (
        <View ref={viewRef} collapsable={false}>{block}</View>
      )}
    </View>
  );
}

export const GuideSection = memo(GuideSectionImpl);

export interface SectionStackProps {
  children: ReactNode;
  /** Outer style (padding, flex). Do not add a gap: the stack uses SECTION_GAP. */
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Stacks sections with exactly SECTION_GAP between them and nothing after
 * the last one. Sections inside (GuideSection, DailyStepsCard, FeatureSection)
 * drop their own gap below; every other direct child (an ad slot, a footer)
 * is spaced the same way. Put a bare Card inside a GuideSection, not here
 * (a bare Card keeps its own 12 pt margin below).
 *
 *   <SectionStack>
 *     <DailyStepsCard … />
 *     <GuideSection header={{ kind: 'market', title: … }}>…</GuideSection>
 *     <FeatureSection kind="valuation" title="估值" … />
 *   </SectionStack>
 */
export function SectionStack({ children, style, testID }: SectionStackProps) {
  return (
    <View style={[style, { gap: SECTION_GAP }]} testID={testID}>
      <SectionStackContext.Provider value>{children}</SectionStackContext.Provider>
    </View>
  );
}
