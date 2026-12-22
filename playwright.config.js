import { defineConfig, devices } from '@playwright/test';

const channel = process.env.BROWSER_PATH ? { launchOptions: { executablePath: process.env.BROWSER_PATH } } : {};

export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: { baseURL: 'http://localhost:4173', contextOptions: { reducedMotion: 'reduce' }, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 1000 }, ...channel } }],
  webServer: { command: 'node server.mjs', url: 'http://localhost:4173', reuseExistingServer: !process.env.CI },
});
