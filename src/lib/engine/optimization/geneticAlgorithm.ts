import type {
  RegionVisit,
  DataBundle,
  UserSettings,
  OptimizationResult,
  ScoringWeights,
} from "@/types";
import { v4 as uuidv4 } from "uuid";
import { scoreItinerary } from "../scoring";
import { rebuildDates } from "./greedySearch";
import {
  effectiveScore,
  effectiveScoreWithPrefs,
  generateRandomNeighbor,
  describeChange,
  describeChangeDetailed,
  computeSubScoreDelta,
  makeRng,
  withinRegionBounds,
  DEFAULT_BLOCK_PENALTY,
} from "./neighborhood";

// ───────────────────────────────────────────────────────────────────────────
// Genetic Algorithm
// Population-based optimization with tournament selection, order-based
// crossover, and mutation via the 8 neighborhood operations.
//
// task6 additions:
//   • checkConstraints: reject individuals that introduce BLOCK violations.
//   • preferShorterRoutes / preferCheaperRoutes / avoidNightJourneys: bias
//     the effective score with soft penalties.
//   • maxRegions / minRegions: hard reject individuals outside the bounds.
//   • targetScore: early-stop once effective score reaches the target.
//   • randomSeed: deterministic sampling for reproducible runs.
//   • blockPenalty: configurable per-violation penalty (default 0.15).
// ───────────────────────────────────────────────────────────────────────────

export interface GAOptions {
  populationSize: number;
  generations: number;
  mutationRate: number;
  elitism: number;
  operations?: string[];
  onProgress?: (generation: number, bestScore: number) => void;
  /** v5.0 — regions to exclude from insert/replace operations. */
  hiddenRegions?: Set<string>;
  // task6 ───────────────────────────────────────────────────────────────────
  /** When true, reject individuals that have a BLOCK violation. */
  checkConstraints?: boolean;
  /** Per-BLOCK-violation penalty (default 0.15). */
  blockPenalty?: number;
  preferShorterRoutes?: boolean;
  preferCheaperRoutes?: boolean;
  avoidNightJourneys?: boolean;
  maxRegions?: number;
  minRegions?: number;
  targetScore?: number;
  randomSeed?: number;
}

interface Individual {
  visits: RegionVisit[];
  score: ScoreResultLike;
  eff: number;
}
type ScoreResultLike = ReturnType<typeof scoreItinerary>;

function mutate(visits: RegionVisit[], data: DataBundle, allowedOps: string[], hiddenRegions?: Set<string>): RegionVisit[] {
  const neighbor = generateRandomNeighbor(visits, data, allowedOps, hiddenRegions); // v5.0
  return neighbor.visits;
}

/** Order-based crossover: preserve relative order of visits from both parents. */
function crossover(parent1: RegionVisit[], parent2: RegionVisit[]): RegionVisit[] {
  if (parent1.length === 0) return parent2;
  if (parent2.length === 0) return parent1;
  // Pick a subset of parent1's region_ids in order
  const len = parent1.length;
  const start = Math.floor(Math.random() * len);
  const end = start + Math.floor(Math.random() * (len - start)) + 1;
  const childRegionIds = parent1.slice(start, end).map((v) => v.region_id);
  const childIdsSet = new Set(childRegionIds);

  // Fill the rest from parent2 in order
  const fromParent2 = parent2.filter((v) => !childIdsSet.has(v.region_id));
  const child: RegionVisit[] = [];
  let p2Idx = 0;
  for (let i = 0; i < len; i++) {
    if (i >= start && i < end) {
      child.push(parent1[i]);
    } else {
      if (p2Idx < fromParent2.length) {
        child.push(fromParent2[p2Idx]);
        p2Idx++;
      } else {
        // Fallback — shouldn't usually happen
        child.push(parent1[i]);
      }
    }
  }
  return child;
}

function tournamentSelect(population: Individual[], k = 3): Individual {
  // Guard against empty population — if all children were filtered out by
  // isAcceptable (e.g. the initial itinerary has a BLOCK violation and no
  // mutation resolved it), fall back to evaluating the initial visits.
  // Without this guard, `population[Math.random() * 0]` returns undefined
  // and `ind.eff` throws a TypeError that aborts the entire GA run.
  if (population.length === 0) {
    throw new Error("tournamentSelect called with empty population");
  }
  let best: Individual | null = null;
  for (let i = 0; i < k; i++) {
    const ind = population[Math.floor(Math.random() * population.length)];
    if (!best || ind.eff > best.eff) best = ind;
  }
  return best!;
}

