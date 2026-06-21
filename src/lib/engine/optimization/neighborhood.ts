import type {
  RegionVisit,
  DataBundle,
  ScoreResult,
  RegionId,
  ChangeDetail,
  ScoringWeights,
} from "@/types";
import { v4 as uuidv4 } from "uuid";
import { addDaysISO } from "@/lib/utils/date";

// ───────────────────────────────────────────────────────────────────────────
// Neighborhood Operations
// 8 operations used by Greedy / SA / GA optimizers.
// ───────────────────────────────────────────────────────────────────────────

/** Default per-BLOCK-violation penalty applied by effectiveScore.
 *  Kept at 0.15 to preserve the contract tested in
 *  tests/engine/optimizer.test.ts ("effectiveScore — block penalty"). */
export const DEFAULT_BLOCK_PENALTY = 0.15;

/** Use the hypothetical total even when blocked, with a penalty for BLOCKs.
 *  task6: the penalty per violation is now configurable (default 0.15). */
export function effectiveScore(
  score: ScoreResult,
  blockPenalty: number = DEFAULT_BLOCK_PENALTY,
): number {
  return score.total - score.blockViolations.length * blockPenalty;
}

export interface NeighborResult {
  visits: RegionVisit[];
  description: string;
}

const ALL_OPERATIONS = [
  "swap",
  "random_swap",
  "shift",
  "duration",
  "remove",
  "insert_acclim",
  "insert_wishlist",
  "replace",
] as const;

/** v5.0 — filter out hidden regions from candidate lists. */
function filterHidden<T extends { region_id: RegionId }>(regions: T[], hidden?: Set<RegionId>): T[] {
  if (!hidden || hidden.size === 0) return regions;
  return regions.filter((r) => !hidden.has(r.region_id));
}

export type OperationKey = (typeof ALL_OPERATIONS)[number];

/** Generate neighbor candidates for a given operation at index i.
 *  v5.0: accepts an optional `hiddenRegions` set to exclude hidden regions
 *  from insert/replace operations. */
