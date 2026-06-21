# What's New in v5.0

A quick tour of the v5.0 release. For the full release notes, see [CHANGELOG.md](../CHANGELOG.md). For the user-facing details, see the [User Guide](user-guide.md). For the architecture changes, see the [Developer Guide](dev-guide.md).

---

## At a glance

v5.0 is a UI-focused release: the map is redesigned around two distinct modes, every region now has a dedicated full-page detail view, and users can hide regions they're not considering. The optimizer learns about hidden regions too — it will never propose one as a new stop or replacement.

| Area | What changed |
| --- | --- |
| **Map** | Planning vs Itinerary mode toggle; four-way pin distinction (visited / available / faded / hidden); route lines colored by transport type with emoji midpoints; side-by-side RegionPanel; collapsible legend; hidden-regions indicator. |
| **Region Detail View** | New full-page view with hero header, overview cards, year-round weather chart, activity radar, cost bar chart, social score bars, festivals, transport connections, and visa requirements. Beta-badge support. |
| **Hidden regions** | Hide regions from the map, Region panel, or Region Detail View. Excluded from optimizer `insert_*` / `replace` ops. Bulk-restore via "Show all". Persisted to `localStorage`. |
| **Optimizer** | `hiddenRegions: Set<RegionId>` threaded through `useOptimizerWorker.run` → worker → `simulatedAnnealing` / `geneticAlgorithm` → `generateNeighbor` → `filterHidden`. |
| **Docs** | New "What's New in v5.0" page; User Guide gains Map Modes / Region Detail View / Hiding Regions sections; Dev Guide gains v5 architecture + RegionDetailView structure + Adding a new map mode; Data Schemas now documents `confidence_score`, `MapMode`, and the `hiddenRegions` persistence format. |

---

## Map improvements

### Planning vs Itinerary mode

A two-button toggle in the top-left corner of the map switches between two modes:

- **Planning mode** (default) — every region renders at medium size with its country color. Use this when you're still browsing the 36-region catalog and deciding where to go.
- **Itinerary mode** — focuses on your current route. Visited pins become large and numbered (Stop 1, Stop 2, …), non-route pins fade to small gray, transport route lines draw between consecutive visits (colored by transport type, weighted by cost, with a small emoji badge at the midpoint), and the viewport auto-fits your visits.

**Screenshot description:** the top-left toggle has two pill buttons labeled "Planning" (with a map icon) and "Itinerary" (with a route icon). The active one is filled rose-red; the inactive one is muted gray. Switching modes re-renders the pins, route lines, and viewport instantly.

### Pin distinction

The map now renders four distinct pin states so you can tell at a glance what's what:

| State | When it appears | Visual |
| --- | --- | --- |
| **Visited** | The region is in your itinerary (any mode). | Large, country-colored, white border, with a small numbered badge (Stop N). |
| **Available** | Planning mode, not yet visited. | Medium, country-colored, semi-transparent. |
| **Faded** | Itinerary mode, not on the current route. | Small, gray. |
| **Hidden** | You've hidden the region (see below). | Faint, dashed outline. Still clickable to unhide. |

**Screenshot description:** in Itinerary mode with 4 visits, the visited pins are large rose-red (Thailand), green (Vietnam), orange (India), and brown (Nepal) with white "1", "2", "3", "4" badges. The other ~30 pins are small gray dots. A couple of hidden regions show as faint dashed circles.

### Transport route lines + emoji midpoints

In Itinerary mode, a polyline draws between each pair of consecutive visits, colored by the transport type returned by the `transportTypeColor` helper (e.g. sleeper train = green, flight = blue, ferry = teal). Line weight scales with the route's `cost_usd`. At the midpoint of each leg, a small white circular badge with the transport-type emoji (🚌 🚆 ⛴ ✈ …) sits on top of the line — hover it for cost and duration.

**Screenshot description:** a polyline arcs from Thailand to Vietnam, colored orange (sleeper bus), with a 🚌 badge at the midpoint. Another line from Vietnam to India is colored blue (flight) with a ✈ badge. The lines have a subtle dashed pattern.

