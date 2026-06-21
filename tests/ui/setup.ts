import "@testing-library/jest-dom";
// Polyfill matchMedia (jsdom doesn't have it)
Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }),
});

// Polyfill ResizeObserver (jsdom doesn't have it; recharts/radix use it)
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

// Polyfill scrollTo (jsdom doesn't implement it; some radix primitives call it)
if (!globalThis.scrollTo) {
  globalThis.scrollTo = (() => {}) as typeof globalThis.scrollTo;
}

// Polyfill Element.scrollIntoView (cmdk calls this when its items mount;
// jsdom doesn't implement it by default).
if (typeof Element !== "undefined" && !Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = function scrollIntoView() {};
}

// Polyfill Element.hasPointerCapture (radix calls this).
if (typeof Element !== "undefined" && !Element.prototype.hasPointerCapture) {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
}