export function generateNeighbor(
  visits: RegionVisit[],
  data: DataBundle,
  op: string,
  i: number,
  tripStartDate: string,
  hiddenRegions?: Set<RegionId>,
): NeighborResult[] {
  if (visits.length === 0) return [];
  const out: NeighborResult[] = [];

  switch (op) {
    case "swap": {
      // Adjacent swap
      if (i < visits.length - 1) {
        const candidate = [...visits];
        [candidate[i], candidate[i + 1]] = [candidate[i + 1], candidate[i]];
        out.push({
          visits: candidate,
          description: `Swapped ${visits[i].region_id} ↔ ${visits[i + 1].region_id}`,
        });
      }
      break;
    }
    case "random_swap": {
      // Swap with any other visit
      const j = Math.floor(Math.random() * visits.length);
      if (j !== i) {
        const candidate = [...visits];
        [candidate[i], candidate[j]] = [candidate[j], candidate[i]];
        out.push({
          visits: candidate,
          description: `Swapped ${visits[i].region_id} ↔ ${visits[j].region_id}`,
        });
      }
      break;
    }
    case "shift": {
      // Adjust gap_days_before by ±7 days
      for (const adj of [-7, 7]) {
        const candidate = visits.map((v, idx) =>
          idx === i ? { ...v, gap_days_before: Math.max(0, v.gap_days_before + adj) } : v,
        );
        out.push({
          visits: candidate,
          description: `Shifted ${visits[i].region_id} by ${adj}d`,
        });
      }
      break;
    }
    case "duration": {
      // Adjust duration by ±3 days
      for (const adj of [-3, 3]) {
        const candidate = visits.map((v, idx) =>
          idx === i
            ? { ...v, duration_days: Math.max(2, v.duration_days + adj) }
            : v,
        );
        out.push({
          visits: candidate,
          description: `Adjusted ${visits[i].region_id} duration ${adj > 0 ? "+" : ""}${adj}d`,
        });
      }
      break;
    }
    case "remove": {
      if (visits.length > 3) {
        const candidate = visits.filter((_, idx) => idx !== i);
        out.push({
          visits: candidate,
          description: `Removed ${visits[i].region_id}`,
        });
      }
      break;
    }
    case "insert_acclim": {
      // Insert an acclimatization stop (a high-altitude region) before visit i
      const current = data.regions[visits[i].region_id];
      if (current && current.requires_acclimatization) {
        // Find a mid-elevation region in the same country to insert before
        const acclimCandidates = filterHidden(
          Object.values(data.regions).filter(
            (r) =>
              r.country_code === current.country_code &&
              r.max_elevation_m >= 1500 &&
              r.max_elevation_m < 3000 &&
              r.region_id !== current.region_id,
          ),
          hiddenRegions,
        );
        if (acclimCandidates.length > 0) {
          const acclim = acclimCandidates[Math.floor(Math.random() * acclimCandidates.length)]; // P2-14: random pick
          const newVisit: RegionVisit = {
            visit_id: uuidv4(),
            region_id: acclim.region_id,
            start_date: "",
            end_date: "",
            duration_days: 4,
            gap_days_before: 0,
            is_transit: false,
            is_manual_override: false,
          };
          const candidate = [...visits];
          candidate.splice(i, 0, newVisit);
          out.push({
            visits: candidate,
            description: `Inserted acclimatization stop ${acclim.region_id} (4d) before ${current.region_id}`,
          });
        }
      }
      break;
    }
    case "insert_wishlist": {
      // Insert a random region not yet in the itinerary, adjacent geographically
      const current = data.regions[visits[i].region_id];
      if (current) {
        const inItinerary = new Set(visits.map((v) => v.region_id));
        const neighbors = filterHidden(
          Object.values(data.regions).filter((r) => !inItinerary.has(r.region_id)),
          hiddenRegions,
        )
          .map((r) => ({
            r,
            dist: Math.hypot(r.lat - current.lat, r.lng - current.lng),
          }))
          .sort((a, b) => a.dist - b.dist)
          .slice(0, 3);
        if (neighbors.length > 0) {
          const pick = neighbors[Math.floor(Math.random() * neighbors.length)].r;
          const newVisit: RegionVisit = {
            visit_id: uuidv4(),
            region_id: pick.region_id,
            start_date: "",
            end_date: "",
            duration_days: 7,
            gap_days_before: 0,
            is_transit: false,
            is_manual_override: false,
          };
          const candidate = [...visits];
          candidate.splice(i + 1, 0, newVisit);
          out.push({
            visits: candidate,
            description: `Inserted ${pick.region_id} (7d) after ${current.region_id}`,
          });
        }
      }
      break;
    }
    case "replace": {
      // Replace visit i with a geographic neighbor in the same country
      const current = data.regions[visits[i].region_id];
      if (current) {
        const replacements = filterHidden(
          Object.values(data.regions).filter(
            (r) =>
              r.country_code === current.country_code &&
              r.region_id !== current.region_id &&
              !visits.some((v) => v.region_id === r.region_id),
          ),
          hiddenRegions,
        );
        if (replacements.length > 0) {
          const rep = replacements[Math.floor(Math.random() * replacements.length)];
          const candidate = visits.map((v, idx) =>
            idx === i ? { ...v, region_id: rep.region_id } : v,
          );
          out.push({
            visits: candidate,
            description: `Replaced ${current.region_id} with ${rep.region_id}`,
          });
        }
      }
      break;
    }
  }

  return out;
}

/** Generate a random neighbor using a random operation.
 *  v5.0: accepts an optional `hiddenRegions` set. */
export function generateRandomNeighbor(
  visits: RegionVisit[],
  data: DataBundle,
  allowedOps: string[] = [...ALL_OPERATIONS],
  hiddenRegions?: Set<RegionId>,
): NeighborResult {
  if (visits.length === 0) return { visits, description: "noop" };
  const op = allowedOps[Math.floor(Math.random() * allowedOps.length)];
  const i = Math.floor(Math.random() * visits.length);
  const results = generateNeighbor(visits, data, op, i, "", hiddenRegions);
  if (results.length === 0) return { visits, description: "noop" };
  return results[Math.floor(Math.random() * results.length)];
}

// ───────────────────────────────────────────────────────────────────────────
// task6 — structured change descriptions
// ───────────────────────────────────────────────────────────────────────────

