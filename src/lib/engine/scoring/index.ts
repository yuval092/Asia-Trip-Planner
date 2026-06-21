import type {
  RegionVisit,
  DataBundle,
  UserSettings,
  ScoreResult,
  AuxiliaryMetrics,
  ConstraintViolation,
  Recommendation,
  TravelRegion,
  WeatherRecord,
  TransportRoute,
  TransportCost,
  ActivityKey,
} from "@/types";
import { ACTIVITY_KEYS } from "@/types";
import {
  daysBetween,
  iterateHalfMonths,
  parseISO,
  addDays,
  toISO,
} from "@/lib/utils/date";
import { haversineKm, countBacktrackingEvents } from "@/lib/utils/geo";
import { evaluateHardConstraints } from "../constraints/hardConstraints";

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

// ── Helpers ────────────────────────────────────────────────────────────────
function totalTripDays(visits: RegionVisit[]): number {
  return visits.reduce((s, v) => s + v.duration_days, 0);
}

function durationWeight(v: RegionVisit, total: number): number {
  return total > 0 ? v.duration_days / total : 0;
}

/** Get the weather record for a region/month/half.
 * Overrides are now applied via getEffectiveDataBundle() (v3 dataOverridesStore),
 * so the dead v2 settings.overrides.weather read has been removed. */
function getWeatherScore(
  data: DataBundle,
  _settings: UserSettings,
  regionId: string,
  month: number,
  half: 1 | 2,
): WeatherRecord | undefined {
  return data.weather.find(
    (w) => w.region_id === regionId && w.month === month && w.half === half,
  );
}

/** Average weather score across all half-months a visit spans, weighted by days. */
function weightedWeatherScore(
  visit: RegionVisit,
  data: DataBundle,
  settings: UserSettings,
): { score: number; category: string; hiking: number; beach: number } {
  let totalScore = 0;
  let totalHiking = 0;
  let totalBeach = 0;
  let totalDays = 0;
  let worstCategory = "EXCELLENT";
  const categoryRank: Record<string, number> = {
    EXCELLENT: 4,
    GOOD: 3,
    REASONABLE: 2,
    NOT_RECOMMENDED: 1,
  };
  let worstRank = 5;
  for (const bucket of iterateHalfMonths(visit.start_date, visit.end_date)) {
    const w = getWeatherScore(data, settings, visit.region_id, bucket.month, bucket.half);
    if (!w) continue;
    const peakBonus =
      w.weather_category === "EXCELLENT" &&
      data.regions[visit.region_id]?.peak_months.includes(bucket.month)
        ? 0.1
        : 0;
    const shoulderPenalty = w.weather_category === "REASONABLE" ? 0.12 : 0;
    const offPenalty = w.weather_category === "NOT_RECOMMENDED" ? 0.35 : 0;
    const adjusted = clamp(w.weather_score + peakBonus - shoulderPenalty - offPenalty, 0, 1);
    totalScore += adjusted * bucket.daysInBucket;
    totalHiking += w.hiking_suitability * bucket.daysInBucket;
    totalBeach += w.beach_suitability * bucket.daysInBucket;
    totalDays += bucket.daysInBucket;
    if (categoryRank[w.weather_category] < worstRank) {
      worstRank = categoryRank[w.weather_category];
      worstCategory = w.weather_category;
    }
  }
  if (totalDays === 0) return { score: 0, category: "REASONABLE", hiking: 0, beach: 0 };
  return {
    score: totalScore / totalDays,
    category: worstCategory,
    hiking: totalHiking / totalDays,
    beach: totalBeach / totalDays,
  };
}

/** Get the best transport route between two adjacent visits.
 * P1-5: when parallel routes exist (e.g. cheap flight + sleeper train),
 * pick the one with the best cost×comfort composite rather than the first
 * match. Falls back to the first match if no candidates.
 *
 * @deprecated v6 — kept for legacy code paths; new code uses findTransportCost.
 */
function findRoute(data: DataBundle, from: string, to: string): TransportRoute | undefined {
  const candidates = data.transport.filter(
    (r) =>
      (r.from_region === from && r.to_region === to) ||
      (r.from_region === to && r.to_region === from),
  );
  if (candidates.length === 0) return undefined;
  if (candidates.length === 1) return candidates[0];
  // Best = highest composite of comfort, scenic, and inverse cost
  return candidates.reduce((best, r) => {
    const score = (r: TransportRoute) => r.comfort_score * 0.4 + r.scenic_value * 0.2 + (1 - Math.min(1, r.cost_usd / 300)) * 0.4;
    return score(r) > score(best) ? r : best;
  });
}

