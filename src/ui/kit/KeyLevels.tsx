import React, { memo, useMemo, useState } from 'react';
import { Text, View, useWindowDimensions } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { DEFAULT_CARD_FORMAT, joinLine, messageText, type CardFormat, type CardText } from '../../mobile/i18n/card-text';
import { keyLevelMessage, keyLevelMove, type KeyLevelKind, type KeyLevelsModel } from '../../mobile/market/key-levels';
import { MarkedLine, usePartStyles, wellColor } from './card-parts';
import { readableInk } from './contrast';
import { SparkLine, sparkY } from './SparkLine';
import { createThemedStyles, scaleSize, useUITheme, type UITheme } from './theme';
import { useLargeText } from './useLargeText';
import { estimateTextWidth } from './zone-meter';

const HEIGHT = 104;
const DASH: Record<KeyLevelKind, string> = { high63: '6 4', ma50: '2 4' };

const useStyles = createThemedStyles((theme) => {
  const { colors, readingScale: r } = theme;
  return {
    well: { borderRadius: 12, padding: 10, backgroundColor: wellColor(theme) },
    head: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 8, marginBottom: 8 },
    headText: { fontSize: scaleSize(12, r), color: readableInk(colors.textMuted, wellColor(theme)) },
    now: { fontWeight: '700', color: colors.textHeading, fontVariant: ['tabular-nums'] },
    plot: { flexDirection: 'row', height: HEIGHT },
    price: { position: 'absolute', left: 6, right: 0, fontSize: scaleSize(12, r), fontWeight: '700', fontVariant: ['tabular-nums'] },
    name: { fontSize: scaleSize(14, r), fontWeight: '600', color: colors.textHeading },
    swatch: { width: scaleSize(20, r), height: scaleSize(20, r), justifyContent: 'center' },
    value: { fontSize: scaleSize(14, r), fontWeight: '700', color: colors.textHeading, fontVariant: ['tabular-nums'] },
    distance: { fontSize: scaleSize(12, r), color: colors.textMuted, fontVariant: ['tabular-nums'] },
    end: { textAlign: 'right' },
    summary: { marginTop: 8 },
  } as const;
});

/** Amber and grey: places on the chart, so neither the rise nor the fall colour. The dash differs too. */
function levelColor(kind: KeyLevelKind, theme: UITheme): string {
  return readableInk(kind === 'high63' ? '#c17a08' : theme.colors.textMuted, wellColor(theme));
}

/** Tops of the price labels: at their line, pushed apart when two lines are close, inside the plot. */
export function labelTops(lineYs: readonly number[], labelHeight: number, height: number): number[] {
  const tops = lineYs.map((y) => Math.min(Math.max(0, y - labelHeight / 2), height - labelHeight));
  for (let i = 1; i < tops.length; i += 1) tops[i] = Math.max(tops[i], tops[i - 1] + labelHeight);
  const over = tops.length ? tops[tops.length - 1] - (height - labelHeight) : 0;
  return over > 0 ? tops.map((t) => t - over) : tops;
}

export interface KeyLevelsProps {
  model: KeyLevelsModel;
  /** What the line is: "SPY". */
  symbol: string;
  text: CardText;
  format?: CardFormat;
  testID?: string;
}

/**
 * 「關鍵價位」: the recent line with the 63-day high and the 50-day average,
 * each with its distance from the price. Levels too far away are not in the
 * model (`keyLevels`). Made for the back of a ConclusionCard.
 */
