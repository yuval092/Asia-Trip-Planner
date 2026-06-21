import type {
  ConstraintViolation,
  RegionVisit,
  DataBundle,
  UserSettings,
} from "@/types";
import { daysBetween, parseISO } from "@/lib/utils/date";

// ───────────────────────────────────────────────────────────────────────────
// Hard Constraints System
// 8 binary rules evaluated before scoring. BLOCK = stop; WARN = continue.
// ───────────────────────────────────────────────────────────────────────────

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

/** Check if a hard constraint is overridden by the user. */
function isOverridden(settings: UserSettings, id: string): boolean {
  return settings.constraint_overrides?.[id] === false;
}

// ── HC-01: Altitude Jump (BLOCK) ──────────────────────────────────────────
// A visit to a region with requires_acclimatization = true is preceded by a
// region with max_elevation_m < 2,000 m AND fewer than 3 calendar days
// between them, OR the preceding region also has max_elevation_m < 2,500 m.
function checkAltitudeJump(
  visits: RegionVisit[],
  data: DataBundle,
  settings: UserSettings,
): ConstraintViolation[] {
  if (isOverridden(settings, "HC-01")) return [];
  const violations: ConstraintViolation[] = [];
  for (let i = 0; i < visits.length; i++) {
    const current = data.regions[visits[i].region_id];
    if (!current || !current.requires_acclimatization) continue;
    const prev = i > 0 ? data.regions[visits[i - 1].region_id] : null;
    if (!prev) continue; // First visit — can't check preceding
    const gapDays = daysBetween(visits[i - 1].end_date, visits[i].start_date);
    const prevElev = prev.max_elevation_m ?? 0;
    // Rule: previous region must be 2,000+ m AND gap >= 3 days
    if (prevElev < 2000 || gapDays < 3) {
      violations.push({
        constraint_id: "HC-01",
        severity: "BLOCK",
        message: `Direct move to ${current.region_name} (${current.max_elevation_m} m) without acclimatization. Acute Mountain Sickness risk.`,
        affected_visit_ids: [visits[i].visit_id],
        suggestion:
          "Insert a 3–5 day stay at 2,000–3,000 m (e.g., IN-HP or NP-K) before this visit.",
      });
    }
  }
  return violations;
}

// ── HC-02: Visa Overstay (BLOCK) ──────────────────────────────────────────
// The planned duration in any country exceeds the max_stay_days value.
function checkVisaOverstay(
  visits: RegionVisit[],
  data: DataBundle,
  settings: UserSettings,
): ConstraintViolation[] {
  if (isOverridden(settings, "HC-02")) return [];
  const violations: ConstraintViolation[] = [];
  // Aggregate days per country
  const perCountry = new Map<string, { total: number; visits: RegionVisit[] }>();
  for (const v of visits) {
    const region = data.regions[v.region_id];
    if (!region) continue;
    const cc = region.country_code;
    const cur = perCountry.get(cc) || { total: 0, visits: [] };
    cur.total += v.duration_days;
    cur.visits.push(v);
    perCountry.set(cc, cur);
  }
  for (const [cc, info] of perCountry) {
    const visa = data.visas.find(
      (vv) => vv.country_code === cc && vv.passport_nationality === (settings.passports?.[0] || settings.passport_nationality),
    );
    if (!visa) continue; // Unknown visa — handled in error handling matrix
    if (info.total > visa.max_stay_days) {
      violations.push({
        constraint_id: "HC-02",
        severity: "BLOCK",
        message: `Visa overstay in ${cc}: planned ${info.total} days vs ${visa.max_stay_days} max (${visa.visa_type}).`,
        affected_visit_ids: info.visits.map((v) => v.visit_id),
        suggestion: visa.extendable
          ? `Extendable (+${visa.extension_days}d). Or split with a country exit/re-entry.`
          : "Shorten stay or split with a country exit/re-entry.",
      });
    }
  }
  return violations;
}

