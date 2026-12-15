import { evaluateFeature, parseFeatureDocument, parseFeatureRule } from './feature-document';

const doc = (features: unknown) => ({ schema: 1, updated_at: '2026-12-14T00:00:00Z', features });

describe('document parsing', () => {
  it.each([null, undefined, 'x', 1, [], {}, { schema: 2, features: {} }, { schema: '1', features: {} }, { schema: 1 }, doc(null), doc([])])(
    'rejects an unusable document %#', (raw) => { expect(parseFeatureDocument(raw)).toBeNull(); });

  it('keeps valid entries, including keys this build does not know, and round-trips through JSON', () => {
    const raw = doc({ a: { enabled: true, min_version: '2.1.0', note: 'x' }, future: { enabled: false } });
    const parsed = parseFeatureDocument(raw)!;
    expect(parsed).toEqual(doc({ a: { enabled: true, min_version: '2.1.0' }, future: { enabled: false } }));
    expect(parseFeatureDocument(JSON.parse(JSON.stringify(parsed)))).toEqual(parsed);
  });

  it('does not need updated_at', () => {
    expect(parseFeatureDocument({ schema: 1, updated_at: 5, features: {} })).toEqual({ schema: 1, features: {} });
  });

  it.each([null, true, [], {}, { enabled: 'true' }, { enabled: true, min_version: '2.1' }, { enabled: true, max_version: 2 },
    { enabled: true, min_version: null }, { enabled: true, min_version: '2.2.0', max_version: '2.1.0' }])(
    'a malformed entry takes its last good rule, else is left out %#', (entry) => {
      const lastGood = parseFeatureDocument(doc({ a: { enabled: true } }));
      expect(parseFeatureDocument(doc({ a: entry, b: { enabled: true } }), lastGood)!.features).toEqual({ a: { enabled: true }, b: { enabled: true } });
      expect(parseFeatureDocument(doc({ a: entry }))!.features).toEqual({});
    });

  it('an entry absent from a good document does not survive from the last good one', () => {
    expect(parseFeatureDocument(doc({}), parseFeatureDocument(doc({ a: { enabled: true } })))!.features).toEqual({});
  });

  it('a typo in a bound cannot stop a shutdown', () => {
    expect(parseFeatureRule({ enabled: false, min_version: 'oops' })).toEqual({ enabled: false });
  });

  it('is safe with prototype-like keys', () => {
    expect(evaluateFeature(parseFeatureDocument(doc({})), 'constructor', '2.1.0', false)).toBe(false);
    const parsed = parseFeatureDocument(JSON.parse('{"schema":1,"features":{"__proto__":{"enabled":true}}}'))!;
    expect(evaluateFeature(parsed, '__proto__', '2.1.0', false)).toBe(true);
    expect(({} as { enabled?: boolean }).enabled).toBeUndefined();
  });
});

describe('evaluation', () => {
  it.each([
    ['2.0.9', false], ['2.1.0', true], ['2.1.5', true], ['2.1.10', true], ['2.1.11', false], ['2.2.0', false],
  ])('bounds are inclusive and numeric: %s', (version, expected) => {
    const parsed = parseFeatureDocument(doc({ a: { enabled: true, min_version: '2.1.0', max_version: '2.1.10' } }));
    expect(evaluateFeature(parsed, 'a', version, !expected)).toBe(expected);
  });
  it('supports a single bound', () => {
    const parsed = parseFeatureDocument(doc({ min: { enabled: true, min_version: '2.1.0' }, max: { enabled: true, max_version: '2.1.0' } }));
    expect(['2.0.0', '2.1.0', '3.0.0'].map((v) => evaluateFeature(parsed, 'min', v, false))).toEqual([false, true, true]);
    expect(['2.0.0', '2.1.0', '3.0.0'].map((v) => evaluateFeature(parsed, 'max', v, false))).toEqual([true, true, false]);
  });
  it.each([null, undefined, '', '2.1', '2.1.0-beta'])('an unreadable installed version %p uses the default only where bounds matter', (version) => {
    const parsed = parseFeatureDocument(doc({ bound: { enabled: true, min_version: '2.1.0' }, on: { enabled: true }, off: { enabled: false } }));
    expect(evaluateFeature(parsed, 'bound', version, false)).toBe(false);
    expect(evaluateFeature(parsed, 'bound', version, true)).toBe(true);
    expect(evaluateFeature(parsed, 'on', version, false)).toBe(true);
    expect(evaluateFeature(parsed, 'off', version, true)).toBe(false);
  });
  it('uses the default without a document or a rule', () => {
    expect(evaluateFeature(null, 'a', '2.1.0', true)).toBe(true);
    expect(evaluateFeature(parseFeatureDocument(doc({})), 'a', '2.1.0', false)).toBe(false);
  });
});
