# Developer Guide

This guide is for contributors and anyone who wants to extend the Asia Backpacking Trip Planner. It covers the architecture, project layout, state management, and step-by-step recipes for adding a new sub-score, hard constraint, region, transport route, optimizer operation, and map mode.

> **A note on "Section X" / "Table Y" / "§X" comments:** Throughout the source code (`src/lib/engine/`, `src/lib/data/`, `src/types/`) you'll see comments referencing sections and tables of an **original architecture specification** that predates this repository (e.g. `// W — Weather Score (Section 7.3)`, `// Social scene data — Section 5.4, Table 12 of the spec.`, `// v3.0 §14.4`). That spec is **not checked into the repo**. The references are kept for historical traceability — they tell you which section of the original design document a given module implements. Treat them as breadcrumbs to the design rationale, not as canonical documentation. If you're trying to understand what a module does, read the code; the inline comments next to each calculation are self-contained and don't require the spec.

---

## Table of contents

1. [Architecture overview](#architecture-overview)
2. [Project structure](#project-structure)
3. [State management](#state-management)
4. [v5 architecture additions](#v5-architecture-additions)
5. [Scoring engine](#scoring-engine)
6. [Hard constraints](#hard-constraints)
7. [Data sources](#data-sources)
8. [Optimizer](#optimizer)
9. [Data overrides](#data-overrides)
10. [RegionDetailView component structure](#regiondetailview-component-structure)
11. [Adding a new map mode](#adding-a-new-map-mode)

---

## Architecture overview

The app is a strict three-layer architecture. Each layer depends only on the layer below it, and the bottom two layers are pure functions with zero side effects — which makes them trivially testable.

```
┌─────────────────────────────────────────────────────────┐
│  UI Layer (src/components/)                             │
│  shell/  (Sidebar, TopBar, StatusBar, CommandPalette,   │
│           RegionPanel)                                  │
│  views/  (Map, Itinerary, Score, Weather, Transport,    │
│           Budget, Settings, Optimize, Examples,         │
│           Compare, Docs)                                │
│  data/   (8 data editors + JsonImportExport)            │
│  ui/     (shadcn primitives)                            │
├─────────────────────────────────────────────────────────┤
│  Store Layer (src/stores/)                              │
│  itineraryStore  — visits, dates, settings, undo/redo   │
│  scoreStore      — debounced score result, best-seen    │
│  uiStore         — active view, map state, modals       │
│  dataOverridesStore — 8 override sub-records            │
├─────────────────────────────────────────────────────────┤
│  Engine Layer (src/lib/engine/) — pure functions        │
│  scoring/index.ts       — 9-axis scoreItinerary         │
│  constraints/           — 8 hardConstraints             │
│  optimization/          — greedy, SA, GA, neighborhood  │
├─────────────────────────────────────────────────────────┤
│  Data Layer (src/lib/data/)                             │
│  regions, weather (576), transport, festivals,          │
│  costs, visas, activities, social, examples             │
│  effective.ts — merges defaults + overrides (cached)    │
└─────────────────────────────────────────────────────────┘
```

The engine is **strictly pure** — same inputs yield same outputs — and reads only from the merged `DataBundle` produced by `getEffectiveDataBundle()`. The stores are loosely coupled: `itineraryStore` mutates visits and calls `scoreStore.recompute`; `scoreStore` subscribes to `dataOverridesStore` to recompute on data edits.

**Key invariant:** the engine never imports from `src/components` or `src/stores`. It receives a `DataBundle` and `UserSettings` as arguments and returns a `ScoreResult`. This means you can run the entire scoring pipeline in a Node script or a test without booting React.

The only place the engine touches the outside world is via `getEffectiveDataBundle()` in `src/lib/data/effective.ts`, which reads the overrides store — but even that is called by the UI layer (the `scoreStore`), not by the engine itself.

---

## Project structure

```
my-project/
├── src/
│   ├── app/                      # Next.js App Router
│   │   ├── layout.tsx            # Root layout, theme provider, toaster
│   │   ├── page.tsx              # Main page shell (sidebar + canvas)
│   │   ├── globals.css           # Tailwind 4 + design tokens
│   │   └── api/route.ts          # API route (placeholder)
│   │
│   ├── components/
│   │   ├── shell/                # App shell: TopBar, Sidebar, StatusBar, CommandPalette
│   │   ├── planner/              # Core planner UI
│   │   │   ├── MapCanvas.tsx     # Leaflet map
│   │   │   ├── Timeline.tsx      # Itinerary timeline (DnD)
│   │   │   ├── ScorePanel.tsx    # Score breakdown
│   │   │   ├── ControlBar.tsx    # Top control bar
│   │   │   ├── ConstraintBanner.tsx
│   │   │   ├── RegionDetailModal.tsx
│   │   │   ├── SettingsPanel.tsx
│   │   │   ├── WeatherView.tsx
│   │   │   ├── TransportView.tsx
│   │   │   └── BudgetView.tsx
│   │   ├── views/                # v3 sidebar views (MapView, ItineraryView, …)
│   │   ├── ui/                   # shadcn/ui primitives (button, dialog, slider, …)
│   │   └── theme-provider.tsx    # next-themes wrapper
│   │
│   ├── stores/                   # Zustand stores
│   │   ├── itineraryStore.ts     # visits + history + settings
│   │   ├── scoreStore.ts         # debounced recompute, best-seen tracking
│   │   ├── uiStore.ts            # active view, map viewport, overlays, saved itineraries
│   │   └── dataOverridesStore.ts # user data overrides (8 sources)
│   │
│   ├── lib/
│   │   ├── engine/               # Pure-function engine
│   │   │   ├── scoring/index.ts        # 9 sub-scores + total + recommendations (881 lines)
│   │   │   ├── constraints/hardConstraints.ts  # 8 HCs
│   │   │   └── optimization/
│   │   │       ├── greedySearch.ts
│   │   │       ├── simulatedAnnealing.ts
│   │   │       ├── geneticAlgorithm.ts
│   │   │       ├── neighborhood.ts     # 8 operations, shared by all 3 algorithms
│   │   │       └── runner.ts           # async chunked runner hook
│   │   │
│   │   ├── data/                 # Static data + effective-data merger
│   │   │   ├── regions.ts        # 24 TravelRegion records
│   │   │   ├── weather.ts        # 24×24 WeatherRecords (12 months × 2 halves)
│   │   │   ├── transport.ts      # TransportRoute[] (directed edges)
│   │   │   ├── festivals.ts      # FestivalEvent[]
│   │   │   ├── costs.ts          # CostRecord per region
│   │   │   ├── visas.ts          # VisaRequirement[] + findVisa helper
│   │   │   ├── activity.ts       # 12-dim ActivityScoreRecord per region
│   │   │   ├── social.ts         # SocialScoreRecord per region
│   │   │   ├── effective.ts      # merges defaults + overrides → DataBundle
│   │   │   └── index.ts          # DATA_BUNDLE + re-exports
│   │   │
│   │   ├── utils/                # date, geo (haversine, backtracking), format
│   │   ├── utils.ts              # cn() class merger
│   │   └── db.ts                 # Prisma client (not used by planner core)
│   │
│   ├── hooks/                    # use-mobile, use-toast
│   └── types/index.ts            # ALL TypeScript interfaces, defaults, constants
│
├── docs/                         # This documentation suite
├── public/                       # logo.svg, robots.txt
├── prisma/schema.prisma          # Prisma schema (project scaffold)
├── package.json
└── tsconfig.json
```

**Conventions:**

- All types live in `src/types/index.ts`. Don't scatter interfaces across components.
- The `@/` path alias maps to `src/`.
- Engine functions are pure: given the same `(visits, tripStartDate, data, settings)` they always return the same `ScoreResult`.
- UI components read stores via hooks (`useItineraryStore`, `useScoreStore`, `useUIStore`, `useDataOverridesStore`) and never mutate store state directly — they call action methods.

---

## State management

Four Zustand stores, each persisted to `localStorage` via the `persist` middleware.

### `itineraryStore` — `src/stores/itineraryStore.ts`

Owns the current itinerary and everything needed to score it.

| Field | Type | Purpose |
| --- | --- | --- |
| `tripStartDate` | `string` (ISO) | First day of the trip. All visit dates are derived from this. |
| `visits` | `RegionVisit[]` | Ordered list of region visits. |
| `history` | `RegionVisit[][]` | Undo stack. |
| `historyIndex` | `number` | Pointer into `history` for undo/redo. |
| `settings` | `UserSettings` | Weights, activity interests, budget, passport, risk tolerance, overrides, constraint overrides, festival weights. |

Key actions: `addVisit`, `insertVisitAtIndex`, `removeVisit`, `reorderVisits`, `moveVisit`, `setVisitDuration`, `setVisitGap`, `duplicateVisit`, `clearItinerary`, `loadItinerary`, `autoOrderByGeography`, `autoOrderByWeather`, `autoOrderByFestival`, `reverseOrder`, plus undo/redo helpers.

Every mutating action pushes to `history` (capped at ~50 entries) so ⌘Z/⌘Y work everywhere.

### `scoreStore` — `src/stores/scoreStore.ts`

Owns the current `ScoreResult` and recomputes it (debounced 200 ms) whenever the itinerary or settings change.

| Field | Type | Purpose |
| --- | --- | --- |
| `result` | `ScoreResult` | Latest score (sub-scores, auxiliary metrics, violations, recommendations). |
| `isComputing` | `boolean` | True while a debounced recompute is pending. |
| `bestSeen` | `ScoreResult \| null` | Highest-scoring result observed this session. |
| `bestSeenVisits` | `RegionVisit[] \| null` | The visits that produced `bestSeen`. |

`recompute(visits, tripStartDate, settings)` calls `scoreItinerary` against `getEffectiveDataBundle()`. `computeNow(...)` is the synchronous variant (used by the optimizer).

### `uiStore` — `src/stores/uiStore.ts`

Owns all UI state: active sidebar view, map viewport/overlays, modals, optimizer progress, compare mode, and saved itineraries (up to 10). The v5 release adds two new pieces of state here: `mapMode` (Planning vs Itinerary) and `hiddenRegions` (a `Set<RegionId>` of regions the user has discarded).

Persisted fields (via `partialize`): `activeView`, `sidebarCollapsed`, overlay toggles, `tileLayer`, `legendCollapsed`, `mapMode`, `hiddenRegions` (serialized as a plain `string[]` because `Set` is not JSON-serializable — rehydrated back to a `Set` in the `merge` callback), `savedItineraries`. Everything else is session-only. The storage key is `abp-ui-v5`.

The v5-specific actions on `uiStore` are:

| Action | Purpose |
| --- | --- |
| `setMapMode(mode)` | Set the current map mode ("planning" or "itinerary"). |
| `toggleMapMode()` | Flip between the two modes. |
| `toggleRegionHidden(id)` | Add or remove a single region from the hidden set. |
| `setHiddenRegions(ids[])` | Replace the entire hidden set. |
| `clearHiddenRegions()` | Empty the hidden set (used by the map's "Show all" button). |
| `isRegionHidden(id)` | Read-only predicate; useful in selectors. |
| `openRegionDetail(id)` | Set `isRegionDetailOpen = true`, set `selectedRegionId`, and switch `activeView` to `"region-detail"` (a v5 AppView). |
| `closeRegionDetail()` | Set `isRegionDetailOpen = false`. |
| `openRegionPanel(id)` / `closeRegionPanel()` | Manage the side-by-side Region panel (slide-in). |

### `dataOverridesStore` — `src/stores/dataOverridesStore.ts`

Holds user-supplied modifications to the default datasets. Eight sub-stores (one per data source), each with `setOverride`, `clearOverride`, and (for weather) `importDataset` / `exportDataset`. See [Data overrides](#data-overrides) below.

---

## v5 architecture additions

The v5 release adds three architectural pieces on top of the v4 baseline: a new sidebar view (`region-detail`), a new `MapMode` type with its store fields, and a `hiddenRegions` set that flows from `uiStore` all the way down into the optimizer's neighborhood operations.

### `MapMode` type

Defined in `src/types/index.ts`:

```ts
export type MapMode = "planning" | "itinerary";
```

Two values, no third option. Adding a third mode is documented under [Adding a new map mode](#adding-a-new-map-mode) below.

### `hiddenRegions` in `uiStore`

The hidden set is a `Set<RegionId>` so membership checks are O(1) in selectors:

```ts
hiddenRegions: Set<RegionId>;
```

Persisted via Zustand's `persist` middleware. Because `Set` is not JSON-serializable, the `partialize` callback converts it to an array on the way out and the `merge` callback rehydrates it back into a `Set`:

```ts
// On write (partialize):
hiddenRegions: Array.from(s.hiddenRegions),

// On read (merge):
if (Array.isArray(persisted?.hiddenRegions)) {
  merged.hiddenRegions = new Set(persisted.hiddenRegions);
}
```

See [data-schemas.md → `hiddenRegions` persistence format](data-schemas.md#hiddenregions-persistence-format) for the exact JSON shape stored under `localStorage["abp-ui-v5"]`.

### `region-detail` AppView

The `AppView` union type gained a new member in v5:

```ts
export type AppView =
  | "map" | "itinerary" | /* … existing views … */
  // v4.0 — AI Planning Assistant
  | "ai-assistant"
  // v5.0 — Region detail view
  | "region-detail";
```

The view is rendered by `src/app/page.tsx`'s `ActiveView` switch:

```tsx
{activeView === "region-detail" && <RegionDetailView />}
```

`RegionDetailView` is lazy-loaded from `src/components/views/RegionDetailView.tsx` (see [RegionDetailView component structure](#regiondetailview-component-structure)).

### `hiddenRegions` flow into the optimizer

The hidden set has to make it from `uiStore` (main thread, React state) all the way down into the optimizer's `generateNeighbor` calls (which run either on the main thread via `setTimeout` chunking, or in a Web Worker). The flow is:

```
uiStore.hiddenRegions (Set<RegionId>)
    │
    ▼  (OptimizeView reads it via useUIStore)
useOptimizerWorker.run(algo, visits, …, hiddenRegions)
    │
    ├──[Worker supported]──▶  worker.postMessage({ …, hiddenRegions: Array.from(hiddenRegions) })
    │                              │
    │                              ▼  (worker reconstructs a Set)
    │                          optimizer.worker.ts: const hiddenSet = new Set(hiddenRegions)
    │                              │
    │                              ▼
    │                          simulatedAnnealing(…, { hiddenRegions: hiddenSet })
    │                          geneticAlgorithm(…, { hiddenRegions: hiddenSet })
    │                              │
    │                              ▼
    │                          generateNeighbor(…, hiddenRegions) / generateRandomNeighbor(…, hiddenRegions)
    │                              │
    │                              ▼
    │                          filterHidden(candidates, hiddenRegions)  ← drops hidden IDs
    │
    └──[No Worker fallback]──▶  runOnMainThread(…, hiddenRegions)
                                   │
                                   ▼  (same engine calls, same Set passed through)
                                   simulatedAnnealing(…, { hiddenRegions })
                                   geneticAlgorithm(…, { hiddenRegions })
```

**Key invariants:**

1. **The optimizer engine is still pure.** `hiddenRegions` is passed as an argument — the engine never reads from `uiStore` directly. That means you can unit-test the optimizer with an arbitrary hidden set without booting React.
2. **The Set is materialized in the worker.** `postMessage` uses structured clone, which serializes a `Set` as `{}` — so we convert to `string[]` on the way in (`Array.from(hiddenRegions)`) and reconstruct it inside the worker (`new Set(hiddenRegions)`). The `OptimizerWorkerRequest` type explicitly uses `string[]` for this reason.
3. **Only `insert_*` and `replace` consult the set.** `swap`, `random_swap`, `shift`, `duration`, and `remove` don't introduce new regions, so they ignore `hiddenRegions`. The `filterHidden` helper at the top of `neighborhood.ts` is the single chokepoint — every candidate list from `insert_acclim`, `insert_wishlist`, and `replace` passes through it.
4. **Greedy ignores `hiddenRegions` for now** — the `greedyLocalSearch` signature doesn't accept it. This is intentional: Greedy is the fast/deterministic pass that just polishes an existing itinerary; it doesn't introduce new regions except via `insert_*`/`replace` ops, which would normally be turned off for a Greedy run. (If you want to thread hiddenRegions through Greedy too, add the parameter to `greedyLocalSearch` and pass it into `generateNeighbor` — same pattern as SA/GA.)

### Pin rendering distinctions (MapView)

`MapView.tsx` (`src/components/views/MapView.tsx`) builds a different Leaflet `divIcon` HTML depending on the region's state. The four cases are:

| State | CSS class | Visual |
| --- | --- | --- |
| Visited (any mode) | `pin-visited` | Large, country-colored, white border, with a `pin-badge` numbered badge. |
| Available (Planning mode, not visited) | `pin-available` | Medium, country-colored, semi-transparent. |
| Faded (Itinerary mode, not visited) | `pin-faded` | Small, gray. |
| Hidden (any mode) | `pin-hidden` | Faint, dashed border. |

The CSS classes are styled in `src/app/globals.css`. Route lines (`route-line`) and transport midpoints (`transport-midpoint`) only render in Itinerary mode (or when the Transport layer overlay is explicitly toggled on in Planning mode).

---

## Scoring engine

The scoring engine lives in `src/lib/engine/scoring/index.ts` (~880 lines). It exports one pure function:

```ts
export type ScoreItinerary = (
  visits: RegionVisit[],
  tripStartDate: string,
  data: DataBundle,
  settings: UserSettings,
) => ScoreResult;
```

### Pipeline

```
visits + data + settings
        │
        ▼
┌─────────────────────────┐
│ 1. Hard constraints     │  evaluateHardConstraints() → { blockViolations, warnings, blocked }
│    (HC-01 … HC-08)      │  If any BLOCK fires, score is still computed but flagged blocked.
└────────────┬────────────┘
             ▼
┌─────────────────────────┐
│ 2. Auxiliary metrics    │  distance, transport legs, costs, countries, peak/off days…
└────────────┬────────────┘
             ▼
┌─────────────────────────┐
│ 3. 9 sub-scores         │  weather, transport, cost, social, activity,
│    (each 0.0–1.0)       │  diversity, risk, festival, visa
└────────────┬────────────┘
             ▼
┌─────────────────────────┐
│ 4. Weighted total       │  Σ(weight_i × subScore_i), weights normalized to 1.0
└────────────┬────────────┘
             ▼
┌─────────────────────────┐
│ 5. Recommendations      │  generated from low sub-scores and BLOCK suggestions
└─────────────────────────┘
```

Each sub-score is a separate function (e.g. `weightedWeatherScore`, `computeTransportScore`, `computeDiversityScore`) that takes `visits`, `data`, `settings` and returns a number in `[0, 1]`. The top-level `scoreItinerary` orchestrates them and assembles the `ScoreResult`.

### How to add a new sub-score

Let's say you want to add a 10th sub-score, **Sustainability** (e.g. rewards train/ferry over flights).

1. **Extend the types** in `src/types/index.ts`:
   - Add `sustainability: number;` to `ScoringWeights` (and update the invariant comment — weights still sum to 1.0).
   - Add `sustainability: number;` to `ScoreResult`.
   - Add `sustainability: 0.0X` to `DEFAULT_WEIGHTS` (renormalize the others so the sum stays 1.0).
   - Add a label to `SUB_SCORE_LABELS` and a description to `SUB_SCORE_DESCRIPTIONS`.

2. **Implement the scoring function** in `src/lib/engine/scoring/index.ts`:
   ```ts
   function computeSustainabilityScore(
     visits: RegionVisit[],
     data: DataBundle,
     settings: UserSettings,
   ): number {
     // reward train/ferry legs, penalize flights
     // return a value in [0, 1]
   }
   ```

3. **Wire it into `scoreItinerary`**:
   ```ts
   const sustainability = computeSustainabilityScore(visits, data, settings);
   // ...
   const total = clamp(
     weather * w.weather +
     transport * w.transport +
     // ... existing sub-scores ...
     sustainability * w.sustainability,
     0, 1,
   );
   return { total, weather, transport, /* ... */, sustainability, auxiliary, warnings, blockViolations, recommendations, blocked };
   ```

4. **Expose it in the UI**: add a bar to `ScorePanel.tsx` and an editable weight slider in `SettingsPanel.tsx`. Both already iterate over `SUB_SCORE_LABELS`, so if you registered the label in step 1 they may pick it up automatically.

5. **Test it**: write a unit test that calls `scoreItinerary` with a known itinerary and asserts the new sub-score falls in the expected range.

That's it — no other file needs to know about the new axis.

---

## Hard constraints

Hard constraints live in `src/lib/engine/constraints/hardConstraints.ts`. The exported entry point is:

```ts
export function evaluateHardConstraints(
  visits: RegionVisit[],
  data: DataBundle,
  settings: UserSettings,
  totalEstimatedCost = 0,
): { blockViolations: ConstraintViolation[]; warnings: ConstraintViolation[]; blocked: boolean };
```

### Evaluation order

BLOCK-level constraints (HC-01, HC-02, HC-03) are evaluated in order and **short-circuit on the first BLOCK** — subsequent constraints are not checked. WARN-level constraints (HC-04–HC-08) are all evaluated and collected into `warnings`.

### The 8 constraints

| ID | Severity | Check |
| --- | --- | --- |
| HC-01 | BLOCK | Altitude jump: visit to a `requires_acclimatization` region preceded by a region < 2,000 m or with < 3 days gap. |
| HC-02 | BLOCK | Visa overstay: total days in a country > `visa.max_stay_days` for the user's passport. |
| HC-03 | BLOCK | Seasonal road closure: a transport leg with `seasonal_open_months` used in a closed month. |
| HC-04 | WARN | Trip too short: total days < 120. |
| HC-05 | WARN | Trip too long: total days > 210. |
| HC-06 | WARN | Minimum region duration: non-transit visit < 2 days. |
| HC-07 | WARN | Isolated high-risk region: `health_risk_score > 0.70` with no `health_risk_score < 0.40` region in prior 7 days. |
| HC-08 | WARN | Budget overrun: estimated cost > 125% of `budget_usd`. |

Every constraint checks `isOverridden(settings, "HC-XX")` first — users can disable any constraint in Settings.

### How to add a new hard constraint

Let's say you want to add **HC-09: Too Many Countries** (BLOCK if visiting more than 8 countries — logistical overload).

1. **Implement the check function** in `hardConstraints.ts`:
   ```ts
   function checkTooManyCountries(
     visits: RegionVisit[],
     data: DataBundle,
     settings: UserSettings,
   ): ConstraintViolation[] {
     if (isOverridden(settings, "HC-09")) return [];
     const countries = new Set<string>();
     for (const v of visits) {
       const region = data.regions[v.region_id];
       if (region) countries.add(region.country_code);
     }
     if (countries.size > 8) {
       return [{
         constraint_id: "HC-09",
         severity: "BLOCK", // or "WARN"
         message: `Visiting ${countries.size} countries — exceeds the 8-country logistical limit.`,
         affected_visit_ids: visits.map(v => v.visit_id),
         suggestion: "Consolidate by removing peripheral countries.",
       }];
     }
     return [];
   }
   ```

2. **Wire it into `evaluateHardConstraints`**:
   - If it's a BLOCK, add it alongside HC-01/02/03 with the same short-circuit pattern.
   - If it's a WARN, add it to the WARN section with the other `warnings.push(...)` calls.

3. **Expose the override** in `SettingsPanel.tsx` — the constraint overrides UI iterates over a fixed list; add `"HC-09"` to that list so users can disable it.

4. **Document it** in `docs/user-guide.md` (the constraints table) and update the count in `README.md` ("8 hard constraints" → "9").

---

## Data sources

All static data lives in `src/lib/data/`. Each file exports a typed constant. `src/lib/data/index.ts` assembles them into the `DATA_BUNDLE` and re-exports helpers.

| File | Export | Shape | Count |
| --- | --- | --- | --- |
| `regions.ts` | `REGIONS` | `Record<RegionId, TravelRegion>` | 24 |
| `weather.ts` | `WEATHER` | `WeatherRecord[]` | 24 × 24 = 576 (12 months × 2 halves per region) |
| `transport.ts` | `TRANSPORT` | `TransportRoute[]` | directed edges between regions |
| `festivals.ts` | `FESTIVALS` | `FestivalEvent[]` | curated events for the trip window |
| `costs.ts` | `COSTS` | `Record<RegionId, CostRecord>` | 24 |
| `visas.ts` | `VISAS` | `VisaRequirement[]` | per country × passport |
| `activity.ts` | `ACTIVITY` | `Record<RegionId, ActivityScoreRecord>` | 24 |
| `social.ts` | `SOCIAL` | `Record<RegionId, SocialScoreRecord>` | 24 |

See [docs/data-schemas.md](data-schemas.md) for the full TypeScript interface, field descriptions, and a sample record for each source.

### How to add a new region

> **Note:** The in-app **RegionsEditor** (`src/components/data/RegionsEditor.tsx`) can only **edit existing** regions (name, coordinates, elevation, budget, peak months). It cannot create brand-new regions, because it iterates over the static `REGION_LIST` from `src/lib/data/regions.ts`. Adding a brand-new region therefore requires editing the source data files directly (steps 1–7 below). Once the source files contain the new region, the RegionsEditor can be used to fine-tune its fields via overrides.

Let's say you want to add **Bali (ID-BALI)**.

1. **Add the region record** in `src/lib/data/regions.ts`:
   ```ts
   "ID-BALI": {
     region_id: "ID-BALI",
     country_code: "ID",
     region_name: "Bali",
     lat: -8.3405,
     lng: 115.0920,
     climate_zone: "tropical_monsoon",
     elevation_profile: "coastal",
     max_elevation_m: 3031,
     requires_acclimatization: false,
     health_risk_score: 0.25,
     connectivity_score: 0.9,
     peak_months: [5, 6, 7, 8, 9],
     shoulder_months: [4, 10],
     off_months: [11, 12, 1, 2, 3],
     recommended_duration_days: [10, 21],
     daily_budget_usd: [20, 45],
     attractions: "Ubud, rice terraces, surf, temples, Gili Islands",
     transport_connections: [],
   },
   ```

2. **Add weather data** in `src/lib/data/weather.ts` — add a `CLIMATE` profile for `"ID-BALI"` with 12 monthly averages. The generator will produce the 24 half-month records automatically.

3. **Add cost data** in `src/lib/data/costs.ts`:
   ```ts
   "ID-BALI": {
     region_id: "ID-BALI",
     dorm_usd: [6, 10], food_usd: [6, 12],
     local_transport_usd: [3, 8], activities_usd: [10, 25],
     daily_total_usd: [20, 45],
   },
   ```

4. **Add activity and social scores** in `activity.ts` and `social.ts` (12-dim and 7-field records respectively).

5. **Add visa data** in `visas.ts` if Bali's country (Indonesia) isn't already covered for the user's passport.

6. **Add transport routes** connecting Bali to neighboring regions (e.g. `TH-S_to_ID-BALI_flight_cheap`).

7. **Optionally add festivals** in `festivals.ts` (e.g. Nyepi).

8. **Test**: load the app, find Bali on the map, add it to an itinerary, and confirm the score computes without errors.

### How to add a new transport route

Add a new `TransportRoute` object to the `TRANSPORT` array in `src/lib/data/transport.ts`. Routes are directed — add the reverse separately if you want bidirectional travel. Use the existing `route_id` convention: `${from}_to_${to}_${type}`.

```ts
{
  route_id: "ID-BALI_to_TH-S_flight_cheap",
  from_region: "ID-BALI",
  to_region: "TH-S",
  transport_type: "FLIGHT_CHEAP",
  duration_hours: 4,
  cost_usd: 80,
  comfort_score: 0.6,
  scenic_value: 0.3,
  frequency: "daily",
  is_night_journey: false,
  requires_advance_booking: false,
  advance_booking_days: 0,
  booking_difficulty: 0.3,
  visa_requirements: "No additional visa required.",
  seasonal_open_months: null,
  notes: "AirAsia / Lion Air direct.",
}
```

The transport score and HC-03 (seasonal road closure) pick up new routes automatically — no engine changes needed.

---

## Optimizer

The optimizer lives in `src/lib/engine/optimization/`. Three algorithms share a common neighborhood definition and a common runner.

### Neighborhood operations — `neighborhood.ts`

Eight operations generate candidate neighbors from a given itinerary:

| Operation | Effect |
| --- | --- |
| `swap` | Swap two adjacent visits. |
| `random_swap` | Swap two visits at random positions. |
| `shift` | Adjust a visit's `gap_days_before` by ±7 days. |
| `duration` | Adjust a visit's `duration_days` by ±3 days. |
| `remove` | Remove a visit (respects must-go pins). |
| `insert_acclim` | Insert an acclimatization stop before a high-altitude visit (clears HC-01). |
| `insert_wishlist` | Insert a top-scored region not yet in the itinerary. |
| `replace` | Replace a visit with a geographically nearby alternative. |

`generateNeighbor(visits, data, op, i, tripStartDate)` returns all candidates for a given operation at index `i`. `generateRandomNeighbor(visits, data, allowedOps)` picks one at random — used by SA and GA's mutation step.

`effectiveScore(score: ScoreResult)` returns `score.total - 0.15 × blockViolations.length`, so the optimizer can rank BLOCK-ridden candidates without completely discarding them.

### Greedy — `greedySearch.ts`

`greedyLocalSearch(visits, tripStartDate, data, settings, options)`:

1. Score the current itinerary.
2. For each enabled operation, at each index, generate neighbors and score them.
3. Pick the best-improving neighbor. If none improves, stop.
4. Otherwise move to that neighbor and repeat, up to `maxIterations`.

Fast and deterministic. Good for a quick polish; gets stuck in local optima.

### Simulated Annealing — `simulatedAnnealing.ts`

`simulatedAnnealing(visits, tripStartDate, data, settings, options)`:

1. Initialize `current = initialVisits`, `best = current`, `temp = initialTemp`.
2. For each iteration:
   - Generate a random neighbor.
   - Score it. `ΔE = effectiveScore(neighbor) - effectiveScore(current)`.
   - If `ΔE > 0`, accept (move to neighbor). Else accept with probability `e^(ΔE / temp)`.
   - If the neighbor is better than `best`, update `best`.
   - Cool: `temp *= coolingRate`.
   - If `temp` drops below a threshold and we've been stuck, reheat.
3. Return `best` plus a history of best-score-over-time.

Parameters: `maxIterations`, `initialTemp`, `coolingRate`. The reheating schedule is internal.

### Genetic Algorithm — `geneticAlgorithm.ts`

`geneticAlgorithm(visits, tripStartDate, data, settings, options)`:

1. **Initialize** a population of `populationSize` individuals, each a mutated copy of the seed itinerary.
2. For each generation (up to `generations`):
   - **Evaluate** every individual's `effectiveScore`.
   - **Elitism**: carry the top `elitism` individuals forward unchanged.
   - **Selection**: tournament selection (pick `k` random individuals, keep the best) to choose parents.
   - **Crossover**: order-based crossover — take a contiguous slice of parent 1's region IDs, then fill the rest from parent 2 in order. This preserves relative visit ordering from both parents.
   - **Mutation**: with probability `mutationRate`, apply a random neighborhood operation (from the 8 above) to the child.
   - Replace the population with the new generation.
3. Return the best individual ever seen, plus top variants.

Parameters: `populationSize`, `generations`, `mutationRate`, `elitism`.

### Runner — `runner.ts`

`useOptimizerRunner()` is a React hook that runs the chosen algorithm in **chunked async steps** (via `setTimeout`) so the UI stays responsive and a live progress bar can render. It reports `{ isRunning, progress, currentBest, result, error }`. A `cancelRef` lets the user cancel mid-run.

> The runner uses `setTimeout` chunking rather than a Web Worker for bundler reliability — the effect (non-blocking UI with live progress) is identical.

### How to add a new neighborhood operation

Let's say you want to add a `merge` operation (merge two consecutive visits to the same country into one longer visit).

1. **Add the operation key** to `ALL_OPERATIONS` in `neighborhood.ts`:
   ```ts
   const ALL_OPERATIONS = [
     "swap", "random_swap", "shift", "duration",
     "remove", "insert_acclim", "insert_wishlist", "replace",
     "merge",
   ] as const;
   ```

2. **Implement the case** in `generateNeighbor`'s switch:
   ```ts
   case "merge": {
     if (i < visits.length - 1) {
       const a = visits[i], b = visits[i + 1];
       const ra = data.regions[a.region_id], rb = data.regions[b.region_id];
       if (ra && rb && ra.country_code === rb.country_code) {
         const merged: RegionVisit = {
           ...a,
           duration_days: a.duration_days + b.duration_days,
           // keep a's region, extend duration
         };
         const candidate = [...visits];
         candidate.splice(i, 2, merged);
         out.push({
           visits: candidate,
           description: `Merged ${a.region_id} + ${b.region_id} (${ra.country_code})`,
         });
       }
     }
     break;
   }
   ```

3. **Add a toggle** in the Optimizer panel UI — it iterates over the operation list, so if you registered the key it'll appear automatically. Add a human label.

4. **Test** all three algorithms with the new operation enabled and confirm they find improved solutions.

---

## Data overrides

User data overrides are managed by `dataOverridesStore` and merged with the static defaults by `getEffectiveDataBundle()` in `src/lib/data/effective.ts`. The scoring engine and all views read from this **effective** bundle, so overrides take effect within 200 ms.

### The effective data bundle pattern

```
            ┌─────────────────┐
            │  Static defaults │  (src/lib/data/*.ts)
            │  REGIONS, WEATHER│
            │  TRANSPORT, …    │
            └────────┬─────────┘
                     │ merge
            ┌────────▼─────────┐
            │  User overrides   │  (dataOverridesStore, persisted to localStorage)
            │  weather: {...}   │
            │  regions: {...}   │
            │  transport: {...} │
            │  festivals: …     │
            │  costs, visas,    │
            │  activity, social │
            └────────┬─────────┘
                     │
            ┌────────▼─────────┐
            │  Effective bundle │  getEffectiveDataBundle()
            │  (DataBundle)     │  cached 500 ms / until override snapshot changes
            └────────┬─────────┘
                     │ read by
        ┌────────────┴────────────┐
        ▼                         ▼
  scoreStore.recompute()    all data editor views
        │
        ▼
  ScoreResult → ScorePanel, ConstraintBanner, recommendations
```

### Merge semantics

Each source has its own merge function (`mergeRegions`, `mergeWeather`, …). They all shallow-merge per-record: `{ ...base[id], ...override[id] }`. The exceptions are:

- **Weather** — keyed by `${region_id}-${month}-${half}`. Overrides can replace an entire `WeatherRecord` or be merged field-by-field by the editor before calling `setWeatherOverride`.
- **Festivals** — supports `festivalAdded` (brand-new events) and `festivalRemoved` (IDs to filter out) in addition to field-level overrides on existing events.

### Cache invalidation

`getEffectiveDataBundle()` snapshots the overrides store (via `JSON.stringify`) on each call and caches the merged bundle for 500 ms or until the snapshot changes. `invalidateEffectiveData()` forces an immediate cache drop — call it after bulk imports.

### How to add a new overrideable field

Most fields are already overrideable because the merge functions are generic (`Partial<RecordType>`). To make a brand-new field overrideable:

1. Add it to the interface in `src/types/index.ts`.
2. Add default values to the static data files.
3. The merge functions already handle `Partial<T>`, so no engine changes are needed.
4. Add an input in the relevant data editor component.
5. (Optional) Add an import/export mapping in the editor's JSON serializer.

---

## RegionDetailView component structure

`RegionDetailView` (`src/components/views/RegionDetailView.tsx`, ~390 lines) is a single React component that reads the effective data bundle once and renders a stack of sections. It does **not** use the engine — it's a pure presentation component.

### Inputs

| Source | What it provides |
| --- | --- |
| `useUIStore` | `selectedRegionId`, `setView`, `openRegionPanel`, `toggleRegionHidden`, `hiddenRegions` |
| `useItineraryStore` | `addVisit`, `visits` (to determine if the region is in the itinerary and at what stop number) |
| `getEffectiveDataBundle()` | `regions`, `weather`, `social`, `activity`, `costs`, `festivals`, `visas`, `transport` |

### Component tree

```
RegionDetailView
├── (empty state if no region selected)
├── Hero header            (gradient banner; flag + name + ID + country + coords; badges)
├── Action bar             (Add to Itinerary, Hide/Show, View on Map)
├── Overview cards (×4)    (StatCard: Elevation, Avg Temp, Daily Budget, Best Months)
├── Section: Overview      (attractions text + InfoRows + peak/shoulder/off month badges)
├── Section: Weather Year-Round
│   ├── AreaChart (weather score by month, gradient fill)
│   └── Monthly breakdown table (score / temp / rain per month, colored by category)
├── Section: Activity Scores
│   ├── RadarChart (12-axis activity profile)
│   └── Progress bars (per-dimension, 2-column grid)
├── Section: Daily Cost Breakdown
│   └── BarChart (min/max per category, colored cells)
├── Section: Social Scene
│   └── ScoreBar ×5 (social, hostel, solo, English, party) + free-text InfoRows
├── Section: Festivals
│   └── List of festival cards (⭐ + name + tier + month + duration + recurrence + notes)
├── Section: Transport Connections
│   └── List of routes (emoji + direction + other region + type + cost + duration + color dot)
└── Section: Visa Requirements
    └── List of visa cards (type + passport + max stay + processing + fee + multi-entry badge)
```

### Helper subcomponents

- `StatCard({ emoji, label, value, sub })` — a small stat tile for the overview cards.
- `Section({ title, icon, children })` — the white rounded card wrapper used by every titled section.
- `InfoRow({ label, value, valueClass? })` — a label / value row used inside sections.
- `ScoreBar({ label, value, color })` — a 0–100 horizontal progress bar used in the Social section.

### Charts

All charts use Recharts with `ResponsiveContainer`. Colors read from CSS custom properties (`var(--surface-3)`, `var(--text-tertiary)`, …) so they adapt to dark mode automatically. The weather area chart uses a `linearGradient` definition (`weatherScoreGrad`) for the fill.

### Beta / hidden flags

The view computes two booleans from the region record:

```ts
const isBeta = region.confidence_score !== undefined && region.confidence_score < 0.7;
const isHidden = hiddenRegions.has(region.region_id);
```

`isBeta` controls the amber "Beta" badge in the hero header and the "Data Confidence" InfoRow in the Overview section. `isHidden` controls the gray "Hidden" badge and disables the "Add to Itinerary" button.

---

## Adding a new map mode

Adding a third map mode (e.g. `"comparison"` for diffing two itineraries on the same map) is a localized change. The `MapMode` type and the consumers are deliberately narrow.

1. **Extend the type** in `src/types/index.ts`:
   ```ts
   export type MapMode = "planning" | "itinerary" | "comparison";
   ```

2. **Decide on defaults and persistence** in `src/stores/uiStore.ts`:
   - `toggleMapMode()` currently flips between the two existing modes. Update it to cycle through three (or replace `setMapMode` calls at the call sites with the explicit new mode).
   - The persisted `mapMode` field will accept the new value automatically (no schema change).

3. **Add the toggle button** in `src/components/views/MapView.tsx` — the top-left mode switch is a row of `ModeButton` components. Add a third for the new mode:
   ```tsx
   <ModeButton active={mapMode === "comparison"} onClick={() => setMapMode("comparison")} icon={…} label="Comparison" />
   ```

4. **Branch the rendering** in `MapView.tsx`. The two existing branches are `isItineraryMode = mapMode === "itinerary" && visits.length > 0` and the implicit else (Planning). Add a third for your new mode:
   - Decide which overlays (route lines, weather circles, festival markers, pin distinctions) make sense in the new mode.
   - The `AutoFitOnVisitsChange` component currently bails out in Planning mode; update its `useEffect` to handle the new mode's viewport behavior.

5. **Update the legend** (`MapLegend` in `MapView.tsx`) to explain any new pin type or overlay your mode introduces.

6. **Update the optimizer (if applicable).** Map modes are a UI concern — the optimizer doesn't know about them. But if your new mode changes *which* visits exist (e.g. a "what-if" mode that swaps in alternates), make sure the optimizer reads from the same `visits` the new mode displays.

7. **Test** that switching modes doesn't lose the `selectedRegionId`, that the viewport re-fits correctly, and that the persisted mode survives a refresh.

---

That's the whole architecture. For the data shapes themselves, see [docs/data-schemas.md](data-schemas.md). For user-facing usage, see [docs/user-guide.md](user-guide.md). For a high-level summary of what changed in this release, see [docs/whats-new-v5.md](whats-new-v5.md). Happy hacking.
