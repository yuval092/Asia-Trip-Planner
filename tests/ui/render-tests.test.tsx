// @vitest-environment jsdom
//
// render-tests.test.tsx — Bug-hunt-driven render tests.
//
// Background: the user correctly pointed out that the test suite passed
// even though the app had a runtime error in MapView (`visits` used
// before initialization). The root cause was that no test actually
// *rendered* MapView — most tests just called store actions directly.
//
// This file renders the previously-untested UI components and verifies
// they don't crash and produce the expected DOM. Each test below
// would have caught (or did catch) a real bug:
//
//   • MapView render → catches hook-order / leaflet-mock issues
//   • RegionDetailView sub-tab clicks → catches JSX structure bugs
//   • AnalysisView sub-section switching → catches sub-sidebar wiring bugs
//   • TopBar itinerary date picker → catches the missing date input
//   • Sidebar 5-section layout → catches section reorg regressions
//   • SettingsView Festival Tiers → catches the untested "festivals" tab
//
// Mocks: framer-motion / recharts / sonner / next-themes are mocked so
// heavy children render as plain divs / no-ops. Leaflet + react-leaflet
// are mocked so MapView's dynamic import resolves to stub components
// that don't depend on browser-only APIs.

import { describe, it, expect, beforeEach, vi } from "vitest";
import "./setup";
import { useReducer, useEffect } from "react";

// ── Mocks ────────────────────────────────────────────────────────────────

// framer-motion — strip non-DOM props (layoutId, transition, initial, animate,
// exit, whileHover, etc.) before spreading onto the underlying DOM element.
// Without this filtering, React warns "React does not recognize the `layoutId`
// prop on a DOM element" — harmless in dev but noisy.
vi.mock("framer-motion", () => {
  const strip = (props: Record<string, any>) => {
    const {
      layoutId, transition, initial, animate, exit, whileHover, whileTap,
      whileFocus, whileDrag, whileInView, onViewportEnter, onViewportLeave,
      viewport, variants, drag, dragConstraints, dragElastic, dragMomentum,
      dragSnapToOrigin, dragTransition, layout, layoutScroll, layoutDependency,
      ...rest
    } = props;
    return rest;
  };
  const motion = new Proxy(
    {},
    {
      get: () => ({ children, ...props }: any) => {
        const Tag = props.as ?? "div";
        const clean = strip(props);
        // Remove `as` so React doesn't warn about unknown DOM attr.
        delete clean.as;
        return <Tag {...clean}>{children}</Tag>;
      },
    },
  );
  return {
    motion,
    AnimatePresence: ({ children }: any) => <>{children}</>,
    useReducedMotion: () => false,
  };
});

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
  ReferenceArea: () => null,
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
  resolveShareLink: vi.fn().mockResolvedValue({
    trip: { visits: [], startDate: "2027-01-01", settings: {}, name: "test" },
  }),
  exportICal: vi.fn().mockResolvedValue(undefined),
}));

// leaflet — MapView calls `require("leaflet")` and uses `L.divIcon(...)`.
// Provide a stub with the only method MapView actually uses.
vi.mock("leaflet", () => {
  const stub = {
    divIcon: ({ html, className, iconSize, iconAnchor, popupAnchor }: any) => ({
      html, className, iconSize, iconAnchor, popupAnchor,
    }),
  };
  return { default: stub, ...stub };
});

// react-leaflet — MapView dynamically imports MapContainer, TileLayer,
// CircleMarker, Polyline, Tooltip, Marker, and useMap. Provide stub
// components that render children but call the `ref` prop with a fake
// map so MapView's ref-callback (which calls m.invalidateSize) doesn't
// blow up.
const fakeMap = {
  getContainer: () => ({ fake: true }),
  invalidateSize: () => {},
  setView: () => {},
  fitBounds: () => {},
  zoomIn: () => {},
  zoomOut: () => {},
  getZoom: () => 4,
};
vi.mock("react-leaflet", () => ({
  MapContainer: ({ children, ref }: any) => {
    // react-leaflet v5 calls the ref with the Leaflet Map instance.
    if (typeof ref === "function") ref(fakeMap);
    else if (ref && typeof ref === "object") ref.current = fakeMap;
    return <div data-testid="leaflet-map">{children}</div>;
  },
  TileLayer: () => null,
  CircleMarker: () => null,
  Polyline: () => null,
  Tooltip: ({ children }: any) => <div>{children}</div>,
  Marker: ({ children }: any) => <div>{children}</div>,
  useMap: () => fakeMap,
}));

