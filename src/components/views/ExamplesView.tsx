"use client";

import { EXAMPLES } from "@/lib/data/examples";
import { useItineraryStore } from "@/stores/itineraryStore";
import { useUIStore } from "@/stores/uiStore";
import { useScoreStore } from "@/stores/scoreStore";
import { v4 as uuidv4 } from "uuid";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { countryFlag } from "@/lib/utils/format";
import { Play, Save } from "lucide-react";
import { toast } from "sonner";
import { useState } from "react";
import type { RegionVisit } from "@/types";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

export function ExamplesView() {
  const loadItinerary = useItineraryStore((s) => s.loadItinerary);
  const setView = useUIStore((s) => s.setView);
  const visits = useItineraryStore((s) => s.visits);
  const saveCurrentItinerary = useUIStore((s) => s.saveCurrentItinerary);
  const [filter, setFilter] = useState<"all" | string>("all");

  // 5.1 — replace confirm() with a shadcn AlertDialog
  const [pendingExample, setPendingExample] = useState<typeof EXAMPLES[0] | null>(null);
  // Replace browser prompt() with a Dialog for saving the current itinerary
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [saveName, setSaveName] = useState("");

  const tags = Array.from(new Set(EXAMPLES.flatMap((e) => e.tags)));

  const shown = filter === "all" ? EXAMPLES : EXAMPLES.filter((e) => e.tags.includes(filter));

  function doLoadExample(example: typeof EXAMPLES[0]) {
    const exampleVisits: RegionVisit[] = example.visits.map((v) => ({
      visit_id: uuidv4(),
      region_id: v.region_id,
      start_date: "",
      end_date: "",
      duration_days: v.duration_days,
      gap_days_before: v.gap_days_before,
      is_transit: false,
      is_manual_override: false,
    }));
    loadItinerary(exampleVisits, example.startDate); // P1-4: loadItinerary already triggers recompute with correct post-update settings
    toast.success(`Loaded ${example.name}`, { description: `${example.visits.length} stops · ${example.style}` });
    setView("map");
  }

  function loadExample(example: typeof EXAMPLES[0]) {
    // 5.1 — only ask for confirmation when the user has an existing itinerary
    if (visits.length > 0) {
      setPendingExample(example);
      return;
    }
    doLoadExample(example);
  }

  function confirmReplace() {
    if (pendingExample) {
      doLoadExample(pendingExample);
      setPendingExample(null);
    }
  }

  function openSaveDialog() {
    if (visits.length === 0) {
      toast.error("Nothing to save — your itinerary is empty");
      return;
    }
    setSaveName(`My Trip ${new Date().toLocaleDateString()}`);
    setSaveDialogOpen(true);
  }

  function confirmSave() {
    const name = saveName.trim();
    if (!name) {
      toast.error("Name required");
      return;
    }
    const result = useScoreStore.getState().result;
    saveCurrentItinerary({
      id: uuidv4(),
      name,
      score: result.total,
      visits,
      trip_start_date: useItineraryStore.getState().tripStartDate,
      saved_at: new Date().toISOString(),
      emoji: "⭐",
      tags: ["saved"],
    });
    toast.success(`Saved "${name}" to library`);
    setSaveDialogOpen(false);
    setSaveName("");
  }

  function saveCurrent() {
    openSaveDialog();
  }

  return (
    <div className="h-full overflow-y-auto bg-app p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-xl font-bold text-text-primary">Example Itineraries</h2>
            <p className="text-sm text-text-secondary">Curated trips to explore different styles and seasons.</p>
          </div>
          <Button variant="outline" size="sm" onClick={saveCurrent}>
            <Save className="w-3.5 h-3.5 mr-1.5" /> Save Current
          </Button>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant={filter === "all" ? "default" : "outline"} className="h-7 text-xs" onClick={() => setFilter("all")}>All</Button>
          {tags.slice(0, 8).map((t) => (
            <Button key={t} size="sm" variant={filter === t ? "default" : "outline"} className="h-7 text-xs capitalize" onClick={() => setFilter(t)}>{t}</Button>
          ))}
        </div>

        {/* Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {shown.map((example) => {
            const countries = Array.from(new Set(example.visits.map((v) => v.region_id.split("-")[0])));
            const totalDays = example.visits.reduce((s, v) => s + v.duration_days + v.gap_days_before, 0);
            return (
              <div key={example.id} className="bg-surface-0 rounded-xl border border-surface-3 shadow-sm overflow-hidden hover:shadow-md transition-shadow group">
                <div className="h-24 brand-gradient-soft flex items-center justify-center text-4xl relative overflow-hidden">
                  <span className="relative z-10">{example.emoji}</span>
                  <div className="absolute inset-0 bg-gradient-to-br from-transparent to-black/5" />
                </div>
                <div className="p-4">
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <h3 className="font-heading font-bold text-text-primary leading-tight">{example.name}</h3>
                    <Badge className="brand-gradient text-white border-0 text-[10px] shrink-0">{example.expectedScore}</Badge>
                  </div>
                  <p className="text-xs text-text-secondary mb-3 line-clamp-2">{example.description}</p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-text-tertiary mb-3">
                    <span>📍 {example.visits.length} stops</span>
                    <span>📅 {totalDays}d</span>
                    <span>{countries.map((c) => countryFlag(c)).join(" ")}</span>
                  </div>
                  <div className="flex flex-wrap gap-1 mb-3">
                    {example.tags.map((t) => <Badge key={t} variant="outline" className="text-[9px] capitalize">{t}</Badge>)}
                  </div>
                  <Button size="sm" className="w-full brand-gradient text-white border-0" onClick={() => loadExample(example)}>
                    <Play className="w-3.5 h-3.5 mr-1.5" /> Load
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 5.1 — Replace confirm() with an AlertDialog */}
      <AlertDialog open={pendingExample !== null} onOpenChange={(open) => { if (!open) setPendingExample(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Replace current itinerary?</AlertDialogTitle>
            <AlertDialogDescription>
          {pendingExample && (
            <>This will discard your current {visits.length}-stop itinerary and load <span className="font-semibold text-text-primary">"{pendingExample.name}"</span> ({pendingExample.visits.length} stops). You can undo this with ⌘Z.</>
          )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmReplace}
              className="brand-gradient text-white border-0"
            >
              Replace
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Save Current itinerary dialog (replaces browser prompt) */}
      <Dialog open={saveDialogOpen} onOpenChange={setSaveDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Save current itinerary</DialogTitle>
            <DialogDescription>
              Give this version a name so you can find it later in the compare table.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label className="text-xs font-semibold text-text-tertiary uppercase tracking-wider">
              Name
            </label>
            <Input
              type="text"
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              placeholder="e.g. My spring Thailand trip"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  confirmSave();
                }
              }}
            />
            <p className="text-[11px] text-text-muted">
              Current score: {Math.round(useScoreStore.getState().result.total * 100)}/100 · {visits.length} stops
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSaveDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={confirmSave} className="brand-gradient text-white border-0" disabled={!saveName.trim()}>
              <Save className="w-3.5 h-3.5 mr-1.5" /> Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
