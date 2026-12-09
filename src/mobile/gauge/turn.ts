/**
 * A stock's latest confirmed turn: its close crossed its own moving average
 * and stayed on the new side. Only what has happened is reported; nothing
 * here predicts a reversal.
 *
 * The rule was chosen by its false-turn rate, measured on 43 US stocks over
 * about 43 trading days (a turn is false when it reverses within 5 days):
 * a bare cross of the 20-day average reversed 57% of the time (100 of 176),
 * two days on the new side 32% (30 of 94), three days 14% (9 of 65). A MACD
 * histogram sign change reversed 30%, and a signal-verdict change went back
 * to the old verdict 55% of the time (46 of 84 over 35 report days), so
 * neither is used for the turn mark.
 */

export interface PriceTurn {
  /** up: back above the average; down: fell below it. */
  direction: 'up' | 'down';
  /** Trading days since the close first crossed (0 = the latest bar). */
  daysAgo: number;
}

export const TURN_WINDOW = 20;
/** Days the close must stay on the new side before the turn counts. */
export const TURN_CONFIRM_DAYS = 3;
/** A turn older than this many trading days is no longer news. */
export const TURN_RECENT_DAYS = 10;

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * The latest confirmed turn in a close series (oldest first), or null when
 * there is none recent enough, the series is too short, or the close has
 * already gone back to the other side.
 */
export function latestTurn(
  closes: readonly unknown[],
  options: { window?: number; confirm?: number; recent?: number } = {},
): PriceTurn | null {
  const window = options.window ?? TURN_WINDOW;
  const confirm = options.confirm ?? TURN_CONFIRM_DAYS;
  const recent = options.recent ?? TURN_RECENT_DAYS;
  const series = closes.filter(finite);
  if (window < 1 || confirm < 1 || series.length < window + confirm) return null;

  let sum = 0;
  let side: 1 | -1 | 0 = 0;
  let run = 0;
  let confirmed: 1 | -1 | 0 = 0;
  let turn: { side: 1 | -1; start: number } | null = null;
  for (let i = 0; i < series.length; i += 1) {
    sum += series[i];
    if (i >= window) sum -= series[i - window];
    if (i + 1 < window) continue;
    const average = sum / window;
    // A close exactly on the average keeps the side it had.
    const now: 1 | -1 | 0 = series[i] > average ? 1 : series[i] < average ? -1 : side;
    if (now === 0) continue;
    run = now === side ? run + 1 : 1;
    side = now;
    if (run >= confirm && side !== confirmed) {
      // The first confirmed side is where the series starts, not a turn.
      turn = confirmed === 0 ? null : { side, start: i - run + 1 };
      confirmed = side;
    }
  }
  if (!turn || side !== turn.side) return null;
  const daysAgo = series.length - 1 - turn.start;
  return daysAgo <= recent ? { direction: turn.side === 1 ? 'up' : 'down', daysAgo } : null;
}
