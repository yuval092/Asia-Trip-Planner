// @vitest-environment jsdom
//
// tasks5-11 — tests for the new image gallery + lightbox in RegionDetailView.
//
// Confirms:
//   • The "Image Gallery" section renders when a region is selected.
//   • Exactly 5 thumbnail buttons are rendered, each with an accessible
//     aria-label that includes the photo index and region name.
//   • Clicking a thumbnail opens the lightbox (role="dialog", aria-modal).
//   • The lightbox shows the photo caption + Close/Prev/Next controls.
//   • Clicking Close dismisses the lightbox.
//   • Clicking Next cycles through the 5 photos and wraps around.
//
// Image URLs use picsum.photos with a region_id-derived seed — jsdom does
// not actually fetch the images, so the tests assert on the rendered DOM
// (button presence, aria-labels, dialog visibility) rather than image bytes.

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import "./setup";

// ── Mocks (copied from AnalysisView.test.tsx so the file is self-contained) ─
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
  ReferenceArea: () => null,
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

// ── Imports (after mocks) ──────────────────────────────────────────────────
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { useUIStore } from "@/stores/uiStore";
import { useItineraryStore } from "@/stores/itineraryStore";
import { useScoreStore, computeScoreNow } from "@/stores/scoreStore";
import { useDataOverridesStore } from "@/stores/dataOverridesStore";
import { RegionDetailView } from "@/components/views/RegionDetailView";
import { invalidateEffectiveData } from "@/lib/data/effective";
import { REGION_LIST } from "@/lib/data";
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
    activeView: "region-detail",
    viewMode: "map",
    sidebarCollapsed: false,
    mobileNavOpen: false,
    commandPaletteOpen: false,
    selectedRegionId: "TH-C",
    isSettingsOpen: false,
    isRegionDetailOpen: true,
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

