// ───────────────────────────────────────────────────────────────────────────
// Asia Backpacking Trip Planner v6.0 — Type Definitions
// All TypeScript interfaces for data models, scoring engine, and stores.
// ───────────────────────────────────────────────────────────────────────────

// ── Primitives ──────────────────────────────────────────────────────────────
export type RegionId = string; // e.g. "TH-N", "IN-LD"
export type CountryCode = string; // ISO 3166-1 alpha-2
export type HalfMonth = 1 | 2;

export type TransportType =
  | "LAND_BORDER"
  | "SLEEPER_BUS"
  | "SLEEPER_TRAIN"
  | "FERRY"
  | "FLIGHT_CHEAP"
  | "FLIGHT_EXPENSIVE"
  | "LOCAL_BUS"
  | "TRAIN"
  | "SCOOTER_RENTAL"
  | "SHARED_TAXI";

export type WeatherCategory =
  | "EXCELLENT"
  | "GOOD"
  | "REASONABLE"
  | "NOT_RECOMMENDED";

export type VisaType = "VISA_FREE" | "VOA" | "E_VISA" | "ADVANCE" | "UNKNOWN";
export type FestivalTier = 1 | 2 | 3;
export type ConstraintSeverity = "BLOCK" | "WARN" | "INFO";

export type RecommendationType =
  | "TIMING_SHIFT"
  | "ROUTE_SWAP"
  | "ADD_REGION"
  | "REMOVE_REGION"
  | "DURATION_ADJUST";

export type ClimateZone =
  | "tropical_monsoon"
  | "himalayan_alpine"
  | "subtropical_highland"
  | "tropical_savanna"
  | "arid"
  | "humid_subtropical"
  | "oceanic"
  | "tropical_rainforest"
  | "alpine";

export type ElevationProfile =
  | "sea_level"
  | "coastal"
  | "mid_elevation"
  | "high_altitude";

// ── Data Layer ──────────────────────────────────────────────────────────────
export interface TravelRegion {
  region_id: RegionId;
  country_code: CountryCode;
  region_name: string;
  emoji: string;
  destinations: string[]; // v7: popular destinations within this region
  lat: number;
  lng: number;
  climate_zone: ClimateZone;
  elevation_profile: ElevationProfile;
  min_elevation_m: number; // v7: low elevation
  max_elevation_m: number; // v7: high elevation
  requires_acclimatization: boolean;
  health_risk_score: number;
  connectivity_score: number;
  peak_months: number[];
  shoulder_months: number[];
  off_months: number[];
  daily_budget_usd: [number, number];
  recommended_duration_days?: [number, number]; // v7: optional (removed from required)
  attractions: string;
  transport_connections: string[];
  confidence_score: number;
  hidden_by_default: boolean;
  // v7: rich content fields (populated by research in Task 3)
  overview_description?: string;
  activity_descriptions?: Partial<Record<ActivityKey, { description: string; rationale: string }>>;
  social_description?: string;
  // v8 (task9-health): health & safety information for backpackers
  health_description?: string; // v8: detailed health information
  health_risks?: string[]; // v8: list of specific health risks (e.g. "Malaria risk in rural areas")
  vaccinations_recommended?: string[]; // v8: recommended vaccinations
  health_score?: number; // v8: 0.0-1.0, separate from health_risk_score (1.0 = very safe, 0.0 = very risky)
}

export interface WeatherRecord {
  region_id: RegionId;
  month: number; // 1–12
  half: HalfMonth; // 1 = days 1–15; 2 = days 16–31
  temp_avg_c: number;
  rainfall_mm: number;
  rainy_days: number;
  humidity_pct: number;
  uv_index: number;
  sea_swell_m: number | null;
  typhoon_risk: boolean;
  weather_category: WeatherCategory;
  weather_score: number; // 0.0–1.0
  hiking_suitability: number; // 0.0–1.0
  beach_suitability: number; // 0.0–1.0
  notes: string;
}

