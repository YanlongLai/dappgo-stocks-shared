# Remote feature switches

Turns a screen on or off without a store release. One JSON file per app:

```json
{
  "schema": 1,
  "updated_at": "2026-12-14T20:00:00Z",
  "features": {
    "home_v210": { "enabled": true, "min_version": "2.1.0" },
    "market_pulse": { "enabled": true, "min_version": "2.1.0", "max_version": "2.1.3" },
    "flip_cards": { "enabled": false }
  }
}
```

- On = `enabled` and the installed version is inside the bounds (inclusive, plain `x.y.z`). Outside them = off.
- `enabled: false` is off for every version; bounds are ignored. To turn a feature off only up to 2.1.0, use `"enabled": true, "min_version": "2.1.1"`.
- Key not in the file: compiled default. Malformed entry: last good rule, then the default. Unusable file (not JSON, wrong `schema`, over 32 KB): ignored as a whole.
- `updated_at` is for people; the app does not compare it.

## App setup

```ts
// src/features/app-features.ts
import { createRemoteFeatures } from 'dappgo-stocks-shared/mobile/features/feature-controller';

export const appFeatures = createRemoteFeatures({
  url: FEATURES_URL,                     // this app's features.json
  version: nativeApplicationVersion,     // expo-application
  features: {
    home_v210: { default: false, killSwitch: true },
    market_pulse: { default: false },
  },
  getStorage: () => AsyncStorage,
  fetcher: fetch,
  allowOverrides: IS_TEST_BUILD,         // must be false in store builds
});

export const useFeature = (key: Parameters<typeof appFeatures.isEnabled>[0]) =>
  useSyncExternalStore(appFeatures.subscribe, () => appFeatures.isEnabled(key));
```

At the root: `useEffect(() => appFeatures.start(AppState), [])`, and `await appFeatures.ready()` before the
first screen renders. `ready()` waits for local storage only, at most 500 ms.

## When a change shows

| Moment | Value |
|---|---|
| Before `ready()` | compiled default, not frozen |
| First read after `ready()` | newest good document, then frozen until the next cold start |
| Refresh while running | stored; frozen values stay, except a `killSwitch` key may go from on to off |
| Next cold start | the stored document |

Refresh runs at start, on return to the foreground and every 30 minutes there, never more often.
A user who is offline, or who has not opened the app, keeps the last stored value.
The first start after install has no stored document, so keys read before the first refresh use the default.

A key not read yet takes the newest document, so use one key for screens that must change together.

## Tests and QA

`setOverride('home_v210', true | false | null)`, or `overrides: { home_v210: true }` at creation, forces a value
at once, above the freeze and the kill switch. Overrides need `allowOverrides: true` and live in memory only.
Run app tests once with each value.
