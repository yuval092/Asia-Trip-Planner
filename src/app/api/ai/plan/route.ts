// ───────────────────────────────────────────────────────────────────────────
// v6.0 — AI Planning Assistant API Route
//
// Server-side only. Receives the user's itinerary + score + settings, builds
// a context-rich system prompt, and calls the z-ai-web-dev-sdk LLM to produce
// a markdown response. Includes an in-memory rate limiter (10 req/min per IP).
// ───────────────────────────────────────────────────────────────────────────

import { NextResponse } from "next/server";
import ZAI from "z-ai-web-dev-sdk";
import { REGIONS } from "@/lib/data";
import type { RegionVisit, ScoreResult, UserSettings, TravelRegion } from "@/types";

// ── Types ───────────────────────────────────────────────────────────────────

interface PlanRequestBody {
  message: string;
  itinerary: {
    visits: RegionVisit[];
    tripStartDate: string;
    settings: UserSettings | Partial<UserSettings>;
  };
  score: ScoreResult;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
}

// ── Rate Limiter ────────────────────────────────────────────────────────────
// 10 requests per minute per IP. Map<ip, timestamps[]>.

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 10;
const rateLimitMap = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const cutoff = now - RATE_LIMIT_WINDOW_MS;
  const recent = (rateLimitMap.get(ip) ?? []).filter((t) => t > cutoff);
  if (recent.length >= RATE_LIMIT_MAX) {
    rateLimitMap.set(ip, recent);
    return true;
  }
  recent.push(now);
  rateLimitMap.set(ip, recent);
  return false;
}

function getClientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]!.trim();
  const real = req.headers.get("x-real-ip");
  if (real) return real.trim();
  return "unknown";
}

// ── System Prompt Builder ───────────────────────────────────────────────────

function formatPeakMonths(months: number[]): string {
  if (!months || months.length === 0) return "—";
  return months.map((m) => m.toString().padStart(2, "0")).join(",");
}

function regionName(regionId: string): string {
  const r: TravelRegion | undefined = REGIONS[regionId];
  return r ? r.region_name : regionId;
}

function buildRegionsList(): string {
  const lines: string[] = [];
  for (const r of Object.values(REGIONS)) {
    const dests = r.destinations ? ` | destinations: ${r.destinations.slice(0, 3).join(", ")}` : "";
    const health = r.health_risk_score !== undefined ? ` | health_risk: ${Math.round(r.health_risk_score * 100)}/100` : "";
    const emoji = r.emoji || "";
    lines.push(
      `- ${r.region_id} | ${emoji} ${r.region_name} | ${r.country_code} | peak:${formatPeakMonths(r.peak_months)} | $${r.daily_budget_usd[0]}-${r.daily_budget_usd[1]}/day${dests}${health}`,
    );
  }
  return lines.join("\n");
}

function buildItineraryContext(visits: RegionVisit[], tripStartDate: string): string {
  if (!visits || visits.length === 0) {
    return "Itinerary is currently EMPTY (no regions added yet).";
  }
  const lines: string[] = [`Trip start date: ${tripStartDate}`, "Stops (in order):"];
  visits.forEach((v, i) => {
    const name = regionName(v.region_id);
    lines.push(
      `  ${i + 1}. ${name} (${v.region_id}) — ${v.start_date} → ${v.end_date} · ${v.duration_days}d` +
        (v.gap_days_before > 0 ? ` · +${v.gap_days_before}d gap` : "") +
        (v.is_transit ? " · [transit]" : ""),
    );
  });
  const totalDays = visits.reduce((s, v) => s + v.duration_days, 0);
  lines.push(`Total in-region days: ${totalDays}`);
  return lines.join("\n");
}