/**
 * @deprecated Use {@link TransportCost} instead. The legacy transport model
 * distinguished bus/train/flight routes; v6 collapses these into a single
 * cost-based model per region pair. Kept for backward compatibility with
 * existing data overrides and the legacy TransportDataEditor.
 */
export interface TransportRoute {
  route_id: string;
  from_region: RegionId;
  to_region: RegionId;
  transport_type: TransportType;
  duration_hours: number;
  cost_usd: number;
  comfort_score: number; // 0.0–1.0
  scenic_value: number; // 0.0–1.0
  frequency: string;
  is_night_journey: boolean;
  requires_advance_booking: boolean;
  advance_booking_days: number;
  booking_difficulty: number; // 0.0–1.0
  visa_requirements: string;
  seasonal_open_months: number[] | null; // null = year-round
  notes: string;
}

/**
 * v6 cost-based transport model.
 * A single transport connection between two regions, derived from the cheapest
 * available route (any type) with duration_hours ≤ 48. A→B can differ from B→A.
 *
 * The `score` is auto-computed from cost + duration:
 *   score = 1 - clamp(cost_usd / 500, 0, 1) * 0.7 - clamp(duration_hours / 48, 0, 1) * 0.3
 */
export interface TransportCost {
  from_region: RegionId;
  to_region: RegionId; // A→B can differ from B→A
  cost_usd: number; // lowest realistic price achievable
  duration_hours: number; // estimated travel time (must be <= 48h)
  score: number; // 0.0–1.0, where 1.0 = cheapest/fastest. Calculated from cost + duration.
  notes: string; // brief explanation of how the cost was estimated
}

export interface SocialScoreRecord {
  region_id: RegionId;
  hostel_density: number; // 0.0–1.0
  social_score: number; // 0.0–1.0
  solo_traveler_ratio: number; // 0.0–1.0
  english_prevalence: number; // 0.0–1.0
  common_nationalities: string;
  party_scene: number; // 0.0–1.0
  community_events: string;
}

export type ActivityKey =
  | "hiking"
  | "mountains"
  | "beaches"
  | "diving"
  | "wildlife"
  | "scooter"
  | "culture"
  | "food"
  | "nightlife"
  | "adventure"
  | "freedom"
  | "relaxation";

export type ActivityScoreRecord = Record<ActivityKey, number>;

export interface FestivalEvent {
  festival_id: string;
  region_id: RegionId;
  name: string;
  tier: FestivalTier;
  month: number;
  day_of_month: number | null;
  duration_days: number;
  recurrence: string; // annual | monthly | lunar | once
  is_lunar_based: boolean;
  importance: number; // 0.0–1.0
  notes: string;
}

export interface VisaRequirement {
  visa_id: string;
  country_code: CountryCode;
  passport_nationality: string;
  visa_type: VisaType;
  fee_usd: number;
  max_stay_days: number;
  processing_days: number;
  multiple_entry: boolean;
  extendable: boolean;
  extension_days: number | null;
  notes: string;
}

export interface CostRecord {
  region_id: RegionId;
  dorm_usd: [number, number];
  food_usd: [number, number];
  local_transport_usd: [number, number];
  activities_usd: [number, number];
  daily_total_usd: [number, number];
}

// ── Itinerary Layer ─────────────────────────────────────────────────────────
export interface RegionVisit {
  visit_id: string; // uuid
  region_id: RegionId;
  start_date: string; // ISO 8601 (YYYY-MM-DD)
  end_date: string; // ISO 8601 (YYYY-MM-DD)
  duration_days: number;
  gap_days_before: number; // gap (in days) between previous visit end and this visit start
  is_transit: boolean; // exempts from HC-06 minimum duration check
  is_manual_override: boolean;
}

export interface Itinerary {
  itinerary_id: string;
  name: string;
  trip_start_date: string;
  visits: RegionVisit[];
  user_settings: UserSettings;
  created_at: string;
  updated_at: string;
}

