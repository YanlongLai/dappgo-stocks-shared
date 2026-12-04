import type { FavoritesLabels } from '../../ui/favorites/Favorites';
import type { FavoriteTone, FavoriteZone } from './model';

/** App translator with `{name}` interpolation (every DappGo app's `useT()`). */
export type FavoritesTranslate = (key: string, values?: Record<string, string>) => string;

export interface FavoritesFormatters {
  formatDate: (iso: string, options: Intl.DateTimeFormatOptions) => string;
  formatNumber: (value: number, digits: number) => string;
  formatPrice: (value: number) => string;
}

/** Engine tone → the verdict key whose app label names it. */
export const FAVORITE_TONE_VERDICT: Record<FavoriteTone, string> = {
  bullish: 'BUY', mildBullish: 'HOLD', neutral: 'WATCH', mildBearish: 'AVOID', bearish: 'SELL',
};

/**
 * The 我的最愛 strings from the app's own `favoritesRecord.*` keys, identical
 * in US, TW and Options. `zoneKey` maps a valuation zone to its short-label key.
 */
export function favoritesLabels(
  t: FavoritesTranslate,
  fmt: FavoritesFormatters,
  zoneKey: Readonly<Record<FavoriteZone, string>>,
): FavoritesLabels {
  const fill = (key: string, values: Record<string, string | number>) =>
    t(key, Object.fromEntries(Object.entries(values).map(([k, v]) => [k, String(v)])));
  const signed = (v: number) => `${v > 0 ? '+' : ''}${fmt.formatNumber(v, 1)}%`;
  const day = (iso: string) => fmt.formatDate(iso, { month: 'numeric', day: 'numeric' });
  const when = (iso: string | null) => (iso ? fmt.formatDate(iso, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
  const toneOf = (v: unknown) => (typeof v === 'string' && v in FAVORITE_TONE_VERDICT
    ? t(`verdict.${FAVORITE_TONE_VERDICT[v as FavoriteTone].toLowerCase()}`)
    : String(v ?? '—'));
  const zoneOf = (v: unknown) => (typeof v === 'string' && v in zoneKey ? t(zoneKey[v as FavoriteZone]) : String(v ?? '—'));
  return {
    sinceLastVisit: (at) => (at ? fill('favoritesRecord.since', { at: when(at) }) : t('favoritesRecord.today')),
    noChanges: (at) => fill('favoritesRecord.noChanges', { at: when(at) }),
    firstVisit: t('favoritesRecord.firstVisit'),
    event: (event, name) => {
      switch (event.kind) {
        case 'signal': return fill('favoritesRecord.event.signal', { name, from: toneOf(event.from), to: toneOf(event.to) });
        case 'valuation': return fill('favoritesRecord.event.valuation', { name, from: zoneOf(event.from), to: zoneOf(event.to) });
        case 'risk': return fill('favoritesRecord.event.risk', { name, to: t(`valuationList.risk.${String(event.to)}`) });
        case 'pcFlag': return fill('favoritesRecord.event.pcFlag', { name, to: t(`favoritesRecord.pcHeavy.${String(event.to)}`) });
        default: return fill('favoritesRecord.event.bigMove', { name });
      }
    },
    eventTag: (event) => (event.kind === 'bigMove' && typeof event.to === 'number' ? signed(event.to) : t(`favoritesRecord.tag.${event.kind}`)),
    sort: (sort) => t(`favoritesRecord.sort.${sort}`),
    added: (date) => fill('favoritesRecord.added', { date }),
    days: (n) => fill('favoritesRecord.days', { n }),
    sinceAdded: (pct) => fill('favoritesRecord.sinceAdded', { pct }),
    sinceAddedUnknown: t('favoritesRecord.sinceAddedUnknown'),
    tone: (tone) => toneOf(tone),
    zone: (zone) => zoneOf(zone),
    risk: (risk) => t(`valuationList.risk.${risk}`),
    pc: (ratio, heavy) => (heavy
      ? fill('favoritesRecord.pcHeavyRatio', { ratio, side: t(`favoritesRecord.pcHeavy.${heavy}`) })
      : fill('favoritesRecord.pc', { ratio })),
    news: (count) => fill('favoritesRecord.news', { n: count }),
    recentTitle: t('favoritesRecord.recentTitle'),
    addRecent: (symbol) => fill('favoritesRecord.addRecent', { symbol }),
    formatPct: signed,
    formatPrice: fmt.formatPrice,
    formatDate: day,
  };
}
