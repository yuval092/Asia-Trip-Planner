import { describe, it, expect, beforeEach } from "vitest";

// Polyfill localStorage so zustand's persist middleware doesn't spam stderr.
const _store: Record<string, string> = {};
if (typeof globalThis.localStorage === "undefined") {
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => (_store.hasOwnProperty(k) ? _store[k] : null),
    setItem: (k: string, v: string) => {
      _store[k] = String(v);
    },
    removeItem: (k: string) => {
      delete _store[k];
    },
    clear: () => {
      for (const k of Object.keys(_store)) delete _store[k];
    },
    key: (i: number) => Object.keys(_store)[i] ?? null,
    get length() {
      return Object.keys(_store).length;
    },
  } as Storage;
}

// Import AFTER the polyfill so zustand's persist picks up localStorage at init.
const { DATA_BUNDLE } = await import("@/lib/data");
const { findTransportCost } = await import("@/lib/engine/scoring");
const { computeTransportCostScore } = await import("@/lib/data/effective");
const { getEffectiveDataBundle, invalidateEffectiveData } = await import("@/lib/data/effective");
const { useDataOverridesStore } = await import("@/stores/dataOverridesStore");

describe("findTransportCost — v6 cost-based transport lookup", () => {
  it("Test 1: same-region lookup returns a zero-cost entry with score 1", () => {
    const c = findTransportCost(DATA_BUNDLE, "TH-C", "TH-C");
    expect(c).toBeDefined();
    expect(c!.cost_usd).toBe(0);
    expect(c!.duration_hours).toBe(0);
    expect(c!.score).toBe(1);
  });

  it("Test 2: direct lookup TH-C → TH-N returns the cheapest cost-based pair", () => {
    const c = findTransportCost(DATA_BUNDLE, "TH-C", "TH-N");
    expect(c).toBeDefined();
    expect(c!.cost_usd).toBeGreaterThan(0);
    expect(c!.duration_hours).toBeGreaterThan(0);
    expect(c!.duration_hours).toBeLessThanOrEqual(48);
    // The score must reflect the documented formula.
    const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
    const expected = 1 - clamp(c!.cost_usd / 500, 0, 1) * 0.7 - clamp(c!.duration_hours / 48, 0, 1) * 0.3;
    expect(c!.score).toBeCloseTo(expected, 3);
  });

  it("Test 3: a non-existent direct route falls back to a chained A→C→B", () => {
    // With full directed-pair coverage (fix-transport-coverage), every A→B
    // has a direct entry, so we build a synthetic bundle that strips the
    // direct CN-SC → ID-BL pair (and its reverse) to exercise the chaining
    // fallback. CN-SC → TH-C and TH-C → ID-BL both remain in the bundle, so
    // the function should chain via TH-C.
    const synthetic: typeof DATA_BUNDLE = {
      ...DATA_BUNDLE,
      transportCosts: DATA_BUNDLE.transportCosts.filter(
        (c) =>
          !(
            (c.from_region === "CN-SC" && c.to_region === "ID-BL") ||
            (c.from_region === "ID-BL" && c.to_region === "CN-SC")
          ),
      ),
    };
    const c = findTransportCost(synthetic, "CN-SC", "ID-BL");
    expect(c).toBeDefined();
    expect(c!.cost_usd).toBeGreaterThan(0);
    expect(c!.duration_hours).toBeLessThanOrEqual(48);
    expect(c!.notes).toContain("Chained route");
  });

  it("Test 4: computeTransportCostScore matches the documented formula", () => {
    // The documented formula is:
    //   score = 1 - clamp(cost/500,0,1)*0.7 - clamp(dur/48,0,1)*0.3
    // Worked examples:
    //   $50, 8h   → 1 - 0.1·0.7 - 0.167·0.3 ≈ 0.88
    //   $300, 24h → 1 - 0.6·0.7 - 0.5·0.3   = 0.43
    //   $500, 48h → 1 - 1.0·0.7 - 1.0·0.3   = 0.0
    expect(computeTransportCostScore(50, 8)).toBeCloseTo(0.88, 1);
    expect(computeTransportCostScore(300, 24)).toBeCloseTo(0.43, 1);
    expect(computeTransportCostScore(500, 48)).toBeCloseTo(0.0, 1);
    // Clamping: cost > 500 and dur > 48 should clamp to 0
    expect(computeTransportCostScore(1000, 60)).toBe(0);
    // Negative inputs should clamp to score 1 (best possible)
    expect(computeTransportCostScore(-10, -5)).toBe(1);
  });

  it("Test 5: the legacy TransportRoute data and the new TransportCost data agree on cheapest cost for at least one known corridor", () => {
    // TH-C ↔ TH-N: legacy cheapest route is $30 (sleeper train, 13h).
    const legacyMin = Math.min(
      ...DATA_BUNDLE.transport
        .filter((t) =>
          (t.from_region === "TH-C" && t.to_region === "TH-N") ||
          (t.from_region === "TH-N" && t.to_region === "TH-C"),
        )
        .map((t) => t.cost_usd),
    );
    const costAb = findTransportCost(DATA_BUNDLE, "TH-C", "TH-N");
    const costBa = findTransportCost(DATA_BUNDLE, "TH-N", "TH-C");
    expect(costAb!.cost_usd).toBeLessThanOrEqual(legacyMin);
    expect(costBa!.cost_usd).toBeLessThanOrEqual(legacyMin);
  });
});

