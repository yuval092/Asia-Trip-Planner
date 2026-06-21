import type {
  RegionVisit,
  DataBundle,
  UserSettings,
  ScoreResult,
  OptimizationResult,
  ScoringWeights,
  OptimizationOptions,
} from "@/types";
import { scoreItinerary } from "../scoring";
import { addDaysISO } from "@/lib/utils/date";
import {
  effectiveScore,
  effectiveScoreWithPrefs,
  generateNeighbor,
  describeChange,
  describeChangeDetailed,
  computeSubScoreDelta,
  withinRegionBounds,
  DEFAULT_BLOCK_PENALTY,
} from "./neighborhood";

// ───────────────────────────────────────────────────────────────────────────
// Greedy Local Search
// Accepts any improving move. Now handles BLOCKed itineraries by optimizing
// the hypothetical (effective) score instead of giving up.
//
// task6 additions:
//   • Accepts an OptimizationOptions-like options object (blockPenalty,
//     checkConstraints, preference flags, region bounds, targetScore).
//   • Records structured changeDetails + subScores + auxiliary on each variant.
// ───────────────────────────────────────────────────────────────────────────

/** Rebuild visit start/end dates from a sequence of durations starting at tripStartDate. */
export function rebuildDates(visits: RegionVisit[], tripStartDate: string): RegionVisit[] {
  let cursor = tripStartDate;
  return visits.map((v, idx) => {
    if (idx > 0 && v.gap_days_before > 0) {
      cursor = addDaysISO(cursor, v.gap_days_before);
    }
    const start = cursor;
    const end = addDaysISO(start, v.duration_days - 1);
    cursor = addDaysISO(end, 1);
    return { ...v, start_date: start, end_date: end };
  });
}

/** Options for the greedy runner (subset of OptimizationOptions relevant
 *  to greedy local search). */
export interface GreedyOptions {
  blockPenalty?: number;
  checkConstraints?: boolean;
  preferShorterRoutes?: boolean;
  preferCheaperRoutes?: boolean;
  avoidNightJourneys?: boolean;
  maxRegions?: number;
  minRegions?: number;
  targetScore?: number;
}

/** Convert an OptimizationOptions into a GreedyOptions (ignoring GA/SA-only fields). */
export function greedyOptionsFromOpt(o: OptimizationOptions): GreedyOptions {
  return {
    blockPenalty: o.blockPenalty,
    checkConstraints: o.checkConstraints,
    preferShorterRoutes: o.preferShorterRoutes,
    preferCheaperRoutes: o.preferCheaperRoutes,
    avoidNightJourneys: o.avoidNightJourneys,
    maxRegions: o.maxRegions,
    minRegions: o.minRegions,
    targetScore: o.targetScore,
  };
}

/** Run one full pass of neighborhood operations. Returns improved visits or null.
 *
 *  Note: trip-start-date shifting is intentionally NOT included here. The
 *  greedy optimizer can only return improved VISITS (not a new start date),
 *  so a shift would report a false improvement that can't be applied. The
 *  SA/GA optimizers and the user's manual date picker cover that case. */
function runPass(
  visits: RegionVisit[],
  tripStartDate: string,
  data: DataBundle,
  settings: UserSettings,
  baselineScore: number,
  opts: GreedyOptions,
): { visits: RegionVisit[]; description: string; changes: string[]; delta: number } | null {
  const operations = ["swap", "shift", "duration", "remove", "insert_acclim", "replace"];
  const prefs = {
    blockPenalty: opts.blockPenalty ?? DEFAULT_BLOCK_PENALTY,
    preferShorterRoutes: opts.preferShorterRoutes,
    preferCheaperRoutes: opts.preferCheaperRoutes,
    avoidNightJourneys: opts.avoidNightJourneys,
  };
  const maxRegions = opts.maxRegions ?? 12;
  const minRegions = opts.minRegions ?? 2;
  const checkConstraints = opts.checkConstraints === true;

  for (const op of operations) {
    for (let i = 0; i < visits.length; i++) {
      const candidates = generateNeighbor(visits, data, op, i, tripStartDate);
      for (const candidate of candidates) {
        // task6 — region bounds guard.
        if (!withinRegionBounds(candidate.visits, minRegions, maxRegions)) continue;

        const rebuilt = rebuildDates(candidate.visits, tripStartDate);
        const score = scoreItinerary(rebuilt, tripStartDate, data, settings);

        // task6 — checkConstraints: skip any neighbor with BLOCK violations.
        if (checkConstraints && score.blockViolations.length > 0) continue;

        const eff = effectiveScoreWithPrefs(score, data, candidate.visits, prefs);
        if (eff > baselineScore + 0.0001) {
          return {
            visits: candidate.visits,
            description: candidate.description,
            changes: [candidate.description],
            delta: eff - baselineScore,
          };
        }
      }
    }
  }

  return null;
}

