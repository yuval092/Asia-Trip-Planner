/// <reference lib="webworker" />

// ───────────────────────────────────────────────────────────────────────────
// Optimizer Web Worker — v4.0 Pillar 3
// Runs the SA / GA / Greedy optimizers off the main thread so the UI stays
// fully responsive during heavy optimization runs. Posts progress messages
// back to the main thread (every 100 SA iterations, every GA generation)
// and a final "done" message with the OptimizationResult.
//
// The worker is a pure consumer: it receives all data via postMessage
// (no Zustand stores, no React imports).
// ───────────────────────────────────────────────────────────────────────────

import type {
  RegionVisit,
  DataBundle,
  UserSettings,
  OptimizationResult,
  OptimizationOptions,
  OptimizerAlgorithm,
} from "@/types";
import { greedyLocalSearch } from "@/lib/engine/optimization/greedySearch";
import { simulatedAnnealing } from "@/lib/engine/optimization/simulatedAnnealing";
import { geneticAlgorithm } from "@/lib/engine/optimization/geneticAlgorithm";

/** Inbound: main → worker. */
export interface OptimizerWorkerRequest {
  algorithm: OptimizerAlgorithm;
  visits: RegionVisit[];
  tripStartDate: string;
  data: DataBundle;
  settings: UserSettings;
  options: OptimizationOptions;
  hiddenRegions?: string[]; // v5.0 — array (serializable) of region IDs to exclude
}

/** Progress update: worker → main. */
export interface OptimizerWorkerProgressMessage {
  type: "progress";
  progress: number;
  bestScore: number;
}

/** Final result: worker → main. */
export interface OptimizerWorkerDoneMessage {
  type: "done";
  result: OptimizationResult;
}

/** Error message: worker → main. */
export interface OptimizerWorkerErrorMessage {
  type: "error";
  message: string;
}

export type OptimizerWorkerMessage =
  | OptimizerWorkerProgressMessage
  | OptimizerWorkerDoneMessage
  | OptimizerWorkerErrorMessage;

// `self` inside a Web Worker module is a DedicatedWorkerGlobalScope.
// We declare it locally so the file type-checks without polluting the
// global namespace of the rest of the app.
declare const self: DedicatedWorkerGlobalScope;

self.onmessage = (event: MessageEvent<OptimizerWorkerRequest>) => {
  const { algorithm, visits, tripStartDate, data, settings, options, hiddenRegions } = event.data;
  const hiddenSet = hiddenRegions ? new Set(hiddenRegions) : undefined; // v5.0

  try {
    const allowedOps = options.operations
      ? Object.keys(options.operations).filter((k) => options.operations![k])
      : undefined;

    let result: OptimizationResult;

    if (algorithm === "greedy") {
      // Greedy is fast — single shot, no chunked progress.
      result = greedyLocalSearch(
        visits,
        tripStartDate,
        data,
        settings,
        options.maxIterations,
        {
          blockPenalty: options.blockPenalty,
          checkConstraints: options.resolveBlocksFirst || options.checkConstraints,
          preferShorterRoutes: options.preferShorterRoutes,
          preferCheaperRoutes: options.preferCheaperRoutes,
          avoidNightJourneys: options.avoidNightJourneys,
          maxRegions: options.maxRegions,
          minRegions: options.minRegions,
          targetScore: options.targetScore,
        },
      );
      self.postMessage({
        type: "progress",
        progress: 1,
        bestScore: result.bestScore.total,
      } satisfies OptimizerWorkerProgressMessage);
    } else if (algorithm === "sa") {
      // SA: run the full maxIterations in one go (off-main-thread).
      // The runner.ts chunking existed only to yield to the UI; on a
      // worker there's no UI to yield to, so a single call is correct
      // and the annealing schedule stays continuous (which was the
      // P0-4 fix). onProgress fires every 100 iterations.
      const totalIters = options.maxIterations;
      const saResult = simulatedAnnealing(visits, tripStartDate, data, settings, {
        maxIterations: totalIters,
        initialTemp: options.initialTemp ?? 0.05,
        coolingRate: options.coolingRate ?? 0.997,
        operations: allowedOps,
        hiddenRegions: hiddenSet, // v5.0
        // task6 — extended options
        blockPenalty: options.blockPenalty,
        checkConstraints: options.resolveBlocksFirst || options.checkConstraints,
        preferShorterRoutes: options.preferShorterRoutes,
        preferCheaperRoutes: options.preferCheaperRoutes,
        avoidNightJourneys: options.avoidNightJourneys,
        maxRegions: options.maxRegions,
        minRegions: options.minRegions,
        targetScore: options.targetScore,
        randomSeed: options.randomSeed,
        onProgress: (iter, best) => {
          self.postMessage({
            type: "progress",
            progress: Math.min(iter / totalIters, 1),
            bestScore: best,
          } satisfies OptimizerWorkerProgressMessage);
        },
      });
      result = saResult;
    } else {
      // GA: one call, onProgress fires every generation.
      const gens = options.generations ?? 50;
      const gaResult = geneticAlgorithm(visits, tripStartDate, data, settings, {
        populationSize: options.populationSize ?? 30,
        generations: gens,
        mutationRate: options.mutationRate ?? 0.1,
        elitism: options.elitism ?? 3,
        operations: allowedOps,
        hiddenRegions: hiddenSet, // v5.0
        // task6 — extended options
        blockPenalty: options.blockPenalty,
        checkConstraints: options.resolveBlocksFirst || options.checkConstraints,
        preferShorterRoutes: options.preferShorterRoutes,
        preferCheaperRoutes: options.preferCheaperRoutes,
        avoidNightJourneys: options.avoidNightJourneys,
        maxRegions: options.maxRegions,
        minRegions: options.minRegions,
        targetScore: options.targetScore,
        randomSeed: options.randomSeed,
        onProgress: (gen, best) => {
          self.postMessage({
            type: "progress",
            progress: Math.min((gen + 1) / gens, 1),
            bestScore: best,
          } satisfies OptimizerWorkerProgressMessage);
        },
      });
      result = gaResult;
    }

    self.postMessage({
      type: "done",
      result,
    } satisfies OptimizerWorkerDoneMessage);
  } catch (err) {
    self.postMessage({
      type: "error",
      message: err instanceof Error ? err.message : String(err),
    } satisfies OptimizerWorkerErrorMessage);
  }
};