/**
 * v6: Look up the cost-based transport connection between two regions.
 * Supports one-hop chaining: if A→B is not defined, tries A→C→B for any
 * region C and sums the costs/durations. Returns the cheapest valid chain
 * (or direct route if one exists). The returned object's `notes` field
 * lists the hops when chaining is used.
 */
export function findTransportCost(
  data: DataBundle,
  from: string,
  to: string,
): TransportCost | undefined {
  if (from === to) {
    return {
      from_region: from,
      to_region: to,
      cost_usd: 0,
      duration_hours: 0,
      score: 1,
      notes: "Same region — no transport needed",
    };
  }
  const costs = data.transportCosts;
  // Direct A→B
  const direct = costs.find((c) => c.from_region === from && c.to_region === to);
  if (direct) return direct;
  // Direct reverse B→A — note A→B and B→A can differ, but as a fallback
  // for chain discovery we accept the reverse direction too.
  const reverse = costs.find((c) => c.from_region === to && c.to_region === from);
  if (reverse) {
    return {
      from_region: from,
      to_region: to,
      cost_usd: reverse.cost_usd,
      duration_hours: reverse.duration_hours,
      score: reverse.score,
      notes: `Using reverse route ${to}→${from} (costs may differ in the requested direction)`,
    };
  }
  // One-hop chaining: A → C → B. Iterate all C where A→C and C→B exist.
  let best: TransportCost | undefined;
  let bestCost = Infinity;
  const fromOut = costs.filter((c) => c.from_region === from);
  const toIn = costs.filter((c) => c.to_region === to);
  for (const leg1 of fromOut) {
    const mid = leg1.to_region;
    if (mid === to) continue;
    const leg2 = toIn.find((c) => c.from_region === mid);
    if (!leg2) continue;
    const totalCost = leg1.cost_usd + leg2.cost_usd;
    const totalDur = leg1.duration_hours + leg2.duration_hours;
    if (totalDur > 48) continue;
    if (totalCost < bestCost) {
      bestCost = totalCost;
      const c = clamp(totalCost / 500, 0, 1);
      const d = clamp(totalDur / 48, 0, 1);
      const score = Math.round((1 - c * 0.7 - d * 0.3) * 1e4) / 1e4;
      best = {
        from_region: from,
        to_region: to,
        cost_usd: totalCost,
        duration_hours: totalDur,
        score,
        notes: `Chained route via ${mid}: ${leg1.from_region}→${mid}→${leg2.to_region}`,
      };
    }
  }
  return best;
}

// ───────────────────────────────────────────────────────────────────────────
// W — Weather Score
// W = Σ weather_score(region_i, time_i) · duration_weight_i
// Higher is better: visits in peak/shoulder months score higher.
// ───────────────────────────────────────────────────────────────────────────
export function scoreWeather(
  visits: RegionVisit[],
  data: DataBundle,
  settings: UserSettings,
): number {
  const total = totalTripDays(visits);
  if (total === 0) return 0;
  let W = 0;
  for (const v of visits) {
    const { score } = weightedWeatherScore(v, data, settings);
    W += score * durationWeight(v, total);
  }
  return clamp(W, 0, 1);
}

// ───────────────────────────────────────────────────────────────────────────
// T — Transport Score (v6 cost-based model)
// T = 0.40·T_efficiency + 0.30·T_cost + 0.30·T_score
// where T_score is the average TransportCost.score across all legs.
// Backtracking penalty still applies.
// ───────────────────────────────────────────────────────────────────────────
export function scoreTransport(
  visits: RegionVisit[],
  data: DataBundle,
  settings: UserSettings,
  aux: AuxiliaryMetrics,
): number {
  if (visits.length < 2) return 0.8; // Single-region trip — no transport
  const totalDays = totalTripDays(visits);
  const budget = settings.budget_usd || 9000;

  // T_efficiency: total transport hours should not exceed (totalDays × 8)
  const efficiencyDenom = totalDays * 8;
  const T_efficiency = efficiencyDenom > 0
    ? 1 - clamp(aux.transport_days * 24 / efficiencyDenom, 0, 1)
    : 1;

  // T_cost: total transport cost should not exceed 30% of budget
  const T_cost = 1 - clamp(aux.transport_cost_usd / (budget * 0.3), 0, 1);

  // v6 — T_score: average TransportCost.score across all legs.
  // The score is auto-computed from cost + duration (cheaper + faster = higher).
  let scoreSum = 0;
  let legCount = 0;
  for (let i = 0; i < visits.length - 1; i++) {
    const cost = findTransportCost(data, visits[i].region_id, visits[i + 1].region_id);
    if (cost) {
      scoreSum += cost.score;
      legCount++;
    }
  }
  const T_score = legCount > 0 ? scoreSum / legCount : 0.3;

  let T = 0.4 * T_efficiency + 0.3 * T_cost + 0.3 * T_score;

  // Penalize legs where no transport cost data is available
  const missingLegs = (visits.length - 1) - legCount;
  T -= 0.08 * missingLegs;

  // Backtracking penalty — using region centroids
  const centroids = visits.map((v) => data.regions[v.region_id]).filter((r): r is TravelRegion => !!r);
  const backtrackEvents = countBacktrackingEvents(
    centroids.map((r) => ({ lat: r.lat, lng: r.lng })),
    500,
  );
  T -= 0.12 * backtrackEvents;

  return clamp(T, 0, 1);
}

