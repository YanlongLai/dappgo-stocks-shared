/**
 * One icon per kind of section, shared by every DappGo app.
 *
 * Apps name what a section is (`kind="signals"`), never an icon file, so the
 * same idea has the same icon in US, TW and Options, and swapping the icon
 * set is a change to this table only. Names are Ionicons (the apps' icon
 * renderer). Add a kind here before using a new one.
 */
export const SECTION_ICONS = {
  // markets and overviews
  market: 'speedometer-outline',
  marketDirection: 'compass-outline',
  overview: 'stats-chart-outline',
  quotes: 'pulse-outline',
  breadth: 'bar-chart-outline',
  sectors: 'grid-outline',
  heat: 'flame-outline',
  movers: 'flash-outline',
  // the user's own things
  myStocks: 'star-outline',
  alerts: 'notifications-outline',
  /** 「今天 3 步」: today's short reading list. */
  today: 'checkmark-done-outline',
  // signals and research
  signals: 'radio-outline',
  conditions: 'checkbox-outline',
  chart: 'trending-up-outline',
  indicators: 'analytics-outline',
  levels: 'git-commit-outline',
  patterns: 'shapes-outline',
  valuation: 'scale-outline',
  fundamentals: 'business-outline',
  earnings: 'cash-outline',
  revenue: 'wallet-outline',
  institutions: 'people-outline',
  ownership: 'pie-chart-outline',
  buyback: 'repeat-outline',
  // options
  options: 'layers-outline',
  strategies: 'locate-outline',
  flow: 'swap-vertical-outline',
  // reading
  ai: 'sparkles-outline',
  report: 'document-text-outline',
  news: 'newspaper-outline',
  filings: 'folder-open-outline',
  events: 'calendar-outline',
  list: 'list-outline',
  settings: 'options-outline',
} as const;

export type SectionKind = keyof typeof SECTION_ICONS;

export const SECTION_KINDS = Object.keys(SECTION_ICONS) as SectionKind[];

/** The icon for a kind of section. */
export function sectionIcon(kind: SectionKind): string {
  return SECTION_ICONS[kind];
}
