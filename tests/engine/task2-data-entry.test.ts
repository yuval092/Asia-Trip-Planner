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

describe("task2-data-entry: add-entry merge behaviour", () => {
  beforeEach(() => {
    useDataOverridesStore.getState().resetAll();
    invalidateEffectiveData();
  });

  it("inserts a brand-new region via setRegionOverride", () => {
    const baseline = Object.keys(getEffectiveDataBundle().regions).length;
    useDataOverridesStore.getState().setRegionOverride("ZZ-T", {
      region_id: "ZZ-T", country_code: "TH", region_name: "Test",
      emoji: "📍", lat: 0, lng: 0, climate_zone: "tropical_monsoon",
      elevation_profile: "sea_level", max_elevation_m: 0,
      requires_acclimatization: false, health_risk_score: 0.2,
      connectivity_score: 0.5, peak_months: [], shoulder_months: [],
      off_months: [], recommended_duration_days: [7, 14],
      daily_budget_usd: [20, 50], attractions: "", transport_connections: [],
      confidence_score: 0.6, hidden_by_default: false,
    });
    invalidateEffectiveData();
    const bundle = getEffectiveDataBundle();
    expect(Object.keys(bundle.regions).length).toBe(baseline + 1);
    expect(bundle.regions["ZZ-T"]).toBeDefined();
    expect(bundle.regions["ZZ-T"].region_name).toBe("Test");
  });

  it("inserts a brand-new transport route via setTransportOverride", () => {
    const baseline = getEffectiveDataBundle().transport.length;
    useDataOverridesStore.getState().setTransportOverride("test_route_xyz", {
      route_id: "test_route_xyz", from_region: "TH-SW", to_region: "TH-C",
      transport_type: "LOCAL_BUS", duration_hours: 4, cost_usd: 15,
      comfort_score: 0.5, scenic_value: 0.5, frequency: "daily",
      is_night_journey: false, requires_advance_booking: false,
      advance_booking_days: 0, booking_difficulty: 0.3,
      visa_requirements: "", seasonal_open_months: null, notes: "",
    });
    invalidateEffectiveData();
    const bundle = getEffectiveDataBundle();
    expect(bundle.transport.length).toBe(baseline + 1);
    expect(bundle.transport.some((t) => t.route_id === "test_route_xyz")).toBe(true);
  });

  it("inserts a brand-new visa via setVisaOverride", () => {
    const baseline = getEffectiveDataBundle().visas.length;
    useDataOverridesStore.getState().setVisaOverride("TH-EU-TEST_VISA", {
      visa_id: "TH-EU-TEST_VISA", country_code: "TH", passport_nationality: "EU",
      visa_type: "VOA", fee_usd: 30, max_stay_days: 30, processing_days: 1,
      multiple_entry: false, extendable: false, extension_days: null, notes: "",
    });
    invalidateEffectiveData();
    const bundle = getEffectiveDataBundle();
    expect(bundle.visas.length).toBe(baseline + 1);
    expect(bundle.visas.some((v) => v.visa_id === "TH-EU-TEST_VISA")).toBe(true);
  });

  it("persists to localStorage via zustand persist", () => {
    useDataOverridesStore.getState().setRegionOverride("ZZ-T", {
      region_id: "ZZ-T", country_code: "TH", region_name: "Persist",
      emoji: "📍", lat: 0, lng: 0, climate_zone: "tropical_monsoon",
      elevation_profile: "sea_level", max_elevation_m: 0,
      requires_acclimatization: false, health_risk_score: 0.2,
      connectivity_score: 0.5, peak_months: [], shoulder_months: [],
      off_months: [], recommended_duration_days: [7, 14],
      daily_budget_usd: [20, 50], attractions: "", transport_connections: [],
      confidence_score: 0.6, hidden_by_default: false,
    });
    const raw = localStorage.getItem("abp-data-overrides-v3");
    expect(raw).toBeTruthy();
    const parsed = JSON.parse(raw!);
    expect(parsed.state.regions["ZZ-T"]).toBeDefined();
    expect(parsed.state.regions["ZZ-T"].region_name).toBe("Persist");
  });

  it("resetAll removes the added entries", () => {
    useDataOverridesStore.getState().setRegionOverride("ZZ-T", {
      region_id: "ZZ-T", country_code: "TH", region_name: "Temp",
      emoji: "📍", lat: 0, lng: 0, climate_zone: "tropical_monsoon",
      elevation_profile: "sea_level", max_elevation_m: 0,
      requires_acclimatization: false, health_risk_score: 0.2,
      connectivity_score: 0.5, peak_months: [], shoulder_months: [],
      off_months: [], recommended_duration_days: [7, 14],
      daily_budget_usd: [20, 50], attractions: "", transport_connections: [],
      confidence_score: 0.6, hidden_by_default: false,
    } as any);
    invalidateEffectiveData();
    expect(getEffectiveDataBundle().regions["ZZ-T"]).toBeDefined();
    useDataOverridesStore.getState().resetAll();
    invalidateEffectiveData();
    expect(getEffectiveDataBundle().regions["ZZ-T"]).toBeUndefined();
  });
});
