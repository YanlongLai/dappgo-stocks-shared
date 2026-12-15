/**
 * Valuation colours and wording (2.0.8). Never red / green: those mean price
 * up / down (and are swapped in TW). 偏低 = blue, 合理 = neutral grey,
 * 偏高 = orange. Lists and badges use the three canonical labels; only the
 * distribution map uses the five levels.
 */
import type { ValuationZone } from './valuation-v2';

/** The three canonical places of a price against its range. */
export type ValuationBand = 'below' | 'within' | 'above';
export const VALUATION_BANDS: readonly ValuationBand[] = ['below', 'within', 'above'];

export const VALUATION_BAND_COLORS: Readonly<Record<'light' | 'dark', Readonly<Record<ValuationBand, string>>>> = {
  // Light values read as text on white at 4.5:1 or more.
  light: { below: '#2563EB', within: '#6B7280', above: '#C2410C' },
  dark: { below: '#60A5FA', within: '#9CA3AF', above: '#FB923C' },
};

/**
 * Bar colours of the 2.1.0 `ZoneMeter` (teal / slate blue / amber), the same in
 * light and dark. Fills only: too light for text, which the meter darkens or
 * lightens to 4.5:1 against its card.
 */
export const VALUATION_METER_COLORS: Readonly<Record<ValuationBand, string>> = {
  below: '#0E9F9A', within: '#6F7FBF', above: '#D1890B',
};

/** The five zones folded into three. */
export function zoneBand(zone: ValuationZone): ValuationBand {
  if (zone === 'deep_below' || zone === 'below') return 'below';
  if (zone === 'above' || zone === 'far_above') return 'above';
  return 'within';
}

/** Where a price sits against a range, by value. */
export function priceBand(price: number, low: number, high: number): ValuationBand {
  if (price < low) return 'below';
  if (price > high) return 'above';
  return 'within';
}

/** Middle of a band on the 2.1.0 meter (three equal parts), for a place known only as a word. */
export function meterPositionOfBand(band: ValuationBand): number {
  return band === 'below' ? 1 / 6 : band === 'above' ? 5 / 6 : 1 / 2;
}

export function valuationBandColor(band: ValuationBand, isDark: boolean): string {
  return VALUATION_BAND_COLORS[isDark ? 'dark' : 'light'][band];
}

/** Colour of a zone; a missing zone is the neutral grey. */
export function valuationZoneColor(zone: ValuationZone | null | undefined, isDark: boolean): string {
  return valuationBandColor(zone ? zoneBand(zone) : 'within', isDark);
}

/** Soft fill of a band (bars, badges): the colour at ~16% (light) / 24% (dark). */
export function valuationBandTint(band: ValuationBand, isDark: boolean): string {
  return valuationBandColor(band, isDark) + (isDark ? '3D' : '29');
}

/** i18n key of the canonical label: 偏低 / 合理 / 偏高. */
export const BAND_LABEL_KEY: Readonly<Record<ValuationBand, string>> = {
  below: 'valuationPro.band.below',
  within: 'valuationPro.band.within',
  above: 'valuationPro.band.above',
};

/** i18n key of the five-level map label: 明顯偏低 / 偏低 / 合理 / 偏高 / 明顯偏高. */
export const ZONE_LEVEL_KEY: Readonly<Record<ValuationZone, string>> = {
  deep_below: 'valuationPro.level.deepBelow',
  below: 'valuationPro.level.below',
  within: 'valuationPro.level.within',
  above: 'valuationPro.level.above',
  far_above: 'valuationPro.level.farAbove',
};

/** Everything a zone needs on screen: band, canonical label key, five-level key. */
export function zoneWording(zone: ValuationZone): { band: ValuationBand; labelKey: string; levelKey: string } {
  const band = zoneBand(zone);
  return { band, labelKey: BAND_LABEL_KEY[band], levelKey: ZONE_LEVEL_KEY[zone] };
}

/**
 * Marker position on a range bar, 0..1. The bar shows the range in its
 * middle 60% (low at 0.2, high at 0.8) with a third of the range's width of
 * room on each side; prices further out stop at the ends. Null for an
 * unusable range.
 */
export function rangePosition(value: number, low: number, high: number): number | null {
  if (![value, low, high].every(Number.isFinite) || !(high > low)) return null;
  const pad = (high - low) / 3;
  const t = (value - (low - pad)) / (high - low + 2 * pad);
  return Math.min(1, Math.max(0, t));
}

/** Where the range ends sit on the bar. */
export const RANGE_BAR_LOW_AT = 0.2;
export const RANGE_BAR_HIGH_AT = 0.8;
