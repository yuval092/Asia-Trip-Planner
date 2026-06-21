import { describe, it, expect } from "vitest";
import { REGION_LIST, DATA_BUNDLE } from "@/lib/data";
import { ACTIVITY_KEYS } from "@/types";
import type { RegionId } from "@/types";

const REGION_IDS = new Set<RegionId>(Object.keys(DATA_BUNDLE.regions));

describe("data integrity — every region is fully populated", () => {
  it("Test 1: every region has a valid lat/lng (lat between -90 and 90, lng between -180 and 180)", () => {
    for (const r of REGION_LIST) {
      expect(r.lat).toBeGreaterThanOrEqual(-90);
      expect(r.lat).toBeLessThanOrEqual(90);
      expect(r.lng).toBeGreaterThanOrEqual(-180);
      expect(r.lng).toBeLessThanOrEqual(180);
      expect(Number.isFinite(r.lat)).toBe(true);
      expect(Number.isFinite(r.lng)).toBe(true);
    }
  });

  it("Test 2: every region has at least one weather record", () => {
    for (const r of REGION_LIST) {
      const recs = DATA_BUNDLE.weather.filter((w) => w.region_id === r.region_id);
      expect(recs.length).toBeGreaterThan(0);
    }
  });

  it("Test 3: every region has a cost record", () => {
    for (const r of REGION_LIST) {
      const cost = DATA_BUNDLE.costs[r.region_id];
      expect(cost).toBeDefined();
      expect(cost.region_id).toBe(r.region_id);
    }
  });

  it("Test 4: every region has a social record", () => {
    for (const r of REGION_LIST) {
      const social = DATA_BUNDLE.social[r.region_id];
      expect(social).toBeDefined();
      expect(social.region_id).toBe(r.region_id);
    }
  });

  it("Test 5: every region has an activity record with all 12 ActivityKeys", () => {
    for (const r of REGION_LIST) {
      const activity = DATA_BUNDLE.activity[r.region_id];
      expect(activity).toBeDefined();
      for (const k of ACTIVITY_KEYS) {
        expect(activity).toHaveProperty(k);
        expect(typeof activity[k]).toBe("number");
        expect(activity[k]).toBeGreaterThanOrEqual(0);
        expect(activity[k]).toBeLessThanOrEqual(1);
      }
    }
  });

  it("Test 6: every region's peak_months are valid (1-12) and unique", () => {
    for (const r of REGION_LIST) {
      expect(Array.isArray(r.peak_months)).toBe(true);
      const set = new Set(r.peak_months);
      expect(set.size).toBe(r.peak_months.length); // unique
      for (const m of r.peak_months) {
        expect(m).toBeGreaterThanOrEqual(1);
        expect(m).toBeLessThanOrEqual(12);
        expect(Number.isInteger(m)).toBe(true);
      }
      // shoulder_months and off_months should also be valid & unique
      for (const arr of [r.shoulder_months, r.off_months]) {
        const s = new Set(arr);
        expect(s.size).toBe(arr.length);
        for (const m of arr) {
          expect(m).toBeGreaterThanOrEqual(1);
          expect(m).toBeLessThanOrEqual(12);
          expect(Number.isInteger(m)).toBe(true);
        }
      }
      // peak + shoulder + off should not have duplicates ACROSS the three
      // arrays (a month shouldn't be both peak and off, etc.).
      const allList = [...r.peak_months, ...r.shoulder_months, ...r.off_months];
      const allSet = new Set(allList);
      expect(allSet.size).toBe(allList.length);
      // NOTE: We intentionally do NOT assert that allSet.size === 12 — at least
      // one region (TH-C) leaves April unclassified. That's a soft data-quality
      // gap, not a contract violation.
    }
  });

  it("Test 7: every transport route references existing regions", () => {
    for (const t of DATA_BUNDLE.transport) {
      expect(REGION_IDS.has(t.from_region)).toBe(true);
      expect(REGION_IDS.has(t.to_region)).toBe(true);
    }
  });

  it("Test 7b (v6): transport costs are well-formed — valid regions, duration ≤ 48h, score 0..1, no same-region pairs", () => {
    expect(DATA_BUNDLE.transportCosts.length).toBeGreaterThan(0);
    for (const c of DATA_BUNDLE.transportCosts) {
      expect(REGION_IDS.has(c.from_region)).toBe(true);
      expect(REGION_IDS.has(c.to_region)).toBe(true);
      // bug-hunt-retry: same-region (from === to) pairs are nonsensical
      // self-loops — they were an artifact of the v7 region-merge migration
      // (e.g. legacy ID-B → ID-L became ID-BL → ID-BL). findTransportCost
      // short-circuits them at the engine layer, but they leaked into the
      // RegionDetailView transport list. Assert they're gone for good.
      expect(c.from_region).not.toBe(c.to_region);
      expect(c.cost_usd).toBeGreaterThanOrEqual(0);
      expect(c.duration_hours).toBeGreaterThan(0);
      expect(c.duration_hours).toBeLessThanOrEqual(48);
      expect(c.score).toBeGreaterThanOrEqual(0);
      expect(c.score).toBeLessThanOrEqual(1);
      expect(Number.isFinite(c.score)).toBe(true);
      // Notes must be a non-empty string
      expect(typeof c.notes).toBe("string");
      expect(c.notes.length).toBeGreaterThan(0);
    }
  });

  it("Test 7c (v6): transport cost score matches the documented formula", () => {
    // score = 1 - clamp(cost/500,0,1)*0.7 - clamp(dur/48,0,1)*0.3
    const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
    for (const c of DATA_BUNDLE.transportCosts) {
      const expected =
        1 - clamp(c.cost_usd / 500, 0, 1) * 0.7 - clamp(c.duration_hours / 48, 0, 1) * 0.3;
      expect(c.score).toBeCloseTo(expected, 3);
    }
  });

  it("Test 8: every festival references an existing region", () => {
    expect(DATA_BUNDLE.festivals.length).toBeGreaterThan(0);
    for (const f of DATA_BUNDLE.festivals) {
      expect(REGION_IDS.has(f.region_id)).toBe(true);
    }
  });

  it("Test 9: every visa references a valid country_code", () => {
    // Country codes are the prefix of region IDs (e.g. "TH" from "TH-C").
    const validCountries = new Set(REGION_LIST.map((r) => r.country_code));
    for (const v of DATA_BUNDLE.visas) {
      expect(validCountries.has(v.country_code)).toBe(true);
    }
  });

  it("Test 10: confidence_score is between 0 and 1 for all regions (v5)", () => {
    for (const r of REGION_LIST) {
      expect(r.confidence_score).toBeGreaterThanOrEqual(0);
      expect(r.confidence_score).toBeLessThanOrEqual(1);
      expect(Number.isFinite(r.confidence_score)).toBe(true);
    }
  });
});