// ── Settings Layer ──────────────────────────────────────────────────────────
export interface ScoringWeights {
  weather: number;
  transport: number;
  cost: number;
  social: number;
  activity: number;
  diversity: number;
  risk: number;
  festival: number;
  visa: number;
  // Invariant: sum of all values === 1.0
}

export interface ActivityInterests {
  hiking: number;
  mountains: number;
  beaches: number;
  diving: number;
  wildlife: number;
  scooter: number;
  culture: number;
  food: number;
  nightlife: number;
  adventure: number;
  freedom: number;
  relaxation: number;
  // Invariant: sum of all values === 1.0
}

export type RiskTolerance = "LOW" | "MEDIUM" | "HIGH";

export interface UserSettings {
  weights: ScoringWeights;
  activity_interests: ActivityInterests;
  budget_usd: number;
  /** @deprecated v8 (task10-visas) — kept as the primary passport (passports[0])
   * for backward compat. Use {@link passports} for the full list. */
  passport_nationality: string;
  /** v8 (task10-visas) — list of passport nationalities the user holds
   * (e.g. ["IL", "NL"]). The first element is the "primary" passport used
   * for visa scoring and HC-02 visa-overstay checks. Defaults to ["EU"]. */
  passports: string[];
  visa_budget_usd: number;
  risk_tolerance: RiskTolerance;
  max_daily_budget: number; // for Cost Score
  max_transport_budget: number;
  // The dead v2 `overrides` object has been removed. All data overrides
  // now flow through dataOverridesStore → getEffectiveDataBundle().
  constraint_overrides: Partial<Record<string, boolean>>; // HC-01..HC-08
  festival_weights: { tier1: number; tier2: number; tier3: number };
}

// ── Scoring Engine Output ───────────────────────────────────────────────────
export interface ScoreResult {
  total: number; // SCORE_TOTAL, 0.0–1.0
  weather: number; // W
  transport: number; // T
  cost: number; // C
  social: number; // SOC
  activity: number; // A
  diversity: number; // D
  risk: number; // R
  festival: number; // F
  visa: number; // V
  auxiliary: AuxiliaryMetrics;
  warnings: ConstraintViolation[];
  blockViolations: ConstraintViolation[];
  recommendations: Recommendation[];
  blocked: boolean; // true if any BLOCK violation fires
}

export interface ConstraintViolation {
  constraint_id: string; // "HC-01" through "HC-08"
  severity: ConstraintSeverity;
  message: string;
  affected_visit_ids: string[];
  suggestion?: string;
}

export interface Recommendation {
  type: RecommendationType;
  priority: number; // 1 = most important
  description: string;
  expected_score_delta: number;
  affected_visit_ids: string[];
  // P2-37/P2-38: optional structured payload for Apply buttons
  delta_days?: number; // for TIMING_SHIFT (default 7 if omitted)
  target_region_id?: RegionId; // for ADD_REGION (default: first unvisited)
}

export interface AuxiliaryMetrics {
  total_distance_km: number;
  transport_legs: number;
  transport_days: number;
  transport_cost_usd: number;
  accommodation_cost_usd: number;
  food_cost_usd: number;
  activity_cost_usd: number;
  visa_cost_usd: number;
  total_estimated_cost_usd: number;
  countries_visited: number;
  regions_visited: number;
  peak_season_days: number;
  off_season_days: number;
  backtracking_index: number;
}

// ── Engine Interface ────────────────────────────────────────────────────────
export interface DataBundle {
  regions: Record<RegionId, TravelRegion>;
  weather: WeatherRecord[];
  /** @deprecated v6 — kept for legacy UI; scoring uses transportCosts. */
  transport: TransportRoute[];
  /** v6 cost-based transport model — the source of truth for scoring. */
  transportCosts: TransportCost[];
  social: Record<RegionId, SocialScoreRecord>;
  activity: Record<RegionId, ActivityScoreRecord>;
  festivals: FestivalEvent[];
  visas: VisaRequirement[];
  costs: Record<RegionId, CostRecord>;
}

