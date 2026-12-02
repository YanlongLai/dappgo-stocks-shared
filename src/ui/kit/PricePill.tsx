import React, { memo } from 'react';
import { Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { TILE_TYPE } from '../../tokens/tile-type';
import { createThemedStyles, fillTemplate, scaleSize, useUITheme } from './theme';
import { PRICE_A11Y_KEY, PRICE_MIN_WIDTH, priceColor, type PriceSize, type PriceVariant } from './styles';

export interface PricePillProps {
  value: string;
  /** income = green, loss = red, strike / neutral = heading colour. */
  variant?: PriceVariant;
  size?: PriceSize;
  /** column (default): fixed minimum width so prices in a table line up; inline: hugs the text. */
  layout?: 'column' | 'inline';
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  testID?: string;
}

const tabular: TextStyle = { fontVariant: ['tabular-nums'], letterSpacing: 0, textAlign: 'right' };

const usePriceStyles = createThemedStyles(({ colors, readingScale }) => ({
  box: { alignItems: 'center', justifyContent: 'center' },
  sm: { minWidth: PRICE_MIN_WIDTH.sm },
  md: { minWidth: PRICE_MIN_WIDTH.md },
  lg: { minWidth: PRICE_MIN_WIDTH.lg },
  t_sm: { ...tabular, fontSize: scaleSize(TILE_TYPE.sub.size, readingScale), fontWeight: '700' },
  t_md: { ...tabular, fontSize: scaleSize(TILE_TYPE.rowNumber.size, readingScale), fontWeight: TILE_TYPE.rowNumber.weight },
  t_lg: { ...tabular, fontSize: scaleSize(TILE_TYPE.value.size, readingScale), fontWeight: TILE_TYPE.value.weight, letterSpacing: -0.3 },
  c_income: { color: priceColor('income', colors) },
  c_loss: { color: priceColor('loss', colors) },
  c_strike: { color: priceColor('strike', colors) },
  c_neutral: { color: priceColor('neutral', colors) },
}) as const);

function PricePillImpl({ value, variant = 'neutral', size = 'md', layout = 'column', style, textStyle, testID }: PricePillProps) {
  const theme = useUITheme();
  const s = usePriceStyles(theme);
  return (
    <View
      testID={testID}
      style={[s.box, layout === 'column' && s[size], style]}
      accessible
      accessibilityRole="text"
      accessibilityLabel={fillTemplate(theme.t(PRICE_A11Y_KEY[variant]), value)}
    >
      <Text style={[s[`t_${size}`], s[`c_${variant}`], textStyle]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

/** A price in tabular digits, coloured by meaning, right-aligned. */
export const PricePill = memo(PricePillImpl);
