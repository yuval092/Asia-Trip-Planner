// ───────────────────────────────────────────────────────────────────────────
// v4.0 Pillar 2 — Single-trip API
//
// GET    /api/trips/:id           — fetch trip + visits
// PATCH  /api/trips/:id           — update name/settings (requires ownerToken)
// DELETE /api/trips/:id           — delete trip (requires ownerToken)
// ───────────────────────────────────────────────────────────────────────────

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { serializeTrip } from "../route";

interface TripUpdateBody {
  name?: string;
  startDate?: string;
  settings?: unknown;
  ownerToken: string;
}

function requireOwner(trip: { owner_token: string }, token: string | null) {
  return !!token && trip.owner_token === token;
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const url = new URL(req.url);
  const ownerToken = url.searchParams.get("ownerToken");

  try {
    const trip = await db.trip.findUnique({
      where: { id },
      include: { visits: true },
    });
    if (!trip) {
      return NextResponse.json({ error: "Trip not found." }, { status: 404 });
    }
    // Read access is open (so shared users can view), but we surface a flag
    // indicating whether the caller has write access.
    const isOwner = requireOwner(trip, ownerToken);
    return NextResponse.json({ ...serializeTrip(trip), isOwner });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[GET /api/trips/:id] error:", message);
    return NextResponse.json({ error: `Failed to fetch trip: ${message}` }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  let body: TripUpdateBody;
  try {
    body = (await req.json()) as TripUpdateBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!body?.ownerToken) {
    return NextResponse.json({ error: "Missing required field: ownerToken." }, { status: 401 });
  }

  try {
    const existing = await db.trip.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Trip not found." }, { status: 404 });
    }
    if (!requireOwner(existing, body.ownerToken)) {
      return NextResponse.json({ error: "Forbidden: owner token mismatch." }, { status: 403 });
    }

    const data: Record<string, unknown> = {};
    if (typeof body.name === "string" && body.name.trim()) data.name = body.name;
    if (typeof body.startDate === "string" && body.startDate) data.start_date = body.startDate;
    if (body.settings !== undefined) data.settings = JSON.stringify(body.settings);

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: "No updatable fields provided." }, { status: 400 });
    }

    const trip = await db.trip.update({
      where: { id },
      data,
      include: { visits: true },
    });
    return NextResponse.json(serializeTrip(trip));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[PATCH /api/trips/:id] error:", message);
    return NextResponse.json({ error: `Failed to update trip: ${message}` }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const url = new URL(req.url);
  const ownerToken = url.searchParams.get("ownerToken");

  if (!ownerToken) {
    return NextResponse.json({ error: "Missing required query param: ownerToken." }, { status: 401 });
  }

  try {
    const existing = await db.trip.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Trip not found." }, { status: 404 });
    }
    if (!requireOwner(existing, ownerToken)) {
      return NextResponse.json({ error: "Forbidden: owner token mismatch." }, { status: 403 });
    }
    await db.trip.delete({ where: { id } });
    return NextResponse.json({ ok: true, id });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[DELETE /api/trips/:id] error:", message);
    return NextResponse.json({ error: `Failed to delete trip: ${message}` }, { status: 500 });
  }
}