/** Format a visit snapshot as "REGION_ID (Nd, $CCC)" — used in change text.
 *  Cost is omitted when undefined. */
function fmtVisit(regionId: RegionId, days: number, costUsd?: number): string {
  if (costUsd === undefined) return `${regionId} (${days}d)`;
  return `${regionId} (${days}d, $${Math.round(costUsd)})`;
}

/** Estimate per-region cost (dorm + food + activities + local transport) for
 *  a single visit, using the mid-point of each [min,max] range. Returns
 *  undefined when the region lacks a cost record. */
export function estimateVisitCost(
  visit: RegionVisit,
  data: DataBundle,
): number | undefined {
  const cost = data.costs[visit.region_id];
  if (!cost) return undefined;
  const dorm = (cost.dorm_usd[0] + cost.dorm_usd[1]) / 2;
  const food = (cost.food_usd[0] + cost.food_usd[1]) / 2;
  const local = (cost.local_transport_usd[0] + cost.local_transport_usd[1]) / 2;
  const act = (cost.activities_usd[0] + cost.activities_usd[1]) / 2;
  return (dorm + food + local + act) * visit.duration_days;
}

/** Compute the sub-score delta between two ScoreResults, keyed by ScoringWeights.
 *  Each value is `after - before` (in 0..1 space, so a +0.05 means +5 points). */
export function computeSubScoreDelta(
  before: ScoreResult,
  after: ScoreResult,
): Partial<ScoringWeights> {
  return {
    weather: after.weather - before.weather,
    transport: after.transport - before.transport,
    cost: after.cost - before.cost,
    social: after.social - before.social,
    activity: after.activity - before.activity,
    diversity: after.diversity - before.diversity,
    risk: after.risk - before.risk,
    festival: after.festival - before.festival,
    visa: after.visa - before.visa,
  };
}

/** Format a sub-score delta as "+W weather, −T transport, Net ±X". */
export function formatScoreDelta(delta: Partial<ScoringWeights>): string {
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
  const parts: string[] = [];
  let net = 0;
  for (const { key, label } of labels) {
    const v = delta[key];
    if (v === undefined) continue;
    if (Math.abs(v) < 1e-4) continue;
    const pts = Math.round(v * 100);
    net += pts;
    parts.push(`${label} ${pts >= 0 ? "+" : ""}${pts}`);
  }
  if (parts.length === 0) return "Net ±0";
  return `${parts.join(", ")}, Net ${net >= 0 ? "+" : ""}${net}`;
}

/** Original describeChange: returns plain-text lines for backward compat. */
export function describeChange(before: RegionVisit[], after: RegionVisit[]): string[] {
  const changes: string[] = [];
  if (before.length !== after.length) {
    changes.push(
      `Visit count changed from ${before.length} to ${after.length}`,
    );
  }
  for (let i = 0; i < Math.max(before.length, after.length); i++) {
    const b = before[i];
    const a = after[i];
    if (!b && a) changes.push(`Added ${a.region_id}`);
    else if (b && !a) changes.push(`Removed ${b.region_id}`);
    else if (b && a && b.region_id !== a.region_id)
      changes.push(`Position ${i + 1}: ${b.region_id} → ${a.region_id}`);
    else if (b && a && b.duration_days !== a.duration_days)
      changes.push(`${a.region_id} duration: ${b.duration_days}d → ${a.duration_days}d`);
  }
  return changes;
}

/** task6 — detailed structured change description.
 *
 *  Produces a list of ChangeDetail records grouped (in order) by:
 *    1. Added regions        (icon ➕)
 *    2. Removed regions      (icon ➖)
 *    3. Reordered visits     (icon 🔄)
 *    4. Duration changes     (icon ⏱️)
 *    5. Timing shifts        (icon 📅)
 *    6. Resolved constraints (icon ✅)
 *
 *  - Each change shows before → after with duration + estimated cost.
 *  - `scoreDelta` carries the per-sub-score deltas attributable to the change
 *    (passed in from the caller, computed via computeSubScoreDelta on the
 *    whole itinerary — assigned to the first non-trivial change so the UI has
 *    something to show without per-visit re-scoring).
 *  - `resolvedConstraints` lists BLOCK violations present in `beforeScore`
 *    but absent in `afterScore`, surfaced as ✅ entries.
 */
