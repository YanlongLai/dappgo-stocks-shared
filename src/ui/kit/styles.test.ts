import { KIT_PALETTES, UI_COLOR_KEYS } from './palettes';
import {
  CARD_PADDING,
  chipColors,
  metricA11yLabel,
  metricColumns,
  metricToneColor,
  metricValueSize,
  cardShadow,
  cardSurface,
  eyebrowText,
  hairlineColor,
  skeletonColors,
  staleDotColor,
  iconButtonColors,
  priceColor,
  priceVariantForChange,
  fillTemplate,
  LIGHT_FALLBACK_COLORS,
  scaleSize,
  showsInnerHighlight,
  suggestionsToAdd,
} from './styles';

const colors = LIGHT_FALLBACK_COLORS;

describe('card surface', () => {
  it('outlined cards have no fill and no shadow', () => {
    const s = cardSurface('outlined', colors, false, 'ios', 0.5);
    expect(s.backgroundColor).toBe('transparent');
    expect(s.shadowOpacity).toBeUndefined();
  });

  it('highlight cards carry the gold top edge', () => {
    const s = cardSurface('highlight', colors, false, 'ios', 0.5);
    expect(s).toMatchObject({ borderTopColor: colors.gold, borderTopWidth: 3 });
  });

  it('elevated cards lift to the elevated surface only in dark mode', () => {
    expect(cardSurface('elevated', colors, true, 'ios', 0.5).backgroundColor).toBe(colors.cardElevated);
    expect(cardSurface('elevated', colors, false, 'ios', 0.5).backgroundColor).toBe(colors.card);
  });

  it('android uses elevation, iOS uses a soft shadow', () => {
    expect(cardShadow(true, 'android')).toEqual({ elevation: 4 });
    expect(cardShadow(false, 'ios').shadowOpacity).toBeLessThanOrEqual(0.08);
  });

  it('dark hairlines are the border colour at 40% alpha', () => {
    expect(hairlineColor({ border: '#2a3038' }, true)).toBe('#2a303866');
    expect(hairlineColor({ border: '#e4e6ee' }, false)).toBe('#e4e6ee');
  });

  it('the inner sheen shows only on filled dark cards', () => {
    expect(showsInnerHighlight('default', true)).toBe(true);
    expect(showsInnerHighlight('outlined', true)).toBe(false);
    expect(showsInnerHighlight('default', false)).toBe(false);
  });

  it('padding steps stay on the 4-point grid', () => {
    for (const v of Object.values(CARD_PADDING)) expect(v % 4).toBe(0);
  });
});

describe('price colour', () => {
  it.each([
    ['income', colors.positive],
    ['loss', colors.negative],
    ['strike', colors.textHeading],
    ['neutral', colors.textHeading],
  ] as const)('%s → %s', (variant, expected) => {
    expect(priceColor(variant, colors)).toBe(expected);
  });

  it.each([
    [1.2, 'income'],
    [-0.4, 'loss'],
    [0, 'neutral'],
    [null, 'neutral'],
    [Number.NaN, 'neutral'],
  ] as const)('change %p → %s', (change, expected) => {
    expect(priceVariantForChange(change)).toBe(expected);
  });
});

describe('section eyebrow', () => {
  it('upper-cases a distinct eyebrow', () => {
    expect(eyebrowText('Market', 'Signals')).toBe('MARKET');
  });

  it('hides an eyebrow that repeats the title, ignoring a count suffix', () => {
    expect(eyebrowText('Favorites', 'Favorites (4)')).toBeNull();
    expect(eyebrowText('', 'Signals')).toBeNull();
    expect(eyebrowText(undefined, 'Signals')).toBeNull();
  });
});

describe('theme helpers', () => {
  it('reading scale rounds to half points and leaves Options unscaled', () => {
    expect(scaleSize(15, 1)).toBe(15);
    expect(scaleSize(15, 1.1)).toBe(16.5);
    expect(scaleSize(13, 1.1)).toBe(14.5);
  });

  it('fills every {value} placeholder', () => {
    expect(fillTemplate('{value}, income', '$12')).toBe('$12, income');
  });
});

describe('chip colours', () => {
  it('selected chips fill with the accent and use a white label', () => {
    expect(chipColors(true, colors)).toEqual({ background: colors.accent, border: colors.accent, label: '#ffffff' });
    expect(chipColors(false, colors).label).toBe(colors.textMuted);
  });
});

