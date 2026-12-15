import { createContext } from 'react';
import type { CardRank } from './info-card-style';

/** Set by FlipCard around each side: the InfoCard there fills the side and leaves glow and spacing to the FlipCard. */
export const FlipFaceContext = createContext<{ face: 'front' | 'back'; rank: CardRank } | null>(null);
