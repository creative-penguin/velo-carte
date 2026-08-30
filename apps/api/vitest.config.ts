import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Nest's DI reads constructor parameter types from `emitDecoratorMetadata` output; Vite's
  // default esbuild transform doesn't produce it, so tests swap in SWC (see .swcrc) just
  // like NestJS's own Vitest examples do.
  plugins: [swc.vite()],
  test: {
    environment: 'node',
    setupFiles: ['./test/setup.ts'],
    include: ['src/**/*.test.ts'],
    exclude: ['src/**/*.integration.test.ts', 'node_modules/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
    },
  },
});
