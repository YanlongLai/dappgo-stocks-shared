import { compareVersions } from '../updates/version-policy';

/** Pure model of one app's features.json. Nothing here throws on remote or stored data. */
export type FeatureRule = Readonly<{ enabled: boolean; min_version?: string; max_version?: string }>;
export type FeatureDocument = Readonly<{
  schema: 1;
  /** For people reading the file; not used for ordering or validity. */
  updated_at?: string;
  features: Readonly<Record<string, FeatureRule>>;
}>;

export type FeatureDefinition = Readonly<{
  /** Compiled value: used until a good document says otherwise. */
  default: boolean;
  /** The feature may also turn off (never on) during a session, as soon as a refresh says so. */
  killSwitch?: boolean;
}>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isVersion(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try { compareVersions(value, '0.0.0'); return true; } catch { return false; }
}

/** A valid rule, or null when the entry is malformed. */
export function parseFeatureRule(raw: unknown): FeatureRule | null {
  if (!isRecord(raw) || typeof raw.enabled !== 'boolean') return null;
  // Off is off for every version, so a typo in a bound cannot stop a shutdown.
  if (!raw.enabled) return { enabled: false };
  const { min_version: min, max_version: max } = raw;
  if ((min !== undefined && !isVersion(min)) || (max !== undefined && !isVersion(max))) return null;
  if (min !== undefined && max !== undefined && compareVersions(min, max) > 0) return null;
  return { enabled: true, ...(min === undefined ? {} : { min_version: min }), ...(max === undefined ? {} : { max_version: max }) };
}

/**
 * Validated document, or null when the document as a whole is unusable (keep the last good one).
 * A malformed entry takes its rule from `lastGood`; with none there it is left out, so the compiled
 * default applies. An entry that is absent from a good document is simply gone. Keys this build does not
 * know are kept, so an app update that adds one can use the stored document at its first start.
 */
export function parseFeatureDocument(raw: unknown, lastGood: FeatureDocument | null = null): FeatureDocument | null {
  if (!isRecord(raw) || raw.schema !== 1 || !isRecord(raw.features)) return null;
  const rules: [string, FeatureRule][] = [];
  for (const [key, entry] of Object.entries(raw.features)) {
    const rule = parseFeatureRule(entry) ?? ruleFor(lastGood, key);
    if (rule) rules.push([key, rule]);
  }
  return {
    schema: 1,
    ...(typeof raw.updated_at === 'string' ? { updated_at: raw.updated_at } : {}),
    features: Object.fromEntries(rules),
  };
}

function ruleFor(document: FeatureDocument | null, key: string): FeatureRule | undefined {
  return document && Object.prototype.hasOwnProperty.call(document.features, key) ? document.features[key] : undefined;
}

/** On when enabled and the installed version is inside the inclusive bounds; the default without a usable rule. */
export function evaluateFeature(
  document: FeatureDocument | null, key: string, installedVersion: string | null | undefined, fallback: boolean,
): boolean {
  const rule = ruleFor(document, key);
  if (!rule) return fallback;
  if (!rule.enabled) return false;
  if (rule.min_version === undefined && rule.max_version === undefined) return true;
  // Bounds cannot be checked without a plain x.y.z native version.
  if (!isVersion(installedVersion)) return fallback;
  return (rule.min_version === undefined || compareVersions(installedVersion, rule.min_version) >= 0)
    && (rule.max_version === undefined || compareVersions(installedVersion, rule.max_version) <= 0);
}
