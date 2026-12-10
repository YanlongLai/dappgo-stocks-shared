/**
 * First-run guides (welcome pager, screen tours, "what's new" tips): which
 * ones to show. Pure logic; each app persists `GuideSeen` in its own store.
 *
 * A guide has an id and a version. It shows while the switch is on and the
 * stored version is lower than the guide's: bump the version to show a
 * changed guide once more, add a new id for a new feature's tip. "Replay
 * guides" in Settings resets the record.
 */

export interface GuideSpec {
  id: string;
  version: number;
}

/** guide id -> version last completed or skipped. */
export type GuideSeen = Readonly<Record<string, number>>;

export function shouldShowGuide(seen: GuideSeen | null | undefined, spec: GuideSpec, enabled: boolean): boolean {
  if (!enabled) return false;
  const done = seen?.[spec.id];
  return !(typeof done === 'number' && Number.isFinite(done) && done >= spec.version);
}

/** Record a guide as done (finished or skipped: both mean "do not show again"). */
export function markGuideSeen(seen: GuideSeen | null | undefined, spec: GuideSpec): GuideSeen {
  return { ...(seen ?? {}), [spec.id]: spec.version };
}

/** "Replay guides": every guide shows again on its screen. */
export function resetGuides(): GuideSeen {
  return {};
}

/** Analytics shape for every guide; apps forward it to their tracker. */
export type GuideEvent =
  | { type: 'guide_started'; guide: string; steps: number }
  | { type: 'guide_step'; guide: string; step: number }
  | { type: 'guide_skipped'; guide: string; step: number }
  | { type: 'guide_completed'; guide: string; steps: number; result?: string };
