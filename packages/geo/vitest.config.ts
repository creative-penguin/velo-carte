import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    coverage: {
      // istanbul, not v8: v8's source-map remapping misattributes an uncovered "line 1" to
      // every file regardless of content (even a doc-comment-only first line), which makes a
      // 100% threshold impossible to satisfy honestly. istanbul's AST-based instrumentation
      // doesn't have that artifact.
      provider: 'istanbul',
      reporter: ['text', 'lcov'],
      thresholds: {
        lines: 100,
        statements: 100,
        functions: 100,
        branches: 100,
      },
    },
  },
});
