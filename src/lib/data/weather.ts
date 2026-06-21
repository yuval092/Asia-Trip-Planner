import type { WeatherRecord, WeatherCategory, TravelRegion } from "@/types";
import { REGIONS } from "./regions";

// ───────────────────────────────────────────────────────────────────────────
// Weather Data Matrix
// Half-month granularity for months 1-12 (full year, so off-season regions
// outside the trip window still have data). 24 records per region per year.
// ───────────────────────────────────────────────────────────────────────────

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

/** Classify weather_score into a category. */
function classify(raw: number): WeatherCategory {
  if (raw >= 0.85) return "EXCELLENT";
  if (raw >= 0.7) return "GOOD";
  if (raw >= 0.5) return "REASONABLE";
  return "NOT_RECOMMENDED";
}

/** Compute weather_score (0–1) using a calibration formula based on rainfall,
 * temperature (target ~26°C), humidity, and rainy days. */
function computeWeatherScore(
  rainfall_mm: number,
  temp_avg_c: number,
  humidity_pct: number,
  rainy_days: number,
): number {
  const rain_factor = clamp(rainfall_mm / 250, 0, 1);
  const temp_factor = 1 - Math.abs(temp_avg_c - 26) / 20;
  const humidity_factor = clamp((humidity_pct - 60) / 40, 0, 1);
  const sunshine_factor = clamp((12 - rainy_days * 0.8) / 12, 0, 1);
  return clamp(
    0.4 * (1 - rain_factor) + 0.3 * temp_factor + 0.2 * (1 - humidity_factor) + 0.1 * sunshine_factor,
    0,
    1,
  );
}

interface ClimateProfile {
  // 12 monthly averages: temperature (°C), rainfall (mm), humidity (%), rainy_days
  // Index 0 = January, 11 = December
  monthly: Array<{ t: number; r: number; h: number; rd: number }>;
  base_uv: number;
  base_swell: number | null;
  typhoon_months: number[];
}

