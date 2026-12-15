const appState: ((state: string) => void)[] = [];
jest.mock('react-native', () => ({ Platform: { OS: 'ios' }, AppState: { currentState: 'active', addEventListener: (_: string, l: (s: string) => void) => { appState.push(l); return { remove() {} }; } } }));
import { ANALYTICS_CONSENT_KEY, createAnalyticsConsent } from '../ads/analytics-consent';
import { DENIED_AD_CONSENT } from '../ads/consent';
import { CONSENT_RECORD_ENTRY, CRASH_REPORT_CONSENT_KEY, createCollectionConsent } from './collection-consent';
import { decideCollection, nextConsentRecord, NO_CONSENT_RECORD, parseConsentRecord } from './collection-rules';

const flush = async () => { for (let n = 0; n < 80; n++) await Promise.resolve(); };
const foreground = async () => { appState.slice().forEach((l) => l('active')); await flush(); };

function disk(seed: Record<string, string> = {}) {
  const data = new Map(Object.entries(seed));
  return {
    data, failRead: new Set<string>(), failWrite: new Set<string>(),
    async getItem(key: string) { if (this.failRead.has(key)) throw new Error('read'); return data.get(key) ?? null; },
    async setItem(key: string, value: string) { if (this.failWrite.has(key)) throw new Error('write'); data.set(key, value); },
    async removeItem(key: string) { data.delete(key); },
  };
}
type Disk = ReturnType<typeof disk>;
/** Native side: remembers the switch across launches, as Firebase does. */
function device(storage: Disk = disk(), native = { analytics: false, crash: false, purposes: {} as Record<string, boolean> }) {
  const calls: string[] = [];
  const gates: Record<string, Promise<void>> = {};
  const fail = new Set<string>();
  const step = async (name: string, effect: () => void) => {
    calls.push(name);
    const failing = fail.has(name);
    if (!failing) effect(); // the bridge runs calls in the order they were sent
    if (gates[name]) await gates[name];
    if (failing) throw new Error(name);
  };
  const launch = () => {
    calls.length = 0;
    appState.length = 0;
    const collection = createCollectionConsent({
      storage, analyticsSwitch: createAnalyticsConsent(storage),
      loadAnalytics: () => ({
        setConsent: (p) => step('purposes', () => { native.purposes = p; }),
        setAnalyticsCollectionEnabled: (on) => step(`analytics:${on}`, () => { native.analytics = on; }),
      }),
      loadCrashlytics: () => ({
        recordError: (e) => { calls.push(`record ${e.message}`); }, setAttribute: (_n, v) => { calls.push(`screen ${v}`); },
        setCrashlyticsCollectionEnabled: (on) => step(`crash:${on}`, () => { native.crash = on; }),
        sendUnsentReports: () => { calls.push('send'); }, deleteUnsentReports: () => { calls.push('delete'); },
      }),
    });
    return collection;
  };
  return { storage, native, calls, gates, fail, launch };
}
const EU_YES = { status: 'OBTAINED', storage: true } as const;
const EU_NO = { status: 'OBTAINED', storage: false } as const;
const EU_OWED = { status: 'REQUIRED' } as const;
const ELSEWHERE = { status: 'NOT_REQUIRED' } as const;

describe('rule table', () => {
  it.each([
    ['not required, switch on', ELSEWHERE, true, 'on', 'allowed'],
    ['not required, switch off', ELSEWHERE, false, 'off', 'switched-off'],
    ['required, no answer', EU_OWED, true, 'wait', 'waiting'],
    ['required, allowed', EU_YES, true, 'on', 'allowed'],
    ['required, allowed, switch off', EU_YES, false, 'off', 'switched-off'],
    ['required, refused', EU_NO, true, 'off', 'refused'],
    ['UMP unknown', { status: 'UNKNOWN' } as const, true, 'wait', 'waiting'],
    ['no status', {}, true, 'wait', 'waiting'],
    ['answer exists but is unreadable', { status: 'OBTAINED' } as const, true, 'wait', 'waiting'],
  ])('%s', (_l, ump, on, decision, reason) => {
    for (const kind of ['analytics', 'crash'] as const) {
      expect(decideCollection(nextConsentRecord(NO_CONSENT_RECORD, ump), kind, on)).toEqual({ decision, reason });
    }
  });

  it('an unreadable result keeps the last answer; a corrupt record is no record', () => {
    const yes = nextConsentRecord(NO_CONSENT_RECORD, EU_YES);
    expect(nextConsentRecord(yes, { status: 'OBTAINED' })).toEqual(yes);
    expect(nextConsentRecord(yes, { status: 'UNKNOWN' })).toEqual(yes);
    for (const raw of [null, '{', '1', '{"region":"mars","answer":"none"}']) expect(parseConsentRecord(raw)).toBeNull();
  });
});

