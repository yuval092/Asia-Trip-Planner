"use client";

import { useUIStore } from "@/stores/uiStore";
import { useItineraryStore } from "@/stores/itineraryStore";
import { useScoreStore } from "@/stores/scoreStore";
import { useTheme } from "next-themes";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { REGION_LIST } from "@/lib/data";
import { countryName } from "@/lib/utils/format"; // P2-34
import { toast } from "sonner";
import {
  Map as MapIcon,
  CalendarDays,
  BarChart3,
  Settings,
  Zap,
  BookOpen,
  Scale,
  Plus,
  Download,
  Sun,
  Moon,
  Sparkles,
  MapPin,
  CloudRain,
  Route,
  Star,
  DollarSign,
  FileCheck,
  Target,
  Users,
  HeartPulse,
} from "lucide-react";
import type { AppView } from "@/types";

// P2-35: all navigable views reachable via the command palette.
// task7 — Score/Weather/Transport/Budget are unified under a single Analysis
// entry. The individual views are still reachable via setView() (e.g. from
// tests) but no longer appear as separate palette commands.
const NAV_COMMANDS: Array<{ view: AppView; label: string; emoji: string; icon: React.ComponentType<{ className?: string }> }> = [
  // Discover
  { view: "map", label: "Go to Map", emoji: "📍", icon: MapIcon },
  { view: "regions-browser", label: "Go to Regions", emoji: "🗺️", icon: MapPin },
  // Plan
  { view: "itinerary", label: "Go to Itinerary", emoji: "📅", icon: CalendarDays },
  { view: "analysis", label: "Go to Analysis", emoji: "📈", icon: BarChart3 },
  // Tools
  { view: "ai-assistant", label: "Go to AI Assistant", emoji: "🤖", icon: Sparkles },
  { view: "optimize", label: "Go to Optimizer", emoji: "⚡", icon: Zap },
  { view: "examples", label: "Go to Examples", emoji: "📚", icon: BookOpen },
  { view: "compare", label: "Go to Compare", emoji: "⚖️", icon: Scale },
  // Admin
  { view: "settings", label: "Go to Settings", emoji: "⚙️", icon: Settings },
  { view: "docs", label: "Go to Docs", emoji: "📖", icon: BookOpen },
  // Data Sources
  { view: "data-regions", label: "Go to Region Data", emoji: "🗂️", icon: MapPin },
  { view: "data-weather", label: "Go to Weather Data", emoji: "🌦️", icon: CloudRain },
  { view: "data-transport", label: "Go to Transport Data", emoji: "💸", icon: Route },
  { view: "data-festivals", label: "Go to Festivals Data", emoji: "🎉", icon: Star },
  { view: "data-costs", label: "Go to Costs Data", emoji: "💰", icon: DollarSign },
  { view: "data-visas", label: "Go to Visas Data", emoji: "🛂", icon: FileCheck },
  { view: "data-activities", label: "Go to Activities Data", emoji: "🎯", icon: Target },
  { view: "data-social", label: "Go to Social Data", emoji: "👥", icon: Users },
  { view: "data-health", label: "Go to Health Data", emoji: "🏥", icon: HeartPulse },
];

export function CommandPalette() {
  const open = useUIStore((s) => s.commandPaletteOpen);
  const setOpen = useUIStore((s) => s.setCommandPaletteOpen);
  const setView = useUIStore((s) => s.setView);
  const addVisit = useItineraryStore((s) => s.addVisit);
  const { theme, setTheme } = useTheme();

  function handleNav(view: AppView) {
    setView(view);
    setOpen(false);
  }

  function handleAddRegion(regionId: string, name: string) {
    addVisit(regionId);
    toast.success(`Added ${name} to itinerary`);
    setOpen(false);
    setView("itinerary");
  }

  function handleExport() {
    const { visits, tripStartDate, settings } = useItineraryStore.getState();
    // P0-7: was `useUIStore.getState()` (wrong store) and omitted score
    const score = useScoreStore.getState().result;
    const data = { version: "4.0", tripStartDate, visits, settings, score, exportedAt: new Date().toISOString() };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `itinerary-${new Date().toISOString().split("T")[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Exported JSON");
    setOpen(false);
  }

  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandInput placeholder="Search commands, regions, or actions…" />
      <CommandList>
        <CommandEmpty>No results found.</CommandEmpty>
        <CommandGroup heading="Navigation">
          {NAV_COMMANDS.map((cmd) => {
            const Icon = cmd.icon;
            return (
              <CommandItem key={cmd.view} value={`${cmd.label} ${cmd.view} go to navigate`} onSelect={() => handleNav(cmd.view)}>
                <span className="mr-1">{cmd.emoji}</span>
                <Icon className="w-4 h-4 mr-2 text-text-tertiary" />
                <span>{cmd.label}</span>
              </CommandItem>
            );
          })}
        </CommandGroup>
        <CommandGroup heading="Actions">
          <CommandItem value="export json download" onSelect={handleExport}>
            <Download className="w-4 h-4 mr-2 text-text-tertiary" />
            <span>Export Itinerary (JSON)</span>
          </CommandItem>
          <CommandItem
            value="toggle dark mode theme"
            onSelect={() => {
              setTheme(theme === "dark" ? "light" : "dark");
              setOpen(false);
            }}
          >
            {theme === "dark" ? <Sun className="w-4 h-4 mr-2 text-text-tertiary" /> : <Moon className="w-4 h-4 mr-2 text-text-tertiary" />}
            <span>Toggle {theme === "dark" ? "Light" : "Dark"} Mode</span>
          </CommandItem>
          <CommandItem value="optimize optimization improve" onSelect={() => handleNav("optimize")}>
            <Sparkles className="w-4 h-4 mr-2 text-text-tertiary" />
            <span>Open Optimizer</span>
          </CommandItem>
        </CommandGroup>
        <CommandGroup heading="Add Region">
          {REGION_LIST.map((r) => (
            <CommandItem
              key={r.region_id}
              value={`add ${r.region_name} ${r.region_id} ${countryName(r.country_code)} ${r.country_code}`} // P2-34: include country name
              onSelect={() => handleAddRegion(r.region_id, r.region_name)}
            >
              <Plus className="w-4 h-4 mr-2 text-text-tertiary" />
              <span className="font-mono text-xs text-text-muted mr-2">{r.region_id}</span>
              <span>{r.region_name}</span>
              <span className="text-text-tertiary ml-1 text-xs">· {countryName(r.country_code)}</span>
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
