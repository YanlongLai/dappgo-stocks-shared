/**
 * Pure style and label logic for the UI kit. No React, no React Native:
 * everything here is a plain function of its inputs and runs in the node
 * test project, so the rules behind each component are tested cheaply.
 */
import type { UIColors } from './theme';
import { TILE_ROW_MIN_HEIGHT, TILE_TYPE } from '../../tokens/tile-type';

// ── Strings and scale ───────────────────────────────────────────────────────

export const UI_STRINGS_EN = {
  'chart.trend.a11y': "30-day closing trend from {from} to {to}, {alerts} price alert lines",
  'chart.trend.bigMove': "Biggest day",
  'chart.trend.high': "30-day high",
  'chart.trend.highShort': "H",
  'chart.trend.low': "30-day low",
  'chart.trend.lowShort': "L",
  'chart.trend.maLegend': "dashed = 20-day avg",
  'chart.trend.range': "{pct}% of range",
  'chart.trend.title': "30-day trend",
  'about.analyticsId': "Analytics ID: {id}",
  'about.analyticsIdCopy': "Copy",
  'about.analyticsIdCopied': "Copied",
  'settings.appUserId': "App User ID",
  'settings.appUserIdUnavailable': "Unavailable",
  'settings.appUserIdCopyHint': "Double-tap to copy",
  'settings.appUserIdCopiedTitle': "Copied",
  'settings.appUserIdCopied': "App User ID copied to the clipboard.",
  'aiSummary.collapse': "Fold AI summary",
  'aiSummary.hideFull': "Hide full text",
  'aiSummary.keyPoints': "Key points",
  'aiSummary.readTime': "about {n} min read",
  'aiSummary.ready': "Today's AI summary is ready",
  'aiSummary.reveal': "Reveal AI summary",
  'aiSummary.revealed': "Summary revealed",
  'aiSummary.rewardCancel': "Not now",
  'aiSummary.rewardMessage': "Watch an ad to open this AI summary. You can cancel and continue browsing.",
  'aiSummary.rewardWatch': "Watch ad",
  'aiSummary.showFull': "Read full text",
  'aiSummary.showSummary': "Show summary",
  'aiSummary.title': "AI summary",
  'aiSummary.unavailable': "AI summary is not available yet.",
  'aiSummary.watchAdToUnlock': "Watch ad to unlock",
  'a11y.priceIncome': '{value}, income',
  'a11y.priceLoss': '{value}, loss',
  'a11y.priceStrike': '{value}, strike price',
  'a11y.priceNeutral': '{value}',
  'a11y.metricPositive': 'up',
  'a11y.metricNegative': 'down',
  'brand.aiAutomation': 'AI Automation',
  'brand.dappgo': 'DappGo',
  'brand.poweredBy': 'Powered by',
  'common.back': 'Back',
  'common.close': 'Close',
  'common.delete': 'Delete',
  'adFree.close': 'Close',
  'adFree.done': 'Done',
  'adFree.pending': 'Purchase pending; ads will be removed after store confirmation',
  'adFree.priceLoading': 'Loading price…',
  'adFree.sdkUnavailable': 'The purchase service is unavailable on this device. Please try again later.',
  'adFree.successBody': 'Thank you! This app is now ad-free.',
  'adFree.successTitle': 'Ads removed',
  'adFree.removeAdsLink': 'Remove ads',
  'adFree.nudgeTitle': 'Tired of ads?',
  'adFree.nudgeBody': 'Pay once and they are gone for good.',
  'pro.settingsTitle': 'DappGo Pro',
  'pro.settingsActive': 'Subscribed. Manage or cancel it in your App Store or Google Play account.',
  'pro.settingsSubtitle': 'Monthly or annual subscription with a 1-week free trial. Unlocks the full valuation pages and removes all ads.',
  'valuationPro.locked.cta': 'See subscription options',
  'adNotice.upcoming': 'Ad coming up',
  'valuationPro.chart.a11y': 'Chart of the price against the model range over time',
  'valuationPro.chart.earnings': 'Earnings filing',
  'valuationPro.chart.price': 'Price',
  'valuationPro.chart.range': 'Model range',
  'valuationPro.chart.readout': 'Price {price} · range {low} – {high}',
  'valuationPro.gapVsMedian': '{value} vs model median',
  'valuationPro.zone.deepBelow': 'Well below model range',
  'valuationPro.zone.below': 'Below model range',
  'valuationPro.zone.within': 'Inside model range',
  'valuationPro.zone.above': 'Above model range',
  'valuationPro.zone.farAbove': 'Well above model range',
  'valuationPro.band.below': 'Low',
  'valuationPro.band.within': 'Fair',
  'valuationPro.band.above': 'High',
  'valuationPro.level.deepBelow': 'Very low',
  'valuationPro.level.below': 'Low',
  'valuationPro.level.within': 'Fair',
  'valuationPro.level.above': 'High',
  'valuationPro.level.farAbove': 'Very high',
  'common.loading': 'Loading…',
  'common.showExplanation': 'Show explanation',
} as const;
export type UIStringKey = keyof typeof UI_STRINGS_EN;