describe('start-up', () => {
  it('first launch: native off until UMP answers; outside the region both then start', async () => {
    const d = device();
    const c = d.launch();
    await c.start(); await flush();
    expect(d.native).toMatchObject({ analytics: false, crash: false });
    expect(d.calls).not.toContain('analytics:true');
    expect(d.calls).not.toContain('delete');
    expect(c.getSnapshot()).toMatchObject({ answered: false, region: 'unknown', analytics: { on: false, reason: 'waiting' } });
    c.noteUmp(ELSEWHERE); await flush();
    expect(d.native).toMatchObject({ analytics: true, crash: true, purposes: { analytics_storage: true, ad_storage: false } });
    expect(c.getSnapshot()).toMatchObject({ analytics: { on: true, collecting: true }, crash: { on: true, collecting: true } });
  });

  it('sets the purposes before it enables collection, and the other way round when it stops', async () => {
    const d = device(); const c = d.launch();
    await c.start(); c.noteUmp(EU_YES); await flush();
    const on = d.calls.lastIndexOf('analytics:true');
    expect(d.calls[on - 1] === 'purposes' || d.calls.slice(0, on).includes('purposes')).toBe(true);
    expect(d.calls.slice(on)).not.toContain('purposes');
    d.calls.length = 0;
    c.noteUmp(EU_NO); await flush();
    expect(d.calls.indexOf('analytics:false')).toBeLessThan(d.calls.indexOf('purposes'));
    expect(Object.values(d.native.purposes)).toEqual([false, false, false, false]);
  });

  it.each([[ELSEWHERE, true], [EU_YES, true], [EU_NO, false], [EU_OWED, false]])('second launch, offline: %j applies at once', async (ump, on) => {
    const d = device(); const first = d.launch();
    await first.start(); first.noteUmp(ump); await flush();
    const second = d.launch();
    await second.start(); await flush();
    expect(d.native).toMatchObject({ analytics: on, crash: on });
    expect(second.getSnapshot().analytics.collecting).toBe(on);
    if (on) expect(d.calls).not.toContain('analytics:false'); // no gap at start
  });

  it('upgrade from 2.0.x: Firebase remembers "on"; it is switched off before anything is known', async () => {
    const d = device(disk(), { analytics: true, crash: true, purposes: {} });
    await d.launch().start(); await flush();
    expect(d.calls[0] === 'analytics:false' || d.calls[0] === 'crash:false').toBe(true);
    expect(d.native).toMatchObject({ analytics: false, crash: false });
  });

  it('a result that arrives before storage is read is not lost', async () => {
    const d = device(); const c = d.launch();
    c.noteUmp(EU_OWED); c.noteUmp(EU_YES);
    await c.start(); await flush();
    expect(d.native.analytics).toBe(true);
    expect(JSON.parse(d.storage.data.get(CONSENT_RECORD_ENTRY)!)).toMatchObject({ region: 'required', answer: 'allowed' });
  });

  it('a missing SDK is harmless', async () => {
    const storage = disk();
    const c = createCollectionConsent({ storage, analyticsSwitch: createAnalyticsConsent(storage), loadAnalytics: () => { throw new Error('none'); }, loadCrashlytics: () => null });
    await c.start(); c.noteUmp(ELSEWHERE); await flush();
    expect(c.getSnapshot().analytics).toMatchObject({ on: true, collecting: false });
    expect(() => c.recordError(new Error('x'))).not.toThrow();
  });
});

