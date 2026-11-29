import { defineConfig, devices } from '@playwright/test';
import { HOME_URL } from './fixtures.js';

export default defineConfig({
  testDir: './tests',
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: HOME_URL,
    locale: 'es-ES',
    serviceWorkers: 'block',
    trace: 'off',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'node --import tsx serve.ts',
    url: `${HOME_URL}/api/health`,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
  },
});
