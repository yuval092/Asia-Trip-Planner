// @vitest-environment jsdom
//
// task7-score-ui — smoke tests for the unified AnalysisView.
//
// Confirms that:
//   • The AnalysisView renders its sub-sidebar with Overview / Weather /
//     Transport / Budget entries.
//   • Switching to each sub-section mounts the corresponding child view.
//   • The Overview section surfaces the new "Insights" and "Smart
//     Suggestions" panels required by Task 7.
//   • The keyboard-shortcut "3" navigates to the "analysis" view (via the
//     viewMap in page.tsx — exercised here indirectly via setView).
//   • The "What-if extend by 1 week" panel appears in the Budget sub-section.

import { describe, it, expect, beforeEach, vi } from "vitest";
import "./setup";

// ── Mocks ────────────────────────────────────────────────────────────────
vi.mock("framer-motion", () => ({
  motion: {
    div: ({ children, ...props }: any) => <div {...props}>{children}</div>,
    span: ({ children, ...props }: any) => <span {...props}>{children}</span>,
  },
  AnimatePresence: ({ children }: any) => <>{children}</>,
  useReducedMotion: () => false,
}));

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: any) => <div>{children}</div>,
  RadarChart: () => null,
  PolarGrid: () => null,
  PolarAngleAxis: () => null,
  PolarRadiusAxis: () => null,
  Radar: () => null,
  LineChart: () => null,
  Line: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
  CartesianGrid: () => null,
  BarChart: () => null,
  Bar: () => null,
  Cell: () => null,
  PieChart: () => null,
  Pie: () => null,
  Legend: () => null,
  AreaChart: () => null,
  Area: () => null,
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    loading: vi.fn(),
  },
  Toaster: () => null,
}));

vi.mock("next-themes", () => ({
  useTheme: () => ({
    theme: "light",
    setTheme: vi.fn(),
    resolvedTheme: "light",
    themes: ["light", "dark"],
  }),
  ThemeProvider: ({ children }: any) => <>{children}</>,
}));

vi.mock("@/lib/api", () => ({
  saveTripToCloud: vi.fn().mockResolvedValue({ id: "test-trip-id" }),
  createShareLink: vi.fn().mockResolvedValue({ shortCode: "TESTCODE" }),
  resolveShareLink: vi.fn().mockResolvedValue({ trip: { visits: [], startDate: "2027-01-01", settings: {}, name: "test" } }),
}));

// ── Imports ──────────────────────────────────────────────────────────────
import { render, screen, fireEvent } from "@testing-library/react";
import { useItineraryStore } from "@/stores/itineraryStore";
import { useUIStore } from "@/stores/uiStore";
import { useScoreStore, computeScoreNow } from "@/stores/scoreStore";
import { useDataOverridesStore } from "@/stores/dataOverridesStore";
import { AnalysisView } from "@/components/views/AnalysisView";
import { invalidateEffectiveData } from "@/lib/data/effective";
import { DEFAULT_SETTINGS } from "@/types";
import type { ScoreResult } from "@/types";

function emptyResult(): ScoreResult {
  return {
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
  };
}

function resetStores() {
  useItineraryStore.setState({
    tripStartDate: "2027-02-20",
    visits: [],
    history: [[]],
    historyIndex: 0,
    settings: {
      ...DEFAULT_SETTINGS,
      weights: { ...DEFAULT_SETTINGS.weights },
      activity_interests: { ...DEFAULT_SETTINGS.activity_interests },
      constraint_overrides: {},
    },
  });
  useUIStore.setState({
    activeView: "analysis",
    viewMode: "map",
    sidebarCollapsed: false,
    mobileNavOpen: false,
    commandPaletteOpen: false,
    selectedRegionId: null,
    isSettingsOpen: false,
    isRegionDetailOpen: false,
    regionPanelOpen: false,
    showWeatherOverlay: true,
    showTransportLayer: false,
    tileLayer: "light",
    legendCollapsed: false,
    mapMode: "planning",
    hiddenRegions: new Set<string>(),
    hiddenDefaultsApplied: true,
    mapCenter: { lat: 22, lng: 100 },
    mapZoom: 4,
    isOptimizing: false,
    optimizeProgress: 0,
    optimizeBestScore: 0,
    compareMode: false,
    savedItineraries: [],
  });
  useScoreStore.setState({
    result: emptyResult(),
    isComputing: false,
    lastRecomputeAt: 0,
    bestSeen: null,
    bestSeenVisits: null,
  });
  useDataOverridesStore.setState({
    weather: {}, regions: {}, transport: {}, festivals: {},
    festivalAdded: [], festivalRemoved: [],
    costs: {}, visas: {}, activity: {}, social: {},
  });
  invalidateEffectiveData();
}