export function geneticAlgorithm(
  initialVisits: RegionVisit[],
  tripStartDate: string,
  data: DataBundle,
  settings: UserSettings,
  options: GAOptions,
): OptimizationResult {
  const allowedOps = options.operations ?? [
    "swap",
    "random_swap",
    "shift",
    "duration",
    "remove",
    "insert_acclim",
    "insert_wishlist",
    "replace",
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

  // Seed RNG for reproducible runs (task6).
  const savedRandom = Math.random;
  if (options.randomSeed !== undefined) {
    Math.random = makeRng(options.randomSeed);
  }

  try {
    // Initialize population
    let population: Individual[] = [];
    const evaluate = (visits: RegionVisit[]): Individual => {
      const rebuilt = rebuildDates(visits, tripStartDate);
      const score = scoreItinerary(rebuilt, tripStartDate, data, settings);
      return { visits, score, eff: effectiveScoreWithPrefs(score, data, visits, prefs) };
    };

    // Helper: is an individual acceptable (region bounds + checkConstraints)?
    const isAcceptable = (visits: RegionVisit[], score: ScoreResultLike): boolean => {
      if (!withinRegionBounds(visits, minRegions, maxRegions)) return false;
      if (checkConstraints && score.blockViolations.length > 0) return false;
      return true;
    };

    population.push(evaluate(initialVisits));
    for (let i = 1; i < options.populationSize; i++) {
      // Resample mutations until we get an acceptable individual (or give up after 5 tries).
      for (let attempt = 0; attempt < 5; attempt++) {
        const mutated = mutate(initialVisits, data, allowedOps, options.hiddenRegions); // v5.0
        const ind = evaluate(mutated);
        if (isAcceptable(ind.visits, ind.score)) {
          population.push(ind);
          break;
        } else if (attempt === 4) {
          // Last resort — push the initial visit set so we always have a full population.
          population.push(evaluate(initialVisits));
        }
      }
    }

    const history: Array<{ iteration: number; bestScore: number }> = [];
    let earlyStop = false;
    let generationsCompleted = 0;

    for (let gen = 0; gen < options.generations; gen++) {
      generationsCompleted = gen + 1;
      population.sort((a, b) => b.eff - a.eff);

      const elite = population.slice(0, options.elitism).map((ind) => ({
        visits: ind.visits.map((v) => ({ ...v, visit_id: uuidv4() })),
      }));

      const children: RegionVisit[][] = elite.map((e) => e.visits);
      while (children.length < options.populationSize) {
        const p1 = tournamentSelect(population).visits;
        const p2 = tournamentSelect(population).visits;
        let child = crossover(p1, p2);
        if (Math.random() < options.mutationRate) {
          child = mutate(child, data, allowedOps, options.hiddenRegions); // v5.0
        }
        // task6 — only accept children that satisfy region bounds + checkConstraints.
        if (!withinRegionBounds(child, minRegions, maxRegions)) continue;
        children.push(child);
      }

      // Re-evaluate; if checkConstraints is on, drop any child that violates.
      const evaluated = children.map(evaluate);
      population = evaluated.filter((ind) => isAcceptable(ind.visits, ind.score));
      // Backfill from elite if filtering dropped too many.
      if (population.length < Math.ceil(options.populationSize / 2)) {
        for (const e of elite) {
          const ind = evaluate(e.visits);
          if (isAcceptable(ind.visits, ind.score)) population.push(ind);
        }
      }
      // SAFETY NET: if population is still empty after backfill (e.g. the
      // initial itinerary has a BLOCK violation and no mutation resolved it),
      // seed it with the evaluated initial visits so tournamentSelect and
      // the final sort don't crash. The initial may not be "acceptable" but
      // it's the best we can offer — the UI will show the BLOCK warning.
      if (population.length === 0) {
        const initialEval = evaluate(initialVisits);
        population = [initialEval];
      }

      // Always record history so the UI chart can render even when no
      // onProgress callback is supplied (the runner sets onProgress, but
      // direct callers and tests often don't).
      const bestEff = population.length > 0 ? Math.max(...population.map((p) => p.eff)) : 0;
      history.push({ iteration: gen, bestScore: bestEff });
      if (options.onProgress) {
        options.onProgress(gen, bestEff);
      }

      // task6 — early stop when target score reached.
      if (targetEff !== undefined && population.length > 0 && bestEff >= targetEff) {
        earlyStop = true;
        break;
      }
    }

    population.sort((a, b) => b.eff - a.eff);
    const best = population[0];
    const rebuilt = rebuildDates(best.visits, tripStartDate);
    const finalScore = scoreItinerary(rebuilt, tripStartDate, data, settings);
    const initialScored = scoreItinerary(rebuildDates(initialVisits, tripStartDate), tripStartDate, data, settings);
    const changes = describeChange(initialVisits, best.visits);

    // Build top 3 variants
    const top3 = population.slice(0, 3).map((ind, idx) => {
      const indRebuilt = rebuildDates(ind.visits, tripStartDate);
      const indScore = scoreItinerary(indRebuilt, tripStartDate, data, settings);
      const indChanges = describeChange(initialVisits, ind.visits);
      const indDelta = computeSubScoreDelta(initialScored, indScore);
      const indDetails = describeChangeDetailed(
        initialVisits,
        ind.visits,
        data,
        initialScored,
        indScore,
        indDelta,
      );
      const indSubScores: ScoringWeights = {
        weather: indScore.weather,
        transport: indScore.transport,
        cost: indScore.cost,
        social: indScore.social,
        activity: indScore.activity,
        diversity: indScore.diversity,
        risk: indScore.risk,
        festival: indScore.festival,
        visa: indScore.visa,
      };
      return {
        visits: indRebuilt,
        score: ind.score.total,
        description: earlyStop && idx === 0
          ? `Variant ${idx + 1} (early-stop @ gen ${generationsCompleted})`
          : `Variant ${idx + 1}`,
        changes: indChanges,
        changeDetails: indDetails,
        subScores: indSubScores,
        auxiliary: indScore.auxiliary,
        blockCount: indScore.blockViolations.length,
      };
    });

    return {
      bestVisits: rebuilt,
      bestScore: finalScore,
      topVariants: top3,
      iterationsCompleted: generationsCompleted,
      history,
    };
  } finally {
    if (options.randomSeed !== undefined) {
      Math.random = savedRandom;
    }
  }
}
