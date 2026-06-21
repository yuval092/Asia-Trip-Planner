import { describe, it, expect } from "vitest";
import { greedyLocalSearch, rebuildDates } from "@/lib/engine/optimization/greedySearch";
import {
  simulatedAnnealing,
  type SAState,
} from "@/lib/engine/optimization/simulatedAnnealing";
import { geneticAlgorithm } from "@/lib/engine/optimization/geneticAlgorithm";
import {
  effectiveScore,
  generateNeighbor,
  generateRandomNeighbor,
} from "@/lib/engine/optimization/neighborhood";
import { scoreItinerary } from "@/lib/engine/scoring";
import { DATA_BUNDLE } from "@/lib/data";
import { DEFAULT_SETTINGS } from "@/types";
import type { RegionVisit, ScoreResult } from "@/types";
import { addDaysISO } from "@/lib/utils/date";

const TRIP_START = "2027-02-20";

function makeVisit(regionId: string, days: number, gap = 0): RegionVisit {
  return {
    visit_id: `v-${regionId}-${Math.random().toString(36).slice(2, 8)}`,
    region_id: regionId,
    start_date: "",
    end_date: "",
    duration_days: days,
    gap_days_before: gap,
    is_transit: false,
    is_manual_override: false,
  };
}

function baseVisits(): RegionVisit[] {
  return [
    makeVisit("TH-C", 10),
    makeVisit("TH-N", 10),
    makeVisit("TH-SW", 10),
    makeVisit("VN-C", 10),
  ];
}

const OPERATIONS = [
  "swap",
  "random_swap",
  "shift",
  "duration",
  "remove",
  "insert_acclim",
  "insert_wishlist",
  "replace",
];

describe("rebuildDates — date layout", () => {
  it("Test 1: produces non-overlapping date ranges that respect gap_days_before", () => {
    const visits = [
      makeVisit("TH-C", 5),
      makeVisit("TH-N", 4, 3), // gap of 3 days before this visit
      makeVisit("TH-SW", 6, 0),
    ];
    const rebuilt = rebuildDates(visits, TRIP_START);
    expect(rebuilt.length).toBe(3);

    // First visit starts at trip start
    expect(rebuilt[0].start_date).toBe(TRIP_START);
    expect(rebuilt[0].end_date).toBe(addDaysISO(TRIP_START, 4));

    // Second visit: gap of 3 days before it, so it starts 3 days after visit 1's end +1
    // Visit 1 ends 2027-02-24. Next day = 2027-02-25. Plus 3-day gap = 2027-02-28.
    const v2ExpectedStart = addDaysISO(addDaysISO(rebuilt[0].end_date, 1), 3);
    expect(rebuilt[1].start_date).toBe(v2ExpectedStart);
    // Visit 2 lasts 4 days: 28 Feb – 3 Mar
    expect(rebuilt[1].end_date).toBe(addDaysISO(v2ExpectedStart, 3));

    // Visit 3 starts immediately after visit 2 (gap=0)
    const v3ExpectedStart = addDaysISO(rebuilt[1].end_date, 1);
    expect(rebuilt[2].start_date).toBe(v3ExpectedStart);

    // No overlap: each visit's end_date < next visit's start_date
    for (let i = 0; i < rebuilt.length - 1; i++) {
      expect(rebuilt[i].end_date < rebuilt[i + 1].start_date).toBe(true);
    }
  });
});

