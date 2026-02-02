import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';
import swc from 'unplugin-swc';

export default defineConfig({
  plugins: [
    tsconfigPaths(),
    swc.vite({
      module: { type: 'es6' },
    }),
  ],
  test: {
    globals: true,
    environment: 'node',
    include: ['**/*.spec.ts', '**/*.e2e-spec.ts'],
    setupFiles: ['./vitest.setup.ts'],
    transformMode: {
      ssr: true,
    },
    coverage: {
      provider: 'c8',
      reporter: ['text', 'json', 'html'],
      exclude: ['**/*.dto.ts', '**/*.interface.ts', '**/*.mock.ts'],
    },
  },
  resolve: {
    alias: {
      '@dakdak/database': '/Users/halil/code/habil/dakdak/apps/backend/packages/database/src',
      '@dakdak/shared': '/Users/halil/code/habil/dakdak/apps/backend/packages/shared/src',
    },
  },
});
