// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from "vitest";
import "./setup";

// Mock framer-motion (used by various shadcn primitives).
vi.mock("framer-motion", () => ({
  motion: {
    div: ({ children, ...props }: any) => <div {...props}>{children}</div>,
  },
  AnimatePresence: ({ children }: any) => <>{children}</>,
}));

// Mock the API calls used by the Share button so they don't fire network requests.
vi.mock("@/lib/api", () => ({
  saveTripToCloud: vi.fn().mockResolvedValue({ id: "test-trip-id" }),
  createShareLink: vi.fn().mockResolvedValue({ shortCode: "TESTCODE" }),
}));

// Mock sonner toast so it doesn't blow up in jsdom.
vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    loading: vi.fn(),
  },
  Toaster: () => null,
}));

import { render, screen } from "@testing-library/react";
import { ItineraryView } from "@/components/views/ItineraryView";
import { useItineraryStore } from "@/stores/itineraryStore";
import { useScoreStore } from "@/stores/scoreStore";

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
      weather: 0, transport: 0, cost: 0, social: 0, activity: 0,
      diversity: 0, risk: 0, festival: 0, visa: 0,
      auxiliary: {
        total_distance_km: 0, transport_legs: 0, transport_days: 0,
        transport_cost_usd: 0, accommodation_cost_usd: 0, food_cost_usd: 0,
        activity_cost_usd: 0, visa_cost_usd: 0, total_estimated_cost_usd: 0,
        countries_visited: 0, regions_visited: 0,
        peak_season_days: 0, off_season_days: 0, backtracking_index: 1,
      },
      warnings: [], blockViolations: [], recommendations: [],
      blocked: false,
    },
    isComputing: false,
    lastRecomputeAt: 0,
    bestSeen: null,
    bestSeenVisits: null,
  });
}

describe("ItineraryView component", () => {
  beforeEach(() => {
    resetStores();
  });

  it("Test 1: shows empty state when no visits", () => {
    render(<ItineraryView />);
    // The empty state has a heading "Your itinerary is empty"
    expect(screen.getByText(/Your itinerary is empty/i)).toBeInTheDocument();
    // And buttons to open map / load example
    expect(screen.getByRole("button", { name: /Open Map/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Load Example/i })).toBeInTheDocument();
  });

  it("Test 2: shows table with visits when visits exist", () => {
    useItineraryStore.getState().addVisit("TH-C", 7);
    useItineraryStore.getState().addVisit("TH-N", 7);
    const { container } = render(<ItineraryView />);
    // Region names appear in the table
    expect(screen.getByText("Central Thailand")).toBeInTheDocument();
    expect(screen.getByText("North Thailand")).toBeInTheDocument();
    // A table element exists
    expect(container.querySelector("table")).toBeInTheDocument();
    // The summary bar shows the word "stops" (next to the count)
    expect(screen.getByText("stops")).toBeInTheDocument();
    // The summary bar shows "days" (next to the count)
    expect(screen.getByText("days")).toBeInTheDocument();
    // The summary bar shows "countries"
    expect(screen.getByText("countries")).toBeInTheDocument();
  });

  it("Test 3: shows auto-order buttons", () => {
    useItineraryStore.getState().addVisit("TH-C", 7);
    useItineraryStore.getState().addVisit("TH-N", 7);
    render(<ItineraryView />);
    // Auto-order buttons (with their title attributes)
    expect(screen.getByTitle("Auto-order by geography")).toBeInTheDocument();
    expect(screen.getByTitle("Auto-order by weather")).toBeInTheDocument();
    expect(screen.getByTitle("Auto-order by festival")).toBeInTheDocument();
    expect(screen.getByTitle("Reverse order")).toBeInTheDocument();
  });

  it("Test 4: empty state has an Add Region button (opens dialog, not map)", () => {
    render(<ItineraryView />);
    // The new "Add Region" button is the primary brand-gradient button in
    // the empty state — it opens the AddRegionDialog instead of navigating
    // to the map view.
    expect(screen.getByRole("button", { name: /Add Region/i })).toBeInTheDocument();
  });

  it("Test 5: shows Insert + Routes buttons between consecutive visits", () => {
    useItineraryStore.getState().addVisit("TH-C", 7);
    useItineraryStore.getState().addVisit("TH-N", 7);
    render(<ItineraryView />);
    // The inter-visit row has an "Insert" button (opens AddRegionDialog)
    // and a "Routes" button (opens TransportDialog).
    expect(screen.getByRole("button", { name: /Insert/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Routes/i })).toBeInTheDocument();
  });

  it("Test 6: actions bar shows Add Region button that opens the dialog", () => {
    useItineraryStore.getState().addVisit("TH-C", 7);
    render(<ItineraryView />);
    // The actions bar has its own "Add Region" button with a tooltip.
    expect(screen.getByTitle("Add a region via the dropdown picker")).toBeInTheDocument();
  });
});
