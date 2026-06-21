import { describe, it, expect } from "vitest";
import { EXAMPLES } from "@/lib/data/examples";
import { DATA_BUNDLE } from "@/lib/data";
import { DEFAULT_SETTINGS } from "@/types";
import { scoreItinerary } from "@/lib/engine/scoring";
import { rebuildDates } from "@/lib/engine/optimization/greedySearch";
import type { RegionVisit } from "@/types";

const REGION_IDS = new Set(Object.keys(DATA_BUNDLE.regions));

/** Convert an example's simplified visits into full RegionVisit[] with dates. */
function exampleToVisits(example: (typeof EXAMPLES)[number]): RegionVisit[] {
  const base: RegionVisit[] = example.visits.map((v, idx) => ({
    visit_id: `ex-${example.id}-${idx}`,
    region_id: v.region_id,
    start_date: "",
    end_date: "",
    duration_days: v.duration_days,
    gap_days_before: v.gap_days_before,
    is_transit: false,
    is_manual_override: false,
  }));
  return rebuildDates(base, example.startDate);
}

describe("examples — 15 curated itineraries", () => {
  it("Test 1: there are at least 15 examples", () => {
    expect(EXAMPLES.length).toBeGreaterThanOrEqual(15);
  });

  it("Test 2: every example's visits reference valid region_ids", () => {
    for (const ex of EXAMPLES) {
      expect(ex.visits.length).toBeGreaterThan(0);
      for (const v of ex.visits) {
        expect(REGION_IDS.has(v.region_id)).toBe(true);
      }
    }
  });

  it("Test 3: every example's startDate is a valid ISO date", () => {
    for (const ex of EXAMPLES) {
      // YYYY-MM-DD format check
      expect(ex.startDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      // Actually parseable
      const parsed = new Date(ex.startDate + "T00:00:00Z");
      expect(parsed.toString()).not.toBe("Invalid Date");
      // Re-serialize and check round-trip
      expect(parsed.toISOString().slice(0, 10)).toBe(ex.startDate);
    }
  });

  it("Test 4: every example has at least 1 visit", () => {
    for (const ex of EXAMPLES) {
      expect(ex.visits.length).toBeGreaterThanOrEqual(1);
    }
  });

  it("Test 5: every example's expectedScore is between 0 and 100", () => {
    for (const ex of EXAMPLES) {
      expect(ex.expectedScore).toBeGreaterThanOrEqual(0);
      expect(ex.expectedScore).toBeLessThanOrEqual(100);
    }
  });

  it("Test 6: load each example through the scoring engine without errors", () => {
    for (const ex of EXAMPLES) {
      const visits = exampleToVisits(ex);
      // Should not throw; should return a ScoreResult
      const result = scoreItinerary(visits, ex.startDate, DATA_BUNDLE, DEFAULT_SETTINGS);
      expect(result).toBeDefined();
      expect(typeof result.total).toBe("number");
      expect(Number.isFinite(result.total)).toBe(true);
      expect(result.total).toBeGreaterThanOrEqual(0);
      expect(result.total).toBeLessThanOrEqual(1);
      // Aux metrics present
      expect(result.auxiliary).toBeDefined();
      expect(result.auxiliary.regions_visited).toBeGreaterThan(0);
    }
  });
});
