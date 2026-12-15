import { contrastRatio } from './contrast';
import { invertedTheme } from './inverted-theme';
import { pulseColors, trendColors } from './market-pulse-style';
import { KIT_PALETTES } from './palettes';
import type { DappGoApp, UITheme } from './theme';

const themes = (Object.keys(KIT_PALETTES) as DappGoApp[]).flatMap((app) => [false, true].flatMap((isDark): [string, UITheme][] => {
  const front: UITheme = { app, isDark, colors: KIT_PALETTES[app][isDark ? 'dark' : 'light'], readingScale: 1, t: String, icon: () => null, glass: null };
  const name = `${app} ${isDark ? 'dark' : 'light'}`;
  return [[`${name} front`, front], [`${name} back`, invertedTheme(front)]];
}));

describe.each(themes)('market pulse colours: %s', (_, { colors, isDark }) => {
  it('reads at 4.5:1 on tiles, cells and segments', () => {
    const c = pulseColors(colors, isDark);
    for (const ink of [c.text, c.muted, c.accent, c.positive, c.negative]) expect(contrastRatio(ink, c.well)!).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(c.onAccent, c.accent)!).toBeGreaterThanOrEqual(4.5);
  });

  it('reads at 4.5:1 in the chart, with two different lines that are no rise / fall colour', () => {
    const c = trendColors(colors);
    for (const ink of [c.line, c.second, c.warn, c.text, c.muted]) expect(contrastRatio(ink, colors.card)!).toBeGreaterThanOrEqual(4.5);
    expect(c.second).not.toBe(c.line);
    for (const ink of [c.line, c.second, c.warn]) expect([colors.positive, colors.negative]).not.toContain(ink);
  });
});