/** Round a scaled size to the nearest half point, matching US/TW reading scale. */
export function scaleSize(points: number, readingScale: number): number {
  return readingScale === 1 ? points : Math.round(points * readingScale * 2) / 2;
}

/** Fill `{value}` placeholders in a kit string. */
export function fillTemplate(template: string, value: string): string {
  return template.split('{value}').join(value);
}

/** Light palette used when a kit component renders outside a provider. */
export const LIGHT_FALLBACK_COLORS: UIColors = {
  background: '#f5f6fa',
  backgroundAlt: '#ffffff',
  card: '#ffffff',
  cardElevated: '#f0f2ff',
  surfaceCard: '#ffffff',
  text: '#2d3142',
  textMuted: '#6e7681',
  textHeading: '#1a1d2e',
  accent: '#4f5bd5',
  gold: '#d4970a',
  positive: '#00a551',
  negative: '#e03030',
  border: '#e4e6ee',
};

// ── Card ────────────────────────────────────────────────────────────────────

export type CardVariant = 'default' | 'elevated' | 'outlined' | 'highlight';
export type CardPadding = 'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl';
export type ShadowPlatform = 'ios' | 'android' | 'web';

export const CARD_RADIUS = 14;
export const CARD_GAP_BELOW = 12;

// ── Section rhythm (0.55.2) ─────────────────────────────────────────────────
// Every section is "icon + title, then the block", spaced the same everywhere:
//
//   [icon] Title                  ← SectionHeader
//          SECTION_HEADER_GAP (8)
//   ┌ block ┐
//          SECTION_BODY_GAP (12)  ← between blocks inside one section
//   ┌ block ┐
//          SECTION_GAP (24)       ← below the section, before the next header
//   [icon] Next title
//
// Header 8 and body 12 are what SectionHeader (marginBottom 8) and Card
// (marginBottom 12) produced before. Sections sit 24 apart, twice the gap
// between cards, so each section reads as its own unit (dashboards had
// 24–36 pt between sections from the apps' own margins). Build sections
// with GuideSection / SectionStack (or DailyStepsCard / FeatureSection, which
// are sections), never with ad-hoc margins.

/** Space between two sections (below one section's last block, above the next header). */
export const SECTION_GAP = 24;
/** Space from a section header to its first block. */
export const SECTION_HEADER_GAP = 8;
/** Space between blocks inside one section. */
export const SECTION_BODY_GAP = CARD_GAP_BELOW;
export const CARD_INNER_HIGHLIGHT = 'rgba(255,255,255,0.04)';
/** Opacity a pressable card drops to while pressed. */
export const CARD_PRESSED_OPACITY = 0.85;
/** Mount animation length; the kit keeps every animation at or under 200 ms. */
export const CARD_ENTER_MS = 200;

export const CARD_PADDING: Record<CardPadding, number> = {
  none: 0, xs: 4, sm: 8, md: 12, lg: 16, xl: 24,
};

export interface ShadowStyle {
  shadowColor?: string;
  shadowOffset?: { width: number; height: number };
  shadowOpacity?: number;
  shadowRadius?: number;
  elevation?: number;
}

