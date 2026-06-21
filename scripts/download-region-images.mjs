// Downloads all region images (cover + gallery) referenced in
// src/lib/data/regionImages.ts into public/region-images/, then rewrites
// regionImages.ts to point at the local paths.
//
// Why: the OSS host (sfile.chatglm.cn) is slow from the preview environment.
// Serving images locally from /public eliminates the network round-trip and
// lets Next.js cache them.
//
// Run with:  node scripts/download-region-images.mjs
//
// Re-runnable: skips files that already exist on disk.

import fs from "node:fs";
import path from "node:path";

const SRC = path.resolve("src/lib/data/regionImages.ts");
const OUT_DIR = path.resolve("public/region-images");

// Resize widths requested from OSS (matches the app's usage):
//   cover  → w_1200 (hero, ~40KB after resize vs ~170KB original)
//   gallery → w_600  (thumbnail grid)
const COVER_W = 1200;
const GALLERY_W = 600;

if (!fs.existsSync(OUT_DIR)) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
}

const raw = fs.readFileSync(SRC, "utf8");

// Extract the REGION_IMAGES object literal and eval it (it's plain data).
// We slice from the first `{` after `REGION_IMAGES` to the matching close.
const startIdx = raw.indexOf("REGION_IMAGES: Record<string, RegionImages> = {");
if (startIdx === -1) throw new Error("Could not find REGION_IMAGES declaration");
const objStart = raw.indexOf("{", startIdx);
// Find the closing brace that matches objStart (account for nesting).
let depth = 0;
let objEnd = -1;
for (let i = objStart; i < raw.length; i++) {
  const c = raw[i];
  if (c === "{") depth++;
  else if (c === "}") {
    depth--;
    if (depth === 0) { objEnd = i; break; }
  }
}
if (objEnd === -1) throw new Error("Could not find end of REGION_IMAGES object");
const objLiteral = raw.slice(objStart, objEnd + 1);

// Strip line comments so eval doesn't choke on `// source: v1`.
// IMPORTANT: only strip comments at the START of a line (after optional
// whitespace) — a naive `\/\/[^\n]*` would also eat the `//` inside `https://` URLs.
const cleaned = objLiteral.replace(/^\s*\/\/[^\n]*$/gm, "");
const REGION_IMAGES = eval(`(${cleaned})`);

function extFromUrl(url) {
  const base = url.split("#")[0].split("?")[0];
  const m = base.match(/\.(jpe?g|png|webp|gif)$/i);
  return m ? m[1].toLowerCase().replace("jpeg", "jpg") : "jpg";
}

function withOssResize(url, w) {
  const hashIdx = url.indexOf("#");
  if (hashIdx === -1) return `${url}?x-oss-process=image/resize,w_${w}`;
  const base = url.slice(0, hashIdx);
  return `${base}?x-oss-process=image/resize,w_${w}`;
}

async function download(url, dest) {
  if (fs.existsSync(dest)) {
    return { skipped: true };
  }
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 30000);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return { error: `HTTP ${res.status}` };
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 500) return { error: `too small (${buf.length}B)` };
    fs.writeFileSync(dest, buf);
    return { bytes: buf.length };
  } catch (e) {
    return { error: e.message };
  } finally {
    clearTimeout(t);
  }
}

const tasks = [];
const newImages = {};

for (const [regionId, imgs] of Object.entries(REGION_IMAGES)) {
  newImages[regionId] = { cover: "", gallery: [] };

  // Cover
  const coverExt = extFromUrl(imgs.cover);
  const coverDest = path.join(OUT_DIR, `${regionId}-cover.${coverExt}`);
  const coverUrl = withOssResize(imgs.cover, COVER_W);
  tasks.push({ regionId, kind: "cover", url: coverUrl, dest: coverDest, ext: coverExt });

  // Gallery
  imgs.gallery.forEach((gUrl, i) => {
    const ext = extFromUrl(gUrl);
    const dest = path.join(OUT_DIR, `${regionId}-${i + 1}.${ext}`);
    const url = withOssResize(gUrl, GALLERY_W);
    tasks.push({ regionId, kind: `gallery-${i + 1}`, url, dest, ext });
  });
}

console.log(`Downloading ${tasks.length} images for ${Object.keys(REGION_IMAGES).length} regions…`);

let ok = 0, skipped = 0, failed = 0;
const failures = [];

// Run with limited concurrency to avoid hammering the host.
const CONCURRENCY = 6;
let cursor = 0;
async function worker() {
  while (cursor < tasks.length) {
    const task = tasks[cursor++];
    const r = await download(task.url, task.dest);
    if (r.skipped) {
      skipped++;
    } else if (r.error) {
      failed++;
      failures.push({ ...task, error: r.error });
      process.stdout.write(`✗ ${task.regionId} ${task.kind}: ${r.error}\n`);
    } else {
      ok++;
      if (ok % 20 === 0) process.stdout.write(`  ${ok + skipped}/${tasks.length} done\n`);
    }
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));

console.log(`\nDone: ${ok} downloaded, ${skipped} already present, ${failed} failed.`);
if (failures.length) {
  console.log("Failures:");
  for (const f of failures) console.log(`  ${f.regionId} ${f.kind}: ${f.error}`);
}

// Now rewrite regionImages.ts with local paths.
function localPath(regionId, kind, ext, idx) {
  if (kind === "cover") return `/region-images/${regionId}-cover.${ext}`;
  return `/region-images/${regionId}-${idx}.${ext}`;
}

// Build a map: original URL → local dest path, for replacement.
// We only rewrite entries whose download succeeded (or already existed).
const urlToLocal = new Map();
for (const task of tasks) {
  const exists = fs.existsSync(task.dest);
  if (!exists) continue; // leave original URL if download failed
  // Reconstruct the local path from dest filename.
  const fname = path.basename(task.dest);
  urlToLocal.set(task.url, `/region-images/${fname}`);
}

// Re-read source and replace each OSS URL (with resize query) by local path.
// We operate on the original file text and replace the raw URLs (without the
// `#r=` fragment and without the `?x-oss-process` we added at fetch time).
let out = raw;
for (const [regionId, imgs] of Object.entries(REGION_IMAGES)) {
  // Cover
  const coverExt = extFromUrl(imgs.cover);
  const coverLocal = `/region-images/${regionId}-cover.${coverExt}`;
  if (fs.existsSync(path.join(OUT_DIR, `${regionId}-cover.${coverExt}`))) {
    // Replace the full quoted URL string (incl. fragment) with the local path.
    // Escape regex-special chars in the URL.
    const escUrl = imgs.cover.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp(`"${escUrl}"`, "g"), `"${coverLocal}"`);
  }
  // Gallery
  imgs.gallery.forEach((gUrl, i) => {
    const ext = extFromUrl(gUrl);
    const local = `/region-images/${regionId}-${i + 1}.${ext}`;
    if (fs.existsSync(path.join(OUT_DIR, `${regionId}-${i + 1}.${ext}`))) {
      const escUrl = gUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      out = out.replace(new RegExp(`"${escUrl}"`, "g"), `"${local}"`);
    }
  });
}

// Prepend a comment noting the local-swap.
const note = "// LOCAL-IMAGES: cover + gallery photos are served from /public/region-images.\n// Re-run scripts/download-region-images.mjs to refresh them.\n\n";
if (!out.startsWith("// LOCAL-IMAGES")) {
  out = note + out;
}

fs.writeFileSync(SRC, out);
console.log(`Rewrote ${SRC} to use local image paths.`);
