"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, useMemo } from "react";
import { useTheme } from "next-themes";
import type { Map as LeafletMap, LatLngBoundsExpression } from "leaflet";
import { useUIStore } from "@/stores/uiStore";
import { useItineraryStore } from "@/stores/itineraryStore";
import { useScoreStore } from "@/stores/scoreStore";
import { getEffectiveDataBundle } from "@/lib/data/effective";
import { REGION_LIST } from "@/lib/data";
import { findTransportCost } from "@/lib/engine/scoring";
import { countryFlag } from "@/lib/utils/format";
import { parseISO } from "@/lib/utils/date";
import { ZoomIn, ZoomOut, Maximize, Locate, Layers, X, Map as MapIcon, Route, Eye, EyeOff } from "lucide-react";
import type { ComponentType } from "react";
import { cn } from "@/lib/utils";
import type { TileLayerKey, MapMode } from "@/types";

// Country color palette
const COUNTRY_COLORS: Record<string, string> = {
  TH: "#e11d48", VN: "#059669", IN: "#ea580c", NP: "#92400e", PH: "#0891b2",
  JP: "#db2777", ID: "#7c3aed", MN: "#0d9488", CN: "#b45309", TW: "#be185d", LK: "#15803d",
  LA: "#4d7c0f", KH: "#b91c1c",
  GE: "#166534", KG: "#a16207",
};
const COUNTRY_NAMES: Record<string, string> = {
  TH: "Thailand", VN: "Vietnam", IN: "India", NP: "Nepal", PH: "Philippines",
  JP: "Japan", ID: "Indonesia", MN: "Mongolia", CN: "China", TW: "Taiwan", LK: "Sri Lanka",
  LA: "Laos", KH: "Cambodia",
  GE: "Georgia", KG: "Kyrgyzstan",
};
function getCountryColor(code: string): string {
  return COUNTRY_COLORS[code] || "#64748b";
}

