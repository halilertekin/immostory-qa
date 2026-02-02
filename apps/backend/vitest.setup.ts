import { vi } from 'vitest';
import 'reflect-metadata';

// Setup Vitest globals for Jest compatibility
// Map all common Jest methods to Vitest equivalents
global.jest = {
  fn: vi.fn,
  mock: vi.fn,
  clearAllMocks: vi.clearAllMocks,
  resetAllMocks: vi.resetAllMocks,
  restoreAllMocks: vi.restoreAllMocks,
};

// Make sure TypeScript recognizes these globals
declare global {
  const jest: typeof vi & {
    clearAllMocks: () => void;
    resetAllMocks: () => void;
    restoreAllMocks: () => void;
  };
  const jestFn: typeof vi.fn;
}
