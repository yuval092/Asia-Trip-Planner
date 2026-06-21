# User Guide

Welcome to the Asia Backpacking Trip Planner v5.0. This guide walks you through every feature end-to-end. If you just want to play around, jump to [Getting started](#getting-started); if you want to know how the score is computed, see [Understanding your score](#understanding-your-score).

> **New in v5.0:** Planning vs Itinerary map modes, a full-page Region Detail View, and the ability to hide regions you're not considering. See [What's new in v5.0](whats-new-v5.md) for a quick summary.

---

## Table of contents

1. [Getting started](#getting-started)
2. [Building your itinerary](#building-your-itinerary)
3. [Map modes](#map-modes)
4. [Region Detail View](#region-detail-view)
5. [Hiding regions](#hiding-regions)
6. [Understanding your score](#understanding-your-score)
7. [Optimizing](#optimizing)
8. [Editing data](#editing-data)
9. [Comparing itineraries](#comparing-itineraries)
10. [Exporting](#exporting)
11. [Keyboard shortcuts](#keyboard-shortcuts)

---

## Getting started

### First load

When you open the app for the first time you'll see:

- A **top bar** with the app name, current view tabs, trip start date, and global actions (save, compare, settings, theme toggle).
- A **left sidebar** listing every view: Map, Itinerary, Score, Weather, Transport, Budget, Settings, eight data editors, Optimize, Examples, Compare, Docs.
- A **main canvas** that swaps content based on the active view.
- A **status bar** at the bottom showing trip length, total cost, current score, and any active BLOCK / WARN counts.

Your itinerary and settings are persisted to `localStorage` automatically — refresh the page and you're back where you left off.

### Loading an example

The fastest way to understand the planner is to load a built-in example:

1. Click **Examples** in the sidebar (or press `E` is not bound — use the sidebar or ⌘K → "Examples").
2. Browse the 12 curated itineraries — each has a name, emoji, style tag, expected score, and a short description.
3. Click an example card. It replaces your current itinerary (a confirmation appears if you have unsaved changes) and recomputes the score.

Examples include the **Classic Loop** (Thailand → Vietnam → India → Nepal), **Mountain Focus** (Himalaya-heavy), **Beach Bum** (island-hopping), **Festival Chaser** (timed around Songkran, Tet, Holi), and more.

### Understanding the sidebar layout

The sidebar is organized into four groups:

- **Planner** — Map, Itinerary, Score, Weather, Transport, Budget, Settings. These are the views you'll use most.
- **Data editors** — eight editors (regions, weather, transport, festivals, costs, visas, activities, social). Each lets you inspect and override the static data.
- **Tools** — Optimize, Examples, Compare.
- **Docs** — this guide, the developer guide, and the data schema reference, all rendered in-app.

Click any item to switch the main canvas. The active view is highlighted. Collapse the sidebar with the chevron button (or ⌘B) to get more canvas space.

---

## Building your itinerary

### Adding regions from the map

1. Open the **Map** view.
2. Click any region marker (or polygon) to open the **Region panel**. In v5 the panel **slides in side-by-side with the map** (no longer overlapping), so you keep your geographic context while reading the region's climate, peak/shoulder/off months, recommended duration, daily budget, attractions, and transport connections.
3. Click **Add to itinerary**. The region is appended to your timeline with its recommended minimum duration.
4. Repeat for as many regions as you like. The timeline updates live and the score recomputes (debounced 200 ms).

You can also add a region by right-clicking a marker and choosing **Add to itinerary**, or by using the search box in the Itinerary view. Hidden regions (see [Hiding regions](#hiding-regions)) cannot be added from the map — unhide them first.

### Opening the full Region Detail View

For a deeper look at a region, click **Full Details** in the Region panel footer (or open it directly via the map). This opens the dedicated full-page [Region Detail View](#region-detail-view) with charts, festivals, transport connections, and visa requirements.

### Setting durations

- In the **Itinerary** view, each visit card has a **duration** field (in days). Type a number or use the +/- stepper.
- The recommended range from the region record is shown as a hint. Going below the minimum may trigger HC-06 (Minimum Region Duration, WARN) if you set fewer than 2 days.
- Editing duration automatically shifts all downstream visit dates.

### Reordering with ↑ / ↓ buttons

Each visit card has up/down arrows in the top-right corner. Click them to move a visit one slot up or down. Dates are rebuilt from the new order so you don't have to re-enter anything.

You can also **drag and drop** visit cards (powered by @dnd-kit), or use the right-click context menu for finer control.

### Right-click context menu

Right-click (or long-press on mobile) any visit card to reveal:

- **Move up** / **Move down** — same as the ↑ / ↓ buttons.
- **Duplicate** — clones the visit immediately below.
- **Insert before** / **Insert after** — opens a region picker to insert a new visit at that position.
- **Mark as transit** — flags the visit as transit-only (exempts it from HC-06 minimum duration).
- **Remove** — deletes the visit.
- **Pin as must-go** — protects the visit from being removed by the optimizer (see [Optimizing](#optimizing)).

### Gap editing

A **gap** is the number of days between one visit's end and the next visit's start. Gaps are how you model travel days, rest days, or detours not captured as regions.

- Each visit (except the first) shows a small **gap** input between it and the previous visit.
- Set gap to `0` for back-to-back visits; set it higher to add buffer days.
- Gaps count toward the total trip length and are reflected in the auxiliary metrics.

### Auto-ordering

If your timeline is a mess, the Itinerary view's toolbar offers three one-click orderings:

- **By geography** — minimizes total travel distance (nearest-neighbor heuristic).
- **By weather** — sequences visits so each region falls in its peak or shoulder months given the trip start date.
- **By festival** — prioritizes keeping festival regions in their festival month.

There's also **Reverse** to flip the whole sequence.

### Trip start date

Set the trip start date in the top bar. Every visit's `start_date` / `end_date` is derived from the start date + durations + gaps, so changing it cascades through the whole itinerary. The default trip window is February–August 2027 (the calibration window for the bundled data).

---

## Map modes

The map has two modes, toggled by the **Planning / Itinerary** switch in the top-left corner of the map.

### Planning mode (default)

In Planning mode the map treats every region equally. All pins render at medium size with their country color, so you can browse the full 36-region catalog and decide which to add. Useful at the start of a trip when you're still exploring options.

### Itinerary mode

In Itinerary mode the map focuses on your current route:

- **Visited pins** are large, country-colored, and **numbered** in visit order (Stop 1, Stop 2, …).
- **Non-route pins** fade to small gray, so the route reads cleanly.
- **Transport route lines** are drawn between consecutive visits, **colored by transport type** (e.g. bus = orange, train = green, flight = blue) and **weighted by cost**. A small emoji badge sits at the midpoint of each leg showing the transport type (🚌 🚆 ⛴ ✈ …) — hover it for cost and duration.
- The **weather overlay** (if enabled) circles each visited pin with the current half-month's weather category color.
- The viewport **auto-fits** to your visits whenever they change.

Switching back to Planning mode restores the catalog view and resets the viewport. The choice is persisted across sessions.

### Pin types (legend)

The collapsible legend in the top-right corner lists every pin type:

| Pin | When it appears |
| --- | --- |
| **Visited** (large, country-colored, numbered) | The region is in your itinerary. |
| **Available** (medium, country-colored) | Planning mode, not yet visited. |
| **Faded** (small, gray) | Itinerary mode, not on the current route. |
| **Hidden** (dashed outline) | You've hidden the region (see [Hiding regions](#hiding-regions)). |

---

## Region Detail View

The Region Detail View is a **full-page view** for a single region — the place to go when you want everything about one destination in one place.

### How to open it

There are two ways:

1. **From the Region panel** — open the side panel by clicking a pin on the map, then click **Full Details** in the panel footer.
2. **From the map (direct)** — click a pin to open the panel, then use the **Full Details** button. (The map's pin click always opens the side panel first; this keeps map browsing fast.)

The view replaces the main canvas. Use **Back to Map** in the hero header (top-left) to return.

### What it shows

The page is organized into sections from top to bottom:

- **Hero header** — gradient banner with the country flag, region name, region ID, country name, and coordinates. Badges show whether the region is currently in your itinerary (with its stop number), whether it's a beta region, and whether it's hidden.
- **Action bar** — **Add to Itinerary** (disabled if hidden), **Hide / Show** (toggles the region's hidden state), and **View on Map** (jumps to the map and opens the side panel for this region).
- **Overview cards** — elevation (with profile), annual average temperature, daily budget range, and best (peak) months — one card each.
- **Overview section** — climate zone, health risk, connectivity, recommended duration, acclimatization flag (if required), data confidence (for beta regions), and a peak/shoulder/off month breakdown.
- **Weather year-round** — an area chart of monthly weather scores (0–100) plus a 12-column monthly breakdown table with score, temperature, and rainfall per month.
- **Activity scores** — a 12-axis radar chart of activity dimensions (hiking, mountains, beaches, …) alongside per-dimension progress bars.
- **Daily cost breakdown** — a bar chart of min/max daily cost per category (dorm, food, local transport, activities), with the daily total range.
- **Social scene** — score bars for social score, hostel density, solo-traveler ratio, English prevalence, and party scene, plus free-text common nationalities and community events.
- **Festivals** — every festival tied to this region, with tier (1–3), month, duration, and recurrence.
- **Transport connections** — every transport route originating or terminating at this region, with the transport type, the other endpoint, cost, duration, and a colored dot for the transport type.
- **Visa requirements** — every visa record for this region's country, with type, fee, max stay, processing days, and multiple-entry flag.

Beta regions (those with `confidence_score < 0.7`) display an amber **Beta** badge in the hero header and a **Data Confidence** row in the Overview section — these are manually researched and may be less accurate than the core 24 regions.

---

## Hiding regions

Sometimes you know a region just isn't for you — too touristy, wrong season, too remote, already been. v5 lets you **hide** it so it stops cluttering your map and is excluded from optimizer suggestions.

### How to hide a region

There are two places to toggle a region's hidden state:

- **Region panel** — open the side panel for any region and click **Hide region** (or **Show region** to unhide).
- **Region Detail View** — click the **Hide** (or **Show**) button in the action bar.

### What hiding does

- **Map** — the pin renders as a small dashed outline instead of its country color. The region stays clickable (so you can unhide it), but is clearly visually de-emphasized.
- **Itinerary** — hidden regions cannot be added to the itinerary from the map or Region Detail View (the **Add to Itinerary** button is disabled). If a region already in your itinerary is later hidden, the existing visit stays in place — hiding only affects *new* additions.
- **Optimizer** — hidden regions are excluded from the `insert_acclim`, `insert_wishlist`, and `replace` neighborhood operations. The optimizer will never propose a hidden region as a new stop or as a replacement. (It can still `remove` a hidden region if one is already in the itinerary, and `swap`/`shift`/`duration` operations are unaffected because they don't introduce new regions.)
- **Persistence** — hidden regions are stored in `localStorage` (under the `abp-ui-v5` key, as a `string[]` of region IDs) and survive refreshes.

### Restoring hidden regions

- **One at a time** — open the side panel or Region Detail View for a hidden region and click **Show region** / **Show**.
- **All at once** — when at least one region is hidden, a small indicator appears in the **bottom-left corner of the map** showing the hidden count and a **Show all** button. Click it to clear the hidden set.

### Why hide instead of delete?

The dataset is static — there's no "delete region" action. Hiding is the way to personalize the catalog without editing data files. You can always unhide, and your hidden set is per-browser (per-`localStorage`), so it doesn't affect other users.

---

## Understanding your score

The total score is a weighted average of **9 sub-scores**, each on a 0.0–1.0 scale. Weights are normalized to sum to 1.0 and are editable in Settings.

### The 9 sub-scores

| # | Sub-score | What it measures | Default weight |
| --- | --- | --- | --- |
| 1 | **Weather** | Optimal season alignment for each region, weighted by duration. Uses half-month weather records. | 0.22 |
| 2 | **Transport** | Efficient, low-cost connections; penalizes backtracking and missing direct routes. | 0.17 |
| 3 | **Cost** | Daily + transport cost efficiency against your `max_daily_budget` and `budget_usd`. | 0.15 |
| 4 | **Social** | Ease of meeting backpackers; rewards hostel density, solo-traveler ratio, party scene. | 0.15 |
| 5 | **Activity** | Coverage of your 12 activity interests (hiking, beaches, food, …) across visits. | 0.13 |
| 6 | **Diversity** | Variety of countries, activities, and landscapes (Shannon entropy). | 0.09 |
| 7 | **Risk** | Inverse of weather, health, and logistical risk exposure. | 0.05 |
| 8 | **Festival** | Overlap of visit timing with significant festivals (tier-weighted). | 0.03 |
| 9 | **Visa** | Penalty for expensive, complex, or risky visa sequences. | 0.01 |

Open the **Score** view to see each sub-score as a bar, with a tooltip explaining the calculation and the dominant contributing visits.

### BLOCK vs WARN

Before the 9 sub-scores are computed, the engine runs **8 hard constraints**. Each constraint is either a BLOCK or a WARN:

- **BLOCK** — a fatal problem. When any BLOCK fires, the total score is suppressed (the engine still computes sub-scores for diagnostics, but the `blocked` flag is `true`). You must fix the BLOCK to get a usable score.
- **WARN** — a soft caution. The score is still computed and reported, but the warning appears in the constraint banner and reduces trust.

The 8 constraints:

| ID | Name | Severity | Trigger |
| --- | --- | --- | --- |
| HC-01 | Altitude Jump | BLOCK | Direct move to an acclimatization-required region (e.g. Nepal highlands) without a 3+ day stop above 2,000 m. |
| HC-02 | Visa Overstay | BLOCK | Planned days in a country exceed that country's `max_stay_days` for your passport. |
| HC-03 | Seasonal Road Closure | BLOCK | A transport leg with `seasonal_open_months` is used in a closed month. |
| HC-04 | Trip Too Short | WARN | Total trip < 120 days (model calibrated for 4–7 month trips). |
| HC-05 | Trip Too Long | WARN | Total trip > 210 days (visa re-entries likely needed). |
| HC-06 | Minimum Region Duration | WARN | A non-transit visit is shorter than 2 days. |
| HC-07 | Isolated High-Risk Region | WARN | A high-health-risk region with no low-risk stop in the prior 7 days. |
| HC-08 | Budget Overrun | WARN | Estimated total cost exceeds your budget by more than 25%. |

Each constraint can be individually disabled in **Settings → Constraints** if you know what you're doing.

### Recommendations with Apply buttons

Below the score breakdown, the Score view lists **recommendations** — concrete moves the engine thinks will improve your score. Each recommendation has:

- A **type** (Timing Shift, Route Swap, Add Region, Remove Region, Duration Adjust).
- A **priority** (1 = highest).
- A human-readable **description**.
- An **expected score delta** (how much the total would change if applied).
- An **Apply** button — one click mutates your itinerary and recomputes.

For example: *"Shift TH-N by +7 days to align with peak season. Expected +0.04."* Click Apply and the visit's gap is adjusted.

---

## Optimizing

When manual tweaking isn't enough, open the **Optimize** view. The optimizer explores alternative itineraries using a shared set of 8 **neighborhood operations** and returns the best one plus a list of top variants.

### The three algorithms

| Algorithm | When to use | How it works |
| --- | --- | --- |
| **Greedy** | Quick, deterministic pass. | Hill-climb: applies every operation at every position, picks the best-improving neighbor, repeats until no improvement. Fast (seconds) but gets stuck in local optima. |
| **Simulated Annealing (SA)** | Good balance of speed and quality. | Random-walks the neighborhood. Accepts better moves always; accepts worse moves with probability `e^(ΔE/T)`. Temperature `T` cools over time. Reheats when stuck to escape local optima. |
| **Genetic Algorithm (GA)** | Best results, slower. | Maintains a population of itineraries. Tournament selection, order-based crossover (preserves relative visit order from both parents), mutation via the 8 operations. Elitism carries top individuals forward unchanged. |

### The 8 neighborhood operations

All three algorithms draw from the same operation set:

| Operation | Effect |
| --- | --- |
| `swap` | Swap two adjacent visits. |
| `random_swap` | Swap two visits at random positions. |
| `shift` | Adjust a visit's `gap_days_before` by ±7 days. |
| `duration` | Adjust a visit's `duration_days` by ±3 days. |
| `remove` | Remove a visit (respects must-go pins). |
| `insert_acclim` | Insert an acclimatization stop (e.g. IN-HP, NP-K) before a high-altitude visit to clear HC-01. |
| `insert_wishlist` | Insert a region from your wishlist (top-scored candidate not yet in the itinerary). |
| `replace` | Replace a visit with a geographically nearby alternative. |

You can toggle each operation on or off in the Optimizer panel to constrain the search.

### Parameter sliders

Each algorithm exposes its own parameters:

- **Greedy** — `maxIterations` (cap on climb steps).
- **SA** — `maxIterations`, `initialTemp`, `coolingRate`.
- **GA** — `populationSize`, `generations`, `mutationRate`, `elitism`.

Plus shared options:

- **Operation toggles** — enable/disable the 8 operations above.
- **Allow remove must-go** — lets the optimizer delete pinned visits (off by default).
- **Allow budget overflow** — lets the optimizer explore over-budget states (off by default).
- **Resolve BLOCKs first** — bias the search toward clearing HC-01/02/03 before maximizing score.

### Reading results

When the run finishes you'll see:

- **Best score** — the highest `effectiveScore` found (total minus a 0.15 penalty per remaining BLOCK).
- **Iterations completed** — how many neighbors were evaluated.
- **Convergence chart** — best-score-over-time line (useful for SA/GA).
- **Top variants** — a list of alternative itineraries with their scores, a short description, and a list of changes from your current itinerary.

### Applying variants

Click **Apply** on any variant (including the best) to load it into your timeline. This is undoable with ⌘Z. The variant is also added to your saved-itineraries list so you can compare it later.

---

## Editing data

The planner ships with a complete static dataset for 36 regions (24 core + 12 beta). Every value is editable, and edits are persisted to `localStorage` and merged into the "effective" data bundle that the scoring engine reads.

### The 8 data editors

Open any editor from the sidebar's **Data editors** group:

- **Regions** — name, coordinates, climate zone, peak/shoulder/off months, recommended duration, daily budget, attractions, transport connections.
- **Weather** — a 12×2 grid (12 months × 2 half-months) of `WeatherRecord`s per region: temperature, rainfall, humidity, UV, sea swell, typhoon risk, weather category, weather score, hiking/beach suitability.
- **Transport** — directed routes with type, duration, cost, comfort, scenic value, frequency, night-journey flag, advance-booking requirements, seasonal open months.
- **Festivals** — events with tier (1–3), month, day, duration, recurrence, lunar flag, importance.
- **Costs** — per-region daily cost breakdown (dorm, food, local transport, activities, daily total) as min/max USD ranges.
- **Visas** — per-country, per-passport requirements: type, fee, max stay, processing days, multiple entry, extendable.
- **Activities** — 12-dimensional activity scores (hiking, mountains, beaches, diving, wildlife, scooter, culture, food, nightlife, adventure, freedom, relaxation) per region, 0.0–1.0.
- **Social** — hostel density, social score, solo-traveler ratio, English prevalence, common nationalities, party scene, community events.

### Editing a record

1. Pick a region (or route / festival / visa) from the editor's table.
2. Edit fields inline. Changes are saved immediately to the overrides store and reflected in the score within 200 ms.
3. Edited cells are highlighted to show they differ from the default.

### JSON import / export

Each editor has **Export JSON** and **Import JSON** buttons:

- **Export** downloads the current (merged) dataset for that source as a `.json` file — useful for backups or for editing offline in a real editor.
- **Import** accepts a `.json` file. You'll be asked whether to **merge** (overlay onto existing data) or **replace** (discard existing overrides for that source).

The import expects the same shape as the TypeScript interface for that source (see [docs/data-schemas.md](data-schemas.md) for the exact schemas and sample records).

### Reset

Each editor has a **Reset to defaults** button that clears all overrides for that source. There's also a global reset in **Settings → Data → Reset all overrides**.

---

## Comparing itineraries

The Compare view lets you hold multiple itineraries side by side.

### Saving an itinerary

From anywhere in the app, click **Save** in the top bar (or ⌘S) to save the current itinerary. You'll be prompted for a name and optional tags. Up to 10 saved itineraries are kept (oldest is evicted).

Saved itineraries persist across sessions. Built-in examples also appear in the compare list with a "builtin" badge.

### Comparing side-by-side

Open **Compare** from the sidebar. You'll see a table with one row per saved itinerary and columns for:

- **Score** (total + each of the 9 sub-scores, color-coded).
- **Cost** (total + per-category breakdown).
- **Trip length** (days).
- **Regions / countries visited.**
- **Transport legs, total distance, backtracking index.**
- **BLOCK / WARN counts.**

Click any column header to sort. Click an itinerary name to load it into your timeline (with undo).

### Compare mode toggle

The top bar has a **Compare** toggle that overlays the saved-itineraries list on top of your current view, so you can quickly A/B test while still seeing the map or score.

---

## Exporting

### Export to JSON

**Top bar → Export → Export JSON** downloads your current itinerary as a single `.json` file. Re-import it via the same menu to restore.

The JSON payload contains the following top-level fields:

| Field | Type | Description |
| --- | --- | --- |
| `version` | string | Export schema version (currently `"4.0"`). |
| `tripStartDate` | string \| null | ISO date of the first visit (e.g. `"2027-03-01"`). |
| `visits` | `RegionVisit[]` | Ordered list of region visits (region_id, start/end dates, duration, gap, transit flag, manual-override flag). |
| `settings` | `UserSettings` | Your scoring weights, activity interests, budget, passport nationality, visa budget, risk tolerance, festival tier weights, and constraint overrides. |
| `score` | `ScoreResult \| null` | The most recently computed score snapshot (sub-scores, hard-constraint violations, recommendations). May be `null` if scoring hasn't run yet. |
| `exportedAt` | string | ISO timestamp of the export (e.g. `"2026-06-19T09:35:13.477Z"`). |

> **Note:** Data overrides (custom weather cells, edited region fields, added festivals, etc.) are **not** included in the JSON export. They live in the `dataOverridesStore` (persisted separately to `localStorage` under `abp-data-overrides-v3`) and must be exported individually per-source via the data editors' **Export JSON** button (see [Editing data → JSON import / export](#json-import--export)).

### Export to iCal (.ics)

**Top bar → Export → Export iCal (.ics)** saves your itinerary to the cloud (generating a stable trip id), then downloads an `.ics` calendar file with one all-day VEVENT per visit. The file imports cleanly into Google Calendar, Apple Calendar, Outlook, and any RFC 5545-compatible client.

### Share via URL

**Itinerary view → Share** button saves your trip to the cloud and generates a short shareable URL (`/?share=XXXXXXXX`). Anyone opening the link loads the exact same itinerary and settings — copied to their clipboard automatically (or shown in a toast on non-secure contexts where the Clipboard API is unavailable). Share links expire after 90 days.

### Exporting data

See [Editing data → JSON import / export](#json-import--export) above for exporting individual data sources.

---

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `⌘K` / `Ctrl+K` | Open the command palette (jump to any view, region, or action). |
| `1` – `9` | Switch between the first nine sidebar views (Map, Itinerary, Score, Weather, Transport, Budget, Settings, Optimize, Examples). |
| `⌘Z` / `Ctrl+Z` | Undo (itinerary history). |
| `⌘Y` / `Ctrl+Y` | Redo. |
| `S` | Open Settings. |
| `⌘B` / `Ctrl+B` | Toggle sidebar collapse. |
| `⌘S` / `Ctrl+S` | Save current itinerary (prompts for name). |
| `Esc` | Close any open modal / panel / command palette. |
| `?` | Show the in-app shortcut cheatsheet. |

The command palette (⌘K) is the fastest way to navigate: type a view name, region name, or action ("add region", "run optimizer", "compare") and hit Enter.

---

That's the whole app. If something doesn't work as described, check [docs/dev-guide.md](dev-guide.md) for the architecture, or file an issue. Happy planning.
