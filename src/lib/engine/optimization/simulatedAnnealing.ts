import type {
  RegionVisit,
  DataBundle,
  UserSettings,
  OptimizationResult,
  ScoringWeights,
} from "@/types";
import { scoreItinerary } from "../scoring";
import { rebuildDates } from "./greedySearch";
import {
  effectiveScore,
  effectiveScoreWithPrefs,
  generateRandomNeighbor,
  describeChange,
  describeChangeDetailed,
  computeSubScoreDelta,
  formatScoreDelta,
  makeRng,
  withinRegionBounds,
  DEFAULT_BLOCK_PENALTY,
} from "./neighborhood";

// ───────────────────────────────────────────────────────────────────────────
// Simulated Annealing
// Accepts worse moves with probability e^(ΔE/T) to escape local optima.
// Reheats when stuck. Supports pause/resume via SAState so the chunked
// runner can continue the SAME annealing schedule across yields (P0-4).
//
// task6 additions:
//   • checkConstraints: reject any neighbor that introduces a BLOCK violation.
//   • preferShorterRoutes / preferCheaperRoutes / avoidNightJourneys: bias
//     the effective score with soft penalties.
//   • maxRegions / minRegions: hard reject neighbors outside the bounds.
//   • targetScore: early-stop once effective score reaches the target.
//   • randomSeed: deterministic sampling for reproducible runs.
//   • blockPenalty: configurable per-violation penalty (default 0.15).
// ───────────────────────────────────────────────────────────────────────────

export interface SAOptions {
  maxIterations: number;
  initialTemp: number;
  coolingRate: number;
  operations?: string[];
  onProgress?: (iteration: number, bestScore: number) => void;
  /** Resume from a previous SA state (P0-4). Omitted on first chunk. */
  resumeState?: SAState;
  /** v5.0 — regions to exclude from insert/replace operations. */
  hiddenRegions?: Set<string>;
  // task6 ───────────────────────────────────────────────────────────────────
  /** When true, reject any neighbor that has a BLOCK violation. */
  checkConstraints?: boolean;
  /** Per-BLOCK-violation penalty (default 0.15). */
  blockPenalty?: number;
  /** Soft-preference penalties. */
  preferShorterRoutes?: boolean;
  preferCheaperRoutes?: boolean;
  avoidNightJourneys?: boolean;
  /** Region-count bounds. */
  maxRegions?: number;
  minRegions?: number;
  /** Stop early once effective score ≥ targetScore/100. */
  targetScore?: number;
  /** Reproducible runs. */
  randomSeed?: number;
}

/** Mutable annealing state — carried across chunks so the cooling schedule
 *  is continuous rather than restarting every chunk (P0-4). */
export interface SAState {
  temp: number;
  lastImprovement: number;
  current: RegionVisit[];
  currentEff: number;
  best: RegionVisit[];
  bestEff: number;
  history: Array<{ iteration: number; bestScore: number }>;
  globalIteration: number; // iteration count across all chunks
}

export interface SAResult extends OptimizationResult {
  saState: SAState; // pass back to the next chunk
}

