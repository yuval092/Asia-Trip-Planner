// ───────────────────────────────────────────────────────────────────────────
// v4.0 Pillar 2 — Trips collection API
//
// POST /api/trips            — create a trip (with optional initial visits)
// GET  /api/trips?ownerToken — list trips owned by a token
//
// Session-less ownership: `ownerToken` is a client-generated UUID stored in
// localStorage. Whoever has the token can mutate the trip.
// ───────────────────────────────────────────────────────────────────────────

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import type { UserSettings } from "@/types";

// ── Input shape for visits coming from the client ──────────────────────────
interface VisitInput {
  visit_id?: string;
  region_id: string;
  start_date: string;
  end_date: string;
  duration_days: number;
  gap_days_before: number;
  is_transit?: boolean;
  order_idx?: number;
}

interface CreateTripBody {
  name: string;
  startDate: string;
  visits?: VisitInput[];
  settings?: UserSettings | Record<string, unknown>;
  ownerToken: string;
}

// ── Helpers ─────────────────────────────────────────────────────────────────

export function serializeTrip(row: {
  id: string;
  owner_token: string;
  name: string;
  start_date: string;
  settings: string;
  created_at: Date;
  updated_at: Date;
  visits?: Array<{
    id: string;
    region_id: string;
    start_date: string;
    end_date: string;
    duration_days: number;
    gap_days_before: number;
    is_transit: boolean;
    order_idx: number;
  }>;
}) {
  let settings: unknown;
  try {
    settings = JSON.parse(row.settings || "{}");
  } catch {
    settings = {};
  }
  return {
    id: row.id,
    ownerToken: row.owner_token,
    name: row.name,
    startDate: row.start_date,
    settings,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    visits: (row.visits ?? [])
      .slice()
      .sort((a, b) => a.order_idx - b.order_idx)
      .map((v) => ({
        id: v.id,
        visit_id: v.id, // alias for client RegionVisit compatibility
        region_id: v.region_id,
        start_date: v.start_date,
        end_date: v.end_date,
        duration_days: v.duration_days,
        gap_days_before: v.gap_days_before,
        is_transit: v.is_transit,
        is_manual_override: false,
        order_idx: v.order_idx,
      })),
  };
}

// ── POST /api/trips ─────────────────────────────────────────────────────────

export async function POST(req: Request) {
  let body: CreateTripBody;
  try {
    body = (await req.json()) as CreateTripBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!body || typeof body.name !== "string" || !body.name.trim()) {
    return NextResponse.json({ error: "Missing required field: name." }, { status: 400 });
  }
  if (!body.ownerToken || typeof body.ownerToken !== "string") {
    return NextResponse.json({ error: "Missing required field: ownerToken." }, { status: 400 });
  }
  if (!body.startDate || typeof body.startDate !== "string") {
    return NextResponse.json({ error: "Missing required field: startDate." }, { status: 400 });
  }

  try {
    const settingsJson = JSON.stringify(body.settings ?? {});
    const trip = await db.trip.create({
      data: {
        owner_token: body.ownerToken,
        name: body.name,
        start_date: body.startDate,
        settings: settingsJson,
        visits: {
          create: (body.visits ?? []).map((v, idx) => ({
            region_id: v.region_id,
            start_date: v.start_date ?? "",
            end_date: v.end_date ?? "",
            duration_days: v.duration_days ?? 0,
            gap_days_before: v.gap_days_before ?? 0,
            is_transit: v.is_transit ?? false,
            order_idx: v.order_idx ?? idx,
          })),
        },
      },
      include: { visits: true },
    });

    return NextResponse.json(serializeTrip(trip), { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[POST /api/trips] error:", message);
    return NextResponse.json({ error: `Failed to create trip: ${message}` }, { status: 500 });
  }
}

// ── GET /api/trips?ownerToken=... ───────────────────────────────────────────

export async function GET(req: Request) {
  const url = new URL(req.url);
  const ownerToken = url.searchParams.get("ownerToken");

  if (!ownerToken) {
    return NextResponse.json(
      { error: "Missing required query param: ownerToken." },
      { status: 400 },
    );
  }

  try {
    const trips = await db.trip.findMany({
      where: { owner_token: ownerToken },
      include: { visits: true },
      orderBy: { updated_at: "desc" },
    });
    return NextResponse.json({ trips: trips.map(serializeTrip) });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[GET /api/trips] error:", message);
    return NextResponse.json({ error: `Failed to list trips: ${message}` }, { status: 500 });
  }
}