// ───────────────────────────────────────────────────────────────────────────
// C — Cost Score
// C = 0.60·C_daily + 0.40·C_transport
// ───────────────────────────────────────────────────────────────────────────
export function scoreCost(
  visits: RegionVisit[],
  data: DataBundle,
  settings: UserSettings,
  aux: AuxiliaryMetrics,
): number {
  const total = totalTripDays(visits);
  if (total === 0) return 0;

  // C_daily: avg daily cost should be below MAX_DAILY_BUDGET
  const avgDaily = (aux.accommodation_cost_usd + aux.food_cost_usd + aux.activity_cost_usd) / total;
  let C_daily = 1 - clamp(avgDaily / settings.max_daily_budget, 0, 1);

  // Japan regions get a 0.80 multiplier (cost multiplier reflects disproportionate cost)
  // We model this by adding extra daily cost — already accounted in cost data.

  // C_transport
  const C_transport = 1 - clamp(aux.transport_cost_usd / settings.max_transport_budget, 0, 1);

  return clamp(0.6 * C_daily + 0.4 * C_transport, 0, 1);
}

// ───────────────────────────────────────────────────────────────────────────
// SOC — Social Score
// SOC = Σ social_score(region_i) · duration_weight_i · connectivity_bonus_i
// ───────────────────────────────────────────────────────────────────────────
export function scoreSocial(
  visits: RegionVisit[],
  data: DataBundle,
  settings: UserSettings,
): number {
  const total = totalTripDays(visits);
  if (total === 0) return 0;

  let SOC = 0;
  const midpoints = visits.map((v) => {
    const start = parseISO(v.start_date);
    const end = parseISO(v.end_date);
    return new Date((start.getTime() + end.getTime()) / 2);
  });

  for (let i = 0; i < visits.length; i++) {
    const v = visits[i];
    const social = data.social[v.region_id];
    if (!social) continue;
    const dw = durationWeight(v, total);
    // Count adjacent social regions (within ±14 days, social_score > 0.70)
    let adjacentCount = 0;
    for (let j = 0; j < visits.length; j++) {
      if (i === j) continue;
      const gap = Math.abs(daysBetween(midpoints[i], midpoints[j]));
      if (gap <= 14 && data.social[visits[j].region_id]?.social_score > 0.7) {
        adjacentCount++;
      }
    }
    const connectivityBonus = 1 + 0.05 * Math.min(adjacentCount, 3);
    SOC += social.social_score * dw * connectivityBonus;
  }

  // SOLO_REGION_PENALTY: more than 10 consecutive days with social_score < 0.45
  let isolatedStreak = 0;
  let maxStreak = 0;
  for (const v of visits) {
    const s = data.social[v.region_id]?.social_score ?? 0;
    if (s < 0.45) {
      isolatedStreak += v.duration_days;
      maxStreak = Math.max(maxStreak, isolatedStreak);
    } else {
      isolatedStreak = 0;
    }
  }
  if (maxStreak > 10) SOC -= 0.2;

  return clamp(SOC, 0, 1);
}

// ───────────────────────────────────────────────────────────────────────────
// A — Activity Score
// A = Σ_j interest_weight_j · activity_coverage_j
// activity_coverage_j = Σ_i activity_score_j(region_i) · duration_weight_i
// ───────────────────────────────────────────────────────────────────────────
export function scoreActivity(
  visits: RegionVisit[],
  data: DataBundle,
  settings: UserSettings,
): number {
  const total = totalTripDays(visits);
  if (total === 0) return 0;
  let A = 0;
  for (const key of ACTIVITY_KEYS) {
    const interestWeight = settings.activity_interests[key] || 0;
    if (interestWeight === 0) continue;
    let coverage = 0;
    for (const v of visits) {
      const activity = data.activity[v.region_id];
      if (!activity) continue;
      coverage += (activity[key] || 0) * durationWeight(v, total);
    }
    A += interestWeight * coverage;
  }
  return clamp(A, 0, 1);
}

