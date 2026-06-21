/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * Generate transport costs for ALL directed region pairs.
 *
 * Reads the existing manually-researched TRANSPORT_COSTS (105 pairs) and
 * REGION_LIST (41 regions) from src/lib/data, then estimates a realistic
 * transport cost/duration for every missing A→B direction based on:
 *
 *  1. Geographic distance (haversine, km).
 *  2. Same-country → ground transport (bus/train), $0.50–$1.50 per 100km.
 *  3. Cross-border land (TH↔LA, TH↔KH, VN↔KH, VN↔CN, IN↔NP, GE↔KG, …)
 *     → $1–$3 per 100km + border time.
 *  4. Flight required for distant pairs or island nations (JP, PH, ID, TW, LK).
 *  5. Duration: ground ~50–60 km/h, flight ~500 km/h + 3h airport time. ≤48h.
 *  6. Directional difference A→B vs B→A: ±5% deterministic variation.
 *
 * Score is auto-computed: score = 1 - clamp(cost/500,0,1)*0.7 - clamp(dur/48,0,1)*0.3
 *
 * Run with:  bun run scripts/generate-transport-costs.ts
 */

import * as fs from "node:fs";
import * as path from "node:path";
import type { TransportCost, TravelRegion } from "../src/types";

// Pull the live data (must be a runtime require so the file is read fresh).
const { REGION_LIST } = require("../src/lib/data/regions") as {
  REGION_LIST: TravelRegion[];
};
const { TRANSPORT_COSTS } = require("../src/lib/data/transportCosts") as {
  TRANSPORT_COSTS: TransportCost[];
};

// ── Geometry ────────────────────────────────────────────────────────────────
function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371; // km
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function clamp(x: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, x));
}

function round2(x: number): number {
  return Math.round(x * 100) / 100;
}

// ── Adjacency & classification ──────────────────────────────────────────────
// Pairs of country codes that share a usable land border for backpackers.
// GE↔KG: long overland route via Caspian ferry + Kazakhstan — treat as land.
const LAND_BORDERS: Set<string> = new Set([
  "TH-LA", "LA-TH",
  "TH-KH", "KH-TH",
  // (TH-MN removed — Thailand and Mongolia do not share a land border.)
  "VN-CN", "CN-VN",
  "VN-KH", "KH-VN",
  "VN-LA", "LA-VN",
  "IN-NP", "NP-IN",
  "IN-CN", "CN-IN",
  "CN-NP", "NP-CN",
  "CN-MN", "MN-CN",
  "CN-KG", "KG-CN",
  "GE-KG", "KG-GE",
  "LA-CN", "CN-LA", // Laos–Yunnan border (Boten/Mohan crossing)
]);

function isLandBorder(a: string, b: string): boolean {
  return LAND_BORDERS.has(`${a}-${b}`);
}

// Island / effectively-island countries where flights are the only realistic
// international option. (MN is landlocked but isolated by Russia/China — flights
// only for our region set.)
const ISLAND_COUNTRIES = new Set(["JP", "PH", "ID", "TW", "LK", "MN"]);

// Major hub airports — flights from/to these tend to be cheaper.
// Updated for the v7 region set (old IDs JP-T/IN-HP/PH-C/etc. no longer exist).
const HUB_REGIONS = new Set([
  "TH-C", "TH-N",      // Bangkok, Chiang Mai
  "JP-HC", "JP-HK",   // Tokyo, Sapporo
  "IN-NP", "IN-SI",   // Delhi, South India (Mumbai/Bangalore)
  "VN-NP", "VN-C",    // Hanoi, Da Nang
  "CN-SC", "CN-NB",   // Chengdu, Beijing
  "TW-N",            // Taipei
  "PH-LZ",           // Manila (Luzon)
  "ID-BL",           // Bali/Jakarta corridor
  "NP-HC",           // Kathmandu
  "LK-SW",           // Colombo
  "GE-TC",           // Tbilisi
  "KG-NC",           // Bishkek
]);

