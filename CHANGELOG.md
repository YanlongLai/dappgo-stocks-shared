## Unreleased

Base components of the 2.1.0 redesign (`ui/kit`). Additive; nothing existing changes its look.

- Found in the US check on iPhone: `DappGoModal` messages scroll on iOS (the card no longer sits inside the pressable backdrop, testID `dappgo-modal-backdrop`); a large page title that is too wide gets smaller instead of cut (sized in JavaScript: `adjustsFontSizeToFit` drew a title with a subtitle as two dots on iPhone 17); focusing the search of a `SmartList` with content above it brings the field and its results above the keyboard; `SwitchRow` has a white knob; the back-to-top arrow keeps its size at large text.
- `InfoCard`: icon tile, small muted title, optional `subtitle`, `right` slot and body. `rank` 1–4 sets a glow behind the card (30 / 18 / 10 / 0 %, the app's accent, `glowColor` to override) and the icon tile (white glass for rank 1). The glow is an SVG gradient on both platforms, no live blur; it ends within the 24 pt gap above the card, so it never tints the card before it. Rank 4 (default) renders no glow at all. Do not put a ranked card in a parent with `overflow: 'hidden'`. Gap below 24, or 0 in a `GuideSection` body.
- `TapRow`: the whole row is one button with a combined label and a ›; min height 52. Without `onPress` (or when `disabled`) there is no ›. `value` / `valueSub` / `right` (+ `rightLabel`) on the right, under the title at large text sizes.
- `FlipCard`: `front`, `back`, `labels: { showBack, showFront }`, `rank`; controlled (`flipped`) or not (`defaultFlipped`), `onFlippedChange`. Turns in 0.7 s, cross-fades with Reduce Motion, does not animate before that setting is known. The back is mounted on the first flip, in the inverted palette through the theme; a taller back grows the card while it turns. `FlipHint` is the small 「⟲ 說明」 label.
- `ZoneMeter`: one bar for market direction (`kind="direction"`, the app's rise / fall colours) and valuation (`kind="valuation"`, teal / slate / amber in every market), with a knob and value `bubble`, or several `marks` whose labels change lane instead of overlapping. `valuationMeterPosition(price, low, high)` agrees with `priceBand`. `RangePositionBar` is unchanged.
- `SettingsGroup` / `SettingsRow` (`link`, `switch`, `destructive`; `disabled`): on the kit theme. The whole switch row toggles and is one screen-reader element. Destructive red is fixed, not the fall colour. The 2.0.1 rows in `ui/settings` (same name, other import path) stay for the current settings page.
- `MarketPulseCard`: market indicators as a `FlipCard` (rank 4). Front: one sentence and a tile per indicator (value, a month's sparkline, the change); a tile turns the card to that trend, the segmented control there switches without turning, a tap elsewhere turns it back. Props: `model` (null hides the card), `sessionText` (date and state, from the app), `t(key, values)`, `defaultTileId`, `defaultFlipped`, `onFlippedChange`, `onSelectTile(id, 'tile' | 'segment')`. Tiles are data: drop, reorder or add your own. Only the price change takes the rise / fall colours. One column at large text.
- `mobile/market/market-pulse`: `readMarketPulse(data.market_pulse)` checks the engine block (schema 1) and gives null for anything it cannot trust; `marketPulseModel(pulse, { formatNumber, formatDate, symbolLabel, panic })` gives message keys and formatted numbers, no prose; `marketDirectionModel(pulse)` the direction's word and its place on `ZoneMeter`. Apps provide every key in `MARKET_PULSE_KEYS`.
- `TrendLine`: a line (optional second line with end labels) or bars, dashed reference explained under the chart, hollow markers, a named zone at the top of the axis, first and last date, spoken summary. Draws itself once; not with Reduce Motion.
- `SparkLine`: `mode="bars"` and `fill={false}`; room for the whole end dot with thick lines. Defaults look the same.
- `withIndigoAccent(colors, isDark)`: the 2.1.0 accent for US and TW. Card backs follow the accent in use.
- `PriceTrendChart`: `changeDecimals` (default 2). `CardFormat.share`: format of a share or weight, for apps whose price changes always show one decimal.
- iOS ads: where UMP says consent is not required, ATT alone decides about personalized ads. Before, the missing TCF answer counted as a refusal, so everyone outside the EEA, UK and Switzerland got non-personalized ads even after allowing tracking. Inside that region and on Android nothing changes.
- `useReduceMotionSetting()`: like `useReduceMotion()` but null until the setting is read. `readableInk(color, surface)` / `contrastRatio`: a colour moved only as far as 4.5:1 needs.
- `mobile/valuation/zone-palette`: `VALUATION_METER_COLORS`.
- Content cards of 2.1.0 (`ui/kit`). Every word comes in through `text: CardText` (message key + formatted params; `mobile/i18n/card-text`), numbers through an optional `format: CardFormat`. Each area exports the list of its keys; sample wording in `ui/kit/gallery/card-strings.ts`.
  - `ConclusionCard`: headline (`headlineParts` fills a translated sentence with an emphasised and an underlined word; with `onPressLink` the whole line is the link, 44 pt), direction as a word only, at most 3 points, analysis row that opens directly or after `RewardSheet` + rewarded ad, optional back. `KeyLevels` + `mobile/market/key-levels`: 63-day high and 50-day average with their distance; more than 15% away is not drawn.
  - `ConditionsFlip` + `mobile/signals/condition-flip`: trend / flows / cautions with today's number; the back has the backtest verdict and its direction. No count of conditions met.
  - `ValuationEntry`, `ValuationConclusion` + `mobile/valuation/card-state`: full, locked (zone word only: no price, no gap, mark in the middle of the zone), low confidence, not applicable, unavailable. The back lists the anchors the stock uses.
  - `PicksCard` + `mobile/market/picks` (`readPicks`, the engines' `picks` block): open, add one, add all, undo, show others; "not advice" always in view.
  - `DailyProgressCard`, `useDailyStreak` + `mobile/guide/daily-streak` (`createDailyStreak`): ring, slim bar, summary, streak. Takes the same steps as `DailyStepsCard`, which is unchanged and stays for the switch-off path. The streak has its own storage key (`dappgo.dailyStreak.<guide>`); stored steps are neither changed nor migrated. Closed-market days are skipped; after a missed day the card shows the total. Call `clear()` in "delete my data".
  - `RewardSheet`, `PermissionSheet` / `PermissionSheetHost` + `mobile/notifications/push-prompt` (`createPushPrompt().ask` goes into `createPushOptIn`). Their follow-up (ad, system prompt, page) starts only after the sheet is gone. `BottomSheet`, `useAfterClose`.
- Consent flow 2.1.0 (opt-in, see `docs/CONSENT.md`; nothing changes for an app that does not wire it):
  - `mobile/consent/collection-consent`: one owner of the Firebase Analytics and Crashlytics switches. Off until the UMP status is known, last result from the second launch, fully off after a refusal (replaces Advanced Consent Mode), separate crash report switch, earlier "off" choices kept, crash reports without content. Replaces each app's `configureAnalyticsConsent`.
  - `mobile/consent/prompt-coordinator`: UMP form, ATT, tour and notification card never in the same app open.
  - `createAdMobConsent({ flow })`: ATT from the second open on; new `trackingStatus` `'deferred'` (ads load, non-personalized); failed UMP updates are retried.
  - `createPushOptIn({ mode: 'card' })`, `mobile/notifications/push-card`, `ui/kit` `NotificationCard`: inline card instead of the launch pre-prompt; `requestDirect` for an alert switch. Same stored state.
  - `mode: 'card'` registers for server push only after the user turned notifications on in the app (or 2.0.x had registered the device), never from the system's permission alone. That request does not wait for the privacy form: users without ads never get one. Needs `registered: () => Promise<boolean>`. The card also shows on Android 12 and earlier, where notifications are allowed by default. Without `mode: 'card'` nothing changes. `collection.getSnapshot().answered` is new.
  - Apps must set `analytics_auto_collection_enabled: false` in `firebase.json`: build-time, not remotely switchable.
- Round 2 of the cards:
  - `FlipHint`: the icon grows with the text size of the phone.
  - `MarketPulseCard`: the last four characters of a Chinese or Japanese headline stay on one line (`keepLineEnd` in `mobile/i18n/card-text`).
  - `PicksCard` / `pickReason`: below 1.5 times the usual range the reason has no number (new keys `picks.reason.largerRise`, `picks.reason.largerFall`); a `ratio` always shows one decimal.
  - `KeyLevels`: the small line says how far the price must move (new keys `keyLevels.move.up`, `.down`, `.none`) instead of a signed percentage.
  - Ads after a start without network: a failed consent update is tried again after 30 s, 2 min and 10 min and on every return to the app, with or without `flow`; meanwhile UMP's stored answer counts. `retryMs` moved from `flow` to the options.
  - An opened AI summary (`AiSummaryTile`, `ConclusionCard`) stays unlocked until the app closes: a fold or a new page no longer asks for another ad.
  - ATT is not asked on top of a screen that holds ads back (the welcome guide).
  - `PicksCard`: `title`.
  - `isSheetOpen()`: a `BottomSheet` is open, so a full-screen ad can wait.
  - `KeyLevels`: a stock with under 50 days of prices says so (`keyLevels.short`) instead of "too far away".
  - `ScreenHeader` / `CollapsibleHeader`: `align="start"` puts title and subtitle at the left edge.
  - `readMarketPulse`: optional `levels` (`high_63`, `ma_50`) of the benchmark, for `keyLevels(..., { known })`.
- `Toast`: optional `action` (a bar at the bottom for 5 s, e.g. undo), `bottom`, `onHide`. Without `action` unchanged.
- `useRewardUnlock`: the rewarded unlock of `AiSummaryTile` as a hook, shared with `ConclusionCard`; the tile behaves as before. `SparkLine` `domain`, `sparkY`. `InfoCard rightIsIcon` keeps an icon beside the title at large text.
- Kit gallery: the new components in every app's palette plus two large-text German panels; `index.html#base` shows only these, `#cards` the content cards, `#reward` / `#permission` an open sheet.
## [Unreleased]

- Remote feature switches (`mobile/features/feature-controller`, `mobile/features/feature-document`): `createRemoteFeatures({ url, version, features, getStorage, fetcher })` turns features on and off from one `features.json` per app, without a store release. Each key has a compiled default and optional inclusive `min_version` / `max_version`; values freeze for the session at their first read, and only `killSwitch` keys may turn off while the app runs. Reads are synchronous and work with `useSyncExternalStore`. See `src/mobile/features/README.md`. Nothing changes for an app until it creates the controller.

## 0.55.5

- `ui/kit` `useGuideTour().stop(guide?)`: ends the run in progress (only that guide's, when given). `onFinish` gets the new result `'interrupted'`: like `'unavailable'`, not seen, so the tour shows again on a later visit; no skipped/completed event. Use it when the tour's screen loses focus: on iOS the native tab bar sits above the in-tree tour overlay, so a tab tap mid-tour would otherwise leave the overlay on another screen.

## 0.55.4

- `ui/alerts` `TodayAlerts`: new `head` option. `'inline'` (default) keeps the title and count above the card as before; `'none'` drops them so the app can put the block under a `SectionHeader` (kind `alerts`, icon + title) and follow the section rule (8 / 12 / 24).

## 0.55.3

Fix: after the first screen tour the whole app stopped taking touches on iOS (2.0.8 builds).

- `ui/kit` `GuideProvider`: on iOS (and web) the tour overlay is a plain View drawn over the provider's children instead of an RN `Modal`. Cause: a tour starts on a timer, and on the 2.0.8 dashboard its Modal was presented in the same moment as the push pre-prompt (a DappGo modal). UIKit presents one view controller at a time, so the pre-prompt's present failed (`Attempt to present <RCTFabricModalHostViewController> … which is already presenting …`); RN keeps that Modal's full-screen host view in the tree, invisible and never presented, and it took every touch once the tour ended. With no native presentation from the tour, any Modal (pre-prompt, ⓘ sheet, menu) now presents over the tour, and nothing is left behind when it ends. The overlay still takes the touches outside the bubble, is `accessibilityViewIsModal`, and follows the provider's offset in the window.
- Android keeps one `Modal` per run (dialogs stack there): mounted at the first step, the same one through every step, gone at the end.
- Apps: put `GuideProvider` at the app root (around the navigator, as US and TW do) so the iOS overlay also covers the native tab bar; a provider inside a screen dims that screen only.

## 0.55.2

One section rhythm: every section is "icon + title, then the block", with the same planned spacing everywhere (Owner: 「今天3步 也要符合有圖示 標題；圖示 標題 區塊 跟其他的 圖示 標題 區塊 需要有規劃一樣的距離」). 「今天 3 步」 and the featured entry become sections; daily steps tick only after the user acts; hints wait for the tour. API is additive. (0.55.1 is the separate tour Modal fix; whichever merges second rebases.)

- **The rule** (`ui/kit` `styles`): `SECTION_HEADER_GAP` 8 (header to its first block), `SECTION_BODY_GAP` 12 (between blocks in a section), `SECTION_GAP` 24 (below a section, before the next header). Header 8 and body 12 are what SectionHeader (`marginBottom: 8`) and Card (`CARD_GAP_BELOW` 12) already produced. Sections sit 24 apart, twice the card gap, so each section reads as its own unit (today's dashboards had about 24–36 pt between sections from the apps' own margins; now it is one planned value). `SectionHeader` and `GuideSection` take them from these constants (GuideSection defaults: `gapBelow` = SECTION_GAP, `bodyGap` = SECTION_BODY_GAP).
- **Spacing change for apps:** apps using `GuideSection` (default `gapBelow`, was 12) or `SectionStack` get 24 between sections. Remove the apps' own extra margins between sections when adopting it, or the gap adds up. Screens that build sections from a bare `SectionHeader` + `Card` do not move. Build sections with `GuideSection` / `SectionStack` / the section forms below, never with ad-hoc margins; an app's own header element must end with SECTION_HEADER_GAP.
- `SectionStack`: stacks sections with exactly SECTION_GAP between them and none after the last; sections inside drop their own gap below (an explicit `gapBelow` is kept; sections nested in a section body are not affected). Put a bare Card inside a GuideSection, not directly in the stack.
- `SectionHeader trailing`: small elements on the right of the title row (before `action`).
- 「今天 3 步」 as a section: `SECTION_ICONS.today` = `checkmark-done-outline`. `DailyStepsCard` now renders by default as a section: SectionHeader (today icon, `labels.title`, n/3 and ✕ in `trailing`, same a11y labels and testIDs) above a card with the step rows. When all are done the header stays (icon, title, ✕; no count) and the card folds to one row 「今天看完了 ✓」, so the section keeps its shape and rhythm instead of turning into a header-less card. New optional props: `id` (tour target; the section is a GuideSection), `kind`, `gapBelow`, `viewRef`, `style`, `gate`. `layout="card"` keeps the 0.55.0 single card. Visual change for apps already rendering `DailyStepsCard` (none shipped yet).
- Featured entry as a section: `FeatureSection` (recommended) = SectionHeader (kind icon + title, optional `info`) above the `FeatureEntryCard` (deep-blue line, summary with the CTA on its right, badge); `id`, `gapBelow`, `viewRef`, `style`. `FeatureEntryCard inlineTitle={false}` drops the in-card icon + title; the default inline form is unchanged.
- Daily steps tick only after the user acts (a block on screen at first open ticked at once: 2/3 before the user did anything). `createUserActionGate()` → `{ noteUserScroll, noteStepTap, armed, reset }`; `useDailySteps` returns one as `gate` (plus `noteUserScroll`), reset when the app goes to the background and on a new market day. `DailyStepsCard gate` reports a step tap (before `onOpenStep`). `useSeenOnScreen({ requireUserAction: gate, stepId })` ticks only once the user scrolled the screen (`onScrollBeginDrag={daily.noteUserScroll}`; programmatic `scrollTo` does not fire it) or tapped that step, and the second on screen counts from then. Without `requireUserAction` the hook behaves as before.
- Hints wait for the tour: `SectionHint` renders nothing while a guide tour runs, and takes `ready` (default true; set it once this screen's tour is finished, skipped or not due); `ExplainProvider hintsReady` (default true) holds every hint back.

## 0.55.0

2.0.8 guide pieces: tour sections, 「今天 3 步」, explanations (ⓘ), the featured entry and the valuation palette. The API is additive; every 0.54 export still exists.

**Behaviour change:** tours now settle asynchronously. `GuideProvider` measures a block until it stops moving before showing a step (defaults: every 50 ms, up to 600 ms) and keeps following it while shown (every 250 ms), so the overlay no longer appears in the same tick as `start()`. App tests that expect the overlay right after starting a tour need `settle={{ intervalMs: 0, pollMs: 0 }}` on `GuideProvider` (or fake timers). A step whose block is not laid out yet now waits up to the timeout instead of being skipped at once.

- Tour framing (`ui/kit`):
  - `GuideSection`: a SectionHeader + body as one tour target (`GuideTarget kind="section"`), framed exactly from the top of the header to the bottom of the last body element. The gap below the section (`gapBelow`, default 12) is on an outer wrapper, outside the frame; the body spaces its children with `gap` (`bodyGap`, default 12) and kit `Card` / `FeatureEntryCard` drop their own bottom margin there. This reaches every kit card below the body, also inside the app's own wrappers (a card nested in a card keeps its margin): give a list wrapper `gap: 12`, or wrap it in `SectionBodyReset` to restore normal card margins for that subtree; `flushCards={false}` turns the rule off for a whole section. Renders the same views and styles with or without a `GuideProvider`, with or without an `id`. `header` takes SectionHeader props or the app's own header element; `viewRef` gets the framed View.
  - Rule: tour steps point only at a `GuideSection` or a fixed header control (`GuideTarget kind="control"`). App guard test: `expect(tourTargetProblems(STEPS, screen.UNSAFE_getAllByType(GuideTarget).map((t) => t.props))).toEqual([])` (flags `missing` and `unframed` targets). `GUIDE_TARGET_KINDS`.
  - `GuideProvider` measures a block until it stops moving (two laid-out measurements within 1 pt, every 50 ms, up to 600 ms; a block not laid out yet keeps it waiting) before showing a step, so a dashboard still laying out after launch is not framed at its old position. While a step shows, the hole follows its block: the 250 ms poll does the work (a block pushed down by content above gets no layout event of its own); a target's onLayout only triggers an earlier measurement. Tune with `settle={{ intervalMs, timeoutMs, pollMs, scrollTimeoutMs }}`. New run option `scrollIntoView(target)`: called for a block off screen and waited for at most 1 s (`scrollTimeoutMs`), then measured from one interval later, so a late animated scroll is not settled at the old position; the step is skipped only if the block is still off screen. Unmounting the provider cancels a run silently (no scroll, no `onFinish`). `sameRect` (a missing measurement never matches), `measureInWindow`, `GuideTarget viewRef`.
- 「今天 3 步」:
  - `mobile/guide/daily-steps`: `marketDayKey(timeZone, now)` (America/New_York with US daylight time, Asia/Taipei; no Intl needed), `isWeekdayKey` (default trading days, inject holidays with `isTradingDay`), pure `rollDailySteps` / `markDailyStepDone` / `hideDailySteps` / `noteDailyStepsShown` / `dailyStepsView`, and `createDailySteps({ guide, timeZone, storage, onEvent })`: one controller per app, persisted per market day, ticks made before storage is read are kept, idempotent (no double events). Events `daily_steps_started` / `daily_step_done` / `daily_steps_completed` / `daily_steps_hidden` (GuideEvent shape plus `day`). No streaks.
  - `ui/kit` `DailyStepsCard` (title, n/3, numbered rows with tick and chevron, ✕ hides for today, folds to 「今天看完了 ✓」 when all done, `emptyState` replaces a step, e.g. 「先加幾檔自選股」), `useDailySteps(controller, stepIds, enabled)` (start event once a day; rolls the day on foreground and with a timer at the market's midnight; `controller.msUntilNextDay()`, `msUntilNextMarketDay`), `useSeenOnScreen({ enabled, onSeen })` (ticks a step once its block has been at least half on screen for 1 s; ref for `GuideSection viewRef`; never while the app is not active or a tour overlay shows; `enabled` must include the screen's focus, `useIsFocused()`, since a covered dashboard is still laid out), `isMostlyOnScreen`. Every label comes from the app.
- Explanations (ⓘ):
  - `mobile/guide/explain`: `GlossaryEntry { what, how, note, term? }`, `createHintStore(storage)` for 「不再顯示」, `ExplainEvent` (`explain_opened`, `hint_dismissed`).
  - `ui/kit` `ExplainProvider` (`enabled` = 「顯示指標說明」, `lookup`, `labels`, `hints`, `onEvent`), `InfoButton` (24 pt ⓘ, 44 pt touch area, opens `ExplainSheet` with 是什麼 / 怎麼看 / 注意; one open and one event per tap), `SectionHint` (one line + 「不再顯示」), `useExplainEntry`. `SectionHeader info="<term id>"` shows the ⓘ only when explanations are on and the term has all three lines, and then replaces `help`; off or absent, the header renders exactly as before. Off or outside a provider, nothing renders.
- `ui/kit` `FeatureEntryCard` (「重點入口」): 3 pt deep-blue left line (`FEATURE_ACCENT` #1E3A8A light / #6B8EF0 dark, `accentColor` to override), section icon + title, one summary line, trailing 「看估值 ›」, optional badge: a real button with its own `onPress` and screen-reader element (「免費試用 7 天」) or a plain tag (「試用剩 5 天」). The whole card opens the feature, and pressing it dims the whole card.
- Valuation palette (`mobile/valuation/zone-palette`, also exported from `ui/kit`): 偏低 blue / 合理 grey / 偏高 orange, never red or green (`VALUATION_BAND_COLORS`, `valuationZoneColor`, `valuationBandTint`); `zoneBand` folds the five zones to `below` / `within` / `above`; `zoneWording` gives the canonical label key (`valuationPro.band.*`: 偏低 / 合理 / 偏高, for lists and badges) and the five-level key (`valuationPro.level.*`, for the distribution map only). Kit `RangePositionBar` (「位置條」): three tinted zones, median tick, price marker in its zone colour, values from the app's `formatValue`, end labels passed in; `rangePosition` puts the range in the bar's middle 60%.

## 0.54.1

- `ui/kit` `GuideProvider`: the dim around the highlight is drawn with `react-native-svg` (the whole screen minus a rounded rectangle). The 0.54.0 border ring did not render on iOS, so the screen was not dimmed. New pure `dimPath` for tests.

## 0.54.0

The tour highlight follows rounded corners.

- `ui/kit` `GuideProvider`: the dimmed area around the highlighted block has the block's rounded corners (concentric with them), instead of square corners around a rounded card. `GuideTarget` takes `radius` (the block's corner radius; default the kit card radius, `0` for a square block); `tourLayout` returns the hole's `radius`.

## 0.53.0

Every section has an icon and a title.

- `ui/kit` `SECTION_ICONS` / `SectionKind` / `sectionIcon`: one icon per kind of section (market, myStocks, signals, valuation, news, flow, …), shared by every app. Apps name the kind, never an icon file, so one idea has one icon in US, TW and Options and the icon set changes in one table.
- First-run guide, shared by every app:
  - `mobile/guide/guide-state`: which guides to show (`shouldShowGuide`, `markGuideSeen`, `resetGuides`); a guide has an id and a version (bump to show a changed guide again), behind the app's switch; one `GuideEvent` analytics shape.
  - `ui/kit` `WelcomePager`: up to three pages of icon (by section kind), title and one sentence; skippable; the last page ends with a primary and an optional secondary action and a footnote.
  - `ui/kit` `GuideProvider` / `GuideTarget` / `useGuideTour`: a screen tour that highlights real blocks one at a time with one sentence each; steps whose block is not on screen are skipped; modal for screen readers; skip at any step.
- `ui/kit` `SectionHeader`: an icon is now required — pass `kind` (preferred) or a one-off `icon`; a section with neither, or both, does not compile. New `collapse` option folds a section from its title row (chevron, `expanded` state for screen readers), replacing the apps' own collapsible section headers.

## 0.52.1

Adverse conditions are never shown as support.

- `mobile/signals/condition-board`: items carry `direction` (`up` / `down` / null) from the engine. A condition that holds but points down (TW `margin_rising`, `trust_streak_3`) reads as `met: false, adverse: true`; the row's `met` excludes it and the new `adverseMet` counts it. Counts come from the items the app shows, so keys an app has no wording for never change them; when every key is shown they equal the engine's `met` / `adverse_met`. Data without `direction` reads exactly as before.
- `ui/kit` `ConditionChecklistCard`: a row with `adverse` gets a neutral warning mark and the app's `labels.adverse` text (「不利條件」), never the check and never the price colours. An app that has not passed `adverse` yet still shows such a row as not met.

## 0.52.0

A summary-first dashboard, shared.

- `mobile/dashboard/summary-first`: pure models for the dashboard that leads with one verdict. `buildVerdict` gives the reason (volatility, share above the 20-day average) and today's advance/decline as translation keys, and marks when today disagrees with the regime; `buildMyStocks` orders a user's stocks (changes today first, then the biggest moves); `normalizeBlockOrder` lets the block order come from configuration without ever dropping a block; `putCallLean`, `neutralSignals`, `median` for the tiles.
- `mobile/gauge/gauge` and `ui/kit` `Gauge`: one shared indicator, five segments and a marker, left always weak/few/bearish and right strong/many/bullish; only the marker's segment takes colour (the app's price colours) and the middle never does. Readings come from a share, a percentage, a tone or a signal verdict. `VerdictTile`, `MarketQuad` tiles and `MyStocksList` rows draw one when given a reading.
- Gauge trend: `gaugeTrend` (direction and pace from an earlier position; moving at 0.15 of the scale, fast at 0.30, measured), `verdictTrend`, `gaugeTrendArrows`, and `shareAboveAverage` (past breadth from closes the payload already carries; within 1 point of the engine's number on 35 days). `Gauge` draws the earlier position as a hollow dot with a line to the marker; `MyStocksList` rows show arrows after the word.
- A stock in three questions: `mobile/gauge/turn` `latestTurn` (the close crossed its 20-day average and held 3 days; chosen by measured false-turn rate, 14% against 57% for a bare cross) and `ui/kit` `SignalGlance` (the signal as a word and a gauge, with a turn badge whose explanation opens on tap), `PeriodStrip` (period changes under the chart), `GaugeRows` (places such as the one-year range and the valuation range, drawn without colour: `Gauge` `plain`), `TurnBadge`.
- `ui/kit` `HeaderActions`: a detail page's header actions, the favorite star as one tap and the occasional actions (price alert, compare) behind one 「⋯」 menu, with a dot when a hidden action is already on. Replaces each app's bottom action bar.
- `ui/kit` `VerdictTile`, `MyStocksList`, `MarketQuad`, `DashboardBlocks`: the four blocks and the skeleton. Apps pass their own wording, colours and navigation; ads, the AI summary and news stay with each screen.

## 0.51.0

One way into today's report.

- `ui/kit` `ReportEntryTile`: the dashboard tile that opens today's report (market regime, one summary line, footer). US and TW each had their own copy. With no report to open, the tile goes to the app's fallback and the footer says so. `reportEntryToneColor` gives the regime colour from the app palette.
- `ui/kit` `CollapsibleListHeader`: one 44-pt row 「title (N)」 with a chevron that opens and closes a long list, for a report's per-stock details.

## 0.50.0

- `ui/kit` `ConditionChecklistCard` takes `market={{ title, rows }}`: market-wide conditions (the same for every stock that day, e.g. VIX above 3-month VIX) shown as their own titled group above the stock's rows. They do not count in the "N of M" headline.
- `mobile/signals/condition-board` `readConditionMarket(data, keys)`: reads the block's optional `market` part; each item carries the backtest's sample count and horizon, because such conditions are rare.

## 0.49.1

- `ui/kit` `ConditionChecklistCard`: the met tick and the verdict tags no longer use the palette's positive / negative colours. Those mean price up / down and are swapped in the TW app, where a met row showed a red tick and 「反向」 showed in green (emulator check 2026-12-07). The tick and an edge use the accent, a reverse the heading colour; edge and reverse are bold.

## 0.49.0

條件清單 (conditions checklist) for every app.

- `ui/kit` `ConditionChecklistCard`: the card Options shows on a ticker page (how many conditions hold today, one row per condition with its backtest tag, the level at which the picture changes, how to read the tags). Apps pass translated rows (a row may carry a one-line `hint`, e.g. what the backtest found); `ConditionBlock` and `ConditionMetricRow` hold app-specific numbers above the list (Options: IV, gamma levels). `conditionVerdictColor` gives the tag colour.
- `mobile/signals/condition-board` `readConditionBoard(data, symbol, keys)`: reads the engines' optional `signal_board` block (schema 1) for one symbol. An app lists the condition keys it has wording for; unknown keys, bad numbers and newer block shapes are dropped. `signedFixed` formats signed numbers.

## 0.48.1

- `ui/scroll` `CompactTitleBar`: on iOS the pinned bar showed the back chevron with no circle, because Liquid Glass does not draw inside the bar's fading layer (simulator check 2026-12-07). It now uses the solid round button there. Kit `BackButton` takes `glass={false}` for such places.

## 0.48.0

One back control for every screen.

- `mobile/utils/header-haptics` `backWithHaptic(router, home?)`: with a `home` route, a screen that was opened first (from a notification or a link) goes to `home` instead of doing nothing. Without `home` it behaves as before.
- `ui/scroll` `CompactTitleBar` (the bar `ScreenScroll` pins once a page title scrolls away) now shows the kit `BackButton` in a 56 pt row with the same inset as `ScreenHeader`, instead of its own thin 「‹」. The back control no longer changes shape while a page scrolls.

## 0.47.2

- `mobile/notifications/background-check`: on Android a background check that fails its first attempt now retries right away instead of waiting on a paused back-off timer (the US and TW dashboard fetch retries after 1 s, 2 s, 4 s). `withZeroDelayTimers` is now `withBackgroundTimers`: timers of up to 5 s run immediately during the task, longer ones (request timeouts) are untouched.

## 0.47.1

- `mobile/notifications/background-check`: on Android the periodic check now finishes when the app is in the background but still alive. React Native pauses JS timers there and the built-in fetch resolves inside `setTimeout(…, 0)`, so every app's check fetched its data and then hung without notifying. The task now runs with zero-delay timers as microtasks (`withZeroDelayTimers`); real delays are untouched and iOS is unchanged. No app code change needed.

## 0.47.0

Notification kit (`mobile/notifications/*`): one notification stack for every app. It has no native imports: each app hands in expo-notifications, expo-task-manager and its gateway, so it works across library versions and in apps without server push.

- `service` `createNotificationService()`: permission (never prompts by itself), show / schedule / replace / cancel local notifications, Android channel, device token, and tap routing where the launch tap and later taps each open exactly once.
- `push-registration` `createPushRegistration()`: permission → token → gateway device registration → fill only missing preference defaults (a token refresh never resets the user's choices).
- `push-opt-in` `createPushOptIn()`: silent launch sync, one pre-prompt at the first meaningful use, one re-ask after 7 days, stop for good after a system denial, "Delete my data" pause.
- `threshold-alerts` `createThresholdAlertRunner()`: "above / below X" alerts on any number the app can read (stock price, option credit). Cooldown 60 min, claim saved before notifying, serialized so foreground and background checks never double-notify. `alertList` holds the list rules (3 per item, history 20).
- `new-item-notifier` `createNewItemNotifier()`: "something new was published" with a silent first-sight baseline (new report today; new digest or season later).
- `background-check` `createBackgroundCheck()`: define and register the periodic OS task once.
- `testing/fake-notifications`: in-memory expo-notifications (permission script, shown / scheduled lists, launch tap, live tap) and an in-memory storage.
- Kit `ThresholdAlertSheet`: the add-alert form US and TW carried, with the wording passed in.

## 0.46.0

- `mobile/purchases/ad-free-runtime` `createAdFreeRuntime(deps)`: the ad-free / Pro purchase runtime all three apps carried (290 lines each): configure once, customer listener, purchase, restore, Apple receipt recovery, post-purchase reconciliation, and `getActiveEntitlement` (for the confirmed purchase_result work). The app injects the SDK, platform, keys, the `@dappgo/revenuecat-env` guard, Pro state and the version gate. Options' Pro offering retry is `proOfferingRecovery` (opt-in). Purchase and restore no longer call an SDK that was loaded but not configured.
- `mobile/purchases/testing/fake-revenuecat` `createFakeRevenueCat()`: one in-memory RevenueCat for every app's tests (scripted success, late grant, cancel 1, pending 20, receipt 8, network 10, restore, refund, stale cache). It has no payment path.
- Contract tests: each app profile × iOS/Android × every test-or-real label (`dev`, `test_device`, `internal`, `testflight`, `production`).
- Kit `ProPurchaseCardView`, `RemoveAdsLinkView`, `RemoveAdsStripView`, `AdFreeNudgeCardView`: the Settings Pro card, the "Remove ads" link/strip and the post-interstitial card, unchanged in look; the app keeps the allowed-device check and what a tap opens. Kit strings `adFree.removeAdsLink`, `adFree.nudge*`, `pro.settings*`, `valuationPro.locked.cta`.
- `mobile/purchases/tester-device` `createTesterDevice({ storage, apply })`: the hidden "team phone" switch (Developer tools), saved on the device; `apply` is `setTesterDevice` from @dappgo/revenuecat-env 0.2.0, so the phone is `internal` in RevenueCat and analytics.
- `release/purchases-config` (CommonJS, `dappgo-stocks-shared/release/purchases-config`): the purchase release key gate (appl_/goog_ keys; Test Store and placeholder keys refused).
- `release/revenuecat-config` + `scripts/revenuecat-snapshot.mjs`: read-only check that production RevenueCat (apps, entitlements, current and `pro` offerings) matches what the app sells and unlocks.

## 0.45.0

- `mobile/valuation/lenses`: the trend / options / volume lens parser all three apps carried, as one superset: TW `chips` (five-day institutional flow, streaks, margin) and Options `options.volatility` + `ivRank` read as `unknown` / `null` when a payload has none.
- `mobile/valuation/zone-keys`: `ZONE_LABEL_KEY`, `ZONE_SHORT_KEY`.
- `ValuationBandChart` (kit): the price-over-model-range chart. The app passes `formatPrice` (US `$`, TW none), `zoneColor` (TW's palette differs), `formatNumber` and `formatDate`; payload days render in UTC. Kit strings `valuationPro.chart.*`, `valuationPro.gapVsMedian`, `valuationPro.zone.*`.
- `AdNoticeOverlay` and `AdFreeSheetView` (kit): the "ad coming up" notice and the shell around the native RevenueCat Paywall, unchanged in look. `AdFreeSheetView` takes `bottomInset` and `successColor` from the app. Kit strings `adNotice.upcoming`, `adFree.*`.

## 0.44.0

- `SwipeToDeleteCard` (kit): the swipe-left delete row all three apps carried. Button mode reveals a fixed action; `swipeToConfirm` fills the row and calls `onDelete(resetSwipe)` so the row stays red until the caller cancels or removes the item. The app passes its destructive surface as `actionColor`; the label is white (TW light used dark text on red, which read worse). Kit string `common.delete`. The card's own text stays readable to VoiceOver (Options had labelled the whole card "Close").
- `mobile/favorites/labels` `favoritesLabels(t, formatters, zoneKey)`: the 我的最愛 label set, identical in all three apps.
- `mobile/personalization/for-you-refresh` `refreshForYou()`: the 今日提醒 roll-and-compare step (favorites + often viewed → stored two-day marks → changes), with storage injected.

## 0.43.0

- `PriceTrendChart` (+ `recentCloses`, `chartDomain`): the 30-day trend chart at the top of the stock page, which US and TW carried as identical copies (with an identical test). The app passes its number formatter (`formatNumber`) and its three alert-line colours (`alertColors`); strings `chart.trend.*` are kit strings.
- `SparkLine` (+ `sparkPoints`): the sparkline all three apps carried, merged: TW's endpoint dot is `endpoint`, Options' standalone summary is `accessibilityLabel`.

## 0.42.0

- Settings parts each app carried as an identical copy: `AnalyticsIdLine` (analytics instance id with Copy at the bottom of About), `AppUserIdRow` (purchases App User ID, tap to copy, confirms in the app modal) and `SwitchRow` (labelled switch with switch role and checked state, as Options had). App wiring comes in as props: `loadId`, `copy` (expo-clipboard). Kit strings `about.analyticsId*`, `settings.appUserId*`.

## 0.41.2

- `SmartList`: the pinned section title now follows the measured position of each section header cell (`CellRendererComponent` layout), for fixed and self-sizing rows alike. 0.41.1 removed the early switch, but positions still came from estimated heights (fixed rows) or from the first "viewable" item hidden under the pinned bar (self-sizing rows, e.g. TW Signals), so on Android the title could lag a section behind. `pinnedSectionAt()` is the pure rule; `currentSectionAt()` is removed.

## 0.41.1

- `SmartList` (industry-grouped lists, e.g. Signals): the pinned bar's section title switched one header-height too early, so for a short scroll the same title showed twice — the pinned copy and the real header right below it (seen on TW Signals, Android walkthrough 2026-12-04). A section now becomes current when its header reaches the bottom of the pinned chip row, where the chip jump already puts it. `currentSectionAt()` is the pure rule, with tests.

## 0.41.0

- `AiSummaryTile`: the AI summary tile each app carried as a near-identical `AiSummarySection` (with near-identical tests). One tile with a label, a one-line teaser over a faded placeholder (no AI text is mounted before the reveal) and one explicit button; when a rewarded ad is ready the button says "Watch ad to unlock" and the ad starts only from that tap. Readiness is rechecked every 2 s, at most 30 times. After the reveal the tile unfolds (320 ms, instant with Reduce Motion) and folds back; a new identity, language or text closes it at once, and a late reward completion for old content cannot open new content. Chinese summaries open on up to three key points with the full text one tap further.
- The app keeps its ad and purchase wiring: `reveal` ({ offersAd, request, onRevealed } — the app's ad module or adapter), `removeAds` (read at tap time; null when purchases are off), `removeAdsLink`, `footer` (content-language note) and `renderBody` (the app's markdown renderer). The kit imports no ad module; the ad-policy-guarded files are unchanged.
- Kit strings `aiSummary.*` (English defaults; apps translate through their own keys).

## 0.40.0

- `TapHint`: the tap affordance on every tappable card (kit `Tile`, `ActionCard`, signals, options-flow and favorites cards) is now a 22-pt dot tinted with the app's accent (14 % on dark cards, 10 % on light) with an accent chevron, instead of a grey 「›」 glyph. The chevron nudges 1.5 pt right while the card is pressed. It stays decorative: hidden from screen readers, never takes the touch, and overhangs its row by 3 pt so rows keep their height. `color` is now optional and means the accent (default: the kit theme's accent); callers no longer pass `textMuted`. `tapHintFill()`, `TAP_HINT_SIZE`, `TAP_HINT_NUDGE` are exported.
- `PressableCard` tracks its own pressed state and shares it with its children.

## 0.39.0

- `AppStartupSurface`: the launch surface each app carried as an identical copy (with an identical test). A painted copy of the native splash stays over the app, and under a native app-open ad, until the content has laid out; then it fades out (200 ms, instant with Reduce Motion). Content mounts only once `ready` and is hidden from touch and screen readers while covered. The app-specific parts are props: `backgroundColor` (app.json splash colour), `icon`, `appName` and `hideSplash` (expo-splash-screen `hideAsync`), so the kit gains no dependency. It works outside DappGoUIProvider.
- `PoweredByDappGo`: the "Powered by DappGo · AI Automation" footer, through the kit theme (muted text, gold brand) and reading scale; Options' copy did not scale with the reading size before.
- Kit strings `brand.poweredBy`, `brand.dappgo`, `brand.aiAutomation`.

## 0.38.0

- `ScreenScroll`: a `systemSafeArea` prop (`{ top, bottom, tabBar? }`) for full-screen pages. On iOS the system then adds the safe areas (`contentInsetAdjustmentBehavior="automatic"`) and `ScreenScroll` takes them out of the content padding and the RefreshControl's `progressViewOffset`, and sets `topInset`. Android keeps "never" and the padding as written. Screens write their padding as if they owned the safe areas and pass their insets. Reason: on RN 0.81 / iOS 27 "never" was not always honoured, and iOS added the top safe area on top of the screen's own padding on some cold launches (a 62-pt blank band under the header on the Options and US dashboards). `systemSafeAreaPlan()` is the pure rule behind it.

## 0.37.0

- `mobile/ads/admob-consent`: `createAdMobConsent(deps)`, the GDPR/UMP + ATT consent core each app carried as `src/ads/admob.native.ts` (byte-identical in US, TW and Options), with its tests (`admob-consent`, `-form-once`, `-privacy-options`). The app injects `canUseAppAds`, `canRequestAdsForEntitlement`, its analytics switch (`createAnalyticsConsent` instance), `loadNativeAdsApi` (null in Expo Go, else `require('react-native-google-mobile-ads')`) and `umpDebugEnv` (literal `process.env.EXPO_PUBLIC_*` reads). Creating it subscribes to the analytics switch and, on iOS, registers the AppState listener, so apps call it at the top level of `admob.native.ts`, exactly where the old module ran those side effects. The UMP re-present guard (form only on cold start / real background trip, App Review 2.1(a)) is unchanged. `umpDebugOptions(env)` is exported as a pure function.

## 0.32.0

- `ScreenScroll` / `useScrollChrome`: a `topInset` option. When iOS adds the top safe area to a scroll view (`contentInsetAdjustmentBehavior="automatic"`), the resting top is y = -topInset, so 「回到頂部」 now scrolls there instead of y = 0, which left the first 62 pt under the header. Default 0 keeps the old behaviour. (Options dashboard blank-band fix.)

## 0.28.0

- `LoadingOverlay`: the cold-start loading layer (wordmark that breathes, gold underline sweep, tagline) that each app carried. It now runs on React Native `Animated` with the native driver instead of Reanimated, so the kit gains no dependency. It respects Reduce Motion, fades out over 320 ms, then unmounts. It is a polite progress region for screen readers and ignores touches while fading. Sizes follow the reading scale; the mark grows up to 1.25× on wide screens (`overlayScale`), and `viewportWidth` lets foldables pass their pane width.

## 0.26.0

- `Tile`, `TileGrid`, `TileSection`, `TileRow`: the dashboard tile family, which each app carried as an almost identical copy (with identical tests). Sizes follow the app's reading scale from the provider. `TileRow` has the union of the copies' props (`valueColor`, `valueWidth`), and the pressed colour is `cardElevated` everywhere.
- `useTileText()` and `tileTextStyles(readingScale)`: the TILE_TYPE text styles. The function returns plain objects, so apps can keep a module-level `tileText` for StyleSheets that spread it.
- `useActionCardTheme()`: the app's colours for the shared ActionCard.
- `TILE_GAP`, `TILE_RADIUS`, `tileRowHeight`.

## 0.24.0

- `DappGoModal`, `DappGoModalHost`, `showDappGoModal`, `closeDappGoModal`, `useDappGoModalStore`: the app-wide confirmation/feedback modal that each app carried as an identical copy (component, host, store and store test). The store keeps the zustand API the apps and their tests use (`getState`, `setState`, `subscribe`, selector hook) without adding zustand to the kit.
- Fixes on the way: the default Close button called `onClose` twice; a warning icon is now amber (it was red, the same as an error), matching NoticeBar; button labels pick black or white from the fill colour (`readableOn`), so a primary button is readable on every app's accent in both themes; the title is a heading for screen readers.
- `modalToneColor`, `modalActionColors`, `readableOn`, `DESTRUCTIVE_FILL`; kit string `common.loading`.

## 0.3.0

- Add bounded cold-start App Open tickets that wait for verified free access and consent, expire before content, and retain fullscreen ownership through native close/error.
- Use a five-minute active-use threshold and automatic fullscreen interval at natural page transitions; keep explicit AI summary rewarded admission and shared ownership.
- Add the `sectors_after_second` banner placement.
- Promote the previously hash-guarded AI summary rewarded policy into the shared source.

# Changelog

All notable changes to this project will be documented in this file.

Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versioning: [SemVer](https://semver.org/).

## 0.21.0

- `ScreenHeader` and `CollapsibleHeader`: the apps' two top bars in one place. Both use a 56pt row with a round back button (shown when `onBack` is set, labelled `common.back` unless `backLabel` is given), a title centred on the whole bar with a heading role, an optional subtitle and trailing actions. `ScreenHeader` sits in the layout under the safe area. `CollapsibleHeader` floats over content: its row slides away while the status-bar strip stays filled. Apps pass `topInset` (safe-area top), so the kit needs no safe-area or router dependency.
- `advanceHeaderScrollState`, `resetHeaderScrollState`, `headerContentTopPadding`, `HEADER_ROW_HEIGHT`, `HEADER_CONTROL_INSET`: the hide/show-on-scroll rules and content padding, which each app had copied together with their tests.
- `common.back` kit string.

## 0.20.0

- `NoticeBar`: data-state notice for offline and partial data. A soft tint with a coloured icon and heading-colour text replaces the solid red bar and the gold-bordered card. `placement="top"` fills the strip under the status bar; `inline` is a rounded row, and with `onPress` it becomes a button with a chevron. Red and amber match the stale-data dots.
- `Toast`: short confirmation ("Data updated") on the card surface with a coloured icon. It fades in, holds and fades out, then unmounts. With Reduce Motion it appears and disappears without fading. It never takes touches.
- `noticeColors`, `NoticeTone`, `TOAST_HOLD_MS`.

## 0.19.1

- `BackButton`: the chevron goes straight into the app's glass view. A flex wrapper inside `GlassView` was laid out at zero size on iOS and the chevron disappeared (caught on the iOS 27 simulator before any app shipped 0.19.0).

## 0.19.0

- `IconButton`: one round 44 pt icon button with `surface` (hairline, back), `tonal` (soft grey, close; same colours as the Pro paywall close) and `accent` (filled, lifted) looks. `iconButtonColors()` holds the colour rule.
- `BackButton`: chevron back button (RTL-aware) that uses the app's Liquid Glass when given and Reduce Transparency is off, else the `surface` IconButton.
- `DappGoUIProvider` gains an optional `glass` slot (`UIGlassRenderer`), so the kit never imports `expo-glass-effect`. `useReduceTransparency()` exported. Gallery row added.

## 0.18.0

- Quiet notes for all three apps (Owner chose the quiet US/TW style): `DisclaimerNote` (small hairline pill, info icon, muted text, reading-scale aware) and `StaleNote` (age dot, muted date, optional refresh button). Apps pass translated text in. `staleDotColor()` keeps the age dot a fixed amber / red so TW's red-for-up never reads as a warning. Added to the gallery.

## 0.17.1

- `Skeleton`: the sweep starts only after the band is measured and mounted; a band that attached to an already-running native-driver loop stayed still. On web the JS driver is used, because React Native Web plays a native-driver loop only once.
- `EmptyState` compact: `flexBasis: 'auto'`, so React Native Web no longer collapses it under the picks that follow (native layout unchanged).

## 0.17.0

- `Skeleton`: one loading placeholder for all three apps. It fades in, then a soft band in the app's own colour (`gold`: Options gold, US/TW accent) sweeps across; with Reduce Motion on it only breathes in opacity. Native-driver animation, `%` widths, `tone` (`base`/`surface`) and a stagger `delay`. Hidden from screen readers. `skeletonColors()` holds the colour rule. Added to the gallery.

## 0.16.0

- `SuggestedPicks`: "today's picks" for an empty favourites list. Each row says why it was picked (tone-coloured reason) with an optional metric, adds with one 44 pt tap and then reads "added"; "add all" adds only what is missing. Labels come from the app's i18n. Added to the gallery.

## 0.15.0

- UI kit batch 2: `Chip` / `ChipRow` / `SegmentedControl`, `MetricCard` / `MetricGrid`, `EmptyState`, `FadeIn`, plus `KitViewportContext` / `useIsTablet` for foldable-aware sizing.
- `KIT_PALETTES`: the three apps' brand palettes (Options indigo, US orange, TW gold; TW red-up) as kit tokens; each app guards that its colors.ts matches.
- Component gallery (`ui/kit/gallery/KitGallery`) and `npm run kit:gallery -- <app-checkout> <out-dir>`: a standalone web page with every kit component × 3 apps × light/dark.

## 0.14.0

- UI kit (`ui/kit`): one theme entry point `DappGoUIProvider` (app, palette, reading scale, translator, icon slot) and the first shared components `Card`, `PricePill`, `SectionHeader`. Styles are built once per theme (`createThemedStyles`); leaf components are memoised; animations stay at 200 ms and respect Reduce Motion.
- Pure style rules live in `ui/kit/styles.ts` and are tested in the node project.
- `ui/kit/testing`: `renderWithTheme(element, { app, isDark })` for component and screen tests without theme, i18n or icon mocks.
- Jest now runs two projects: `logic` (ts-jest, `*.test.ts`) and `ui` (React Native preset, `*.test.tsx`).

## 0.8.0

- 我的最愛 module: `mobile/favorites/model` (FavoriteInput/FavoriteView, days held, change since added, P/C heaviness, 最近有變化 / 加入後漲跌 / 今日漲跌 / 代號 sorts, visit snapshot) and `ui/favorites/Favorites` (上次之後 tile, FavoriteTile with the user's record and tags, FavoriteFacts for Options contract groups, sort chips, 最近看過).

## 0.7.2

- 估值區間 list: rows and group headers grow with Dynamic Type (up to 2×) so large text never clips; the search box grows instead of clipping its text.

## 0.7.1

- 估值區間 list: rows keep the page margin in the list; wider number column so P/E and yield fit.

## 0.7.0

- 估值區間 list: `mobile/valuation-list/model` (TW `MARKET.json` columnar table and `index.json` rows; search, zone tabs with counts, market / industry / yield / 處置·注意 filters, 偏離幅度 / 殖利率 / 本益比 / 代號 / 近期 sorts, 自選 rows, industry groups, fixed-height offsets, memoised selector) and `ui/valuation-list/ValuationList` (virtualized FlatList with fixed row height, memoised rows, debounced search, one-tap ☆ into the app's 我的最愛 store).

## 0.6.0

- New `ui/` subpath for shared React Native components (react / react-native are optional peer dependencies; pure-TS consumers are unaffected). Components take colours and text styles from the app, never import app code.
- 我的最愛 record (on-device only): `mobile/favorites/history` (price at add + 60-day backfill, last-visit snapshot, recently viewed, `sinceLastVisit` events).
- 選擇權量能: `mobile/options-flow/model` (P/C rows from open interest; switches to `flow_summary` volume when published; heat, sort, summary).
- 個股訊號 module: `mobile/signals/model` (SignalItem, summarizeSignals, selectSignals with search, filter and sort, filterCounts) and `ui/signals/SignalsOverview`, `ui/signals/FilterBar`.

## 0.5.2

- Add `packTiles` / `spanWidth`: tile grids fill every row (the last tile of a short row widens), so 3- and 4-column layouts never leave an empty slot.
- Add `advanceDecline` for the 漲跌家數 tile.
- Add `trendInsights` for the stock-detail 30-day chart: change, high/low, range position, biggest one-day move, moving average, volume vs median.

## 0.5.1

- Add `TILE_TYPE` tokens: one type scale for tiles, list rows, news rows and the stock-detail summary.
- Add `formatChangeText` / `changeToneColor` (moved from the apps' tile helpers).
- Add `buildValuationTile`, `parseMarketValuationSummary` and `parseRiskNotices` for the dashboard valuation tile and the TW risk tile (TW `dappgo_tw_market_v1` contract).

## 0.5.0

- `utils/tile-grid`: column count by usable width (2 / 3 / 4 at 400 and 600 pt) and tile widths for `small` and `wide` tiles, for the Control-Center style dashboards and foldable/iPad reflow.
- `utils/price-direction`: `priceDirection()`, `directionTone()` and `MARKET_COLOR_CONVENTION` (Taiwan red-up, US green-up).
- `utils/watchlist-strip`: `pickWatchlistStrip()` picks the first watchlist stocks with a quote, or popular stocks to add when the watchlist is empty.

## 0.4.10

- `mobile/purchases/pro`: DappGo Pro subscription state from RevenueCat CustomerInfo (`pro` entitlement), a 72-hour offline trust window, stored-snapshot validation, subscription package lookup, and `canRequestAdsWithPro` (Pro also removes ads). Additive; the ad-free policy is unchanged.
- `mobile/valuation/valuation-v2`: types and parsers for the valuation v2 subscription payload, hub ranking and filters, zone counts, zone-crossing alert detection for tracked stocks, and the advice-wording list apps test their strings against.

## 0.4.9

- Ad unit resolvers take an optional `isPhysicalDevice` (expo-device `isDevice`). `false` (emulator/simulator) always resolves the Google test unit, even in a production store build, so release QA, store review and test-lab traffic stays out of production AdMob reports. Omitted keeps the previous build-based decision.

## 0.4.4

- Research-toned signal labels (Owner decision 2026-11-18): verdict labels read 偏多訊號 / 溫和偏多 / 中性 / 溫和偏空 / 偏空訊號 (en: Bullish signal / Mildly bullish / Neutral / Mildly bearish / Bearish signal) instead of 買進 / 持有 / 觀望 / 避開 / 賣出. Verdict explanations describe what the model sees instead of telling the reader to buy, sell or hold. Signal logic and engine data are unchanged.
- Add `mobile/utils/signal-wording` `neutralizeSignalText()` to reword engine one-liners such as 「今日 2 檔買進 / 5 檔賣出」 at display time.

## 0.4.3

- AI summary reveal: `aiSummaryRevealOffersAd()` tells the reveal control when the next slide offers a rewarded ad, and `SummaryRewardOffer.optedIn` marks a slide that was labelled as watching an ad so the native layer skips the second prompt.

## [Unreleased]

### Added

- Remove-ads intro: `shouldOpenAdFreeIntro()` / `recordAdFreeIntroShown()` open the full remove-ads sheet once per install after the first full-screen ad closes; persisted nudge state gains `introShownAt` (older state parses with `null`). New analytics source `auto`.
- 

### Changed
- 

### Fixed
- 

## [0.4.2] - 2026-11-04

### Changed
- Allow foreground iOS ad requests after ATT denial or unavailability, using non-personalized ads unless personalization is authorized.

## [0.1.0] - 2026-05-05

Initial documented release. Backfilled from git history.

### Added
- Initial scaffold of shared TypeScript utilities for the DappGo Stocks family.
- Shared formatters utility (price / percent / volume / market cap / date).
- Shared design tokens (spacing / typography / divider).
- Verdict-explainer (locale-aware verdict + signal narration).
- News-sentiment classifier (zh-TW + en-US).
- News-source-reputation classifier (tier1 / tier2 / tier3 + emoji + locale labels).
- Highlight-markers util (strip / parse / count bold / italic / mark).
- Contribution-bars + percentage-bar utilities.
- Chart-axis utility (`priceAxisTicks` / `dateAxisLabels` / `scaleLinear` / `niceCeiling` / `niceFloor`).
- Commentary-cleanup post-processor for AI text.
- `summarize-ticker` (oneLine / twoLine / detailed + `hasFreshSignal`).
- Dashboard-summary aggregator (verdict counts + tone + `freshSignalSymbols`).
- Regime-display unifier (TW + US benchmark fields normalised).
- Feature-gating utility (gate / truncate / limit / `effectiveTier`).
- Shared screen-header types + helpers (`HEADER_HEIGHT` 56pt).
- Portfolio aggregator (sentiment + best / worst + avg P/E / yield + drawdown).
- Max-drawdown + relative-strength + risk-rating utilities.
- Typography polish + Anchored VWAP + tab badges + collapse-all + dev mode + ranking util.
- `DEFAULT_FIELDS_OPTIONS` exported from shared index.