### Side-by-side RegionPanel

The slide-in region panel used to overlay the map. In v5 it's a flex sibling: when you click a pin, the panel slides in from the right and the map shrinks to make room. You keep your geographic context while reading the region's overview, weather, activities, social, and visa tabs.

**Screenshot description:** the canvas is split 70/30 — the map on the left with all its pins, and the Region panel on the right showing the selected region's name, flag, tabs (Overview / Weather / Activities / Social / Visa), and footer action buttons (Add to Itinerary, Full Details, Hide region, View Trip).

### Collapsible legend

The top-right legend lists every pin type, country color, transport line color, weather category, and festival marker. Click the X to collapse it to a single "Legend" button; click the button to expand it again. The collapsed/expanded state is persisted in `uiStore`.

### Hidden regions indicator

When at least one region is hidden, a small pill appears in the bottom-left corner of the map: "🚫 N hidden · Show all". Click "Show all" to clear the entire hidden set in one go.

---

## Region Detail View

A new full-page view dedicated to a single region. Reachable two ways:

1. **From the Region panel** — click a pin on the map, then click **Full Details** in the panel footer.
2. **Directly** — the panel's pin click always opens the side panel first (for fast browsing), and **Full Details** is one more click.

**Screenshot description (hero):** a gradient banner spans the top of the page. On the left is a large country flag emoji (🇹🇭), the region name "North Thailand" in a bold heading, badges reading "Stop 2" (rose) and "Beta" (amber) where applicable, and a monospace line: `TH-N · Thailand · 18.79, 98.99`. A "Back to Map" button sits in the top-left.

**Screenshot description (action bar):** three buttons — "Add to Itinerary" (rose gradient, primary), "Hide" / "Show" (outline), and "View on Map" (outline).

The page then stacks these sections vertically:

1. **Overview cards** (4 tiles) — Elevation, Avg Temp, Daily Budget, Best Months.
2. **Overview section** — climate zone, health risk, connectivity, recommended duration, acclimatization flag, data confidence (beta only), and peak/shoulder/off month badges.
3. **Weather year-round** — an area chart of monthly weather scores (0–100) with a gradient fill, followed by a 12-column monthly breakdown table showing score / temp / rain per month, colored by weather category.
4. **Activity scores** — a 12-axis radar chart (Recharts `RadarChart`) of the activity dimensions (hiking, mountains, beaches, …) on the left, with a 2-column grid of per-dimension progress bars on the right.
5. **Daily cost breakdown** — a `BarChart` of min/max daily cost per category (dorm, food, local transport, activities), with cells colored per category.
6. **Social scene** — five `ScoreBar` rows (social score, hostel density, solo traveler ratio, English prevalence, party scene) plus free-text common nationalities and community events.
7. **Festivals** — list of festival cards (⭐ + name + tier + month + duration + recurrence + notes).
8. **Transport connections** — list of routes (transport emoji + direction + other region name + transport type label + cost + duration + color dot).
9. **Visa requirements** — list of visa cards (type + passport + max stay + processing days + fee + multi-entry badge).

Beta regions (`confidence_score < 0.7`) display an amber **Beta** badge in the hero header and a "Data Confidence: 60%" row in the Overview section.

---

## Hidden regions

Hide a region you're not considering. The region is excluded from:

- **The map** — rendered as a faint dashed outline instead of its country color.
- **The itinerary** — the "Add to Itinerary" button is disabled in both the Region panel and the Region Detail View.
- **The optimizer** — `insert_acclim`, `insert_wishlist`, and `replace` operations are filtered through a new `filterHidden` helper in `src/lib/engine/optimization/neighborhood.ts`. The optimizer will never propose a hidden region as a new stop or as a replacement. (`swap`, `random_swap`, `shift`, `duration`, and `remove` are unaffected because they don't introduce new regions.)

**How to hide:** open the side panel for any region and click **Hide region** (or **Show region** to unhide). Or open the Region Detail View and click **Hide** / **Show**.

**How to restore:** one at a time via the same buttons, or all at once via the "Show all" link in the map's bottom-left hidden-regions indicator.

**Persistence:** the hidden set is stored in `localStorage` under `abp-ui-v5` as a `string[]` of region IDs. The Zustand `persist` middleware converts to/from a `Set<RegionId>` via the `partialize` and `merge` callbacks. See [data-schemas.md → `hiddenRegions` persistence format](data-schemas.md#hiddenregions-persistence-format) for the exact JSON shape.

---

## Optimizer: hiddenRegions flow

The hidden set has to travel from React state (`uiStore.hiddenRegions`) all the way into the optimizer's `generateNeighbor` calls, which may run on a Web Worker. The flow:

```
uiStore.hiddenRegions  (Set<RegionId>)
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

Key invariants:

- The optimizer engine remains pure. `hiddenRegions` is an argument — the engine never reads `uiStore`.
- `postMessage` uses structured clone, which serializes `Set` as `{}`, so we explicitly convert to `string[]` on the way in and reconstruct inside the worker. The `OptimizerWorkerRequest` type uses `string[]` for this reason.
- Only `insert_acclim`, `insert_wishlist`, and `replace` consult the set. The other five operations don't introduce new regions.
- Greedy currently does **not** accept `hiddenRegions` (its `greedyLocalSearch` signature doesn't include it) — this is intentional, since Greedy is the fast/deterministic pass that doesn't normally introduce new regions.

---

## Migration notes (from v4 → v5)

- **`uiStore` localStorage key changed** from `abp-ui-v4` to `abp-ui-v5`. On first load of v5, users will lose their UI preferences (active view, sidebar state, tile layer, saved itineraries). **Itinerary and data overrides are unaffected** — they live in `itineraryStore` and `dataOverridesStore`, which keep their own keys.
- **JSON export schema version is unchanged** at `"4.0"`. No breaking change to the export format.
- **Optimizer public API** (`useOptimizerWorker.run`) gained a 6th optional `hiddenRegions?: Set<string>` parameter. Existing callers that don't pass it behave exactly as before.
- **`RegionDetailView`** is a new lazy-loaded route. The production build chunk graph will differ slightly — no action needed.
- **`confidence_score`** on `TravelRegion` was added in v4 but is now formally documented in [data-schemas.md](data-schemas.md). Its semantics are unchanged: `1.0` for the 24 core regions, `0.6` for the 12 beta regions, and the UI surfaces it via Beta badges.

---

## Documentation updates

| Document | What's new in v5 |
| --- | --- |
| `README.md` | Bumped to v5.0. Feature list now covers Planning/Itinerary map modes, Region Detail View, Hidden regions, AI Assistant, Web Worker optimizer, and the 36-region dataset. Documentation links section now lists seven docs. |
| `docs/user-guide.md` | New sections: "Map modes", "Region Detail View", "Hiding regions". The "Building your itinerary" section now mentions the side-by-side panel and the Full Details button. Updated dataset count from 24 → 36. |
| `docs/dev-guide.md` | New sections: "v5 architecture additions" (covering `MapMode`, `hiddenRegions` in uiStore, `region-detail` AppView, the `hiddenRegions` → runner → worker → neighborhood flow, and pin rendering distinctions), "RegionDetailView component structure", and "Adding a new map mode". |
| `docs/data-schemas.md` | Now documents the `confidence_score` field on `TravelRegion`, the `MapMode` type, and the `hiddenRegions` persistence format (with sample JSON). |
| `CHANGELOG.md` | New `## [v5.0]` section above v4.0 with all new features, changes, and migration notes. |
| `docs/whats-new-v5.md` | This document. |

All docs are mirrored to `public/docs/` so the in-app DocsView can fetch them at runtime.

---

## Verification

- `bun run lint` — 0 errors.
- `curl http://localhost:3000` — 200.
- `curl http://localhost:3000/docs/whats-new-v5.md` — returns this file's markdown content (HTTP 200).
- In-app Docs view: the "What's New in v5.0" entry appears in the sidebar alongside the User Guide, Developer Guide, Data Schemas, and Troubleshooting pages.