interface Estimate {
  cost: number;
  duration: number;
  notes: string;
}

// ── Cost estimation ─────────────────────────────────────────────────────────
function estimateSameCountry(a: TravelRegion, b: TravelRegion, dist: number): Estimate {
  const isIsland = ISLAND_COUNTRIES.has(a.country_code);

  // Same country — different islands → ferry for short, flight for long.
  if (isIsland && dist > 0) {
    if (dist < 400) {
      const cost = clamp(15 + dist * 0.04, 8, 60);
      const duration = clamp(dist / 35 + 2, 2, 18); // ferries are slow
      return {
        cost: round2(cost),
        duration: round2(clamp(duration, 2, 18)),
        notes: `Estimated: ~${Math.round(dist)}km, ferry crossing`,
      };
    }
    const cost = clamp(40 + dist * 0.15, 40, 200);
    const duration = clamp(dist / 500 + 2.5, 1.5, 5);
    return {
      cost: round2(cost),
      duration: round2(duration),
      notes: `Estimated: ~${Math.round(dist)}km, domestic flight`,
    };
  }

  // Same country — mainland → ground transport (bus/train).
  // $0.50–$1.50 per 100km depending on tier.
  let per100Km: number;
  if (dist < 100) per100Km = 1.5;
  else if (dist < 300) per100Km = 1.2;
  else if (dist < 800) per100Km = 1.0;
  else per100Km = 0.7;

  let cost = (dist / 100) * per100Km;
  let duration = dist / 60; // 60 km/h avg incl. stops

  // Switch to flight for very long domestic routes (>1500km, >36h).
  if (duration > 36 && dist > 1500) {
    cost = clamp(50 + dist * 0.1, 50, 200);
    duration = clamp(dist / 500 + 3, 2, 6);
    return {
      cost: round2(cost),
      duration: round2(duration),
      notes: `Estimated: ~${Math.round(dist)}km, domestic flight`,
    };
  }

  if (duration > 48) duration = 48;
  const mode =
    dist < 200 ? "local bus" : dist < 600 ? "sleeper bus" : "train";
  return {
    cost: round2(Math.max(cost, 5)),
    duration: round2(Math.max(duration, 1)),
    notes: `Estimated: ~${Math.round(dist)}km, ${mode}`,
  };
}

function estimateCrossBorder(a: TravelRegion, b: TravelRegion, dist: number): Estimate {
  // $1–$3 per 100km + border crossing time (1-3h).
  let per100Km: number;
  if (dist < 200) per100Km = 2.5;
  else if (dist < 600) per100Km = 2.0;
  else per100Km = 1.5;

  let cost = (dist / 100) * per100Km + 5; // +$5 border fee
  let duration = dist / 50 + 2; // 50 km/h (slower roads) + 2h border

  // Switch to flight for very long overland routes (>1500km, >36h).
  if (duration > 36 && dist > 1500) {
    const fcost = clamp(60 + dist * 0.18, 60, 300);
    const fduration = clamp(dist / 500 + 3, 2, 6);
    return {
      cost: round2(fcost),
      duration: round2(fduration),
      notes: `Estimated: ~${Math.round(dist)}km, budget flight (overland too long)`,
    };
  }

  if (duration > 48) duration = 48;
  return {
    cost: round2(Math.max(cost, 8)),
    duration: round2(Math.max(duration, 2)),
    notes: `Estimated: ~${Math.round(dist)}km, cross-border bus/train`,
  };
}

