import { useWindowDimensions } from 'react-native';
import { VALUE_STACK_FONT_SCALE } from '../../mobile/settings/settings-order';
import { useUITheme } from './theme';

/** The stock apps' reading scale, where the settings page switches at VALUE_STACK_FONT_SCALE. */
const BASE_READING_SCALE = 1.1;

/** True when text is so large that a value should sit under its label instead of beside it. */
export function useLargeText(): boolean {
  const { fontScale } = useWindowDimensions();
  const { readingScale } = useUITheme();
  return fontScale * readingScale >= VALUE_STACK_FONT_SCALE * BASE_READING_SCALE - 0.001;
}
