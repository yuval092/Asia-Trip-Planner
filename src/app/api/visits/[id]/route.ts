// ───────────────────────────────────────────────────────────────────────────
// v4.0 Pillar 2 — Single-visit mutation API
//
// PATCH  /api/visits/:id — update visit fields (requires ownerToken via ?query)
// DELETE /api/visits/:id — remove visit (requires ownerToken via ?query)
//
// ownerToken is passed as a query param to keep these routes simple and
// side-effect free for GET-less semantics.
// ───────────────────────────────────────────────────────────────────────────

import { NextResponse } from "next/server";
import { db } from "@/lib/db";

interface VisitPatchBody {
  ownerToken?: string;
  region_id?: string;
  start_date?: string;
  end_date?: string;
  duration_days?: number;
  gap_days_before?: number;
  is_transit?: boolean;
  order_idx?: number;
}

async function loadOwnedVisit(id: string, ownerToken: string | null) {
  if (!ownerToken) return { error: NextResponse.json({ error: "Missing ownerToken." }, { status: 401 }) };
  const visit = await db.visit.findUnique({
    where: { id },
    include: { trip: true },
  });
  if (!visit) {
    return { error: NextResponse.json({ error: "Visit not found." }, { status: 404 }) };
  }
  if (visit.trip.owner_token !== ownerToken) {
    return { error: NextResponse.json({ error: "Forbidden: owner token mismatch." }, { status: 403 }) };
  }
  return { visit };
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const url = new URL(req.url);
  const queryToken = url.searchParams.get("ownerToken");

  let body: VisitPatchBody;
  try {
    body = (await req.json()) as VisitPatchBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  // ownerToken may be in body OR query (flexibility for clients).
  const ownerToken = body.ownerToken ?? queryToken;
  const owned = await loadOwnedVisit(id, ownerToken);
  if ("error" in owned) return owned.error;

  try {
    const data: Record<string, unknown> = {};
    if (typeof body.region_id === "string") data.region_id = body.region_id;
    if (typeof body.start_date === "string") data.start_date = body.start_date;
    if (typeof body.end_date === "string") data.end_date = body.end_date;
    if (typeof body.duration_days === "number") data.duration_days = body.duration_days;
    if (typeof body.gap_days_before === "number") data.gap_days_before = body.gap_days_before;
    if (typeof body.is_transit === "boolean") data.is_transit = body.is_transit;
    if (typeof body.order_idx === "number") data.order_idx = body.order_idx;

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: "No updatable fields provided." }, { status: 400 });
    }

    const visit = await db.visit.update({ where: { id }, data });
    return NextResponse.json({
      id: visit.id,
      visit_id: visit.id,
      region_id: visit.region_id,
      start_date: visit.start_date,
      end_date: visit.end_date,
      duration_days: visit.duration_days,
      gap_days_before: visit.gap_days_before,
      is_transit: visit.is_transit,
      order_idx: visit.order_idx,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[PATCH /api/visits/:id] error:", message);
    return NextResponse.json({ error: `Failed to update visit: ${message}` }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const url = new URL(req.url);
  const ownerToken = url.searchParams.get("ownerToken");

  const owned = await loadOwnedVisit(id, ownerToken);
  if ("error" in owned) return owned.error;

  try {
    await db.visit.delete({ where: { id } });
    return NextResponse.json({ ok: true, id });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[DELETE /api/visits/:id] error:", message);
    return NextResponse.json({ error: `Failed to delete visit: ${message}` }, { status: 500 });
  }
}