export function describeChangeDetailed(
  before: RegionVisit[],
  after: RegionVisit[],
  data: DataBundle,
  beforeScore?: ScoreResult,
  afterScore?: ScoreResult,
  scoreDelta?: Partial<ScoringWeights>,
): ChangeDetail[] {
  const details: ChangeDetail[] = [];

  // ── Build a position-aware diff ──────────────────────────────────────────
  // We align the two visit arrays by region_id, then walk through them.
  const maxLen = Math.max(before.length, after.length);
  const beforeIds = before.map((v) => v.region_id);
  const afterIds = after.map((v) => v.region_id);

  // 1. Added: regions in `after` not present in `before`.
  for (let i = 0; i < after.length; i++) {
    const a = after[i];
    if (!beforeIds.includes(a.region_id)) {
      const cost = estimateVisitCost(a, data);
      details.push({
        type: "added",
        icon: "➕",
        position: i + 1,
        after: { region_id: a.region_id, days: a.duration_days, cost_usd: cost },
        text: `Added ${fmtVisit(a.region_id, a.duration_days, cost)} at position ${i + 1}`,
        scoreDelta,
      });
    }
  }

  // 2. Removed: regions in `before` not present in `after`.
  for (let i = 0; i < before.length; i++) {
    const b = before[i];
    if (!afterIds.includes(b.region_id)) {
      const cost = estimateVisitCost(b, data);
      details.push({
        type: "removed",
        icon: "➖",
        position: i + 1,
        before: { region_id: b.region_id, days: b.duration_days, cost_usd: cost },
        text: `Removed ${fmtVisit(b.region_id, b.duration_days, cost)} (was at position ${i + 1})`,
      });
    }
  }

  // 3 & 4 & 5: walk aligned positions.
  let firstScoredAttached = false;
  for (let i = 0; i < maxLen; i++) {
    const b = before[i];
    const a = after[i];
    if (!b && !a) continue;

    // Reorder: same set of regions but in different positions at this slot.
    if (b && a && b.region_id !== a.region_id) {
      // This is only a true reorder if both regions still exist in the other
      // array (i.e. neither was added/removed, just moved).
      const bStillInAfter = afterIds.includes(b.region_id);
      const aStillInBefore = beforeIds.includes(a.region_id);
      if (bStillInAfter && aStillInBefore) {
        const bCost = estimateVisitCost(b, data);
        const aCost = estimateVisitCost(a, data);
        const detail: ChangeDetail = {
          type: "reordered",
          icon: "🔄",
          position: i + 1,
          before: { region_id: b.region_id, days: b.duration_days, cost_usd: bCost },
          after: { region_id: a.region_id, days: a.duration_days, cost_usd: aCost },
          text: `Position ${i + 1}: ${fmtVisit(b.region_id, b.duration_days, bCost)} → ${fmtVisit(a.region_id, a.duration_days, aCost)}`,
        };
        if (!firstScoredAttached && scoreDelta) {
          detail.scoreDelta = scoreDelta;
          firstScoredAttached = true;
        }
        details.push(detail);
      }
    }

    // Duration change: same region, different duration.
    if (b && a && b.region_id === a.region_id && b.duration_days !== a.duration_days) {
      const bCost = estimateVisitCost(b, data);
      const aCost = estimateVisitCost(a, data);
      const detail: ChangeDetail = {
        type: "duration",
        icon: "⏱️",
        position: i + 1,
        before: { region_id: b.region_id, days: b.duration_days, cost_usd: bCost },
        after: { region_id: a.region_id, days: a.duration_days, cost_usd: aCost },
        text: `${a.region_id} duration: ${b.duration_days}d → ${a.duration_days}d${bCost !== undefined && aCost !== undefined ? ` ($${Math.round(bCost)} → $${Math.round(aCost)})` : ""}`,
      };
      if (!firstScoredAttached && scoreDelta) {
        detail.scoreDelta = scoreDelta;
        firstScoredAttached = true;
      }
      details.push(detail);
    }

    // Timing shift: same region, same duration, different gap_days_before.
    if (b && a && b.region_id === a.region_id && b.duration_days === a.duration_days && b.gap_days_before !== a.gap_days_before) {
      const diff = a.gap_days_before - b.gap_days_before;
      const detail: ChangeDetail = {
        type: "timing",
        icon: "📅",
        position: i + 1,
        text: `${a.region_id} timing: gap ${b.gap_days_before}d → ${a.gap_days_before}d (${diff >= 0 ? "+" : ""}${diff}d)`,
      };
      if (!firstScoredAttached && scoreDelta) {
        detail.scoreDelta = scoreDelta;
        firstScoredAttached = true;
      }
      details.push(detail);
    }
  }

  // 6. Resolved constraints: BLOCK violations in `before` but not `after`.
  if (beforeScore && afterScore) {
    const beforeIdsSet = new Set(beforeScore.blockViolations.map((v) => v.constraint_id));
    const afterIdsSet = new Set(afterScore.blockViolations.map((v) => v.constraint_id));
    for (const id of beforeIdsSet) {
      if (!afterIdsSet.has(id)) {
        const beforeViolation = beforeScore.blockViolations.find((v) => v.constraint_id === id);
        details.push({
          type: "constraint_resolved",
          icon: "✅",
          constraintId: id,
          text: `Resolved ${id}: ${beforeViolation?.message ?? "constraint violation"}`,
        });
      }
    }
  }

  return details;
}

