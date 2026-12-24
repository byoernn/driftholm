import base from '../../playwright.config';
import { defineConfig } from '@playwright/test';
/** Nur für Messskripte unter tests/measure (nicht Teil von npm run test:e2e). */
export default defineConfig({ ...base, testDir: '.', workers: 1 });