describe('crash reports', () => {
  it('waits without deleting, sends after consent, deletes after a refusal', async () => {
    const d = device(); const c = d.launch();
    await c.start(); c.noteUmp(EU_OWED); await flush();
    expect(d.calls.filter((x) => x === 'send' || x === 'delete')).toEqual([]);
    c.noteUmp(EU_YES); await flush();
    expect(d.calls.indexOf('crash:true')).toBeLessThan(d.calls.indexOf('send'));
    c.noteUmp(EU_NO); await flush();
    expect(d.calls.lastIndexOf('delete')).toBeGreaterThan(d.calls.lastIndexOf('crash:false'));
    // What the refusing run itself left behind goes at the next launch.
    await d.launch().start(); await flush();
    expect(d.calls).toContain('delete');
  });

  it('the two switches are independent', async () => {
    const d = device(); const c = d.launch();
    await c.start(); c.noteUmp(ELSEWHERE); await flush();
    await c.setAnalytics(false); await flush();
    expect(d.native).toMatchObject({ analytics: false, crash: true });
    await d.launch().start(); await flush();
    expect(d.native).toMatchObject({ analytics: false, crash: true });
    const c3 = d.launch();
    await c3.setAnalytics(true); await c3.setCrashReports(false); await flush();
    expect(d.native).toMatchObject({ analytics: true, crash: false });
    expect(d.calls).toContain('delete');
  });

  it('records non-fatals only while on, without content', async () => {
    const d = device(); const c = d.launch();
    await c.start(); c.noteUmp(EU_OWED); await flush();
    c.recordError(new Error('NVDA failed for a@b.c'), 'stock/NVDA');
    expect(d.calls.some((x) => x.startsWith('record'))).toBe(false);
    c.noteUmp(EU_YES); await flush();
    c.recordError(new Error('NVDA failed for a@b.c'), 'stock/NVDA');
    expect(d.calls.slice(-2)).toEqual(['screen stock/:id', 'record Error']);
  });
});

describe('migration', () => {
  it('a stored analytics "off" also switches crash reports off, for good', async () => {
    const d = device(disk({ [ANALYTICS_CONSENT_KEY]: 'false' }));
    const c = d.launch();
    await c.start(); c.noteUmp(ELSEWHERE); await flush();
    expect(d.native).toMatchObject({ analytics: false, crash: false });
    await c.setAnalytics(true); await flush();
    const next = d.launch();
    await next.start(); await flush();
    expect(d.native).toMatchObject({ analytics: true, crash: false });
    expect(next.getSnapshot().crash.reason).toBe('switched-off');
  });

  it.each([[{}], [{ [ANALYTICS_CONSENT_KEY]: 'true' }]])('no "off" stored (%j): both follow the region rule', async (seed) => {
    const d = device(disk(seed as Record<string, string>)); const c = d.launch();
    await c.start(); c.noteUmp(ELSEWHERE); await flush();
    expect(d.native).toMatchObject({ analytics: true, crash: true });
  });

  it('switched off while an older version or the old flow ran: crash reports go off too', async () => {
    const d = device(); const c = d.launch();
    await c.start(); c.noteUmp(ELSEWHERE); await flush();
    d.storage.data.set(ANALYTICS_CONSENT_KEY, 'false');
    await d.launch().start(); await flush();
    expect(d.native).toMatchObject({ analytics: false, crash: false });
    expect(JSON.parse(d.storage.data.get(CRASH_REPORT_CONSENT_KEY)!).on).toBe(false);
  });

  it.each([ANALYTICS_CONSENT_KEY, CRASH_REPORT_CONSENT_KEY])('unreadable %s: crash reports off for this run, nothing overwritten', async (key) => {
    const d = device(); const first = d.launch();
    await first.start(); first.noteUmp(ELSEWHERE); await flush();
    const before = d.storage.data.get(CRASH_REPORT_CONSENT_KEY);
    d.storage.failRead.add(key);
    await d.launch().start(); await flush();
    expect(d.native.crash).toBe(false);
    expect(d.storage.data.get(CRASH_REPORT_CONSENT_KEY)).toBe(before);
  });
});