/** task6 — preference penalty applied on top of effectiveScore.
 *  - preferShorterRoutes: penalize total transport_days.
 *  - preferCheaperRoutes: penalize total transport_cost_usd (per $100).
 *  - avoidNightJourneys: penalize legs where is_night_journey.
 *  Returns a value in score space (negative = penalty). */
export function preferencePenalty(
  score: ScoreResult,
  data: DataBundle,
  visits: RegionVisit[],
  opts: {
    preferShorterRoutes?: boolean;
    preferCheaperRoutes?: boolean;
    avoidNightJourneys?: boolean;
  },
): number {
  if (!opts.preferShorterRoutes && !opts.preferCheaperRoutes && !opts.avoidNightJourneys) {
    return 0;
  }
  let penalty = 0;
  if (opts.preferShorterRoutes) {
    // Each transport day costs ~0.005 score points.
    penalty += score.auxiliary.transport_days * 0.005;
  }
  if (opts.preferCheaperRoutes) {
    // Each $100 of transport cost = 0.01 score points.
    penalty += (score.auxiliary.transport_cost_usd / 100) * 0.01;
  }
  if (opts.avoidNightJourneys) {
    let nightLegs = 0;
    for (let i = 0; i < visits.length - 1; i++) {
      const route = data.transport.find(
        (r) => r.from_region === visits[i].region_id && r.to_region === visits[i + 1].region_id,
      );
      if (route?.is_night_journey) nightLegs++;
    }
    penalty += nightLegs * 0.02;
  }
  return -penalty;
}

/** task6 — combined effective score with block penalty + preference penalty. */
export function effectiveScoreWithPrefs(
  score: ScoreResult,
  data: DataBundle,
  visits: RegionVisit[],
  opts: {
    blockPenalty?: number;
    preferShorterRoutes?: boolean;
    preferCheaperRoutes?: boolean;
    avoidNightJourneys?: boolean;
  },
): number {
  const base = effectiveScore(score, opts.blockPenalty ?? DEFAULT_BLOCK_PENALTY);
  return base + preferencePenalty(score, data, visits, opts);
}

/** task6 — region count guard. Returns true if the visit count is within
 *  [minRegions, maxRegions]. */
export function withinRegionBounds(
  visits: RegionVisit[],
  minRegions = 2,
  maxRegions = 12,
): boolean {
  return visits.length >= minRegions && visits.length <= maxRegions;
}

/** task6 — seedable RNG (mulberry32) so SA / GA runs are reproducible when
 *  the user provides a randomSeed. When `seed` is undefined, returns Math.random. */
export function makeRng(seed?: number): () => number {
  if (seed === undefined) return Math.random;
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Re-export addDaysISO for callers that rebuild dates inside the optimizer. */
export { addDaysISO };
