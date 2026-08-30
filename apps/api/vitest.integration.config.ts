import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

/**
 * Runs the Testcontainers-backed integration tests. Separate from the default `test` script
 * because it needs a Docker socket and takes longer to start (pulling and booting a real
 * Postgres/PostGIS container), which would slow every `pnpm verify` otherwise.
 */
export default defineConfig({
  plugins: [swc.vite()],
  test: {
    environment: 'node',
    setupFiles: ['./test/setup.ts'],
    include: ['src/**/*.integration.test.ts'],
    testTimeout: 180_000,
    hookTimeout: 180_000,
  },
});
