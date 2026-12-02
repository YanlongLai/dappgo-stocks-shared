# dappgo-stocks-shared

> **Part of the [DappGo Stocks family](https://github.com/YanlongLai/dappgo-stocks-meta) (14 sibling repos).**
> If you've never worked on this family before, read `~/git/dappgo-stocks-meta/CLAUDE.md` first — it's the canonical entry point.

## Family quick links
- Repo map: `~/git/dappgo-stocks-meta/docs/REPO_MAP.md` — what each repo does
- Dependency flow: `~/git/dappgo-stocks-meta/docs/DEPENDENCY_FLOW.md` — when changing X, also touch Y
- Architecture: `~/git/dappgo-stocks-meta/docs/ARCHITECTURE.md` — data flow + diagrams
- Conventions: `~/git/dappgo-stocks-meta/docs/CONVENTIONS.md` — TS / Python / commit standards

## This repo's role
**Tier 4** | **TypeScript 5.9 (no React, no RN)** | Pure-TS utilities shared by all 3 mobile apps. Single source of truth for verdict labels, formatters, days-until math, insider-direction classifier, SEC form colors, MA computation, sector aggregation, ticker aggregation, contribution bars, percentage bars, chart axis math, commentary cleanup, summarize-ticker, dashboard summary, regime display, design tokens.

- **Inputs**: nothing — leaves of the dependency tree.
- **Outputs**: `src/index.ts` barrel + per-module `package.json#exports`. Consumed by 3 apps via `file:../dappgo-stocks-shared`.
- **When to touch**: any logic used by ≥2 apps; new verdict label / insider classification / formatter; new design token.

## Sibling repos commonly edited together
- `~/git/dappgo-tw-stocks-app`, `~/git/dappgo-us-stocks-app`, `~/git/dappgo-options-app` — all 3 link this via `file:`.
- `~/git/dappgo-stocks-meta` — `scripts/sync-shared.sh` mirrors files into apps' `src/utils/` for legacy migrating call sites.

> After every change here, restart Metro in any open app or run `~/git/dappgo-stocks-meta/scripts/sync-shared.sh`. If your change ripples to sibling repos, see `DEPENDENCY_FLOW.md`.

## Local commands

```bash
pnpm test               # jest (ts-jest preset, ~380 tests)
pnpm exec tsc --noEmit  # type gate
```

> Family standard is `pnpm` (matches `dappgo-stocks-schema` / `dappgo-stocks-mcp`
> which already commit `pnpm-lock.yaml`). Run `pnpm install` once to generate
> `pnpm-lock.yaml` for this repo if it's not yet present.

---

## What this is

A standalone npm package containing pure-TS helpers (no React, no React
Native dependencies) that ALL 3 DappGo apps consume. See `src/index.ts`
for the barrel export.

## Before you touch any code

1. Each util MUST have a matching `<name>.test.ts` next to it
2. Tests: `*.test.ts` run in the `logic` jest project (ts-jest, node); `*.test.tsx`
   run in the `ui` project (React Native preset) and render with
   `renderWithTheme` from `ui/kit/testing`. Keep rules in pure `.ts` files so
   most tests stay in `logic`.
3. `src/mobile`, `src/tokens` and the root utils stay pure TS. React Native code
   lives only under `src/ui`; kit components read the theme through
   `useUITheme()` and never import an app's theme.
4. **NEVER add `react` / `react-native` / `zustand` / any React-hook
   library to `dependencies` OR `devDependencies`.** Even devDeps land
   in `node_modules/` and Metro will bundle TWO copies of React (one
   from here, one from each consumer app), causing a runtime crash:
   `Cannot read property 'useCallback' of null`. If a peer is truly
   required, list it in `peerDependencies` with
   `peerDependenciesMeta.optional: true` and skip its install locally.
   Validation: `ls node_modules/react/package.json` must NOT find the
   file. See [postmortem 2026-05-23](../dappgo-stocks-meta/docs/postmortems/2026-05-23-shared-dual-react-crash.md).

## Seeing the UI kit

`pnpm kit:gallery <app-checkout> <out-dir>` builds a static page with every
kit component in each app's palette, light and dark (it borrows the app's
node_modules for react-native-web, esbuild and the Ionicons font). Add every
new kit component to `src/ui/kit/gallery/KitGallery.tsx`.

## Before you finish

**MANDATORY guard against the dual-React class of bug:**

```bash
# Must NOT exist — fail the commit if either does
[ ! -e node_modules/react ] && [ ! -e node_modules/zustand ] || {
  echo "✗ dual-React risk: react/zustand leaked into node_modules"
  exit 1
}
```


```bash
pnpm exec tsc --noEmit
pnpm exec jest
```

## Sync to consumer apps

After committing here, run from `dappgo-stocks-meta`:

```bash
cd ~/git/dappgo-stocks-meta
./scripts/sync-shared.sh
```

This copies the updated files into apps' `src/utils/` directory (legacy
migration aid; new call sites import directly via `file:` link).
