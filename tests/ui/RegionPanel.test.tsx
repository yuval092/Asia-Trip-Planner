// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from "vitest";
import "./setup";

// Mock framer-motion and recharts so the panel renders without a real SVG/canvas.
vi.mock("framer-motion", () => ({
  motion: {
    div: ({ children, ...props }: any) => <div {...props}>{children}</div>,
  },
  AnimatePresence: ({ children }: any) => <>{children}</>,
}));

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: any) => <div>{children}</div>,
  RadarChart: () => null,
  PolarGrid: () => null,
  PolarAngleAxis: () => null,
  Radar: () => null,
}));

import { render, screen } from "@testing-library/react";
import { RegionPanel } from "@/components/shell/RegionPanel";
import { useUIStore } from "@/stores/uiStore";
import { useItineraryStore } from "@/stores/itineraryStore";

function resetStores() {
  useUIStore.setState({
    selectedRegionId: null,
    regionPanelOpen: false,
    hiddenRegions: new Set(),
  });
  useItineraryStore.setState({
    tripStartDate: "2027-02-20",
    visits: [],
    history: [[]],
    historyIndex: 0,
    settings: useItineraryStore.getState().settings,
  });
}

describe("RegionPanel component (v5)", () => {
  beforeEach(() => {
    resetStores();
  });

  it("Test 1: renders region name when a region is selected", () => {
    useUIStore.getState().openRegionPanel("TH-C");
    render(<RegionPanel />);
    // Region name + region_id shown in header
    expect(screen.getAllByText(/Central Thailand/)[0]).toBeInTheDocument();
    expect(screen.getByText(/TH-C/)).toBeInTheDocument();
  });

  it("Test 2: shows 'Add to Itinerary' button", () => {
    useUIStore.getState().openRegionPanel("TH-N");
    render(<RegionPanel />);
    expect(screen.getByRole("button", { name: /Add to Itinerary/i })).toBeInTheDocument();
  });

  it("Test 3: shows 'Hide from map' button (v5)", () => {
    useUIStore.getState().openRegionPanel("VN-C");
    render(<RegionPanel />);
    expect(screen.getByRole("button", { name: /Hide from map/i })).toBeInTheDocument();
  });

  it("Test 4: shows 'Full Details' button (v5)", () => {
    useUIStore.getState().openRegionPanel("JP-HC");
    render(<RegionPanel />);
    expect(screen.getByRole("button", { name: /Full Details/i })).toBeInTheDocument();
  });
});
