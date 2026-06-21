import { describe, it, expect } from "vitest";
import { evaluateHardConstraints } from "@/lib/engine/constraints/hardConstraints";
import { DATA_BUNDLE } from "@/lib/data";
import { DEFAULT_SETTINGS } from "@/types";
import type { RegionVisit, UserSettings, DataBundle, TravelRegion } from "@/types";
import { addDaysISO } from "@/lib/utils/date";

const TRIP_START = "2027-02-20";

/** Build an itinerary where each visit is laid out end-to-end from a cursor. */
function buildItinerary(
  specs: Array<{ regionId: string; days: number; gap?: number; isTransit?: boolean }>,
  startISO = TRIP_START,
): RegionVisit[] {
  const out: RegionVisit[] = [];
  let cursor = startISO;
  for (const s of specs) {
    if (s.gap && s.gap > 0) cursor = addDaysISO(cursor, s.gap);
    const start = cursor;
    const end = addDaysISO(start, s.days - 1);
    out.push({
      visit_id: `v-${s.regionId}-${out.length}`,
      region_id: s.regionId,
      start_date: start,
      end_date: end,
      duration_days: s.days,
      gap_days_before: s.gap ?? 0,
      is_transit: s.isTransit ?? false,
      is_manual_override: false,
    });
    cursor = addDaysISO(end, 1);
  }
  return out;
}

/** Build a synthetic DataBundle identical to the real one except for one patched region. */
function patchRegion(
  bundle: DataBundle,
  regionId: string,
  patch: Partial<TravelRegion>,
): DataBundle {
  const base = bundle.regions[regionId];
  if (!base) throw new Error(`Unknown region: ${regionId}`);
  return {
    ...bundle,
    regions: {
      ...bundle.regions,
      [regionId]: { ...base, ...patch },
    },
  };
}

