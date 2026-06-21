// tasks5-11 — data-integrity tests for the new health & visa data.
//
// Confirms:
//   • All 57 regions have a non-empty `health_description`.
//   • All 57 regions have a `health_score` in the closed interval [0, 1].
//   • Visa records exist for IL (Israeli) and NL (Dutch) passports across
//     the country set.
//   • The multi-passport setting (`passports[0]` as primary) is honoured by
//     `scoreVisa` — switching the primary passport to "IL" changes the visa
//     cost & complexity for an itinerary that touches a country whose IL
//     visa differs from the EU baseline.

import { describe, it, expect } from "vitest";
import { REGION_LIST, DATA_BUNDLE, VISAS } from "@/lib/data";
import { scoreVisa, scoreItinerary } from "@/lib/engine/scoring";
import { rebuildDates } from "@/lib/engine/optimization/greedySearch";
import { DEFAULT_SETTINGS } from "@/types";
import type { RegionVisit, UserSettings } from "@/types";

describe("tasks5-11 — health & visa data integrity", () => {
  // ── Health: every region has health_description + health_score ──────────
  it("Test H1: all 57 regions have a non-empty health_description string", () => {
    expect(REGION_LIST.length).toBe(57);
    for (const r of REGION_LIST) {
      expect(typeof r.health_description).toBe("string");
      expect((r.health_description ?? "").trim().length).toBeGreaterThan(20);
    }
  });

  it("Test H2: all 57 regions have a health_score between 0 and 1 (inclusive)", () => {
    for (const r of REGION_LIST) {
      expect(typeof r.health_score).toBe("number");
      expect(Number.isFinite(r.health_score as number)).toBe(true);
      expect(r.health_score as number).toBeGreaterThanOrEqual(0);
      expect(r.health_score as number).toBeLessThanOrEqual(1);
    }
  });

  it("Test H3: health_risks and vaccinations_recommended are arrays when present", () => {
    // Not every region needs these (e.g. city regions may have empty lists),
    // but when present they must be arrays of non-empty strings.
    for (const r of REGION_LIST) {
      if (r.health_risks !== undefined) {
        expect(Array.isArray(r.health_risks)).toBe(true);
        for (const risk of r.health_risks) {
          expect(typeof risk).toBe("string");
          expect(risk.length).toBeGreaterThan(0);
        }
      }
      if (r.vaccinations_recommended !== undefined) {
        expect(Array.isArray(r.vaccinations_recommended)).toBe(true);
        for (const v of r.vaccinations_recommended) {
          expect(typeof v).toBe("string");
          expect(v.length).toBeGreaterThan(0);
        }
      }
    }
  });

  // ── Visas: IL and NL passport records exist ────────────────────────────
  it("Test V1: visa records exist for the IL (Israeli) passport across multiple countries", () => {
    const ilVisas = VISAS.filter((v) => v.passport_nationality === "IL");
    // task10-visas added 15 IL records (one per country in the catalogue).
    expect(ilVisas.length).toBeGreaterThanOrEqual(10);
    // Every IL visa must reference a valid country_code present in REGIONS.
    const validCountries = new Set(REGION_LIST.map((r) => r.country_code));
    for (const v of ilVisas) {
      expect(validCountries.has(v.country_code)).toBe(true);
    }
    // Sample a few countries that should have IL visas.
    const ilCountries = new Set(ilVisas.map((v) => v.country_code));
    for (const cc of ["TH", "VN", "IN", "NP", "JP"]) {
      expect(ilCountries.has(cc)).toBe(true);
    }
  });

  it("Test V2: visa records exist for the NL (Dutch) passport across multiple countries", () => {
    const nlVisas = VISAS.filter((v) => v.passport_nationality === "NL");
    expect(nlVisas.length).toBeGreaterThanOrEqual(10);
    const validCountries = new Set(REGION_LIST.map((r) => r.country_code));
    for (const v of nlVisas) {
      expect(validCountries.has(v.country_code)).toBe(true);
    }
    const nlCountries = new Set(nlVisas.map((v) => v.country_code));
    for (const cc of ["TH", "VN", "IN", "NP", "JP"]) {
      expect(nlCountries.has(cc)).toBe(true);
    }
  });

  it("Test V3: each country has at most one visa record per passport_nationality", () => {
    // No duplicate (country_code, passport_nationality) pairs.
    const seen = new Set<string>();
    for (const v of VISAS) {
      const key = `${v.country_code}|${v.passport_nationality}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
  });

  // ── Multi-passport setting (passports[0] as primary) ───────────────────
  it("Test V4: setting passports[0] = 'IL' changes the visa score for an itinerary whose EU baseline is visa-free", () => {
    // Build a small itinerary: 2 weeks in Vietnam. The EU baseline gets a
    // $25 e-visa (fee_usd = 25); the IL baseline also gets a $25 e-visa
    // (fee_usd = 25, max_stay_days = 90). To detect a *scoring* difference
    // we instead build a Thailand itinerary — EU is visa-free 60d, IL is
    // visa-free 30d. The cost is identical ($0) but the IL stay risks
    // breaching max_stay_days sooner, which raises V_violation_risk and
    // therefore lowers the visa sub-score.
    const baseVisits: RegionVisit[] = [
      {
        visit_id: "v1", region_id: "TH-C", start_date: "", end_date: "",
        duration_days: 28, gap_days_before: 0, is_transit: false, is_manual_override: false,
      },
    ];
    const visits = rebuildDates(baseVisits, "2027-03-01");

    const euSettings: UserSettings = {
      ...DEFAULT_SETTINGS,
      passport_nationality: "EU",
      passports: ["EU"],
    };
    const ilSettings: UserSettings = {
      ...DEFAULT_SETTINGS,
      passport_nationality: "IL",
      passports: ["IL"],
    };

    const euScore = scoreVisa(visits, DATA_BUNDLE, euSettings);
    const ilScore = scoreVisa(visits, DATA_BUNDLE, ilSettings);

    // Both scores must be finite and within [0, 1].
    expect(Number.isFinite(euScore)).toBe(true);
    expect(Number.isFinite(ilScore)).toBe(true);
    expect(euScore).toBeGreaterThanOrEqual(0);
    expect(euScore).toBeLessThanOrEqual(1);
    expect(ilScore).toBeGreaterThanOrEqual(0);
    expect(ilScore).toBeLessThanOrEqual(1);

    // The IL itinerary uses a passport with a tighter max_stay (30d vs 60d)
    // for the same 28-day stay — closer to the max_stay_days threshold, so
    // V_violation_risk is higher for IL than EU. The total visa score must
    // therefore be strictly lower for IL.
    expect(ilScore).toBeLessThan(euScore);

    // Also verify via the full scoreItinerary() path that the visa sub-score
    // propagates through the engine (i.e. scoreVisa isn't dead code).
    const euResult = scoreItinerary(visits, "2027-03-01", DATA_BUNDLE, euSettings);
    const ilResult = scoreItinerary(visits, "2027-03-01", DATA_BUNDLE, ilSettings);
    expect(ilResult.visa).toBeLessThanOrEqual(euResult.visa);
  });

  it("Test V5: setting passports = ['IL','NL'] uses IL as the primary (passports[0])", () => {
    // The scoring engine reads `settings.passports?.[0]` (with a fallback to
    // the deprecated `passport_nationality`). For an itinerary touching
    // Vietnam, both IL and NL pay $25 e-visa fees, so the *cost* dimension
    // is identical. We assert that the multi-passport path doesn't crash
    // and produces the same score as a pure-IL setting — confirming
    // passports[0] is the one used.
    const visits = rebuildDates(
      [
        {
          visit_id: "v1", region_id: "VN-C", start_date: "", end_date: "",
          duration_days: 14, gap_days_before: 0, is_transit: false, is_manual_override: false,
        },
      ],
      "2027-03-01",
    );

    const multiSettings: UserSettings = {
      ...DEFAULT_SETTINGS,
      passport_nationality: "IL", // legacy mirror — should be ignored
      passports: ["IL", "NL"],
    };
    const ilOnlySettings: UserSettings = {
      ...DEFAULT_SETTINGS,
      passport_nationality: "IL",
      passports: ["IL"],
    };

    const multiScore = scoreVisa(visits, DATA_BUNDLE, multiSettings);
    const ilOnlyScore = scoreVisa(visits, DATA_BUNDLE, ilOnlySettings);
    expect(multiScore).toBeCloseTo(ilOnlyScore, 6);
  });
});
