// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from "vitest";
import "./setup";
import { render, screen } from "@testing-library/react";
import { StatusBar } from "@/components/shell/StatusBar";
import { useItineraryStore } from "@/stores/itineraryStore";
import { useScoreStore } from "@/stores/scoreStore";

// Reset stores between tests so each test sees a clean state.
function resetStores() {
  useItineraryStore.setState({
    tripStartDate: "2027-02-20",
    visits: [],
    history: [[]],
    historyIndex: 0,
    settings: useItineraryStore.getState().settings,
  });
  useScoreStore.setState({
    result: {
      total: 0,
      weather: 0,
      transport: 0,
      cost: 0,
      social: 0,
      activity: 0,
      diversity: 0,
      risk: 0,
      festival: 0,
      visa: 0,
      auxiliary: {
        total_distance_km: 0,
        transport_legs: 0,
        transport_days: 0,
        transport_cost_usd: 0,
        accommodation_cost_usd: 0,
        food_cost_usd: 0,
        activity_cost_usd: 0,
        visa_cost_usd: 0,
        total_estimated_cost_usd: 0,
        countries_visited: 0,
        regions_visited: 0,
        peak_season_days: 0,
        off_season_days: 0,
        backtracking_index: 1,
      },
      warnings: [],
      blockViolations: [],
      recommendations: [],
      blocked: false,
    },
    isComputing: false,
    lastRecomputeAt: 0,
    bestSeen: null,
    bestSeenVisits: null,
  });
}

describe("StatusBar component", () => {
  beforeEach(() => {
    resetStores();
  });

  it("Test 1: renders with empty itinerary (shows '0 stops', score 0)", () => {
    render(<StatusBar />);
    // "0 stops" is shown by the Stops button (aria-label "Stops: 0 stops")
    expect(screen.getByLabelText(/Stops:\s*0\s*stops/)).toBeInTheDocument();
    // Score button shows "0 /100"
    expect(screen.getByLabelText(/Score:\s*0\s*out of 100/)).toBeInTheDocument();
  });

  it("Test 2: renders with visits (shows correct stop count)", () => {
    useItineraryStore.getState().addVisit("TH-C", 7);
    useItineraryStore.getState().addVisit("TH-N", 7);
    render(<StatusBar />);
    expect(screen.getByLabelText(/Stops:\s*2\s*stops/)).toBeInTheDocument();
  });

  it("Test 3: renders with blocked score (shows BLOCK indicator)", () => {
    // Push a blocked score result into the score store.
    useScoreStore.setState({
      result: {
        total: 0.4,
        weather: 0.4,
        transport: 0.4,
        cost: 0.4,
        social: 0.4,
        activity: 0.4,
        diversity: 0.4,
        risk: 0.4,
        festival: 0.4,
        visa: 0.4,
        auxiliary: {
          total_distance_km: 0,
          transport_legs: 0,
          transport_days: 0,
          transport_cost_usd: 0,
          accommodation_cost_usd: 0,
          food_cost_usd: 0,
          activity_cost_usd: 0,
          visa_cost_usd: 0,
          total_estimated_cost_usd: 0,
          countries_visited: 0,
          regions_visited: 0,
          peak_season_days: 0,
          off_season_days: 0,
          backtracking_index: 1,
        },
        warnings: [],
        blockViolations: [
          {
            constraint_id: "HC-01",
            severity: "BLOCK",
            message: "Altitude jump",
            affected_visit_ids: ["v1", "v2"],
          },
          {
            constraint_id: "HC-02",
            severity: "BLOCK",
            message: "Visa overstay",
            affected_visit_ids: ["v1"],
          },
        ],
        recommendations: [],
        blocked: true,
      },
    });
    render(<StatusBar />);
    // BLOCK indicator button (aria-label "2 blocking violations")
    expect(screen.getByLabelText(/2\s+blocking\s+violations/)).toBeInTheDocument();
    expect(screen.getByText(/BLOCK/)).toBeInTheDocument();
  });
});