/** Run greedy local search until convergence or max iterations. Returns top 3 variants. */
export function greedyLocalSearch(
  visits: RegionVisit[],
  tripStartDate: string,
  data: DataBundle,
  settings: UserSettings,
  maxIterations = 50,
  opts: GreedyOptions = {},
): OptimizationResult {
  let current = [...visits];
  const variants: OptimizationResult["topVariants"] = [];
  const prefs = {
    blockPenalty: opts.blockPenalty ?? DEFAULT_BLOCK_PENALTY,
    preferShorterRoutes: opts.preferShorterRoutes,
    preferCheaperRoutes: opts.preferCheaperRoutes,
    avoidNightJourneys: opts.avoidNightJourneys,
  };
  const targetEff = opts.targetScore !== undefined ? opts.targetScore / 100 : undefined;

  const baselineRebuilt = rebuildDates(current, tripStartDate);
  const baselineScored = scoreItinerary(baselineRebuilt, tripStartDate, data, settings);
  let bestEff = effectiveScoreWithPrefs(baselineScored, data, current, prefs);

  for (let iter = 0; iter < maxIterations; iter++) {
    const improved = runPass(current, tripStartDate, data, settings, bestEff, opts);
    if (!improved) break;
    current = improved.visits;
    bestEff += improved.delta;
    const rebuilt = rebuildDates(current, tripStartDate);
    const score = scoreItinerary(rebuilt, tripStartDate, data, settings);
    variants.push({
      visits: current,
      score: score.total,
      description: improved.description,
      changes: improved.changes,
    });
    // task6 — early stop when target reached.
    if (targetEff !== undefined && bestEff >= targetEff) break;
  }

  const rebuilt = rebuildDates(current, tripStartDate);
  const bestScore = scoreItinerary(rebuilt, tripStartDate, data, settings);
  const initialScored = scoreItinerary(rebuildDates(visits, tripStartDate), tripStartDate, data, settings);

  // task6 — enrich each variant with structured changeDetails + subScores + auxiliary.
  const enrichedVariants = variants.slice(0, 3).map((v) => {
    const vRebuilt = rebuildDates(v.visits, tripStartDate);
    const vScore = scoreItinerary(vRebuilt, tripStartDate, data, settings);
    const vDelta = computeSubScoreDelta(initialScored, vScore);
    const vDetails = describeChangeDetailed(visits, v.visits, data, initialScored, vScore, vDelta);
    const vSubScores: ScoringWeights = {
      weather: vScore.weather,
      transport: vScore.transport,
      cost: vScore.cost,
      social: vScore.social,
      activity: vScore.activity,
      diversity: vScore.diversity,
      risk: vScore.risk,
      festival: vScore.festival,
      visa: vScore.visa,
    };
    return {
      ...v,
      changeDetails: vDetails,
      subScores: vSubScores,
      auxiliary: vScore.auxiliary,
      blockCount: vScore.blockViolations.length,
    };
  });

  enrichedVariants.sort((a, b) => b.score - a.score);
  return {
    bestVisits: rebuilt,
    bestScore,
    topVariants: enrichedVariants.length > 0 ? enrichedVariants : [
      // Fallback: at least one variant representing the (unchanged) baseline.
      {
        visits: rebuilt,
        score: bestScore.total,
        description: "No improving move found",
        changes: describeChange(visits, current),
        changeDetails: describeChangeDetailed(visits, current, data, initialScored, bestScore),
        subScores: {
          weather: bestScore.weather,
          transport: bestScore.transport,
          cost: bestScore.cost,
          social: bestScore.social,
          activity: bestScore.activity,
          diversity: bestScore.diversity,
          risk: bestScore.risk,
          festival: bestScore.festival,
          visa: bestScore.visa,
        } as ScoringWeights,
        auxiliary: bestScore.auxiliary,
        blockCount: bestScore.blockViolations.length,
      },
    ],
    iterationsCompleted: variants.length,
  };
}

// Re-export for the worker
export { effectiveScore, generateNeighbor, describeChange };
