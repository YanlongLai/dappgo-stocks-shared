import { getResponsiveValues } from '../utils/responsive-layout';
import type { ResponsiveLayout } from '../utils/responsive-layout';

export interface ViewportRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ReservedRegion extends ViewportRect {
  kind: 'division' | 'occlusion';
}

export interface FoldSnapshot {
  sequence: number;
  width: number;
  height: number;
  regions: ReservedRegion[];
}

export function isPositiveSize(width: number, height: number): boolean {
  return Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0;
}

export function isFoldSnapshot(value: unknown): value is FoldSnapshot {
  if (!value || typeof value !== 'object') return false;
  const item = value as FoldSnapshot;
  return (
    Number.isFinite(item.sequence) &&
    isPositiveSize(item.width, item.height) &&
    Array.isArray(item.regions) &&
    item.regions.every((region) =>
      region != null &&
      (region.kind === 'division' || region.kind === 'occlusion') &&
      [region.x, region.y, region.width, region.height].every(Number.isFinite) &&
      region.width >= 0 && region.height >= 0
    )
  );
}

/**
 * Keep the entire navigation tree on one readable, contiguous pane while a
 * separating fold is active. Flat/unfolded screens retain their full area.
 * Coordinates are local points/dp supplied by the full-root native probe.
 */
export function getUsableViewport(
  width: number,
  height: number,
  regions: ReservedRegion[],
): ViewportRect {
  const full = { x: 0, y: 0, width, height };
  let pane = full;

  // A separating fold comes first: it decides which side the app lives on.
  for (const region of regions) {
    if (region.kind !== 'division') continue;
    const hit = intersect(pane, region);
    if (!hit) continue;
    const candidates = splitAround(pane, hit, 8);
    const valid = candidates.filter((candidate) => isPositiveSize(candidate.width, candidate.height));
    if (valid.length === 0) continue;

    // Keep the leading/upper pane stable as hinge bounds move slightly.
    const vertical = hit.bottom - hit.top >= pane.height * 0.8;
    const horizontal = hit.right - hit.left >= pane.width * 0.8;
    const preferred = vertical ? candidates[0] : horizontal ? candidates[2] : undefined;
    pane = preferred && preferred.width >= 240 && preferred.height >= 180
      ? preferred
      : largest(valid);
  }

  // Occlusions (camera, status column, side cutouts) are solved together.
  // Taking the largest pane one region at a time can step below a small camera
  // and then below the status column, leaving a blank band above the content.
  const occlusions = regions.filter((region) => region.kind === 'occlusion').slice(0, 6);
  pane = clearOcclusions(pane, occlusions, 0);
  return isPositiveSize(pane.width, pane.height) ? pane : full;
}

type Hit = { left: number; top: number; right: number; bottom: number };

function intersect(pane: ViewportRect, region: ReservedRegion): Hit | null {
  const left = Math.max(pane.x, region.x);
  const top = Math.max(pane.y, region.y);
  const right = Math.min(pane.x + pane.width, region.x + region.width);
  const bottom = Math.min(pane.y + pane.height, region.y + region.height);
  // A zero-width separating hinge is still a real boundary.
  if (right < left || bottom < top) return null;
  if (region.kind === 'occlusion' && (right <= left || bottom <= top)) return null;
  return { left, top, right, bottom };
}

/** Left, right, upper and lower remainders, in that order. */
function splitAround(pane: ViewportRect, hit: Hit, gap: number): ViewportRect[] {
  return [
    { x: pane.x, y: pane.y, width: hit.left - pane.x - gap, height: pane.height },
    { x: hit.right + gap, y: pane.y, width: pane.x + pane.width - hit.right - gap, height: pane.height },
    { x: pane.x, y: pane.y, width: pane.width, height: hit.top - pane.y - gap },
    { x: pane.x, y: hit.bottom + gap, width: pane.width, height: pane.y + pane.height - hit.bottom - gap },
  ];
}

function largest(candidates: ViewportRect[]): ViewportRect {
  return candidates.reduce((best, candidate) =>
    candidate.width * candidate.height > best.width * best.height ? candidate : best,
  );
}

function clearOcclusions(pane: ViewportRect, occlusions: ReservedRegion[], index: number): ViewportRect {
  for (let i = index; i < occlusions.length; i++) {
    const hit = intersect(pane, occlusions[i]);
    if (!hit) continue;
    const results = splitAround(pane, hit, 0)
      .filter((candidate) => isPositiveSize(candidate.width, candidate.height))
      .map((candidate) => clearOcclusions(candidate, occlusions, i + 1));
    return results.length === 0 ? pane : largest(results);
  }
  return pane;
}

/**
 * Add foldable/window and larger-text policy without changing the legacy helper contract.
 * `readingScale` is the app's base text multiplier (US/TW 1.1, Options 1); it widens the
 * minimum column so cards keep their line length.
 */
export function getAdaptiveResponsiveValues(
  width: number,
  height: number,
  fontScale: number,
  readingScale: number = 1,
): ResponsiveLayout {
  const base = getResponsiveValues(width, height);
  const limit = width >= 1200 ? 1200 : width >= 840 ? 1000 : 760;
  const contentMaxWidth = width >= 600 ? Math.min(width, limit) : Infinity;
  const contentWidth = Math.min(width, contentMaxWidth);
  const textScale = readingScale * (Number.isFinite(fontScale) ? Math.max(1, fontScale) : 1);
  const maxColumns = width >= 1200 ? 3 : width >= 600 ? 2 : 1;
  const fittingColumns = Math.max(1, Math.floor((contentWidth - 32 + 16) / (280 * textScale + 16)));
  return {
    ...base,
    contentMaxWidth,
    contentPadding: Math.max(0, (width - contentMaxWidth) / 2),
    numColumns: height < 480 && width < 840 ? 1 : Math.min(maxColumns, fittingColumns),
  };
}