// Realistic monthly climate profiles per region. Sources: NOAA, regional met offices.
// Each entry is [Jan, Feb, Mar, Apr, May, Jun, Jul, Aug, Sep, Oct, Nov, Dec].
const CLIMATE: Record<string, ClimateProfile> = {
  "TH-SW": {
    monthly: [
      { t: 27, r: 30, h: 75, rd: 3 }, // Jan
      { t: 28, r: 30, h: 75, rd: 3 }, // Feb
      { t: 29, r: 60, h: 75, rd: 5 }, // Mar
      { t: 30, r: 120, h: 78, rd: 8 }, // Apr
      { t: 30, r: 200, h: 82, rd: 14 }, // May (monsoon starts)
      { t: 29, r: 200, h: 85, rd: 16 }, // Jun
      { t: 28, r: 250, h: 86, rd: 18 }, // Jul (peak monsoon)
      { t: 28, r: 250, h: 86, rd: 18 }, // Aug
      { t: 28, r: 280, h: 86, rd: 17 }, // Sep
      { t: 28, r: 250, h: 84, rd: 16 }, // Oct
      { t: 27, r: 180, h: 80, rd: 12 }, // Nov
      { t: 27, r: 60, h: 75, rd: 6 }, // Dec
    ],
    base_uv: 9,
    base_swell: 1.0,
    typhoon_months: [9, 10, 11],
  },
  "TH-C": {
    monthly: [
      { t: 26, r: 10, h: 65, rd: 1 }, { t: 28, r: 20, h: 65, rd: 2 },
      { t: 30, r: 30, h: 70, rd: 3 }, { t: 31, r: 70, h: 72, rd: 5 },
      { t: 31, r: 180, h: 78, rd: 12 }, { t: 30, r: 160, h: 80, rd: 13 },
      { t: 30, r: 180, h: 80, rd: 14 }, { t: 30, r: 200, h: 82, rd: 15 },
      { t: 30, r: 280, h: 84, rd: 16 }, { t: 29, r: 230, h: 80, rd: 13 },
      { t: 28, r: 60, h: 72, rd: 5 }, { t: 26, r: 10, h: 65, rd: 1 },
    ],
    base_uv: 8,
    base_swell: null,
    typhoon_months: [],
  },
  "TH-N": {
    monthly: [
      { t: 22, r: 8, h: 65, rd: 1 }, { t: 24, r: 8, h: 58, rd: 1 },
      { t: 28, r: 25, h: 60, rd: 3 }, { t: 31, r: 60, h: 65, rd: 6 },
      { t: 31, r: 160, h: 75, rd: 13 }, { t: 30, r: 140, h: 78, rd: 14 },
      { t: 29, r: 180, h: 80, rd: 16 }, { t: 29, r: 220, h: 82, rd: 17 },
      { t: 29, r: 250, h: 84, rd: 15 }, { t: 28, r: 130, h: 78, rd: 11 },
      { t: 26, r: 50, h: 70, rd: 4 }, { t: 22, r: 15, h: 65, rd: 1 },
    ],
    base_uv: 8,
    base_swell: null,
    typhoon_months: [],
  },
  "VN-NW": {
    monthly: [
      { t: 14, r: 25, h: 80, rd: 6 }, { t: 17, r: 30, h: 80, rd: 7 },
      { t: 21, r: 60, h: 80, rd: 11 }, { t: 24, r: 110, h: 82, rd: 13 },
      { t: 26, r: 220, h: 84, rd: 16 }, { t: 27, r: 250, h: 86, rd: 17 },
      { t: 27, r: 280, h: 86, rd: 17 }, { t: 27, r: 300, h: 86, rd: 17 },
      { t: 25, r: 180, h: 84, rd: 13 }, { t: 22, r: 100, h: 80, rd: 9 },
      { t: 19, r: 60, h: 78, rd: 6 }, { t: 15, r: 30, h: 78, rd: 5 },
    ],
    base_uv: 7,
    base_swell: null,
    typhoon_months: [7, 8, 9],
  },
  "VN-C": {
    monthly: [
      { t: 17, r: 25, h: 78, rd: 6 }, { t: 19, r: 35, h: 80, rd: 8 },
      { t: 22, r: 55, h: 84, rd: 12 }, { t: 25, r: 95, h: 86, rd: 13 },
      { t: 28, r: 170, h: 86, rd: 14 }, { t: 30, r: 220, h: 86, rd: 14 },
      { t: 30, r: 260, h: 88, rd: 15 }, { t: 30, r: 290, h: 88, rd: 16 },
      { t: 28, r: 280, h: 86, rd: 14 }, { t: 25, r: 160, h: 82, rd: 10 },
      { t: 22, r: 80, h: 80, rd: 7 }, { t: 18, r: 30, h: 78, rd: 5 },
    ],
    base_uv: 7,
    base_swell: null,
    typhoon_months: [7, 8, 9, 10],
  },
  "VN-DL": {
    monthly: [
      { t: 19, r: 20, h: 80, rd: 4 }, { t: 21, r: 15, h: 76, rd: 3 },
      { t: 23, r: 40, h: 76, rd: 6 }, { t: 25, r: 90, h: 78, rd: 11 },
      { t: 25, r: 200, h: 84, rd: 17 }, { t: 24, r: 230, h: 86, rd: 18 },
      { t: 23, r: 270, h: 88, rd: 20 }, { t: 23, r: 280, h: 88, rd: 20 },
      { t: 23, r: 280, h: 88, rd: 19 }, { t: 22, r: 220, h: 86, rd: 16 },
      { t: 21, r: 130, h: 82, rd: 11 }, { t: 19, r: 50, h: 80, rd: 6 },
    ],
    base_uv: 8,
    base_swell: null,
    typhoon_months: [9, 10],
  },
  "IN-LH": {
    monthly: [
      { t: 8, r: 90, h: 60, rd: 6 }, { t: 10, r: 90, h: 58, rd: 6 },
      { t: 15, r: 90, h: 55, rd: 6 }, { t: 20, r: 70, h: 50, rd: 5 },
      { t: 24, r: 60, h: 50, rd: 4 }, { t: 26, r: 60, h: 60, rd: 5 },
      { t: 26, r: 180, h: 78, rd: 12 }, { t: 25, r: 200, h: 82, rd: 13 },
      { t: 24, r: 110, h: 75, rd: 7 }, { t: 19, r: 50, h: 60, rd: 3 },
      { t: 13, r: 30, h: 55, rd: 2 }, { t: 9, r: 60, h: 58, rd: 4 },
    ],
    base_uv: 8,
    base_swell: null,
    typhoon_months: [],
  },
  "IN-HH": {
    // High Himalayas - Spiti & Ladakh (Leh ~3,500m). Cold-desert climate in
    // the rain shadow of the Himalaya; very low rainfall year-round. Winter
    // temps are far colder than the prior profile suggested (Leh Jan avg ~-13°C,
    // lows to -25°C). Roads open only Jun–Oct. (Earlier profile was ~6°C too
    // warm in winter and over-stated rainfall.)
    monthly: [
      { t: -13, r: 10, h: 55, rd: 2 }, { t: -9, r: 8, h: 55, rd: 2 },
      { t: 0, r: 10, h: 50, rd: 2 }, { t: 6, r: 5, h: 45, rd: 1 },
      { t: 9, r: 5, h: 45, rd: 1 }, { t: 14, r: 5, h: 45, rd: 1 },
      { t: 17, r: 15, h: 55, rd: 2 }, { t: 17, r: 15, h: 55, rd: 2 },
      { t: 13, r: 10, h: 50, rd: 1 }, { t: 7, r: 5, h: 45, rd: 1 },
      { t: 0, r: 5, h: 50, rd: 1 }, { t: -8, r: 8, h: 55, rd: 2 },
    ],
    base_uv: 11,
    base_swell: null,
    typhoon_months: [],
  },
  "NP-HC": {
    monthly: [
      { t: 10, r: 25, h: 70, rd: 3 }, { t: 13, r: 30, h: 65, rd: 3 },
      { t: 18, r: 50, h: 60, rd: 4 }, { t: 22, r: 70, h: 60, rd: 5 },
      { t: 23, r: 130, h: 70, rd: 9 }, { t: 25, r: 270, h: 82, rd: 15 },
      { t: 25, r: 350, h: 86, rd: 19 }, { t: 25, r: 340, h: 86, rd: 18 },
      { t: 24, r: 200, h: 84, rd: 12 }, { t: 21, r: 50, h: 75, rd: 5 },
      { t: 16, r: 15, h: 70, rd: 2 }, { t: 11, r: 15, h: 70, rd: 2 },
    ],
    base_uv: 8,
    base_swell: null,
    typhoon_months: [],
  },
  "NP-HT": {
    // Himalayas - Trekking Areas — keep first definition.
    monthly: [
      { t: 12, r: 30, h: 70, rd: 3 }, { t: 15, r: 35, h: 65, rd: 3 },
      { t: 20, r: 60, h: 60, rd: 4 }, { t: 23, r: 90, h: 60, rd: 6 },
      { t: 24, r: 180, h: 72, rd: 10 }, { t: 25, r: 350, h: 85, rd: 16 },
      { t: 25, r: 420, h: 88, rd: 20 }, { t: 25, r: 410, h: 88, rd: 19 },
      { t: 24, r: 280, h: 84, rd: 13 }, { t: 21, r: 70, h: 75, rd: 5 },
      { t: 17, r: 20, h: 70, rd: 2 }, { t: 13, r: 20, h: 70, rd: 2 },
    ],
    base_uv: 8,
    base_swell: null,
    typhoon_months: [],
  },
  "NP-ST": {
    monthly: [
      { t: 16, r: 20, h: 70, rd: 2 }, { t: 19, r: 25, h: 65, rd: 2 },
      { t: 24, r: 35, h: 60, rd: 3 }, { t: 28, r: 50, h: 60, rd: 4 },
      { t: 30, r: 110, h: 70, rd: 7 }, { t: 30, r: 280, h: 82, rd: 14 },
      { t: 30, r: 360, h: 86, rd: 17 }, { t: 30, r: 360, h: 86, rd: 17 },
      { t: 29, r: 250, h: 84, rd: 12 }, { t: 27, r: 90, h: 75, rd: 5 },
      { t: 22, r: 15, h: 70, rd: 1 }, { t: 17, r: 15, h: 70, rd: 1 },
    ],
    base_uv: 7,
    base_swell: null,
    typhoon_months: [],
  },
  "PH-PW": {
    monthly: [
      { t: 27, r: 60, h: 82, rd: 6 }, { t: 27, r: 40, h: 80, rd: 5 },
      { t: 28, r: 50, h: 80, rd: 5 }, { t: 29, r: 60, h: 80, rd: 6 },
      { t: 30, r: 130, h: 82, rd: 10 }, { t: 28, r: 180, h: 85, rd: 13 },
      { t: 28, r: 200, h: 86, rd: 14 }, { t: 28, r: 200, h: 86, rd: 14 },
      { t: 28, r: 220, h: 86, rd: 15 }, { t: 28, r: 250, h: 86, rd: 16 },
      { t: 28, r: 200, h: 85, rd: 12 }, { t: 27, r: 120, h: 83, rd: 9 },
    ],
    base_uv: 10,
    base_swell: 1.2,
    typhoon_months: [7, 8, 9, 10],
  },
  "PH-VS": {
    monthly: [
      { t: 27, r: 80, h: 82, rd: 7 }, { t: 27, r: 70, h: 80, rd: 6 },
      { t: 28, r: 60, h: 78, rd: 5 }, { t: 29, r: 50, h: 78, rd: 4 },
      { t: 30, r: 80, h: 80, rd: 7 }, { t: 29, r: 130, h: 82, rd: 11 },
      { t: 28, r: 170, h: 84, rd: 13 }, { t: 28, r: 170, h: 84, rd: 13 },
      { t: 28, r: 180, h: 84, rd: 13 }, { t: 28, r: 200, h: 85, rd: 14 },
      { t: 28, r: 190, h: 84, rd: 12 }, { t: 27, r: 130, h: 83, rd: 10 },
    ],
    base_uv: 10,
    base_swell: 1.0,
    typhoon_months: [9, 10, 11],
  },
  "PH-MS": {
    monthly: [
      { t: 27, r: 280, h: 86, rd: 17 }, { t: 27, r: 220, h: 85, rd: 14 },
      { t: 28, r: 140, h: 82, rd: 9 }, { t: 29, r: 70, h: 78, rd: 5 },
      { t: 30, r: 60, h: 78, rd: 5 }, { t: 29, r: 130, h: 82, rd: 11 },
      { t: 28, r: 180, h: 84, rd: 13 }, { t: 28, r: 200, h: 86, rd: 14 },
      { t: 28, r: 220, h: 86, rd: 15 }, { t: 28, r: 260, h: 86, rd: 17 },
      { t: 28, r: 280, h: 87, rd: 18 }, { t: 27, r: 300, h: 87, rd: 18 },
    ],
    base_uv: 10,
    base_swell: 1.5,
    typhoon_months: [11, 12, 1, 2],
  },
  "JP-HC": {
    monthly: [
      { t: 6, r: 50, h: 65, rd: 7 }, { t: 7, r: 60, h: 65, rd: 7 },
      { t: 11, r: 100, h: 65, rd: 9 }, { t: 17, r: 100, h: 65, rd: 8 },
      { t: 22, r: 130, h: 65, rd: 8 }, { t: 26, r: 180, h: 75, rd: 11 },
      { t: 30, r: 180, h: 78, rd: 9 }, { t: 32, r: 100, h: 72, rd: 7 },
      { t: 28, r: 140, h: 75, rd: 9 }, { t: 22, r: 130, h: 72, rd: 8 },
      { t: 16, r: 70, h: 68, rd: 6 }, { t: 9, r: 50, h: 65, rd: 6 },
    ],
    base_uv: 6,
    base_swell: null,
    typhoon_months: [8, 9, 10],
  },
  "JP-AL": {
    monthly: [
      { t: -2, r: 80, h: 70, rd: 11 }, { t: -1, r: 70, h: 68, rd: 10 },
      { t: 4, r: 90, h: 65, rd: 10 }, { t: 11, r: 90, h: 62, rd: 9 },
      { t: 17, r: 100, h: 65, rd: 9 }, { t: 21, r: 130, h: 75, rd: 11 },
      { t: 25, r: 180, h: 78, rd: 11 }, { t: 26, r: 180, h: 78, rd: 10 },
      { t: 22, r: 160, h: 78, rd: 10 }, { t: 16, r: 110, h: 72, rd: 9 },
      { t: 9, r: 80, h: 68, rd: 8 }, { t: 2, r: 70, h: 70, rd: 9 },
    ],
    base_uv: 7,
    base_swell: null,
    typhoon_months: [8, 9],
  },
  "ID-BL": {
    // Bali, Java and Lombok — keep first definition.
    monthly: [
      { t: 27, r: 280, h: 85, rd: 19 }, { t: 27, r: 250, h: 85, rd: 18 },
      { t: 28, r: 200, h: 84, rd: 15 }, { t: 28, r: 130, h: 82, rd: 11 },
      { t: 28, r: 90, h: 80, rd: 7 }, { t: 27, r: 70, h: 78, rd: 6 },
      { t: 27, r: 50, h: 75, rd: 4 }, { t: 27, r: 40, h: 75, rd: 4 },
      { t: 27, r: 50, h: 76, rd: 5 }, { t: 28, r: 100, h: 80, rd: 8 },
      { t: 28, r: 180, h: 84, rd: 13 }, { t: 27, r: 280, h: 86, rd: 19 },
    ],
    base_uv: 11,
    base_swell: 1.3,
    typhoon_months: [],
  },
  MN: {
    monthly: [
      { t: -25, r: 5, h: 60, rd: 3 }, { t: -20, r: 5, h: 60, rd: 3 },
      { t: -10, r: 8, h: 55, rd: 3 }, { t: 2, r: 12, h: 50, rd: 3 },
      { t: 10, r: 20, h: 50, rd: 4 }, { t: 16, r: 50, h: 60, rd: 7 },
      { t: 19, r: 70, h: 65, rd: 9 }, { t: 17, r: 60, h: 65, rd: 8 },
      { t: 10, r: 25, h: 60, rd: 4 }, { t: 1, r: 10, h: 55, rd: 3 },
      { t: -10, r: 7, h: 60, rd: 3 }, { t: -20, r: 5, h: 60, rd: 3 },
    ],
    base_uv: 6,
    base_swell: null,
    typhoon_months: [],
  },
  "CN-YT": {
    monthly: [
      { t: 9, r: 15, h: 65, rd: 4 }, { t: 12, r: 18, h: 60, rd: 4 },
      { t: 16, r: 25, h: 55, rd: 5 }, { t: 19, r: 35, h: 60, rd: 6 },
      { t: 21, r: 95, h: 70, rd: 12 }, { t: 21, r: 180, h: 80, rd: 16 },
      { t: 21, r: 200, h: 82, rd: 17 }, { t: 21, r: 200, h: 82, rd: 17 },
      { t: 19, r: 130, h: 78, rd: 13 }, { t: 16, r: 90, h: 78, rd: 12 },
      { t: 12, r: 40, h: 70, rd: 6 }, { t: 9, r: 15, h: 65, rd: 4 },
    ],
    base_uv: 9,
    base_swell: null,
    typhoon_months: [],
  },
  TW: {
    monthly: [
      { t: 17, r: 90, h: 80, rd: 9 }, { t: 17, r: 100, h: 82, rd: 10 },
      { t: 19, r: 110, h: 82, rd: 11 }, { t: 23, r: 140, h: 80, rd: 10 },
      { t: 26, r: 200, h: 80, rd: 12 }, { t: 28, r: 280, h: 84, rd: 14 },
      { t: 30, r: 250, h: 80, rd: 11 }, { t: 30, r: 280, h: 82, rd: 13 },
      { t: 28, r: 250, h: 82, rd: 12 }, { t: 25, r: 150, h: 78, rd: 9 },
      { t: 22, r: 90, h: 78, rd: 8 }, { t: 18, r: 80, h: 78, rd: 8 },
    ],
    base_uv: 8,
    base_swell: 1.4,
    typhoon_months: [7, 8, 9],
  },
  LK: {
    monthly: [
      { t: 27, r: 90, h: 75, rd: 6 }, { t: 28, r: 70, h: 75, rd: 5 },
      { t: 29, r: 70, h: 75, rd: 5 }, { t: 29, r: 130, h: 78, rd: 10 },
      { t: 29, r: 250, h: 84, rd: 14 }, { t: 28, r: 200, h: 84, rd: 14 },
      { t: 28, r: 130, h: 80, rd: 10 }, { t: 28, r: 110, h: 78, rd: 8 },
      { t: 28, r: 150, h: 80, rd: 10 }, { t: 28, r: 280, h: 86, rd: 16 },
      { t: 28, r: 300, h: 86, rd: 16 }, { t: 27, r: 150, h: 80, rd: 10 },
    ],
    base_uv: 11,
    base_swell: 1.1,
    typhoon_months: [],
  },
  // ── v4.0 beta regions (12 new climate profiles) ──────────────────────
  "LA-N": {
    // Northern Laos (Luang Prabang) — tropical savanna with monsoon May–Oct.
    // Slash-and-burn smoke can affect Mar–Apr visibility.
    monthly: [
      { t: 20, r: 15, h: 70, rd: 2 }, { t: 23, r: 20, h: 65, rd: 2 },
      { t: 27, r: 45, h: 65, rd: 4 }, { t: 29, r: 90, h: 70, rd: 7 },
      { t: 29, r: 180, h: 80, rd: 14 }, { t: 28, r: 240, h: 85, rd: 17 },
      { t: 27, r: 280, h: 87, rd: 19 }, { t: 27, r: 300, h: 87, rd: 20 },
      { t: 27, r: 240, h: 85, rd: 15 }, { t: 25, r: 140, h: 80, rd: 10 },
      { t: 22, r: 40, h: 75, rd: 4 }, { t: 19, r: 15, h: 70, rd: 2 },
    ],
    base_uv: 9,
    base_swell: null,
    typhoon_months: [],
  },
  "KH-AS": {
    // Central Cambodia (Siem Reap) — tropical savanna, monsoon May–Oct.
    monthly: [
      { t: 25, r: 10, h: 70, rd: 1 }, { t: 27, r: 15, h: 70, rd: 2 },
      { t: 29, r: 40, h: 70, rd: 4 }, { t: 31, r: 80, h: 75, rd: 7 },
      { t: 31, r: 180, h: 82, rd: 15 }, { t: 30, r: 200, h: 85, rd: 17 },
      { t: 30, r: 220, h: 85, rd: 18 }, { t: 30, r: 240, h: 85, rd: 18 },
      { t: 29, r: 260, h: 85, rd: 18 }, { t: 28, r: 180, h: 82, rd: 14 },
      { t: 27, r: 60, h: 75, rd: 6 }, { t: 25, r: 20, h: 70, rd: 2 },
    ],
    base_uv: 10,
    base_swell: null,
    typhoon_months: [],
  },
  "GE-TC": {
    // Tbilisi & Kazbegi — humid subtropical to alpine, continental cold winters.
    monthly: [
      { t: 3, r: 20, h: 70, rd: 5 }, { t: 4, r: 25, h: 68, rd: 5 },
      { t: 8, r: 35, h: 65, rd: 6 }, { t: 13, r: 50, h: 65, rd: 7 },
      { t: 18, r: 80, h: 65, rd: 9 }, { t: 22, r: 80, h: 65, rd: 8 },
      { t: 25, r: 50, h: 60, rd: 5 }, { t: 25, r: 50, h: 60, rd: 5 },
      { t: 20, r: 50, h: 65, rd: 6 }, { t: 14, r: 40, h: 70, rd: 6 },
      { t: 8, r: 35, h: 72, rd: 6 }, { t: 4, r: 25, h: 72, rd: 5 },
    ],
    base_uv: 7,
    base_swell: null,
    typhoon_months: [],
  },
  "KG-SF": {
    // Osh / Pamir Highway — arid high altitude, cold winters, dry summers.
    monthly: [
      { t: -4, r: 20, h: 65, rd: 5 }, { t: -2, r: 25, h: 65, rd: 5 },
      { t: 4, r: 35, h: 60, rd: 6 }, { t: 11, r: 45, h: 55, rd: 6 },
      { t: 16, r: 60, h: 55, rd: 7 }, { t: 20, r: 30, h: 50, rd: 4 },
      { t: 23, r: 20, h: 45, rd: 3 }, { t: 22, r: 15, h: 45, rd: 2 },
      { t: 17, r: 15, h: 50, rd: 3 }, { t: 10, r: 30, h: 55, rd: 5 },
      { t: 4, r: 30, h: 60, rd: 5 }, { t: -2, r: 25, h: 65, rd: 5 },
    ],
    base_uv: 9,
    base_swell: null,
    typhoon_months: [],
  },
  "IN-AN": {
    // Meghalaya — subtropical highland, one of the wettest places on Earth.
    // Jun–Sep are extremely wet (Cherrapunji gets ~11,000 mm/yr).
    monthly: [
      { t: 12, r: 20, h: 75, rd: 2 }, { t: 14, r: 30, h: 75, rd: 3 },
      { t: 18, r: 80, h: 75, rd: 6 }, { t: 20, r: 180, h: 82, rd: 11 },
      { t: 21, r: 350, h: 88, rd: 16 }, { t: 22, r: 600, h: 92, rd: 22 },
      { t: 22, r: 700, h: 93, rd: 24 }, { t: 22, r: 550, h: 92, rd: 22 },
      { t: 22, r: 380, h: 90, rd: 17 }, { t: 19, r: 180, h: 85, rd: 9 },
      { t: 15, r: 40, h: 78, rd: 3 }, { t: 12, r: 20, h: 75, rd: 2 },
    ],
    base_uv: 8,
    base_swell: null,
    typhoon_months: [],
  },
  "TW-E": {
    // East Taiwan (Hualien/Taroko) — humid subtropical, typhoons Jul–Sep.
    monthly: [
      { t: 18, r: 80, h: 80, rd: 10 }, { t: 18, r: 90, h: 82, rd: 11 },
      { t: 20, r: 110, h: 82, rd: 12 }, { t: 22, r: 130, h: 82, rd: 12 },
      { t: 25, r: 200, h: 82, rd: 13 }, { t: 27, r: 250, h: 85, rd: 14 },
      { t: 29, r: 280, h: 82, rd: 12 }, { t: 29, r: 320, h: 83, rd: 14 },
      { t: 27, r: 300, h: 83, rd: 13 }, { t: 24, r: 200, h: 80, rd: 11 },
      { t: 21, r: 120, h: 78, rd: 9 }, { t: 18, r: 90, h: 78, rd: 9 },
    ],
    base_uv: 8,
    base_swell: 1.5,
    typhoon_months: [7, 8, 9],
  },
  "PH-LZ": {
    // North Philippines (Banaue/Baguio) — tropical monsoon with highland moderation,
    // typhoons Jul–Sep.
    monthly: [
      { t: 18, r: 30, h: 78, rd: 4 }, { t: 19, r: 40, h: 78, rd: 5 },
      { t: 21, r: 60, h: 78, rd: 6 }, { t: 23, r: 90, h: 80, rd: 8 },
      { t: 24, r: 180, h: 84, rd: 12 }, { t: 24, r: 240, h: 86, rd: 15 },
      { t: 23, r: 320, h: 88, rd: 18 }, { t: 23, r: 380, h: 89, rd: 20 },
      { t: 23, r: 320, h: 88, rd: 18 }, { t: 22, r: 230, h: 85, rd: 14 },
      { t: 20, r: 120, h: 82, rd: 9 }, { t: 18, r: 60, h: 80, rd: 6 },
    ],
    base_uv: 10,
    base_swell: null,
    typhoon_months: [7, 8, 9],
  },

  // ── v5.0 — 10 new regions expanding the 15 target countries ──────────
  "IN-NP": {
    // Rajasthan (Jaipur) — arid/semi-arid. Extreme heat Apr–Jun (40°C+),
    // moderate monsoon Jul–Sep, mild dry winters Dec–Feb.
    monthly: [
      { t: 16, r: 10, h: 50, rd: 1 }, { t: 19, r: 10, h: 45, rd: 1 },
      { t: 25, r: 10, h: 40, rd: 1 }, { t: 31, r: 10, h: 35, rd: 1 },
      { t: 36, r: 15, h: 40, rd: 2 }, { t: 37, r: 60, h: 55, rd: 5 },
      { t: 33, r: 200, h: 75, rd: 12 }, { t: 31, r: 220, h: 78, rd: 13 },
      { t: 30, r: 100, h: 70, rd: 7 }, { t: 28, r: 20, h: 50, rd: 2 },
      { t: 22, r: 5, h: 45, rd: 1 }, { t: 17, r: 5, h: 50, rd: 1 },
    ],
    base_uv: 8,
    base_swell: null,
    typhoon_months: [],
  },
  "IN-SI": {
    // South India (Kerala + Goa) — keep first definition.
    monthly: [
      { t: 27, r: 20, h: 70, rd: 1 }, { t: 28, r: 25, h: 70, rd: 2 },
      { t: 29, r: 50, h: 72, rd: 3 }, { t: 30, r: 110, h: 75, rd: 7 },
      { t: 30, r: 200, h: 78, rd: 11 }, { t: 28, r: 350, h: 85, rd: 18 },
      { t: 27, r: 380, h: 86, rd: 20 }, { t: 27, r: 280, h: 85, rd: 17 },
      { t: 28, r: 200, h: 82, rd: 13 }, { t: 28, r: 300, h: 84, rd: 16 },
      { t: 28, r: 170, h: 80, rd: 10 }, { t: 27, r: 50, h: 75, rd: 4 },
    ],
    base_uv: 11,
    base_swell: 1.0,
    typhoon_months: [],
  },
  "LK-HC": {
    // Sri Lanka Hill Country (Kandy/Nuwara Eliya) — subtropical highland.
    // Southwest monsoon May–Sep affects western slopes; northeast monsoon
    // Oct–Nov hits the eastern side. Dec–Apr is the drier, cooler window.
    monthly: [
      { t: 19, r: 80, h: 80, rd: 8 }, { t: 20, r: 70, h: 78, rd: 7 },
      { t: 22, r: 70, h: 78, rd: 8 }, { t: 23, r: 180, h: 80, rd: 14 },
      { t: 24, r: 130, h: 80, rd: 11 }, { t: 24, r: 130, h: 80, rd: 12 },
      { t: 24, r: 130, h: 78, rd: 11 }, { t: 24, r: 100, h: 78, rd: 10 },
      { t: 24, r: 150, h: 80, rd: 12 }, { t: 23, r: 250, h: 84, rd: 16 },
      { t: 22, r: 200, h: 84, rd: 15 }, { t: 20, r: 150, h: 82, rd: 12 },
    ],
    base_uv: 9,
    base_swell: null,
    typhoon_months: [],
  },
  "LA-CS": {
    // Southern Laos (Pakse) — tropical savanna. Very wet monsoon May–Oct,
    // dry Nov–Apr. Bolaven Plateau is cooler & wetter year-round.
    monthly: [
      { t: 24, r: 10, h: 65, rd: 1 }, { t: 26, r: 15, h: 65, rd: 2 },
      { t: 29, r: 40, h: 65, rd: 4 }, { t: 31, r: 80, h: 70, rd: 7 },
      { t: 30, r: 200, h: 80, rd: 16 }, { t: 29, r: 280, h: 85, rd: 19 },
      { t: 28, r: 300, h: 86, rd: 21 }, { t: 28, r: 320, h: 86, rd: 22 },
      { t: 28, r: 280, h: 85, rd: 18 }, { t: 27, r: 180, h: 80, rd: 13 },
      { t: 25, r: 50, h: 70, rd: 5 }, { t: 24, r: 15, h: 65, rd: 2 },
    ],
    base_uv: 10,
    base_swell: null,
    typhoon_months: [],
  },
  "CN-SC": {
    // Sichuan (Chengdu basin) — humid subtropical, mild winters, hot humid
    // summers. Famous year-round drizzle. Western Sichuan climbs to Tibetan
    // Plateau (high altitude).
    monthly: [
      { t: 6, r: 10, h: 80, rd: 4 }, { t: 9, r: 15, h: 78, rd: 5 },
      { t: 13, r: 25, h: 75, rd: 7 }, { t: 18, r: 50, h: 75, rd: 10 },
      { t: 22, r: 90, h: 75, rd: 12 }, { t: 25, r: 150, h: 80, rd: 14 },
      { t: 26, r: 250, h: 82, rd: 16 }, { t: 26, r: 230, h: 82, rd: 15 },
      { t: 22, r: 130, h: 80, rd: 14 }, { t: 17, r: 50, h: 80, rd: 12 },
      { t: 12, r: 20, h: 78, rd: 7 }, { t: 7, r: 5, h: 80, rd: 4 },
    ],
    base_uv: 6,
    base_swell: null,
    typhoon_months: [],
  },
  "CN-NB": {
    // Xinjiang (Kashgar) — arid continental. Very hot dry summers, very cold
    // winters. Karakoram & Tianshan ranges nearby.
    monthly: [
      { t: -6, r: 5, h: 60, rd: 3 }, { t: -2, r: 5, h: 55, rd: 3 },
      { t: 7, r: 5, h: 45, rd: 2 }, { t: 16, r: 10, h: 40, rd: 2 },
      { t: 21, r: 15, h: 40, rd: 3 }, { t: 25, r: 15, h: 40, rd: 4 },
      { t: 28, r: 20, h: 40, rd: 5 }, { t: 26, r: 20, h: 45, rd: 5 },
      { t: 20, r: 10, h: 45, rd: 3 }, { t: 12, r: 5, h: 50, rd: 2 },
      { t: 3, r: 5, h: 55, rd: 2 }, { t: -4, r: 5, h: 60, rd: 3 },
    ],
    base_uv: 8,
    base_swell: null,
    typhoon_months: [],
  },
  // JP-HC (Honshu - Central Cities, includes Tokyo) — already defined above;
  // the later Tokyo-specific duplicate was removed to avoid shadowing it.
  "JP-HK": {
    // Hokkaido (Sapporo) — oceanic. Cold snowy winters (peak Jan–Feb),
    // mild pleasant summers (Jul–Aug), beautiful autumn foliage (Oct).
    monthly: [
      { t: -4, r: 110, h: 70, rd: 18 }, { t: -4, r: 90, h: 70, rd: 15 },
      { t: 0, r: 80, h: 68, rd: 13 }, { t: 7, r: 60, h: 65, rd: 9 },
      { t: 13, r: 60, h: 65, rd: 9 }, { t: 18, r: 70, h: 72, rd: 9 },
      { t: 22, r: 90, h: 76, rd: 10 }, { t: 23, r: 130, h: 78, rd: 11 },
      { t: 18, r: 130, h: 75, rd: 11 }, { t: 12, r: 110, h: 70, rd: 11 },
      { t: 5, r: 110, h: 68, rd: 12 }, { t: -1, r: 110, h: 70, rd: 15 },
    ],
    base_uv: 5,
    base_swell: 1.0,
    typhoon_months: [8, 9],
  },
  "KH-SC": {
    // Phnom Penh & South Coast — tropical savanna. Hot dry Mar–May (35°C+),
    // wet monsoon May–Oct. Cardamom Mountains catch heavier rain.
    monthly: [
      { t: 25, r: 10, h: 70, rd: 1 }, { t: 27, r: 10, h: 70, rd: 2 },
      { t: 29, r: 40, h: 70, rd: 4 }, { t: 30, r: 80, h: 75, rd: 8 },
      { t: 29, r: 170, h: 80, rd: 15 }, { t: 29, r: 200, h: 82, rd: 17 },
      { t: 28, r: 220, h: 82, rd: 19 }, { t: 28, r: 220, h: 82, rd: 19 },
      { t: 28, r: 250, h: 84, rd: 20 }, { t: 27, r: 180, h: 82, rd: 16 },
      { t: 26, r: 70, h: 75, rd: 7 }, { t: 25, r: 20, h: 70, rd: 2 },
    ],
    base_uv: 10,
    base_swell: null,
    typhoon_months: [],
  },

  // TH-SE: Gulf of Thailand islands (Koh Samui/Phangan/Tao). Distinct from
  // the Andaman coast — peak monsoon here is Oct–Dec (South China Sea flow),
  // with Feb–Sep being the driest, sunniest window. (Replaces earlier profile
  // that incorrectly mirrored TH-SW's May–Oct monsoon.)
  "TH-SE": { monthly: [{ t: 26, r: 130, h: 82, rd: 10 }, { t: 27, r: 60, h: 78, rd: 5 }, { t: 28, r: 70, h: 78, rd: 5 }, { t: 30, r: 80, h: 80, rd: 6 }, { t: 30, r: 140, h: 82, rd: 10 }, { t: 30, r: 80, h: 80, rd: 7 }, { t: 29, r: 90, h: 80, rd: 8 }, { t: 29, r: 100, h: 80, rd: 8 }, { t: 29, r: 110, h: 82, rd: 9 }, { t: 28, r: 280, h: 86, rd: 16 }, { t: 27, r: 350, h: 88, rd: 19 }, { t: 26, r: 230, h: 85, rd: 14 }], base_uv: 9, base_swell: 0.5, typhoon_months: [10, 11] },
  "TH-IS": { monthly: [{ t: 25, r: 10, h: 65, rd: 2 }, { t: 27, r: 20, h: 65, rd: 3 }, { t: 29, r: 40, h: 68, rd: 4 }, { t: 30, r: 80, h: 72, rd: 6 }, { t: 30, r: 150, h: 78, rd: 10 }, { t: 29, r: 150, h: 80, rd: 12 }, { t: 28, r: 180, h: 82, rd: 14 }, { t: 28, r: 180, h: 82, rd: 14 }, { t: 28, r: 200, h: 82, rd: 15 }, { t: 28, r: 150, h: 78, rd: 10 }, { t: 27, r: 50, h: 72, rd: 5 }, { t: 25, r: 20, h: 68, rd: 3 }], base_uv: 8, base_swell: null, typhoon_months: [] },
  "VN-NE": { monthly: [{ t: 17, r: 30, h: 78, rd: 8 }, { t: 19, r: 40, h: 80, rd: 10 }, { t: 22, r: 60, h: 82, rd: 12 }, { t: 25, r: 90, h: 82, rd: 14 }, { t: 28, r: 150, h: 82, rd: 16 }, { t: 29, r: 180, h: 82, rd: 18 }, { t: 29, r: 180, h: 82, rd: 18 }, { t: 29, r: 160, h: 82, rd: 16 }, { t: 28, r: 200, h: 84, rd: 18 }, { t: 26, r: 150, h: 82, rd: 14 }, { t: 22, r: 70, h: 80, rd: 10 }, { t: 19, r: 40, h: 78, rd: 8 }], base_uv: 7, base_swell: null, typhoon_months: [7, 8, 9] },
  "VN-NP": { monthly: [{ t: 17, r: 30, h: 78, rd: 8 }, { t: 19, r: 40, h: 80, rd: 10 }, { t: 22, r: 60, h: 82, rd: 12 }, { t: 25, r: 90, h: 82, rd: 14 }, { t: 28, r: 150, h: 82, rd: 16 }, { t: 29, r: 180, h: 82, rd: 18 }, { t: 29, r: 180, h: 82, rd: 18 }, { t: 29, r: 160, h: 82, rd: 16 }, { t: 28, r: 200, h: 84, rd: 18 }, { t: 26, r: 150, h: 82, rd: 14 }, { t: 22, r: 70, h: 80, rd: 10 }, { t: 19, r: 40, h: 78, rd: 8 }], base_uv: 7, base_swell: null, typhoon_months: [7, 8, 9] },
  "VN-PN": { monthly: [{ t: 19, r: 100, h: 82, rd: 8 }, { t: 21, r: 70, h: 80, rd: 6 }, { t: 24, r: 80, h: 80, rd: 7 }, { t: 26, r: 70, h: 78, rd: 6 }, { t: 28, r: 110, h: 80, rd: 9 }, { t: 29, r: 90, h: 78, rd: 7 }, { t: 29, r: 70, h: 76, rd: 6 }, { t: 28, r: 110, h: 80, rd: 9 }, { t: 27, r: 280, h: 88, rd: 16 }, { t: 25, r: 460, h: 90, rd: 20 }, { t: 23, r: 380, h: 88, rd: 16 }, { t: 20, r: 180, h: 84, rd: 12 }], base_uv: 7, base_swell: null, typhoon_months: [9, 10] },
  "VN-S": { monthly: [{ t: 26, r: 20, h: 75, rd: 3 }, { t: 27, r: 20, h: 75, rd: 3 }, { t: 29, r: 40, h: 75, rd: 5 }, { t: 30, r: 80, h: 78, rd: 8 }, { t: 30, r: 180, h: 82, rd: 14 }, { t: 29, r: 200, h: 84, rd: 16 }, { t: 29, r: 200, h: 84, rd: 18 }, { t: 29, r: 180, h: 84, rd: 18 }, { t: 29, r: 220, h: 84, rd: 18 }, { t: 28, r: 250, h: 84, rd: 16 }, { t: 27, r: 100, h: 80, rd: 10 }, { t: 26, r: 50, h: 78, rd: 5 }], base_uv: 8, base_swell: 0.3, typhoon_months: [] },
  "VN-PQ": { monthly: [{ t: 27, r: 30, h: 78, rd: 5 }, { t: 28, r: 30, h: 78, rd: 5 }, { t: 29, r: 50, h: 78, rd: 7 }, { t: 30, r: 80, h: 80, rd: 8 }, { t: 30, r: 150, h: 82, rd: 12 }, { t: 29, r: 180, h: 84, rd: 16 }, { t: 29, r: 180, h: 84, rd: 18 }, { t: 29, r: 170, h: 84, rd: 16 }, { t: 29, r: 200, h: 84, rd: 18 }, { t: 28, r: 250, h: 84, rd: 16 }, { t: 28, r: 120, h: 82, rd: 10 }, { t: 27, r: 60, h: 80, rd: 7 }], base_uv: 9, base_swell: 0.4, typhoon_months: [7, 8, 9] },
  "LK-SW": { monthly: [{ t: 27, r: 60, h: 75, rd: 5 }, { t: 28, r: 70, h: 75, rd: 6 }, { t: 29, r: 90, h: 76, rd: 8 }, { t: 29, r: 140, h: 78, rd: 10 }, { t: 29, r: 200, h: 80, rd: 14 }, { t: 28, r: 200, h: 80, rd: 16 }, { t: 28, r: 150, h: 78, rd: 12 }, { t: 28, r: 120, h: 78, rd: 10 }, { t: 28, r: 150, h: 78, rd: 12 }, { t: 28, r: 250, h: 80, rd: 16 }, { t: 28, r: 300, h: 82, rd: 18 }, { t: 27, r: 100, h: 78, rd: 8 }], base_uv: 9, base_swell: 0.4, typhoon_months: [] },
  "LK-EC": { monthly: [{ t: 27, r: 100, h: 75, rd: 10 }, { t: 28, r: 80, h: 75, rd: 8 }, { t: 29, r: 60, h: 72, rd: 6 }, { t: 30, r: 50, h: 70, rd: 4 }, { t: 30, r: 50, h: 68, rd: 3 }, { t: 30, r: 30, h: 65, rd: 2 }, { t: 30, r: 30, h: 65, rd: 2 }, { t: 30, r: 30, h: 65, rd: 2 }, { t: 30, r: 40, h: 68, rd: 4 }, { t: 29, r: 100, h: 72, rd: 8 }, { t: 28, r: 200, h: 78, rd: 14 }, { t: 27, r: 150, h: 78, rd: 12 }], base_uv: 9, base_swell: 0.3, typhoon_months: [11, 12] },
  "LK-CT": { monthly: [{ t: 27, r: 80, h: 75, rd: 8 }, { t: 28, r: 70, h: 75, rd: 7 }, { t: 29, r: 70, h: 75, rd: 7 }, { t: 30, r: 80, h: 76, rd: 8 }, { t: 29, r: 100, h: 78, rd: 10 }, { t: 29, r: 80, h: 76, rd: 8 }, { t: 29, r: 60, h: 74, rd: 6 }, { t: 29, r: 60, h: 74, rd: 6 }, { t: 29, r: 70, h: 76, rd: 7 }, { t: 28, r: 150, h: 80, rd: 12 }, { t: 28, r: 200, h: 82, rd: 14 }, { t: 27, r: 120, h: 78, rd: 10 }], base_uv: 8, base_swell: null, typhoon_months: [] },
  "KH-PP": { monthly: [{ t: 27, r: 20, h: 70, rd: 3 }, { t: 29, r: 30, h: 70, rd: 4 }, { t: 31, r: 50, h: 72, rd: 6 }, { t: 33, r: 80, h: 75, rd: 8 }, { t: 33, r: 150, h: 80, rd: 12 }, { t: 33, r: 180, h: 82, rd: 15 }, { t: 32, r: 200, h: 84, rd: 18 }, { t: 32, r: 200, h: 84, rd: 18 }, { t: 31, r: 250, h: 84, rd: 18 }, { t: 30, r: 180, h: 82, rd: 14 }, { t: 29, r: 80, h: 78, rd: 8 }, { t: 27, r: 30, h: 72, rd: 4 }], base_uv: 9, base_swell: null, typhoon_months: [9, 10] },
  "CN-HI": { monthly: [{ t: 18, r: 30, h: 78, rd: 8 }, { t: 19, r: 40, h: 80, rd: 10 }, { t: 22, r: 50, h: 82, rd: 12 }, { t: 25, r: 80, h: 82, rd: 12 }, { t: 27, r: 150, h: 82, rd: 14 }, { t: 28, r: 200, h: 84, rd: 18 }, { t: 28, r: 200, h: 84, rd: 18 }, { t: 28, r: 200, h: 84, rd: 18 }, { t: 27, r: 250, h: 84, rd: 18 }, { t: 25, r: 200, h: 82, rd: 16 }, { t: 23, r: 80, h: 80, rd: 10 }, { t: 20, r: 40, h: 78, rd: 8 }], base_uv: 8, base_swell: 0.3, typhoon_months: [7, 8, 9] },
  "TW-N": { monthly: [{ t: 16, r: 90, h: 78, rd: 10 }, { t: 16, r: 100, h: 80, rd: 12 }, { t: 18, r: 150, h: 80, rd: 14 }, { t: 22, r: 150, h: 80, rd: 12 }, { t: 25, r: 200, h: 80, rd: 14 }, { t: 28, r: 250, h: 82, rd: 16 }, { t: 29, r: 250, h: 82, rd: 16 }, { t: 29, r: 300, h: 82, rd: 16 }, { t: 27, r: 250, h: 82, rd: 14 }, { t: 24, r: 200, h: 80, rd: 12 }, { t: 21, r: 150, h: 78, rd: 12 }, { t: 18, r: 100, h: 78, rd: 10 }], base_uv: 7, base_swell: null, typhoon_months: [7, 8, 9] },
  "TW-S": { monthly: [{ t: 20, r: 50, h: 76, rd: 6 }, { t: 21, r: 60, h: 76, rd: 7 }, { t: 23, r: 80, h: 76, rd: 8 }, { t: 26, r: 80, h: 78, rd: 8 }, { t: 28, r: 150, h: 80, rd: 10 }, { t: 29, r: 250, h: 84, rd: 16 }, { t: 29, r: 300, h: 84, rd: 18 }, { t: 29, r: 350, h: 84, rd: 18 }, { t: 28, r: 200, h: 82, rd: 14 }, { t: 26, r: 100, h: 80, rd: 10 }, { t: 24, r: 60, h: 78, rd: 7 }, { t: 22, r: 50, h: 76, rd: 6 }], base_uv: 8, base_swell: 0.3, typhoon_months: [7, 8, 9] },
  "JP-KO": { monthly: [{ t: 8, r: 70, h: 65, rd: 8 }, { t: 9, r: 70, h: 65, rd: 8 }, { t: 12, r: 100, h: 68, rd: 10 }, { t: 16, r: 120, h: 68, rd: 10 }, { t: 20, r: 120, h: 70, rd: 10 }, { t: 24, r: 180, h: 75, rd: 12 }, { t: 27, r: 200, h: 78, rd: 12 }, { t: 28, r: 180, h: 78, rd: 10 }, { t: 24, r: 180, h: 75, rd: 11 }, { t: 19, r: 120, h: 70, rd: 8 }, { t: 14, r: 80, h: 68, rd: 7 }, { t: 10, r: 70, h: 65, rd: 8 }], base_uv: 6, base_swell: null, typhoon_months: [8, 9] },
  "ID-SU": { monthly: [{ t: 26, r: 150, h: 85, rd: 15 }, { t: 26, r: 150, h: 85, rd: 15 }, { t: 27, r: 150, h: 85, rd: 15 }, { t: 27, r: 150, h: 85, rd: 15 }, { t: 27, r: 150, h: 85, rd: 15 }, { t: 27, r: 120, h: 85, rd: 12 }, { t: 27, r: 100, h: 85, rd: 10 }, { t: 27, r: 100, h: 85, rd: 10 }, { t: 27, r: 120, h: 85, rd: 12 }, { t: 27, r: 150, h: 85, rd: 15 }, { t: 27, r: 200, h: 88, rd: 18 }, { t: 26, r: 200, h: 88, rd: 18 }], base_uv: 8, base_swell: null, typhoon_months: [] },
  // ID-RA: Raja Ampat (West Papua). Tropical rainforest with rainfall year-
  // round, but trade winds make Jun–Aug the wettest, windiest period and
  // Oct–Apr the calmer diving window (peak season). (Earlier profile had
  // rainfall inverted: Jan/Feb wettest — that contradicts dive season.)
  "ID-RA": { monthly: [{ t: 28, r: 250, h: 86, rd: 16 }, { t: 28, r: 220, h: 86, rd: 15 }, { t: 28, r: 220, h: 85, rd: 15 }, { t: 28, r: 200, h: 85, rd: 14 }, { t: 28, r: 180, h: 85, rd: 13 }, { t: 28, r: 240, h: 87, rd: 18 }, { t: 27, r: 280, h: 88, rd: 20 }, { t: 27, r: 240, h: 87, rd: 17 }, { t: 27, r: 170, h: 85, rd: 12 }, { t: 28, r: 150, h: 84, rd: 11 }, { t: 28, r: 170, h: 85, rd: 12 }, { t: 28, r: 230, h: 86, rd: 15 }], base_uv: 11, base_swell: 0.6, typhoon_months: [] },
  "GE-KK": { monthly: [{ t: 3, r: 30, h: 60, rd: 6 }, { t: 5, r: 30, h: 60, rd: 6 }, { t: 9, r: 40, h: 60, rd: 6 }, { t: 14, r: 50, h: 60, rd: 6 }, { t: 18, r: 60, h: 65, rd: 8 }, { t: 22, r: 50, h: 65, rd: 6 }, { t: 25, r: 40, h: 65, rd: 5 }, { t: 25, r: 40, h: 65, rd: 5 }, { t: 21, r: 40, h: 65, rd: 5 }, { t: 15, r: 50, h: 65, rd: 6 }, { t: 9, r: 40, h: 60, rd: 6 }, { t: 5, r: 30, h: 60, rd: 6 }], base_uv: 5, base_swell: null, typhoon_months: [] },
  "GE-CM": { monthly: [{ t: -2, r: 40, h: 65, rd: 8 }, { t: 0, r: 40, h: 65, rd: 8 }, { t: 4, r: 50, h: 65, rd: 8 }, { t: 9, r: 60, h: 65, rd: 8 }, { t: 14, r: 80, h: 70, rd: 10 }, { t: 18, r: 80, h: 70, rd: 10 }, { t: 22, r: 70, h: 70, rd: 8 }, { t: 22, r: 70, h: 70, rd: 8 }, { t: 17, r: 60, h: 70, rd: 8 }, { t: 11, r: 50, h: 70, rd: 8 }, { t: 4, r: 50, h: 65, rd: 8 }, { t: -1, r: 40, h: 65, rd: 8 }], base_uv: 5, base_swell: null, typhoon_months: [] },
  "GE-WC": { monthly: [{ t: 7, r: 100, h: 70, rd: 9 }, { t: 8, r: 90, h: 70, rd: 8 }, { t: 11, r: 100, h: 70, rd: 9 }, { t: 15, r: 80, h: 68, rd: 8 }, { t: 19, r: 60, h: 68, rd: 6 }, { t: 23, r: 50, h: 68, rd: 5 }, { t: 26, r: 50, h: 68, rd: 5 }, { t: 26, r: 50, h: 68, rd: 5 }, { t: 22, r: 60, h: 70, rd: 6 }, { t: 17, r: 80, h: 72, rd: 8 }, { t: 12, r: 100, h: 72, rd: 9 }, { t: 9, r: 110, h: 72, rd: 10 }], base_uv: 5, base_swell: null, typhoon_months: [] },
  "KG-NC": { monthly: [{ t: -4, r: 20, h: 55, rd: 5 }, { t: -2, r: 20, h: 55, rd: 5 }, { t: 5, r: 30, h: 55, rd: 5 }, { t: 12, r: 40, h: 55, rd: 6 }, { t: 17, r: 50, h: 55, rd: 6 }, { t: 22, r: 30, h: 50, rd: 4 }, { t: 25, r: 20, h: 50, rd: 3 }, { t: 24, r: 20, h: 50, rd: 3 }, { t: 19, r: 20, h: 50, rd: 3 }, { t: 11, r: 30, h: 55, rd: 5 }, { t: 4, r: 30, h: 55, rd: 5 }, { t: -2, r: 20, h: 55, rd: 5 }], base_uv: 6, base_swell: null, typhoon_months: [] },
  "KG-IK": { monthly: [{ t: -5, r: 30, h: 58, rd: 6 }, { t: -4, r: 30, h: 58, rd: 6 }, { t: 2, r: 30, h: 58, rd: 6 }, { t: 9, r: 30, h: 58, rd: 6 }, { t: 14, r: 30, h: 58, rd: 6 }, { t: 18, r: 30, h: 58, rd: 6 }, { t: 21, r: 20, h: 55, rd: 4 }, { t: 20, r: 20, h: 55, rd: 4 }, { t: 16, r: 20, h: 55, rd: 4 }, { t: 9, r: 30, h: 58, rd: 6 }, { t: 2, r: 30, h: 58, rd: 6 }, { t: -3, r: 30, h: 58, rd: 6 }], base_uv: 6, base_swell: null, typhoon_months: [] },
  "KG-CM": { monthly: [{ t: -8, r: 30, h: 60, rd: 7 }, { t: -7, r: 30, h: 60, rd: 7 }, { t: -1, r: 30, h: 60, rd: 7 }, { t: 6, r: 40, h: 60, rd: 7 }, { t: 11, r: 50, h: 60, rd: 7 }, { t: 15, r: 40, h: 60, rd: 6 }, { t: 18, r: 30, h: 55, rd: 5 }, { t: 17, r: 30, h: 55, rd: 5 }, { t: 13, r: 30, h: 55, rd: 5 }, { t: 6, r: 30, h: 60, rd: 6 }, { t: -1, r: 30, h: 60, rd: 7 }, { t: -6, r: 30, h: 60, rd: 7 }], base_uv: 5, base_swell: null, typhoon_months: [] },
};

