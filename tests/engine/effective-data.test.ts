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
const { getEffectiveDataBundle, invalidateEffectiveData } = await import("@/lib/data/effective");
const { useDataOverridesStore } = await import("@/stores/dataOverridesStore");
const { REGIONS } = await import("@/lib/data/regions");

describe("getEffectiveDataBundle — effective data bundle (v5 overrides merge)", () => {
  beforeEach(() => {
    useDataOverridesStore.getState().resetAll();
    invalidateEffectiveData();
  });

  it("Test 1: default bundle has 57 regions", () => {
    const bundle = getEffectiveDataBundle();
    expect(Object.keys(bundle.regions).length).toBe(57);
    // All canonical regions present
    expect(Object.keys(bundle.regions).length).toBe(Object.keys(REGIONS).length);
  });

  it("Test 2: setting a weather override changes the effective weather record", () => {
    // Pick TH-C month 1 half 1 and override its temperature
    const original = getEffectiveDataBundle().weather.find(
      (w) => w.region_id === "TH-C" && w.month === 1 && w.half === 1,
    );
    expect(original).toBeDefined();

    useDataOverridesStore.getState().setWeatherOverride({
      region_id: "TH-C",
      month: 1,
      half: 1,
      temp_avg_c: 99,
      rainfall_mm: 0,
      rainy_days: 0,
      humidity_pct: 30,
      uv_index: 12,
      sea_swell_m: null,
      typhoon_risk: false,
      weather_category: "EXCELLENT",
      weather_score: 1,
      hiking_suitability: 1,
      beach_suitability: 1,
      notes: "OVERRIDE",
    });
    invalidateEffectiveData();
    const effective = getEffectiveDataBundle().weather.find(
      (w) => w.region_id === "TH-C" && w.month === 1 && w.half === 1,
    );
    expect(effective).toBeDefined();
    expect(effective!.temp_avg_c).toBe(99);
    expect(effective!.notes).toBe("OVERRIDE");
    // Other fields preserved from base
    expect(effective!.region_id).toBe("TH-C");
  });

  it("Test 3: setting a region override changes the effective region name", () => {
    const original = getEffectiveDataBundle().regions["TH-C"];
    expect(original.region_name).toBe("Central Thailand");

    useDataOverridesStore.getState().setRegionOverride("TH-C", {
      region_name: "Bangkok & Surroundings",
    });
    invalidateEffectiveData();
    const effective = getEffectiveDataBundle().regions["TH-C"];
    expect(effective.region_name).toBe("Bangkok & Surroundings");
    // Other fields preserved
    expect(effective.country_code).toBe("TH");
    expect(effective.lat).toBe(original.lat);
  });

  it("Test 4: clearing an override reverts to default", () => {
    useDataOverridesStore.getState().setRegionOverride("TH-C", {
      region_name: "Temp Name",
    });
    invalidateEffectiveData();
    expect(getEffectiveDataBundle().regions["TH-C"].region_name).toBe("Temp Name");

    useDataOverridesStore.getState().clearRegionOverride("TH-C");
    invalidateEffectiveData();
    expect(getEffectiveDataBundle().regions["TH-C"].region_name).toBe("Central Thailand");
  });

  it("Test 5: resetAll clears all overrides", () => {
    // Set several overrides
    useDataOverridesStore.getState().setRegionOverride("TH-C", { region_name: "A" });
    useDataOverridesStore.getState().setRegionOverride("TH-N", { region_name: "B" });
    useDataOverridesStore.getState().setWeatherOverride({
      region_id: "TH-C", month: 1, half: 1,
      temp_avg_c: 50, rainfall_mm: 0, rainy_days: 0, humidity_pct: 30,
      uv_index: 5, sea_swell_m: null, typhoon_risk: false,
      weather_category: "EXCELLENT", weather_score: 1,
      hiking_suitability: 1, beach_suitability: 1, notes: "x",
    });
    useDataOverridesStore.getState().setCostOverride("TH-C", {
      region_id: "TH-C", dorm_usd: [0, 0], food_usd: [0, 0],
      local_transport_usd: [0, 0], activities_usd: [0, 0], daily_total_usd: [0, 0],
    });
    expect(useDataOverridesStore.getState().hasAnyOverrides()).toBe(true);

    useDataOverridesStore.getState().resetAll();
    invalidateEffectiveData();
    expect(useDataOverridesStore.getState().hasAnyOverrides()).toBe(false);
    // Effective bundle reflects defaults
    expect(getEffectiveDataBundle().regions["TH-C"].region_name).toBe("Central Thailand");
    expect(getEffectiveDataBundle().regions["TH-N"].region_name).toBe("North Thailand");
  });
});