describe('changed answers and travel', () => {
  it('a refusal holds after leaving the region until that switch is turned on', async () => {
    const d = device(); const c = d.launch();
    await c.start(); c.noteUmp(EU_NO); await flush();
    c.noteUmp(ELSEWHERE); await flush();
    expect(d.native).toMatchObject({ analytics: false, crash: false });
    await expect(c.setAnalytics(true)).resolves.toBe('applied'); await flush();
    expect(d.native).toMatchObject({ analytics: true, crash: false });
    const next = d.launch(); await next.start(); await flush();
    expect(d.native).toMatchObject({ analytics: true, crash: false });
  });

  it('entering the region stops collection until the answer; an expired answer does too', async () => {
    const d = device(); const c = d.launch();
    await c.start(); c.noteUmp(ELSEWHERE); await flush();
    c.noteUmp(EU_OWED); await flush();
    expect(d.native).toMatchObject({ analytics: false, crash: false });
    c.noteUmp(EU_YES); await flush();
    c.noteUmp(EU_OWED); await flush();
    expect(d.native.analytics).toBe(false);
  });

  it('inside the region a switch cannot overrule the form, and the form cannot overrule a switch', async () => {
    const d = device(); const c = d.launch();
    await c.start(); c.noteUmp(EU_NO); await flush();
    await expect(c.setAnalytics(true)).resolves.toBe('needs-form'); await flush();
    expect(d.native.analytics).toBe(false);
    await c.setAnalytics(false); c.noteUmp(EU_YES); await flush();
    expect(d.native).toMatchObject({ analytics: false, crash: true });
  });
});

describe('races and failures', () => {
  const gate = () => { let open = () => {}; const p = new Promise<void>((r) => { open = r; }); return { p, open }; };

  it.each(['purposes', 'analytics:true'])('a withdrawal while "%s" is running wins', async (name) => {
    const d = device(); const c = d.launch();
    await c.start(); await flush();
    const g = gate(); d.gates[name] = g.p;
    c.noteUmp(EU_YES); await flush();
    c.noteUmp(EU_NO);
    expect(c.getSnapshot().analytics).toMatchObject({ on: false, collecting: false }); // at once
    expect(d.native.analytics).toBe(false); // the native call did not wait either
    g.open(); await flush();
    expect(d.native.analytics).toBe(false);
    expect(c.getSnapshot().analytics.collecting).toBe(false);
  });

  it('on, off, on while the first enable runs ends on', async () => {
    const d = device(); const c = d.launch();
    await c.start(); await flush();
    const g = gate(); d.gates['analytics:true'] = g.p;
    c.noteUmp(EU_YES); await flush();
    c.noteUmp(EU_NO); c.noteUmp(EU_YES);
    g.open(); await flush();
    expect(d.native).toMatchObject({ analytics: true, crash: true });
    expect(c.getSnapshot().analytics.collecting).toBe(true);
  });

  it('a failed enable leaves collection off and is tried again on return', async () => {
    const d = device(); const c = d.launch();
    await c.start(); d.fail.add('purposes');
    c.noteUmp(ELSEWHERE); await flush();
    expect(c.getSnapshot().analytics).toMatchObject({ on: true, collecting: false });
    expect(d.native.analytics).toBe(false);
    d.fail.clear(); await foreground();
    expect(c.getSnapshot().analytics.collecting).toBe(true);
  });

  it('ad purposes follow the ad consent without a gap in collection, and never start it', async () => {
    const d = device(); const c = d.launch();
    await c.start(); c.noteAdConsent({ ...DENIED_AD_CONSENT, ready: true, adStorage: true }); await flush();
    expect(d.native).toMatchObject({ analytics: false, purposes: { ad_storage: false } });
    c.noteUmp(EU_YES); await flush();
    d.calls.length = 0;
    c.noteAdConsent(DENIED_AD_CONSENT); await flush();
    expect(d.calls).toEqual(['purposes']);
    expect(d.native).toMatchObject({ analytics: true, purposes: { analytics_storage: true, ad_storage: false } });
  });

  it('an answer that cannot be stored does not leave the older one behind', async () => {
    const d = device(); const c = d.launch();
    await c.start(); c.noteUmp(EU_YES); await flush();
    d.storage.failWrite.add(CONSENT_RECORD_ENTRY);
    c.noteUmp(EU_NO); await flush();
    await d.launch().start(); await flush();
    expect(d.native.analytics).toBe(false);
  });

  it('crash reports "on" that cannot be stored stay off and say so', async () => {
    const d = device(); const c = d.launch();
    await c.start(); c.noteUmp(ELSEWHERE); await c.setCrashReports(false);
    d.storage.failWrite.add(CRASH_REPORT_CONSENT_KEY);
    await c.setCrashReports(true); await flush();
    expect(d.native.crash).toBe(false);
    expect(c.getSnapshot().saveError).toBe(true);
  });
});