// ───────────────────────────────────────────────────────────────────────────
// D — Diversity Score
// D = 0.40·D_country + 0.30·D_activity + 0.30·D_landscape
// ───────────────────────────────────────────────────────────────────────────
export function scoreDiversity(
  visits: RegionVisit[],
  data: DataBundle,
  _settings: UserSettings,
): number {
  const total = totalTripDays(visits);
  if (total === 0) return 0;
  const regions = visits.map((v) => data.regions[v.region_id]).filter((r): r is TravelRegion => !!r);
  if (regions.length === 0) return 0;

  // D_country
  const uniqueCountries = new Set(regions.map((r) => r.country_code)).size;
  const D_country = clamp(uniqueCountries / Math.max(regions.length, 1), 0, 1);

  // D_landscape — unique climate zones / visits
  const uniqueZones = new Set(regions.map((r) => r.climate_zone)).size;
  let D_landscape = uniqueZones / Math.max(regions.length, 1);

  // MAX_SAME_TYPE_STREAK — if >21 consecutive days in same climate_zone, -0.10
  let streak = 0;
  let maxStreak = 0;
  let lastZone: string | null = null;
  for (const v of visits) {
    const r = data.regions[v.region_id];
    if (!r) continue;
    if (r.climate_zone === lastZone) {
      streak += v.duration_days;
    } else {
      streak = v.duration_days;
      lastZone = r.climate_zone;
    }
    maxStreak = Math.max(maxStreak, streak);
  }
  if (maxStreak > 21) D_landscape -= 0.1;

  // D_activity — Shannon entropy over 12 activities
  // p_k = total days in regions where activity k has score > 0.60 / total_trip_days
  const p: Record<string, number> = {};
  let K_active = 0;
  for (const key of ACTIVITY_KEYS) {
    let days = 0;
    for (const v of visits) {
      const act = data.activity[v.region_id];
      if (act && (act[key as ActivityKey] || 0) > 0.6) {
        days += v.duration_days;
      }
    }
    if (days > 0) {
      p[key] = days / total;
      K_active++;
    }
  }
  let D_activity = 0;
  if (K_active > 1) {
    let entropy = 0;
    for (const key of Object.keys(p)) {
      entropy -= p[key] * Math.log2(p[key]);
    }
    D_activity = entropy / Math.log2(K_active);
  }

  // BEACH_FATIGUE_THRESHOLD — if >28 cumulative beach days, -0.08
  let beachDays = 0;
  for (const v of visits) {
    const act = data.activity[v.region_id];
    if (act && act.beaches > 0.75) beachDays += v.duration_days;
  }
  if (beachDays > 28) D_activity -= 0.08;

  return clamp(0.4 * D_country + 0.3 * D_activity + 0.3 * D_landscape, 0, 1);
}

