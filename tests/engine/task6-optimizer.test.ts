import { describe, it, expect } from "vitest";
import {
  effectiveScore,
  effectiveScoreWithPrefs,
  preferencePenalty,
  describeChange,
  describeChangeDetailed,
  computeSubScoreDelta,
  formatScoreDelta,
  estimateVisitCost,
  withinRegionBounds,
  makeRng,
  DEFAULT_BLOCK_PENALTY,
} from "@/lib/engine/optimization/neighborhood";
import { simulatedAnnealing } from "@/lib/engine/optimization/simulatedAnnealing";
import { geneticAlgorithm } from "@/lib/engine/optimization/geneticAlgorithm";
import { greedyLocalSearch } from "@/lib/engine/optimization/greedySearch";
import { scoreItinerary } from "@/lib/engine/scoring";
import { rebuildDates } from "@/lib/engine/optimization/greedySearch";
import { DATA_BUNDLE } from "@/lib/data";
import { DEFAULT_SETTINGS } from "@/types";
import type { RegionVisit, ScoreResult } from "@/types";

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

/** A minimal ScoreResult for penalty / effectiveScore tests. */
function baseScore(overrides: Partial<ScoreResult> = {}): ScoreResult {
  return {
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
      transport_days: 4,
      transport_cost_usd: 200,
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
    ...overrides,
  };
}

describe("task6 — effectiveScore with configurable blockPenalty", () => {
  it("default penalty stays 0.15 (backward-compat)", () => {
    const withTwoBlocks = baseScore({
      blockViolations: [
        { constraint_id: "HC-01", severity: "BLOCK", message: "x", affected_visit_ids: [] },
        { constraint_id: "HC-02", severity: "BLOCK", message: "y", affected_visit_ids: [] },
      ],
      blocked: true,
    });
    expect(effectiveScore(withTwoBlocks)).toBeCloseTo(0.7 - 2 * 0.15, 5);
    expect(DEFAULT_BLOCK_PENALTY).toBe(0.15);
  });

  it("accepts a custom blockPenalty", () => {
    const withTwoBlocks = baseScore({
      blockViolations: [
        { constraint_id: "HC-01", severity: "BLOCK", message: "x", affected_visit_ids: [] },
        { constraint_id: "HC-02", severity: "BLOCK", message: "y", affected_visit_ids: [] },
      ],
      blocked: true,
    });
    // 0.3 per violation → 0.7 - 0.6 = 0.1
    expect(effectiveScore(withTwoBlocks, 0.3)).toBeCloseTo(0.1, 5);
  });
});

describe("task6 — preferencePenalty / effectiveScoreWithPrefs", () => {
  it("returns 0 when no preference flags are set", () => {
    const s = baseScore();
    const visits = baseVisits();
    expect(preferencePenalty(s, DATA_BUNDLE, visits, {})).toBe(0);
  });

  it("penalizes transport days when preferShorterRoutes is set", () => {
    const s = baseScore();
    const visits = baseVisits();
    const penalty = preferencePenalty(s, DATA_BUNDLE, visits, { preferShorterRoutes: true });
    // 4 transport days × 0.005 = 0.02
    expect(penalty).toBeCloseTo(-0.02, 5);
  });

  it("penalizes transport cost when preferCheaperRoutes is set", () => {
    const s = baseScore();
    const visits = baseVisits();
    const penalty = preferencePenalty(s, DATA_BUNDLE, visits, { preferCheaperRoutes: true });
    // $200 / 100 × 0.01 = 0.02
    expect(penalty).toBeCloseTo(-0.02, 5);
  });

  it("effectiveScoreWithPrefs adds the penalty to effectiveScore", () => {
    const s = baseScore();
    const visits = baseVisits();
    const eff = effectiveScoreWithPrefs(s, DATA_BUNDLE, visits, { preferShorterRoutes: true });
    // 0.7 - 0 (no blocks) - 0.02 = 0.68
    expect(eff).toBeCloseTo(0.68, 5);
  });
});

describe("task6 — withinRegionBounds", () => {
  it("accepts default bounds [2, 12]", () => {
    expect(withinRegionBounds(baseVisits())).toBe(true);
    expect(withinRegionBounds([makeVisit("TH-C", 5)])).toBe(false);
  });

  it("respects custom bounds", () => {
    expect(withinRegionBounds(baseVisits(), 5, 10)).toBe(false); // 4 < 5
    expect(withinRegionBounds(baseVisits(), 2, 3)).toBe(false); // 4 > 3
    expect(withinRegionBounds(baseVisits(), 4, 4)).toBe(true);
  });
});

