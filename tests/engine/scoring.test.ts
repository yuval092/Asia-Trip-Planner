import { describe, it, expect } from "vitest";
import { scoreItinerary } from "@/lib/engine/scoring";
import { DATA_BUNDLE } from "@/lib/data";
import { DEFAULT_SETTINGS } from "@/types";
import type { RegionVisit, UserSettings } from "@/types";
import { addDaysISO } from "@/lib/utils/date";

const TRIP_START = "2027-02-20";

/** Build an itinerary where each visit is laid out end-to-end from a cursor. */
function buildItinerary(
  specs: Array<{ regionId: string; days: number; gap?: number }>,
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
      is_transit: false,
      is_manual_override: false,
    });
    cursor = addDaysISO(end, 1);
  }
  return out;
}

describe("scoreItinerary — scoring engine", () => {
  it("Test 1: empty itinerary returns total 0 and all sub-scores 0", () => {
    const result = scoreItinerary([], TRIP_START, DATA_BUNDLE, DEFAULT_SETTINGS);
    expect(result.total).toBe(0);
    expect(result.weather).toBe(0);
    expect(result.transport).toBe(0);
    expect(result.cost).toBe(0);
    expect(result.social).toBe(0);
    expect(result.activity).toBe(0);
    expect(result.diversity).toBe(0);
    expect(result.risk).toBe(0);
    expect(result.festival).toBe(0);
    expect(result.visa).toBe(0);
    expect(result.blocked).toBe(false);
  });

  it("Test 2: a single visit returns a non-zero total between 0 and 1", () => {
    const visits = buildItinerary([{ regionId: "TH-C", days: 10 }]);
    const result = scoreItinerary(visits, TRIP_START, DATA_BUNDLE, DEFAULT_SETTINGS);
    expect(result.total).toBeGreaterThan(0);
    expect(result.total).toBeLessThanOrEqual(1);
  });

  it("Test 3: a 2-visit itinerary (TH-C then TH-N) returns weather score > 0", () => {
    const visits = buildItinerary([
      { regionId: "TH-C", days: 10 },
      { regionId: "TH-N", days: 10 },
    ]);
    const result = scoreItinerary(visits, TRIP_START, DATA_BUNDLE, DEFAULT_SETTINGS);
    expect(result.weather).toBeGreaterThan(0);
  });

  it("Test 4: total score is always between 0 and 1 (clamp)", () => {
    // Use extreme weights to try to push beyond the clamp
    const extremeWeights: UserSettings = {
      ...DEFAULT_SETTINGS,
      weights: {
        weather: 1,
        transport: 0,
        cost: 0,
        social: 0,
        activity: 0,
        diversity: 0,
        risk: 0,
        festival: 0,
        visa: 0,
      },
    };
    const visits = buildItinerary([
      { regionId: "TH-C", days: 14 },
      { regionId: "TH-N", days: 14 },
      { regionId: "TH-SW", days: 14 },
    ]);
    const result = scoreItinerary(visits, TRIP_START, DATA_BUNDLE, extremeWeights);
    expect(result.total).toBeGreaterThanOrEqual(0);
    expect(result.total).toBeLessThanOrEqual(1);
  });

  it("Test 5: blocked itinerary (altitude jump) returns a hypothetical total but sets blocked: true", () => {
    // TH-C (sea level, max_elevation_m=500) immediately followed by IN-HH
    // (requires_acclimatization=true, max_elevation_m=4270) with <3 day gap
    // triggers HC-01.
    const visits = buildItinerary([
      { regionId: "TH-C", days: 5 },
      { regionId: "IN-HH", days: 5 },
    ]);
    const result = scoreItinerary(visits, TRIP_START, DATA_BUNDLE, DEFAULT_SETTINGS);
    expect(result.blocked).toBe(true);
    expect(result.blockViolations.length).toBeGreaterThan(0);
    // The hypothetical total is still computed and in [0,1]
    expect(result.total).toBeGreaterThanOrEqual(0);
    expect(result.total).toBeLessThanOrEqual(1);
  });

  it("Test 6: all 9 sub-score keys are present in the result and are numbers", () => {
    const visits = buildItinerary([{ regionId: "TH-C", days: 7 }]);
    const result = scoreItinerary(visits, TRIP_START, DATA_BUNDLE, DEFAULT_SETTINGS);
    const keys = [
      "weather",
      "transport",
      "cost",
      "social",
      "activity",
      "diversity",
      "risk",
      "festival",
      "visa",
    ] as const;
    for (const k of keys) {
      expect(result).toHaveProperty(k);
      expect(typeof result[k]).toBe("number");
      expect(Number.isFinite(result[k])).toBe(true);
    }
  });

  it("Test 7: auxiliary metrics are populated (total_distance_km, countries_visited, etc.)", () => {
    const visits = buildItinerary([
      { regionId: "TH-C", days: 10 },
      { regionId: "TH-N", days: 10 },
    ]);
    const result = scoreItinerary(visits, TRIP_START, DATA_BUNDLE, DEFAULT_SETTINGS);
    const aux = result.auxiliary;
    expect(aux).toBeDefined();
    expect(typeof aux.total_distance_km).toBe("number");
    expect(typeof aux.countries_visited).toBe("number");
    expect(typeof aux.regions_visited).toBe("number");
    expect(typeof aux.transport_legs).toBe("number");
    expect(typeof aux.total_estimated_cost_usd).toBe("number");
    // A 2-visit itinerary with two distinct regions should report 2 regions visited
    expect(aux.regions_visited).toBe(2);
    expect(aux.countries_visited).toBeGreaterThanOrEqual(1);
    // 2 visits → 1 transport leg
    expect(aux.transport_legs).toBe(1);
  });

  it("Test 8: recommendations array is returned (can be empty when blocked)", () => {
    // Non-blocked itinerary should produce recommendations (possibly empty but defined)
    const visits = buildItinerary([
      { regionId: "TH-C", days: 10 },
      { regionId: "TH-N", days: 10 },
    ]);
    const result = scoreItinerary(visits, TRIP_START, DATA_BUNDLE, DEFAULT_SETTINGS);
    expect(Array.isArray(result.recommendations)).toBe(true);

    // Blocked itinerary should produce an empty recommendations array
    const blockedVisits = buildItinerary([
      { regionId: "TH-C", days: 5 },
      { regionId: "IN-HH", days: 5 },
    ]);
    const blockedResult = scoreItinerary(blockedVisits, TRIP_START, DATA_BUNDLE, DEFAULT_SETTINGS);
    expect(blockedResult.blocked).toBe(true);
    expect(Array.isArray(blockedResult.recommendations)).toBe(true);
    expect(blockedResult.recommendations.length).toBe(0);
  });
});
