# Data Schemas

This document is the authoritative reference for the 8 data sources that power the Asia Backpacking Trip Planner. For each source you'll find: the TypeScript interface, a field-by-field description, a sample JSON record, and how to override or import it.

All interfaces live in [`src/types/index.ts`](../src/types/index.ts). The static default datasets live in [`src/lib/data/`](../src/lib/data/). User overrides are merged on top via [`getEffectiveDataBundle()`](../src/lib/data/effective.ts).

---

## Table of contents

1. [Regions](#1-regions)
2. [Weather](#2-weather)
3. [Transport](#3-transport)
4. [Festivals](#4-festivals)
5. [Costs](#5-costs)
6. [Visas](#6-visas)
7. [Activities](#7-activities)
8. [Social](#8-social)
9. [Override & import reference](#override--import-reference)

---

## 1. Regions

Static file: `src/lib/data/regions.ts` → `REGIONS: Record<RegionId, TravelRegion>` (24 core regions + 12 beta regions added in v4 = 36 total).

### Interface

```ts
type RegionId = string;            // e.g. "TH-N", "IN-LD"
type CountryCode = string;          // ISO 3166-1 alpha-2, e.g. "TH", "IN"
type ClimateZone =
  | "tropical_monsoon" | "himalayan_alpine" | "subtropical_highland"
  | "tropical_savanna" | "arid" | "humid_subtropical" | "oceanic";
type ElevationProfile =
  | "sea_level" | "coastal" | "mid_elevation" | "high_altitude";

interface TravelRegion {
  region_id: RegionId;
  country_code: CountryCode;
  region_name: string;
  lat: number;
  lng: number;
  climate_zone: ClimateZone;
  elevation_profile: ElevationProfile;
  max_elevation_m: number;
  requires_acclimatization: boolean;
  health_risk_score: number;       // 0.0–1.0
  connectivity_score: number;       // 0.0–1.0
  peak_months: number[];            // 1–12
  shoulder_months: number[];
  off_months: number[];
  recommended_duration_days: [number, number]; // [min, max]
  daily_budget_usd: [number, number];
  attractions: string;
  transport_connections: string[];  // route_id[]
  confidence_score: number;         // 0.0–1.0 (1.0 = confirmed, < 0.7 = beta)
}
```

### Field descriptions

| Field | Type | Description |
| --- | --- | --- |
| `region_id` | `string` | Stable identifier, typically `${country_code}-${suffix}` (e.g. `TH-N` for North Thailand). |
| `country_code` | `string` | ISO 3166-1 alpha-2 country code. Used for visa aggregation (HC-02). |
| `region_name` | `string` | Human-readable name shown in the UI. |
| `lat`, `lng` | `number` | Map marker position (WGS 84). |
| `climate_zone` | `ClimateZone` | Climate classification — drives the weather-data generator. |
| `elevation_profile` | `ElevationProfile` | Rough elevation bucket for display grouping. |
| `max_elevation_m` | `number` | Highest point in the region (m). Used by HC-01 (Altitude Jump). |
| `requires_acclimatization` | `boolean` | If `true`, visiting requires a preceding 2,000+ m stop with ≥ 3 days gap (HC-01). |
| `health_risk_score` | `number` | 0.0 (safe) – 1.0 (high risk). Used by HC-07 and the Risk sub-score. |
| `connectivity_score` | `number` | 0.0 (remote) – 1.0 (hub). Contributes to Transport and Risk sub-scores. |
| `peak_months` | `number[]` | Months (1–12) of ideal weather. Drives the Weather sub-score and auto-ordering. |
| `shoulder_months` | `number[]` | Acceptable but not ideal months. |
| `off_months` | `number[]` | Months to avoid (poor weather). |
| `recommended_duration_days` | `[number, number]` | `[min, max]` days for a meaningful visit. Shown as a hint in the timeline. |
| `daily_budget_usd` | `[number, number]` | `[min, max]` daily budget range. Used by the Cost sub-score. |
| `attractions` | `string` | Free-text description of highlights. Shown in the region detail panel. |
| `transport_connections` | `string[]` | `route_id`s originating from this region. Populated for convenience; the engine also matches routes by `from_region`/`to_region`. |
| `confidence_score` | `number` | **v4-added, documented in v5.** Data-source trust level, 0.0–1.0. The 24 core regions are `1.0` (confirmed). The 12 beta regions added in v4 are `0.6` (manually researched, may be less accurate). The UI surfaces this in three places: an amber **Beta** badge in the Region panel (when `< 0.7`), a **Beta** badge in the RegionDetailView hero header, and a "Data Confidence" row in the RegionDetailView Overview section. The scoring engine does **not** currently use `confidence_score` to down-weight beta regions — it's a UI/diagnostic signal only. |

### Sample record

```json
{
  "region_id": "TH-N",
  "country_code": "TH",
  "region_name": "North Thailand",
  "lat": 18.7883,
  "lng": 98.9853,
  "climate_zone": "tropical_savanna",
  "elevation_profile": "mid_elevation",
  "max_elevation_m": 2565,
  "requires_acclimatization": false,
  "health_risk_score": 0.25,
  "connectivity_score": 0.82,
  "peak_months": [11, 12, 1, 2, 3],
  "shoulder_months": [4, 10],
  "off_months": [5, 6, 7, 8, 9],
  "recommended_duration_days": [14, 21],
  "daily_budget_usd": [23, 46],
  "attractions": "Chiang Mai, Pai, Doi Inthanon, jungle trekking, Mae Hong Son Loop",
  "transport_connections": [],
  "confidence_score": 1.0
}
```

A beta region (e.g. `LA-N` — North Laos) carries `"confidence_score": 0.6`, which the UI uses to display the **Beta** badge.

### Override & import

- **Override:** call `setRegionOverride(id, patch)` on the data overrides store, or edit inline in the Regions editor. Patches are shallow-merged: `{ ...REGIONS[id], ...patch }`.
- **Import:** the Regions editor's Import JSON accepts a `Record<RegionId, Partial<TravelRegion>>` (merge) or a full `Record<RegionId, TravelRegion>` (replace).

---

## 2. Weather

Static file: `src/lib/data/weather.ts` → `WEATHER: WeatherRecord[]`. Each region has **24 records** (12 months × 2 half-months), so 24 regions × 24 = 576 records total. The records are generated from a `CLIMATE` profile per region (monthly averages for temperature, rainfall, humidity, rainy days).

### Interface

```ts
type HalfMonth = 1 | 2;   // 1 = days 1–15; 2 = days 16–31
type WeatherCategory =
  | "EXCELLENT" | "GOOD" | "REASONABLE" | "NOT_RECOMMENDED";

interface WeatherRecord {
  region_id: RegionId;
  month: number;           // 1–12
  half: HalfMonth;         // 1 = days 1–15; 2 = days 16–31
  temp_avg_c: number;
  rainfall_mm: number;
  rainy_days: number;
  humidity_pct: number;
  uv_index: number;
  sea_swell_m: number | null;
  typhoon_risk: boolean;
  weather_category: WeatherCategory;
  weather_score: number;   // 0.0–1.0
  hiking_suitability: number;   // 0.0–1.0
  beach_suitability: number;    // 0.0–1.0
  notes: string;
}
```

### The 12 × 2 grid

Each region's weather is a grid of 24 cells — 12 columns (months Jan–Dec) × 2 rows (first half, second half). The Weather view renders this grid as a heatmap colored by `weather_category`. The scoring engine weights each cell by the number of days the visit overlaps it.

`weather_score` is derived from `rainfall_mm`, `temp_avg_c`, `humidity_pct`, and `rainy_days` via the Section 18.3 calibration formula:

```
weather_score = 0.4 × (1 − rain_factor)
              + 0.3 × temp_factor
              + 0.2 × (1 − humidity_factor)
              + 0.1 × sunshine_factor
```

where `rain_factor = clamp(rainfall_mm / 250, 0, 1)`, `temp_factor = 1 − |temp − 26| / 20`, `humidity_factor = clamp((humidity − 60) / 40, 0, 1)`, `sunshine_factor = clamp((12 − rainy_days × 0.8) / 12, 0, 1)`. The result is clamped to `[0, 1]` and classified: `≥ 0.85` EXCELLENT, `≥ 0.70` GOOD, `≥ 0.50` REASONABLE, else NOT_RECOMMENDED.

### Field descriptions

| Field | Type | Description |
| --- | --- | --- |
| `region_id` | `string` | Parent region. |
| `month` | `number` | 1 (January) – 12 (December). |
| `half` | `1 \| 2` | 1 = days 1–15, 2 = days 16–end of month. |
| `temp_avg_c` | `number` | Average temperature in °C. |
| `rainfall_mm` | `number` | Total rainfall in mm for the half-month. |
| `rainy_days` | `number` | Number of rainy days. |
| `humidity_pct` | `number` | Average relative humidity, 0–100. |
| `uv_index` | `number` | Average UV index. |
| `sea_swell_m` | `number \| null` | Average sea swell in meters; `null` for landlocked/inland regions. |
| `typhoon_risk` | `boolean` | True if this half-month falls in typhoon season for the region. |
| `weather_category` | `WeatherCategory` | Derived bucket — see formula above. |
| `weather_score` | `number` | 0.0–1.0 computed score. The primary input to the Weather sub-score. |
| `hiking_suitability` | `number` | 0.0–1.0 hiking comfort, factoring rain, mud, and visibility. |
| `beach_suitability` | `number` | 0.0–1.0 beach comfort, factoring rain, UV, and sea swell. |
| `notes` | `string` | Free-text annotation (e.g. "monsoon peak"). |

### Sample record

```json
{
  "region_id": "TH-N",
  "month": 1,
  "half": 1,
  "temp_avg_c": 21.0,
  "rainfall_mm": 8,
  "rainy_days": 1,
  "humidity_pct": 68,
  "uv_index": 7,
  "sea_swell_m": null,
  "typhoon_risk": false,
  "weather_category": "EXCELLENT",
  "weather_score": 0.91,
  "hiking_suitability": 0.95,
  "beach_suitability": 0.0,
  "notes": "Cool dry season. Best hiking weather of the year."
}
```

### Override & import

- **Override key:** `${region_id}-${month}-${half}` (e.g. `"TH-N-1-1"`). The data overrides store keys weather overrides by this string.
- **Override:** call `setWeatherOverride(record)` with a full `WeatherRecord`. The merge replaces the matching cell entirely (and merges field-by-field with the base). Edit inline in the Weather editor's grid.
- **Import:** `importWeatherDataset(records, "merge" | "replace")`. The editor's Import JSON accepts a `WeatherRecord[]`. **Replace** mode clears all weather overrides first; **merge** mode upserts each record by key.

---

## 3. Transport

Static file: `src/lib/data/transport.ts` → `TRANSPORT: TransportRoute[]`. Directed edges between regions.

### Interface

```ts
type TransportType =
  | "LAND_BORDER" | "SLEEPER_BUS" | "SLEEPER_TRAIN" | "FERRY"
  | "FLIGHT_CHEAP" | "FLIGHT_EXPENSIVE" | "LOCAL_BUS" | "TRAIN"
  | "SCOOTER_RENTAL" | "SHARED_TAXI";

interface TransportRoute {
  route_id: string;
  from_region: RegionId;
  to_region: RegionId;
  transport_type: TransportType;
  duration_hours: number;
  cost_usd: number;
  comfort_score: number;          // 0.0–1.0
  scenic_value: number;           // 0.0–1.0
  frequency: string;              // e.g. "daily", "3x/week"
  is_night_journey: boolean;
  requires_advance_booking: boolean;
  advance_booking_days: number;
  booking_difficulty: number;     // 0.0–1.0
  visa_requirements: string;
  seasonal_open_months: number[] | null;  // null = year-round
  notes: string;
}
```

### Field descriptions

| Field | Type | Description |
| --- | --- | --- |
| `route_id` | `string` | Stable identifier, convention `${from}_to_${to}_${type}`. |
| `from_region`, `to_region` | `RegionId` | Directed endpoints. Add a reverse route separately for bidirectional travel. |
| `transport_type` | `TransportType` | Mode of transport. Drives comfort/scoring heuristics. |
| `duration_hours` | `number` | Door-to-door travel time in hours. |
| `cost_usd` | `number` | Typical cost in USD per person. |
| `comfort_score` | `number` | 0.0 (agonizing) – 1.0 (luxurious). |
| `scenic_value` | `number` | 0.0 – 1.0; rewards scenic routes. |
| `frequency` | `string` | Human-readable frequency. |
| `is_night_journey` | `boolean` | True if the route is typically overnight (saves a hostel night). |
| `requires_advance_booking` | `boolean` | True if walk-up booking is risky. |
| `advance_booking_days` | `number` | Recommended lead time in days. |
| `booking_difficulty` | `number` | 0.0 (trivial) – 1.0 (very hard). Feeds the Risk sub-score. |
| `visa_requirements` | `string` | Free-text note on any visa implications (usually "No additional visa required"). |
| `seasonal_open_months` | `number[] \| null` | Months (1–12) the route operates; `null` = year-round. Used by HC-03. |
| `notes` | `string` | Free-text tips (e.g. "Book lower berth for smoother ride"). |

### Sample record

```json
{
  "route_id": "TH-C_to_TH-N_sleeper_train",
  "from_region": "TH-C",
  "to_region": "TH-N",
  "transport_type": "SLEEPER_TRAIN",
  "duration_hours": 13,
  "cost_usd": 30,
  "comfort_score": 0.7,
  "scenic_value": 0.6,
  "frequency": "daily",
  "is_night_journey": true,
  "requires_advance_booking": false,
  "advance_booking_days": 0,
  "booking_difficulty": 0.2,
  "visa_requirements": "No additional visa required.",
  "seasonal_open_months": null,
  "notes": "Bangkok–Chiang Mai sleeper train #9 or #13. Book lower berth for smoother ride."
}
```

### Override & import

- **Override:** `setTransportOverride(route_id, patch)`. Patches shallow-merge: `{ ...route, ...patch }`.
- **Import:** the Transport editor's Import JSON accepts a `TransportRoute[]` (merge by `route_id`) or a full array (replace).

---

## 4. Festivals

Static file: `src/lib/data/festivals.ts` → `FESTIVALS: FestivalEvent[]`. Curated events for the trip window (Feb–Aug 2027). Lunar festivals set `is_lunar_based: true`.

### Interface

```ts
type FestivalTier = 1 | 2 | 3;   // 1 = marquee, 3 = minor

interface FestivalEvent {
  festival_id: string;
  region_id: RegionId;
  name: string;
  tier: FestivalTier;
  month: number;                 // 1–12, or 0 for monthly-recurring markers
  day_of_month: number | null;
  duration_days: number;
  recurrence: string;            // "annual" | "monthly" | "lunar" | "once"
  is_lunar_based: boolean;
  importance: number;            // 0.0–1.0
  notes: string;
}
```

### Field descriptions

| Field | Type | Description |
| --- | --- | --- |
| `festival_id` | `string` | Stable identifier, convention `${region_id}-${NAME}`. |
| `region_id` | `RegionId` | Region where the festival is celebrated. |
| `name` | `string` | Festival name. |
| `tier` | `1 \| 2 \| 3` | 1 = marquee (Songkran, Holi), 2 = notable, 3 = minor. Weighted by `settings.festival_weights`. |
| `month` | `number` | 1–12. Use `0` for monthly-recurring markers (e.g. Full Moon Party). |
| `day_of_month` | `number \| null` | Day of month, or `null` if variable / lunar. |
| `duration_days` | `number` | Length of the festival in days. |
| `recurrence` | `string` | `"annual"`, `"monthly"`, `"lunar"`, or `"once"`. |
| `is_lunar_based` | `boolean` | True if dates shift year-to-year on the lunar calendar. |
| `importance` | `number` | 0.0–1.0 cultural/tourism importance. Modulates the tier weight. |
| `notes` | `string` | Free-text planning tips (e.g. "Book accommodation 2+ weeks ahead"). |

### Sample record

```json
{
  "festival_id": "TH-C-SONGKRAN",
  "region_id": "TH-C",
  "name": "Songkran (Thai New Year Water Festival)",
  "tier": 1,
  "month": 4,
  "day_of_month": 13,
  "duration_days": 3,
  "recurrence": "annual",
  "is_lunar_based": false,
  "importance": 1.0,
  "notes": "April 13–15 annually. Streets close in central Bangkok. Extremely social water fights. Book accommodation 2+ weeks ahead."
}
```

### Override & import

- **Override:** `setFestivalOverride(festival_id, patch)` for field-level edits on existing events.
- **Add:** `addFestival(festival)` — appends a brand-new event (stored in `festivalAdded`).
- **Remove:** `removeFestival(festival_id)` — filters the event out (stored in `festivalRemoved`).
- **Import:** the Festivals editor's Import JSON accepts a `FestivalEvent[]` (merge adds/updates by `festival_id`).

---

## 5. Costs

Static file: `src/lib/data/costs.ts` → `COSTS: Record<RegionId, CostRecord>`. Per-region daily cost breakdown as `[min, max]` USD ranges for budget backpackers.

### Interface

```ts
interface CostRecord {
  region_id: RegionId;
  dorm_usd: [number, number];          // hostel dorm bed
  food_usd: [number, number];
  local_transport_usd: [number, number];
  activities_usd: [number, number];
  daily_total_usd: [number, number];
}
```

### Field descriptions

| Field | Type | Description |
| --- | --- | --- |
| `region_id` | `RegionId` | Parent region. |
| `dorm_usd` | `[number, number]` | `[min, max]` USD per night for a hostel dorm bed. |
| `food_usd` | `[number, number]` | `[min, max]` USD per day for street food + casual restaurants. |
| `local_transport_usd` | `[number, number]` | `[min, max]` USD per day for local transit (songthaew, Grab, scooter fuel). |
| `activities_usd` | `[number, number]` | `[min, max]` USD per day for tours, dives, entrance fees. |
| `daily_total_usd` | `[number, number]` | `[min, max]` USD total per day — should equal the sum of the above (within rounding). Used by the Cost sub-score and HC-08. |

### Sample record

```json
{
  "region_id": "TH-S",
  "dorm_usd": [8, 12],
  "food_usd": [8, 15],
  "local_transport_usd": [5, 10],
  "activities_usd": [15, 30],
  "daily_total_usd": [36, 67]
}
```

### Override & import

- **Override:** `setCostOverride(region_id, patch)`. Patches shallow-merge.
- **Import:** the Costs editor's Import JSON accepts a `Record<RegionId, Partial<CostRecord>>` (merge) or a full `Record<RegionId, CostRecord>` (replace).

---

## 6. Visas

Static file: `src/lib/data/visas.ts` → `VISAS: VisaRequirement[]`. Per country × passport. The bundled data targets EU passport holders; add records for other nationalities as needed.

### Interface

```ts
type VisaType = "VISA_FREE" | "VOA" | "E_VISA" | "ADVANCE" | "UNKNOWN";

interface VisaRequirement {
  visa_id: string;
  country_code: CountryCode;
  passport_nationality: string;     // e.g. "EU", "US", "UK"
  visa_type: VisaType;
  fee_usd: number;
  max_stay_days: number;
  processing_days: number;
  multiple_entry: boolean;
  extendable: boolean;
  extension_days: number | null;
  notes: string;
}
```

### Field descriptions

| Field | Type | Description |
| --- | --- | --- |
| `visa_id` | `string` | Stable identifier, convention `${country}-${nationality}-${type}`. |
| `country_code` | `CountryCode` | Destination country. |
| `passport_nationality` | `string` | Traveler's passport (matched against `settings.passport_nationality`). |
| `visa_type` | `VisaType` | `VISA_FREE`, `VOA` (visa on arrival), `E_VISA`, `ADVANCE` (embassy), or `UNKNOWN`. |
| `fee_usd` | `number` | Visa fee in USD. Feeds the Visa sub-score and total cost. |
| `max_stay_days` | `number` | Maximum continuous stay. **Used by HC-02** (Visa Overstay). |
| `processing_days` | `number` | Lead time required before travel. |
| `multiple_entry` | `boolean` | True if the visa allows re-entry. |
| `extendable` | `boolean` | True if an in-country extension is possible. |
| `extension_days` | `number \| null` | Days an extension grants, or `null` if not extendable. |
| `notes` | `string` | Free-text tips (e.g. "60 days by air, 30 by land"). |

### Sample record

```json
{
  "visa_id": "TH-EU-VISA_FREE",
  "country_code": "TH",
  "passport_nationality": "EU",
  "visa_type": "VISA_FREE",
  "fee_usd": 0,
  "max_stay_days": 60,
  "processing_days": 0,
  "multiple_entry": false,
  "extendable": true,
  "extension_days": 30,
  "notes": "60 days by air, 30 by land. Extendable at immigration for ~$15. Visa runs common."
}
```

### Override & import

- **Override:** `setVisaOverride(visa_id, patch)`. Patches shallow-merge.
- **Import:** the Visas editor's Import JSON accepts a `VisaRequirement[]` (merge by `visa_id`) or a full array (replace).
- **Lookup helper:** `findVisa(countryCode, nationality)` returns the matching `VisaRequirement` or `undefined`.

---

## 7. Activities

Static file: `src/lib/data/activity.ts` → `ACTIVITY: Record<RegionId, ActivityScoreRecord>`. Each region is scored 0.0–1.0 across **12 activity dimensions**.

### Interface

```ts
type ActivityKey =
  | "hiking" | "mountains" | "beaches" | "diving"
  | "wildlife" | "scooter" | "culture" | "food"
  | "nightlife" | "adventure" | "freedom" | "relaxation";

type ActivityScoreRecord = Record<ActivityKey, number>;   // all 0.0–1.0
```

### The 12 dimensions

| Key | What it captures |
| --- | --- |
| `hiking` | Quality and variety of day hikes and trekking. |
| `mountains` | Mountain scenery, high-altitude access, multi-day treks. |
| `beaches` | Beach quality, swimming, sunbathing. |
| `diving` | Scuba / freedive sites and infrastructure. |
| `wildlife` | National parks, safaris, animal encounters. |
| `scooter` | Quality of roads and scenery for scooter/motorbike trips. |
| `culture` | Temples, historic sites, living traditions. |
| `food` | Street food, regional cuisine, cooking classes. |
| `nightlife` | Bars, clubs, parties. |
| `adventure` | Adrenaline activities (rafting, climbing, paragliding). |
| `freedom` | Openness to independent travel, low bureaucracy, freedom of movement. |
| `relaxation` | Wellness, spas, yoga, quiet. |

The Activity sub-score is the dot product of the region's activity vector with the user's `activity_interests` vector (both normalized to sum to 1.0), weighted by visit duration and summed across the itinerary.

### Sample record

```json
{
  "region_id": "TH-N",
  "hiking": 0.85,
  "mountains": 0.78,
  "beaches": 0.0,
  "diving": 0.0,
  "wildlife": 0.45,
  "scooter": 0.92,
  "culture": 0.78,
  "food": 0.85,
  "nightlife": 0.65,
  "adventure": 0.72,
  "freedom": 0.88,
  "relaxation": 0.55
}
```

### Override & import

- **Override:** `setActivityOverride(region_id, patch)` where `patch` is `Partial<ActivityScoreRecord>`. You can override a single dimension (e.g. just `hiking`) without touching the others.
- **Import:** the Activities editor's Import JSON accepts a `Record<RegionId, Partial<ActivityScoreRecord>>` (merge) or a full `Record<RegionId, ActivityScoreRecord>` (replace).

---

## 8. Social

Static file: `src/lib/data/social.ts` → `SOCIAL: Record<RegionId, SocialScoreRecord>`. Captures the backpacker social scene per region.

### Interface

```ts
interface SocialScoreRecord {
  region_id: RegionId;
  hostel_density: number;           // 0.0–1.0
  social_score: number;             // 0.0–1.0
  solo_traveler_ratio: number;      // 0.0–1.0
  english_prevalence: number;       // 0.0–1.0
  common_nationalities: string;
  party_scene: number;              // 0.0–1.0
  community_events: string;
}
```

### Field descriptions

| Field | Type | Description |
| --- | --- | --- |
| `region_id` | `RegionId` | Parent region. |
| `hostel_density` | `number` | 0.0 (none) – 1.0 (saturated). More hostels = easier to meet people. |
| `social_score` | `number` | 0.0–1.0 composite "how easy is it to meet other backpackers here". |
| `solo_traveler_ratio` | `number` | 0.0–1.0 share of travelers who are solo. Higher = easier to buddy up. |
| `english_prevalence` | `number` | 0.0–1.0 ease of getting by in English. |
| `common_nationalities` | `string` | Free-text list of the most common traveler nationalities. |
| `party_scene` | `number` | 0.0 (quiet) – 1.0 (full moon). |
| `community_events` | `string` | Free-text list of recurring social events (pub crawls, trekking groups, etc.). |

### Sample record

```json
{
  "region_id": "TH-S",
  "hostel_density": 0.95,
  "social_score": 0.95,
  "solo_traveler_ratio": 0.55,
  "english_prevalence": 0.85,
  "common_nationalities": "European, Australian, Israeli",
  "party_scene": 0.95,
  "community_events": "Full Moon Party, diving groups, pub crawls, beach parties"
}
```

### Override & import

- **Override:** `setSocialOverride(region_id, patch)`. Patches shallow-merge.
- **Import:** the Social editor's Import JSON accepts a `Record<RegionId, Partial<SocialScoreRecord>>` (merge) or a full `Record<RegionId, SocialScoreRecord>` (replace).

---

## Override & import reference

### Where overrides live

All overrides are stored in the `dataOverridesStore` (Zustand, persisted to `localStorage` under the key `abp-data-overrides-v3`). The store has eight sub-records, one per source:

| Source | Store field | Key | Patch type |
| --- | --- | --- | --- |
| Weather | `weather` | `${region_id}-${month}-${half}` | full `WeatherRecord` |
| Regions | `regions` | `region_id` | `Partial<TravelRegion>` |
| Transport | `transport` | `route_id` | `Partial<TransportRoute>` |
| Festivals | `festivals` + `festivalAdded` + `festivalRemoved` | `festival_id` | `Partial<FestivalEvent>` / new / removed |
| Costs | `costs` | `region_id` | `Partial<CostRecord>` |
| Visas | `visas` | `visa_id` | `Partial<VisaRequirement>` |
| Activities | `activity` | `region_id` | `Partial<ActivityScoreRecord>` |
| Social | `social` | `region_id` | `Partial<SocialScoreRecord>` |

### The effective bundle

`getEffectiveDataBundle()` in `src/lib/data/effective.ts` merges the static defaults with the overrides and returns a single `DataBundle`:

```ts
interface DataBundle {
  regions: Record<RegionId, TravelRegion>;
  weather: WeatherRecord[];
  transport: TransportRoute[];
  social: Record<RegionId, SocialScoreRecord>;
  activity: Record<RegionId, ActivityScoreRecord>;
  festivals: FestivalEvent[];
  visas: VisaRequirement[];
  costs: Record<RegionId, CostRecord>;
}
```

The merged bundle is cached for 500 ms (or until the override snapshot changes). The scoring engine, all views, and all data editors read from this bundle, so overrides take effect within ~200 ms.

### Import / export format

Every editor exposes **Export JSON** and **Import JSON**. The formats:

| Source | Export shape | Import shape (merge) | Import shape (replace) |
| --- | --- | --- | --- |
| Regions | `Record<RegionId, TravelRecord>` | `Record<RegionId, Partial<TravelRegion>>` | `Record<RegionId, TravelRegion>` |
| Weather | `WeatherRecord[]` | `WeatherRecord[]` | `WeatherRecord[]` |
| Transport | `TransportRoute[]` | `TransportRoute[]` | `TransportRoute[]` |
| Festivals | `FestivalEvent[]` | `FestivalEvent[]` | `FestivalEvent[]` |
| Costs | `Record<RegionId, CostRecord>` | `Record<RegionId, Partial<CostRecord>>` | `Record<RegionId, CostRecord>` |
| Visas | `VisaRequirement[]` | `VisaRequirement[]` | `VisaRequirement[]` |
| Activities | `Record<RegionId, ActivityScoreRecord>` | `Record<RegionId, Partial<ActivityScoreRecord>>` | `Record<RegionId, ActivityScoreRecord>` |
| Social | `Record<RegionId, SocialScoreRecord>` | `Record<RegionId, Partial<SocialScoreRecord>>` | `Record<RegionId, SocialScoreRecord>` |

When you choose **merge**, existing overrides for that source are preserved and the imported records are upserted on top. When you choose **replace**, all existing overrides for that source are cleared first.

### Reset

Each editor has a **Reset to defaults** button that clears all overrides for that source. **Settings → Data → Reset all overrides** clears every source at once.

---

## v5 type & persistence reference

The v5 release introduces two new types and a new persistence shape. They're documented here alongside the data schemas because they're tightly coupled to how the UI reads region state.

### `MapMode` type

Defined in `src/types/index.ts`:

```ts
export type MapMode = "planning" | "itinerary";
```

- **`"planning"`** — the default. The map treats every region equally (medium pins, country colors) so you can browse the 36-region catalog.
- **`"itinerary"`** — focuses on the current route: visited pins become large and numbered, non-route pins fade to gray, transport route lines draw between consecutive visits with emoji midpoints, and the viewport auto-fits the visits.

`MapMode` lives in `uiStore.mapMode` and is persisted to `localStorage`. See [dev-guide.md → v5 architecture additions](dev-guide.md#v5-architecture-additions) for the store wiring and [dev-guide.md → Adding a new map mode](dev-guide.md#adding-a-new-map-mode) for the recipe to extend it.

### `hiddenRegions` persistence format

`hiddenRegions` is the user's set of discarded regions. In-memory it's a `Set<RegionId>`:

```ts
// src/stores/uiStore.ts
hiddenRegions: Set<RegionId>;
```

Because `Set` is not JSON-serializable, the Zustand `persist` middleware serializes it as a plain array of region ID strings. The full `localStorage["abp-ui-v5"]` payload (truncated to the v5-relevant fields) looks like:

```json
{
  "state": {
    "activeView": "map",
    "sidebarCollapsed": false,
    "showWeatherOverlay": true,
    "showFestivalMarkers": true,
    "showTransportLayer": false,
    "tileLayer": "light",
    "legendCollapsed": false,
    "mapMode": "planning",
    "hiddenRegions": ["LA-N", "MM-Y", "UZ-S"],
    "savedItineraries": []
  },
  "version": 0
}
```

On load, the `merge` callback rehydrates the array back into a `Set`:

```ts
merge: (persisted: any, current) => {
  const merged = { ...current, ...persisted };
  if (Array.isArray(persisted?.hiddenRegions)) {
    merged.hiddenRegions = new Set(persisted.hiddenRegions);
  }
  return merged;
}
```

If you're building an external tool that needs to read or write a user's hidden set (e.g. a backup/restore script), read/write `JSON.parse(localStorage.getItem("abp-ui-v5")).state.hiddenRegions` as a `string[]`.

**Effect on the optimizer:** the `Set` is passed (as a `string[]` for serialization across `postMessage`) into the optimizer worker, where it's rehydrated to a `Set` and forwarded to `generateNeighbor`'s `insert_acclim` / `insert_wishlist` / `replace` branches via the `filterHidden` helper. See [dev-guide.md → `hiddenRegions` flow into the optimizer](dev-guide.md#hiddenregions-flow-into-the-optimizer) for the full call graph.
