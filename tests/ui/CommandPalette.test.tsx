// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from "vitest";
import "./setup";

// Mock next-themes so CommandPalette doesn't blow up on useTheme.
vi.mock("next-themes", () => ({
  useTheme: () => ({
    theme: "light",
    setTheme: vi.fn(),
    resolvedTheme: "light",
    themes: ["light", "dark"],
  }),
  ThemeProvider: ({ children }: any) => <>{children}</>,
}));

// Mock sonner toast (the palette calls toast.success on add).
vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    loading: vi.fn(),
  },
  Toaster: () => null,
}));

import { render, screen, fireEvent } from "@testing-library/react";
import { CommandPalette } from "@/components/shell/CommandPalette";
import { useUIStore } from "@/stores/uiStore";
import { useItineraryStore } from "@/stores/itineraryStore";

function resetStores() {
  useUIStore.setState({
    commandPaletteOpen: false,
    activeView: "map",
  });
  useItineraryStore.setState({
    tripStartDate: "2027-02-20",
    visits: [],
    history: [[]],
    historyIndex: 0,
    settings: useItineraryStore.getState().settings,
  });
}

describe("CommandPalette component", () => {
  beforeEach(() => {
    resetStores();
  });

  it("Test 1: shows all 16+ navigation commands when opened", () => {
    useUIStore.getState().setCommandPaletteOpen(true);
    render(<CommandPalette />);

    // Every nav command label should appear in the rendered dialog.
    // task7 — Score/Weather/Transport/Budget collapsed into a single Analysis entry.
    const expectedLabels = [
      "Go to AI Assistant",
      "Go to Map",
      "Go to Itinerary",
      "Go to Regions",
      "Go to Analysis",
      "Go to Optimizer",
      "Go to Examples",
      "Go to Compare",
      "Go to Settings",
      "Go to Docs",
      "Go to Region Data",
      "Go to Weather Data",
      "Go to Transport Data",
      "Go to Festivals Data",
      "Go to Costs Data",
      "Go to Visas Data",
      "Go to Activities Data",
      "Go to Social Data",
    ];
    expect(expectedLabels.length).toBeGreaterThanOrEqual(16);
    for (const label of expectedLabels) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }

    // The old separate score/weather/transport/budget entries must NOT appear
    // (they were replaced by "Go to Analysis" in task7).
    expect(screen.queryByText("Go to Score")).not.toBeInTheDocument();
    expect(screen.queryByText("Go to Weather")).not.toBeInTheDocument();
    expect(screen.queryByText("Go to Transport")).not.toBeInTheDocument();
    expect(screen.queryByText("Go to Budget")).not.toBeInTheDocument();
  });

  it("Test 2: search filters commands", () => {
    useUIStore.getState().setCommandPaletteOpen(true);
    render(<CommandPalette />);

    const input = screen.getByPlaceholderText(/Search commands/i);
    expect(input).toBeInTheDocument();

    // Type a query that should match only "Go to Settings"
    fireEvent.change(input, { target: { value: "settings" } });

    // "Go to Settings" should still be visible
    expect(screen.getByText("Go to Settings")).toBeInTheDocument();
    // "Go to Map" should NOT be visible (cmdk hides non-matching items)
    expect(screen.queryByText("Go to Map")).not.toBeInTheDocument();
  });

  it("Test 3: region search includes country names (v5 fix)", () => {
    useUIStore.getState().setCommandPaletteOpen(true);
    render(<CommandPalette />);

    const input = screen.getByPlaceholderText(/Search commands/i);

    // Search for "Thailand" — should match the TH regions (TH-C, TH-N, TH-SW,
    // TH-SE, TH-IS) because the CommandItem value includes countryName.
    fireEvent.change(input, { target: { value: "Thailand" } });

    // task7 — region names were enriched (e.g. TH-C is now "Central Thailand"
    // rather than the legacy "Center"). Match on the country-name suffix
    // "· Thailand" which is appended to every TH region row.
    const thailandRows = screen.getAllByText(/· Thailand$/);
    expect(thailandRows.length).toBeGreaterThan(0);
  });
});