/** Hiking suitability — high in cool dry mountains, low in monsoon or heat. */
function computeHiking(region: TravelRegion, m: number, rainfall_mm: number, temp_c: number): number {
  if (region.elevation_profile === "sea_level" || region.elevation_profile === "coastal") {
    if (region.region_id === "TH-C" || region.region_id === "VN-C" || region.region_id === "TW-E") return 0.3; // Some hiking
    return 0.05;
  }
  // Mountain / mid_elevation regions
  let base = 0.8;
  if (rainfall_mm > 250) base -= 0.4; // Heavy rain
  else if (rainfall_mm > 150) base -= 0.2;
  else if (rainfall_mm < 50) base += 0.05; // Dry = great
  if (temp_c < 0 || temp_c > 30) base -= 0.3;
  if (temp_c > 25) base -= 0.1;
  return clamp(base, 0, 1);
}

/** Beach suitability — high in warm dry coastal regions. */
function computeBeach(region: TravelRegion, m: number, rainfall_mm: number, temp_c: number): number {
  if (region.climate_zone === "himalayan_alpine") return 0.0;
  if (region.elevation_profile === "high_altitude" || region.elevation_profile === "mid_elevation") {
    // Mid elevation like TH-N can have a beach score of 0
    if (region.region_id === "TH-N" || region.region_id === "VN-DL" || region.region_id === "CN-YT") return 0.05;
  }
  let base = 0.7;
  if (rainfall_mm > 200) base -= 0.5;
  else if (rainfall_mm > 100) base -= 0.25;
  if (temp_c < 22 || temp_c > 33) base -= 0.2;
  if (region.region_id === "TH-SW" || region.region_id === "PH-PW" || region.region_id === "ID-BL") base += 0.15;
  return clamp(base, 0, 1);
}

