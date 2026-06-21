# Troubleshooting

Common issues, their causes, and fixes. If you encounter something not listed here, check the [Developer Guide](dev-guide.md) or open an issue.

---

## Score not updating

**Symptom:** You change a visit (duration, region, order) or an override (weather cell, festival) but the score panel still shows the old number.

**Cause:** The `scoreStore` recompute is debounced 200 ms, and `dataOverridesStore` snapshots are cached for 500 ms in `getEffectiveDataBundle()`. If the snapshot didn't change (e.g. the override was a no-op or the store wrote the same JSON), the cache returns the previous bundle and the score never sees the new data.

**Fix:**

1. **Trigger a recompute** by editing any value (e.g. bump a duration up and back down). The debounced recompute will fire and read the latest bundle.
2. **Force-invalidate the cache** by calling `invalidateEffectiveData()` from the browser console:
   ```js
   const { invalidateEffectiveData } = await import("/_next/static/chunks/lib_data_effective.js");
   invalidateEffectiveData();
   ```
3. **Reset overrides** if a stale override is masking your edit (see "Data overrides not applying" below).
4. **Check the React DevTools profiler** — if the `ScorePanel` isn't re-rendering on `scoreStore` changes, the store subscription may have been dropped (rare; usually a key/identity issue in a parent component).

---

## Undo not working

**Symptom:** Pressing ⌘Z / Ctrl+Z does nothing, or skips states.

**Cause:** This was a critical bug in v3 (P0-1: `pushHistory` was snapshotting the *next* state instead of the *previous* one). It was fixed in v4 by snapshotting `prevVisits` *before* mutating.

**Fix:**

1. **Confirm you're on v4.0+** — check the footer or `package.json` version. The fix landed in v4.0.
2. **Verify the history invariant** in the browser console:
   ```js
   const { useItineraryStore } = await import("/_next/static/chunks/stores_itineraryStore.js");
   const s = useItineraryStore.getState();
   console.log("history length:", s.history.length, "future length:", s.future?.length ?? 0);
   ```
   History should grow by 1 per mutating action and never contain `undefined` entries.
3. **If history is corrupted**, call `useItineraryStore.getState().resetItinerary()` to clear it (you'll lose the undo stack but regain a working state).

---

## Map not rendering

**Symptom:** The Map view is blank, grey, or shows a "Map failed to load" error.

**Cause:** Leaflet's CSS isn't loaded, the tile provider is unreachable, or a JS error broke the map mount lifecycle.

**Fix:**

1. **Check the network tab** for the Leaflet CSS (`leaflet.css`). It's loaded via `<link>` in `src/app/layout.tsx`. If it 404s, run `bun install` to restore `node_modules/leaflet`.
2. **Check the browser console** for JS errors. The most common is `L is not defined` — meaning the Leaflet script tag failed. Reinstall dependencies.
3. **Try a different tile layer** — the top-right layer switcher offers light, dark, terrain, satellite, streets. If only one provider is down, switching usually fixes it.
4. **Check your network/CORS** — some tile providers (e.g. the satellite layer) are slow on mobile networks. The light/dark CartoDB layers are the most reliable.
5. **Hard-refresh** (Cmd+Shift+R) to bypass any cached broken bundle.

---

## Optimizer hangs

**Symptom:** Clicking "Run" in the Optimize view shows the progress bar but it never completes, or the UI freezes.

**Cause:** Long SA/GA runs on large itineraries can take minutes. In v4 the optimizer runs in a Web Worker to keep the UI responsive, but a worker crash or an over-large iteration count can still hang it.

**Fix:**

1. **Reduce iterations** — open the "Advanced parameters" panel in the Optimize view and drop SA `iterations` to 5,000 or GA `generations` to 200.
2. **Try the Greedy algorithm** — it's synchronous, fast, and never hangs. Use it as a baseline before running SA/GA.
3. **Check the console for worker errors** — if the worker crashed, you'll see a `Worker error: …` message. Reload the page to restart the worker pool.
4. **Reduce itinerary size** — optimizers are O(n²) in neighborhood size. If you have > 15 visits, consider splitting the trip.
5. **Disable expensive operations** — in the Advanced panel, untick `insert_acclim` and `replace` (the two slowest neighborhood operations).

---

## Data overrides not applying

**Symptom:** You edited a weather cell, region field, or added a festival, but the score or the data editor view still shows the old value.

**Cause:** The `getEffectiveDataBundle()` 500 ms cache may be serving stale data, or the override write didn't trigger the store subscription.

**Fix:**

1. **Trigger a recompute** by editing any visit field (this forces `scoreStore.recompute`, which re-reads the bundle).
2. **Force-invalidate the cache**:
   ```js
   const { invalidateEffectiveData } = await import("/_next/static/chunks/lib_data_effective.js");
   invalidateEffectiveData();
   ```
3. **Reset overrides** — in each data editor, the **Reset** button (top-right) clears all overrides for that source. Use this if a stale override is masking your edit.
4. **Check the localStorage key** — overrides live in `localStorage["abp-data-overrides-v3"]`. If it's empty or `null`, your overrides aren't persisting. Clear it manually (`localStorage.removeItem("abp-data-overrides-v3")`) and re-apply.
5. **Verify the merge** — open the data editor for the source; modified rows are highlighted in amber. If your edited row isn't highlighted, the override wasn't written (check the console for store errors).

---

## Other common issues

### "Add to itinerary" button does nothing

The visit was added but the timeline didn't scroll to it. Check the Itinerary view (keyboard shortcut `2`) — the visit is there. If it really isn't, check the console for an `itineraryStore.addVisit` error.

### Share link doesn't load

Share links expire after 90 days. If the link is older, ask the trip owner to regenerate it. If the link is fresh, check that `?share=XXXXXXXX` is present in the URL — some chat apps strip query params on click.

### iCal export opens as text

Some browsers don't recognize the `.ics` extension and try to display it as text. Right-click → "Save link as…" and rename to `itinerary.ics`. Or use a calendar app's "Import from URL" feature with the share link.

### Dark mode flashes white on reload

This is a known FOUC (flash of unstyled content) issue with `next-themes`. It's cosmetic and doesn't affect functionality. The fix is to add a `<script>` blocking tag in `layout.tsx` that reads the theme from localStorage before paint — see the [next-themes docs](https://github.com/pacocoursey/next-themes#with-app).

---

If none of the above helps, gather:

1. Browser + version
2. Console errors (copy-paste the full stack)
3. Steps to reproduce
4. `localStorage` dump (`JSON.stringify({ ov: localStorage["abp-data-overrides-v3"], it: localStorage["abp-itinerary-v3"] })`)

…and open an issue.
