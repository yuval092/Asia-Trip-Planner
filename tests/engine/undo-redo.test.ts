import { describe, it, expect, beforeEach } from "vitest";

// Polyfill localStorage so zustand's persist middleware doesn't spam stderr.
// (In Node there's no localStorage by default; the persist middleware catches
// the error but logs it on every setState.)
const _store: Record<string, string> = {};
if (typeof globalThis.localStorage === "undefined") {
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => (_store.hasOwnProperty(k) ? _store[k] : null),
    setItem: (k: string, v: string) => {
      _store[k] = String(v);
    },
    removeItem: (k: string) => {
      delete _store[k];
    },
    clear: () => {
      for (const k of Object.keys(_store)) delete _store[k];
    },
    key: (i: number) => Object.keys(_store)[i] ?? null,
    get length() {
      return Object.keys(_store).length;
    },
  } as Storage;
}

// Import AFTER the polyfill so zustand's persist picks up localStorage at init.
const { useItineraryStore } = await import("@/stores/itineraryStore");

/** Reset the itinerary store to a clean empty state before every test. */
function resetStore() {
  useItineraryStore.setState({
    tripStartDate: "2027-02-20",
    visits: [],
    history: [[]],
    historyIndex: 0,
    settings: useItineraryStore.getState().settings,
  });
}

describe("useItineraryStore — undo/redo (P0-1 fix)", () => {
  beforeEach(() => {
    resetStore();
  });

  it("Test 1: addVisit(X) then addVisit(Y); undo restores [X], redo restores [X,Y]", () => {
    const store = useItineraryStore.getState();
    store.addVisit("TH-C", 7);
    // After addVisit(X): visits=[X], history=[[], [X]], historyIndex=1
    let state = useItineraryStore.getState();
    expect(state.visits.length).toBe(1);
    expect(state.visits[0].region_id).toBe("TH-C");
    expect(state.history.length).toBe(2); // [] and [X]
    expect(state.historyIndex).toBe(1);

    store.addVisit("TH-N", 7);
    // After addVisit(Y): visits=[X,Y], history=[[], [X], [X,Y]], historyIndex=2
    state = useItineraryStore.getState();
    expect(state.visits.length).toBe(2);
    expect(state.visits[0].region_id).toBe("TH-C");
    expect(state.visits[1].region_id).toBe("TH-N");
    expect(state.history.length).toBe(3);
    expect(state.historyIndex).toBe(2);

    // Undo: should restore to [X] (NOT to [])
    useItineraryStore.getState().undo();
    state = useItineraryStore.getState();
    expect(state.visits.length).toBe(1);
    expect(state.visits[0].region_id).toBe("TH-C");
    expect(state.historyIndex).toBe(1);

    // Redo: should restore to [X,Y]
    useItineraryStore.getState().redo();
    state = useItineraryStore.getState();
    expect(state.visits.length).toBe(2);
    expect(state.visits[0].region_id).toBe("TH-C");
    expect(state.visits[1].region_id).toBe("TH-N");
    expect(state.historyIndex).toBe(2);
  });

  it("Test 2: undo from initial state (historyIndex=0) is a no-op", () => {
    const before = useItineraryStore.getState();
    expect(before.historyIndex).toBe(0);
    expect(before.visits.length).toBe(0);

    useItineraryStore.getState().undo();

    const after = useItineraryStore.getState();
    expect(after.historyIndex).toBe(0);
    expect(after.visits.length).toBe(0);
  });

  it("Test 3: redo at the latest state is a no-op", () => {
    // Add one visit so we have something to redo through
    useItineraryStore.getState().addVisit("TH-C", 7);
    const before = useItineraryStore.getState();
    expect(before.historyIndex).toBe(before.history.length - 1);

    useItineraryStore.getState().redo();

    const after = useItineraryStore.getState();
    expect(after.historyIndex).toBe(before.historyIndex);
    expect(after.visits.length).toBe(before.visits.length);
  });

  it("Test 4: history is capped at 50 entries (add 55 visits → history.length <= 51)", () => {
    for (let i = 0; i < 55; i++) {
      useItineraryStore.getState().addVisit("TH-C", 2);
    }
    const state = useItineraryStore.getState();
    expect(state.visits.length).toBe(55);
    // History should be trimmed to at most 50 entries + current snapshot = 51 max
    expect(state.history.length).toBeLessThanOrEqual(51);
    // historyIndex should always be the last index
    expect(state.historyIndex).toBe(state.history.length - 1);
  });
});
