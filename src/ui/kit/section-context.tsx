import React, { createContext, useContext, type ReactNode } from 'react';
import { CARD_GAP_BELOW } from './styles';

/**
 * True inside a `GuideSection` body. A kit card there drops its own bottom
 * margin (the body spaces its children with `gap`, and the gap below the
 * section sits outside the measured block), so a tour frames the section
 * from the header to the last card's bottom edge, never the space below.
 */
export const SectionBodyContext = createContext(false);

/**
 * True directly inside a `SectionStack`: the stack spaces its sections with
 * `gap: SECTION_GAP`, so a section there drops its own gap below (unless the
 * app passes `gapBelow` explicitly).
 */
export const SectionStackContext = createContext(false);

/**
 * Restores normal card margins for a subtree of a GuideSection body, e.g. a
 * list wrapper holding several cards:
 *
 *   <GuideSection …>
 *     <SectionBodyReset><View>{rows.map((r) => <Card key={r.id}>…</Card>)}</View></SectionBodyReset>
 *   </GuideSection>
 *
 * The cards keep their 12 pt gap again (the last one's margin is then inside
 * the frame). Alternatively give the wrapper `gap: 12` and keep the cards flush.
 */
export function SectionBodyReset({ children }: { children: ReactNode }) {
  return <SectionBodyContext.Provider value={false}>{children}</SectionBodyContext.Provider>;
}

/** Bottom margin a kit card applies: CARD_GAP_BELOW, or 0 inside a GuideSection body. */
export function useCardGapBelow(): number {
  return useContext(SectionBodyContext) ? 0 : CARD_GAP_BELOW;
}