// next/dynamic — MapView uses `dynamic(() => loadLeaflet().then(...))` to
// lazy-load react-leaflet components. The real `next/dynamic` wraps the
// loaded component in a forwardRef boundary that *does* forward refs, but
// only after the dynamic import resolves. In the test environment, the
// import resolves synchronously (since react-leaflet is mocked), but the
// wrapper still defers the ref callback to a microtask — which means
// MapView's `setTimeout(() => m.invalidateSize(), 100)` fires before `m`
// is set to fakeMap, producing an unhandled "m.invalidateSize is not a
// function" error after the test completes.
//
// Mock `next/dynamic` to call the loader synchronously and return the
// loaded component directly (no wrapper), so the ref is forwarded
// immediately. This matches the production behaviour once the chunk has
// loaded.
vi.mock("next/dynamic", () => {
  const dynamic = (loader: () => Promise<any>, options?: any) => {
    let cached: any = null;
    const Loading = options?.loading ?? (() => null);
    const DynamicWrapper: any = (props: any) => {
      const [, force] = useReducer((n: number) => n + 1, 0);
      useEffect(() => {
        if (cached) return;
        loader().then((mod: any) => {
          cached = mod.default ?? mod;
          force();
        });
      }, []);
      if (!cached) return <Loading />;
      const Comp = cached;
      return <Comp {...props} />;
    };
    return DynamicWrapper;
  };
  return { default: dynamic, dynamic };
});

// ── Imports (after mocks) ────────────────────────────────────────────────
import { render, screen, fireEvent } from "@testing-library/react";
import { MapView } from "@/components/views/MapView";
import { RegionDetailView } from "@/components/views/RegionDetailView";
import { AnalysisView } from "@/components/views/AnalysisView";
import { TopBar } from "@/components/shell/TopBar";
import { Sidebar } from "@/components/shell/Sidebar";
import { SettingsView } from "@/components/views/SettingsView";
import { useUIStore } from "@/stores/uiStore";
import { useItineraryStore } from "@/stores/itineraryStore";
import { useScoreStore, computeScoreNow } from "@/stores/scoreStore";
import { useDataOverridesStore } from "@/stores/dataOverridesStore";
import { invalidateEffectiveData } from "@/lib/data/effective";
import { DEFAULT_SETTINGS } from "@/types";
import type { ScoreResult } from "@/types";

// ── Helpers ──────────────────────────────────────────────────────────────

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
    activeView: "map",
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

/** Synchronously compute the score and push the result into the score store. */
function syncScore(): ScoreResult {
  const { visits, tripStartDate, settings } = useItineraryStore.getState();
  const result = computeScoreNow(visits, tripStartDate, settings);
  useScoreStore.setState({ result, isComputing: false, lastRecomputeAt: Date.now() });
  return result;
}

// ── Tests ────────────────────────────────────────────────────────────────

