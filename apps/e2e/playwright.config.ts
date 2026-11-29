import { defineConfig, devices } from '@playwright/test';
import { HOME_URL } from './fixtures.js';

export default defineConfig({
  testDir: './tests',
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    locale: 'es-ES',
    serviceWorkers: 'block',
    trace: 'off',
  },
  projects: [
    {
      name: 'desktop',
      grepInvert: /@worker/,
      use: { ...devices['Desktop Chrome'], baseURL: HOME_URL },
    },
    { name: 'mobile', grepInvert: /@worker/, use: { ...devices['Pixel 7'], baseURL: HOME_URL } },
    {
      name: 'worker-desktop',
      grepInvert: /@home/,
      use: { ...devices['Desktop Chrome'], baseURL: process.env.METRACK_E2E_WORKER_URL },
    },
    {
      name: 'worker-mobile',
      grepInvert: /@home/,
      use: { ...devices['Pixel 7'], baseURL: process.env.METRACK_E2E_WORKER_URL },
    },
  ],
  webServer: [
    {
      name: 'Home',
      command: 'exec node --import tsx serve.ts',
      url: `${HOME_URL}/api/health`,
      gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
    },
    {
      name: 'Worker',
      command: 'exec node --import tsx serveWorker.ts',
      wait: { stdout: /Worker ready at (?<METRACK_E2E_WORKER_URL>http:\/\/127\.0\.0\.1:\d+)/ },
      stdout: 'pipe',
      gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
    },
  ],
});
