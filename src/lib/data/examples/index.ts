import type { ExampleItinerary, RegionId } from "@/types";

// ───────────────────────────────────────────────────────────────────────────
// Example Itineraries — Asia Backpacking Trip Planner v8.0
//
// 15 hand-curated trips covering the 57 canonical regions defined in
// ../regions.ts. The catalogue is intentionally split into:
//
//   • 8 long-haul (6-month / 150+ day) examples — the "epic" multi-country
//     grand tours that show off the breadth of the data set. These join the
//     original v2.0 test case (sea-himalayas) and grand-tour with six
//     additional long examples added in v7.
//
//   • 4 classic regional loops (Thailand, Vietnam, Japan Alps, Sri Lanka)
//     for travellers with 3–4 weeks who want a single-country focus.
//
//   • 3 new v8 regional examples (Georgia+Kyrgyzstan mountains, Philippines
//     island explorer, Indonesia deep dive) that exercise the v7 region
//     expansion (GE-*, KG-*, PH-LZ, ID-SU, ID-RA).
//
// Each example lists visits in chronological order with explicit
// `gap_days_before` between segments (0 for the first visit).
// `expectedScore` is an approximate 0–100 total under DEFAULT_SETTINGS
// and is intended as a sanity-check baseline for the scoring engine, not
// a hard contract. Scores are kept inside the 70–90 band.
// ───────────────────────────────────────────────────────────────────────────

