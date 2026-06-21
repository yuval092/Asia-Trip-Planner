// Fetch real travel photos for every region via `z-ai image-search`.
// Stores results to /home/z/my-project/.cache/region-images.json so reruns
// are idempotent — regions that have already been fetched are skipped.
//
// Usage:  node scripts/fetch-region-images.mjs
//
// Concurrency is limited to AVOID throttling (the z-ai service takes ~25-45s
// per call). With CONCURRENCY=6, the full 57-region run takes ~6-8 minutes.

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const execFileAsync = promisify(execFile);
const __dirname = dirname(fileURLToPath(import.meta.url));
const CACHE_FILE = join(__dirname, "..", ".cache", "region-images.json");

// Region → search-query map. Queries are built from the region's primary
// destination + a "landscape travel photography" suffix to bias toward
// outdoor/location shots (NOT building interiors or food close-ups).
const REGION_QUERIES = {
  // Thailand
  "TH-N":  "Chiang Mai Pai Northern Thailand temple mountain landscape",
  "TH-C":  "Bangkok Thailand Grand Palace Wat Arun river skyline",
  "TH-SW": "Krabi Railay Phuket Andaman coast limestone karst beach Thailand",
  "TH-SE": "Koh Phangan Koh Tao Gulf Thailand island beach palm",
  "TH-IS": "Isan Thailand Nong Khai Mekong river rural countryside",
  // Vietnam
  "VN-NW": "Sapa Ha Giang Vietnam rice terraces mountain valley",
  "VN-NE": "Ha Long Bay Vietnam limestone karst emerald water aerial",
  "VN-NP": "Hanoi Vietnam Old Quarter Tam Coc Ninh Binh rice fields",
  "VN-PN": "Phong Nha Vietnam cave karst jungle river",
  "VN-C":  "Hoi An Hue Da Nang Vietnam lanterns ancient town river",
  "VN-DL": "Dalat Vietnam highlands pine forest waterfall flower fields",
  "VN-S":  "Ho Chi Minh City Mekong Delta Vietnam floating market river",
  "VN-PQ": "Phu Quoc island Vietnam beach sunset palm tropical",
  // India
  "IN-LH": "Manali Dharamshala Himachal Pradesh India mountain valley",
  "IN-HH": "Ladakh Spiti India Himalaya high desert monastery",
  "IN-NP": "Agra Taj Mahal Varanasi Jaipur India Golden Triangle",
  "IN-SI": "Kerala backwaters Goa India beach palm tropical",
  "IN-AN": "Andaman Islands India Havelock tropical beach coral",
  // Nepal
  "NP-HT": "Everest Base Camp Annapurna Nepal Himalaya trek mountain",
  "NP-HC": "Kathmandu Pokhara Bhaktapur Nepal temple Durbar Square",
  "NP-ST": "Chitwan Nepal rhino safari Terai jungle lowland",
  // Sri Lanka
  "LK-SW": "Mirissa Galle Sri Lanka beach sunset palm coast",
  "LK-EC": "Arugam Bay Trincomalee Sri Lanka surf beach east coast",
  "LK-HC": "Ella Kandy Nuwara Eliya Sri Lanka tea plantation hill country",
  "LK-CT": "Sigiriya Dambulla Sri Lanka ancient rock fortress temple",
  // Cambodia
  "KH-AS": "Angkor Wat Siem Reap Cambodia sunrise temple reflection",
  "KH-PP": "Phnom Penh Cambodia Royal Palace riverfront Mekong",
  "KH-SC": "Koh Rong Kampot Cambodia island beach sunset",
  // Laos
  "LA-N":  "Luang Prabang Nong Khiaw Laos temple Mekong river mountain",
  "LA-CS": "Vientiane Pakse Don Det Laos 4000 islands Mekong waterfall",
  // China
  "CN-NB": "Beijing Great Wall Xi'an China Forbidden City historic",
  "CN-YT": "Lijiang Yunnan Tiger Leaping Gorge Tibet China mountain",
  "CN-SC": "Yangshuo Guilin Zhangjiajie China karst river peak",
  "CN-HI": "Sanya Hainan China tropical beach palm coast",
  // Taiwan
  "TW-N":  "Taipei Jiufen Taiwan night market skyline mountain",
  "TW-S":  "Kaohsiung Kenting Taiwan beach harbor tropical",
  "TW-E":  "Taroko Gorge Hualien Taiwan marble canyon mountain",
  // Japan
  "JP-HC": "Tokyo Kyoto Osaka Japan temple city skyline cherry blossom",
  "JP-HK": "Hokkaido Sapporo Japan snow winter mountain",
  "JP-KO": "Fukuoka Nagasaki Okinawa Japan island beach shrine",
  "JP-AL": "Kamikochi Japanese Alps Nikko Takayama mountain shrine",
  // Philippines
  "PH-LZ": "Banaue Batad Philippines rice terraces mountain Ifugao",
  "PH-VS": "Cebu Bohol Boracay Philippines beach island coral",
  "PH-MS": "Siargao Camiguin Philippines surf island tropical",
  "PH-PW": "El Nido Coron Palawan Philippines limestone island beach lagoon",
  // Indonesia
  "ID-BL": "Bali Lombok Yogyakarta Indonesia temple rice terrace beach",
  "ID-SU": "Sumatra Indonesia Lake Toba Bukittinggi orangutan jungle",
  "ID-RA": "Raja Ampat Indonesia islands aerial coral lagoon",
  // Mongolia
  "MN":    "Mongolia Gobi Desert steppe horseman ger yurt grassland",
  // Georgia
  "GE-TC": "Tbilisi Georgia old town balcony Mtkvari river",
  "GE-KK": "Kakheti Sighnaghi Georgia wine country vineyard Caucasus",
  "GE-CM": "Kazbegi Mestia Ushguli Georgia Caucasus mountain tower",
  "GE-WC": "Batumi Kutaisi Georgia Black Sea coast subtropical",
  // Kyrgyzstan
  "KG-NC": "Bishkek Kyrgyzstan Ala Archa mountains Kyrgyz Ala-Too",
  "KG-IK": "Issyk-Kul Karakol Kyrgyzstan lake mountain shore",
  "KG-CM": "Song-Kul Kyrgyzstan alpine lake nomad horse grassland",
  "KG-SF": "Osh Arslanbob Kyrgyzstan walnut forest Fergana valley mountain",
};