function generateWeatherForRegion(region: TravelRegion): WeatherRecord[] {
  const profile = CLIMATE[region.region_id];
  if (!profile) return [];
  const records: WeatherRecord[] = [];
  for (let month = 1; month <= 12; month++) {
    const data = profile.monthly[month - 1];
    // Split rainfall/rainy_days roughly in half between the two halves
    const half1Rain = data.r * 0.45;
    const half2Rain = data.r * 0.55;
    const half1RD = Math.max(0, Math.round(data.rd * 0.45));
    const half2RD = Math.max(0, Math.round(data.rd * 0.55));

    for (const half of [1, 2] as const) {
      const rainfall = half === 1 ? half1Rain : half2Rain;
      const rainyDays = half === 1 ? half1RD : half2RD;
      const score = computeWeatherScore(rainfall, data.t, data.h, rainyDays);
      const category = classify(score);
      const hiking = computeHiking(region, month, rainfall, data.t);
      const beach = computeBeach(region, month, rainfall, data.t);
      const uvIndex = +(profile.base_uv + (month >= 4 && month <= 9 ? 0.5 : -0.5)).toFixed(1);
      const seaSwell = profile.base_swell !== null
        ? +(profile.base_swell + (profile.typhoon_months.includes(month) ? 1.0 : 0)).toFixed(1)
        : null;
      const typhoonRisk = profile.typhoon_months.includes(month);
      const isOffMonth = region.off_months.includes(month);
      const isPeakMonth = region.peak_months.includes(month);
      let notes = "";
      if (isPeakMonth) notes = "Peak season — ideal conditions.";
      else if (isOffMonth) notes = "Off season — challenging conditions expected.";
      else notes = "Shoulder season — acceptable but prepare for variability.";
      if (typhoonRisk) notes += " Typhoon risk — monitor forecasts.";

      records.push({
        region_id: region.region_id,
        month,
        half,
        temp_avg_c: data.t,
        rainfall_mm: Math.round(rainfall * 10) / 10,
        rainy_days: rainyDays,
        humidity_pct: data.h,
        uv_index: uvIndex,
        sea_swell_m: seaSwell,
        typhoon_risk: typhoonRisk,
        weather_category: category,
        weather_score: Math.round(score * 100) / 100,
        hiking_suitability: Math.round(hiking * 100) / 100,
        beach_suitability: Math.round(beach * 100) / 100,
        notes,
      });
    }
  }
  return records;
}

// Generate weather records for all regions.
export const WEATHER: WeatherRecord[] = Object.values(REGIONS).flatMap(generateWeatherForRegion);

export function getWeather(regionId: string, month: number, half: 1 | 2): WeatherRecord | undefined {
  return WEATHER.find((w) => w.region_id === regionId && w.month === month && w.half === half);
}

/** Get all weather records for a region (24 per year). */
export function getRegionWeather(regionId: string): WeatherRecord[] {
  return WEATHER.filter((w) => w.region_id === regionId);
}
