/**
 * Pure header logic shared by the three apps: when a collapsible header hides
 * or shows while scrolling, and how much room content leaves for the header.
 */
export type HeaderVisibility = 'visible' | 'hidden';
export type HeaderScrollDirection = 'up' | 'down' | null;

export interface HeaderScrollState {
  visibility: HeaderVisibility;
  direction: HeaderScrollDirection;
  distance: number;
  lastOffset: number;
}

export interface HeaderScrollConfig {
  hideDistance?: number;
  showDistance?: number;
}

export const DEFAULT_HEADER_SCROLL_CONFIG: Required<HeaderScrollConfig> = {
  hideDistance: 14,
  showDistance: 10,
};

export const INITIAL_HEADER_SCROLL_STATE: HeaderScrollState = {
  visibility: 'visible',
  direction: null,
  distance: 0,
  lastOffset: 0,
};

/**
 * Advance the header state from one vertical content offset to the next.
 *
 * The reducer deliberately accumulates distance only in the current
 * direction. A small reversal therefore cannot immediately toggle the bar,
 * which keeps momentum and finger jitter from producing a flicker.
 */
export function advanceHeaderScrollState(
  state: HeaderScrollState,
  rawOffset: number,
  config: HeaderScrollConfig = DEFAULT_HEADER_SCROLL_CONFIG,
): HeaderScrollState {
  const hideDistance = Math.max(1, config.hideDistance ?? DEFAULT_HEADER_SCROLL_CONFIG.hideDistance);
  const showDistance = Math.max(1, config.showDistance ?? DEFAULT_HEADER_SCROLL_CONFIG.showDistance);
  const offset = Number.isFinite(rawOffset) ? rawOffset : state.lastOffset;

  if (offset <= 0) {
    return {
      visibility: 'visible',
      direction: null,
      distance: 0,
      lastOffset: Math.max(0, offset),
    };
  }

  const delta = offset - state.lastOffset;
  if (delta === 0) return state;

  const direction: HeaderScrollDirection = delta > 0 ? 'down' : 'up';
  const distance = state.direction === direction ? state.distance + Math.abs(delta) : Math.abs(delta);
  const threshold = direction === 'down' ? hideDistance : showDistance;
  const visibility =
    distance >= threshold
      ? direction === 'down'
        ? 'hidden'
        : 'visible'
      : state.visibility;

  return {
    visibility,
    direction,
    distance: visibility !== state.visibility ? 0 : distance,
    lastOffset: offset,
  };
}

export function resetHeaderScrollState(): HeaderScrollState {
  return { ...INITIAL_HEADER_SCROLL_STATE };
}

// ── Header geometry ─────────────────────────────────────────────────────────

/** Height of the title row under the status bar. */
export const HEADER_ROW_HEIGHT = 56;
/**
 * Space kept clear on each side of a centred title, so it stays centred on the
 * whole bar (not the space left over) and never runs under a back button or action.
 */
export const HEADER_CONTROL_INSET = 76;

export interface HeaderContentInset {
  platform: string;
  isTabletDevice: boolean;
  /** Safe-area top. */
  topInset: number;
  rowHeight?: number;
  gap: number;
}

/**
 * Top padding for content under an absolute header. Only compact iOS
 * NativeTabs already reserves the status-bar safe area, so it is not added twice there.
 */
export function headerContentTopPadding({ platform, isTabletDevice, topInset, rowHeight = HEADER_ROW_HEIGHT, gap }: HeaderContentInset): number {
  const nativeIosPhone = platform === 'ios' && !isTabletDevice;
  return rowHeight + gap + (nativeIosPhone ? 0 : topInset);
}
