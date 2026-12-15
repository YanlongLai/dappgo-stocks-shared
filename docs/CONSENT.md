# Consent flow (2.1.0)

Opt-in. An app that does not create `createCollectionConsent`, pass `flow` to `createAdMobConsent` or set `mode: 'card'` on `createPushOptIn` behaves as in 2.0.x.

## Rules

"Region" = the places where UMP requires consent (EEA, UK, CH). Only the UMP status decides; nothing guesses a country.

| | Usage analytics | Crash reports |
|---|---|---|
| UMP not known yet (first launch, offline, error) | nothing sent | kept on the device |
| Region, no answer (`REQUIRED`) | nothing sent | kept on the device |
| Region, allowed (`OBTAINED`, TCF purpose 1) | on, if the switch is on | on, unsent ones are sent |
| Region, refused | off, no limited signals | off, unsent ones are deleted |
| Elsewhere (`NOT_REQUIRED`) | on, unless switched off | on, unless switched off |
| Switched off in Settings | off | off, unsent ones are deleted |

- From the second launch the last known result applies at once; the new UMP result corrects it.
- A refusal holds after the user leaves the region, until they allow it in the form or turn that switch on.
- In the region a switch cannot overrule the form: `setAnalytics(true)` returns `'needs-form'`; open the privacy options.
- `getSnapshot().answered`: the form is answered, either way, or this region needs none. It stays false for good for a user who never gets the form (no ads) or where the consent check is blocked, so nothing the user asked for may wait for it.
- A failed UMP update is retried after 30 s, 2 min, 10 min and on every return to the app.

```
            no record                      stored record
 launch ───► WAIT (native off) ◄─ REQUIRED ─┐   │ applies at once
               │                            │   ▼
               ├─ NOT_REQUIRED ───────────► ON ◄──── allowed / switch on
               ├─ OBTAINED, purpose 1 ────► ON
               └─ OBTAINED, refused ──────► OFF ◄─── refused / switch off
 UNKNOWN or error: stay where you are
```

Order of native calls: on = purposes, then collection; off = collection, then purposes.

## Prompts

One kind per app open: UMP form > ATT > guided tour > notification card. An open is a cold start or a return after 30 min. ATT: from the second open on, and, like the card, not on a day that already had another question. Until ATT is answered `trackingStatus` is `'deferred'`: ads load, non-personalized. A lower prompt waits at most 20 s for a higher one to be decided. A prompt the user opens is always allowed and uses the open's slot.

## App wiring

1. `firebase.json`: `analytics_auto_collection_enabled: false` (today `true` in US, TW and Options). Keep `crashlytics_auto_collection_enabled: false` and the four `analytics_default_allow_*: false`. **Native, build-time: no remote switch and no OTA update can change it.** The 2.0.x path still works with it, because `configureAnalyticsConsent` enables collection itself.
2. Read the remote feature switch once, before creating the modules, and keep the value for the whole run.
3. Create:
   ```ts
   export const prompts = createPromptCoordinator({ storage: AsyncStorage });
   export const collection = createCollectionConsent({
     storage: AsyncStorage, analyticsSwitch, // the app's createAnalyticsConsent(...) instance, same storage
     loadAnalytics: () => require('@react-native-firebase/analytics').default(),
     loadCrashlytics: () => require('@react-native-firebase/crashlytics').default(),
   });
   createAdMobConsent({ ...today, flow: { prompts, onUmp: collection.noteUmp } });
   ```