const CONCURRENCY = 1;
const COUNT = 6; // 1 cover + 5 gallery, but we ask for 6 in case some are duds
const INTER_CALL_DELAY_MS = 8_000; // 8s pause between calls per worker

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function searchImages(query, retries = 3) {
  // Calls `z-ai image-search` and returns the parsed `results` array.
  // Retries with exponential backoff on transient 429/5xx failures.
  const args = [
    "image-search",
    "-q", query,
    "--count", String(COUNT),
    "--gl", "us",
    "--no-rank",
  ];
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) {
      const backoff = 15_000 * Math.pow(2, attempt - 1); // 15s, 30s, 60s
      console.log(`  ↻ retry in ${backoff / 1000}s (attempt ${attempt + 1}/${retries + 1})`);
      await sleep(backoff);
    }
    try {
      const { stdout } = await execFileAsync("z-ai", args, { timeout: 180_000, maxBuffer: 10 * 1024 * 1024 });
      const jsonStart = stdout.indexOf("{");
      if (jsonStart === -1) throw new Error(`No JSON in z-ai output: ${stdout.slice(0, 200)}`);
      const parsed = JSON.parse(stdout.slice(jsonStart));
      if (!parsed.success) throw new Error(`z-ai reported failure: ${parsed.error || "unknown"}`);
      return parsed.results.map((r) => r.original_url);
    } catch (e) {
      lastErr = e;
      // 429 = rate-limited → back off and retry. Other errors → retry once then bail.
      const is429 = String(e.message).includes("429");
      if (!is429 && attempt >= 1) break; // non-429 errors: only retry once
    }
  }
  throw lastErr;
}

async function loadCache() {
  if (existsSync(CACHE_FILE)) {
    return JSON.parse(await readFile(CACHE_FILE, "utf8"));
  }
  return {};
}

async function saveCache(cache) {
  await mkdir(dirname(CACHE_FILE), { recursive: true });
  await writeFile(CACHE_FILE, JSON.stringify(cache, null, 2));
}

async function main() {
  const cache = await loadCache();
  const regionIds = Object.keys(REGION_QUERIES);
  const pending = regionIds.filter((id) => !cache[id]);
  console.log(`Region images: ${regionIds.length} total, ${Object.keys(cache).length} cached, ${pending.length} pending`);

  let done = 0;
  let failed = [];
  // Concurrency-limited queue.
  const queue = [...pending];
  async function worker(workerId) {
    while (queue.length) {
      const id = queue.shift();
      const query = REGION_QUERIES[id];
      try {
        const urls = await searchImages(query);
        if (!urls || urls.length < 5) {
          throw new Error(`only got ${urls?.length || 0} URLs`);
        }
        cache[id] = urls.slice(0, 6); // 1 cover + 5 gallery
        console.log(`[w${workerId}] ✓ ${id}: ${urls.length} URLs (${++done}/${pending.length})`);
      } catch (e) {
        console.error(`[w${workerId}] ✗ ${id}: ${e.message}`);
        failed.push(id);
      } finally {
        // Save after each completion so partial progress survives a crash.
        await saveCache(cache);
        // Polite pause to avoid overwhelming the z-ai API.
        await sleep(INTER_CALL_DELAY_MS);
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, (_, i) => worker(i + 1)));

  console.log(`\nDone. Cached ${Object.keys(cache).length}/${regionIds.length} regions.`);
  if (failed.length) {
    console.log(`Failed: ${failed.join(", ")}`);
    process.exitCode = 1;
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