// Pure function — must have zero side effects:
export type ScoreItinerary = (
  visits: RegionVisit[],
  tripStartDate: string,
  data: DataBundle,
  settings: UserSettings,
) => ScoreResult;

// ── UI Layer ────────────────────────────────────────────────────────────────
export type ViewMode = "map" | "weather" | "transport" | "budget";

// v3.0 sidebar view identifiers — each is a focused, self-contained view
// task7 — the Analysis view (📈) unifies Score + Weather + Transport + Budget
// behind a single sub-sidebar. The four individual views are kept as
// AppView members so existing tests and direct-render paths still work.
export type AppView =
  | "map"
  | "itinerary"
  | "score"
  | "weather"
  | "transport"
  | "budget"
  | "analysis"
  | "settings"
  // Data editors
  | "data-regions"
  | "data-weather"
  | "data-transport"
  | "data-festivals"
  | "data-costs"
  | "data-visas"
  | "data-activities"
  | "data-social"
  // Tools
  | "optimize"
  | "examples"
  | "compare"
  | "docs"
  // v4.0 — AI Planning Assistant
  | "ai-assistant"
  // v5.0 — Region detail view + regions browser
  | "region-detail"
  | "regions-browser"
  // v8: Health data editor
  | "data-health";

export type MapMode = "planning" | "itinerary";

export type TileLayerKey = "light" | "dark" | "terrain" | "satellite" | "streets";

export type OptimizerAlgorithm = "greedy" | "sa" | "ga";

export interface OptimizationOptions {
  maxIterations: number;
  initialTemp?: number;
  coolingRate?: number;
  populationSize?: number;
  generations?: number;
  mutationRate?: number;
  elitism?: number;
  operations?: Record<string, boolean>;
  allowRemoveMustGo?: boolean;
  allowBudgetOverflow?: boolean;
  resolveBlocksFirst?: boolean;
  // task6 — extended constraint / preference controls
  /** Penalize transport time — neighbors with shorter total transport_days score higher. */
  preferShorterRoutes?: boolean;
  /** Penalize transport cost — neighbors with cheaper total transport_cost_usd score higher. */
  preferCheaperRoutes?: boolean;
  /** Penalize is_night_journey transport legs. */
  avoidNightJourneys?: boolean;
  /** Itineraries with more regions than this are rejected (default 12). */
  maxRegions?: number;
  /** Itineraries with fewer regions than this are rejected (default 2). */
  minRegions?: number;
  /** Optimizer stops as soon as effective score ≥ targetScore/100 (50–100). */
  targetScore?: number;
  /** Reproducible runs — seeds the RNG used by SA / GA neighborhood sampling. */
  randomSeed?: number;
  /** When true, neighbors that introduce a BLOCK violation are rejected outright. */
  checkConstraints?: boolean;
  /** Per-BLOCK-violation penalty applied by effectiveScore (default 0.15). */
  blockPenalty?: number;
}

/** task6 — structured change record for OptimizationResult.topVariants[].changeDetails. */
export type ChangeDetailType =
  | "added"
  | "removed"
  | "reordered"
  | "duration"
  | "timing"
  | "constraint_resolved";

export interface ChangeDetail {
  type: ChangeDetailType;
  /** Emoji icon for UI rendering (➕ ➖ 🔄 ⏱️ 📅 ✅). */
  icon: string;
  /** Human-readable summary, e.g. "Position 2: TH-N (14d, $345) → TH-S (18d, $927)". */
  text: string;
  /** Position (1-indexed) of the affected visit in the new itinerary, if applicable. */
  position?: number;
  /** Snapshot of the visit before the change, if applicable. */
  before?: { region_id: RegionId; days: number; cost_usd?: number };
  /** Snapshot of the visit after the change, if applicable. */
  after?: { region_id: RegionId; days: number; cost_usd?: number };
  /** Sub-score deltas attributable to this change (−1..+1 each, undefined = N/A). */
  scoreDelta?: Partial<ScoringWeights>;
  /** For constraint_resolved: which HC id was fixed (e.g. "HC-01"). */
  constraintId?: string;
}

