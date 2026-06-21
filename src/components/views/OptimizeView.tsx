"use client";

import { useItineraryStore } from "@/stores/itineraryStore";
import { useUIStore } from "@/stores/uiStore";
import { useScoreStore } from "@/stores/scoreStore";
import { useOptimizerWorker } from "@/hooks/useOptimizerWorker";
import type {
  OptimizerAlgorithm,
  OptimizationOptions,
  OptimizationResult,
  ChangeDetail,
  ScoringWeights,
} from "@/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { cn } from "@/lib/utils";
import { Zap, Play, Square, Sparkles, Check, Settings2, SearchX, GitCompareArrows } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

const ALGORITHMS: Array<{ key: OptimizerAlgorithm; name: string; emoji: string; description: string; time: string }> = [
  { key: "greedy", name: "Greedy", emoji: "⚡", description: "Quick local search. Accepts any improving move.", time: "< 1s" },
  { key: "sa", name: "Simulated Annealing", emoji: "🌡️", description: "Balances quality and speed. Escapes local optima.", time: "5–15s" },
  { key: "ga", name: "Genetic Algorithm", emoji: "🧬", description: "Population-based. Best quality, slowest.", time: "15–60s" },
];

const OPERATIONS = [
  { key: "swap", label: "Swap visits" },
  { key: "random_swap", label: "Random swap" },
  { key: "shift", label: "Shift dates" },
  { key: "duration", label: "Adjust duration" },
  { key: "remove", label: "Remove visit" },
  { key: "insert_acclim", label: "Insert acclimatization" },
  { key: "insert_wishlist", label: "Insert from wishlist" },
  { key: "replace", label: "Replace region" },
];

// task6 — change-detail group order + labels for the results panel.
const CHANGE_GROUP_ORDER: Array<{ type: ChangeDetail["type"]; label: string }> = [
  { type: "added", label: "Added:" },
  { type: "removed", label: "Removed:" },
  { type: "reordered", label: "Reordered:" },
  { type: "duration", label: "Duration:" },
  { type: "timing", label: "Timing:" },
  { type: "constraint_resolved", label: "Resolved:" },
];

type Variant = OptimizationResult["topVariants"][0];

