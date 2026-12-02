import {
  CARD_PADDING,
  cardShadow,
  cardSurface,
  eyebrowText,
  hairlineColor,
  priceColor,
  priceVariantForChange,
  fillTemplate,
  LIGHT_FALLBACK_COLORS,
  scaleSize,
  showsInnerHighlight,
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