export interface OptimizationResult {
  bestVisits: RegionVisit[];
  bestScore: ScoreResult;
  topVariants: Array<{
    visits: RegionVisit[];
    score: number;
    description: string;
    /** Plain-text change summaries (backward-compat). */
    changes: string[];
    /** task6 — structured change records for richer UI rendering. */
    changeDetails?: ChangeDetail[];
    /** task6 — per-variant final sub-score breakdown (0..1 each). */
    subScores?: ScoringWeights;
    /** task6 — auxiliary metrics (total days, total cost, etc.) for compare table. */
    auxiliary?: AuxiliaryMetrics;
    /** task6 — number of BLOCK violations remaining in this variant. */
    blockCount?: number;
  }>;
  iterationsCompleted?: number;
  history?: Array<{ iteration: number; bestScore: number }>;
}

export interface SavedItinerary {
  id: string;
  name: string;
  score: number;
  visits: RegionVisit[];
  trip_start_date: string;
  saved_at: string;
  builtin?: boolean;
  emoji?: string;
  tags?: string[];
}

export interface ExampleItinerary {
  id: string;
  name: string;
  emoji: string;
  description: string;
  style: string;
  startDate: string;
  visits: Array<{
    region_id: RegionId;
    duration_days: number;
    gap_days_before: number;
  }>;
  tags: string[];
  expectedScore: number;
}

export const ACTIVITY_KEYS: ActivityKey[] = [
  "hiking",
  "mountains",
  "beaches",
  "diving",
  "wildlife",
  "scooter",
  "culture",
  "food",
  "nightlife",
  "adventure",
  "freedom",
  "relaxation",
];

export const DEFAULT_WEIGHTS: ScoringWeights = {
  weather: 0.22,
  transport: 0.17,
  cost: 0.15,
  social: 0.15,
  activity: 0.13,
  diversity: 0.09,
  risk: 0.05,
  festival: 0.03,
  visa: 0.01,
};

export const DEFAULT_ACTIVITY_INTERESTS: ActivityInterests = {
  hiking: 0.18,
  mountains: 0.16,
  scooter: 0.12,
  beaches: 0.1,
  diving: 0.08,
  food: 0.08,
  culture: 0.08,
  wildlife: 0.07,
  adventure: 0.06,
  nightlife: 0.04,
  freedom: 0.02,
  relaxation: 0.01,
};

export const DEFAULT_SETTINGS: UserSettings = {
  weights: DEFAULT_WEIGHTS,
  activity_interests: DEFAULT_ACTIVITY_INTERESTS,
  budget_usd: 9000,
  passport_nationality: "EU",
  passports: ["EU"],
  visa_budget_usd: 400,
  risk_tolerance: "MEDIUM",
  max_daily_budget: 65,
  max_transport_budget: 1500,
  constraint_overrides: {},
  festival_weights: { tier1: 1.0, tier2: 0.7, tier3: 0.4 },
};

export const SUB_SCORE_LABELS: Record<keyof ScoringWeights, string> = {
  weather: "Weather",
  transport: "Transport",
  cost: "Cost",
  social: "Social",
  activity: "Activity",
  diversity: "Diversity",
  risk: "Risk",
  festival: "Festival",
  visa: "Visa",
};

export const SUB_SCORE_DESCRIPTIONS: Record<keyof ScoringWeights, string> = {
  weather: "Optimal season alignment for each region, weighted by duration.",
  transport: "Efficient, low-cost connections; penalizes backtracking.",
  cost: "Daily + transport cost efficiency against budget thresholds.",
  social: "Ease of meeting backpackers; rewards social clustering.",
  activity: "Coverage of your 12 activity interests across visits.",
  diversity: "Variety of countries, activities, and landscapes (Shannon).",
  risk: "Inverse of weather/health/logistical risk exposure.",
  festival: "Overlap of visit timing with significant festivals/events.",
  visa: "Penalty for expensive, complex, or risky visa sequences.",
};