/** v6: compute the midpoint of two hex colors (used for route line gradient). */
function midpointHex(a: string, b: string): string {
  const pa = hexToRgb(a) ?? { r: 100, g: 116, b: 139 };
  const pb = hexToRgb(b) ?? { r: 100, g: 116, b: 139 };
  const mr = Math.round((pa.r + pb.r) / 2);
  const mg = Math.round((pa.g + pb.g) / 2);
  const mb = Math.round((pa.b + pb.b) / 2);
  return `#${[mr, mg, mb].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex.trim());
  if (!m) return null;
  return { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16) };
}

const TILE_LAYERS: Record<TileLayerKey, { url: string; attribution: string; label: string }> = {
  light: { url: "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", attribution: '&copy; CARTO · Asia Backpacker', label: "Light" },
  dark: { url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", attribution: '&copy; CARTO · Asia Backpacker', label: "Dark" },
  terrain: { url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", attribution: '&copy; OpenTopoMap · Asia Backpacker', label: "Terrain" },
  satellite: { url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", attribution: "&copy; Esri · Asia Backpacker", label: "Satellite" },
  streets: { url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", attribution: '&copy; OpenStreetMap · Asia Backpacker', label: "Streets" },
};

// Dynamic leaflet loading (avoid SSR)
interface MapChildComponents {
  MapContainer: ComponentType<any>;
  TileLayer: ComponentType<any>;
  CircleMarker: ComponentType<any>;
  Polyline: ComponentType<any>;
  Tooltip: ComponentType<any>;
  Marker: ComponentType<any>;
  useMap: () => LeafletMap;
}
let _leaflet: MapChildComponents | null = null;
async function loadLeaflet(): Promise<MapChildComponents> {
  if (_leaflet) return _leaflet;
  const [reactMod] = await Promise.all([import("react-leaflet"), import("leaflet")]);
  _leaflet = { MapContainer: reactMod.MapContainer, TileLayer: reactMod.TileLayer, CircleMarker: reactMod.CircleMarker, Polyline: reactMod.Polyline, Tooltip: reactMod.Tooltip, Marker: reactMod.Marker, useMap: reactMod.useMap };
  return _leaflet;
}
const LeafletMapContainer = dynamic(() => loadLeaflet().then((m) => m.MapContainer), { ssr: false, loading: () => <div className="h-full w-full bg-surface-2" /> });
const LeafletTileLayer = dynamic(() => loadLeaflet().then((m) => m.TileLayer), { ssr: false });
const LeafletCircleMarker = dynamic(() => loadLeaflet().then((m) => m.CircleMarker), { ssr: false });
const LeafletPolyline = dynamic(() => loadLeaflet().then((m) => m.Polyline), { ssr: false });
const LeafletTooltip = dynamic(() => loadLeaflet().then((m) => m.Tooltip), { ssr: false });
const LeafletMarker = dynamic(() => loadLeaflet().then((m) => m.Marker), { ssr: false });

function getLeaflet() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  try { return require("leaflet"); } catch { return null; }
}

const ResizeWatcher = dynamic(
  () => loadLeaflet().then((m) => {
    const useMap = m.useMap;
    return function ResizeWatcherImpl() {
      const map = useMap();
      useEffect(() => {
        const container = map.getContainer();
        const ro = new ResizeObserver(() => map.invalidateSize());
        ro.observe(container);
        const t = setTimeout(() => map.invalidateSize(), 100);
        return () => { ro.disconnect(); clearTimeout(t); };
      }, [map]);
      return null;
    };
  }),
  { ssr: false },
);

const AutoFitOnVisitsChange = dynamic(
  () => loadLeaflet().then((m) => {
    const useMap = m.useMap;
    return function AutoFitImpl() {
      const visits = useItineraryStore((s) => s.visits);
      const mapMode = useUIStore((s) => s.mapMode);
      const map = useMap();
      useEffect(() => {
        if (mapMode === "planning" || visits.length === 0) {
          map.setView([22, 100], 4);
          return;
        }
        const pts = visits.map((v) => REGION_LIST.find((r) => r.region_id === v.region_id)).filter(Boolean).map((r) => [r!.lat, r!.lng] as [number, number]);
        if (pts.length === 0) return;
        if (pts.length === 1) map.setView(pts[0], 6);
        else map.fitBounds(pts as LatLngBoundsExpression, { padding: [60, 60], animate: true, maxZoom: 8 });
      }, [visits, map, mapMode]);
      return null;
    };
  }),
  { ssr: false },
);

const WEATHER_OVERLAY_COLORS: Record<string, { color: string; opacity: number }> = {
  EXCELLENT: { color: "#10b981", opacity: 0.25 },
  GOOD: { color: "#84cc16", opacity: 0.25 },
  REASONABLE: { color: "#f59e0b", opacity: 0.25 },
  NOT_RECOMMENDED: { color: "#ef4444", opacity: 0.3 },
};

export function MapView() {
  const showTransportLayer = useUIStore((s) => s.showTransportLayer);
  const showWeatherOverlay = useUIStore((s) => s.showWeatherOverlay);
  const tileLayer = useUIStore((s) => s.tileLayer);
  const setTileLayer = useUIStore((s) => s.setTileLayer);
  const openRegionPanel = useUIStore((s) => s.openRegionPanel);
  const openRegionDetail = useUIStore((s) => s.openRegionDetail);
  const selectedRegionId = useUIStore((s) => s.selectedRegionId);
  const mapMode = useUIStore((s) => s.mapMode);
  const setMapMode = useUIStore((s) => s.setMapMode);
  const hiddenRegions = useUIStore((s) => s.hiddenRegions);
  const toggleRegionHidden = useUIStore((s) => s.toggleRegionHidden);
  const visits = useItineraryStore((s) => s.visits);
  const tripStartDate = useItineraryStore((s) => s.tripStartDate);
  const { theme } = useTheme();
  const mapRef = useRef<LeafletMap | null>(null);
  const [ready, setReady] = useState(false);
  const [showLayerPicker, setShowLayerPicker] = useState(false);

  // BUG-2: Auto-switch tile layer to match theme (unless user manually picked one)
  const [userPickedTile, setUserPickedTile] = useState(false);
  useEffect(() => {
    if (userPickedTile) return;
    setTileLayer(theme === "dark" ? "dark" : "light");
  }, [theme, userPickedTile, setTileLayer]);

  // UX-1: Auto-switch to itinerary mode when visits exist — BUT only until the
  // user manually clicks a mode button (tracked via `userToggledMode`). Once the
  // user has expressed a preference we respect it for the rest of the session.
  // When the itinerary is fully cleared we reset the flag so a fresh itinerary
  // auto-switches again.
  const [userToggledMode, setUserToggledMode] = useState(false);
  useEffect(() => {
    if (visits.length === 0 && userToggledMode) {
      setUserToggledMode(false);
      return;
    }
    if (visits.length > 0 && mapMode === "planning" && !userToggledMode) {
      setMapMode("itinerary");
    }
  }, [visits.length, mapMode, userToggledMode, setMapMode]);

  const visitedRegionIds = useMemo(() => new Set(visits.map((v) => v.region_id)), [visits]);

  // v6 — Route lines colored by origin country (single-color gradient),
  // weighted by cost. Midpoint badges show cost + duration only.
  const routeLines = useMemo(() => {
    if (mapMode === "planning" && !showTransportLayer) return [];
    const data = getEffectiveDataBundle();
    const lines: Array<{
      positions: [number, number][]; color: string; weight: number; routeId: string;
      cost: number; duration: number; midpoint: [number, number];
      fromName: string; toName: string; fromNum: number; toNum: number;
      fromCountry: string; toCountry: string;
    }> = [];
    for (let i = 0; i < visits.length - 1; i++) {
      const from = REGION_LIST.find((r) => r.region_id === visits[i].region_id);
      const to = REGION_LIST.find((r) => r.region_id === visits[i + 1].region_id);
      if (!from || !to) continue;
      const cost = findTransportCost(data, from.region_id, to.region_id);
      const costUsd = cost?.cost_usd ?? 0;
      const duration = cost?.duration_hours ?? 0;
      // Use the origin country color so the line visually "belongs to" the
      // departure point. Fall back to a neutral slate.
      const fromCountryColor = getCountryColor(from.country_code);
      const toCountryColor = getCountryColor(to.country_code);
      // Gradient stop via CSS — but leaflet Polyline only supports a single
      // color, so we use the midpoint of the two country colors.
      const color = midpointHex(fromCountryColor, toCountryColor);
      const weight = Math.max(2, Math.min(8, costUsd > 0 ? costUsd / 25 : 2));
      lines.push({
        positions: [[from.lat, from.lng], [to.lat, to.lng]], color, weight,
        routeId: `${from.region_id}_to_${to.region_id}`, cost: costUsd, duration,
        midpoint: [(from.lat + to.lat) / 2, (from.lng + to.lng) / 2],
        fromName: from.region_name, toName: to.region_name, fromNum: i + 1, toNum: i + 2,
        fromCountry: from.country_code, toCountry: to.country_code,
      });
    }
    return lines;
  }, [visits, mapMode, showTransportLayer]);

  // Weather overlay data
  const weatherOverlays = useMemo(() => {
    if (!showWeatherOverlay || mapMode === "planning") return [];
    const data = getEffectiveDataBundle();
    return visits.map((v) => {
      const region = REGION_LIST.find((r) => r.region_id === v.region_id);
      if (!region) return null;
      const startDate = parseISO(v.start_date || tripStartDate);
      const month = startDate.getMonth() + 1;
      const half: 1 | 2 = startDate.getDate() <= 15 ? 1 : 2;
      const weather = data.weather.find((w) => w.region_id === v.region_id && w.month === month && w.half === half);
      return { region, weather };
    }).filter(Boolean) as Array<{ region: typeof REGION_LIST[0]; weather: any }>;
  }, [visits, showWeatherOverlay, tripStartDate, mapMode]);

  // Festival markers were removed from the map in Task 2 (stars are no
  // longer drawn). Festival info is still accessible via the RegionPanel
  // and RegionDetailView, so we don't need a `festivalMarkers` memo here.

  const activeTileLayer = tileLayer;
  const isItineraryMode = mapMode === "itinerary" && visits.length > 0;

  return (
    <div className="relative h-full w-full bg-surface-2">
      {/* Map mode toggle (top-left).
          NOTE: every manual click sets `userToggledMode = true` so the
          UX-1 auto-switch effect (visits exist → jump to itinerary) stops
          fighting the user. Without this, clicking "Planning" while an
          itinerary exists would be immediately overridden back to
          "itinerary" by the effect. */}
      <div className="absolute top-3 left-3 z-[1000] flex gap-1 bg-surface-0/95 backdrop-blur-sm rounded-lg shadow-md border border-surface-3 p-1">
        <ModeButton active={mapMode === "planning"} onClick={() => { setUserToggledMode(true); setMapMode("planning"); }} icon={<MapIcon className="w-4 h-4" />} label="Planning" />
        <ModeButton active={mapMode === "itinerary"} onClick={() => { setUserToggledMode(true); setMapMode("itinerary"); }} icon={<Route className="w-4 h-4" />} label="Itinerary" />
      </div>

      <LeafletMapContainer
        center={[22, 100]} zoom={4} minZoom={3} maxZoom={12}
        scrollWheelZoom zoomControl={false}
        className="h-full w-full"
        // task4 — theme-aware loading background. Previously a hardcoded
        // `#dbeafe` (bright blue) which flashed in dark mode while tiles
        // loaded. The .leaflet-container CSS rule also sets this to
        // var(--surface-2), but we set it inline so the very first paint
        // (before CSS settles) is also theme-correct.
        style={{ background: "var(--surface-2)" }}
        ref={(m: LeafletMap | null) => {
          mapRef.current = m;
          if (m) { setReady(true); setTimeout(() => m.invalidateSize(), 100); }
        }}
        whenReady={() => setTimeout(() => mapRef.current?.invalidateSize(), 50)}
      >
        <LeafletTileLayer key={activeTileLayer} attribution={TILE_LAYERS[activeTileLayer].attribution} url={TILE_LAYERS[activeTileLayer].url} />
        <ResizeWatcher />
        <AutoFitOnVisitsChange />

        {/* Weather overlay circles behind pins (itinerary mode only) */}
        {/* Task 3 fix: include the visit index in the key to avoid duplicates
            when the same region is visited more than once */}
        {showWeatherOverlay && weatherOverlays.map(({ region, weather }, idx) => {
          if (!weather) return null;
          const cfg = WEATHER_OVERLAY_COLORS[weather.weather_category] || WEATHER_OVERLAY_COLORS.REASONABLE;
          return <LeafletCircleMarker key={`weather-${region.region_id}-${idx}`} center={[region.lat, region.lng]} radius={30} pathOptions={{ color: cfg.color, fillColor: cfg.color, fillOpacity: cfg.opacity, weight: 0 }} />;
        })}

        {/* Region pins — Task 2: use flag emoji + region characteristic emoji */}
        {REGION_LIST.map((region) => {
          const isVisited = visitedRegionIds.has(region.region_id);
          const isHidden = hiddenRegions.has(region.region_id);
          const color = getCountryColor(region.country_code);
          const visitIndex = visits.findIndex((v) => v.region_id === region.region_id);
          const visitNumber = visitIndex >= 0 ? visitIndex + 1 : null;
          const isSelected = selectedRegionId === region.region_id;
          const flag = countryFlag(region.country_code);
          const regionEmoji = region.emoji || "📍";
          const L = getLeaflet();
          if (!L) return null;

          // v5.0: stronger visual distinction
          // Task 2: pins now show the region's characteristic emoji + flag
          let pinHtml: string;
          if (isHidden) {
            pinHtml = `<div role="button" aria-label="${region.region_name} (hidden)" tabindex="0" class="pin-body pin-hidden" style="--pin-color: ${color}"><span class="pin-emoji">${regionEmoji}</span></div>`;
          } else if (isVisited) {
            pinHtml = `<div role="button" aria-label="${region.region_name}" tabindex="0" class="pin-body pin-visited" style="--pin-color: ${color}"><span class="pin-emoji">${regionEmoji}</span></div><div class="pin-badge">${visitNumber}</div>`;
          } else if (isItineraryMode) {
            pinHtml = `<div role="button" aria-label="${region.region_name}" tabindex="0" class="pin-body pin-faded" style="--pin-color: ${color}"><span class="pin-emoji">${regionEmoji}</span></div>`;
          } else {
            pinHtml = `<div role="button" aria-label="${region.region_name}" tabindex="0" class="pin-body pin-available" style="--pin-color: ${color}"><span class="pin-emoji">${regionEmoji}</span></div>`;
          }
          const icon = L.divIcon({
            className: `region-pin ${isVisited ? "visited" : ""} ${isSelected ? "selected" : ""} ${isHidden ? "hidden-pin" : ""}`,
            html: pinHtml, iconSize: [28, 36], iconAnchor: [14, 36], popupAnchor: [0, -36],
          });
          return (
            <LeafletMarker
              key={region.region_id}
              position={[region.lat, region.lng]}
              icon={icon}
              eventHandlers={{
                click: () => openRegionPanel(region.region_id),
                keydown: (e: any) => {
                  const key = (e?.originalEvent?.key ?? e?.key) as string | undefined;
                  if (key === "Enter" || key === " " || key === "Spacebar") { e.originalEvent?.preventDefault?.(); openRegionPanel(region.region_id); }
                },
              }}
            >
              <LeafletTooltip direction="top" offset={[0, -36]} opacity={1}>
                <div className="text-xs">
                  <span className="font-semibold">{flag} {region.region_name} {regionEmoji}</span>
                  <span className="text-text-tertiary"> · {COUNTRY_NAMES[region.country_code]}</span>
                  {isVisited && <span className="text-rose-600 font-semibold"> · Stop {visitNumber}</span>}
                  {isHidden && <span className="text-text-muted"> · hidden</span>}
                </div>
              </LeafletTooltip>
            </LeafletMarker>
          );
        })}

        {/* Route lines with directional arrows */}
        {routeLines.map((line, idx) => {
          const L = getLeaflet();
          if (!L) return null;
          return (
            <LeafletPolyline key={`${line.routeId}-${idx}`} positions={line.positions} pathOptions={{ color: line.color, weight: line.weight, opacity: 0.85, dashArray: "10 6", className: "route-line" }} />
          );
        })}

        {/* Transport cost badges at midpoints */}
        {routeLines.map((line, idx) => {
          const L = getLeaflet();
          if (!L) return null;
          // v6: show cost + duration only (no transport type emoji)
          const label = line.cost > 0
            ? `$${Math.round(line.cost)}·${Math.round(line.duration)}h`
            : "—";
          const icon = L.divIcon({
            className: "transport-midpoint",
            html: `<div style="font-size:10px;font-weight:600;background:#fff;border-radius:12px;padding:2px 6px;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,0.3);border:2px solid ${line.color};color:${line.color};white-space:nowrap;">${label}</div>`,
            iconSize: [50, 22], iconAnchor: [25, 11],
          });
          return (
            <LeafletMarker key={`mid-${idx}`} position={line.midpoint} icon={icon}>
              <LeafletTooltip>
                <div className="text-xs">
                  <div className="font-semibold">💸 Transport leg</div>
                  <div className="text-text-tertiary">Stop {line.fromNum} → {line.toNum}: {line.fromName} → {line.toName}</div>
                  <div className="text-text-secondary">
                    {line.cost > 0
                      ? `$${Math.round(line.cost)} · ${Math.round(line.duration)}h`
                      : "No cost data"}
                  </div>
                </div>
              </LeafletTooltip>
            </LeafletMarker>
          );
        })}

        {/* Task 2: Festival stars removed from the map.
            Festival info is still accessible via the RegionPanel and RegionDetailView. */}
      </LeafletMapContainer>

      {/* Floating controls (bottom-right) */}
      <div className="absolute bottom-4 right-3 z-[1000] flex flex-col gap-1.5">
        <MapButton title="Zoom in" onClick={() => mapRef.current?.zoomIn()}><ZoomIn className="w-4 h-4" /></MapButton>
        <MapButton title="Zoom out" onClick={() => mapRef.current?.zoomOut()}><ZoomOut className="w-4 h-4" /></MapButton>
        <MapButton title="Fit all visited" onClick={() => {
          const pts = visits.map((v) => REGION_LIST.find((r) => r.region_id === v.region_id)).filter(Boolean).map((r) => [r!.lat, r!.lng]);
          if (pts.length === 0) mapRef.current?.setView([22, 100], 4);
          else if (pts.length === 1) mapRef.current?.setView(pts[0] as any, 6);
          else mapRef.current?.fitBounds(pts as any, { padding: [60, 60] });
        }}><Maximize className="w-4 h-4" /></MapButton>
        <MapButton title="Recenter" onClick={() => mapRef.current?.setView([22, 100], 4)}><Locate className="w-4 h-4" /></MapButton>
        <div className="relative">
          <MapButton title="Tile layers" onClick={() => setShowLayerPicker((v) => !v)} active={showLayerPicker}><Layers className="w-4 h-4" /></MapButton>
          {showLayerPicker && (
            <div className="absolute bottom-11 right-0 bg-surface-0 rounded-lg shadow-lg border border-surface-3 p-1 min-w-[120px]">
              {(Object.keys(TILE_LAYERS) as TileLayerKey[]).map((key) => (
                <button key={key} onClick={() => { setUserPickedTile(true); setTileLayer(key); setShowLayerPicker(false); }} className={cn("w-full text-left px-2.5 py-1.5 text-xs rounded transition-colors", tileLayer === key ? "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 font-semibold" : "hover:bg-surface-2 text-text-secondary")}>{TILE_LAYERS[key].label}</button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Legend (top-right, collapsible) */}
      <MapLegend />

      {/* Hidden regions indicator (bottom-left) */}
      {hiddenRegions.size > 0 && (
        <div className="absolute bottom-4 left-3 z-[1000] bg-surface-0/95 backdrop-blur-sm rounded-lg shadow-md border border-surface-3 px-3 py-2 text-xs flex items-center gap-2">
          <EyeOff className="w-3.5 h-3.5 text-text-muted" />
          <span className="text-text-secondary">{hiddenRegions.size} hidden</span>
          <button onClick={() => { const count = hiddenRegions.size; useUIStore.getState().clearHiddenRegions(); if (count > 0) { import("sonner").then(({ toast }) => toast.success("Restored " + count + " hidden region" + (count > 1 ? "s" : "") + " to the map")); } }} className="text-rose-600 hover:underline font-medium ml-1">Show all</button>
        </div>
      )}

      {/* Loading state */}
      {!ready && (
        <div className="absolute inset-0 flex items-center justify-center bg-surface-2 pointer-events-none">
          <div className="text-sm text-text-tertiary flex items-center gap-2">
            <div className="w-4 h-4 border-2 border-surface-3 border-t-rose-500 rounded-full animate-spin" />
            Loading map…
          </div>
        </div>
      )}
    </div>
  );
}

function ModeButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-md transition-all font-medium",
        active ? "bg-rose-500 text-white shadow-sm" : "text-text-secondary hover:bg-surface-2",
      )}
    >
      {icon}
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

function MapButton({ children, title, onClick, active }: { children: React.ReactNode; title: string; onClick: () => void; active?: boolean }) {
  return (
    <button title={title} aria-label={title} onClick={onClick} className={cn("w-9 h-9 rounded-full bg-surface-0 shadow-md border border-surface-3 flex items-center justify-center text-text-secondary hover:bg-surface-2 hover:text-text-primary transition-colors", active && "bg-rose-50 text-rose-700 border-rose-300")}>
      {children}
    </button>
  );
}

function MapLegend() {
  const legendCollapsed = useUIStore((s) => s.legendCollapsed);
  const toggleLegend = useUIStore((s) => s.toggleLegend);
  const visits = useItineraryStore((s) => s.visits);
  const hiddenRegions = useUIStore((s) => s.hiddenRegions);
  const visitedRegionIds = useMemo(() => new Set(visits.map((v) => v.region_id)), [visits]);

  if (legendCollapsed) {
    return (
      <button onClick={toggleLegend} className="absolute top-3 right-3 z-[1000] bg-surface-0/95 backdrop-blur-sm rounded-lg shadow-md border border-surface-3 px-3 py-1.5 text-xs font-semibold text-text-secondary hover:bg-surface-2" aria-expanded={false}>
        Legend
      </button>
    );
  }

  return (
    <div className="absolute top-3 right-3 z-[1000] bg-surface-0/95 backdrop-blur-sm rounded-lg shadow-lg border border-surface-3 p-3 max-w-[220px] max-h-[calc(100%-2rem)] overflow-y-auto">
      <div className="flex items-center justify-between mb-2">
        <div className="text-[10px] font-bold uppercase tracking-wider text-text-secondary">Legend</div>
        <button onClick={toggleLegend} className="text-text-muted hover:text-text-primary" aria-label="Collapse legend"><X className="w-3 h-3" /></button>
      </div>

      {/* Pin types */}
      <div className="text-[10px] font-semibold text-text-tertiary mb-1">Pin Types</div>
      <div className="space-y-0.5 mb-2">
        <div className="flex items-center gap-1.5 text-[10px]">
          <span className="w-3 h-3 rounded-full bg-rose-600 border-2 border-white" />
          <span className="text-text-tertiary">Visited (numbered)</span>
        </div>
        <div className="flex items-center gap-1.5 text-[10px]">
          <span className="w-3 h-3 rounded-full bg-slate-400 border border-white opacity-60" />
          <span className="text-text-tertiary">Available</span>
        </div>
        {hiddenRegions.size > 0 && (
          <div className="flex items-center gap-1.5 text-[10px]">
            <span className="w-3 h-3 rounded-full bg-slate-300 border border-dashed border-slate-400" />
            <span className="text-text-tertiary">Hidden ({hiddenRegions.size})</span>
          </div>
        )}
      </div>

      <div className="text-[10px] font-semibold text-text-tertiary mb-1 mt-2">Countries</div>
      <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 mb-2">
        {Object.entries(COUNTRY_COLORS).map(([code, color]) => (
          <div key={code} className="flex items-center gap-1 text-[10px]">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
            <span className="text-text-tertiary">{code}</span>
          </div>
        ))}
      </div>

      <div className="text-[10px] font-semibold text-text-tertiary mb-1 mt-2">Transport</div>
      <div className="space-y-0.5 mb-2">
        <div className="flex items-center gap-1.5 text-[10px]">
          <span className="w-4 h-0.5 rounded bg-rose-500" />
          <span>💸 cost-weighted line</span>
        </div>
        <div className="flex items-center gap-1.5 text-[10px]">
          <span className="w-4 h-0.5 rounded bg-emerald-500" />
          <span>color = country midpoint</span>
        </div>
        <div className="text-[9px] text-text-muted italic">v6 cost-based model</div>
      </div>

      <div className="text-[10px] font-semibold text-text-tertiary mb-1 mt-2">Weather</div>
      <div className="space-y-0.5 mb-2">
        {[
          { c: "#10b981", l: "Excellent" }, { c: "#84cc16", l: "Good" },
          { c: "#f59e0b", l: "Reasonable" }, { c: "#ef4444", l: "Not recommended" },
        ].map(({ c, l }) => (
          <div key={l} className="flex items-center gap-1.5 text-[10px]">
            <span className="w-3 h-3 rounded-full opacity-40" style={{ backgroundColor: c }} />
            <span className="text-text-tertiary">{l}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
