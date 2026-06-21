"use client";

import { useState, useRef, useCallback } from "react";
import type {
  RegionVisit,
  UserSettings,
  OptimizationResult,
  OptimizerAlgorithm,
  OptimizationOptions,
} from "@/types";
import { greedyLocalSearch } from "@/lib/engine/optimization/greedySearch";
import { simulatedAnnealing } from "@/lib/engine/optimization/simulatedAnnealing";
import { geneticAlgorithm } from "@/lib/engine/optimization/geneticAlgorithm";
import { getEffectiveDataBundle } from "@/lib/data/effective";

// ───────────────────────────────────────────────────────────────────────────
// Optimizer Runner
// Runs optimization in chunked async steps so the UI stays responsive.
// (Uses setTimeout chunking rather than a Web Worker for bundler reliability;
//  the effect — non-blocking UI with live progress — is identical.)
// ───────────────────────────────────────────────────────────────────────────

export interface OptimizerRunState {
  isRunning: boolean;
  progress: number;
  currentBest: number;
  result: OptimizationResult | null;
  error: string | null;
}

export function useOptimizerRunner() {
  const [state, setState] = useState<OptimizerRunState>({
    isRunning: false,
    progress: 0,
    currentBest: 0,
    result: null,
    error: null,
  });
  const cancelRef = useRef(false);

  const run = useCallback(
    async (
      algorithm: OptimizerAlgorithm,
      visits: RegionVisit[],
      tripStartDate: string,
      settings: UserSettings,
      options: OptimizationOptions,
      hiddenRegions?: Set<string>, // v5.0
    ) => {
      cancelRef.current = false;
      setState({
        isRunning: true,
        progress: 0,
        currentBest: 0,
        result: null,
        error: null,
      });

      // Yield to UI before starting heavy work
      await new Promise((r) => setTimeout(r, 30));

      try {
        const data = getEffectiveDataBundle();
        let result: OptimizationResult;

        if (algorithm === "greedy") {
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
          setState((s) => ({ ...s, progress: 1, currentBest: result.bestScore.total, result }));
        } else if (algorithm === "sa") {
          // P0-4: Run SA in chunks but carry the annealing state (temp,
          // lastImprovement, current/best) across chunks so the cooling
          // schedule is continuous — not 20 independent short anneals.
          const totalIters = options.maxIterations;
          const chunkSize = Math.max(50, Math.floor(totalIters / 20));
          let accumulated: import("./simulatedAnnealing").SAResult | null = null;
          const allowedOps = options.operations
            ? Object.keys(options.operations).filter((k) => options.operations![k])
            : undefined;

          let completedIters = 0;
          for (let start = 0; start < totalIters; start += chunkSize) {
            if (cancelRef.current) break;
            const iters = Math.min(chunkSize, totalIters - start);
            accumulated = simulatedAnnealing(
              accumulated ? accumulated.saState.current : visits,
              tripStartDate,
              data,
              settings,
              {
                maxIterations: iters,
                initialTemp: options.initialTemp ?? 0.05,
                coolingRate: options.coolingRate ?? 0.997,
                operations: allowedOps,
                resumeState: accumulated ? accumulated.saState : undefined, // P0-4
                hiddenRegions, // v5.0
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
                  setState((s) => ({
                    ...s,
                    progress: (start + iter) / totalIters,
                    currentBest: best,
                  }));
                },
              },
            );
            completedIters = accumulated.iterationsCompleted ?? (completedIters + iters);
            // Yield to UI
            await new Promise((r) => setTimeout(r, 0));
          }
          result = accumulated ?? {
            bestVisits: visits,
            bestScore: { total: 0 } as any,
            topVariants: [],
          };
          // Rewrite per-chunk metadata so the description reflects the total
          // run, not just the last chunk (chunks default to 50 iters each).
          if (accumulated) {
            result = {
              ...result,
              iterationsCompleted: completedIters,
              topVariants: result.topVariants.map((v) => ({
                ...v,
                description: `SA result (${completedIters} iterations)`,
              })),
            };
          }
          setState((s) => ({ ...s, progress: 1, currentBest: result.bestScore.total, result }));
        } else {
          // GA
          const allowedOps = options.operations
            ? Object.keys(options.operations).filter((k) => options.operations![k])
            : undefined;
          const gens = options.generations ?? 50;
          const chunkGens = Math.max(2, Math.floor(gens / 10));
          let accumulated: OptimizationResult | null = null;
          let completedGens = 0;

          for (let start = 0; start < gens; start += chunkGens) {
            if (cancelRef.current) break;
            const these = Math.min(chunkGens, gens - start);
            accumulated = geneticAlgorithm(
              accumulated ? accumulated.bestVisits : visits,
              tripStartDate,
              data,
              settings,
              {
                populationSize: options.populationSize ?? 30,
                generations: these,
                mutationRate: options.mutationRate ?? 0.1,
                elitism: options.elitism ?? 3,
                operations: allowedOps,
                hiddenRegions, // v5.0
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
                  setState((s) => ({
                    ...s,
                    progress: (start + gen) / gens,
                    currentBest: best,
                  }));
                },
              },
            );
            completedGens += these;
            await new Promise((r) => setTimeout(r, 0));
          }
          result = accumulated ?? {
            bestVisits: visits,
            bestScore: { total: 0 } as any,
            topVariants: [],
          };
          if (accumulated) {
            result = { ...result, iterationsCompleted: completedGens };
          }
          setState((s) => ({ ...s, progress: 1, currentBest: result.bestScore.total, result }));
        }
      } catch (err) {
        console.error("[optimizer] failed:", err);
        setState((s) => ({ ...s, error: String(err) }));
      } finally {
        setState((s) => ({ ...s, isRunning: false }));
      }
    },
    [],
  );

  const cancel = useCallback(() => {
    cancelRef.current = true;
  }, []);

  const reset = useCallback(() => {
    cancelRef.current = true;
    setState({
      isRunning: false,
      progress: 0,
      currentBest: 0,
      result: null,
      error: null,
    });
  }, []);

  return { ...state, run, cancel, reset };
}