export function OptimizeView() {
  const visits = useItineraryStore((s) => s.visits);
  const tripStartDate = useItineraryStore((s) => s.tripStartDate);
  const settings = useItineraryStore((s) => s.settings);
  const loadItinerary = useItineraryStore((s) => s.loadItinerary);
  const setView = useUIStore((s) => s.setView);
  const hiddenRegions = useUIStore((s) => s.hiddenRegions); // v5.0
  const { isRunning, progress, currentBest, result, run, cancel, reset } = useOptimizerWorker();

  const [algorithm, setAlgorithm] = useState<OptimizerAlgorithm>("sa");
  const [maxIterations, setMaxIterations] = useState(500);
  const [populationSize, setPopulationSize] = useState(30);
  const [generations, setGenerations] = useState(50);
  const [mutationRate, setMutationRate] = useState(0.1);
  // 5.9 — Advanced optimizer params (SA: initialTemp/coolingRate, GA: elitism)
  const [initialTemp, setInitialTemp] = useState(0.05);
  const [coolingRate, setCoolingRate] = useState(0.997);
  const [elitism, setElitism] = useState(3);
  const [operations, setOperations] = useState<Record<string, boolean>>(
    Object.fromEntries(OPERATIONS.map((o) => [o.key, true])),
  );

  // task6 — Constraints section (existing 3 kept, new 5 added)
  const [resolveBlocksFirst, setResolveBlocksFirst] = useState(true);
  const [allowRemoveMustGo, setAllowRemoveMustGo] = useState(false);
  const [allowBudgetOverflow, setAllowBudgetOverflow] = useState(false);
  const [preferShorterRoutes, setPreferShorterRoutes] = useState(false);
  const [preferCheaperRoutes, setPreferCheaperRoutes] = useState(false);
  const [avoidNightJourneys, setAvoidNightJourneys] = useState(false);
  const [maxRegions, setMaxRegions] = useState(12);
  const [minRegions, setMinRegions] = useState(2);
  const [targetScore, setTargetScore] = useState(80);

  // task6 — Advanced section new field
  const [randomSeed, setRandomSeed] = useState<number | null>(null);

  // task6 — Compare Variants modal toggle
  const [showCompare, setShowCompare] = useState(false);

  const currentScore = useScoreStore((s) => s.result);
  const currentTotal = Math.round(currentScore.total * 100);

  // 5.4 — Snapshot the "Original" score at run time so the comparison box
  // shows the score the itinerary had when optimization started, not the live
  // (post-apply) score. We use useRef to store the snapshot (set imperatively
  // in handleRun / cleared in handleReset) and mirror it into state for display
  // because the `react-hooks/refs` rule forbids reading .current during render.
  const originalScoreRef = useRef<number | null>(null);
  const [originalDisplay, setOriginalDisplay] = useState<number | null>(null);

  function handleRun() {
    if (visits.length < 2) {
      toast.error("Add at least 2 regions to optimize");
      return;
    }
    // 5.4: snapshot before run() mutates anything
    originalScoreRef.current = currentTotal;
    setOriginalDisplay(currentTotal);
    const options: OptimizationOptions = {
      maxIterations,
      initialTemp,
      coolingRate,
      populationSize,
      generations,
      mutationRate,
      elitism,
      operations,
      // task6 — existing constraint flags (always sent)
      allowRemoveMustGo,
      allowBudgetOverflow,
      resolveBlocksFirst,
      // task6 — new constraint / preference flags
      preferShorterRoutes,
      preferCheaperRoutes,
      avoidNightJourneys,
      maxRegions,
      minRegions,
      targetScore,
      // task6 — `checkConstraints` is implied by `resolveBlocksFirst` in the
      // worker / runner, but we also pass it explicitly so it can be toggled
      // independently by other code paths.
      checkConstraints: resolveBlocksFirst,
      randomSeed: randomSeed ?? undefined,
    };
    run(algorithm, visits, tripStartDate, settings, options, hiddenRegions); // v5.0: pass hiddenRegions
  }

  function handleReset() {
    reset();
    // 5.4: clear the snapshot too so a future run re-snapshots fresh
    originalScoreRef.current = null;
    setOriginalDisplay(null);
    setShowCompare(false);
  }

  function applyVariant(variant: Variant) {
    loadItinerary(variant.visits, tripStartDate);
    toast.success(`Applied variant: ${variant.description}`, { description: `Score: ${Math.round(variant.score * 100)}/100` });
    setView("score");
  }

  const originalDisplayValue = originalDisplay ?? currentTotal;
  const noVariants = result !== null && result.topVariants.length === 0;
  const hasMultipleVariants = result !== null && result.topVariants.length > 1;

  return (
    <div className="h-full overflow-y-auto bg-app p-4 sm:p-6">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Algorithm selection */}
        <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4">
          <h3 className="text-sm font-semibold text-text-primary mb-3 flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-500" /> Algorithm
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {ALGORITHMS.map((alg) => (
              <button
                key={alg.key}
                onClick={() => setAlgorithm(alg.key)}
                disabled={isRunning}
                className={cn(
                  "text-left p-3 rounded-lg border transition-all",
                  algorithm === alg.key
                    ? "border-rose-400 bg-rose-50 dark:bg-rose-950/30 shadow-sm"
                    : "border-surface-3 bg-surface-1 hover:border-surface-3",
                )}
              >
                <div className="text-xl mb-1">{alg.emoji}</div>
                <div className="font-semibold text-sm text-text-primary">{alg.name}</div>
                <div className="text-[10px] text-text-tertiary mt-0.5">{alg.time}</div>
                <div className="text-[10px] text-text-secondary mt-1 line-clamp-2">{alg.description}</div>
              </button>
            ))}
          </div>
        </div>

        {/* task4 — visual divider: algorithm → parameters chapter */}
        <Separator className="bg-surface-3" />

        {/* Parameters */}
        <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4 space-y-4">
          <h3 className="text-sm font-semibold text-text-primary">Parameters</h3>
          <ParamSlider label="Iterations" value={maxIterations} min={50} max={5000} step={50} onChange={setMaxIterations} show={algorithm !== "ga"} />
          <ParamSlider label="Population size" value={populationSize} min={10} max={100} step={5} onChange={setPopulationSize} show={algorithm === "ga"} />
          <ParamSlider label="Generations" value={generations} min={10} max={200} step={5} onChange={setGenerations} show={algorithm === "ga"} />
          <ParamSlider label="Mutation rate" value={Math.round(mutationRate * 100)} min={1} max={50} step={1} onChange={(v) => setMutationRate(v / 100)} show={algorithm === "ga"} suffix="%" />

          {/* task4 — visual divider: top sliders → constraints subsection */}
          <Separator className="bg-surface-3" />

          {/* task6 — Constraints section */}
          <div>
            <div className="text-xs font-semibold text-text-tertiary uppercase tracking-wider mb-2">Constraints</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              <CheckboxRow label="Resolve BLOCKs before optimizing" checked={resolveBlocksFirst} onChange={setResolveBlocksFirst} />
              <CheckboxRow label="Allow removing must-go regions" checked={allowRemoveMustGo} onChange={setAllowRemoveMustGo} />
              <CheckboxRow label="Allow exceeding budget by 10%" checked={allowBudgetOverflow} onChange={setAllowBudgetOverflow} />
              <CheckboxRow label="Prefer shorter routes" checked={preferShorterRoutes} onChange={setPreferShorterRoutes} hint="Penalize transport time" />
              <CheckboxRow label="Prefer cheaper routes" checked={preferCheaperRoutes} onChange={setPreferCheaperRoutes} hint="Penalize transport cost" />
              <CheckboxRow label="Avoid night journeys" checked={avoidNightJourneys} onChange={setAvoidNightJourneys} hint="Penalize is_night_journey legs" />
            </div>
            <div className="grid grid-cols-2 gap-3 mt-3">
              <NumberInput
                label="Max regions in itinerary"
                value={maxRegions}
                min={2}
                max={40}
                step={1}
                onChange={setMaxRegions}
              />
              <NumberInput
                label="Min regions in itinerary"
                value={minRegions}
                min={1}
                max={20}
                step={1}
                onChange={setMinRegions}
              />
            </div>
            <div className="mt-3">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs text-text-secondary">Target score (stops early)</span>
                <span className="text-xs font-mono text-text-primary">{targetScore}/100</span>
              </div>
              <input
                type="range"
                min={50}
                max={100}
                step={1}
                value={targetScore}
                onChange={(e) => setTargetScore(Number(e.target.value))}
                className="w-full accent-rose-500"
              />
            </div>
          </div>

          {/* task4 — visual divider: constraints → advanced subsection */}
          <Separator className="bg-surface-3" />

          {/* 5.9 — Advanced optimizer parameters (task6: added randomSeed) */}
          <details className="group mt-1">
            <summary className="flex items-center gap-1.5 text-xs font-semibold text-text-tertiary uppercase tracking-wider cursor-pointer select-none list-none [&::-webkit-details-marker]:hidden">
              <Settings2 className="w-3.5 h-3.5 transition-transform group-open:rotate-90" />
              Advanced
            </summary>
            <div className="mt-3 pl-1 space-y-3">
              <DecimalParamSlider
                label="Initial temperature (SA)"
                value={initialTemp}
                min={0.01}
                max={0.2}
                step={0.005}
                onChange={setInitialTemp}
                show={algorithm === "sa"}
                format={(v) => v.toFixed(3)}
              />
              <DecimalParamSlider
                label="Cooling rate (SA)"
                value={coolingRate}
                min={0.95}
                max={0.999}
                step={0.001}
                onChange={setCoolingRate}
                show={algorithm === "sa"}
                format={(v) => v.toFixed(3)}
              />
              <ParamSlider
                label="Elitism (GA)"
                value={elitism}
                min={1}
                max={20}
                step={1}
                onChange={setElitism}
                show={algorithm === "ga"}
              />
              {/* task6 — Random seed for reproducible runs */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs text-text-secondary">Random seed (optional, for reproducible runs)</span>
                  <button
                    type="button"
                    onClick={() => setRandomSeed(null)}
                    className="text-[10px] text-text-muted hover:text-text-secondary underline"
                  >
                    clear
                  </button>
                </div>
                <input
                  type="number"
                  min={0}
                  value={randomSeed ?? ""}
                  onChange={(e) => setRandomSeed(e.target.value === "" ? null : Number(e.target.value))}
                  placeholder="e.g. 42 (leave blank for random)"
                  className="w-full px-2 py-1 text-xs font-mono border border-surface-3 rounded bg-surface-1 text-text-primary placeholder:text-text-muted"
                />
              </div>
              <p className="text-[10px] text-text-muted">
                Higher initial temperature lets SA explore more freely; cooling rate near 1 = slower cooldown (better quality, slower).
                Elitism keeps the top-N individuals between GA generations.
                Set a random seed to reproduce a previous optimization run.
              </p>
            </div>
          </details>

          {/* task4 — visual divider: advanced → operations subsection */}
          <Separator className="bg-surface-3" />

          {/* Operations */}
          <div>
            <div className="text-xs font-semibold text-text-tertiary uppercase tracking-wider mb-2">Operations</div>
            <div className="grid grid-cols-2 gap-1.5">
              {OPERATIONS.map((op) => (
                <label key={op.key} className="flex items-center gap-2 text-xs cursor-pointer p-1.5 rounded hover:bg-surface-1">
                  <input
                    type="checkbox"
                    checked={operations[op.key]}
                    onChange={(e) => setOperations({ ...operations, [op.key]: e.target.checked })}
                    className="accent-rose-500"
                  />
                  <span className="text-text-secondary">{op.label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* task4 — visual divider: parameters → run button chapter */}
        <Separator className="bg-surface-3" />

        {/* Run button */}
        <div className="flex items-center gap-3">
          {!isRunning ? (
            <Button onClick={handleRun} className="brand-gradient text-white border-0 flex-1 h-10" disabled={visits.length < 2}>
              <Play className="w-4 h-4 mr-2" /> Run Optimization
            </Button>
          ) : (
            <Button onClick={cancel} variant="destructive" className="flex-1 h-10">
              <Square className="w-4 h-4 mr-2" /> Cancel
            </Button>
          )}
        </div>

        {/* Progress */}
        {isRunning && (
          <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4" role="status" aria-live="polite">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-semibold text-text-primary">Optimizing…</span>
              <span className="text-sm font-mono text-rose-600">{Math.round(currentBest * 100)}/100</span>
            </div>
            <div className="h-2 bg-surface-2 rounded-full overflow-hidden">
              <div className="h-full brand-gradient transition-all" style={{ width: `${progress * 100}%` }} />
            </div>
            <div className="text-xs text-text-tertiary mt-1">{Math.round(progress * 100)}% complete</div>
          </div>
        )}

        {/* task4 — visual divider: run → results chapter.
            Only rendered when there are results, to avoid a dangling divider. */}
        {result && !isRunning && <Separator className="bg-surface-3" />}

        {/* Results */}
        {result && !isRunning && (
          <div className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-text-primary flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-violet-500" /> Results
              </h3>
              {hasMultipleVariants && (
                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setShowCompare((v) => !v)}>
                  <GitCompareArrows className="w-3.5 h-3.5 mr-1" /> {showCompare ? "Hide" : "Compare"} Variants
                </Button>
              )}
            </div>

            {noVariants ? (
              // 5.5 — empty state: optimizer returned no improving variants
              <div className="flex flex-col items-center text-center py-6 px-4">
                <SearchX className="w-8 h-8 text-text-muted mb-2" />
                <p className="text-sm text-text-secondary font-medium">
                  No improvements found — try a different algorithm or adjust parameters.
                </p>
                <p className="text-[11px] text-text-muted mt-1">
                  Current score: <span className="font-mono font-semibold text-text-primary">{originalDisplayValue}/100</span>
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-lg bg-surface-1 border border-surface-3">
                  <div className="text-[10px] uppercase tracking-wider text-text-tertiary font-semibold">Original</div>
                  {/* 5.4: show snapshotted original score, not the live one */}
                  <div className="text-2xl font-bold font-mono text-text-primary">{originalDisplayValue}</div>
                </div>
                <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900">
                  <div className="text-[10px] uppercase tracking-wider text-emerald-700 dark:text-emerald-300 font-semibold">Best found</div>
                  <div className="text-2xl font-bold font-mono text-emerald-700 dark:text-emerald-300">{Math.round(result.bestScore.total * 100)}</div>
                </div>
              </div>
            )}

            {/* task6 — Compare Variants table */}
            {showCompare && hasMultipleVariants && (
              <CompareVariantsTable result={result} originalScore={originalDisplayValue} />
            )}

            {result.topVariants.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-text-tertiary uppercase tracking-wider">Top Variants</div>
                {result.topVariants.map((variant, i) => (
                  <VariantCard key={i} index={i} variant={variant} originalScore={originalDisplayValue} onApply={() => applyVariant(variant)} />
                ))}
              </div>
            )}
            {/* Convergence chart — shows score improvement over iterations */}
            {result.history && result.history.length > 1 && (
              <div className="bg-surface-0 rounded-xl border border-surface-3 p-4">
                <div className="text-xs font-semibold text-text-tertiary uppercase tracking-wider mb-2">Convergence</div>
                <div className="h-[120px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={result.history.map((h: any) => ({ iter: h.iteration, score: Math.round(h.bestScore * 100) }))} margin={{ left: -20, right: 5, top: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--surface-3)" />
                      <XAxis dataKey="iter" tick={{ fontSize: 9, fill: "var(--text-tertiary)" }} />
                      <YAxis tick={{ fontSize: 9, fill: "var(--text-tertiary)" }} domain={["dataMin", "dataMax"]} />
                      <Tooltip contentStyle={{ background: "var(--surface-0)", border: "1px solid var(--surface-3)", borderRadius: 8 }} formatter={(v: number) => [`${v}/100`, "Best"]} />
                      <Line type="monotone" dataKey="score" stroke="#e11d48" strokeWidth={2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
            <Button variant="outline" size="sm" onClick={handleReset} className="w-full">
              Clear Results
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

// ───────────────────────────────────────────────────────────────────────────
// task6 — Variant card with structured change details + score delta breakdown
// ───────────────────────────────────────────────────────────────────────────

function VariantCard({ index, variant, originalScore, onApply }: {
  index: number;
  variant: Variant;
  originalScore: number;
  onApply: () => void;
}) {
  const variantScore = Math.round(variant.score * 100);
  const delta = variantScore - originalScore;
  const hasDetails = variant.changeDetails && variant.changeDetails.length > 0;

  return (
    <div className="p-3 rounded-lg border border-surface-3 bg-surface-1">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Badge className="brand-gradient text-white border-0">#{index + 1}</Badge>
          <span className="font-mono font-bold text-text-primary">{variantScore}/100</span>
          {delta !== 0 && (
            <span className={cn("text-[10px] font-mono px-1.5 py-0.5 rounded", delta > 0 ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" : "bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300")}>
              {delta > 0 ? "+" : ""}{delta}
            </span>
          )}
          {variant.blockCount !== undefined && variant.blockCount > 0 && (
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300" title="Remaining BLOCK violations">
              {variant.blockCount} BLOCK
            </span>
          )}
        </div>
        <Button size="sm" className="h-7 text-xs brand-gradient text-white border-0" onClick={onApply}>
          <Check className="w-3 h-3 mr-1" /> Apply
        </Button>
      </div>
      <div className="text-xs text-text-secondary mb-1">{variant.description}</div>

      {/* task6 — score delta breakdown by sub-score */}
      {variant.subScores && (
        <SubScoreBreakdown subScores={variant.subScores} originalScore={originalScore} />
      )}

      {/* task6 — structured change details, grouped by type */}
      {hasDetails && (
        <ChangeDetailsList details={variant.changeDetails!} />
      )}

      {/* Fallback to plain changes if no structured details */}
      {!hasDetails && variant.changes.length > 0 && (
        <ul className="text-[11px] text-text-tertiary space-y-0.5 ml-3 list-disc">
          {variant.changes.slice(0, 5).map((c, j) => <li key={j}>{c}</li>)}
        </ul>
      )}
    </div>
  );
}

/** task6 — render structured change details grouped by type, with icons. */
function ChangeDetailsList({ details }: { details: ChangeDetail[] }) {
  // Group by type, preserving CHANGE_GROUP_ORDER.
  const grouped = new Map<ChangeDetail["type"], ChangeDetail[]>();
  for (const d of details) {
    const arr = grouped.get(d.type) ?? [];
    arr.push(d);
    grouped.set(d.type, arr);
  }

  return (
    <div className="mt-2 space-y-1.5">
      {CHANGE_GROUP_ORDER.map(({ type, label }) => {
        const items = grouped.get(type);
        if (!items || items.length === 0) return null;
        return (
          <div key={type} className="text-[11px]">
            <span className="text-text-tertiary font-semibold">{label}</span>
            <ul className="ml-3 space-y-0.5">
              {items.map((d, j) => (
                <li key={j} className="text-text-secondary flex items-start gap-1.5">
                  <span className="shrink-0">{d.icon}</span>
                  <span>
                    {d.text}
                    {d.scoreDelta && (
                      <span className="ml-1.5 text-[10px] font-mono text-text-muted">
                        ({formatScoreDeltaInline(d.scoreDelta)})
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

/** Compact "+5 W, −2 T, Net +3" format for inline display. */
function formatScoreDeltaInline(delta: Partial<ScoringWeights>): string {
  const labels: Array<{ key: keyof ScoringWeights; short: string }> = [
    { key: "weather", short: "W" },
    { key: "transport", short: "T" },
    { key: "cost", short: "C" },
    { key: "social", short: "S" },
    { key: "activity", short: "A" },
    { key: "diversity", short: "D" },
    { key: "risk", short: "R" },
    { key: "festival", short: "F" },
    { key: "visa", short: "V" },
  ];
  const parts: string[] = [];
  let net = 0;
  for (const { key, short } of labels) {
    const v = delta[key];
    if (v === undefined) continue;
    if (Math.abs(v) < 1e-4) continue;
    const pts = Math.round(v * 100);
    net += pts;
    parts.push(`${pts >= 0 ? "+" : ""}${pts} ${short}`);
  }
  if (parts.length === 0) return "Net ±0";
  return `${parts.join(", ")}, Net ${net >= 0 ? "+" : ""}${net}`;
}

/** task6 — sub-score breakdown: small bar chart showing each sub-score for the variant
 *  vs the original. Highlights which sub-scores improved/decreased. */
function SubScoreBreakdown({ subScores, originalScore }: { subScores: ScoringWeights; originalScore: number }) {
  // We don't have the original sub-scores here (only the total), so we show
  // the variant's sub-scores as a horizontal mini-bar grid. Each sub-score is
  // a 0..1 value; we render it as a percentage bar.
  const labels: Array<{ key: keyof ScoringWeights; label: string }> = [
    { key: "weather", label: "Weather" },
    { key: "transport", label: "Transport" },
    { key: "cost", label: "Cost" },
    { key: "social", label: "Social" },
    { key: "activity", label: "Activity" },
    { key: "diversity", label: "Diversity" },
    { key: "risk", label: "Risk" },
    { key: "festival", label: "Festival" },
    { key: "visa", label: "Visa" },
  ];
  return (
    <div className="mt-1.5 grid grid-cols-3 gap-x-2 gap-y-0.5">
      {labels.map(({ key, label }) => {
        const v = subScores[key];
        const pct = Math.round(v * 100);
        const isGood = pct >= originalScore;
        return (
          <div key={key} className="flex items-center gap-1 text-[10px]">
            <span className="text-text-muted w-12 shrink-0">{label}</span>
            <div className="flex-1 h-1.5 bg-surface-2 rounded-full overflow-hidden">
              <div
                className={cn("h-full rounded-full", isGood ? "bg-emerald-500" : "bg-amber-500")}
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="font-mono text-text-secondary w-7 text-right">{pct}</span>
          </div>
        );
      })}
    </div>
  );
}

// ───────────────────────────────────────────────────────────────────────────
// task6 — Compare Variants table
// ───────────────────────────────────────────────────────────────────────────

type CompareRow = {
  label: string;
  /** Returns the value for a given variant (or undefined if N/A). */
  getValue: (v: Variant) => number | undefined;
  /** 'higher' = higher is better (green); 'lower' = lower is better (red). */
  direction: "higher" | "lower";
  /** Format the value for display (default: round to integer). */
  format?: (v: number) => string;
};

const COMPARE_ROWS: CompareRow[] = [
  { label: "Total score", getValue: (v) => v.score * 100, direction: "higher", format: (v) => `${Math.round(v)}` },
  { label: "Weather", getValue: (v) => v.subScores?.weather !== undefined ? v.subScores.weather * 100 : undefined, direction: "higher" },
  { label: "Transport", getValue: (v) => v.subScores?.transport !== undefined ? v.subScores.transport * 100 : undefined, direction: "higher" },
  { label: "Cost", getValue: (v) => v.subScores?.cost !== undefined ? v.subScores.cost * 100 : undefined, direction: "higher" },
  { label: "Social", getValue: (v) => v.subScores?.social !== undefined ? v.subScores.social * 100 : undefined, direction: "higher" },
  { label: "Activity", getValue: (v) => v.subScores?.activity !== undefined ? v.subScores.activity * 100 : undefined, direction: "higher" },
  { label: "Diversity", getValue: (v) => v.subScores?.diversity !== undefined ? v.subScores.diversity * 100 : undefined, direction: "higher" },
  { label: "Risk", getValue: (v) => v.subScores?.risk !== undefined ? v.subScores.risk * 100 : undefined, direction: "higher" },
  { label: "Festival", getValue: (v) => v.subScores?.festival !== undefined ? v.subScores.festival * 100 : undefined, direction: "higher" },
  { label: "Visa", getValue: (v) => v.subScores?.visa !== undefined ? v.subScores.visa * 100 : undefined, direction: "higher" },
  { label: "Total days", getValue: (v) => sumDays(v), direction: "lower" },
  { label: "Total cost", getValue: (v) => v.auxiliary?.total_estimated_cost_usd, direction: "lower", format: (v) => `$${Math.round(v)}` },
  { label: "BLOCK count", getValue: (v) => v.blockCount ?? 0, direction: "lower" },
];

function sumDays(v: Variant): number {
  return v.visits.reduce((s, vis) => s + vis.duration_days, 0);
}

function CompareVariantsTable({ result, originalScore }: { result: OptimizationResult; originalScore: number }) {
  const variants = result.topVariants.slice(0, 4);
  // Compose a "Current" pseudo-variant from the bestScore (so the table can
  // show the original/baseline column too). We don't have the original
  // auxiliary/subScores here, so we synthesize from bestScore where possible
  // and leave others undefined.
  const currentPseudo: Variant = {
    visits: [],
    score: originalScore / 100,
    description: "Current",
    changes: [],
    subScores: {
      weather: result.bestScore.weather,
      transport: result.bestScore.transport,
      cost: result.bestScore.cost,
      social: result.bestScore.social,
      activity: result.bestScore.activity,
      diversity: result.bestScore.diversity,
      risk: result.bestScore.risk,
      festival: result.bestScore.festival,
      visa: result.bestScore.visa,
    },
    auxiliary: result.bestScore.auxiliary,
    blockCount: result.bestScore.blockViolations.length,
  };
  const cols = [currentPseudo, ...variants];

  return (
    <div className="mt-2 rounded-lg border border-surface-3 bg-surface-1 overflow-x-auto">
      <table className="w-full text-[11px]">
        <thead>
          <tr className="border-b border-surface-3 bg-surface-2">
            <th className="text-left p-2 font-semibold text-text-tertiary">Metric</th>
            {cols.map((c, i) => (
              <th key={i} className="text-right p-2 font-semibold text-text-secondary">
                {i === 0 ? "Current" : `Variant ${i}`}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {COMPARE_ROWS.map((row) => {
            // Find best value across all columns (including Current).
            const values = cols.map((c) => row.getValue(c));
            const numericVals = values.filter((v): v is number => v !== undefined);
            if (numericVals.length === 0) return null;
            const best = row.direction === "higher" ? Math.max(...numericVals) : Math.min(...numericVals);
            return (
              <tr key={row.label} className="border-b border-surface-3 last:border-0">
                <td className="p-2 text-text-secondary font-medium">{row.label}</td>
                {values.map((v, i) => {
                  if (v === undefined) return <td key={i} className="text-right p-2 text-text-muted">—</td>;
                  const formatted = row.format ? row.format(v) : String(Math.round(v));
                  const isBest = v === best;
                  const cellCls = isBest
                    ? row.direction === "higher"
                      ? "text-emerald-700 dark:text-emerald-300 font-bold bg-emerald-50 dark:bg-emerald-950/30"
                      : "text-emerald-700 dark:text-emerald-300 font-bold bg-emerald-50 dark:bg-emerald-950/30"
                    : "text-text-secondary";
                  return (
                    <td key={i} className={cn("text-right p-2 font-mono", cellCls)}>
                      {formatted}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ───────────────────────────────────────────────────────────────────────────
// Reusable form controls
// ───────────────────────────────────────────────────────────────────────────

function ParamSlider({ label, value, min, max, step, onChange, show = true, suffix }: {
  label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; show?: boolean; suffix?: string;
}) {
  if (!show) return null;
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="text-xs text-text-secondary">{label}</span>
        <span className="text-xs font-mono text-text-primary">{value}{suffix}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-rose-500" />
    </div>
  );
}

// 5.9 — Decimal-valued slider for advanced SA params (initialTemp / coolingRate)
function DecimalParamSlider({ label, value, min, max, step, onChange, show = true, format }: {
  label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; show?: boolean; format?: (v: number) => string;
}) {
  if (!show) return null;
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="text-xs text-text-secondary">{label}</span>
        <span className="text-xs font-mono text-text-primary">{format ? format(value) : value}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-rose-500"
      />
    </div>
  );
}

// task6 — reusable checkbox row with optional hint
function CheckboxRow({ label, checked, onChange, hint }: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  hint?: string;
}) {
  return (
    <label className="flex items-start gap-2 text-xs cursor-pointer p-1.5 rounded hover:bg-surface-1">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="accent-rose-500 mt-0.5"
      />
      <span className="flex-1">
        <span className="text-text-secondary">{label}</span>
        {hint && <span className="block text-[10px] text-text-muted">{hint}</span>}
      </span>
    </label>
  );
}

// task6 — reusable number input
function NumberInput({ label, value, min, max, step, onChange }: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="text-xs text-text-secondary mb-1">{label}</div>
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (!Number.isNaN(n)) onChange(n);
        }}
        className="w-full px-2 py-1 text-xs font-mono border border-surface-3 rounded bg-surface-1 text-text-primary"
      />
    </div>
  );
}