// ── HC-03: Seasonal Road Closure (BLOCK) ──────────────────────────────────
// A transport leg with non-null seasonal_open_months is used during a month
// not in that array.
function checkSeasonalRoad(
  visits: RegionVisit[],
  data: DataBundle,
  settings: UserSettings,
): ConstraintViolation[] {
  if (isOverridden(settings, "HC-03")) return [];
  const violations: ConstraintViolation[] = [];
  for (let i = 0; i < visits.length - 1; i++) {
    const from = visits[i].region_id;
    const to = visits[i + 1].region_id;
    const route = data.transport.find(
      (r) => r.from_region === from && r.to_region === to && r.seasonal_open_months !== null,
    );
    if (!route || !route.seasonal_open_months) continue;
    // P1-3: use parseISO to avoid UTC/local timezone mismatch
    const travelMonth = parseISO(visits[i].end_date).getMonth() + 1;
    if (!route.seasonal_open_months.includes(travelMonth)) {
      const openMonths = route.seasonal_open_months
        .map((m) => ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][m-1])
        .join(", ");
      violations.push({
        constraint_id: "HC-03",
        severity: "BLOCK",
        message: `Seasonal road closure: ${route.route_id} is closed in month ${travelMonth}. Open: ${openMonths}.`, // P2-1: derive from data
        affected_visit_ids: [visits[i].visit_id, visits[i + 1].visit_id],
        suggestion: `Shift timing to an open month (${openMonths.split(",")[0]}) or choose a flight alternative.`,
      });
    }
  }
  return violations;
}

// ── HC-04: Trip Too Short (WARN) ──────────────────────────────────────────
// Total trip duration < 120 days.
function checkTripTooShort(
  visits: RegionVisit[],
  _data: DataBundle,
  settings: UserSettings,
): ConstraintViolation[] {
  if (isOverridden(settings, "HC-04")) return [];
  const totalDays = visits.reduce((s, v) => s + v.duration_days, 0);
  if (totalDays < 120 && totalDays > 0) {
    return [{
      constraint_id: "HC-04",
      severity: "WARN",
      message: `Trip duration ${totalDays} days is shorter than the 4-month (120 day) calibration window. Scores may be less meaningful.`,
      affected_visit_ids: visits.map((v) => v.visit_id),
      suggestion: "The scoring model is calibrated for 4–7 month trips.",
    }];
  }
  return [];
}

// ── HC-05: Trip Too Long (WARN) ───────────────────────────────────────────
// Total trip duration > 210 days.
function checkTripTooLong(
  visits: RegionVisit[],
  _data: DataBundle,
  settings: UserSettings,
): ConstraintViolation[] {
  if (isOverridden(settings, "HC-05")) return [];
  const totalDays = visits.reduce((s, v) => s + v.duration_days, 0);
  if (totalDays > 210) {
    return [{
      constraint_id: "HC-05",
      severity: "WARN",
      message: `Trip duration ${totalDays} days exceeds 7-month (210 day) calibration window. Visa re-entries likely required.`,
      affected_visit_ids: visits.map((v) => v.visit_id),
      suggestion: "Plan for visa runs / country exits beyond what the model tracks.",
    }];
  }
  return [];
}

// ── HC-06: Minimum Region Duration (WARN) ─────────────────────────────────
// Any region visit has duration_days < 2 (unless is_transit).
function checkMinDuration(
  visits: RegionVisit[],
  _data: DataBundle,
  settings: UserSettings,
): ConstraintViolation[] {
  if (isOverridden(settings, "HC-06")) return [];
  const violations: ConstraintViolation[] = [];
  for (const v of visits) {
    if (v.is_transit) continue;
    if (v.duration_days < 2) {
      violations.push({
        constraint_id: "HC-06",
        severity: "WARN",
        message: `Visit to ${v.region_id} is only ${v.duration_days} day(s). Minimum 2 days recommended.`,
        affected_visit_ids: [v.visit_id],
        suggestion: "Extend to at least 2 days for a meaningful stop.",
      });
    }
  }
  return violations;
}