4. Root layout, in this order: `void prompts.start(); await collection.start();`, then `initializeConsentForAnalytics()` and `initializeAdMob()` as today. `subscribeAdConsent(() => collection.noteAdConsent(getAdConsentSnapshot()))`.
5. Remove the app's `configureAnalyticsConsent` and `initializeCrashlyticsConsent` from this path (one owner of the native switches). `trackEvent` sends only while `collection.getSnapshot().analytics.collecting`; log `app_open` and `ads_config` when it first becomes true. `recordError` = `collection.recordError`.
6. Settings: two switches, values `getSnapshot().analytics.on` / `.crash.on`, changes through `setAnalytics` / `setCrashReports`; on `'needs-form'` open the privacy options.
7. Tours: start only after `await prompts.request('tour')` is true; call `prompts.settle('tour')` when no tour is due. For ad-free users call `prompts.settle('ump')` and `prompts.settle('att')`: those prompts come only with ads. Keep the existing "is a native prompt up" checks.
8. Notifications: `createPushRegistration({ ... })` and `createPushOptIn({ ..., mode: 'card', registered })`. `registered` says whether a stored anonymous user exists, without making one. In this mode the system's permission alone registers nothing: the user turns notifications on first (card, alert switch, Settings), or an earlier version had registered the device. **The form does not rule push:** turning notifications on in the app is the user's own request for that service, so it registers at once, also before or without an answer; the launch refresh and `flushOutbox()` do not wait either. The form rules analytics, crash reports and ads. Settings switch: `turnOn()` (the OS permission is there) or `enable()` (the system may have to ask), off: `noteTurnedOff()`; after "Turn on notifications" in Settings: `noteChosen()`, then `syncAtLaunch()`. Call `card.enableForAlert()` for an alert also when the system already allows notifications. Then `createPushCard({ optIn, prompts, eligible, watch })`, `<NotificationCard card example text />` on the page. The card waits its turn behind the form, ATT and a tour, and comes without them for users who get none (step 7). An alert switch calls `card.enableForAlert()`; on `'open-settings'` show the way to the OS settings.
9. Never call Crashlytics `setUserId` or set attributes with tickers. Pass static names to `recordError(error, screen)`.

Strings per app: `NOTIFICATION_CARD_KEYS`; Settings labels and explanations for 「使用分析」 and 「傳送當機報告」, including a "needs the privacy form" line; the one-line notice in the welcome guide outside the region, with where to change it; `NSUserTrackingUsageDescription`. An explanation before ATT, if any, has a single "Continue" button and no reward.

## Migration

- The analytics switch keeps its key and value. A stored "off" also switches crash reports off; turning analytics on later does not turn crash reports on.
- If analytics is switched off while an older version or the 2.0.x path runs, crash reports go off at the next start of this flow.
- Unreadable storage: off for that run, nothing is overwritten.
- Push: same storage key; earlier asks, refusals and "data deleted" count. ATT answers belong to the system.
- The open count starts at 1 on the first launch of this version, also for existing users.

## What the SDKs do

Read in RNFirebase 24.1.1, Firebase iOS 12.10.0, firebase-crashlytics 20.0.6, play-services-measurement 23.2.0, UMP iOS 3.1.0 / Android 4.0.0, react-native-google-mobile-ads 17.0.0.

Verified in source, headers, bytecode or official docs:
- `setAnalyticsCollectionEnabled` persists across launches and overrides `firebase.json`. Users coming from 2.0.x start with collection **on** (purposes denied) until this code switches it off a moment after launch. It is only clean from the second launch.
- RNFirebase's `setCrashlyticsCollectionEnabled` only stores a preference, which its init provider applies at the **next** launch. In the same run it changes what JS errors RNFirebase records.
- `sendUnsentReports` / `deleteUnsentReports` act on reports of **earlier** runs, only while native collection is off, and the first call in a process wins. RNFirebase ignores `send` while its own flag is off, so we enable first. `checkForUnsentReports` answers once per process and is not needed.
- **Gap:** Crashlytics reads its own stored value before RNFirebase's provider runs. When a user switches off in a run that started with reports on, a report from that run can still be uploaded at the next start. JS cannot close this. Fix: patch RNFirebase (both platforms) so the setter also calls the SDK's setter.
- UMP keeps the previous session's status; `getConsentInfo` can be read after a failed update.
- `getUserChoices` decodes the TC string; without one (outside the region) every purpose is false.

Assumed, to be checked on a device:
- `first_open` is logged when collection is first enabled later. Android has a "Recording app launch after enabling measurement for the first time" path and both SDKs keep a first-open marker, but the event itself was not observed. `resetAnalyticsData` is not called: iOS has a "first open after reset" marker, so a reset could count the user again.
- US-state messages report `NOT_REQUIRED`. If one is configured in AdMob, check the status.
- Uncaught native crashes keep the system's own text. Uncaught JS errors are cleaned before Crashlytics sees them; unhandled promise rejections recorded by RNFirebase are not.

## Before submission

- App Store privacy labels: analytics, crash data, identifiers and tracking; crash data is now separate.
- Play data safety: analytics and crash logs, "optional", and deletion.
- Privacy policy: two switches, no usage analytics or crash reports before the answer in the region, push registration on the user's request, crash report contents, ATT timing.
- Settings texts and App Review notes: ATT appears from the second open, on a later day than the UMP form.