describe("effectiveScore — block penalty", () => {
  it("Test 2: applies a penalty for blockViolations (2 blocks < 0 blocks, same total)", () => {
    const base: ScoreResult = {
      total: 0.7,
      weather: 0.7,
      transport: 0.7,
      cost: 0.7,
      social: 0.7,
      activity: 0.7,
      diversity: 0.7,
      risk: 0.7,
      festival: 0.7,
      visa: 0.7,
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

    const withBlocks: ScoreResult = {
      ...base,
      blockViolations: [
        {
          constraint_id: "HC-01",
          severity: "BLOCK",
          message: "x",
          affected_visit_ids: [],
        },
        {
          constraint_id: "HC-02",
          severity: "BLOCK",
          message: "y",
          affected_visit_ids: [],
        },
      ],
      blocked: true,
    };

    expect(effectiveScore(withBlocks)).toBeLessThan(effectiveScore(base));
    // 2 * 0.15 = 0.3 penalty
    expect(effectiveScore(withBlocks)).toBeCloseTo(0.7 - 0.3, 5);
  });
});

describe("generateNeighbor — 8 operations", () => {
  it("Test 3: each operation returns a valid non-empty RegionVisit[] (or empty for noop cases)", () => {
    const visits = baseVisits();
    for (const op of OPERATIONS) {
      // Try every index for the operation — collect any non-noop results
      const allResults: RegionVisit[][] = [];
      for (let i = 0; i < visits.length; i++) {
        const results = generateNeighbor(visits, DATA_BUNDLE, op, i, TRIP_START);
        for (const r of results) {
          allResults.push(r.visits);
        }
      }
      // For most operations we expect at least one valid candidate. The remove
      // operation only fires when visits.length > 3, which is exactly 4 here, so
      // it will produce candidates. insert_acclim only fires for visits whose
      // region requires acclimatization — none of TH-C/TH-N/TH-S/VN-C do, so
      // it may yield zero candidates. We accept zero results only for insert_acclim.
      if (op === "insert_acclim") {
        // Acceptable to be empty (no acclimatization-requiring region in base visits).
        for (const v of allResults) {
          expect(v.length).toBeGreaterThan(0);
        }
      } else {
        expect(allResults.length).toBeGreaterThan(0);
        for (const v of allResults) {
          expect(Array.isArray(v)).toBe(true);
          expect(v.length).toBeGreaterThan(0);
          for (const visit of v) {
            expect(visit.region_id).toBeTruthy();
            expect(visit.duration_days).toBeGreaterThan(0);
          }
        }
      }
    }
  });
});

describe("generateRandomNeighbor", () => {
  it("Test 4: returns visits with valid structure", () => {
    const visits = baseVisits();
    for (let attempt = 0; attempt < 20; attempt++) {
      const result = generateRandomNeighbor(visits, DATA_BUNDLE, OPERATIONS);
      expect(result).toHaveProperty("visits");
      expect(result).toHaveProperty("description");
      expect(Array.isArray(result.visits)).toBe(true);
      for (const v of result.visits) {
        expect(typeof v.region_id).toBe("string");
        expect(v.duration_days).toBeGreaterThan(0);
        expect(typeof v.visit_id).toBe("string");
      }
    }
  });
});

describe("greedyLocalSearch", () => {
  it("Test 5: returns OptimizationResult with bestVisits, bestScore, topVariants; best score >= baseline", () => {
    const visits = baseVisits();
    const result = greedyLocalSearch(visits, TRIP_START, DATA_BUNDLE, DEFAULT_SETTINGS, 20);

    expect(result).toHaveProperty("bestVisits");
    expect(result).toHaveProperty("bestScore");
    expect(result).toHaveProperty("topVariants");
    expect(Array.isArray(result.bestVisits)).toBe(true);
    expect(result.bestScore).toHaveProperty("total");

    // Baseline effective score (greedy is monotonically non-decreasing on the
    // effective-score metric, which already accounts for blocks).
    const baselineRebuilt = rebuildDates(visits, TRIP_START);
    const baselineScored = scoreItinerary(baselineRebuilt, TRIP_START, DATA_BUNDLE, DEFAULT_SETTINGS);
    const baselineEff = effectiveScore(baselineScored);
    const bestRebuilt = rebuildDates(result.bestVisits, TRIP_START);
    const bestScored = scoreItinerary(bestRebuilt, TRIP_START, DATA_BUNDLE, DEFAULT_SETTINGS);
    const bestEff = effectiveScore(bestScored);
    expect(bestEff).toBeGreaterThanOrEqual(baselineEff - 1e-9);
  });
});

describe("simulatedAnnealing", () => {
  it("Test 6: returns a result with topVariants.length >= 1 and completes within maxIterations", () => {
    const visits = baseVisits();
    const result = simulatedAnnealing(visits, TRIP_START, DATA_BUNDLE, DEFAULT_SETTINGS, {
      maxIterations: 50,
      initialTemp: 1.0,
      coolingRate: 0.95,
    });
    expect(result.topVariants.length).toBeGreaterThanOrEqual(1);
    expect(result.iterationsCompleted).toBe(50);
    expect(result).toHaveProperty("saState");
  });

  it("Test 8: SA with resumeState continues from the previous state (globalIteration accumulates)", () => {
    const visits = baseVisits();
    // First chunk: 30 iterations
    const first = simulatedAnnealing(visits, TRIP_START, DATA_BUNDLE, DEFAULT_SETTINGS, {
      maxIterations: 30,
      initialTemp: 1.0,
      coolingRate: 0.95,
    });
    expect(first.iterationsCompleted).toBe(30);

    // Second chunk: continue with resumeState, 20 more iterations
    const resumedState: SAState = first.saState;
    const second = simulatedAnnealing(visits, TRIP_START, DATA_BUNDLE, DEFAULT_SETTINGS, {
      maxIterations: 20,
      initialTemp: 1.0,
      coolingRate: 0.95,
      resumeState: resumedState,
    });
    expect(second.iterationsCompleted).toBe(50); // 30 + 20
    expect(second.saState.globalIteration).toBe(50);
  });
});

describe("geneticAlgorithm", () => {
  it("Test 7: returns a result with bestVisits of the right shape", () => {
    const visits = baseVisits();
    const result = geneticAlgorithm(visits, TRIP_START, DATA_BUNDLE, DEFAULT_SETTINGS, {
      populationSize: 6,
      generations: 4,
      mutationRate: 0.3,
      elitism: 2,
    });
    expect(result).toHaveProperty("bestVisits");
    expect(result).toHaveProperty("bestScore");
    expect(result).toHaveProperty("topVariants");
    expect(Array.isArray(result.bestVisits)).toBe(true);
    expect(result.bestScore).toHaveProperty("total");
    expect(result.topVariants.length).toBeGreaterThan(0);
    // Each visit in bestVisits should have a valid region_id and positive duration
    for (const v of result.bestVisits) {
      expect(typeof v.region_id).toBe("string");
      expect(v.region_id.length).toBeGreaterThan(0);
      expect(v.duration_days).toBeGreaterThan(0);
    }
  });
});
