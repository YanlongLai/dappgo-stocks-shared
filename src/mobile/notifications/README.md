# Notification kit

One notification stack for every DappGo app. Nothing here imports a native library: the app hands in
`expo-notifications`, `expo-task-manager`, `expo-background-task`, its storage and its gateway. That is
what lets apps on different Expo versions, and apps with no server push, use the same code.

| Piece | What it does | Used by |
|---|---|---|
| `service` | permission, show / schedule / cancel, Android channel, device token, tap routing (once per notification) | every app |
| `push-registration` | permission → token → gateway device → fill missing preference defaults | apps with server push |
| `push-opt-in` | silent launch sync (`mode: 'card'`: only after the user turned notifications on in the app, and after the privacy answer), one pre-prompt, one re-ask after 7 days, stop after a system denial | apps with server push |
| `threshold-alerts` | "above / below X" on any number, 60-minute cooldown, claim before notify | price alerts (US, TW, Options), credit alerts (Options) |
| `new-item-notifier` | "something new was published", silent first-sight baseline | new report (US, TW, Options) |
| `background-check` | define and register the periodic OS task once | US, TW, Options |
| `testing/fake-notifications` | in-memory expo-notifications and storage for tests | every app's tests |
| kit `ThresholdAlertSheet` | the add-alert form, wording passed in | US, TW, Options |

## Adding it to an app

1. Create the service once (`src/data/notifications.ts` in the stock apps) with the app's Android channel.
2. Route taps: `service.onOpened((data) => openTheRightScreen(data))` after the navigator mounts.
3. Server push: `createPushRegistration` with the app's device description (bundle id plus its
   `markets_subscribed` or topics) and default preferences, then `createPushOptIn` with the app's
   pre-prompt and its "first meaningful use" condition.
4. Local alerts: one `createThresholdAlertRunner` per alert kind (say how to read the number), one
   `createNewItemNotifier` per "new item" kind, and `createBackgroundCheck` to run them while closed.

## News

News has no notifications today. It needs steps 1–3 with topics instead of markets (breaking news,
daily digest) and a route from the payload to an article, plus `createNewItemNotifier` keyed on the
digest date. No stock-specific code is involved.

## Number RPG

Number RPG already has its own adapter-based reminder system (lives full, expeditions, quiet hours,
a 3-hour gap) on a newer Expo SDK. Its planner is game logic and stays in the game. `service` has the
same shape as its adapter (schedule at a date with an id, cancel by id, permission), so it can move
onto `service` and the fake when that code is next touched; nothing forces it now.

## Android background note

While the app is in the background but still alive, React Native pauses JS timers. `background-check`
runs the task with timers of up to 5 seconds as microtasks, so the built-in fetch resolves and a retry
back-off does not stall the check. Longer timers (request timeouts) do not run until the app is opened:
a request that never answers keeps that check waiting, and it recovers at the next app open.
