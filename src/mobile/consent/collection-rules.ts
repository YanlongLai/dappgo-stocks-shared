/** The rule table of docs/CONSENT.md as pure functions. Nothing here guesses a region: only the UMP status counts. */

/** Usage analytics and crash reports have separate switches and follow the same answer. */
export type CollectionKind = 'analytics' | 'crash';
/** on: collect. wait: no answer yet, send nothing, keep crash reports on the device. off: refused, delete them. */
export type CollectionDecision = 'on' | 'wait' | 'off';
export type CollectionReason = 'allowed' | 'switched-off' | 'refused' | 'waiting';

/** What UMP reported. `storage` is TCF purpose 1; undefined when the choices could not be read. */
export type UmpResult = { status?: 'UNKNOWN' | 'REQUIRED' | 'NOT_REQUIRED' | 'OBTAINED'; storage?: boolean };

export type ConsentRecord = Readonly<{
  region: 'unknown' | 'required' | 'not-required';
  answer: 'none' | 'allowed' | 'refused';
  /** A refusal outlives the region: it holds until the user allows it in the form or turns that switch on. */
  refused: Readonly<Record<CollectionKind, boolean>>;
}>;

export const NO_CONSENT_RECORD: ConsentRecord = Object.freeze({
  region: 'unknown', answer: 'none', refused: Object.freeze({ analytics: false, crash: false }),
});

/** A result that says nothing (UNKNOWN, unreadable choices) leaves the last known answer in place. */
export function nextConsentRecord(record: ConsentRecord, ump: UmpResult): ConsentRecord {
  switch (ump.status) {
    case 'NOT_REQUIRED': return { ...record, region: 'not-required', answer: 'none' };
    // Asked for the first time, or the answer expired and is owed again.
    case 'REQUIRED': return { ...record, region: 'required', answer: 'none' };
    case 'OBTAINED': {
      if (ump.storage === undefined) {
        return record.region === 'required' ? record : { ...record, region: 'required', answer: 'none' };
      }
      const refused = !ump.storage;
      return { region: 'required', answer: refused ? 'refused' : 'allowed', refused: { analytics: refused, crash: refused } };
    }
    default: return record;
  }
}

export function decideCollection(
  record: ConsentRecord, kind: CollectionKind, switchOn: boolean,
): { decision: CollectionDecision; reason: CollectionReason } {
  if (!switchOn) return { decision: 'off', reason: 'switched-off' };
  if (record.region === 'unknown') return { decision: 'wait', reason: 'waiting' };
  if (record.region === 'required') {
    if (record.answer === 'allowed') return { decision: 'on', reason: 'allowed' };
    return record.answer === 'refused' ? { decision: 'off', reason: 'refused' } : { decision: 'wait', reason: 'waiting' };
  }
  return record.refused[kind] ? { decision: 'off', reason: 'refused' } : { decision: 'on', reason: 'allowed' };
}

export function parseConsentRecord(raw: string | null): ConsentRecord | null {
  try {
    const v = JSON.parse(raw ?? 'null') as ConsentRecord | null;
    if (!v || !['required', 'not-required'].includes(v.region) || !['none', 'allowed', 'refused'].includes(v.answer)) return null;
    return { region: v.region, answer: v.answer, refused: { analytics: v.refused?.analytics === true, crash: v.refused?.crash === true } };
  } catch { return null; }
}