export function simulatedAnnealing(
  initialVisits: RegionVisit[],
  tripStartDate: string,
  data: DataBundle,
  settings: UserSettings,
  options: SAOptions,
): SAResult {
  const allowedOps = options.operations ?? [
    "swap", "random_swap", "shift", "duration",
    "remove", "insert_acclim", "insert_wishlist", "replace",
  ];
  const blockPenalty = options.blockPenalty ?? DEFAULT_BLOCK_PENALTY;
  const maxRegions = options.maxRegions ?? 12;
  const minRegions = options.minRegions ?? 2;
  const targetEff = options.targetScore !== undefined ? options.targetScore / 100 : undefined;
  const checkConstraints = options.checkConstraints === true;
  const prefs = {
    blockPenalty,
    preferShorterRoutes: options.preferShorterRoutes,
    preferCheaperRoutes: options.preferCheaperRoutes,
    avoidNightJourneys: options.avoidNightJourneys,
  };

  // Seed the RNG for reproducible runs (task6). The vanilla Math.random-based
  // sampling in generateRandomNeighbor is replaced by an injected RNG only
  // when a seed is provided — otherwise behaviour is unchanged.
  const rng = makeRng(options.randomSeed);
  // Patch Math.random locally for generateRandomNeighbor. We restore it on
  // exit so we don't pollute the global RNG for other code paths.
  const savedRandom = Math.random;
  if (options.randomSeed !== undefined) {
    Math.random = rng;
  }

  try {
    // Resume or initialize state (P0-4)
    let state: SAState;
    if (options.resumeState) {
      state = options.resumeState;
    } else {
      const initialScored = scoreItinerary(rebuildDates(initialVisits, tripStartDate), tripStartDate, data, settings);
      const initialEff = effectiveScoreWithPrefs(initialScored, data, initialVisits, prefs);
      state = {
        temp: options.initialTemp,
        lastImprovement: 0,
        current: [...initialVisits],
        currentEff: initialEff,
        best: [...initialVisits],
        bestEff: initialEff,
        history: [],
        globalIteration: 0,
      };
    }

    let { temp, lastImprovement, current, currentEff, best, bestEff, history, globalIteration } = state;
    let earlyStop = false;

    for (let i = 0; i < options.maxIterations; i++) {
      globalIteration++;
      const neighbor = generateRandomNeighbor(current, data, allowedOps, options.hiddenRegions); // v5.0: pass hiddenRegions
      if (neighbor.description === "noop") continue;

      // task6 — region count guard
      if (!withinRegionBounds(neighbor.visits, minRegions, maxRegions)) continue;

      const neighborScored = scoreItinerary(
        rebuildDates(neighbor.visits, tripStartDate),
        tripStartDate,
        data,
        settings,
      );

      // task6 — checkConstraints: reject neighbors that introduce BLOCKs.
      if (checkConstraints && neighborScored.blockViolations.length > 0) continue;

      const neighborEff = effectiveScoreWithPrefs(neighborScored, data, neighbor.visits, prefs);

      const delta = neighborEff - currentEff;
      if (delta > 0 || Math.random() < Math.exp(delta / Math.max(temp, 0.0001))) {
        current = neighbor.visits;
        currentEff = neighborEff;

        if (currentEff > bestEff) {
          best = [...current];
          bestEff = currentEff;
          lastImprovement = globalIteration;
        }
      }

      // Cool down
      temp *= options.coolingRate;

      // Reheat if stuck for 1000 iterations
      if (globalIteration - lastImprovement > 1000) {
        temp = options.initialTemp * 0.5;
        current = [...best];
        currentEff = bestEff;
        lastImprovement = globalIteration;
      }

      if (options.onProgress && i % 100 === 0) {
        history.push({ iteration: globalIteration, bestScore: bestEff });
        options.onProgress(globalIteration, bestEff);
      }

      // task6 — early stop when target score reached.
      if (targetEff !== undefined && bestEff >= targetEff) {
        earlyStop = true;
        break;
      }
    }

    const rebuilt = rebuildDates(best, tripStartDate);
    const finalScore = scoreItinerary(rebuilt, tripStartDate, data, settings);
    const initialScored = scoreItinerary(rebuildDates(initialVisits, tripStartDate), tripStartDate, data, settings);
    const initialEff = effectiveScore(initialScored, blockPenalty);

    // task6 — plain-text changes (backward-compat) + structured changeDetails.
    const changes = describeChange(initialVisits, best);
    const scoreDelta = computeSubScoreDelta(initialScored, finalScore);
    const changeDetails = describeChangeDetailed(
      initialVisits,
      best,
      data,
      initialScored,
      finalScore,
      scoreDelta,
    );

    const subScores: ScoringWeights = {
      weather: finalScore.weather,
      transport: finalScore.transport,
      cost: finalScore.cost,
      social: finalScore.social,
      activity: finalScore.activity,
      diversity: finalScore.diversity,
      risk: finalScore.risk,
      festival: finalScore.festival,
      visa: finalScore.visa,
    };

    const description = earlyStop
      ? `SA result (${globalIteration} iters, target ${options.targetScore}/100 reached)`
      : `SA result (${globalIteration} iterations)`;

    return {
      bestVisits: rebuilt,
      bestScore: finalScore,
      topVariants: [
        {
          visits: rebuilt,
          score: finalScore.total,
          description,
          changes,
          changeDetails,
          subScores,
          auxiliary: finalScore.auxiliary,
          blockCount: finalScore.blockViolations.length,
        },
      ],
      iterationsCompleted: globalIteration,
      history,
      saState: { temp, lastImprovement, current, currentEff, best, bestEff, history, globalIteration },
    };
  } finally {
    if (options.randomSeed !== undefined) {
      Math.random = savedRandom;
    }
  }
}

// Re-export so callers can format score deltas without importing from neighborhood.
export { formatScoreDelta };