// ───────────────────────────────────────────────────────────────────────────
// R — Risk Score (v6 — transport seasonal_open_months logic removed)
// R = 1 − clamp(risk_penalty, 0, 1)
// risk_penalty = 0.50·W_risk + 0.30·H_risk + 0.20·L_risk
// ───────────────────────────────────────────────────────────────────────────
export function scoreRisk(
  visits: RegionVisit[],
  data: DataBundle,
  settings: UserSettings,
  aux: AuxiliaryMetrics,
): number {
  const total = totalTripDays(visits);
  if (total === 0) return 0;

  // W_risk — weather risk: fraction of days in weather_score < 0.40, ×2.5
  let badWeatherDays = 0;
  for (const v of visits) {
    for (const bucket of iterateHalfMonths(v.start_date, v.end_date)) {
      const w = data.weather.find(
        (x) =>
          x.region_id === v.region_id &&
          x.month === bucket.month &&
          x.half === bucket.half,
      );
      if (w && w.weather_score < 0.4) badWeatherDays += bucket.daysInBucket;
    }
  }
  const monsoonFraction = badWeatherDays / total;
  const W_risk = clamp(monsoonFraction * 2.5, 0, 1);

  // H_risk — health risk weighted by duration
  let H_risk = 0;
  for (const v of visits) {
    const r = data.regions[v.region_id];
    if (!r) continue;
    H_risk += r.health_risk_score * durationWeight(v, total);
  }
  // Risk tolerance multiplier
  const toleranceMult = settings.risk_tolerance === "LOW" ? 1.2 : settings.risk_tolerance === "HIGH" ? 0.8 : 1;
  H_risk = clamp(H_risk * toleranceMult, 0, 1);

  // L_risk — logistical risk
  // visa_complexity = advance-visa entries / total entries
  const countryEntries = new Map<string, number>();
  for (const v of visits) {
    const r = data.regions[v.region_id];
    if (!r) continue;
    countryEntries.set(r.country_code, (countryEntries.get(r.country_code) || 0) + 1);
  }
  let advanceCount = 0;
  for (const cc of countryEntries.keys()) {
    const visa = data.visas.find(
      (x) => x.country_code === cc && x.passport_nationality === (settings.passports?.[0] || settings.passport_nationality),
    );
    if (visa?.visa_type === "ADVANCE") advanceCount++;
  }
  const visaComplexity = countryEntries.size > 0 ? advanceCount / countryEntries.size : 0;

  // v6: transport reliability risk now derives from the cost-based model.
  // Cheaper, higher-scored routes are presumed more reliable (frequent
  // land/sleeper service vs. scarce flights). A leg with no data is treated
  // as fully unreliable (risk contribution = 1.0), matching the comment above.
  let reliabilitySum = 0;
  const totalLegs = visits.length > 1 ? visits.length - 1 : 0;
  for (let i = 0; i < visits.length - 1; i++) {
    const cost = findTransportCost(data, visits[i].region_id, visits[i + 1].region_id);
    if (cost) {
      reliabilitySum += 1 - cost.score;
    } else {
      // No transport data → fully unreliable leg.
      reliabilitySum += 1;
    }
  }
  const transportReliabilityRisk = totalLegs > 0 ? reliabilitySum / totalLegs : 0.5;
  // v6: aux.transport_cost_usd / budget ratio serves as a budget-overrun risk.
  const transportBudgetRisk = clamp(aux.transport_cost_usd / Math.max(settings.max_transport_budget, 1), 0, 1);
  const L_risk = 0.4 * visaComplexity + 0.35 * transportReliabilityRisk + 0.25 * transportBudgetRisk;

  const riskPenalty = 0.5 * W_risk + 0.3 * H_risk + 0.2 * L_risk;
  return clamp(1 - riskPenalty, 0, 1);
}

// ───────────────────────────────────────────────────────────────────────────
// F — Festival Score
// F = Σ_i festival_overlap_score(region_i, start_i, end_i) · duration_weight_i
// ───────────────────────────────────────────────────────────────────────────
function festivalOverlap(
  visit: RegionVisit,
  data: DataBundle,
  settings: UserSettings,
): number {
  const festivals = data.festivals.filter((f) => f.region_id === visit.region_id);
  if (festivals.length === 0) return 0;
  const visitStart = parseISO(visit.start_date);
  const visitEnd = parseISO(visit.end_date);
  let total = 0;
  for (const f of festivals) {
    // For recurring monthly festivals, check if any occurrence falls in the visit window
    if (f.recurrence === "monthly" && f.day_of_month === null) {
      // Assume one occurrence per month during the visit.
      const months = new Set<number>();
      let cursor = new Date(visitStart);
      while (cursor <= visitEnd) {
        months.add(cursor.getMonth() + 1);
        cursor = addDays(cursor, 1);
      }
      // Credit one occurrence per distinct month in the visit window; the
      // final clamp to [0, 1] prevents a long visit from over-counting.
      const tierWeight =
        f.tier === 1 ? settings.festival_weights.tier1 : f.tier === 2 ? settings.festival_weights.tier2 : settings.festival_weights.tier3;
      total += tierWeight * months.size;
      continue;
    }
    if (f.day_of_month === null) continue;
    // Build festival date range in the visit's year
    const visitYear = visitStart.getFullYear();
    let festStart = new Date(visitYear, f.month - 1, f.day_of_month);
    if (festStart < visitStart) {
      // Try next year if festival is before the visit
      festStart = new Date(visitYear + 1, f.month - 1, f.day_of_month);
    }
    const festEnd = addDays(festStart, f.duration_days - 1);
    // Compute overlap
    const overlapStart = festStart > visitStart ? festStart : visitStart;
    const overlapEnd = festEnd < visitEnd ? festEnd : visitEnd;
    const overlapDays = Math.max(0, daysBetween(overlapStart, overlapEnd) + 1);
    if (overlapDays === 0) continue;
    const overlapFraction = Math.min(overlapDays / f.duration_days, 1);
    const tierWeight =
      f.tier === 1 ? settings.festival_weights.tier1 : f.tier === 2 ? settings.festival_weights.tier2 : settings.festival_weights.tier3;
    total += tierWeight * overlapFraction;
  }
  return clamp(total, 0, 1);
}