function buildScoreContext(score: ScoreResult | undefined): string {
  if (!score) return "Score: not computed.";
  const pct = (n: number) => `${Math.round((n || 0) * 100)}`;
  const lines = [
    `Total score: ${pct(score.total)}/100 ${score.blocked ? "(BLOCKED by hard constraints)" : ""}`,
    "9-axis breakdown:",
    `  • Weather:    ${pct(score.weather)}`,
    `  • Transport:  ${pct(score.transport)}`,
    `  • Cost:       ${pct(score.cost)}`,
    `  • Social:     ${pct(score.social)}`,
    `  • Activity:   ${pct(score.activity)}`,
    `  • Diversity:  ${pct(score.diversity)}`,
    `  • Risk:       ${pct(score.risk)}`,
    `  • Festival:   ${pct(score.festival)}`,
    `  • Visa:       ${pct(score.visa)}`,
  ];
  if (score.auxiliary) {
    const a = score.auxiliary;
    lines.push(
      `Auxiliary: ${a.countries_visited} countries, ${a.regions_visited} regions, ${Math.round(a.total_estimated_cost_usd)}$ total cost, ${a.transport_legs} transport legs, ${a.peak_season_days}d peak / ${a.off_season_days}d off-season, backtracking=${a.backtracking_index.toFixed(2)}`,
    );
  }
  if (score.blockViolations && score.blockViolations.length > 0) {
    lines.push(
      "BLOCK violations: " + score.blockViolations.map((v) => `${v.constraint_id}: ${v.message}`).join(" | "),
    );
  }
  if (score.warnings && score.warnings.length > 0) {
    lines.push("Warnings: " + score.warnings.map((v) => `${v.constraint_id}: ${v.message}`).join(" | "));
  }
  if (score.recommendations && score.recommendations.length > 0) {
    lines.push(
      "Top recommendations: " +
        score.recommendations
          .slice(0, 5)
          .map((r) => `[${r.type}] ${r.description} (Δ${pct(r.expected_score_delta)})`)
          .join(" | "),
    );
  }
  return lines.join("\n");
}

function buildSettingsContext(settings: Partial<UserSettings> | undefined): string {
  if (!settings) return "Settings: defaults.";
  const lines: string[] = [];
  if (settings.budget_usd !== undefined) lines.push(`Total budget: $${settings.budget_usd}`);
  if (settings.max_daily_budget !== undefined) lines.push(`Max daily budget: $${settings.max_daily_budget}`);
  if (settings.max_transport_budget !== undefined)
    lines.push(`Max transport budget: $${settings.max_transport_budget}`);
  if (settings.visa_budget_usd !== undefined) lines.push(`Visa budget: $${settings.visa_budget_usd}`);
  // v8 (task10-visas) — surface all passports (primary first) so the AI can
  // suggest visa runs / pick the most-favorable passport per country.
  if (settings.passports && settings.passports.length > 0) {
    lines.push(`Passports held: ${settings.passports.join(", ")} (primary: ${settings.passports[0]})`);
  } else if (settings.passport_nationality) {
    lines.push(`Passport: ${settings.passport_nationality}`);
  }
  if (settings.risk_tolerance) lines.push(`Risk tolerance: ${settings.risk_tolerance}`);
  if (settings.activity_interests) {
    const top = Object.entries(settings.activity_interests)
      .sort((a, b) => (b[1] as number) - (a[1] as number))
      .slice(0, 5)
      .map(([k, v]) => `${k}(${Math.round((v as number) * 100)})`)
      .join(", ");
    lines.push(`Top activity interests: ${top}`);
  }
  if (settings.weights) {
    const top = Object.entries(settings.weights)
      .sort((a, b) => (b[1] as number) - (a[1] as number))
      .slice(0, 5)
      .map(([k, v]) => `${k}(${Math.round((v as number) * 100)})`)
      .join(", ");
    lines.push(`Top scoring weights: ${top}`);
  }
  return lines.length > 0 ? lines.join("\n") : "Settings: defaults.";
}