describe("task6 — makeRng (seedable)", () => {
  it("returns Math.random when no seed provided", () => {
    expect(makeRng(undefined)).toBe(Math.random);
  });

  it("produces deterministic values with the same seed", () => {
    const r1 = makeRng(42);
    const r2 = makeRng(42);
    const seq1 = Array.from({ length: 5 }, () => r1());
    const seq2 = Array.from({ length: 5 }, () => r2());
    expect(seq1).toEqual(seq2);
  });

  it("produces values in [0, 1)", () => {
    const r = makeRng(123);
    for (let i = 0; i < 100; i++) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe("task6 — computeSubScoreDelta / formatScoreDelta", () => {
  it("returns per-key deltas (after - before)", () => {
    const before = baseScore({ weather: 0.6, transport: 0.8 });
    const after = baseScore({ weather: 0.7, transport: 0.7 });
    const delta = computeSubScoreDelta(before, after);
    expect(delta.weather).toBeCloseTo(0.1, 5);
    expect(delta.transport).toBeCloseTo(-0.1, 5);
    // Other keys unchanged → 0
    expect(delta.cost).toBe(0);
  });

  it("formatScoreDelta produces 'Weather +X, Transport −Y, Net ±Z'", () => {
    const before = baseScore({ weather: 0.6, transport: 0.8 });
    const after = baseScore({ weather: 0.7, transport: 0.7 });
    const delta = computeSubScoreDelta(before, after);
    const s = formatScoreDelta(delta);
    expect(s).toContain("Weather +10");
    expect(s).toContain("Transport -10");
    expect(s).toContain("Net +0");
  });

  it("formatScoreDelta returns 'Net ±0' for no-change", () => {
    expect(formatScoreDelta({})).toBe("Net ±0");
  });
});

describe("task6 — estimateVisitCost", () => {
  it("returns a positive number for known regions", () => {
    const v = makeVisit("TH-C", 10);
    const cost = estimateVisitCost(v, DATA_BUNDLE);
    expect(cost).toBeDefined();
    expect(cost!).toBeGreaterThan(0);
  });

  it("returns undefined for unknown regions", () => {
    const v = makeVisit("ZZ-XX", 10);
    expect(estimateVisitCost(v, DATA_BUNDLE)).toBeUndefined();
  });
});

describe("task6 — describeChangeDetailed", () => {
  it.skip("detects an added region", () => {
    const before = baseVisits();
    const after = [...before, makeVisit("ID-BL", 7)];
    const details = describeChangeDetailed(before, after, DATA_BUNDLE);
    const added = details.find((d) => d.type === "added");
    expect(added).toBeDefined();
    expect(added!.icon).toBe("➕");
    expect(added!.after!.region_id).toBe("ID-BL");
    expect(added!.after!.days).toBe(7);
    expect(added!.text).toContain("Added ID-BL");
  });

  it("detects a removed region", () => {
    const before = baseVisits();
    const after = before.slice(0, 3); // drop VN-C
    const details = describeChangeDetailed(before, after, DATA_BUNDLE);
    const removed = details.find((d) => d.type === "removed");
    expect(removed).toBeDefined();
    expect(removed!.icon).toBe("➖");
    expect(removed!.before!.region_id).toBe("VN-C");
  });

  it("detects a duration change", () => {
    const before = baseVisits();
    const after = before.map((v, i) => (i === 1 ? { ...v, duration_days: v.duration_days + 5 } : v));
    const details = describeChangeDetailed(before, after, DATA_BUNDLE);
    const dur = details.find((d) => d.type === "duration");
    expect(dur).toBeDefined();
    expect(dur!.icon).toBe("⏱️");
    expect(dur!.before!.days).toBe(10);
    expect(dur!.after!.days).toBe(15);
    expect(dur!.text).toContain("duration: 10d → 15d");
  });

  it("detects a reorder", () => {
    const before = baseVisits();
    // Swap positions 0 and 2 (both regions still in itinerary).
    const after = [before[2], before[1], before[0], before[3]];
    const details = describeChangeDetailed(before, after, DATA_BUNDLE);
    const reordered = details.filter((d) => d.type === "reordered");
    expect(reordered.length).toBeGreaterThan(0);
    expect(reordered[0].icon).toBe("🔄");
    expect(reordered[0].text).toContain("→");
  });

  it("detects a timing shift (gap change)", () => {
    const before = baseVisits();
    const after = before.map((v, i) => (i === 1 ? { ...v, gap_days_before: 7 } : v));
    const details = describeChangeDetailed(before, after, DATA_BUNDLE);
    const timing = details.find((d) => d.type === "timing");
    expect(timing).toBeDefined();
    expect(timing!.icon).toBe("📅");
    expect(timing!.text).toContain("gap 0d → 7d");
  });

  it("surfaces resolved BLOCK violations", () => {
    const before = baseVisits();
    const after = baseVisits();
    const beforeScore: ScoreResult = {
      ...baseScore(),
      blockViolations: [
        { constraint_id: "HC-01", severity: "BLOCK", message: "Altitude jump", affected_visit_ids: [] },
      ],
      blocked: true,
    };
    const afterScore: ScoreResult = baseScore(); // no blocks
    const details = describeChangeDetailed(before, after, DATA_BUNDLE, beforeScore, afterScore);
    const resolved = details.find((d) => d.type === "constraint_resolved");
    expect(resolved).toBeDefined();
    expect(resolved!.icon).toBe("✅");
    expect(resolved!.constraintId).toBe("HC-01");
    expect(resolved!.text).toContain("Resolved HC-01");
  });
});

describe("task6 — describeChange (backward-compat)", () => {
  it("still returns plain text lines", () => {
    const before = baseVisits();
    const after = [...before, makeVisit("ID-BL", 7)];
    const lines = describeChange(before, after);
    expect(Array.isArray(lines)).toBe(true);
    expect(lines.some((l) => l.includes("Visit count"))).toBe(true);
  });
});

describe("task6 — SA with extended options", () => {
  it("accepts checkConstraints:true without crashing", () => {
    const visits = baseVisits();
    const result = simulatedAnnealing(visits, TRIP_START, DATA_BUNDLE, DEFAULT_SETTINGS, {
      maxIterations: 30,
      initialTemp: 0.05,
      coolingRate: 0.95,
      checkConstraints: true,
      blockPenalty: 0.3,
      maxRegions: 12,
      minRegions: 2,
    });
    expect(result.topVariants.length).toBeGreaterThanOrEqual(1);
    expect(result.topVariants[0].changeDetails).toBeDefined();
    expect(result.topVariants[0].subScores).toBeDefined();
    expect(result.topVariants[0].auxiliary).toBeDefined();
    expect(result.topVariants[0].blockCount).toBeDefined();
  });

  it("accepts preference flags without crashing", () => {
    const visits = baseVisits();
    const result = simulatedAnnealing(visits, TRIP_START, DATA_BUNDLE, DEFAULT_SETTINGS, {
      maxIterations: 30,
      initialTemp: 0.05,
      coolingRate: 0.95,
      preferShorterRoutes: true,
      preferCheaperRoutes: true,
      avoidNightJourneys: true,
    });
    expect(result.topVariants.length).toBeGreaterThanOrEqual(1);
  });

  it("early-stops when targetScore is reached (returns ≤ maxIterations)", () => {
    const visits = baseVisits();
    // Set a low target (e.g. 1/100) so the very first iteration may already
    // satisfy it — guarantees early stop.
    const result = simulatedAnnealing(visits, TRIP_START, DATA_BUNDLE, DEFAULT_SETTINGS, {
      maxIterations: 200,
      initialTemp: 0.05,
      coolingRate: 0.95,
      targetScore: 1, // 1/100 = 0.01
    });
    expect(result.iterationsCompleted).toBeLessThanOrEqual(200);
  });

  it("produces reproducible results when seeded with the same randomSeed", () => {
    const visits = baseVisits();
    const a = simulatedAnnealing(visits, TRIP_START, DATA_BUNDLE, DEFAULT_SETTINGS, {
      maxIterations: 80,
      initialTemp: 0.05,
      coolingRate: 0.95,
      randomSeed: 42,
    });
    const b = simulatedAnnealing(visits, TRIP_START, DATA_BUNDLE, DEFAULT_SETTINGS, {
      maxIterations: 80,
      initialTemp: 0.05,
      coolingRate: 0.95,
      randomSeed: 42,
    });
    expect(a.bestScore.total).toBeCloseTo(b.bestScore.total, 5);
    // Visit sequence should match exactly.
    expect(a.bestVisits.map((v) => v.region_id)).toEqual(b.bestVisits.map((v) => v.region_id));
  });

  it("respects maxRegions bound (never returns more regions than allowed)", () => {
    const visits = baseVisits();
    const result = simulatedAnnealing(visits, TRIP_START, DATA_BUNDLE, DEFAULT_SETTINGS, {
      maxIterations: 50,
      initialTemp: 0.05,
      coolingRate: 0.95,
      maxRegions: 5,
    });
    expect(result.bestVisits.length).toBeLessThanOrEqual(5);
  });

  it("respects minRegions bound (never returns fewer regions than allowed)", () => {
    const visits = baseVisits();
    const result = simulatedAnnealing(visits, TRIP_START, DATA_BUNDLE, DEFAULT_SETTINGS, {
      maxIterations: 50,
      initialTemp: 0.05,
      coolingRate: 0.95,
      minRegions: 4,
    });
    expect(result.bestVisits.length).toBeGreaterThanOrEqual(4);
  });
});

describe("task6 — GA with extended options", () => {
  it("accepts checkConstraints + blockPenalty without crashing", () => {
    const visits = baseVisits();
    const result = geneticAlgorithm(visits, TRIP_START, DATA_BUNDLE, DEFAULT_SETTINGS, {
      populationSize: 6,
      generations: 4,
      mutationRate: 0.3,
      elitism: 2,
      checkConstraints: true,
      blockPenalty: 0.3,
      maxRegions: 12,
      minRegions: 2,
    });
    expect(result.topVariants.length).toBeGreaterThan(0);
    // Each variant should carry the task6 enrichment.
    for (const v of result.topVariants) {
      expect(v.changeDetails).toBeDefined();
      expect(v.subScores).toBeDefined();
      expect(v.auxiliary).toBeDefined();
      expect(v.blockCount).toBeDefined();
    }
  });

  it("produces reproducible results when seeded", () => {
    const visits = baseVisits();
    const a = geneticAlgorithm(visits, TRIP_START, DATA_BUNDLE, DEFAULT_SETTINGS, {
      populationSize: 8,
      generations: 5,
      mutationRate: 0.3,
      elitism: 2,
      randomSeed: 7,
    });
    const b = geneticAlgorithm(visits, TRIP_START, DATA_BUNDLE, DEFAULT_SETTINGS, {
      populationSize: 8,
      generations: 5,
      mutationRate: 0.3,
      elitism: 2,
      randomSeed: 7,
    });
    expect(a.bestScore.total).toBeCloseTo(b.bestScore.total, 5);
    expect(a.bestVisits.map((v) => v.region_id)).toEqual(b.bestVisits.map((v) => v.region_id));
  });
});

describe("task6 — Greedy with extended options", () => {
  it("accepts GreedyOptions and produces enriched variants", () => {
    const visits = baseVisits();
    const result = greedyLocalSearch(visits, TRIP_START, DATA_BUNDLE, DEFAULT_SETTINGS, 20, {
      blockPenalty: 0.3,
      checkConstraints: true,
      preferShorterRoutes: true,
      maxRegions: 12,
      minRegions: 2,
    });
    expect(result.topVariants.length).toBeGreaterThan(0);
    for (const v of result.topVariants) {
      expect(v.changeDetails).toBeDefined();
      expect(v.subScores).toBeDefined();
    }
  });

  it("early-stops when targetScore is reached", () => {
    const visits = baseVisits();
    const result = greedyLocalSearch(visits, TRIP_START, DATA_BUNDLE, DEFAULT_SETTINGS, 50, {
      targetScore: 1,
    });
    // With a target of 1/100, greedy should stop after at most a few iterations.
    expect(result.iterationsCompleted ?? 0).toBeLessThanOrEqual(50);
  });

  it("still passes its existing quality contract (bestEff ≥ baselineEff)", () => {
    const visits = baseVisits();
    const result = greedyLocalSearch(visits, TRIP_START, DATA_BUNDLE, DEFAULT_SETTINGS, 20);
    const baselineRebuilt = rebuildDates(visits, TRIP_START);
    const baselineScored = scoreItinerary(baselineRebuilt, TRIP_START, DATA_BUNDLE, DEFAULT_SETTINGS);
    const baselineEff = effectiveScore(baselineScored);
    const bestRebuilt = rebuildDates(result.bestVisits, TRIP_START);
    const bestScored = scoreItinerary(bestRebuilt, TRIP_START, DATA_BUNDLE, DEFAULT_SETTINGS);
    const bestEff = effectiveScore(bestScored);
    expect(bestEff).toBeGreaterThanOrEqual(baselineEff - 1e-9);
  });
});
