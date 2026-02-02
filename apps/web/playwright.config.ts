import { defineConfig, devices } from '@playwright/test';

const webUrl = process.env.PLAYWRIGHT_WEB_URL || 'http://127.0.0.1:3233';
const shouldStartWebServer = process.env.PLAYWRIGHT_START_SERVER === '1';

export default defineConfig({
  testDir: './e2e/tests',
  testMatch: '**/*.spec.ts',
  // Avoid permission issues in repo-root test-results.
  outputDir: process.env.PLAYWRIGHT_OUTPUT_DIR || '/tmp/playwright-test-results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  // Best practice: HTML report for CI/local, with auto-open only on failure locally
  reporter: process.env.CI
    ? [['list'], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'on-failure', port: 24282 }]],
  use: {
    baseURL: webUrl,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    // Wait for network to be idle before considering actions complete
    actionTimeout: 10000,
    navigationTimeout: 30000,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: shouldStartWebServer
    ? {
      command: 'pnpm exec next dev -p 3233 -H 127.0.0.1',
      url: webUrl,
      // Always try to reuse if already running (prevents .next/dev lock conflicts).
      // If nothing is running, Playwright will start it.
      reuseExistingServer: true,
      timeout: 120 * 1000,
    }
    : undefined,
});