function buildSystemPrompt(body: PlanRequestBody): string {
  const { itinerary, score } = body;
  const regionsList = buildRegionsList();
  const itinCtx = buildItineraryContext(itinerary?.visits ?? [], itinerary?.tripStartDate ?? "—");
  const scoreCtx = buildScoreContext(score);
  const settingsCtx = buildSettingsContext(itinerary?.settings);

  return [
    "You are the AI Planning Assistant for the Asia Backpacking Trip Planner.",
    "You help users plan multi-week backpacking trips across 15 countries in Asia by analyzing their itinerary, score breakdown, and personal preferences.",
    "",
    "## App features you can reference",
    "- 57 regions across 15 countries (Thailand, Vietnam, India, Nepal, Sri Lanka, Cambodia, Laos, China, Taiwan, Japan, Philippines, Indonesia, Mongolia, Georgia, Kyrgyzstan)",
    "- 9-axis scoring (Weather, Transport, Cost, Social, Activity, Diversity, Risk, Festival, Visa) + 8 hard constraints",
    "- Cost-based transport model (3192 directed pairs, supports route chaining A→C→B)",
    "- 3 optimizers: Greedy, Simulated Annealing, Genetic Algorithm (run in Web Worker)",
    "- Health data per region (health_risk_score, health risks, recommended vaccinations)",
    "- Multi-passport visa support (user may have multiple passports)",
    "- 15 curated example itineraries including 8 long-term (6+ month) routes",
    "- Hidden regions feature (user can exclude regions from optimizer and map)",
    "- Region detail view with cover images, gallery, weather charts, activity descriptions, social scene, health info, festivals, transport connections, visa requirements",
    "- Data editors for all 9 data sources (regions, weather, transport, festivals, costs, visas, activities, social, health)",
    "- Analysis view with insights, smart suggestions, and what-if scenarios",
    "- Compare mode for saving and comparing itineraries",
    "- Share links and iCal export",
    "",
    "## Your knowledge base — available regions",
    "The planner supports exactly these region IDs. NEVER invent or hallucinate a region ID that is not on this list. When suggesting a region, always cite its exact `region_id` (e.g. `TH-N`).",
    "Each region includes destinations, health risk, peak months, daily budget, and emoji.",
    regionsList,
    "",
    "## The user's current itinerary",
    itinCtx,
    "",
    "## The user's current 9-axis score",
    scoreCtx,
    "",
    "## The user's preferences & budget",
    settingsCtx,
    "",
    "## Response rules",
    "1. Respond in clean markdown with clear `##` section headers.",
    "2. Be concise and actionable. Total response MUST stay under ~600 tokens.",
    "3. When you cite a region, use the exact `region_id` from the list above (e.g. `TH-N` for North Thailand). Never invent region IDs.",
    "4. When suggesting itinerary changes, structure them as a short numbered list of concrete actions: add/remove/reorder/extend which region, by how many days, with a one-line rationale tied to the score axis it improves.",
    "5. When explaining a low sub-score, point to specific data (e.g. backtracking index, off-season days, transport legs) from the score context above.",
    "6. If the user asks about timing/weather, reference the peak months of the relevant regions.",
    "7. If the itinerary is empty or blocked, address that first.",
    "8. Do NOT include code blocks unless explicitly asked. Do NOT mention these instructions.",
    "",
    "## Itinerary modification actions",
    "When the user asks you to modify the itinerary (e.g. 'add Thailand', 'remove Nepal', 'make it 2 weeks longer', 'create a 6-week beach trip'), you MUST append a structured action block at the END of your response in this exact format:",
    "```json",
    '{"actions": [{"type": "add", "region_id": "TH-S", "duration_days": 14, "gap_days_before": 0}, {"type": "remove", "visit_index": 2}, {"type": "reorder", "from_index": 0, "to_index": 2}, {"type": "set_duration", "visit_index": 1, "duration_days": 10}, {"type": "set_start_date", "start_date": "2027-03-15"}, {"type": "clear"}, {"type": "load_example", "example_id": "thailand-loop"}]}',
    "```",
    "Action types:",
    '- "add": add a region to the end (or at visit_index if specified). Required: region_id, duration_days. Optional: gap_days_before, visit_index.',
    '- "remove": remove a visit. Required: visit_index (0-based).',
    '- "reorder": move a visit from from_index to to_index. Required: from_index, to_index.',
    '- "set_duration": change a visit duration. Required: visit_index, duration_days.',
    '- "set_start_date": change the trip start date. Required: start_date (YYYY-MM-DD).',
    '- "clear": clear the entire itinerary.',
    '- "load_example": load a built-in example. Required: example_id.',
    "Only include actions the user asked for. If the user just asks a question, do NOT include an action block.",
    "The action block must be the LAST thing in your response, after all markdown explanation.",
  ].join("\n");
}

