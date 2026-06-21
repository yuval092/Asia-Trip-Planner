import { defineConfig } from "vitest/config";
import path from "path";
export default defineConfig({
  test: {
    globals: true,
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
    // Per-file environment is set via `// @vitest-environment jsdom` comments
    // at the top of each tests/ui/*.test.tsx file. Node tests don't need a
    // comment (node is the default).
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