// ── HC-07: Isolated High-Risk Region (WARN) ───────────────────────────────
// A region with health_risk_score > 0.70 appears and no region with
// health_risk_score < 0.40 appears within 7 calendar days before.
function checkIsolatedHighRisk(
  visits: RegionVisit[],
  data: DataBundle,
  settings: UserSettings,
): ConstraintViolation[] {
  if (isOverridden(settings, "HC-07")) return [];
  const violations: ConstraintViolation[] = [];
  for (let i = 0; i < visits.length; i++) {
    const region = data.regions[visits[i].region_id];
    if (!region || region.health_risk_score <= 0.7) continue;
    // Look back 7 calendar days for a region with health_risk < 0.40
    let foundSafe = false;
    for (let j = i - 1; j >= 0; j--) {
      const gap = daysBetween(visits[j].end_date, visits[i].start_date);
      if (gap > 7) break;
      const prevRegion = data.regions[visits[j].region_id];
      if (prevRegion && prevRegion.health_risk_score < 0.4) {
        foundSafe = true;
        break;
      }
    }
    if (!foundSafe) {
      violations.push({
        constraint_id: "HC-07",
        severity: "WARN",
        message: `${region.region_name} has health_risk_score ${region.health_risk_score} with no low-risk stop in prior 7 days.`,
        affected_visit_ids: [visits[i].visit_id],
        suggestion: "Pre-stock medical supplies and register with your embassy.",
      });
    }
  }
  return violations; // P0-2: was `return []` which discarded all violations
}

// ── HC-08: Budget Overrun (WARN) ──────────────────────────────────────────
// total_estimated_cost_usd exceeds budget_usd by more than 25%.
function checkBudgetOverrun(
  totalCost: number,
  budget: number,
  visits: RegionVisit[],
  settings: UserSettings,
): ConstraintViolation[] {
  if (isOverridden(settings, "HC-08") || budget <= 0) return [];
  if (totalCost > budget * 1.25) {
    const overrun = totalCost - budget;
    return [{
      constraint_id: "HC-08",
      severity: "WARN",
      message: `Estimated trip cost $${Math.round(totalCost)} exceeds budget $${budget} by $${Math.round(overrun)} (${Math.round((overrun / budget) * 100)}% over).`,
      affected_visit_ids: visits.map((v) => v.visit_id),
      suggestion: "Reduce duration in expensive regions (Japan, Singapore-style) or trim activities.",
    }];
  }
  return [];
}

/** Evaluate all 8 hard constraints in order. Returns violations + blocked flag. */
export function evaluateHardConstraints(
  visits: RegionVisit[],
  data: DataBundle,
  settings: UserSettings,
  totalEstimatedCost = 0,
): { blockViolations: ConstraintViolation[]; warnings: ConstraintViolation[]; blocked: boolean } {
  const blockViolations: ConstraintViolation[] = [];
  const warnings: ConstraintViolation[] = [];

  // HC-01, HC-02, HC-03 are BLOCK — stop on first
  const altitude = checkAltitudeJump(visits, data, settings);
  if (altitude.length > 0) {
    blockViolations.push(...altitude);
    return { blockViolations, warnings, blocked: true };
  }
  const visa = checkVisaOverstay(visits, data, settings);
  if (visa.length > 0) {
    blockViolations.push(...visa);
    return { blockViolations, warnings, blocked: true };
  }
  const seasonal = checkSeasonalRoad(visits, data, settings);
  if (seasonal.length > 0) {
    blockViolations.push(...seasonal);
    return { blockViolations, warnings, blocked: true };
  }

  // WARN-level constraints — collect all
  warnings.push(...checkTripTooShort(visits, data, settings));
  warnings.push(...checkTripTooLong(visits, data, settings));
  warnings.push(...checkMinDuration(visits, data, settings));
  warnings.push(...checkIsolatedHighRisk(visits, data, settings));
  warnings.push(...checkBudgetOverrun(totalEstimatedCost, settings.budget_usd, visits, settings));

  return { blockViolations, warnings, blocked: false };
}