describe('metric helpers', () => {
  it('maps tones to palette colours', () => {
    expect(metricToneColor('positive', colors)).toBe(colors.positive);
    expect(metricToneColor('accent', colors)).toBe(colors.gold);
    expect(metricToneColor('neutral', colors)).toBe(colors.textHeading);
  });

  it('sizes values up a step on tablets', () => {
    expect(metricValueSize('md', false)).toBe(18);
    expect(metricValueSize('sm', true)).toBe(18.75);
  });

  it('reads direction before the value', () => {
    expect(metricA11yLabel('Win rate', '62%', 'up')).toBe('Win rate: up 62%');
    expect(metricA11yLabel('IV', '42%', '')).toBe('IV: 42%');
  });

  it.each([
    [2, 390, 1, 2],
    [4, 390, 1, 3],
    [4, 1024, 1, 4],
    [2, 390, 2, 1],
    [3, 100, 1, 1],
  ] as const)('%d columns asked in %d pt at text scale %d → %d', (asked, width, scale, expected) => {
    expect(metricColumns(asked, width, scale)).toBe(expected);
  });
});

describe('palettes', () => {
  it('every app palette has the same keys in light and dark', () => {
    for (const app of Object.values(KIT_PALETTES)) {
      expect(Object.keys(app.dark).sort()).toEqual([...UI_COLOR_KEYS].sort());
      expect(Object.keys(app.light).sort()).toEqual([...UI_COLOR_KEYS].sort());
    }
  });

  it('TW shows up in red and down in green', () => {
    expect(KIT_PALETTES.tw.light.positive).toBe('#d1242f');
    expect(KIT_PALETTES.us.light.positive).toBe('#1a7f37');
  });
});

describe('suggestions', () => {
  it('keeps order and skips picks already added', () => {
    const items = [{ id: 'A' }, { id: 'B' }, { id: 'C' }];
    expect(suggestionsToAdd(items, new Set(['B']))).toEqual([{ id: 'A' }, { id: 'C' }]);
  });
});

describe('skeletonColors', () => {
  const c = KIT_PALETTES;
  it('sweeps in each app colour over a neutral fill', () => {
    expect(skeletonColors(c.options.light, false)).toEqual({ fill: c.options.light.cardElevated, sheen: '#d4970a', sheenOpacity: 0.18 });
    expect(skeletonColors(c.us.dark, true)).toEqual({ fill: c.us.dark.border, sheen: c.us.dark.accent, sheenOpacity: 0.12 });
    expect(skeletonColors(c.tw.light, false).sheen).toBe(c.tw.light.accent);
  });
  it('surface tone fills like a whole card', () => {
    expect(skeletonColors(c.us.light, false, 'surface').fill).toBe(c.us.light.surfaceCard);
  });
});

describe('staleDotColor', () => {
  it('is amber or red in both themes and never a theme up/down colour', () => {
    const tones = ['amber', 'red'] as const;
    const colors = tones.flatMap((t) => [staleDotColor(t, false), staleDotColor(t, true)]);
    expect(new Set(colors).size).toBe(4);
    expect(colors).not.toContain(KIT_PALETTES.tw.light.positive);
  });
});

describe('iconButtonColors', () => {
  it('close buttons match the paywall close in both themes; back uses the card surface', () => {
    const light = KIT_PALETTES.us.light;
    expect(iconButtonColors(light, false, 'tonal')).toEqual({ fill: '#EEF0F3', border: null, icon: '#4B5563' });
    expect(iconButtonColors(KIT_PALETTES.us.dark, true, 'tonal')).toEqual({ fill: '#2A2F37', border: null, icon: '#CBD5E1' });
    expect(iconButtonColors(light, false, 'surface')).toEqual({ fill: light.surfaceCard, border: light.border, icon: light.textHeading });
    expect(iconButtonColors(light, false, 'accent').fill).toBe(light.accent);
  });
});

describe('tile text', () => {
  const { tileTextStyles, tileRowHeight } = jest.requireActual('./styles') as typeof import('./styles');
  it('uses the TILE_TYPE scale, scaled by the reading scale', () => {
    expect(tileTextStyles(1)).toMatchObject({ label: { fontSize: 11, fontWeight: '600' }, value: { fontSize: 20, fontWeight: '700' }, rowTitle: { fontSize: 15 } });
    expect(tileTextStyles(1.1).value.fontSize).toBe(22);
    expect(tileTextStyles(1.1).label.fontSize).toBe(12);
    expect(tileTextStyles(1).value.fontVariant).toEqual(['tabular-nums']);
    expect(tileRowHeight(1)).toBe(56);
    expect(tileRowHeight(1.1)).toBe(61.5);
  });
});
