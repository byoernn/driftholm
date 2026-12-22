import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';

const localChromium = '/opt/pw-browsers/chromium';
// PW_PORT: eigener Port, damit parallele Arbeitsbäume sich nicht den Vorschau-Server teilen
const port = Number(process.env.PW_PORT ?? 4173);
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: process.env.CI ? 240_000 : 90_000,
  workers: process.env.CI ? 1 : undefined,
  retries: process.env.CI ? 1 : 0,
  // CI: Zeile je Test (Name, Dauer, Ergebnis) statt Punkte – auch ein abgebrochener Lauf zeigt, wo er stand
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    viewport: { width: 1280, height: 720 },
    launchOptions: {
      ...(existsSync(localChromium) ? { executablePath: localChromium } : {}),
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    },
  },
  webServer: { command: `npm run build && npm run preview -- --port ${port} --strictPort`, port, reuseExistingServer: !process.env.CI, timeout: 120_000 },
});
