import { useCallback, useMemo, useState } from 'react';
import {
  addChip, chipKey, chipLabel, effectiveFilter, emptyFilter, favoriteCount, filterItems, removeChip, segmentCounts, sortItems, suggestChips, toggleSegment,
  type FilterChip, type ListConfig, type ListFilter, type ListItem, type SortKey,
} from '../../mobile/list-filter/model';

/**
 * One list's filter state, shared by the distribution bar and the smart
 * search bar (plan §3.3). Everything the UI counts comes from filterItems.
 */
export function useListFilter(items: readonly ListItem[], cfg: ListConfig, opts: {
  initial?: ListFilter | null;
  defaultSort: SortKey;
  /** Personalization: higher ranks first in suggestions. */
  rankChip?: (chip: FilterChip) => number;
  /** Personalization: called when a chip or segment is applied. */
  onUse?: (key: string) => void;
}) {
  const [filter, setFilter] = useState<ListFilter>(() => opts.initial ?? emptyFilter(opts.defaultSort));
  const favorites = useMemo(() => favoriteCount(items), [items]);
  // `filter` is what the user chose (and what gets remembered); `applied` is
  // what the list shows: 「自選」 with an empty watchlist shows everything.
  const { filter: applied, fallback: favoritesFallback } = useMemo(() => effectiveFilter(filter, favorites), [filter, favorites]);
  const results = useMemo(() => sortItems(filterItems(items, applied, cfg), applied.sort, cfg), [items, applied, cfg]);
  const segments = useMemo(() => segmentCounts(items, applied, cfg), [items, applied, cfg]);
  const suggestions = useMemo(
    () => suggestChips(items, applied, cfg, applied.query, { rank: opts.rankChip }),
    // rankChip identity changes are not worth recomputing for.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, applied, cfg],
  );
  const { onUse } = opts;

  const setQuery = useCallback((query: string) => setFilter((f) => ({ ...f, query })), []);
  const selectSegment = useCallback((segment: string) => {
    setFilter((f) => toggleSegment(f, segment));
    onUse?.(`seg:${segment}`);
  }, [onUse]);
  const add = useCallback((chip: FilterChip) => {
    setFilter((f) => addChip(f, chip));
    onUse?.(chipKey(chip));
  }, [onUse]);
  const remove = useCallback((chip: FilterChip) => setFilter((f) => removeChip(f, chip)), []);
  const toggleFavorites = useCallback(() => setFilter((f) => ({ ...f, favoritesOnly: !f.favoritesOnly })), []);
  const setSort = useCallback((sort: SortKey) => setFilter((f) => ({ ...f, sort })), []);
  const reset = useCallback(() => setFilter((f) => emptyFilter(f.sort)), []);

  const activeChips = useMemo(
    () => filter.chips.map((c) => ({ chip: c, key: chipKey(c), label: chipLabel(c, cfg) })),
    [filter.chips, cfg],
  );

  return { filter, setFilter, favoritesFallback, results, segments, suggestions, favorites, activeChips, setQuery, selectSegment, add, remove, toggleFavorites, setSort, reset };
}