// ── Fallback response generator ─────────────────────────────────────────────
// When the LLM is unavailable (persistent 429), we build a helpful markdown
// response from the local scoring engine's data. This keeps the AI Assistant
// useful even when the upstream quota is exhausted — the user still gets
// their score breakdown, top recommendations, and constraint warnings.

function buildFallbackResponse(body: PlanRequestBody): string {
  const { itinerary, score, message } = body;
  const visits = itinerary?.visits ?? [];
  const lines: string[] = [];

  lines.push("> ⚠️ **The AI service is currently rate-limited.** Below is an automated analysis from your trip data. Try again in a minute for a full AI response.");
  lines.push("");

  // If the user's message looks like they want to add/modify regions, note
  // that the action block can't be generated without the LLM.
  const wantsModification = /\b(add|remove|swap|change|extend|shorten|reorder|move)\b/i.test(message);

  if (visits.length === 0) {
    lines.push("## Your itinerary is empty");
    lines.push("");
    lines.push("Your itinerary doesn't have any regions yet. Here's how to get started:");
    lines.push("");
    lines.push("1. **Open the Map** and click any region marker to see details.");
    lines.push("2. Click **Add to Itinerary** on any region you're interested in.");
    lines.push("3. Visit the **Examples** view to load a pre-built route (e.g. the Thailand Loop or Himalayan Trek).");
    lines.push("4. Use the **Optimize** tool to let the engine suggest improvements.");
    lines.push("");
    lines.push("Once you have a few stops, I can analyze your weather timing, transport costs, budget, and more.");
  } else {
    lines.push(`## Your itinerary: ${visits.length} stop${visits.length === 1 ? "" : "s"}`);
    lines.push("");
    visits.forEach((v, i) => {
      const name = regionName(v.region_id);
      lines.push(`${i + 1}. **${name}** (${v.region_id}) — ${v.duration_days}d${v.gap_days_before > 0 ? ` · +${v.gap_days_before}d gap` : ""}`);
    });
    lines.push("");

    // Score summary
    if (score) {
      const pct = (n: number) => `${Math.round((n || 0) * 100)}`;
      lines.push("## Score breakdown");
      lines.push("");
      lines.push(`**Total: ${pct(score.total)}/100**${score.blocked ? " ⛔ Blocked by hard constraints" : ""}`);
      lines.push("");
      lines.push("| Axis | Score |");
      lines.push("|------|-------|");
      lines.push(`| Weather | ${pct(score.weather)}/100 |`);
      lines.push(`| Transport | ${pct(score.transport)}/100 |`);
      lines.push(`| Cost | ${pct(score.cost)}/100 |`);
      lines.push(`| Social | ${pct(score.social)}/100 |`);
      lines.push(`| Activity | ${pct(score.activity)}/100 |`);
      lines.push(`| Diversity | ${pct(score.diversity)}/100 |`);
      lines.push(`| Risk | ${pct(score.risk)}/100 |`);
      lines.push(`| Festival | ${pct(score.festival)}/100 |`);
      lines.push(`| Visa | ${pct(score.visa)}/100 |`);
      lines.push("");

      // Block violations
      if (score.blockViolations && score.blockViolations.length > 0) {
        lines.push("## ⛔ Blocking issues");
        lines.push("");
        for (const v of score.blockViolations) {
          lines.push(`- **${v.constraint_id}**: ${v.message}`);
        }
        lines.push("");
      }

      // Warnings
      if (score.warnings && score.warnings.length > 0) {
        lines.push("## ⚠️ Warnings");
        lines.push("");
        for (const w of score.warnings) {
          lines.push(`- **${w.constraint_id}**: ${w.message}`);
        }
        lines.push("");
      }

      // Recommendations
      if (score.recommendations && score.recommendations.length > 0) {
        lines.push("## 💡 Top recommendations");
        lines.push("");
        for (const r of score.recommendations.slice(0, 5)) {
          const delta = r.expected_score_delta !== undefined ? ` (Δ${Math.round(r.expected_score_delta * 100)})` : "";
          lines.push(`- **[${r.type}]** ${r.description}${delta}`);
        }
        lines.push("");
      }
    }

    if (wantsModification) {
      lines.push("## About your request");
      lines.push("");
      lines.push("I can see you want to modify your itinerary, but the AI action generator is currently unavailable due to rate limiting. You can:");
      lines.push("");
      lines.push("- **Manually add/remove regions** from the Itinerary view or Map.");
      lines.push("- **Run the Optimizer** (Greedy/SA/GA) for automated suggestions.");
      lines.push("- **Try again in a minute** — the AI will generate a structured action block to apply changes automatically.");
    }
  }

  lines.push("");
  lines.push("---");
  lines.push("*This response was generated locally from your trip data. Try sending your message again shortly for a full AI-powered response.*");

  return lines.join("\n");
}