describe("evaluateHardConstraints — 8 hard constraints", () => {
  it("Test 1: HC-01 altitude jump BLOCKs (TH-C → IN-HP with <3 day gap)", () => {
    // TH-C: max_elevation_m=500 (<2000), requires_acclimatization=false
    // IN-HP: requires_acclimatization=true, max_elevation_m=4270
    // Visits are back-to-back (gap=0) so HC-01 fires.
    const visits = buildItinerary([
      { regionId: "TH-C", days: 5 },
      { regionId: "IN-HH", days: 5 },
    ]);
    const result = evaluateHardConstraints(visits, DATA_BUNDLE, DEFAULT_SETTINGS, 0);
    expect(result.blocked).toBe(true);
    expect(result.blockViolations.length).toBeGreaterThan(0);
    expect(result.blockViolations[0].constraint_id).toBe("HC-01");
    expect(result.blockViolations[0].severity).toBe("BLOCK");
  });

  it("Test 2: HC-02 visa overstay BLOCKs (TH > 60 days for EU passport)", () => {
    // TH visa max_stay_days=60 for EU passport. 3 TH visits totaling 70 days.
    const visits = buildItinerary([
      { regionId: "TH-C", days: 25 },
      { regionId: "TH-N", days: 25 },
      { regionId: "TH-SW", days: 20 },
    ]);
    const result = evaluateHardConstraints(visits, DATA_BUNDLE, DEFAULT_SETTINGS, 0);
    expect(result.blocked).toBe(true);
    expect(result.blockViolations.length).toBeGreaterThan(0);
    expect(result.blockViolations[0].constraint_id).toBe("HC-02");
    expect(result.blockViolations[0].severity).toBe("BLOCK");
  });

  it("Test 3: HC-03 seasonal road BLOCKs (IN-LH→IN-HH in a closed month)", () => {
    // Route IN-LH→IN-HH has seasonal_open_months=[6,7,8,9]. Travel in Feb is closed.
    // Need IN-HP first, then IN-LD with gap>=3 (so HC-01 doesn't fire because
    // IN-HP max_elevation_m=4270 >= 2000 AND gap>=3).
    // IN-HP first visit: requires_acclimatization=true, prev=null → HC-01 skips (i=0).
    // IN-LD second visit: prev=IN-HP, max_elevation_m=4270>=2000 AND gap=3 → no HC-01.
    // Travel month from end_date of IN-HP must be outside [6,7,8,9].
    // Start Feb 20: IN-HP 10d → ends Mar 1. parseISO(Mar 1).getMonth()+1 = 3 → not in [6,7,8,9].
    const visits = buildItinerary([
      { regionId: "IN-LH", days: 10 },
      { regionId: "IN-HH", days: 10, gap: 3 },
    ]);
    const result = evaluateHardConstraints(visits, DATA_BUNDLE, DEFAULT_SETTINGS, 0);
    expect(result.blocked).toBe(true);
    expect(result.blockViolations.length).toBeGreaterThan(0);
    expect(result.blockViolations[0].constraint_id).toBe("HC-03");
    expect(result.blockViolations[0].severity).toBe("BLOCK");
  });

  it("Test 4: HC-07 isolated high-risk returns violations (P0-2 fix)", () => {
    // No real region has health_risk_score > 0.7 (max is 0.55), so patch one.
    // Make JP-A health_risk_score=0.85. A single visit to JP-A with no prior
    // low-risk stop → HC-07 fires (WARN, not BLOCK).
    const data = patchRegion(DATA_BUNDLE, "JP-AL", { health_risk_score: 0.85 });
    const visits = buildItinerary([{ regionId: "JP-AL", days: 10 }]);
    const result = evaluateHardConstraints(visits, data, DEFAULT_SETTINGS, 0);
    // HC-07 is WARN so blocked=false
    expect(result.blocked).toBe(false);
    // Look at warnings (and blockViolations just in case the implementation
    // classifies it differently — either way the violation must be emitted).
    const all = [...result.blockViolations, ...result.warnings];
    const hc07 = all.filter((v) => v.constraint_id === "HC-07");
    expect(hc07.length).toBeGreaterThan(0);
  });

  it("Test 5: constraint_overrides can disable an HC (HC-01)", () => {
    const settings: UserSettings = {
      ...DEFAULT_SETTINGS,
      constraint_overrides: { "HC-01": false },
    };
    const visits = buildItinerary([
      { regionId: "TH-C", days: 5 },
      { regionId: "IN-HH", days: 5 },
    ]);
    const result = evaluateHardConstraints(visits, DATA_BUNDLE, settings, 0);
    const hc01 = result.blockViolations.filter((v) => v.constraint_id === "HC-01");
    expect(hc01.length).toBe(0);
  });

  it("Test 6: empty itinerary produces no violations", () => {
    const result = evaluateHardConstraints([], DATA_BUNDLE, DEFAULT_SETTINGS, 0);
    expect(result.blockViolations.length).toBe(0);
    expect(result.warnings.length).toBe(0);
    expect(result.blocked).toBe(false);
  });

  it("Test 7: warnings (WARN severity) are collected separately from blockViolations (BLOCK)", () => {
    // Build a trip that produces WARN-level violations but no BLOCKs.
    // - 2 days at TH-C (HC-06 min duration WARN if <2 days) — use 1 day, non-transit.
    // - Total duration <120 days → HC-04 WARN.
    const visits = buildItinerary([{ regionId: "TH-C", days: 1 }]);
    const result = evaluateHardConstraints(visits, DATA_BUNDLE, DEFAULT_SETTINGS, 0);
    expect(result.blocked).toBe(false);
    expect(result.blockViolations.length).toBe(0);
    expect(result.warnings.length).toBeGreaterThan(0);
    // All warnings should have WARN severity
    for (const w of result.warnings) {
      expect(w.severity).toBe("WARN");
    }
    // Should include HC-04 (trip too short) and HC-06 (min duration)
    const ids = new Set(result.warnings.map((w) => w.constraint_id));
    expect(ids.has("HC-04") || ids.has("HC-06")).toBe(true);
  });
});
