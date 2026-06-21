"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import type {
  RegionVisit,
  UserSettings,
  OptimizationResult,
  OptimizerAlgorithm,
  OptimizationOptions,
} from "@/types";
import { getEffectiveDataBundle } from "@/lib/data/effective";
import type {
  OptimizerWorkerRequest,
  OptimizerWorkerMessage,
} from "@/workers/optimizer.worker";

// ───────────────────────────────────────────────────────────────────────────
// useOptimizerWorker — v4.0 Pillar 3
//
// Drop-in replacement for useOptimizerRunner that runs the heavy SA / GA
// optimizers inside a Web Worker so the main thread stays responsive.
//
// Behaviour:
//   • On `run`, spawn `new Worker(new URL("../workers/optimizer.worker.ts", import.meta.url))`.
//   • Build the effective data bundle on the main thread (the worker has no
//     access to Zustand stores) and ship it in the message.
//   • Listen for "progress" / "done" / "error" messages, updating React state.
//   • On `cancel`, call worker.terminate() and reset state.
//   • SSR / no-Worker environments transparently fall back to the chunked
//     setTimeout-based main-thread runner (the "main-thread fallback").
//   • The worker is terminated on unmount.
//
// The returned object matches the useOptimizerRunner interface exactly so
// OptimizeView can swap imports without any other code changes.
// ───────────────────────────────────────────────────────────────────────────

export interface OptimizerRunState {
  isRunning: boolean;
  progress: number;
  currentBest: number;
  result: OptimizationResult | null;
  error: string | null;
}

export function useOptimizerWorker() {
  const [state, setState] = useState<OptimizerRunState>({
    isRunning: false,
    progress: 0,
    currentBest: 0,
    result: null,
    error: null,
  });

  const workerRef = useRef<Worker | null>(null);
  // Cancel flag shared by the fallback chunked runner.
  const fallbackCancelRef = useRef(false);

  // Worker support is constant for the lifetime of a session — resolve once.
  const workerSupported = typeof Worker !== "undefined";

  // Clean up the worker on unmount.
  useEffect(() => {
    return () => {
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
    };
  }, []);

  const run = useCallback(
    async (
      algorithm: OptimizerAlgorithm,
      visits: RegionVisit[],
      tripStartDate: string,
      settings: UserSettings,
      options: OptimizationOptions,
      hiddenRegions?: Set<string>, // v5.0
    ) => {
      // ── Fallback path: main-thread chunked runner ──────────────────────
      if (!workerSupported) {
        await runOnMainThread(
          setState,
          fallbackCancelRef,
          algorithm,
          visits,
          tripStartDate,
          settings,
          options,
          hiddenRegions, // v5.0
        );
        return;
      }

      // ── Worker path ────────────────────────────────────────────────────
      // Terminate any in-flight worker (defensive — cancel() handles this).
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }

      setState({
        isRunning: true,
        progress: 0,
        currentBest: 0,
        result: null,
        error: null,
      });

      const worker: Worker = new Worker(
        new URL("../workers/optimizer.worker.ts", import.meta.url),
        { type: "module" },
      );
      workerRef.current = worker;

      worker.onmessage = (event: MessageEvent<OptimizerWorkerMessage>) => {
        const msg = event.data;
        if (msg.type === "progress") {
          setState((s) => ({
            ...s,
            progress: msg.progress,
            currentBest: msg.bestScore,
          }));
        } else if (msg.type === "done") {
          setState((s) => ({
            ...s,
            isRunning: false,
            progress: 1,
            currentBest: msg.result.bestScore.total,
            result: msg.result,
          }));
          // Worker is done — release it.
          worker.terminate();
          if (workerRef.current === worker) workerRef.current = null;
        } else if (msg.type === "error") {
          setState((s) => ({
            ...s,
            isRunning: false,
            error: msg.message,
          }));
          worker.terminate();
          if (workerRef.current === worker) workerRef.current = null;
        }
      };

      worker.onerror = (err) => {
        setState((s) => ({
          ...s,
          isRunning: false,
          error: err.message || "Worker crashed",
        }));
        worker.terminate();
        if (workerRef.current === worker) workerRef.current = null;
      };

      // Build the effective data bundle on the main thread — the worker
      // cannot read Zustand stores.
      const data = getEffectiveDataBundle();

      const request: OptimizerWorkerRequest = {
        algorithm,
        visits,
        tripStartDate,
        data,
        settings,
        options,
        hiddenRegions: hiddenRegions ? Array.from(hiddenRegions) : undefined, // v5.0
      };
      worker.postMessage(request);
    },
    [workerSupported],
  );

  const cancel = useCallback(() => {
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
    fallbackCancelRef.current = true;
    setState((s) => ({ ...s, isRunning: false }));
  }, []);

  const reset = useCallback(() => {
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
    fallbackCancelRef.current = true;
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

// ───────────────────────────────────────────────────────────────────────────
// Main-thread fallback — mirrors the chunked setTimeout logic from
// useOptimizerRunner so SSR / no-Worker environments still work. We keep it
// as a standalone async function (not a hook) so it can be invoked from
// inside `run`.
// ───────────────────────────────────────────────────────────────────────────

async function runOnMainThread(
  setState: React.Dispatch<React.SetStateAction<OptimizerRunState>>,
  cancelRef: React.MutableRefObject<boolean>,
  algorithm: OptimizerAlgorithm,
  visits: RegionVisit[],
  tripStartDate: string,
  settings: UserSettings,
  options: OptimizationOptions,
  hiddenRegions?: Set<string>, // v5.0
) {
  // Dynamic imports keep React / optimizer code out of the worker entry
  // chunk on the happy path. Inside this branch we're already on the main
  // thread so the cost is negligible.
  const [{ greedyLocalSearch }, { simulatedAnnealing }, { geneticAlgorithm }] =
    await Promise.all([
      import("@/lib/engine/optimization/greedySearch"),
      import("@/lib/engine/optimization/simulatedAnnealing"),
      import("@/lib/engine/optimization/geneticAlgorithm"),
    ]);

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
    const allowedOps = options.operations
      ? Object.keys(options.operations).filter((k) => options.operations![k])
      : undefined;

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
      const totalIters = options.maxIterations;
      const chunkSize = Math.max(50, Math.floor(totalIters / 20));
      let accumulated: import("@/lib/engine/optimization/simulatedAnnealing").SAResult | null = null;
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
            resumeState: accumulated ? accumulated.saState : undefined,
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
        completedIters = accumulated.iterationsCompleted ?? completedIters + iters;
        await new Promise((r) => setTimeout(r, 0));
      }
      result = accumulated ?? {
        bestVisits: visits,
        bestScore: { total: 0 } as any,
        topVariants: [],
      };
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
    console.error("[optimizer fallback] failed:", err);
    setState((s) => ({ ...s, error: String(err) }));
  } finally {
    setState((s) => ({ ...s, isRunning: false }));
  }
}