function syncScore(): ScoreResult {
  const { visits, tripStartDate, settings } = useItineraryStore.getState();
  const result = computeScoreNow(visits, tripStartDate, settings);
  useScoreStore.setState({ result, isComputing: false, lastRecomputeAt: Date.now() });
  return result;
}

describe("AnalysisView (task7-score-ui)", () => {
  beforeEach(() => {
    resetStores();
  });

  it("renders the sub-sidebar with Overview / Weather / Transport / Budget", () => {
    render(<AnalysisView />);
    // The four sub-section buttons should all be present.
    expect(screen.getByText("Overview")).toBeInTheDocument();
    expect(screen.getByText("Weather")).toBeInTheDocument();
    expect(screen.getByText("Transport")).toBeInTheDocument();
    expect(screen.getByText("Budget")).toBeInTheDocument();
  });

  it("shows the empty-state when there are no visits", () => {
    render(<AnalysisView />);
    expect(screen.getByText(/No analysis yet/i)).toBeInTheDocument();
  });

  it("renders Insights + Smart Suggestions panels on Overview when visits exist", () => {
    // Build a small itinerary so Overview has data to summarise.
    useItineraryStore.getState().addVisit("TH-C", 7);
    useItineraryStore.getState().addVisit("TH-N", 7);
    syncScore();

    render(<AnalysisView />);

    // Total Score hero is present.
    expect(screen.getByText("Total Score")).toBeInTheDocument();
    // New Insights panel.
    expect(screen.getByText("Insights")).toBeInTheDocument();
    // New Smart Suggestions panel (may be empty list, but the heading shows).
    expect(screen.getByText("Smart Suggestions")).toBeInTheDocument();
    // Insight titles required by Task 7.
    expect(screen.getByText("Biggest strength")).toBeInTheDocument();
    expect(screen.getByText("Biggest weakness")).toBeInTheDocument();
    expect(screen.getByText("Peak-season coverage")).toBeInTheDocument();
    expect(screen.getByText("Transport budget share")).toBeInTheDocument();
    expect(screen.getByText("Constraint violations")).toBeInTheDocument();
  });

  it("switches to the Budget sub-section and shows the 'What-if extend by 1 week' panel", () => {
    useItineraryStore.getState().addVisit("TH-C", 7);
    useItineraryStore.getState().addVisit("TH-N", 7);
    syncScore();

    render(<AnalysisView />);

    // Click the Budget sub-section button.
    const budgetButton = screen.getAllByText("Budget")[0];
    fireEvent.click(budgetButton);

    // The new what-if panel must appear.
    expect(screen.getByText(/What-if: Extend by 1 Week/i)).toBeInTheDocument();
    // And the Apply button.
    expect(screen.getByText(/Apply: Extend last stop by 7 days/i)).toBeInTheDocument();
  });

  it("switches to the Weather sub-section", () => {
    useItineraryStore.getState().addVisit("TH-C", 7);
    syncScore();

    render(<AnalysisView />);
    const weatherButton = screen.getAllByText("Weather")[0];
    fireEvent.click(weatherButton);
    // WeatherView renders its header "🌤️ Weather Plan" when visits exist.
    expect(screen.getByText(/Weather Plan/i)).toBeInTheDocument();
  });

  it("switches to the Transport sub-section", () => {
    useItineraryStore.getState().addVisit("TH-C", 7);
    useItineraryStore.getState().addVisit("TH-N", 7);
    syncScore();

    render(<AnalysisView />);
    const transportButton = screen.getAllByText("Transport")[0];
    fireEvent.click(transportButton);
    // TransportView renders "Cost Breakdown" heading when ≥ 2 visits exist.
    expect(screen.getByText(/Cost Breakdown/i)).toBeInTheDocument();
  });

  it("the analysis AppView is wired into the type system and uiStore", () => {
    // The new view should be a valid AppView value the uiStore accepts.
    useUIStore.getState().setView("analysis");
    expect(useUIStore.getState().activeView).toBe("analysis");
  });

  // ── tasks5-11 — additional coverage for the AnalysisView sub-sections ──

  it("tasks5-11: sub-sidebar exposes exactly 4 sub-section buttons", () => {
    render(<AnalysisView />);
    // Each sub-section is rendered as a <button> in the sub-sidebar (plus a
    // <option> in the mobile <select>). The four labels are unique.
    const overview = screen.getAllByText("Overview");
    const weather = screen.getAllByText("Weather");
    const transport = screen.getAllByText("Transport");
    const budget = screen.getAllByText("Budget");
    // At least one of each label is present.
    expect(overview.length).toBeGreaterThanOrEqual(1);
    expect(weather.length).toBeGreaterThanOrEqual(1);
    expect(transport.length).toBeGreaterThanOrEqual(1);
    expect(budget.length).toBeGreaterThanOrEqual(1);
    // The sub-sidebar buttons are <button> elements; verify count via role.
    const navButtons = screen.getAllByRole("button").filter((b) =>
      ["Overview", "Weather", "Transport", "Budget"].some(
        (label) => b.textContent === label,
      ),
    );
    // 4 desktop buttons + 0 from mobile (mobile is a <select>, not buttons).
    expect(navButtons.length).toBe(4);
  });

  it("tasks5-11: Insights panel surfaces the strongest and weakest sub-score labels", () => {
    // Build an itinerary whose sub-scores differ enough that "strongest" and
    // "weakest" can be identified deterministically. Two Thai regions with
    // a transport leg between them — the transport sub-score will be high
    // (cheap, short land leg) while others may be lower.
    useItineraryStore.getState().addVisit("TH-C", 7);
    useItineraryStore.getState().addVisit("TH-N", 7);
    const result = syncScore();

    render(<AnalysisView />);

    // The Insights panel must contain both the "Biggest strength" and
    // "Biggest weakness" headings, plus the strongest/weakest sub-score label.
    const subScores: Array<[string, number]> = [
      ["Weather", result.weather],
      ["Transport", result.transport],
      ["Cost", result.cost],
      ["Social", result.social],
      ["Activity", result.activity],
      ["Diversity", result.diversity],
      ["Risk", result.risk],
      ["Festival", result.festival],
      ["Visa", result.visa],
    ];
    const strongest = subScores.reduce((a, b) => (b[1] > a[1] ? b : a), subScores[0]);
    const weakest = subScores.reduce((a, b) => (b[1] < a[1] ? b : a), subScores[0]);

    // Find the InsightRow whose heading is "Biggest strength" — its body
    // must include the strongest sub-score's label.
    const strengthHeading = screen.getByText("Biggest strength");
    const strengthRow = strengthHeading.closest("div.flex-1") ?? strengthHeading.parentElement;
    expect(strengthRow).not.toBeNull();
    expect(strengthRow!.textContent).toContain(strongest[0]);

    // Same for the biggest weakness row.
    const weaknessHeading = screen.getByText("Biggest weakness");
    const weaknessRow = weaknessHeading.closest("div.flex-1") ?? weaknessHeading.parentElement;
    expect(weaknessRow).not.toBeNull();
    expect(weaknessRow!.textContent).toContain(weakest[0]);
  });

  it("tasks5-11: Smart Suggestions panel renders an Apply button for each visible recommendation (up to 3)", () => {
    // Use a single short visit so the scoring engine emits at least one
    // recommendation (e.g. ADD_REGION, TIMING_SHIFT, or DURATION_ADJUST).
    useItineraryStore.getState().addVisit("TH-C", 3);
    const result = syncScore();
    render(<AnalysisView />);

    // The Smart Suggestions panel heading is always rendered when visits
    // exist; the top-3 recs appear as cards with an "Apply" button each.
    const applyButtons = screen.getAllByRole("button", { name: /^Apply$/i });
    // Should match the top-3 slice (or fewer if the engine emitted fewer).
    const expected = Math.min(3, result.recommendations.length);
    expect(applyButtons.length).toBe(expected);
    expect(expected).toBeGreaterThan(0);

    // The Top-N badge must reflect the slice vs total counts.
    const badgeText = `Top ${expected} of ${result.recommendations.length}`;
    expect(screen.getByText(badgeText)).toBeInTheDocument();
  });

  it("tasks5-11: clicking 'Apply: Extend last stop by 7 days' extends the last visit's duration by 7", () => {
    useItineraryStore.getState().addVisit("TH-C", 7);
    useItineraryStore.getState().addVisit("TH-N", 7);
    syncScore();

    render(<AnalysisView />);

    // Switch to the Budget sub-section.
    fireEvent.click(screen.getAllByText("Budget")[0]);

    // The what-if panel's apply button uses the literal label.
    const extendBtn = screen.getByText(/Apply: Extend last stop by 7 days/i);
    // Snapshot the last visit's duration before clicking.
    const before = useItineraryStore.getState().visits;
    const lastBefore = before[before.length - 1];
    expect(lastBefore.duration_days).toBe(7);

    fireEvent.click(extendBtn);

    // After clicking, the last visit's duration_days should be 7 + 7 = 14.
    const after = useItineraryStore.getState().visits;
    const lastAfter = after[after.length - 1];
    expect(lastAfter.visit_id).toBe(lastBefore.visit_id);
    expect(lastAfter.duration_days).toBe(14);
  });
});