export function scoreFestival(
  visits: RegionVisit[],
  data: DataBundle,
  settings: UserSettings,
): number {
  const total = totalTripDays(visits);
  if (total === 0) return 0;
  let F = 0;
  for (const v of visits) {
    F += festivalOverlap(v, data, settings) * durationWeight(v, total);
  }
  return clamp(F, 0, 1);
}

// ───────────────────────────────────────────────────────────────────────────
// V — Visa Score
// V = 1 − clamp(visa_penalty, 0, 1)
// visa_penalty = 0.50·V_cost + 0.30·V_complexity + 0.20·V_violation_risk
// ───────────────────────────────────────────────────────────────────────────
export function scoreVisa(
  visits: RegionVisit[],
  data: DataBundle,
  settings: UserSettings,
): number {
  if (visits.length === 0) return 1;

  // Aggregate per country
  const countryInfo = new Map<string, { days: number; visa: typeof data.visas[number] | undefined }>();
  for (const v of visits) {
    const r = data.regions[v.region_id];
    if (!r) continue;
    const cc = r.country_code;
    const cur = countryInfo.get(cc) || { days: 0, visa: undefined };
    cur.days += v.duration_days;
    if (!cur.visa) {
      cur.visa = data.visas.find(
        (x) => x.country_code === cc && x.passport_nationality === (settings.passports?.[0] || settings.passport_nationality),
      );
    }
    countryInfo.set(cc, cur);
  }
  const entries = Array.from(countryInfo.values());
  const totalEntries = entries.length;
  if (totalEntries === 0) return 1;

  // V_cost — total visa fees / VISA_BUDGET
  const totalFees = entries.reduce((s, e) => s + (e.visa?.fee_usd || 0), 0);
  const V_cost = clamp(totalFees / settings.visa_budget_usd, 0, 1);

  // V_complexity — advance-required entries / total
  const advanceRequired = entries.filter((e) => e.visa?.visa_type === "ADVANCE").length;
  const V_complexity = advanceRequired / totalEntries;

  // V_violation_risk — stays within 5 days of max_stay_days
  let riskyStays = 0;
  for (const e of entries) {
    if (!e.visa) continue;
    if (e.days > e.visa.max_stay_days - 5) riskyStays++;
  }
  const V_violation_risk = riskyStays / totalEntries;

  // P1-18: penalize missing visa data for the user's passport. Without this,
  // a non-EU passport gets totalFees=0, penalty=0, V=1 (falsely perfect).
  const missingVisaEntries = entries.filter((e) => !e.visa).length;
  const V_data_gap = missingVisaEntries / totalEntries;

  const penalty = 0.4 * V_cost + 0.25 * V_complexity + 0.15 * V_violation_risk + 0.2 * V_data_gap;
  return clamp(1 - penalty, 0, 1);
}