describe("tasks5-11 — RegionDetailView image gallery + lightbox", () => {
  beforeEach(() => {
    resetStores();
  });

  afterEach(() => {
    cleanup();
  });

  it("G1: the 'Image Gallery' section renders with 5 thumbnails when a region is selected", () => {
    useUIStore.getState().selectedRegionId = "TH-C";
    render(<RegionDetailView />);

    // task5-subtabs — Image Gallery now lives in the "Images" sub-tab.
    // Click that tab so the gallery section is rendered.
    fireEvent.click(screen.getByTestId("subtab-images"));

    // The section heading is present.
    expect(screen.getByText("Image Gallery")).toBeInTheDocument();

    // The gallery grid is rendered.
    const grid = document.querySelector('[data-testid="gallery-grid"]');
    expect(grid).not.toBeNull();

    // Exactly 5 thumbnail buttons are rendered, each with an aria-label that
    // includes "View photo N of Central Thailand".
    const regionName = "Central Thailand";
    for (let i = 1; i <= 5; i++) {
      const btn = screen.getByRole("button", {
        name: new RegExp(`View photo ${i} of ${regionName}`, "i"),
      });
      expect(btn).toBeInTheDocument();
      expect(btn.getAttribute("data-testid")).toBe(`gallery-thumb-${i}`);

      // Each thumbnail contains an <img> with the right alt text.
      const img = btn.querySelector("img");
      expect(img).not.toBeNull();
      expect(img!.getAttribute("alt")).toBe(`${regionName} photo ${i}`);
      // The src must be deterministic and include the region_id + photo index.
      expect(img!.getAttribute("src")).toContain("TH-C");
      expect(img!.getAttribute("src")).toContain(`${i}`);
    }

    // The "5 photos · click any to enlarge" caption is present.
    expect(screen.getByText(/5 photos/i)).toBeInTheDocument();
  });

  it("G2: clicking a thumbnail opens the lightbox dialog", () => {
    useUIStore.getState().selectedRegionId = "TH-C";
    render(<RegionDetailView />);

    // task5-subtabs — switch to the Images sub-tab so the gallery is visible.
    fireEvent.click(screen.getByTestId("subtab-images"));

    // Initially no lightbox is rendered.
    expect(document.querySelector('[data-testid="gallery-lightbox"]')).toBeNull();

    // Click thumbnail #3.
    const thumb3 = screen.getByRole("button", {
      name: /View photo 3 of Central Thailand/i,
    });
    fireEvent.click(thumb3);

    // The lightbox is now rendered.
    const lightbox = document.querySelector('[data-testid="gallery-lightbox"]');
    expect(lightbox).not.toBeNull();
    // It has role="dialog" and aria-modal="true".
    expect(lightbox!.getAttribute("role")).toBe("dialog");
    expect(lightbox!.getAttribute("aria-modal")).toBe("true");
    expect(lightbox!.getAttribute("aria-label")).toBe("Image lightbox");

    // The caption text reflects the selected photo index.
    expect(screen.getByText(/Central Thailand · photo 3 of 5/i)).toBeInTheDocument();

    // The Close, Previous, Next buttons are present.
    expect(screen.getByRole("button", { name: /Close lightbox/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Previous photo/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Next photo/i })).toBeInTheDocument();
  });

  it("G3: clicking 'Close' dismisses the lightbox", () => {
    useUIStore.getState().selectedRegionId = "TH-C";
    render(<RegionDetailView />);

    // task5-subtabs — switch to the Images sub-tab so the gallery is visible.
    fireEvent.click(screen.getByTestId("subtab-images"));

    // Open the lightbox.
    fireEvent.click(
      screen.getByRole("button", { name: /View photo 1 of Central Thailand/i }),
    );
    expect(document.querySelector('[data-testid="gallery-lightbox"]')).not.toBeNull();

    // Click Close.
    fireEvent.click(screen.getByRole("button", { name: /Close lightbox/i }));

    // Lightbox is gone.
    expect(document.querySelector('[data-testid="gallery-lightbox"]')).toBeNull();
  });

  it("G4: clicking 'Next' cycles through all 5 photos and wraps around to photo 1", () => {
    useUIStore.getState().selectedRegionId = "TH-C";
    render(<RegionDetailView />);

    // task5-subtabs — switch to the Images sub-tab so the gallery is visible.
    fireEvent.click(screen.getByTestId("subtab-images"));

    // Open with photo 1.
    fireEvent.click(
      screen.getByRole("button", { name: /View photo 1 of Central Thailand/i }),
    );
    expect(screen.getByText(/Central Thailand · photo 1 of 5/i)).toBeInTheDocument();

    // Click Next 4 times → should land on photos 2, 3, 4, 5.
    const next = screen.getByRole("button", { name: /Next photo/i });
    for (const expected of [2, 3, 4, 5]) {
      fireEvent.click(next);
      expect(
        screen.getByText(new RegExp(`Central Thailand · photo ${expected} of 5`, "i")),
      ).toBeInTheDocument();
    }

    // Click Next once more — should wrap around to photo 1.
    fireEvent.click(next);
    expect(
      screen.getByText(/Central Thailand · photo 1 of 5/i),
    ).toBeInTheDocument();
  });

  it("G5: clicking 'Previous' from photo 1 wraps around to photo 5", () => {
    useUIStore.getState().selectedRegionId = "TH-C";
    render(<RegionDetailView />);

    // task5-subtabs — switch to the Images sub-tab so the gallery is visible.
    fireEvent.click(screen.getByTestId("subtab-images"));

    // Open with photo 1.
    fireEvent.click(
      screen.getByRole("button", { name: /View photo 1 of Central Thailand/i }),
    );

    // Click Previous — should wrap to photo 5.
    fireEvent.click(screen.getByRole("button", { name: /Previous photo/i }));
    expect(
      screen.getByText(/Central Thailand · photo 5 of 5/i),
    ).toBeInTheDocument();
  });

  it("G6: gallery is rendered for every region in the catalogue (no region breaks the section)", () => {
    // Smoke-test: render RegionDetailView for each of the 57 regions and
    // verify the gallery section + 5 thumbnails appear. Catches regressions
    // where a region_id with special characters breaks the URL builder.
    //
    // The 57-region render loop is heavier than a single-region render —
    // bump the per-test timeout to keep this stable under parallel load.
    for (const r of REGION_LIST) {
      cleanup();
      useUIStore.setState({ selectedRegionId: r.region_id });
      const { unmount } = render(<RegionDetailView />);
      // task5-subtabs — switch to the Images sub-tab so the gallery is visible.
      fireEvent.click(screen.getByTestId("subtab-images"));
      expect(screen.getByText("Image Gallery")).toBeInTheDocument();
      // 5 thumbnails present.
      const thumbs = document.querySelectorAll('[data-testid^="gallery-thumb-"]');
      expect(thumbs.length).toBe(5);
      // Each thumbnail's <img> src must contain the region_id.
      for (const thumb of Array.from(thumbs)) {
        const img = thumb.querySelector("img");
        expect(img).not.toBeNull();
        expect(img!.getAttribute("src")).toContain(r.region_id);
      }
      unmount();
    }
  }, 30000); // 30s timeout — covers 57 sequential renders under load.
});