function estimateFlight(a: TravelRegion, b: TravelRegion, dist: number): Estimate {
  const isHub = HUB_REGIONS.has(a.region_id) || HUB_REGIONS.has(b.region_id);
  let perKm = isHub ? 0.12 : 0.18;
  // Islands are pricier (limited competition).
  if (ISLAND_COUNTRIES.has(a.country_code) || ISLAND_COUNTRIES.has(b.country_code)) {
    perKm += 0.04;
  }
  let cost = clamp(50 + dist * perKm, 50, 320);
  // Diminishing-returns cap above $300 — protects score floor.
  if (cost > 300) cost = 280 + (cost - 300) * 0.3;

  let duration = clamp(dist / 500 + 3, 2, 8); // 500 km/h + 3h airport time
  if (dist > 4000) duration += 1.5; // long-haul add'l time
  if (duration > 48) duration = 48;

  return {
    cost: round2(cost),
    duration: round2(duration),
    notes: `Estimated: ~${Math.round(dist)}km, budget flight`,
  };
}

function estimateTransport(a: TravelRegion, b: TravelRegion): Estimate {
  const dist = haversineKm(a.lat, a.lng, b.lat, b.lng);
  if (a.country_code === b.country_code) {
    return estimateSameCountry(a, b, dist);
  }
  if (isLandBorder(a.country_code, b.country_code)) {
    return estimateCrossBorder(a, b, dist);
  }
  return estimateFlight(a, b, dist);
}

// FNV-1a hash → [0, 1). Deterministic so re-runs produce the same costs.
function hash01(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 0xffffffff;
}

// Deterministic ±5% directional variation based on a hash of (from, to).
// For two newly-generated directions, this bounds A→B / B→A at ±10%
// (well inside the ±20% spec).
function directionalAdjust(e: Estimate, from: string, to: string): Estimate {
  const seed = hash01(`${from}->${to}`);
  const factor = 0.95 + seed * 0.10; // [0.95, 1.05]
  return {
    ...e,
    cost: round2(Math.max(e.cost * factor, 5)),
  };
}

// ── Score (must match src/lib/data/effective.ts computeTransportCostScore) ──
function computeScore(cost: number, duration: number): number {
  const c = clamp(cost / 500, 0, 1);
  const d = clamp(duration / 48, 0, 1);
  return Math.round((1 - c * 0.7 - d * 0.3) * 1e4) / 1e4;
}