export const KeyLevels = memo(function KeyLevels({ model, symbol, text, format = DEFAULT_CARD_FORMAT, testID = 'key-levels' }: KeyLevelsProps) {
  const theme = useUITheme();
  const s = useStyles(theme);
  const p = usePartStyles(theme);
  const large = useLargeText();
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const { line, levels, price, summary } = model;
  const domain = useMemo<readonly [number, number]>(() => {
    const all = [...line, ...levels.map((l) => l.value)];
    const [lo, hi] = [Math.min(...all), Math.max(...all)];
    const room = (hi - lo || Math.abs(hi) * 0.01) * 0.08;
    return [lo - room, hi + room];
  }, [line, levels]);
  const font = s.price.fontSize * fontScale;
  const labelWidth = levels.length ? Math.min(width * 0.4, Math.max(...levels.map((l) => estimateTextWidth(format.price(l.value), font))) + 8) : 0;
  const plotWidth = Math.max(0, width - labelWidth);
  const tops = labelTops(levels.map((l) => sparkY(l.value, HEIGHT, domain)), font * 1.3, HEIGHT);
  const days = text('keyLevels.days', { days: String(line.length) });

  return (
    <View testID={testID}>
      <View
        style={s.well} accessible accessibilityRole="image"
        accessibilityLabel={text('keyLevels.a11y', { symbol, days, price: format.price(price) })}
      >
        <View style={s.head}>
          <Text style={s.headText}>{joinLine([symbol, days])}</Text>
          <Text style={s.headText}>{text('keyLevels.now')} <Text style={s.now}>{format.price(price)}</Text></Text>
        </View>
        <View style={s.plot} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} testID={`${testID}-plot`}>
          {plotWidth > 0 ? (
            <>
              <View style={{ width: plotWidth }}>
                <SparkLine prices={line} color={theme.colors.accent} width={plotWidth} height={HEIGHT} strokeWidth={2.4} endpoint domain={domain} />
                <View style={{ position: 'absolute', top: 0, left: 0 }} pointerEvents="none">
                  <Svg width={plotWidth} height={HEIGHT}>
                    {levels.map((l) => {
                      const y = sparkY(l.value, HEIGHT, domain);
                      return <Line key={l.kind} testID={`${testID}-line-${l.kind}`} x1={0} x2={plotWidth} y1={y} y2={y} stroke={levelColor(l.kind, theme)} strokeWidth={1.5} strokeDasharray={DASH[l.kind]} />;
                    })}
                  </Svg>
                </View>
              </View>
              <View style={{ width: labelWidth }}>
                {levels.map((l, i) => (
                  <Text key={l.kind} numberOfLines={1} adjustsFontSizeToFit style={[s.price, { top: tops[i], color: levelColor(l.kind, theme) }]}>{format.price(l.value)}</Text>
                ))}
              </View>
            </>
          ) : null}
        </View>
      </View>

      {levels.map((l, i) => {
        const name = text(`keyLevels.name.${l.kind}`);
        const meaning = messageText(keyLevelMessage(l), text, format);
        const distance = messageText(keyLevelMove(l), text, format);
        return (
          <MarkedLine
            key={l.kind} divider={i > 0} testID={`${testID}-${l.kind}`}
            label={`${name}, ${format.price(l.value)}, ${distance}. ${meaning}`}
            mark={<View style={s.swatch}><Svg width="100%" height={3}><Line x1={0} x2="100%" y1={1.5} y2={1.5} stroke={levelColor(l.kind, theme)} strokeWidth={2.5} strokeDasharray={DASH[l.kind]} /></Svg></View>}
            right={(
              <View>
                <Text style={[s.value, !large && s.end]}>{format.price(l.value)}</Text>
                <Text style={[s.distance, !large && s.end]}>{distance}</Text>
              </View>
            )}
          >
            <Text style={s.name}>{name}</Text>
            <Text style={p.small}>{meaning}</Text>
          </MarkedLine>
        );
      })}
      {levels.length === 0 ? <Text style={[p.lead, s.summary]}>{text(model.none === 'short' ? 'keyLevels.short' : 'keyLevels.none')}</Text> : null}
      {summary ? <Text style={[p.lead, s.summary]}>{text(`keyLevels.summary.${summary}`)}</Text> : null}
    </View>
  );
});
