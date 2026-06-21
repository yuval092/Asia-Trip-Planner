"use client";

import { useItineraryStore } from "@/stores/itineraryStore";
import { DEFAULT_SETTINGS, ACTIVITY_KEYS } from "@/types";
import type { ScoringWeights, ActivityInterests, RiskTolerance } from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { Sliders, Target, Wallet, ShieldAlert, Star, RotateCcw, Save, Plus, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

const CATEGORIES = [
  { key: "presets", label: "Presets", icon: Star },
  { key: "weights", label: "Scoring Weights", icon: Sliders },
  { key: "interests", label: "Activity Interests", icon: Target },
  { key: "budget", label: "Budget", icon: Wallet },
  { key: "constraints", label: "Hard Constraints", icon: ShieldAlert },
  { key: "festivals", label: "Festival Tiers", icon: Star },
] as const;

const PRESETS: Array<{ name: string; emoji: string; description: string; weights: Partial<ScoringWeights>; interests: Partial<ActivityInterests> }> = [
  { name: "Trekker", emoji: "🥾", description: "Mountains, hiking, adventure", weights: { activity: 0.2, weather: 0.18, risk: 0.1 }, interests: { hiking: 0.25, mountains: 0.2, adventure: 0.15 } },
  { name: "Beach & Social", emoji: "🏖️", description: "Beaches, diving, nightlife", weights: { social: 0.2, weather: 0.2, festival: 0.06 }, interests: { beaches: 0.2, diving: 0.15, nightlife: 0.12 } },
  { name: "Budget Focus", emoji: "💸", description: "Low cost, value for money", weights: { cost: 0.25, transport: 0.1 }, interests: {} },
  { name: "Cultural Explorer", emoji: "🏯", description: "Culture, food, history", weights: { activity: 0.18, diversity: 0.12 }, interests: { culture: 0.2, food: 0.18 } },
];

const CONSTRAINTS = [
  { id: "HC-01", label: "Altitude Jump", desc: "Acclimatization required for high-altitude regions" },
  { id: "HC-02", label: "Visa Overstay", desc: "Stay exceeds visa max days" },
  { id: "HC-03", label: "Seasonal Road", desc: "Route closed during season" },
  { id: "HC-04", label: "Trip Too Short", desc: "Trip under 120 days (4-month calibration window)" },
  { id: "HC-05", label: "Trip Too Long", desc: "Trip over 210 days (7-month calibration window)" },
  { id: "HC-06", label: "Minimum Region Duration", desc: "Visit shorter than 2 days (unless transit)" },
  { id: "HC-07", label: "Isolated High-Risk Region", desc: "High health-risk region with no nearby low-risk stop" },
  { id: "HC-08", label: "Budget Overrun", desc: "Estimated cost exceeds budget by more than 25%" },
];

// v8 (task10-visas) — passport options for the multi-passport picker.
// Includes common nationalities relevant to this app (EU generic + IL + NL
// + a few others backpackers from those countries often hold).
const PASSPORT_OPTIONS: Array<{ code: string; label: string }> = [
  { code: "EU", label: "EU (generic Schengen)" },
  { code: "NL", label: "Netherlands 🇳🇱" },
  { code: "IL", label: "Israel 🇮🇱" },
  { code: "DE", label: "Germany 🇩🇪" },
  { code: "FR", label: "France 🇫🇷" },
  { code: "GB", label: "United Kingdom 🇬🇧" },
  { code: "US", label: "United States 🇺🇸" },
  { code: "CA", label: "Canada 🇨🇦" },
  { code: "AU", label: "Australia 🇦🇺" },
  { code: "NZ", label: "New Zealand 🇳🇿" },
  { code: "JP", label: "Japan 🇯🇵" },
  { code: "KR", label: "South Korea 🇰🇷" },
  { code: "BR", label: "Brazil 🇧🇷" },
  { code: "AR", label: "Argentina 🇦🇷" },
  { code: "ZA", label: "South Africa 🇿🇦" },
  { code: "IN", label: "India 🇮🇳" },
];

export function SettingsView() {
  const settings = useItineraryStore((s) => s.settings);
  const setSettings = useItineraryStore((s) => s.setSettings);
  const setWeights = useItineraryStore((s) => s.setWeights);
  const setActivityInterests = useItineraryStore((s) => s.setActivityInterests);
  const [active, setActive] = useState<string>("presets");
  // v8 (task10-visas) — local input state for the passport picker dropdown.
  const [newPassport, setNewPassport] = useState<string>("NL");

  // v8 (task10-visas) — derive the passports list defensively. Old persisted
  // settings (pre-v8) don't carry `passports`; fall back to the legacy
  // `passport_nationality` field, and finally to ["EU"].
  const passports: string[] =
    settings.passports && settings.passports.length > 0
      ? settings.passports
      : settings.passport_nationality
        ? [settings.passport_nationality]
        : ["EU"];

  function setPassports(next: string[]) {
    // Default to ["EU"] if user clears the list.
    const list = next.length > 0 ? next : ["EU"];
    // Keep passport_nationality in sync as the primary passport (first entry).
    setSettings({ passports: list, passport_nationality: list[0] });
  }

  function addPassport(code: string) {
    if (!code) return;
    if (passports.includes(code)) {
      toast.info(`${code} is already in your passport list`);
      return;
    }
    setPassports([...passports, code]);
    toast.success(`Added ${code} passport`);
  }

  function removePassport(code: string) {
    setPassports(passports.filter((p) => p !== code));
  }

  function makePrimary(code: string) {
    // Move the clicked passport to index 0 — the engine uses passports[0]
    // as the "primary" passport for visa scoring and HC-02 overstay checks.
    const reordered = [code, ...passports.filter((p) => p !== code)];
    setPassports(reordered);
    toast.success(`${code} is now your primary passport`);
  }

  function normalizeWeights(w: ScoringWeights): ScoringWeights {
    const sum = Object.values(w).reduce((a, b) => a + b, 0);
    if (sum === 0) return DEFAULT_SETTINGS.weights;
    const out = {} as ScoringWeights;
    (Object.keys(w) as Array<keyof ScoringWeights>).forEach((k) => {
      out[k] = w[k] / sum;
    });
    return out;
  }

  function applyPreset(preset: typeof PRESETS[0]) {
    const newWeights = { ...settings.weights, ...preset.weights };
    const normalized = normalizeWeights(newWeights);
    const newInterests = { ...settings.activity_interests, ...preset.interests };
    setSettings({ weights: normalized, activity_interests: newInterests });
    toast.success(`Applied ${preset.name} preset`);
  }

  return (
    <div className="h-full flex bg-app">
      {/* Sub-sidebar */}
      <aside className="w-48 shrink-0 border-r border-surface-3 bg-surface-0 p-2 hidden sm:block">
        {CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          return (
            <button
              key={cat.key}
              onClick={() => setActive(cat.key)}
              className={cn(
                "w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors mb-0.5",
                active === cat.key ? "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-semibold" : "text-text-secondary hover:bg-surface-2",
              )}
            >
              <Icon className="w-4 h-4" />
              {cat.label}
            </button>
          );
        })}
      </aside>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="max-w-2xl mx-auto space-y-6">
          {/* Mobile category selector */}
          <select value={active} onChange={(e) => setActive(e.target.value)} className="sm:hidden w-full p-2 border border-surface-3 rounded-lg bg-surface-0 text-text-primary text-sm">
            {CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>

          {active === "presets" && (
            <div className="space-y-3">
              <h2 className="font-heading text-lg font-bold text-text-primary">Presets</h2>
              <p className="text-sm text-text-secondary">Quickly adjust weights and interests for your travel style.</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {PRESETS.map((preset) => (
                  <button
                    key={preset.name}
                    onClick={() => applyPreset(preset)}
                    className="text-left p-4 rounded-xl border border-surface-3 bg-surface-0 hover:border-rose-300 hover:shadow-md transition-all"
                  >
                    <div className="text-2xl mb-1">{preset.emoji}</div>
                    <div className="font-semibold text-text-primary">{preset.name}</div>
                    <div className="text-xs text-text-tertiary">{preset.description}</div>
                  </button>
                ))}
              </div>
              <Button variant="outline" size="sm" onClick={() => { setSettings({ ...DEFAULT_SETTINGS, weights: { ...DEFAULT_SETTINGS.weights }, activity_interests: { ...DEFAULT_SETTINGS.activity_interests }, constraint_overrides: {} }); toast.success("Reset to defaults"); }}>
                <RotateCcw className="w-3.5 h-3.5 mr-1.5" /> Reset All Settings
              </Button>
            </div>
          )}

          {active === "weights" && (
            <div className="space-y-4">
              <h2 className="font-heading text-lg font-bold text-text-primary">Scoring Weights</h2>
              <p className="text-sm text-text-secondary">Adjust the importance of each sub-score. Weights auto-normalize to 100%.</p>
              <div className="space-y-3">
                {(Object.keys(settings.weights) as Array<keyof ScoringWeights>).map((key) => (
                  <div key={key}>
                    <div className="flex items-center justify-between mb-1">
                      <Label className="text-sm capitalize">{key}</Label>
                      <span className="text-xs font-mono text-text-tertiary">{Math.round(settings.weights[key] * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={50}
                      value={Math.round(settings.weights[key] * 100)}
                      onChange={(e) => {
                        // P1-2: single normalized setSettings call (was double-recompute)
                        const newWeights = { ...settings.weights, [key]: Number(e.target.value) / 100 };
                        setSettings({ weights: normalizeWeights(newWeights) });
                      }}
                      className="w-full accent-rose-500"
                      aria-label={`${key} weight`} // A11y-14
                    />
                  </div>
                ))}
              </div>
              <Button variant="outline" size="sm" onClick={() => setSettings({ weights: DEFAULT_SETTINGS.weights })}>
                <RotateCcw className="w-3.5 h-3.5 mr-1.5" /> Reset Weights
              </Button>
            </div>
          )}

          {active === "interests" && (
            <div className="space-y-4">
              <h2 className="font-heading text-lg font-bold text-text-primary">Activity Interests</h2>
              <p className="text-sm text-text-secondary">What do you love doing while traveling? Higher = more interested.</p>
              <div className="space-y-3">
                {ACTIVITY_KEYS.map((key) => (
                  <div key={key}>
                    <div className="flex items-center justify-between mb-1">
                      <Label className="text-sm capitalize">{key}</Label>
                      <span className="text-xs font-mono text-text-tertiary">{Math.round(settings.activity_interests[key] * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={30}
                      value={Math.round(settings.activity_interests[key] * 100)}
                      onChange={(e) => setActivityInterests({ [key]: Number(e.target.value) / 100 } as Partial<ActivityInterests>)}
                      className="w-full accent-rose-500"
                    />
                  </div>
                ))}
              </div>
              <Button variant="outline" size="sm" onClick={() => setSettings({ activity_interests: DEFAULT_SETTINGS.activity_interests })}>
                <RotateCcw className="w-3.5 h-3.5 mr-1.5" /> Reset Interests
              </Button>
            </div>
          )}

          {active === "budget" && (
            <div className="space-y-4">
              <h2 className="font-heading text-lg font-bold text-text-primary">Budget</h2>
              <div className="space-y-3">
                <div>
                  <Label className="text-sm">Total trip budget (USD)</Label>
                  <Input type="number" value={settings.budget_usd} onChange={(e) => { if (e.target.value === "") return; const n = Number(e.target.value); if (Number.isFinite(n) && n >= 0) setSettings({ budget_usd: n }); }} className="mt-1" />
                </div>
                <div>
                  <Label className="text-sm">Max daily budget (USD)</Label>
                  <Input type="number" value={settings.max_daily_budget} onChange={(e) => { if (e.target.value === "") return; const n = Number(e.target.value); if (Number.isFinite(n) && n >= 0) setSettings({ max_daily_budget: n }); }} className="mt-1" />
                </div>
                <div>
                  <Label className="text-sm">Max transport budget (USD)</Label>
                  <Input type="number" value={settings.max_transport_budget} onChange={(e) => { if (e.target.value === "") return; const n = Number(e.target.value); if (Number.isFinite(n) && n >= 0) setSettings({ max_transport_budget: n }); }} className="mt-1" />
                </div>
                <div>
                  <Label className="text-sm">Visa budget (USD)</Label>
                  <Input type="number" value={settings.visa_budget_usd} onChange={(e) => { if (e.target.value === "") return; const n = Number(e.target.value); if (Number.isFinite(n) && n >= 0) setSettings({ visa_budget_usd: n }); }} className="mt-1" />
                </div>
                <div>
                  <Label className="text-sm">Risk tolerance</Label>
                  <select
                    value={settings.risk_tolerance}
                    onChange={(e) => setSettings({ risk_tolerance: e.target.value as RiskTolerance })}
                    className="mt-1 w-full p-2 border border-surface-3 rounded-lg bg-surface-0 text-text-primary text-sm"
                  >
                    <option value="LOW">Low — avoid all risks</option>
                    <option value="MEDIUM">Medium — balanced</option>
                    <option value="HIGH">High — adventurous</option>
                  </select>
                </div>
                {/* v8 (task10-visas) — multi-passport picker.
                    The first passport in the list is the "primary" passport
                    used by the scoring engine and HC-02 overstay check. */}
                <div>
                  <Label className="text-sm">Passports</Label>
                  <p className="text-xs text-text-tertiary mt-0.5">
                    Add every passport you hold. The top one is your <span className="font-semibold">primary</span> passport — used for visa scoring & overstay checks. Click a passport to make it primary.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {passports.map((code, idx) => {
                      const opt = PASSPORT_OPTIONS.find((o) => o.code === code);
                      const label = opt ? opt.label : code;
                      const isPrimary = idx === 0;
                      return (
                        <span
                          key={code}
                          className={cn(
                            "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs cursor-pointer transition-colors",
                            isPrimary
                              ? "border-rose-400 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-semibold"
                              : "border-surface-3 bg-surface-1 text-text-secondary hover:border-rose-300",
                          )}
                          title={isPrimary ? "Primary passport — click another to switch" : `Click to make ${code} primary`}
                          onClick={() => makePrimary(code)}
                        >
                          {isPrimary && <span className="text-[10px] uppercase tracking-wide">★</span>}
                          {label}
                          {passports.length > 1 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                removePassport(code);
                              }}
                              className="ml-0.5 text-text-tertiary hover:text-rose-600"
                              aria-label={`Remove ${code} passport`}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </span>
                      );
                    })}
                  </div>
                  <div className="mt-2 flex gap-1.5">
                    <select
                      value={newPassport}
                      onChange={(e) => setNewPassport(e.target.value)}
                      className="flex-1 p-2 border border-surface-3 rounded-lg bg-surface-0 text-text-primary text-sm"
                      aria-label="Select passport to add"
                    >
                      {PASSPORT_OPTIONS.map((o) => (
                        <option key={o.code} value={o.code}>{o.label}</option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => addPassport(newPassport)}
                    >
                      <Plus className="w-3.5 h-3.5 mr-1" /> Add
                    </Button>
                  </div>
                  {passports.length === 0 && (
                    <p className="text-xs text-amber-600 mt-1">No passports set — defaulting to EU.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {active === "constraints" && (
            <div className="space-y-4">
              <h2 className="font-heading text-lg font-bold text-text-primary">Hard Constraints</h2>
              <p className="text-sm text-text-secondary">Disable constraints you want to ignore. BLOCK constraints stop scoring; WARN constraints issue warnings.</p>
              <div className="space-y-2">
                {CONSTRAINTS.map((c) => {
                  const enabled = settings.constraint_overrides[c.id] !== false;
                  return (
                    <div key={c.id} className="flex items-center justify-between p-3 rounded-lg border border-surface-3 bg-surface-0">
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold text-text-primary">{c.id} · {c.label}</div>
                        <div className="text-xs text-text-tertiary">{c.desc}</div>
                      </div>
                      <Switch
                        checked={enabled}
                        onCheckedChange={(v) => setSettings({ constraint_overrides: { ...settings.constraint_overrides, [c.id]: v } })}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {active === "festivals" && (
            <div className="space-y-4">
              <h2 className="font-heading text-lg font-bold text-text-primary">Festival Tier Weights</h2>
              <p className="text-sm text-text-secondary">Control how much each festival tier contributes to the Festival sub-score. Tier 1 = major international festivals, Tier 3 = local events.</p>
              <div className="space-y-4">
                {([
                  { key: "tier1", label: "Tier 1 (Major)", desc: "e.g. Songkran, Holi, Naadam" },
                  { key: "tier2", label: "Tier 2 (Regional)", desc: "e.g. Full Moon Party, Lantern Festival" },
                  { key: "tier3", label: "Tier 3 (Local)", desc: "e.g. local temple fairs" },
                ] as const).map(({ key, label, desc }) => (
                  <div key={key}>
                    <div className="flex items-center justify-between mb-1">
                      <div>
                        <Label className="text-sm font-semibold">{label}</Label>
                        <p className="text-xs text-text-tertiary">{desc}</p>
                      </div>
                      <span className="text-xs font-mono text-text-tertiary">{Math.round(settings.festival_weights[key] * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(settings.festival_weights[key] * 100)}
                      onChange={(e) => setSettings({ festival_weights: { ...settings.festival_weights, [key]: Number(e.target.value) / 100 } })}
                      className="w-full accent-rose-500"
                      aria-label={`${label} weight`}
                    />
                  </div>
                ))}
              </div>
              <Button variant="outline" size="sm" onClick={() => setSettings({ festival_weights: { tier1: 1.0, tier2: 0.7, tier3: 0.4 } })}>
                <RotateCcw className="w-3.5 h-3.5 mr-1.5" /> Reset Festival Weights
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
