import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'happy-dom',
    environmentOptions: {
      include: ['**/*.spec.ts', '**/*.spec.tsx', '**/*.test.ts', '**/*.test.tsx'],
      exclude: ['**/e2e/**', '**/*.e2e-spec.ts', '**/node_modules/**'],
    },
    setupFiles: ['./vitest.setup.ts'],
    include: ['**/*.spec.ts', '**/*.spec.tsx', '**/*.test.ts', '**/*.test.tsx'],
    exclude: ['**/e2e/**', '**/*.e2e-spec.ts', '**/node_modules/**'],
    coverage: {
      provider: 'c8',
      reporter: ['text', 'json', 'html', 'lcov'],
      include: ['**/*.tsx', '**/*.ts'],
      exclude: ['node_modules/', 'dist/', '.next/', '**/e2e/**'],
    },
    ssr: {
      noExternal: true,
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