// ───────────────────────────────────────────────────────────────────────────
// Auxiliary Metrics (reported alongside the score but not part of the total)
// ───────────────────────────────────────────────────────────────────────────
function computeAuxiliary(
  visits: RegionVisit[],
  data: DataBundle,
  settings: UserSettings,
): AuxiliaryMetrics {
  const total = totalTripDays(visits);
  // Cost components
  let accommodation = 0;
  let food = 0;
  let activities = 0;
  let transportCost = 0;
  let transportHours = 0;
  let transportLegs = 0;
  let totalDistance = 0;
  const centroids: { lat: number; lng: number }[] = [];
  let peakDays = 0;
  let offDays = 0;

  for (const v of visits) {
    const cost = data.costs[v.region_id];
    const region = data.regions[v.region_id];
    if (cost) {
      accommodation += ((cost.dorm_usd[0] + cost.dorm_usd[1]) / 2) * v.duration_days;
      food += ((cost.food_usd[0] + cost.food_usd[1]) / 2) * v.duration_days;
      activities += ((cost.activities_usd[0] + cost.activities_usd[1]) / 2) * v.duration_days;
    }
    if (region) centroids.push({ lat: region.lat, lng: region.lng });
    // Weather stats
    for (const bucket of iterateHalfMonths(v.start_date, v.end_date)) {
      const w = data.weather.find(
        (x) => x.region_id === v.region_id && x.month === bucket.month && x.half === bucket.half,
      );
      if (!w) continue;
      if (w.weather_category === "EXCELLENT") peakDays += bucket.daysInBucket;
      if (w.weather_category === "NOT_RECOMMENDED") offDays += bucket.daysInBucket;
    }
  }
  // Transport legs (v6 — use the cost-based model; supports one-hop chaining)
  for (let i = 0; i < visits.length - 1; i++) {
    const cost = findTransportCost(data, visits[i].region_id, visits[i + 1].region_id);
    const fromRegion = data.regions[visits[i].region_id];
    const toRegion = data.regions[visits[i + 1].region_id];
    if (fromRegion && toRegion) {
      totalDistance += haversineKm(fromRegion, toRegion);
    }
    if (cost) {
      transportCost += cost.cost_usd;
      transportHours += cost.duration_hours;
      transportLegs++;
    }
  }
  // Visa cost — sum of fees per unique country
  const uniqueCountries = new Set<string>();
  let visaCost = 0;
  for (const v of visits) {
    const r = data.regions[v.region_id];
    if (!r) continue;
    if (uniqueCountries.has(r.country_code)) continue;
    uniqueCountries.add(r.country_code);
    const visa = data.visas.find(
      (x) => x.country_code === r.country_code && x.passport_nationality === (settings.passports?.[0] || settings.passport_nationality),
    );
    visaCost += visa?.fee_usd || 0;
  }
  const totalEstimatedCost = accommodation + food + activities + transportCost + visaCost;

  // Backtracking index — total path / direct
  let backtracking = 1;
  if (centroids.length >= 2) {
    let pathLen = 0;
    for (let i = 1; i < centroids.length; i++) {
      pathLen += haversineKm(centroids[i - 1], centroids[i]);
    }
    const direct = haversineKm(centroids[0], centroids[centroids.length - 1]);
    backtracking = direct < 1 ? 1 : pathLen / direct;
  }

  return {
    total_distance_km: Math.round(totalDistance),
    transport_legs: transportLegs,
    transport_days: Math.round((transportHours / 24) * 10) / 10,
    transport_cost_usd: Math.round(transportCost),
    accommodation_cost_usd: Math.round(accommodation),
    food_cost_usd: Math.round(food),
    activity_cost_usd: Math.round(activities),
    visa_cost_usd: visaCost,
    total_estimated_cost_usd: Math.round(totalEstimatedCost),
    countries_visited: uniqueCountries.size,
    regions_visited: new Set(visits.map((v) => v.region_id)).size,
    peak_season_days: peakDays,
    off_season_days: offDays,
    backtracking_index: Math.round(backtracking * 100) / 100,
  };
}

// ───────────────────────────────────────────────────────────────────────────
// Recommendations — Phase 4
// ───────────────────────────────────────────────────────────────────────────
function generateRecommendations(
  visits: RegionVisit[],
  data: DataBundle,
  settings: UserSettings,
  aux: AuxiliaryMetrics,
  weatherScore: number,
): Recommendation[] {
  const recs: Recommendation[] = [];
  const total = totalTripDays(visits);
  if (total === 0) return recs;

  // 1. Find visits with low weather scores — suggest timing shift
  for (const v of visits) {
    const { score, category } = weightedWeatherScore(v, data, settings);
    if (category === "NOT_RECOMMENDED") {
      recs.push({
        type: "TIMING_SHIFT",
        priority: 1,
        description: `${v.region_id} visit hits ${category} weather (score ${score.toFixed(2)}). Try shifting ±1 month for better conditions.`,
        expected_score_delta: 0.05,
        affected_visit_ids: [v.visit_id],
      });
    }
  }

  // 2. Suggest ADD_REGION for altitude acclimatization if missing
  let needsAcclim = false;
  for (let i = 0; i < visits.length; i++) {
    const r = data.regions[visits[i].region_id];
    if (!r?.requires_acclimatization) continue;
    const prev = i > 0 ? data.regions[visits[i - 1].region_id] : null;
    if (!prev || prev.max_elevation_m < 2000) {
      needsAcclim = true;
      recs.push({
        type: "ADD_REGION",
        priority: 1,
        description: `Insert IN-HP or NP-K before ${r.region_name} for altitude acclimatization (3+ days at 2,000–3,000 m).`,
        expected_score_delta: 0.1,
        affected_visit_ids: [visits[i].visit_id],
      });
      break;
    }
  }

  // 3. REMOVE_REGION for low-score regions
  for (const v of visits) {
    const r = data.regions[v.region_id];
    const social = data.social[v.region_id];
    if (!r) continue;
    const { score: weather } = weightedWeatherScore(v, data, settings);
    if (weather < 0.4 && (!social || social.social_score < 0.35)) {
      recs.push({
        type: "REMOVE_REGION",
        priority: 2,
        description: `${v.region_id} has weather_score ${weather.toFixed(2)} and low social appeal. Consider removing.`,
        expected_score_delta: 0.04,
        affected_visit_ids: [v.visit_id],
      });
    }
  }

  // 4. ROUTE_SWAP — for adjacent pairs with poor transport (v6: cost-based)
  for (let i = 0; i < visits.length - 1; i++) {
    const cost = findTransportCost(data, visits[i].region_id, visits[i + 1].region_id);
    if (!cost) {
      recs.push({
        type: "ROUTE_SWAP",
        priority: 2,
        description: `No transport cost data from ${visits[i].region_id} → ${visits[i + 1].region_id}. Consider reordering or adding a connection.`,
        expected_score_delta: 0.03,
        affected_visit_ids: [visits[i].visit_id, visits[i + 1].visit_id],
      });
    }
  }

  // 5. DURATION_ADJUST — recommend extending peak-season visits
  for (const v of visits) {
    const { category } = weightedWeatherScore(v, data, settings);
    if (category === "EXCELLENT" && v.duration_days < 7) {
      recs.push({
        type: "DURATION_ADJUST",
        priority: 3,
        description: `Extend ${v.region_id} (${category} weather) — currently only ${v.duration_days} days.`,
        expected_score_delta: 0.02,
        affected_visit_ids: [v.visit_id],
      });
    }
  }

  return recs.sort((a, b) => a.priority - b.priority).slice(0, 5);
}