// ── POST handler ────────────────────────────────────────────────────────────

export async function POST(req: Request) {
  try {
    // Rate limit
    const ip = getClientIp(req);
    if (isRateLimited(ip)) {
      return NextResponse.json(
        { error: "Rate limit exceeded. Max 10 requests per minute. Please wait and try again." },
        { status: 429 },
      );
    }

    // Parse body
    let body: PlanRequestBody;
    try {
      body = (await req.json()) as PlanRequestBody;
    } catch {
      return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }

    if (!body || typeof body.message !== "string" || !body.message.trim()) {
      return NextResponse.json({ error: "Missing required field: message." }, { status: 400 });
    }

    // Build system prompt
    const systemPrompt = buildSystemPrompt(body);

    // Build messages — include up to 6 most recent history turns for context
    const history = (body.history ?? []).slice(-6);
    const messages: Array<{ role: "assistant" | "user"; content: string }> = [
      { role: "assistant", content: systemPrompt },
      ...history.map((h) => ({ role: h.role, content: h.content })),
      { role: "user", content: body.message },
    ];

    // Call the LLM (server-side only).
    // The upstream z-ai-web-dev-sdk shares a free quota across all sessions on
    // this host, so it can return HTTP 429 ("Too many requests") even on a
    // user's very first request. We:
    //   1. Disable "thinking" mode — it burns 3–5× more tokens per request
    //      and exhausts the shared quota much faster. The LLM skill docs
    //      recommend `thinking: { type: "disabled" }` for standard chat.
    //   2. Retry with exponential backoff (1s → 2s → 4s) on 429.
    //   3. If all retries fail, fall back to a locally-generated response
    //      built from the score engine's recommendations so the user still
    //      gets actionable value instead of a dead-end error.
    const zai = await ZAI.create();

    const MAX_RETRIES = 3;
    let lastErr: unknown = null;
    let completion;
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        completion = await zai.chat.completions.create({
          messages,
          thinking: { type: "disabled" },
        });
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        const is429 = msg.includes("429") || msg.toLowerCase().includes("too many requests");
        if (!is429 || attempt === MAX_RETRIES) break;
        // Exponential backoff: 1000ms, 2000ms, 4000ms
        const delayMs = 1000 * Math.pow(2, attempt);
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }

    if (lastErr) {
      const msg = lastErr instanceof Error ? lastErr.message : String(lastErr);
      const is429 = msg.includes("429") || msg.toLowerCase().includes("too many requests");
      console.error("[/api/ai/plan] error after retries:", msg);
      // Graceful fallback: generate a helpful response from local data so the
      // user isn't blocked when the LLM is rate-limited. Returns 200 (not an
      // error) with a note that the AI was unavailable, plus the engine's
      // own recommendations and score breakdown.
      if (is429) {
        const fallback = buildFallbackResponse(body);
        return NextResponse.json({ content: fallback, fallback: true });
      }
      return NextResponse.json(
        { error: `AI request failed: ${msg}` },
        { status: 500 },
      );
    }

    const content = completion?.choices?.[0]?.message?.content;
    if (!content || !content.trim()) {
      return NextResponse.json(
        { error: "The AI returned an empty response. Please try rephrasing your question." },
        { status: 500 },
      );
    }

    return NextResponse.json({ content });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[/api/ai/plan] error:", message);
    return NextResponse.json(
      { error: `AI request failed: ${message}` },
      { status: 500 },
    );
  }
}

// GET — quick health check (used during dev verification)
export async function GET() {
  return NextResponse.json({
    ok: true,
    route: "/api/ai/plan",
    method: "POST",
    accepts: { message: "string", itinerary: "object", score: "object", history: "array?" },
  });
}
