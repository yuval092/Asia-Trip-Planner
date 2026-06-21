import type { ActivityScoreRecord } from "@/types";

// 12-dimensional activity scores per region (0.0–1.0).
// Categories: hiking, mountains, beaches, diving, wildlife, scooter,
//             culture, food, nightlife, adventure, freedom, relaxation.
export const ACTIVITY: Record<string, ActivityScoreRecord> = {
  "TH-SW": {
    hiking: 0.05, mountains: 0.0, beaches: 0.95, diving: 0.85,
    wildlife: 0.2, scooter: 0.4, culture: 0.45, food: 0.7,
    nightlife: 0.92, adventure: 0.55, freedom: 0.78, relaxation: 0.85,
  },
  "TH-C": {
    hiking: 0.3, mountains: 0.2, beaches: 0.2, diving: 0.1,
    wildlife: 0.65, scooter: 0.4, culture: 0.88, food: 0.92,
    nightlife: 0.82, adventure: 0.4, freedom: 0.75, relaxation: 0.45,
  },
  "TH-N": {
    hiking: 0.85, mountains: 0.78, beaches: 0.0, diving: 0.0,
    wildlife: 0.45, scooter: 0.92, culture: 0.78, food: 0.85,
    nightlife: 0.65, adventure: 0.72, freedom: 0.88, relaxation: 0.55,
  },
  "VN-NW": {
    hiking: 0.88, mountains: 0.85, beaches: 0.0, diving: 0.0,
    wildlife: 0.25, scooter: 0.95, culture: 0.65, food: 0.7,
    nightlife: 0.35, adventure: 0.82, freedom: 0.85, relaxation: 0.5,
  },
  "VN-C": {
    hiking: 0.35, mountains: 0.25, beaches: 0.4, diving: 0.15,
    wildlife: 0.4, scooter: 0.55, culture: 0.9, food: 0.95,
    nightlife: 0.6, adventure: 0.5, freedom: 0.7, relaxation: 0.5,
  },
  "VN-DL": {
    hiking: 0.7, mountains: 0.6, beaches: 0.0, diving: 0.0,
    wildlife: 0.35, scooter: 0.85, culture: 0.6, food: 0.65,
    nightlife: 0.3, adventure: 0.85, freedom: 0.78, relaxation: 0.55,
  },
  "IN-LH": {
    hiking: 0.88, mountains: 0.92, beaches: 0.0, diving: 0.0,
    wildlife: 0.3, scooter: 0.6, culture: 0.7, food: 0.65,
    nightlife: 0.4, adventure: 0.85, freedom: 0.75, relaxation: 0.72,
  },
  "IN-HH": {
    hiking: 0.92, mountains: 0.95, beaches: 0.0, diving: 0.0,
    wildlife: 0.35, scooter: 0.85, culture: 0.75, food: 0.6,
    nightlife: 0.25, adventure: 0.95, freedom: 0.65, relaxation: 0.4,
  },
  "NP-HC": {
    hiking: 0.45, mountains: 0.4, beaches: 0.0, diving: 0.0,
    wildlife: 0.3, scooter: 0.15, culture: 0.92, food: 0.7,
    nightlife: 0.5, adventure: 0.5, freedom: 0.7, relaxation: 0.65,
  },
  "NP-HT": {
    // Himalayas - Trekking Areas — keep richer first definition (EBC/ABC trekking).
    hiking: 0.95, mountains: 0.95, beaches: 0.0, diving: 0.0,
    wildlife: 0.3, scooter: 0.2, culture: 0.65, food: 0.55,
    nightlife: 0.4, adventure: 0.85, freedom: 0.78, relaxation: 0.65,
  },
  "NP-ST": {
    hiking: 0.2, mountains: 0.1, beaches: 0.0, diving: 0.0,
    wildlife: 0.95, scooter: 0.1, culture: 0.4, food: 0.4,
    nightlife: 0.1, adventure: 0.65, freedom: 0.55, relaxation: 0.6,
  },
  "PH-PW": {
    hiking: 0.2, mountains: 0.15, beaches: 0.95, diving: 0.92,
    wildlife: 0.55, scooter: 0.5, culture: 0.45, food: 0.55,
    nightlife: 0.7, adventure: 0.78, freedom: 0.78, relaxation: 0.82,
  },
  "PH-VS": {
    hiking: 0.25, mountains: 0.2, beaches: 0.85, diving: 0.85,
    wildlife: 0.7, scooter: 0.55, culture: 0.5, food: 0.6,
    nightlife: 0.7, adventure: 0.88, freedom: 0.75, relaxation: 0.7,
  },
  "PH-MS": {
    hiking: 0.15, mountains: 0.1, beaches: 0.92, diving: 0.6,
    wildlife: 0.4, scooter: 0.6, culture: 0.35, food: 0.5,
    nightlife: 0.88, adventure: 0.75, freedom: 0.85, relaxation: 0.85,
  },
  "JP-HC": {
    hiking: 0.5, mountains: 0.4, beaches: 0.2, diving: 0.15,
    wildlife: 0.3, scooter: 0.25, culture: 0.95, food: 0.95,
    nightlife: 0.78, adventure: 0.35, freedom: 0.45, relaxation: 0.78,
  },
  "JP-AL": {
    hiking: 0.92, mountains: 0.95, beaches: 0.0, diving: 0.0,
    wildlife: 0.4, scooter: 0.2, culture: 0.6, food: 0.7,
    nightlife: 0.25, adventure: 0.7, freedom: 0.55, relaxation: 0.85,
  },
  "ID-BL": {
    // Bali, Java and Lombok — original definition. (Earlier duplicates with
    // Sumatra/Raja-Ampat-like values were removed; those regions have their
    // own entries in the v7 section below.)
    hiking: 0.65, mountains: 0.55, beaches: 0.92, diving: 0.88,
    wildlife: 0.4, scooter: 0.85, culture: 0.82, food: 0.85,
    nightlife: 0.85, adventure: 0.82, freedom: 0.85, relaxation: 0.85,
  },
  MN: {
    hiking: 0.75, mountains: 0.7, beaches: 0.0, diving: 0.0,
    wildlife: 0.85, scooter: 0.2, culture: 0.85, food: 0.45,
    nightlife: 0.1, adventure: 0.88, freedom: 0.4, relaxation: 0.55,
  },
  "CN-YT": {
    hiking: 0.85, mountains: 0.78, beaches: 0.0, diving: 0.0,
    wildlife: 0.5, scooter: 0.7, culture: 0.85, food: 0.85,
    nightlife: 0.4, adventure: 0.7, freedom: 0.55, relaxation: 0.6,
  },
  "TW-N": {
    hiking: 0.78, mountains: 0.7, beaches: 0.6, diving: 0.4,
    wildlife: 0.55, scooter: 0.75, culture: 0.85, food: 0.95,
    nightlife: 0.65, adventure: 0.6, freedom: 0.78, relaxation: 0.75,
  },
  "LK-SW": {
    hiking: 0.55, mountains: 0.45, beaches: 0.85, diving: 0.6,
    wildlife: 0.88, scooter: 0.55, culture: 0.82, food: 0.75,
    nightlife: 0.55, adventure: 0.7, freedom: 0.72, relaxation: 0.78,
  },

  // ── v4.0 beta regions (12 new) ────────────────────────────────────────
  "LA-N": {
    hiking: 0.78, mountains: 0.55, beaches: 0.0, diving: 0.0,
    wildlife: 0.45, scooter: 0.65, culture: 0.85, food: 0.7,
    nightlife: 0.35, adventure: 0.75, freedom: 0.78, relaxation: 0.65,
  },
  "KH-AS": {
    hiking: 0.3, mountains: 0.2, beaches: 0.0, diving: 0.0,
    wildlife: 0.4, scooter: 0.6, culture: 0.95, food: 0.8,
    nightlife: 0.5, adventure: 0.5, freedom: 0.75, relaxation: 0.55,
  },
  "GE-TC": {
    hiking: 0.92, mountains: 0.95, beaches: 0.0, diving: 0.0,
    wildlife: 0.35, scooter: 0.55, culture: 0.85, food: 0.85,
    nightlife: 0.55, adventure: 0.85, freedom: 0.78, relaxation: 0.65,
  },
  "KG-SF": {
    hiking: 0.95, mountains: 0.95, beaches: 0.0, diving: 0.0,
    wildlife: 0.5, scooter: 0.3, culture: 0.7, food: 0.5,
    nightlife: 0.15, adventure: 0.92, freedom: 0.7, relaxation: 0.5,
  },
  "IN-AN": {
    // Andaman Islands (Havelock/Neil): Radhanagar Beach, scuba diving, snorkeling.
    hiking: 0.35, mountains: 0.2, beaches: 0.92, diving: 0.85,
    wildlife: 0.7, scooter: 0.6, culture: 0.55, food: 0.6,
    nightlife: 0.35, adventure: 0.7, freedom: 0.55, relaxation: 0.88,
  },
  "TW-E": {
    hiking: 0.88, mountains: 0.75, beaches: 0.6, diving: 0.4,
    wildlife: 0.45, scooter: 0.85, culture: 0.75, food: 0.92,
    nightlife: 0.55, adventure: 0.75, freedom: 0.78, relaxation: 0.78,
  },
  "PH-LZ": {
    hiking: 0.88, mountains: 0.7, beaches: 0.0, diving: 0.0,
    wildlife: 0.45, scooter: 0.7, culture: 0.85, food: 0.7,
    nightlife: 0.45, adventure: 0.82, freedom: 0.75, relaxation: 0.6,
  },

  // ── v5.0 — 10 new regions (15-country expansion) ─────────────────────
  "IN-NP": {
    // Rajasthan — forts, palaces, desert camel safaris, culture-heavy.
    hiking: 0.35, mountains: 0.15, beaches: 0.0, diving: 0.0,
    wildlife: 0.5, scooter: 0.45, culture: 0.95, food: 0.85,
    nightlife: 0.5, adventure: 0.6, freedom: 0.7, relaxation: 0.55,
  },
  "IN-SI": {
    // South India (Kerala + Goa) — backwaters, beaches, tea plantations, Ayurveda.
    hiking: 0.6, mountains: 0.5, beaches: 0.78, diving: 0.0,
    wildlife: 0.7, scooter: 0.45, culture: 0.75, food: 0.85,
    nightlife: 0.4, adventure: 0.55, freedom: 0.7, relaxation: 0.88,
  },
  "LK-HC": {
    // Sri Lanka Hill Country — Ella Rock, Adam's Peak, tea estates, train rides.
    hiking: 0.82, mountains: 0.65, beaches: 0.0, diving: 0.0,
    wildlife: 0.55, scooter: 0.6, culture: 0.78, food: 0.7,
    nightlife: 0.35, adventure: 0.7, freedom: 0.75, relaxation: 0.7,
  },
  "LA-CS": {
    // Southern Laos — 4000 Islands, Wat Phu, Bolaven Plateau scooter loop.
    hiking: 0.45, mountains: 0.35, beaches: 0.0, diving: 0.0,
    wildlife: 0.6, scooter: 0.75, culture: 0.75, food: 0.6,
    nightlife: 0.3, adventure: 0.55, freedom: 0.78, relaxation: 0.85,
  },
  "CN-SC": {
    // Sichuan — Chengdu pandas, Jiuzhaigou, Emei, Tibetan plateau edge.
    hiking: 0.85, mountains: 0.85, beaches: 0.0, diving: 0.0,
    wildlife: 0.85, scooter: 0.4, culture: 0.88, food: 0.95,
    nightlife: 0.4, adventure: 0.75, freedom: 0.55, relaxation: 0.55,
  },
  "CN-NB": {
    // Xinjiang — Karakoram Highway, Silk Road, Uyghur culture, remote.
    hiking: 0.78, mountains: 0.92, beaches: 0.0, diving: 0.0,
    wildlife: 0.4, scooter: 0.3, culture: 0.88, food: 0.78,
    nightlife: 0.25, adventure: 0.88, freedom: 0.6, relaxation: 0.5,
  },
  // JP-HC (Honshu - Central Cities, includes Tokyo) — already defined above; the
  // earlier Tokyo-specific duplicate was removed to avoid shadowing it.
  "JP-HK": {
    // Hokkaido — Daisetsuzan NP hiking, ski/snowboard, Shiretoko wildlife.
    hiking: 0.88, mountains: 0.85, beaches: 0.4, diving: 0.0,
    wildlife: 0.78, scooter: 0.35, culture: 0.55, food: 0.85,
    nightlife: 0.45, adventure: 0.82, freedom: 0.65, relaxation: 0.78,
  },
  "KH-SC": {
    // Phnom Penh & south coast — capital, Killing Fields, beaches, Bokor NP.
    hiking: 0.4, mountains: 0.3, beaches: 0.78, diving: 0.2,
    wildlife: 0.55, scooter: 0.6, culture: 0.82, food: 0.75,
    nightlife: 0.7, adventure: 0.55, freedom: 0.75, relaxation: 0.72,
  },
  // ── v7: Activities for new regions ─────────────────────────────────────
  // Calibrated per-region to replace the v7 generic 0.4 placeholders.
  "TH-SE": {
    // Gulf of Thailand islands: Koh Samui, Koh Phangan (Full Moon Party), Koh Tao (PADI dive capital).
    hiking: 0.15, mountains: 0.05, beaches: 0.95, diving: 0.92,
    wildlife: 0.3, scooter: 0.7, culture: 0.4, food: 0.7,
    nightlife: 0.95, adventure: 0.6, freedom: 0.75, relaxation: 0.9,
  },
  "TH-IS": {
    // Isan (northeastern plateau): Khmer ruins, Phu Kradeung mesa trek, farming culture.
    hiking: 0.45, mountains: 0.25, beaches: 0.0, diving: 0.0,
    wildlife: 0.45, scooter: 0.55, culture: 0.85, food: 0.85,
    nightlife: 0.35, adventure: 0.5, freedom: 0.7, relaxation: 0.5,
  },
  "VN-NE": {
    // Northeast Vietnam: Ha Giang Loop, Ban Gioc waterfall, Cao Bang mountain scenery.
    hiking: 0.85, mountains: 0.85, beaches: 0.45, diving: 0.1,
    wildlife: 0.4, scooter: 0.95, culture: 0.7, food: 0.7,
    nightlife: 0.25, adventure: 0.92, freedom: 0.85, relaxation: 0.5,
  },
  "VN-NP": {
    // Northern Plains: Hanoi, Ninh Binh karst scenery, Perfume Pagoda.
    hiking: 0.4, mountains: 0.25, beaches: 0.0, diving: 0.0,
    wildlife: 0.35, scooter: 0.55, culture: 0.92, food: 0.95,
    nightlife: 0.7, adventure: 0.5, freedom: 0.75, relaxation: 0.55,
  },
  "VN-PN": {
    // Phong Nha: world's largest cave system, jungle trekking, adventure caving.
    hiking: 0.7, mountains: 0.4, beaches: 0.0, diving: 0.0,
    wildlife: 0.55, scooter: 0.5, culture: 0.55, food: 0.55,
    nightlife: 0.15, adventure: 0.95, freedom: 0.7, relaxation: 0.5,
  },
  "VN-S": {
    // South Vietnam: HCMC urban, Mekong Delta, food, nightlife.
    hiking: 0.15, mountains: 0.05, beaches: 0.0, diving: 0.0,
    wildlife: 0.45, scooter: 0.5, culture: 0.85, food: 0.92,
    nightlife: 0.88, adventure: 0.4, freedom: 0.75, relaxation: 0.55,
  },
  "VN-PQ": {
    // Phu Quoc island: beaches, snorkeling/diving, relaxed island vibe.
    hiking: 0.1, mountains: 0.0, beaches: 0.92, diving: 0.7,
    wildlife: 0.35, scooter: 0.7, culture: 0.35, food: 0.7,
    nightlife: 0.65, adventure: 0.45, freedom: 0.7, relaxation: 0.88,
  },
  // LK-SW already has a richly-researched entry above; the v7 generic duplicate was removed.
  "LK-EC": {
    // East Coast Sri Lanka: Trincomalee, Arugam Bay (surfing), whale watching.
    hiking: 0.15, mountains: 0.05, beaches: 0.88, diving: 0.7,
    wildlife: 0.78, scooter: 0.55, culture: 0.55, food: 0.65,
    nightlife: 0.5, adventure: 0.7, freedom: 0.7, relaxation: 0.82,
  },
  "LK-CT": {
    // Cultural Triangle: Sigiriya, Anuradhapura, Polonnaruwa, Minneriya elephants.
    hiking: 0.4, mountains: 0.1, beaches: 0.0, diving: 0.0,
    wildlife: 0.78, scooter: 0.75, culture: 0.95, food: 0.7,
    nightlife: 0.2, adventure: 0.55, freedom: 0.75, relaxation: 0.55,
  },
  "KH-PP": {
    // Phnom Penh: capital, Killing Fields history, food, nightlife.
    hiking: 0.05, mountains: 0.0, beaches: 0.0, diving: 0.0,
    wildlife: 0.3, scooter: 0.25, culture: 0.85, food: 0.85,
    nightlife: 0.75, adventure: 0.3, freedom: 0.7, relaxation: 0.5,
  },
  "CN-HI": {
    // Hainan Island: Sanya beaches, surf, resort island; some interior mountains.
    hiking: 0.4, mountains: 0.3, beaches: 0.88, diving: 0.7,
    wildlife: 0.4, scooter: 0.55, culture: 0.55, food: 0.78,
    nightlife: 0.65, adventure: 0.5, freedom: 0.65, relaxation: 0.85,
  },
  // TW-N already has a richly-researched entry above; the v7 generic duplicate was removed.
  "TW-S": {
    // Southern Taiwan: Kaohsiung, Kenting beaches, Tainan culture/food.
    hiking: 0.4, mountains: 0.3, beaches: 0.85, diving: 0.55,
    wildlife: 0.4, scooter: 0.7, culture: 0.85, food: 0.9,
    nightlife: 0.7, adventure: 0.5, freedom: 0.75, relaxation: 0.78,
  },
  "JP-KO": {
    // Kyushu + Okinawa: Aso volcano hiking, Beppu onsen, Okinawa beaches/diving.
    hiking: 0.55, mountains: 0.45, beaches: 0.82, diving: 0.85,
    wildlife: 0.5, scooter: 0.55, culture: 0.8, food: 0.88,
    nightlife: 0.55, adventure: 0.6, freedom: 0.6, relaxation: 0.82,
  },
  "ID-SU": {
    // Sumatra: orangutans (Bukit Lawang), Lake Toba, Berastagi volcanoes, Banda diving.
    hiking: 0.72, mountains: 0.72, beaches: 0.6, diving: 0.7,
    wildlife: 0.92, scooter: 0.55, culture: 0.78, food: 0.7,
    nightlife: 0.35, adventure: 0.82, freedom: 0.7, relaxation: 0.6,
  },
  "ID-RA": {
    // Raja Ampat: world's richest marine biodiversity — premier diving destination.
    hiking: 0.2, mountains: 0.15, beaches: 0.85, diving: 0.98,
    wildlife: 0.88, scooter: 0.25, culture: 0.5, food: 0.55,
    nightlife: 0.2, adventure: 0.85, freedom: 0.65, relaxation: 0.85,
  },
  "GE-KK": {
    // Kakheti: wine region, vineyards, monasteries, rolling hills.
    hiking: 0.45, mountains: 0.4, beaches: 0.0, diving: 0.0,
    wildlife: 0.3, scooter: 0.55, culture: 0.85, food: 0.92,
    nightlife: 0.5, adventure: 0.45, freedom: 0.75, relaxation: 0.75,
  },
  "GE-CM": {
    // Caucasus Mountains (Svaneti, Kazbegi): serious hiking, alpine scenery.
    hiking: 0.9, mountains: 0.95, beaches: 0.0, diving: 0.0,
    wildlife: 0.5, scooter: 0.4, culture: 0.78, food: 0.75,
    nightlife: 0.25, adventure: 0.88, freedom: 0.75, relaxation: 0.6,
  },
  "GE-WC": {
    // West Coast/Adjara: Batumi beaches, Black Sea, Adjarian food.
    hiking: 0.3, mountains: 0.3, beaches: 0.85, diving: 0.15,
    wildlife: 0.35, scooter: 0.5, culture: 0.75, food: 0.85,
    nightlife: 0.78, adventure: 0.45, freedom: 0.78, relaxation: 0.78,
  },
  "KG-NC": {
    // Bishkek & Chuy Valley: Ala-Archa NP hiking, Soviet history, gateway to mountains.
    hiking: 0.7, mountains: 0.78, beaches: 0.0, diving: 0.0,
    wildlife: 0.4, scooter: 0.4, culture: 0.65, food: 0.6,
    nightlife: 0.4, adventure: 0.7, freedom: 0.75, relaxation: 0.55,
  },
  "KG-IK": {
    // Issyk-Kul: alpine lake beaches, hiking, petroglyphs, Eagle Hunters.
    hiking: 0.75, mountains: 0.78, beaches: 0.7, diving: 0.15,
    wildlife: 0.55, scooter: 0.55, culture: 0.7, food: 0.6,
    nightlife: 0.3, adventure: 0.78, freedom: 0.78, relaxation: 0.78,
  },
  "KG-CM": {
    // Central Mountains (Naryn): high-altitude plateau trekking, Tash-Rabat, horse riding.
    hiking: 0.88, mountains: 0.95, beaches: 0.0, diving: 0.0,
    wildlife: 0.6, scooter: 0.35, culture: 0.65, food: 0.5,
    nightlife: 0.1, adventure: 0.9, freedom: 0.7, relaxation: 0.55,
  },
};