/** Resting card shadow: soft depth, never harsh. */
export function cardShadow(isDark: boolean, platform: ShadowPlatform): ShadowStyle {
  if (platform === 'android') return { elevation: isDark ? 4 : 2 };
  return isDark
    ? { shadowColor: '#000000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 8 }
    : { shadowColor: '#000000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4 };
}

function elevatedShadow(isDark: boolean, platform: ShadowPlatform): ShadowStyle {
  if (platform === 'android') return { elevation: isDark ? 8 : 4 };
  return { shadowColor: '#000000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: isDark ? 0.2 : 0.08, shadowRadius: 14 };
}

/** Hairline border: the theme border at ~40% alpha in dark mode. */
export function hairlineColor(colors: Pick<UIColors, 'border'>, isDark: boolean): string {
  return isDark ? colors.border + '66' : colors.border;
}

export interface CardSurface extends ShadowStyle {
  backgroundColor: string;
  borderColor: string;
  borderWidth: number;
  borderTopColor?: string;
  borderTopWidth?: number;
}

/** Surface colours, border and shadow for one card variant. */
export function cardSurface(
  variant: CardVariant,
  colors: UIColors,
  isDark: boolean,
  platform: ShadowPlatform,
  hairline: number,
): CardSurface {
  const border = { borderColor: hairlineColor(colors, isDark), borderWidth: hairline };
  switch (variant) {
    case 'elevated':
      return { backgroundColor: isDark ? colors.cardElevated : colors.card, ...border, ...elevatedShadow(isDark, platform) };
    case 'outlined':
      return { backgroundColor: 'transparent', ...border };
    case 'highlight':
      // Top-edge gold accent; InsightCard owns the left edge for severity.
      return { backgroundColor: colors.card, ...border, borderTopColor: colors.gold, borderTopWidth: 3, ...cardShadow(isDark, platform) };
    case 'default':
    default:
      return { backgroundColor: colors.card, ...border, ...cardShadow(isDark, platform) };
  }
}

/** The 1px "lit from above" sheen: dark mode only, never on an outlined card. */
export function showsInnerHighlight(variant: CardVariant, isDark: boolean): boolean {
  return isDark && variant !== 'outlined';
}

// ── PricePill ───────────────────────────────────────────────────────────────

export type PriceVariant = 'income' | 'strike' | 'loss' | 'neutral';
export type PriceSize = 'sm' | 'md' | 'lg';

/** Minimum widths keep prices in one row the same width (fits 8 mono chars). */
export const PRICE_MIN_WIDTH: Record<PriceSize, number> = { sm: 60, md: 84, lg: 106 };

export function priceColor(variant: PriceVariant, colors: UIColors): string {
  if (variant === 'income') return colors.positive;
  if (variant === 'loss') return colors.negative;
  return colors.textHeading;
}

export const PRICE_A11Y_KEY = {
  income: 'a11y.priceIncome',
  loss: 'a11y.priceLoss',
  strike: 'a11y.priceStrike',
  neutral: 'a11y.priceNeutral',
} as const;

/** Variant for a price whose change sign decides the colour. */
export function priceVariantForChange(change: number | null | undefined): PriceVariant {
  if (change == null || !Number.isFinite(change) || change === 0) return 'neutral';
  return change > 0 ? 'income' : 'loss';
}

// ── SectionHeader ───────────────────────────────────────────────────────────

/** Strip a trailing count like "Favorites (4)" before comparing labels. */
export function stripCount(label: string): string {
  return label.replace(/\s*\([^)]*\)\s*$/, '').trim();
}

/** Hide the eyebrow when it would only repeat the title. */
export function eyebrowText(eyebrow: string | undefined, title: string): string | null {
  if (eyebrow == null || eyebrow.trim() === '') return null;
  if (stripCount(eyebrow).toLowerCase() === stripCount(title).toLowerCase()) return null;
  return eyebrow.toUpperCase();
}

// ── Chip ────────────────────────────────────────────────────────────────────

/** Chip colours: accent fill + white label when selected, quiet outline otherwise. */
export function chipColors(selected: boolean, colors: UIColors): { background: string; border: string; label: string } {
  return selected
    ? { background: colors.accent, border: colors.accent, label: '#ffffff' }
    : { background: colors.backgroundAlt, border: colors.border, label: colors.textMuted };
}

// ── MetricCard / MetricGrid ─────────────────────────────────────────────────

export type MetricTone = 'positive' | 'negative' | 'neutral' | 'accent';
export type MetricSize = 'sm' | 'md';
export const METRIC_RADIUS = 10;
export const METRIC_MIN_WIDTH = 116;
export const METRIC_GAP = 12;

export function metricToneColor(tone: MetricTone, colors: UIColors): string {
  if (tone === 'positive') return colors.positive;
  if (tone === 'negative') return colors.negative;
  if (tone === 'accent') return colors.gold;
  return colors.textHeading;
}

export function metricValueSize(size: MetricSize, isTablet: boolean): number {
  const base = size === 'sm' ? 15 : 18;
  return isTablet ? base * 1.25 : base;
}

/** One spoken sentence: "Win rate: up 62%". Colour is never the only signal. */
export function metricA11yLabel(label: string, value: string, direction: string): string {
  return `${label}: ${direction ? direction + ' ' : ''}${value}`;
}

/** How many metric columns fit, never fewer than one, never more than asked. */
export function metricColumns(requested: 2 | 3 | 4, availableWidth: number, fontScale: number): number {
  const minimum = METRIC_MIN_WIDTH * Math.max(1, fontScale);
  return Math.max(1, Math.min(requested, Math.floor((availableWidth + METRIC_GAP) / (minimum + METRIC_GAP))));
}

export function metricColumnWidth(columns: number): `${number}%` {
  return columns >= 4 ? '23%' : columns === 3 ? '31%' : columns === 2 ? '48%' : '100%';
}

// ── SuggestedPicks ──────────────────────────────────────────────────────────

export type SuggestionTone = 'positive' | 'negative' | 'accent' | 'neutral';

/** Picks not yet in the user's list, in display order. */
export function suggestionsToAdd<T extends { id: string }>(items: readonly T[], addedIds: ReadonlySet<string>): T[] {
  return items.filter((item) => !addedIds.has(item.id));
}

// ── Skeleton ────────────────────────────────────────────────────────────────

export type SkeletonTone = 'base' | 'surface';

/** One sweep across the placeholder; the reduce-motion pulse is slower and still. */
export const SKELETON_SHEEN_MS = 1400;
export const SKELETON_PULSE_MS = 900;
export const SKELETON_ENTER_MS = 220;
export const SKELETON_PULSE_RANGE = [0.45, 0.85] as const;

/**
 * Placeholder fill and sweep tint. The sweep uses the app's `gold` key, which is
 * Options gold and the US / TW accent, so each app shimmers in its own colour.
 */
export function skeletonColors(colors: UIColors, isDark: boolean, tone: SkeletonTone = 'base') {
  return {
    fill: tone === 'surface' ? colors.surfaceCard : isDark ? colors.border : colors.cardElevated,
    sheen: colors.gold,
    sheenOpacity: isDark ? 0.12 : 0.18,
  };
}

// ── Quiet notes (disclaimer, stale data) ────────────────────────────────────

export type StaleTone = 'amber' | 'red';

/**
 * Age dot for stale data. Fixed amber / red, not the theme's up / down colours:
 * TW uses red for "up", so the age warning cannot borrow it.
 */
export function staleDotColor(tone: StaleTone, isDark: boolean): string {
  if (tone === 'amber') return isDark ? '#f59e0b' : '#d97706';
  return isDark ? '#f87171' : '#dc2626';
}

// ── Round icon buttons ──────────────────────────────────────────────────────

/** `surface`: hairline circle (back). `tonal`: soft grey circle (close). `accent`: filled brand circle. */
export type IconButtonVariant = 'surface' | 'tonal' | 'accent';

/** 44 pt: Apple's minimum touch target, used for every round icon button. */
export const ICON_BUTTON_SIZE = 44;

export function iconButtonColors(colors: UIColors, isDark: boolean, variant: IconButtonVariant) {
  if (variant === 'accent') return { fill: colors.accent, border: null, icon: '#ffffff' };
  if (variant === 'tonal') {
    // Same values as the Pro paywall close button in all three apps.
    return { fill: isDark ? '#2A2F37' : '#EEF0F3', border: null, icon: isDark ? '#CBD5E1' : '#4B5563' };
  }
  return { fill: colors.surfaceCard, border: colors.border, icon: colors.textHeading };
}

// ── Status notices (offline, partial data) and toasts ───────────────────────

/** negative = offline, warning = partial data, positive = done. */
export type NoticeTone = 'negative' | 'warning' | 'positive';

export const TOAST_FADE_IN_MS = 200;
export const TOAST_HOLD_MS = 1500;
export const TOAST_FADE_OUT_MS = 300;

const NOTICE_HUE: Record<NoticeTone, { light: string; dark: string }> = {
  // Red and amber match the stale-data dots, so every "data state" mark reads the same.
  negative: { light: '#dc2626', dark: '#f87171' },
  warning: { light: '#d97706', dark: '#f59e0b' },
  positive: { light: '#059669', dark: '#34d399' },
};

/** Soft tint behind the notice, its icon colour, and its text colours. Text stays the heading colour for contrast. */
export function noticeColors(
  tone: NoticeTone,
  colors: Pick<UIColors, 'textHeading' | 'textMuted'>,
  isDark: boolean,
): { tint: string; icon: string; title: string; hint: string } {
  const hue = isDark ? NOTICE_HUE[tone].dark : NOTICE_HUE[tone].light;
  return { tint: `${hue}${isDark ? '29' : '1A'}`, icon: hue, title: colors.textHeading, hint: colors.textMuted };
}

// ── App modal ───────────────────────────────────────────────────────────────

export type ModalTone = 'info' | 'success' | 'warning' | 'error';
export type ModalActionVariant = 'primary' | 'secondary' | 'destructive' | 'success';

/** Softer destructive surface, shared with swipe-to-delete. */
export const DESTRUCTIVE_FILL = '#c94b55';
export const MODAL_MAX_WIDTH = 420;

/** Black or white, whichever reads better on a #rrggbb fill (WCAG relative luminance). */
export function readableOn(hex: string): '#ffffff' | '#111827' {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return '#ffffff';
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(m[1].slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Contrast with white is (1.05)/(lum+0.05); with near-black (#111827, lum≈0.0116) is (lum+0.05)/0.0616.
  return 1.05 / (lum + 0.05) >= (lum + 0.05) / 0.0616 ? '#ffffff' : '#111827';
}

/** Icon colour for a modal's tone. Warning is amber (not red), matching NoticeBar. */
export function modalToneColor(tone: ModalTone, colors: Pick<UIColors, 'textMuted' | 'textHeading'>, isDark: boolean): string {
  if (tone === 'info') return colors.textMuted;
  const map = { error: 'negative', warning: 'warning', success: 'positive' } as const;
  return noticeColors(map[tone], colors, isDark).icon;
}

/** Fill, border and label colour of a modal action button. */
export function modalActionColors(
  variant: ModalActionVariant,
  colors: Pick<UIColors, 'accent' | 'positive' | 'border' | 'text'>,
): { fill: string; border: string; label: string } {
  switch (variant) {
    case 'destructive': return { fill: DESTRUCTIVE_FILL, border: DESTRUCTIVE_FILL, label: readableOn(DESTRUCTIVE_FILL) };
    case 'success': return { fill: colors.positive, border: colors.positive, label: readableOn(colors.positive) };
    case 'secondary': return { fill: 'transparent', border: colors.border, label: colors.text };
    default: return { fill: colors.accent, border: colors.accent, label: readableOn(colors.accent) };
  }
}

// ── Tiles ───────────────────────────────────────────────────────────────────

export const TILE_GAP = 8;
export const TILE_RADIUS = 16;

type FontWeight = '400' | '500' | '600' | '700';
interface TileTextStyle { fontSize: number; fontWeight: FontWeight; letterSpacing?: number; fontVariant?: Array<'tabular-nums'> }
export interface TileText {
  label: TileTextStyle; value: TileTextStyle; hero: TileTextStyle; sub: TileTextStyle;
  rowTitle: TileTextStyle; rowMeta: TileTextStyle; rowNumber: TileTextStyle;
}

/**
 * Text styles for every tile surface from the shared TILE_TYPE scale, at the
 * app's reading scale. Plain objects, so apps can also spread them into
 * module-level StyleSheets.
 */
export function tileTextStyles(readingScale: number): TileText {
  const s = (n: number) => scaleSize(n, readingScale);
  const w = (n: string) => n as FontWeight;
  const num = { fontVariant: ['tabular-nums' as const] };
  return {
    label: { fontSize: s(TILE_TYPE.label.size), fontWeight: w(TILE_TYPE.label.weight), letterSpacing: 0.2 },
    value: { fontSize: s(TILE_TYPE.value.size), fontWeight: w(TILE_TYPE.value.weight), letterSpacing: -0.3, ...num },
    hero: { fontSize: s(TILE_TYPE.hero.size), fontWeight: w(TILE_TYPE.hero.weight), letterSpacing: -0.5, ...num },
    sub: { fontSize: s(TILE_TYPE.sub.size), fontWeight: w(TILE_TYPE.sub.weight), ...num },
    rowTitle: { fontSize: s(TILE_TYPE.rowTitle.size), fontWeight: w(TILE_TYPE.rowTitle.weight) },
    rowMeta: { fontSize: s(TILE_TYPE.rowMeta.size), fontWeight: w(TILE_TYPE.rowMeta.weight) },
    rowNumber: { fontSize: s(TILE_TYPE.rowNumber.size), fontWeight: w(TILE_TYPE.rowNumber.weight), ...num },
  };
}

/** Minimum list-row height at the app's reading scale. */
export function tileRowHeight(readingScale: number): number {
  return scaleSize(TILE_ROW_MIN_HEIGHT, readingScale);
}
