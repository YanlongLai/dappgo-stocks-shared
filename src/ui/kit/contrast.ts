/** Colour math for the kit: WCAG contrast, mixing and "same hue, but readable". Pure. */

type RGB = [number, number, number];

function parse(hex: string): RGB | null {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  return m ? ([0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) as RGB) : null;
}

function luminance(rgb: RGB): number {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Smallest contrast for body text (WCAG AA). */
export const TEXT_CONTRAST = 4.5;

/** WCAG contrast of two #rrggbb colours; null when either is in another format. */
export function contrastRatio(a: string, b: string): number | null {
  const x = parse(a);
  const y = parse(b);
  if (!x || !y) return null;
  const [lo, hi] = [luminance(x), luminance(y)].sort((p, q) => p - q);
  return (hi + 0.05) / (lo + 0.05);
}

/** `amount` (0..1) of `top` over `base`, as #rrggbb. Unknown formats give `base` back. */
export function mixColors(base: string, top: string, amount: number): string {
  const x = parse(base);
  const y = parse(top);
  if (!x || !y) return base;
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * amount).toString(16).padStart(2, '0')).join('')}`;
}

/** The colour at an opacity (#rrggbbaa). Unknown formats come back unchanged. */
export function withAlpha(color: string, opacity: number): string {
  if (!parse(color)) return color;
  return color + Math.round(Math.min(1, Math.max(0, opacity)) * 255).toString(16).padStart(2, '0');
}

/**
 * `color` as text on `surface`: unchanged when it already reads at 4.5:1,
 * otherwise moved toward black or white only as far as needed, so a rise
 * green stays green. Also the fill for a label drawn in the surface colour.
 */
export function readableInk(color: string, surface: string, minimum = TEXT_CONTRAST): string {
  const start = contrastRatio(color, surface);
  if (start == null || start >= minimum) return color;
  const toward = (contrastRatio('#ffffff', surface) ?? 0) > (contrastRatio('#000000', surface) ?? 0) ? '#ffffff' : '#000000';
  for (let step = 1; step < 20; step += 1) {
    const next = mixColors(color, toward, step / 20);
    if ((contrastRatio(next, surface) ?? 0) >= minimum) return next;
  }
  return toward;
}
