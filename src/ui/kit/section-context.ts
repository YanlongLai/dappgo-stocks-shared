import { createContext, useContext } from 'react';
import { CARD_GAP_BELOW } from './styles';

/**
 * True inside a `GuideSection` body. A kit card there drops its own bottom
 * margin (the body spaces its children with `gap`, and the gap below the
 * section sits outside the measured block), so a tour frames the section
 * from the header to the last card's bottom edge, never the space below.
 */
export const SectionBodyContext = createContext(false);

/** Bottom margin a kit card applies: CARD_GAP_BELOW, or 0 inside a GuideSection body. */
export function useCardGapBelow(): number {
  return useContext(SectionBodyContext) ? 0 : CARD_GAP_BELOW;
}