describe("Render tests — bug-hunt coverage", () => {
  beforeEach(() => {
    resetStores();
  });

  // ── 1. MapView ───────────────────────────────────────────────────────
  describe("MapView", () => {
    it("renders without crashing when no visits exist", () => {
      // Before the visits-before-init fix, this test would have thrown:
      //   ReferenceError: Cannot access 'visits' before initialization
      // because the useEffect dependency referenced `visits` before its
      // useState declaration.
      const { container } = render(<MapView />);
      expect(container).toBeTruthy();
      // The map mode toggle (Planning / Itinerary) is always rendered.
      expect(screen.getByRole("button", { name: /Planning/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Itinerary/i })).toBeInTheDocument();
    });

    it("renders without crashing when visits exist", () => {
      useItineraryStore.getState().addVisit("TH-C", 7);
      useItineraryStore.getState().addVisit("TH-N", 7);
      syncScore();
      const { container } = render(<MapView />);
      expect(container).toBeTruthy();
      // Map mode auto-switches to "itinerary" when visits exist.
      // (The auto-switch runs in a useEffect, so we just check the buttons
      // remain present — not the active state.)
      expect(screen.getByRole("button", { name: /Planning/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Itinerary/i })).toBeInTheDocument();
    });

    it("renders the floating zoom controls", () => {
      render(<MapView />);
      expect(screen.getByRole("button", { name: /Zoom in/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Zoom out/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Fit all visited/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Recenter/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Tile layers/i })).toBeInTheDocument();
    });
  });

  // ── 2. RegionDetailView sub-tab sidebar ──────────────────────────────
  describe("RegionDetailView sub-tabs", () => {
    it("renders all 10 sub-tab buttons in the left sidebar", () => {
      useUIStore.setState({ selectedRegionId: "TH-C" });
      render(<RegionDetailView />);
      // Each sub-tab button has a data-testid="subtab-<key>" anchor.
      const expectedTabs = [
        "overview", "images", "weather", "activities", "costs",
        "social", "health", "festivals", "transport", "visa",
      ];
      for (const key of expectedTabs) {
        const btn = screen.getByTestId(`subtab-${key}`);
        expect(btn).toBeInTheDocument();
      }
    });

    it("shows the empty-state when no region is selected", () => {
      useUIStore.setState({ selectedRegionId: null });
      render(<RegionDetailView />);
      expect(screen.getByText(/Select a region to view details/i)).toBeInTheDocument();
    });

    it("switches to the Weather sub-tab on click", () => {
      useUIStore.setState({ selectedRegionId: "TH-C" });
      render(<RegionDetailView />);
      // Initially the Overview tab is active. The "Overview" label appears
      // in both the sub-tab button and the Section heading, so use getAllByText.
      expect(screen.getAllByText("Overview").length).toBeGreaterThan(0);
      // Click the Weather sub-tab.
      fireEvent.click(screen.getByTestId("subtab-weather"));
      // The Weather section heading should now appear.
      expect(screen.getByText("Weather Year-Round")).toBeInTheDocument();
    });

    it("switches to the Festivals sub-tab on click", () => {
      useUIStore.setState({ selectedRegionId: "TH-C" });
      render(<RegionDetailView />);
      fireEvent.click(screen.getByTestId("subtab-festivals"));
      // Either the festivals section heading or a "No festival data" empty state.
      const festivalsHeading = screen.queryByText(/Festivals \(\d+\)/i);
      const noData = screen.queryByText(/No festival data/i);
      expect(festivalsHeading || noData).toBeTruthy();
    });
  });

  // ── 3. AnalysisView sub-section switching ────────────────────────────
  describe("AnalysisView sub-section switching", () => {
    it("renders all 4 sub-section buttons in the sidebar", () => {
      render(<AnalysisView />);
      // The four sub-section buttons are present (each label appears once
      // in the sidebar <button> and once in the mobile <option>).
      expect(screen.getAllByText("Overview").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("Weather").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("Transport").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("Budget").length).toBeGreaterThanOrEqual(1);
    });

    it("starts on the Overview sub-section (empty state when no visits)", () => {
      render(<AnalysisView />);
      expect(screen.getByText(/No analysis yet/i)).toBeInTheDocument();
    });

    it("switches to Weather sub-section on click", () => {
      useItineraryStore.getState().addVisit("TH-C", 7);
      syncScore();
      render(<AnalysisView />);
      // Click the Weather sidebar button (the first match — the desktop sidebar
      // button is rendered before the mobile <option>).
      fireEvent.click(screen.getAllByText("Weather")[0]);
      // WeatherView renders the "Weather Plan" heading when visits exist.
      expect(screen.getByText(/Weather Plan/i)).toBeInTheDocument();
    });

    it("switches to Transport sub-section on click", () => {
      useItineraryStore.getState().addVisit("TH-C", 7);
      useItineraryStore.getState().addVisit("TH-N", 7);
      syncScore();
      render(<AnalysisView />);
      fireEvent.click(screen.getAllByText("Transport")[0]);
      expect(screen.getByText(/Cost Breakdown/i)).toBeInTheDocument();
    });

    it("switches to Budget sub-section and shows the what-if panel", () => {
      useItineraryStore.getState().addVisit("TH-C", 7);
      useItineraryStore.getState().addVisit("TH-N", 7);
      syncScore();
      render(<AnalysisView />);
      fireEvent.click(screen.getAllByText("Budget")[0]);
      expect(screen.getByText(/What-if: Extend by 1 Week/i)).toBeInTheDocument();
    });
  });

  // ── 4. TopBar itinerary date picker ──────────────────────────────────
  describe("TopBar itinerary date picker", () => {
    it("shows a date input in the itinerary view", () => {
      useUIStore.setState({ activeView: "itinerary" });
      render(<TopBar />);
      // The date input is rendered with a "Start:" label.
      const dateLabel = screen.getByText(/Start:/i);
      expect(dateLabel).toBeInTheDocument();
      // The input itself is type=date and bound to tripStartDate.
      const dateInput = dateLabel.parentElement?.querySelector('input[type="date"]');
      expect(dateInput).not.toBeNull();
      expect(dateInput?.getAttribute("value")).toBe("2027-02-20");
    });

    it("shows a date input in the map view too", () => {
      useUIStore.setState({ activeView: "map" });
      render(<TopBar />);
      const dateLabel = screen.getByText(/Start:/i);
      expect(dateLabel).toBeInTheDocument();
      const dateInput = dateLabel.parentElement?.querySelector('input[type="date"]');
      expect(dateInput).not.toBeNull();
    });

    it("does not show the date input in the settings view", () => {
      useUIStore.setState({ activeView: "settings" });
      render(<TopBar />);
      expect(screen.queryByText(/Start:/i)).not.toBeInTheDocument();
    });

    it("shows the Add Region button in the itinerary view", () => {
      useUIStore.setState({ activeView: "itinerary" });
      render(<TopBar />);
      // The Add Region button (navigates to the regions-browser).
      expect(screen.getByRole("button", { name: /Add Region/i })).toBeInTheDocument();
    });

    it("updates tripStartDate when the date input changes", () => {
      useUIStore.setState({ activeView: "itinerary" });
      render(<TopBar />);
      const dateLabel = screen.getByText(/Start:/i);
      const dateInput = dateLabel.parentElement?.querySelector('input[type="date"]') as HTMLInputElement;
      expect(dateInput).toBeTruthy();
      fireEvent.change(dateInput, { target: { value: "2027-06-01" } });
      expect(useItineraryStore.getState().tripStartDate).toBe("2027-06-01");
    });
  });

  // ── 5. Sidebar 5-section layout ──────────────────────────────────────
  describe("Sidebar 5-section layout", () => {
    it("renders all 5 section headings (Discover, Plan, Data Sources, Tools, Admin)", () => {
      render(<Sidebar />);
      // The desktop sidebar shows all 5 section titles.
      expect(screen.getByText("Discover")).toBeInTheDocument();
      expect(screen.getByText("Plan")).toBeInTheDocument();
      expect(screen.getByText("Data Sources")).toBeInTheDocument();
      expect(screen.getByText("Tools")).toBeInTheDocument();
      expect(screen.getByText("Admin")).toBeInTheDocument();
    });

    it("renders the correct nav items per section", () => {
      render(<Sidebar />);
      // Discover: Map, Regions ("Regions" also appears in Data Sources,
      // so use getAllByText).
      expect(screen.getByText("Map")).toBeInTheDocument();
      expect(screen.getAllByText("Regions").length).toBeGreaterThanOrEqual(1);
      // Plan: Itinerary, Analysis
      expect(screen.getAllByText("Itinerary").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("Analysis").length).toBeGreaterThanOrEqual(1);
      // Data Sources: 9 items — check a few unique ones.
      expect(screen.getByText("Festivals")).toBeInTheDocument();
      expect(screen.getByText("Costs")).toBeInTheDocument();
      expect(screen.getByText("Visas")).toBeInTheDocument();
      expect(screen.getByText("Activities")).toBeInTheDocument();
      expect(screen.getByText("Social Scene")).toBeInTheDocument();
      expect(screen.getByText("Health")).toBeInTheDocument();
      // Tools: AI Assistant, Optimize, Examples, Compare
      expect(screen.getByText("AI Assistant")).toBeInTheDocument();
      expect(screen.getByText("Optimize")).toBeInTheDocument();
      expect(screen.getAllByText("Examples").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("Compare").length).toBeGreaterThanOrEqual(1);
      // Admin: Settings, Docs
      expect(screen.getAllByText("Settings").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("Docs").length).toBeGreaterThanOrEqual(1);
    });

    it("clicking a nav item calls setView", () => {
      render(<Sidebar />);
      // Click "Itinerary" in the sidebar.
      const itineraryBtn = screen.getAllByText("Itinerary")[0].closest("button");
      expect(itineraryBtn).not.toBeNull();
      fireEvent.click(itineraryBtn!);
      expect(useUIStore.getState().activeView).toBe("itinerary");
    });

    it("renders the brand logo <img>", () => {
      const { container } = render(<Sidebar />);
      const logo = container.querySelector('img[src="/logo-icon.svg"]');
      expect(logo).not.toBeNull();
    });
  });

  // ── 6. SettingsView Festival Tiers section ──────────────────────────
  describe("SettingsView Festival Tiers section", () => {
    it("renders the Festival Tiers tab in the sidebar", () => {
      render(<SettingsView />);
      // "Festival Tiers" appears in both the desktop sidebar button AND
      // the mobile <select> <option>. Use getAllByText.
      expect(screen.getAllByText("Festival Tiers").length).toBeGreaterThanOrEqual(1);
    });

    it("switches to the Festival Tiers tab and shows the 3 tier sliders", () => {
      render(<SettingsView />);
      // Click the Festival Tiers tab in the sub-sidebar (the desktop button
      // is rendered first, so [0] is the sidebar entry).
      fireEvent.click(screen.getAllByText("Festival Tiers")[0]);
      // The Festival Tier Weights heading is now visible.
      expect(screen.getByText(/Festival Tier Weights/i)).toBeInTheDocument();
      // The three tier labels are present.
      expect(screen.getByText("Tier 1 (Major)")).toBeInTheDocument();
      expect(screen.getByText("Tier 2 (Regional)")).toBeInTheDocument();
      expect(screen.getByText("Tier 3 (Local)")).toBeInTheDocument();
    });

    it("shows the Reset Festival Weights button on the Festival Tiers tab", () => {
      render(<SettingsView />);
      fireEvent.click(screen.getAllByText("Festival Tiers")[0]);
      expect(screen.getByRole("button", { name: /Reset Festival Weights/i })).toBeInTheDocument();
    });

    it("clicking Reset Festival Weights restores the default tier weights", () => {
      render(<SettingsView />);
      fireEvent.click(screen.getAllByText("Festival Tiers")[0]);
      // Manually change a weight first.
      useItineraryStore.getState().setSettings({
        festival_weights: { tier1: 0.5, tier2: 0.5, tier3: 0.5 },
      });
      // Click reset.
      fireEvent.click(screen.getByRole("button", { name: /Reset Festival Weights/i }));
      const weights = useItineraryStore.getState().settings.festival_weights;
      expect(weights.tier1).toBeCloseTo(1.0, 5);
      expect(weights.tier2).toBeCloseTo(0.7, 5);
      expect(weights.tier3).toBeCloseTo(0.4, 5);
    });
  });

  // ── 7. HealthDataEditor (smoke) ─────────────────────────────────────
  // HealthDataEditor was listed in the bug-hunt scope (item 10). It uses
  // the effective data bundle for 57 regions and lets the user override
  // health_risk_score / health_score per region. This smoke test confirms
  // it renders without crashing and shows the first region's data.
  describe("HealthDataEditor (smoke)", () => {
    it("renders without crashing and shows the region list", async () => {
      const { HealthDataEditor } = await import("@/components/data/HealthDataEditor");
      const { container } = render(<HealthDataEditor />);
      expect(container).toBeTruthy();
      // The editor's intro paragraph mentions "57 regions".
      expect(screen.getByText(/57 regions/i)).toBeInTheDocument();
    });
  });

  // ── 8. Keyboard shortcut handler (page.tsx) ────────────────────────
  // bug-hunt-tests: The keyboard handler in src/app/page.tsx previously
  // compared `e.key === "z"` without normalising case. On Windows/Linux,
  // Ctrl+Shift+Z produces e.key === "Z" (uppercase), so redo via
  // Ctrl+Shift+Z silently failed. Same for "s" vs "S" (Settings shortcut).
  // The fix normalises e.key to lowercase for letter comparisons.
  // These tests render the Home component (which registers the keyboard
  // handler in a useEffect) and dispatch KeyboardEvents on window to
  // verify the handler responds correctly to both cases.
  describe("Keyboard shortcut handler (page.tsx)", () => {
    it("triggers redo on Ctrl+Shift+Z with uppercase 'Z' (Windows/Linux behavior)", async () => {
      // Set up: add 2 visits, then undo one so redo has something to restore.
      useItineraryStore.getState().addVisit("TH-C", 7);
      useItineraryStore.getState().addVisit("TH-N", 7);
      expect(useItineraryStore.getState().visits.length).toBe(2);
      useItineraryStore.getState().undo();
      expect(useItineraryStore.getState().visits.length).toBe(1);

      // Render Home — the keyboard handler is registered in a useEffect.
      const Home = (await import("@/app/page")).default;
      const { unmount } = render(<Home />);

      // Dispatch Ctrl+Shift+Z with UPPERCASE "Z" (as Windows produces).
      // Before the fix, this would NOT trigger redo because "Z" !== "z".
      window.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Z", shiftKey: true, ctrlKey: true }),
      );

      // Redo should have been called — visits back to 2.
      expect(useItineraryStore.getState().visits.length).toBe(2);
      unmount();
    });

    it("triggers undo on Ctrl+Z (lowercase 'z')", async () => {
      useItineraryStore.getState().addVisit("TH-C", 7);
      useItineraryStore.getState().addVisit("TH-N", 7);
      expect(useItineraryStore.getState().visits.length).toBe(2);

      const Home = (await import("@/app/page")).default;
      const { unmount } = render(<Home />);

      window.dispatchEvent(
        new KeyboardEvent("keydown", { key: "z", ctrlKey: true }),
      );

      expect(useItineraryStore.getState().visits.length).toBe(1);
      unmount();
    });

    it("triggers settings view on 'S' key (lowercase)", async () => {
      const Home = (await import("@/app/page")).default;
      const { unmount } = render(<Home />);
      expect(useUIStore.getState().activeView).toBe("map");

      window.dispatchEvent(new KeyboardEvent("keydown", { key: "s" }));

      expect(useUIStore.getState().activeView).toBe("settings");
      unmount();
    });

    it("triggers settings view on Shift+S (uppercase 'S')", async () => {
      const Home = (await import("@/app/page")).default;
      const { unmount } = render(<Home />);
      expect(useUIStore.getState().activeView).toBe("map");

      // Before the fix, "S" (uppercase) would NOT trigger the settings
      // shortcut because the old code checked `e.key === "s"` only.
      window.dispatchEvent(
        new KeyboardEvent("keydown", { key: "S", shiftKey: true }),
      );

      expect(useUIStore.getState().activeView).toBe("settings");
      unmount();
    });

    it("opens the command palette on Ctrl+K", async () => {
      const Home = (await import("@/app/page")).default;
      const { unmount } = render(<Home />);
      expect(useUIStore.getState().commandPaletteOpen).toBe(false);

      window.dispatchEvent(
        new KeyboardEvent("keydown", { key: "k", ctrlKey: true }),
      );

      expect(useUIStore.getState().commandPaletteOpen).toBe(true);
      unmount();
    });
  });
});