// ── Main ────────────────────────────────────────────────────────────────────
function main(): void {
  const existing = new Map<string, TransportCost>();
  for (const tc of TRANSPORT_COSTS) {
    existing.set(`${tc.from_region}->${tc.to_region}`, tc);
  }

  // Start from the deduped existing entries (the source file may contain
  // duplicate pairs from earlier runs — keep only the last entry per key).
  const allCosts: TransportCost[] = [...existing.values()];
  let added = 0;
  const warnings: string[] = [];

  const regions = REGION_LIST;
  // First pass: distance-based estimates for every missing pair.
  // We keep these in a Map so the second pass can override with a
  // reverse-direction baseline where applicable.
  const generated = new Map<string, TransportCost>();

  for (const a of regions) {
    for (const b of regions) {
      if (a.region_id === b.region_id) continue;
      const key = `${a.region_id}->${b.region_id}`;
      if (existing.has(key)) continue;

      const base = estimateTransport(a, b);
      const est = directionalAdjust(base, a.region_id, b.region_id);

      // Validate constraints.
      if (est.duration <= 0) {
        warnings.push(`${key}: duration <= 0`);
        est.duration = 1;
      }
      if (est.duration > 48) {
        warnings.push(`${key}: duration > 48 (was ${est.duration})`);
        est.duration = 48;
      }
      if (est.cost <= 0) {
        warnings.push(`${key}: cost <= 0`);
        est.cost = 5;
      }

      const score = computeScore(est.cost, est.duration);
      const entry: TransportCost = {
        from_region: a.region_id,
        to_region: b.region_id,
        cost_usd: est.cost,
        duration_hours: est.duration,
        score,
        notes: est.notes,
      };
      generated.set(key, entry);
    }
  }

  // Second pass: for pairs whose REVERSE direction is a manually-researched
  // cost, anchor our estimate to the manual reverse cost (±5%) so we don't
  // end up with a $100 manual A→B paired against a $300 estimated B→A.
  // For two newly-generated directions, the first-pass ±5% variation already
  // keeps them within ±10% — no further adjustment needed.
  let anchored = 0;
  for (const [key, entry] of generated) {
    const [from, to] = key.split("->");
    const reverseKey = `${to}->${from}`;
    const reverseManual = existing.get(reverseKey);
    if (!reverseManual) continue;

    const factor = 0.95 + hash01(key) * 0.10; // [0.95, 1.05]
    const newCost = round2(Math.max(reverseManual.cost_usd * factor, 5));
    const newDuration = round2(
      clamp(reverseManual.duration_hours * (0.95 + hash01(reverseKey) * 0.10), 1, 48),
    );

    entry.cost_usd = newCost;
    entry.duration_hours = newDuration;
    entry.score = computeScore(newCost, newDuration);
    entry.notes = `${entry.notes} (reverse baseline ${reverseKey}: $${reverseManual.cost_usd})`;
    anchored++;
  }
  if (anchored > 0) {
    console.log(`  Anchored ${anchored} reverse-direction estimates to manual data.`);
  }

  for (const entry of generated.values()) {
    allCosts.push(entry);
    added++;
  }

  // Sort by (from_region, to_region) for readability.
  allCosts.sort((x, y) => {
    if (x.from_region !== y.from_region) {
      return x.from_region.localeCompare(y.from_region);
    }
    return x.to_region.localeCompare(y.to_region);
  });

  // ── Write file ──
  const lines: string[] = [];
  for (const c of allCosts) {
    lines.push(
      `  {
    from_region: ${JSON.stringify(c.from_region)},
    to_region: ${JSON.stringify(c.to_region)},
    cost_usd: ${c.cost_usd},
    duration_hours: ${c.duration_hours},
    score: ${c.score},
    notes: ${JSON.stringify(c.notes)},
  },`,
    );
  }

  const header = `import type { TransportCost } from "@/types";

// Cost-based transport model.
// Generated from the legacy transport.ts routes (kept for reference) plus
// distance-based estimates for every missing pair. Each (from_region,
// to_region) pair maps to the single cheapest route with duration_hours <= 48.
// A→B can differ from B→A by up to ±20% (flights often cheaper one direction).
//
// score = 1 - clamp(cost/500,0,1)*0.7 - clamp(duration/48,0,1)*0.3
//
// Total routes: ${allCosts.length} (preserved from previous run: ${existing.size}, newly estimated: ${added}).
// Every directed pair (A→B where A ≠ B) has a cost.
//
// Regenerate with:  bun run scripts/generate-transport-costs.ts
export const TRANSPORT_COSTS: TransportCost[] = [
`;

  const content = header + lines.join("\n") + "\n];\n";

  const outPath = path.join(__dirname, "..", "src", "lib", "data", "transportCosts.ts");
  fs.writeFileSync(outPath, content, "utf8");

  console.log(
    `✓ Wrote ${allCosts.length} routes (${added} new) to ${path.relative(process.cwd(), outPath)}`,
  );
  console.log(`  Preserved ${existing.size} existing costs (deduped from ${TRANSPORT_COSTS.length} raw entries).`);
  if (warnings.length > 0) {
    console.warn(`  ⚠ ${warnings.length} warnings:`);
    for (const w of warnings.slice(0, 10)) console.warn(`    - ${w}`);
  }

  // ── Coverage check ──
  const pairSet = new Set<string>();
  for (const c of allCosts) pairSet.add(`${c.from_region}->${c.to_region}`);
  let missing = 0;
  for (const a of regions) {
    for (const b of regions) {
      if (a.region_id !== b.region_id && !pairSet.has(`${a.region_id}->${b.region_id}`)) {
        missing++;
      }
    }
  }
  console.log(`  Coverage: ${allCosts.length}/${regions.length * (regions.length - 1)} directed pairs (missing: ${missing})`);
}

main();
