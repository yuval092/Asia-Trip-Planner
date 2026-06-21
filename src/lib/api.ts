// ───────────────────────────────────────────────────────────────────────────
// v4.0 Pillar 2 — Client-side API helper
//
// Thin wrappers around the /api/trips, /api/share, and /api/export endpoints.
// Uses a localStorage owner-token (UUID) so the same browser keeps CRUD
// ownership across reloads without needing OAuth.
// ───────────────────────────────────────────────────────────────────────────

"use client";

import { v4 as uuidv4 } from "uuid";
import type { RegionVisit, UserSettings } from "@/types";

const OWNER_TOKEN_KEY = "abp-owner-token";

/** Read (or lazily create) the localStorage owner token for this browser. */
export function getOwnerToken(): string {
  if (typeof window === "undefined") return "";
  let token = window.localStorage.getItem(OWNER_TOKEN_KEY);
  if (!token) {
    token = uuidv4();
    window.localStorage.setItem(OWNER_TOKEN_KEY, token);
  }
  return token;
}

// ── Response types (mirror of what /api/trips returns) ─────────────────────

export interface CloudVisit extends RegionVisit {
  id: string;
  order_idx: number;
}

export interface CloudTrip {
  id: string;
  ownerToken: string;
  name: string;
  startDate: string;
  settings: UserSettings | Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  visits: CloudVisit[];
  isOwner?: boolean;
}

export interface ShareLinkResult {
  shortCode: string;
  expiresAt: string;
}

export interface ResolvedShare {
  shortCode: string;
  expiresAt: string;
  trip: Omit<CloudTrip, "ownerToken" | "isOwner">;
}

// ── API functions ───────────────────────────────────────────────────────────

/**
 * Save the current itinerary to the cloud. Creates a new trip (POST /api/trips)
 * using the browser's owner token, returning the persisted trip including its
 * server-assigned id.
 */
export async function saveTripToCloud(
  visits: RegionVisit[],
  startDate: string,
  settings: UserSettings,
  name: string,
): Promise<CloudTrip> {
  const ownerToken = getOwnerToken();
  const res = await fetch("/api/trips", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name,
      startDate,
      visits: visits.map((v, idx) => ({
        visit_id: v.visit_id,
        region_id: v.region_id,
        start_date: v.start_date,
        end_date: v.end_date,
        duration_days: v.duration_days,
        gap_days_before: v.gap_days_before,
        is_transit: v.is_transit,
        order_idx: idx,
      })),
      settings,
      ownerToken,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Failed to save trip (HTTP ${res.status})`);
  }
  return (await res.json()) as CloudTrip;
}

/** Fetch a single trip by id (optionally with ownerToken for write access). */
export async function loadTripFromCloud(tripId: string): Promise<CloudTrip> {
  const ownerToken = getOwnerToken();
  const res = await fetch(`/api/trips/${encodeURIComponent(tripId)}?ownerToken=${encodeURIComponent(ownerToken)}`, {
    method: "GET",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Failed to load trip (HTTP ${res.status})`);
  }
  return (await res.json()) as CloudTrip;
}

/** List all trips owned by this browser's owner token. */
export async function listMyTrips(): Promise<CloudTrip[]> {
  const ownerToken = getOwnerToken();
  const res = await fetch(`/api/trips?ownerToken=${encodeURIComponent(ownerToken)}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Failed to list trips (HTTP ${res.status})`);
  }
  const data = await res.json();
  return data.trips as CloudTrip[];
}

/** Create a share link for a trip. Returns the short code + expiry. */
export async function createShareLink(tripId: string): Promise<ShareLinkResult> {
  const ownerToken = getOwnerToken();
  const res = await fetch("/api/share", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tripId, ownerToken }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Failed to create share link (HTTP ${res.status})`);
  }
  return (await res.json()) as ShareLinkResult;
}

/** Resolve a share short code to the underlying trip (read-only). */
export async function resolveShareLink(code: string): Promise<ResolvedShare> {
  const res = await fetch(`/api/share/${encodeURIComponent(code)}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Failed to resolve share link (HTTP ${res.status})`);
  }
  return (await res.json()) as ResolvedShare;
}

/**
 * Trigger an iCal download for a trip. The browser will download the .ics file
 * served by /api/export/ical/:id.
 */
export async function exportICal(tripId: string): Promise<void> {
  const url = `/api/export/ical/${encodeURIComponent(tripId)}`;
  const a = document.createElement("a");
  a.href = url;
  a.download = "itinerary.ics";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/** Trigger the plain-text (PDF fallback) download for a trip. */
export async function exportTextSummary(tripId: string): Promise<void> {
  const url = `/api/export/pdf/${encodeURIComponent(tripId)}`;
  const a = document.createElement("a");
  a.href = url;
  a.download = "itinerary.txt";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/** Delete a trip owned by this browser's token. */
export async function deleteTripFromCloud(tripId: string): Promise<void> {
  const ownerToken = getOwnerToken();
  const res = await fetch(
    `/api/trips/${encodeURIComponent(tripId)}?ownerToken=${encodeURIComponent(ownerToken)}`,
    { method: "DELETE" },
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Failed to delete trip (HTTP ${res.status})`);
  }
}