describe("v6 transport cost overrides via the data store", () => {
  beforeEach(() => {
    useDataOverridesStore.getState().resetAll();
    invalidateEffectiveData();
  });

  it("Test 6: setting a transport cost override updates the effective pair and recomputes the score", () => {
    const original = findTransportCost(getEffectiveDataBundle(), "TH-C", "TH-N");
    expect(original).toBeDefined();
    const origCost = original!.cost_usd;
    const origScore = original!.score;

    // Override the cost to $5 (very cheap) — the score should jump.
    useDataOverridesStore.getState().setTransportCostOverride("TH-C", "TH-N", {
      cost_usd: 5,
      duration_hours: 4,
    });
    invalidateEffectiveData();

    const updated = findTransportCost(getEffectiveDataBundle(), "TH-C", "TH-N");
    expect(updated).toBeDefined();
    expect(updated!.cost_usd).toBe(5);
    expect(updated!.duration_hours).toBe(4);
    // Score should be (much) higher than before
    expect(updated!.score).toBeGreaterThan(origScore);
    // Score must match the formula
    const expected = computeTransportCostScore(5, 4);
    expect(updated!.score).toBeCloseTo(expected, 4);
  });

  it("Test 7: clearing a transport cost override reverts to the default", () => {
    useDataOverridesStore.getState().setTransportCostOverride("TH-C", "TH-N", {
      cost_usd: 999,
    });
    invalidateEffectiveData();
    expect(findTransportCost(getEffectiveDataBundle(), "TH-C", "TH-N")!.cost_usd).toBe(999);

    useDataOverridesStore.getState().clearTransportCostOverride("TH-C", "TH-N");
    invalidateEffectiveData();
    const reverted = findTransportCost(getEffectiveDataBundle(), "TH-C", "TH-N");
    expect(reverted!.cost_usd).not.toBe(999);
  });

  it("Test 8: adding a brand-new transport cost pair makes it discoverable by findTransportCost", () => {
    // Pick a pair with no existing direct/reverse route.
    // TH-C ↔ IN-HH has no direct connection in the base data.
    const before = findTransportCost(getEffectiveDataBundle(), "TH-C", "IN-HH");
    // Before the override, findTransportCost may return a chained route or undefined.
    useDataOverridesStore.getState().setTransportCostOverride("TH-C", "IN-HH", {
      cost_usd: 75,
      duration_hours: 6,
      notes: "Direct flight override",
    });
    invalidateEffectiveData();
    const after = findTransportCost(getEffectiveDataBundle(), "TH-C", "IN-HH");
    expect(after).toBeDefined();
    expect(after!.cost_usd).toBe(75);
    expect(after!.duration_hours).toBe(6);
    expect(after!.notes).toBe("Direct flight override");
    // Direct route should now win over any chained route.
    expect(after!.notes).not.toContain("Chained route");
    // Sanity: the override improved the cost if the prior was a chain.
    if (before) {
      expect(after!.cost_usd).toBeLessThanOrEqual(before.cost_usd);
    }
  });
});
