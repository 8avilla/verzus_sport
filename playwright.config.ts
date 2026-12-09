import { defineConfig, devices } from '@playwright/test';

const PORT = process.env.TEST_PORT ?? '3091';

export default defineConfig({
  testDir: './e2e',
  // Todos los tests comparten la misma copia de la base: se ejecutan en serie.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  globalSetup: './e2e/global-setup.ts',
  use: {
    baseURL: `http://localhost:${PORT}`,
    storageState: 'e2e/.auth/admin.json',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
    acceptDownloads: true,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  // Levanta la app contra la COPIA de la base (scripts/run-test-server.mjs).
  webServer: {
    command: 'node scripts/run-test-server.mjs dev',
    url: `http://localhost:${PORT}/admin/login`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    stdout: 'ignore',
  },
});