export const EXAMPLES: ExampleItinerary[] = [
  // 1. The original v2.0 test case — 5-month spring marathon.
  {
    id: "sea-himalayas",
    name: "Southeast Asia + Himalayas",
    emoji: "🏔️",
    description:
      "The original v2.0 test case. Beaches, mountains, street food and high-altitude trekking across Thailand, Vietnam, India and Nepal over a 5-month spring window. Hits 9 regions in 4 countries with long flight gaps between Southeast Asia and the Himalayas.",
    style: "Mixed",
    startDate: "2027-03-01",
    visits: [
      { region_id: "TH-C", duration_days: 10, gap_days_before: 0 },
      { region_id: "TH-SW", duration_days: 18, gap_days_before: 1 },
      { region_id: "TH-N", duration_days: 21, gap_days_before: 1 },
      { region_id: "VN-C", duration_days: 11, gap_days_before: 1 },
      { region_id: "VN-NW", duration_days: 21, gap_days_before: 1 },
      { region_id: "IN-LH", duration_days: 20, gap_days_before: 10 },
      { region_id: "IN-HH", duration_days: 14, gap_days_before: 4 },
      { region_id: "NP-HC", duration_days: 4, gap_days_before: 6 },
      { region_id: "NP-HT", duration_days: 21, gap_days_before: 1 },
    ],
    tags: [
      "long-term",
      "multi-country",
      "trekking",
      "beaches",
      "culture",
      "epic",
      "food",
      "mountains",
      "backpacker-classic",
      "spring",
    ],
    expectedScore: 72,
  },

  // 2. Classic Thailand dry-season loop.
  {
    id: "thailand-loop",
    name: "Thailand Loop",
    emoji: "🇹🇭",
    description:
      "Bangkok → North → South → Bangkok. Hits all three Thai regions in their peak dry-season window using cheap sleeper trains between segments. Returns to Bangkok for a final few days before flying out.",
    style: "Beach + culture",
    startDate: "2026-11-01",
    visits: [
      { region_id: "TH-C", duration_days: 7, gap_days_before: 0 },
      { region_id: "TH-N", duration_days: 14, gap_days_before: 1 },
      { region_id: "TH-SW", duration_days: 14, gap_days_before: 1 },
      { region_id: "TH-C", duration_days: 3, gap_days_before: 1 },
    ],
    tags: [
      "single-country",
      "beaches",
      "culture",
      "food",
      "budget",
      "sleeper-train",
      "temples",
      "islands",
      "backpacker-classic",
      "dry-season",
    ],
    expectedScore: 85,
  },

  // 3. Vietnam mountains → coast.
  {
    id: "vietnam-north-south",
    name: "Vietnam North-to-South",
    emoji: "🇻🇳",
    description:
      "Ha Giang Loop → Hanoi & Ha Long Bay → Central Highlands. Shoulder-season timing across all three Vietnamese regions, with the Central Highlands (Da Lat) standing in for the southern leg.",
    style: "Mountains + food",
    startDate: "2026-10-01",
    visits: [
      { region_id: "VN-NW", duration_days: 14, gap_days_before: 0 },
      { region_id: "VN-C", duration_days: 10, gap_days_before: 1 },
      { region_id: "VN-DL", duration_days: 12, gap_days_before: 1 },
    ],
    tags: [
      "single-country",
      "mountains",
      "scooter",
      "food",
      "adventure",
      "culture",
      "coastline",
      "ha-giang-loop",
      "autumn",
    ],
    expectedScore: 80,
  },

  // 4. Japan city + Alps.
  {
    id: "japan-alpine-city",
    name: "Japan Alpine + City",
    emoji: "🌸",
    description:
      "Kansai (Kyoto/Osaka) → Japan Alps. Spring shoulder season for food, temples and alpine hiking before the humid summer. A 2-visit itinerary focused on the Kansai cultural heartland and the Japan Alps.",
    style: "Food + nature",
    startDate: "2027-04-01",
    visits: [
      { region_id: "JP-HC", duration_days: 10, gap_days_before: 0 },
      { region_id: "JP-AL", duration_days: 10, gap_days_before: 1 },
    ],
    tags: [
      "single-country",
      "food",
      "culture",
      "hiking",
      "onsen",
      "cherry-blossom",
      "temples",
      "kansai",
      "alps",
      "spring",
    ],
    expectedScore: 72,
  },

  // 5. Sri Lanka circuit.
  {
    id: "sri-lanka-circuit",
    name: "Sri Lanka Circuit",
    emoji: "🇱🇰",
    description:
      "Full Sri Lanka loop: south-coast beaches, hill-country tea plantations, wildlife safaris and the cultural triangle in the dry-season window. Split into two ~2-week segments to stay within recommended visit duration.",
    style: "Beach + mountains + wildlife",
    startDate: "2026-12-01",
    visits: [
      { region_id: "LK-SW", duration_days: 14, gap_days_before: 0 },
      { region_id: "LK-SW", duration_days: 14, gap_days_before: 1 },
    ],
    tags: [
      "single-country",
      "beaches",
      "mountains",
      "wildlife",
      "tea",
      "safari",
      "culture",
      "temples",
      "tropical",
      "winter-escape",
    ],
    expectedScore: 80,
  },

  // 6. The Grand Tour — 12 regions, 11 countries, ~6 months.
  {
    id: "grand-tour",
    name: "The Grand Tour",
    emoji: "🌏",
    description:
      "Twelve regions across eleven countries: Thailand, Vietnam, Japan, Indonesia, Philippines, India, Nepal, Sri Lanka, China, Mongolia and Taiwan. Maximum diversity, big transport budget required. Several long flight gaps to reset weather windows.",
    style: "Everything",
    startDate: "2027-02-01",
    visits: [
      { region_id: "TH-C", duration_days: 10, gap_days_before: 0 },
      { region_id: "TH-N", duration_days: 14, gap_days_before: 1 },
      { region_id: "VN-NW", duration_days: 14, gap_days_before: 3 },
      { region_id: "JP-AL", duration_days: 10, gap_days_before: 5 },
      { region_id: "ID-BL", duration_days: 10, gap_days_before: 5 },
      { region_id: "PH-PW", duration_days: 10, gap_days_before: 3 },
      { region_id: "IN-LH", duration_days: 14, gap_days_before: 7 },
      { region_id: "NP-HT", duration_days: 21, gap_days_before: 5 },
      { region_id: "LK-SW", duration_days: 10, gap_days_before: 5 },
      { region_id: "CN-YT", duration_days: 10, gap_days_before: 5 },
      { region_id: "MN", duration_days: 10, gap_days_before: 5 },
      { region_id: "TW-N", duration_days: 10, gap_days_before: 3 },
    ],
    tags: [
      "long-term",
      "multi-country",
      "diversity",
      "flights",
      "epic",
      "max-budget",
      "backpacker-classic",
      "asia-sampler",
      "ambitious",
      "bucket-list",
    ],
    expectedScore: 75,
  },

  // ─────────────────────────────────────────────────────────────────────────
  // 7–12: Six long-haul (6-month / 150+ day) itineraries covering the
  // full breadth of the 57-region data set. Each is timed for a particular
  // season/weather window and spans multiple climate zones (tropics →
  // subtropics → high mountains or steppe). They join the two pre-existing
  // long examples (#1 sea-himalayas, #6 grand-tour) to give the catalogue
  // eight 6-month trips total.
  // ─────────────────────────────────────────────────────────────────────────

  // 7. Asia Grand Circuit — 17 visits, 8 countries, ~6.5 months.
  {
    id: "asia-grand-circuit",
    name: "Asia Grand Circuit",
    emoji: "🌏",
    description:
      "The maximum-diversity long haul: Central Thailand → North Thailand → Laos → Angkor → Central Vietnam → North Vietnam → Yunnan → Kansai → Japan Alps → Cebu → Palawan → Bali → Lombok → Himachal → Rajasthan → Kathmandu → Annapurna. Seventeen visits across eight countries, sequenced so each region lands inside its peak or shoulder weather window. Multiple medium flight gaps between climate zones.",
    style: "Everything",
    startDate: "2027-02-01",
    visits: [
      { region_id: "TH-C", duration_days: 10, gap_days_before: 0 },
      { region_id: "TH-N", duration_days: 14, gap_days_before: 1 },
      { region_id: "LA-N", duration_days: 10, gap_days_before: 1 },
      { region_id: "KH-AS", duration_days: 7, gap_days_before: 1 },
      { region_id: "VN-C", duration_days: 10, gap_days_before: 1 },
      { region_id: "VN-NW", duration_days: 14, gap_days_before: 1 },
      { region_id: "CN-YT", duration_days: 12, gap_days_before: 3 },
      { region_id: "JP-HC", duration_days: 10, gap_days_before: 3 },
      { region_id: "JP-AL", duration_days: 7, gap_days_before: 1 },
      { region_id: "PH-VS", duration_days: 10, gap_days_before: 2 },
      { region_id: "PH-PW", duration_days: 10, gap_days_before: 1 },
      { region_id: "ID-BL", duration_days: 14, gap_days_before: 2 },
      { region_id: "ID-BL", duration_days: 7, gap_days_before: 1 },
      { region_id: "IN-LH", duration_days: 14, gap_days_before: 3 },
      { region_id: "IN-NP", duration_days: 12, gap_days_before: 1 },
      { region_id: "NP-HC", duration_days: 5, gap_days_before: 2 },
      { region_id: "NP-HT", duration_days: 14, gap_days_before: 2 },
    ],
    tags: [
      "long-term",
      "multi-country",
      "epic",
      "diversity",
      "asia-sampler",
      "bucket-list",
      "ambitious",
      "flights",
      "backpacker-classic",
      "spring-summer",
    ],
    expectedScore: 75,
  },

  // 8. Monsoon to Mountains — seasonal arc from the Andaman to the Annapurnas.
  {
    id: "monsoon-to-mountains",
    name: "Monsoon to Mountains",
    emoji: "🌧️",
    description:
      "Seasonal chase: start on the Thai Andaman coast as the southwest monsoon breaks → Central Thailand → Central Vietnam coast → North Vietnam highlands → Yunnan and Sichuan before the summer heat → Nepal for the post-monsoon clarity (21-day Annapurna Circuit) → Himachal → Ladakh autumn → Kerala backwaters → Sri Lanka → Bali → Java. Times the Himalaya for the short October–November clear window.",
    style: "Seasonal",
    startDate: "2027-05-01",
    visits: [
      { region_id: "TH-SW", duration_days: 14, gap_days_before: 0 },
      { region_id: "TH-C", duration_days: 7, gap_days_before: 1 },
      { region_id: "VN-C", duration_days: 10, gap_days_before: 1 },
      { region_id: "VN-NW", duration_days: 14, gap_days_before: 1 },
      { region_id: "CN-YT", duration_days: 10, gap_days_before: 2 },
      { region_id: "CN-SC", duration_days: 10, gap_days_before: 1 },
      { region_id: "NP-HC", duration_days: 5, gap_days_before: 3 },
      { region_id: "NP-HT", duration_days: 21, gap_days_before: 2 },
      { region_id: "IN-LH", duration_days: 14, gap_days_before: 1 },
      { region_id: "IN-HH", duration_days: 10, gap_days_before: 2 },
      { region_id: "IN-SI", duration_days: 10, gap_days_before: 1 },
      { region_id: "LK-SW", duration_days: 10, gap_days_before: 2 },
      { region_id: "ID-BL", duration_days: 14, gap_days_before: 2 },
      { region_id: "ID-BL", duration_days: 10, gap_days_before: 1 },
    ],
    tags: [
      "long-term",
      "multi-country",
      "seasonal",
      "monsoon-timing",
      "mountains",
      "trekking",
      "annapurna-circuit",
      "beaches",
      "tea",
      "autumn-himalaya",
    ],
    expectedScore: 72,
  },

  // 9. Island Hopper Extended — five months of island-hopping across three archipelagos.
  {
    id: "island-hopper-extended",
    name: "Island Hopper Extended",
    emoji: "🏝️",
    description:
      "Five months of pure island-hopping: Cebu & Visayas → Palawan → Siargao → Bali → Lombok → Java → Taiwan → Kansai → Japan Alps → Tokyo → Andaman coast → Bangkok → Chiang Mai → Sri Lanka. Sequenced for the January–May dry season across the equatorial belt, with short flight gaps between archipelagos and shinkansen/rail hops in Japan.",
    style: "Islands + culture",
    startDate: "2027-01-15",
    visits: [
      { region_id: "PH-VS", duration_days: 10, gap_days_before: 0 },
      { region_id: "PH-PW", duration_days: 14, gap_days_before: 1 },
      { region_id: "PH-MS", duration_days: 10, gap_days_before: 1 },
      { region_id: "ID-BL", duration_days: 14, gap_days_before: 2 },
      { region_id: "ID-BL", duration_days: 10, gap_days_before: 1 },
      { region_id: "ID-BL", duration_days: 10, gap_days_before: 1 },
      { region_id: "TW-N", duration_days: 7, gap_days_before: 2 },
      { region_id: "JP-HC", duration_days: 10, gap_days_before: 1 },
      { region_id: "JP-AL", duration_days: 7, gap_days_before: 1 },
      { region_id: "JP-HC", duration_days: 7, gap_days_before: 1 },
      { region_id: "TH-SW", duration_days: 14, gap_days_before: 2 },
      { region_id: "TH-C", duration_days: 7, gap_days_before: 1 },
      { region_id: "TH-N", duration_days: 14, gap_days_before: 1 },
      { region_id: "LK-SW", duration_days: 10, gap_days_before: 2 },
    ],
    tags: [
      "long-term",
      "multi-country",
      "islands",
      "beaches",
      "diving",
      "surfing",
      "tropical",
      "culture",
      "flights",
      "winter-escape",
    ],
    expectedScore: 78,
  },

  // 10. Himalayan Deep Dive — five months from Dharamshala to Annapurna to North Thailand.
  {
    id: "himalayan-deep-dive",
    name: "Himalayan Deep Dive",
    emoji: "🏔️",
    description:
      "Five-month Himalayan focus: Himachal Pradesh → Ladakh → Kathmandu → Annapurna Circuit (21 days) → Manaslu restricted-area trek → Northeast India (Sikkim/Darjeeling) → Rajasthan palaces and desert → Kerala backwaters → Goa beaches → Sri Lanka cultural triangle → Sri Lanka hill country → Bangkok → Chiang Mai. Long acclimatisation gaps between altitude jumps and a gradual descent from 5000m to sea level.",
    style: "Mountains + culture",
    startDate: "2026-10-01",
    visits: [
      { region_id: "IN-LH", duration_days: 14, gap_days_before: 0 },
      { region_id: "IN-HH", duration_days: 14, gap_days_before: 2 },
      { region_id: "NP-HC", duration_days: 7, gap_days_before: 2 },
      { region_id: "NP-HT", duration_days: 21, gap_days_before: 1 },
      { region_id: "NP-HT", duration_days: 14, gap_days_before: 2 },
      { region_id: "IN-AN", duration_days: 10, gap_days_before: 3 },
      { region_id: "IN-NP", duration_days: 14, gap_days_before: 1 },
      { region_id: "IN-SI", duration_days: 10, gap_days_before: 1 },
      { region_id: "IN-SI", duration_days: 7, gap_days_before: 1 },
      { region_id: "LK-SW", duration_days: 14, gap_days_before: 2 },
      { region_id: "LK-HC", duration_days: 10, gap_days_before: 1 },
      { region_id: "TH-C", duration_days: 7, gap_days_before: 2 },
      { region_id: "TH-N", duration_days: 14, gap_days_before: 1 },
    ],
    tags: [
      "long-term",
      "trekking",
      "high-altitude",
      "mountains",
      "multi-country",
      "acclimatisation",
      "annapurna-circuit",
      "manaslu",
      "culture",
      "autumn-winter",
    ],
    expectedScore: 76,
  },

  // 11. Silk Road + Southeast Asia — Tbilisi to Bali via the Mekong.
  {
    id: "silk-road-sea",
    name: "Silk Road + Southeast Asia",
    emoji: "🐪",
    description:
      "Steppe to tropics in one trip: Georgia (Tbilisi, Caucasus) → Kyrgyzstan (Issyk-Kul, Tien Shan horse trek) → Xinjiang (Silk Road oasis cities) → Yunnan → Sichuan → North Vietnam → Central Vietnam → Luang Prabang → Angkor → Central Thailand → North Thailand → South Thailand → Cebu → Bali. Bridges the ancient Silk Road with tropical Southeast Asia for the most climatically diverse route in the catalogue.",
    style: "Silk Road + tropical",
    startDate: "2027-03-01",
    visits: [
      { region_id: "GE-TC", duration_days: 10, gap_days_before: 0 },
      { region_id: "KG-SF", duration_days: 12, gap_days_before: 2 },
      { region_id: "CN-NB", duration_days: 10, gap_days_before: 3 },
      { region_id: "CN-YT", duration_days: 12, gap_days_before: 2 },
      { region_id: "CN-SC", duration_days: 10, gap_days_before: 1 },
      { region_id: "VN-NW", duration_days: 14, gap_days_before: 2 },
      { region_id: "VN-C", duration_days: 10, gap_days_before: 1 },
      { region_id: "LA-N", duration_days: 10, gap_days_before: 1 },
      { region_id: "KH-AS", duration_days: 7, gap_days_before: 1 },
      { region_id: "TH-C", duration_days: 7, gap_days_before: 1 },
      { region_id: "TH-N", duration_days: 14, gap_days_before: 1 },
      { region_id: "TH-SW", duration_days: 14, gap_days_before: 1 },
      { region_id: "PH-VS", duration_days: 10, gap_days_before: 2 },
      { region_id: "ID-BL", duration_days: 14, gap_days_before: 2 },
    ],
    tags: [
      "long-term",
      "multi-country",
      "silk-road",
      "steppe",
      "tropical",
      "culture",
      "mountains",
      "history",
      "diversity",
      "spring-summer",
    ],
    expectedScore: 73,
  },

  // 12. Cultural Immersion — temples, palaces and old towns from Kyoto to Annapurna.
  {
    id: "cultural-immersion",
    name: "Cultural Immersion",
    emoji: "🛕",
    description:
      "Five months of temples, palaces and old towns: Kansai (Kyoto, Nara) → Tokyo → Japan Alps → Taipei → Yunnan old towns (Dali, Lijiang) → North Vietnam (Hanoi, Ha Long) → Hoi An → Angkor → Bangkok → Chiang Mai → Luang Prabang → Rajasthan (Jaipur, Udaipur) → Himachal (Dharamshala) → Kathmandu → Annapurna. A culture-first itinerary with the high-altitude trekking saved for the cool post-monsoon finale.",
    style: "Culture + temples",
    startDate: "2027-03-15",
    visits: [
      { region_id: "JP-HC", duration_days: 10, gap_days_before: 0 },
      { region_id: "JP-HC", duration_days: 7, gap_days_before: 1 },
      { region_id: "JP-AL", duration_days: 7, gap_days_before: 1 },
      { region_id: "TW-N", duration_days: 10, gap_days_before: 2 },
      { region_id: "CN-YT", duration_days: 10, gap_days_before: 2 },
      { region_id: "VN-NW", duration_days: 10, gap_days_before: 1 },
      { region_id: "VN-C", duration_days: 10, gap_days_before: 1 },
      { region_id: "KH-AS", duration_days: 7, gap_days_before: 1 },
      { region_id: "TH-C", duration_days: 10, gap_days_before: 1 },
      { region_id: "TH-N", duration_days: 14, gap_days_before: 1 },
      { region_id: "LA-N", duration_days: 10, gap_days_before: 1 },
      { region_id: "IN-NP", duration_days: 14, gap_days_before: 2 },
      { region_id: "IN-LH", duration_days: 10, gap_days_before: 1 },
      { region_id: "NP-HC", duration_days: 5, gap_days_before: 2 },
      { region_id: "NP-HT", duration_days: 14, gap_days_before: 2 },
    ],
    tags: [
      "long-term",
      "multi-country",
      "culture",
      "temples",
      "palaces",
      "old-towns",
      "history",
      "angkor",
      "luang-prabang",
      "annapurna",
    ],
    expectedScore: 77,
  },

  // ─────────────────────────────────────────────────────────────────────────
  // 13–15: Three new v8 regional examples that exercise the v7 region
  // expansion (GE-*, KG-*, PH-LZ, ID-SU, ID-RA). Each is ~30 days so it
  // fits a one-month holiday window.
  // ─────────────────────────────────────────────────────────────────────────

  // 13. Georgia + Kyrgyzstan Mountains — 30 days, 5 regions, 2 countries.
  {
    id: "georgia-kyrgyzstan-mountains",
    name: "Georgia + Kyrgyzstan Mountains",
    emoji: "⛰️",
    description:
      "Tbilisi old town and wine → Caucasus Mountains (Kazbegi, Svaneti) → Bishkek and Ala-Archa → Issyk-Kul lake and Karakol → Naryn high pastures. Two of the most accessible ex-Soviet mountain destinations, sequenced for the short July–September alpine window when both ranges are snow-free and the mountain passes are open. Land border crossings are slow — flight between Tbilisi and Bishkek is recommended.",
    style: "Mountains + culture",
    startDate: "2027-07-01",
    visits: [
      { region_id: "GE-TC", duration_days: 7, gap_days_before: 0 },
      { region_id: "GE-CM", duration_days: 5, gap_days_before: 1 },
      { region_id: "KG-NC", duration_days: 5, gap_days_before: 3 },
      { region_id: "KG-IK", duration_days: 8, gap_days_before: 1 },
      { region_id: "KG-CM", duration_days: 5, gap_days_before: 1 },
    ],
    tags: [
      "multi-country",
      "mountains",
      "trekking",
      "horseback",
      "silk-road",
      "off-the-beaten-path",
      "caucasus",
      "tien-shan",
      "summer-only",
      "culture",
    ],
    expectedScore: 75,
  },

  // 14. Philippines Island Explorer — 30 days, 4 island groups.
  {
    id: "philippines-island-explorer",
    name: "Philippines Island Explorer",
    emoji: "🇵🇭",
    description:
      "Luzon (Manila, Banaue rice terraces, Sagada caves) → Visayas (Cebu canyoneering, Bohol tarsiers and Chocolate Hills) → Palawan (El Nido lagoons, Coron shipwrecks) → Mindanao (Siargao surf). The classic four-island Philippines sampler, sequenced for the January–May dry season with short cheap flights between island groups.",
    style: "Islands + adventure",
    startDate: "2027-01-15",
    visits: [
      { region_id: "PH-LZ", duration_days: 10, gap_days_before: 0 },
      { region_id: "PH-VS", duration_days: 7, gap_days_before: 1 },
      { region_id: "PH-PW", duration_days: 8, gap_days_before: 1 },
      { region_id: "PH-MS", duration_days: 5, gap_days_before: 1 },
    ],
    tags: [
      "single-country",
      "islands",
      "beaches",
      "diving",
      "surfing",
      "canyoneering",
      "rice-terraces",
      "tropical",
      "flights",
      "winter-escape",
    ],
    expectedScore: 80,
  },

  // 15. Indonesia Deep Dive — 35 days, 3 regions across the archipelago.
  {
    id: "indonesia-deep-dive",
    name: "Indonesia Deep Dive",
    emoji: "🇮🇩",
    description:
      "Bali, Java and Lombok (Ubud, Gili, Mt Bromo, Yogyakarta) → Sumatra (Bukittinggi, Lake Toba, orangutans at Gunung Leuser) → Raja Ampat (liveaboard diving, karst islands). The deepest single-country Indonesia itinerary in the catalogue, crossing from the tourist heartland to the wild west to the world's richest marine biodiversity. Dry-season timing for the east; Sumatra's wet season is the trade-off.",
    style: "Islands + diving + wildlife",
    startDate: "2027-05-01",
    visits: [
      { region_id: "ID-BL", duration_days: 14, gap_days_before: 0 },
      { region_id: "ID-SU", duration_days: 14, gap_days_before: 2 },
      { region_id: "ID-RA", duration_days: 7, gap_days_before: 2 },
    ],
    tags: [
      "single-country",
      "islands",
      "diving",
      "wildlife",
      "volcanoes",
      "orangutans",
      "raja-ampat",
      "tropical",
      "culture",
      "flights",
    ],
    expectedScore: 73,
  },
];

// ── Derived helpers ─────────────────────────────────────────────────────────

/**
 * Set of every `region_id` referenced across the 15 example itineraries.
 * Useful for sanity-checking that the example data only references canonical
 * regions — a typo would surface here at first glance.
 */
export const EXAMPLE_REGION_IDS: RegionId[] = Array.from(
  new Set(EXAMPLES.flatMap((ex) => ex.visits.map((v) => v.region_id))),
).sort();

/** Look up an example by id. Returns undefined if not found. */
export function getExampleById(id: string): ExampleItinerary | undefined {
  return EXAMPLES.find((ex) => ex.id === id);
}
