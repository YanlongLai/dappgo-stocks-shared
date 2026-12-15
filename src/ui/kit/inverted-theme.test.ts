import { contrastRatio, mixColors } from './contrast';
import { backSurface, invertedTheme, risesInRed } from './inverted-theme';
import { KIT_PALETTES } from './palettes';
import type { DappGoApp, UITheme } from './theme';

const theme = (app: DappGoApp, isDark: boolean, palette: DappGoApp = app): UITheme => ({
  app, isDark, colors: KIT_PALETTES[palette][isDark ? 'dark' : 'light'], readingScale: 1.1, t: (k) => k, icon: () => null, glass: null,
});

describe('inverted theme (back of a FlipCard)', () => {
  for (const app of ['options', 'us', 'tw'] as const) {
    for (const isDark of [false, true]) {
      it(`${app} ${isDark ? 'dark' : 'light'}: flips the mode, keeps the market convention, reads at 4.5:1`, () => {
        const from = theme(app, isDark);
        const back = invertedTheme(from);
        expect(back.isDark).toBe(!isDark);
        expect(back.readingScale).toBe(from.readingScale);
        expect(risesInRed(back.colors)).toBe(app === 'tw');
        const { text, textMuted, textHeading, accent, positive, negative, card } = back.colors;
        for (const c of [text, textMuted, textHeading, accent, positive, negative]) expect(contrastRatio(c, card)!).toBeGreaterThanOrEqual(4.5);
        const s = backSurface(back.colors, back.isDark);
        for (const c of [textMuted, accent]) expect(contrastRatio(c, mixColors(s.from, s.tint, s.tintOpacity))!).toBeGreaterThanOrEqual(4.5);
        expect(s.tintOpacity).toBeGreaterThan(0.05);
      });
    }
  }

  it('keeps an accent the app switched to, readable on the back', () => {
    const indigo = KIT_PALETTES.options.light.accent;
    const t = theme('us', false);
    const back = invertedTheme({ ...t, colors: { ...t.colors, accent: indigo } }).colors;
    expect(back.accent).not.toBe(invertedTheme(t).colors.accent);
    const [r, , b] = [1, 3, 5].map((i) => parseInt(back.accent.slice(i, i + 2), 16));
    expect(b).toBeGreaterThan(r);
    expect(contrastRatio(back.accent, back.card)!).toBeGreaterThanOrEqual(4.5);
  });

  it('follows the colours in use, not the app name, and gives one object per theme', () => {
    expect(risesInRed(invertedTheme(theme('options', false, 'tw')).colors)).toBe(true);
    expect(risesInRed(invertedTheme(theme('tw', false, 'us')).colors)).toBe(false);
    const t = theme('us', false);
    expect(invertedTheme(t)).toBe(invertedTheme(t));
  });
});