// ───────────────────────────────────────────────────────────────────────────
// Main Entry Point — scoreItinerary
// Pure function: same inputs → same outputs. No side effects.
// ───────────────────────────────────────────────────────────────────────────
export function scoreItinerary(
  visits: RegionVisit[],
  tripStartDate: string,
  data: DataBundle,
  settings: UserSettings,
): ScoreResult {
  // Empty itinerary
  if (visits.length === 0) {
    return {
      total: 0,
      weather: 0,
      transport: 0,
      cost: 0,
      social: 0,
      activity: 0,
      diversity: 0,
      risk: 0,
      festival: 0,
      visa: 0,
      auxiliary: {
        total_distance_km: 0,
        transport_legs: 0,
        transport_days: 0,
        transport_cost_usd: 0,
        accommodation_cost_usd: 0,
        food_cost_usd: 0,
        activity_cost_usd: 0,
        visa_cost_usd: 0,
        total_estimated_cost_usd: 0,
        countries_visited: 0,
        regions_visited: 0,
        peak_season_days: 0,
        off_season_days: 0,
        backtracking_index: 1,
      },
      warnings: [],
      blockViolations: [],
      recommendations: [],
      blocked: false,
    };
  }

  // First compute auxiliary so we can use it in cost/transport/risk
  const aux = computeAuxiliary(visits, data, settings);

  // Phase 1: Hard Constraints
  const constraints = evaluateHardConstraints(visits, data, settings, aux.total_estimated_cost_usd);
  const blockViolations: ConstraintViolation[] = constraints.blockViolations;
  const warnings: ConstraintViolation[] = constraints.warnings;

  // If blocked, still compute scores so the user can see what their itinerary
  // would score if they resolved the violation. The blockViolations array
  // remains populated so the UI can show the BLOCK banner.
  // Per spec Phase 1, evaluation "stops" on BLOCK — but for better UX we
  // compute the scores anyway and just flag blocked=true. The UI is
  // responsible for surfacing the BLOCK banner prominently.

  // Phase 2 & 3: Scoring
  const W = scoreWeather(visits, data, settings);
  const T = scoreTransport(visits, data, settings, aux);
  const C = scoreCost(visits, data, settings, aux);
  const SOC = scoreSocial(visits, data, settings);
  const A = scoreActivity(visits, data, settings);
  const D = scoreDiversity(visits, data, settings);
  const R = scoreRisk(visits, data, settings, aux);
  const F = scoreFestival(visits, data, settings);
  const V = scoreVisa(visits, data, settings);

  const w = settings.weights;
  const total = clamp(
    w.weather * W +
      w.transport * T +
      w.cost * C +
      w.social * SOC +
      w.activity * A +
      w.diversity * D +
      w.risk * R +
      w.festival * F +
      w.visa * V,
    0,
    1,
  );

  // Phase 4: Recommendations (suppressed when blocked — focus on fixing violations first)
  const recommendations = constraints.blocked
    ? []
    : generateRecommendations(visits, data, settings, aux, W);

  return {
    total,
    weather: W,
    transport: T,
    cost: C,
    social: SOC,
    activity: A,
    diversity: D,
    risk: R,
    festival: F,
    visa: V,
    auxiliary: aux,
    warnings,
    blockViolations,
    recommendations,
    blocked: constraints.blocked,
  };
}
