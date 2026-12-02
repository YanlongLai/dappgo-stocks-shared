import { createContext, useContext } from 'react';
import { useWindowDimensions, type ScaledSize } from 'react-native';
import { getResponsiveValues } from '../../mobile/utils/responsive-layout';

/**
 * The usable app pane (not the whole display behind a fold or camera).
 * Apps provide it once; kit components fall back to the window size.
 */
export const KitViewportContext = createContext<ScaledSize | null>(null);

export function useKitViewport(): ScaledSize {
  const window = useWindowDimensions();
  return useContext(KitViewportContext) ?? window;
}

export function useIsTablet(): boolean {
  const { width, height } = useKitViewport();
  return getResponsiveValues(width, height).isTablet;
}
