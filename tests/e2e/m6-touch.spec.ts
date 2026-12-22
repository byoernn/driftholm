/**
 * M6 Stufe 1 – Touch (docs/specs/M6-klang-einstellungen.md 21.2 TT1, TT3; E1, E2/Z6, E11, R6):
 * 640×360, 844×390, Pixel 7 quer (863×360) und 915×412, Pixel 7 hoch (412×839) und 412×915.
 * Menü über den Pause-Knopf, alle Reiter mit Bounding-Box-Prüfung, Tippen auf −/+ und Werte, Inhaltshinweis auf dem
 * Startbildschirm, FPS-Anzeige ohne Überlappung. Screenshots `tests/e2e/screenshots/m6-*` für den Playtest.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, devices, type Page } from '@playwright/test';
import { SHOTS, boot, st, adv, call, log } from './m3-qa-helpers';
import { TABS, checkTabLayout, inside, overlap, type R } from './m6-helpers';

const strip = <T extends object>(d: T) => { const { defaultBrowserType: _d, ...rest } = d as T & { defaultBrowserType?: string }; void _d; return rest; };
const land = strip(devices['Pixel 7 landscape'] ?? { ...devices['Pixel 7'], viewport: { width: 863, height: 360 } });
const port = strip(devices['Pixel 7']);

async function tapEl(page: Page, sel: string) {
  const b = (await page.locator(sel).first().boundingBox())!;
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await adv(page, 2);
}
const box = async (page: Page, sel: string): Promise<R | null> => {
  const l = page.locator(sel).first();
  if (!(await l.count()) || !(await l.isVisible())) return null;
  const b = (await l.boundingBox())!;
  return { x: b.x, y: b.y, w: b.width, h: b.height };
};

async function run(page: Page, label: string) {
  const errors = await boot(page);
  await expect(page.locator('#touch')).toHaveClass(/active/);
  const vw = page.viewportSize()!;
  const view: R = { x: 0, y: 0, w: vw.width, h: vw.height };
  // Pause-Knopf → Pause-Liste mit Inhaltshinweis (R6)
  await tapEl(page, '.tbtn-pause');
  expect((await st(page)).paused).toBe(true);
  const note = (await box(page, '#content-note'))!;
  expect(note, `${label}: Inhaltshinweis sichtbar`).not.toBeNull();
  expect(inside(note, view), `${label}: Inhaltshinweis im Bild`).toBe(true);
  for (const sel of ['#start h1', '#start-go', '#opt-settings', '#start .small.mob', '#start .rotate']) {
    const b = await box(page, sel);
    if (b) expect(overlap(note, b), `${label}: Hinweis überlappt ${sel}`).toBe(false);
  }
  const btn = (await box(page, '#opt-settings'))!;
  expect(inside(btn, view)).toBe(true);
  expect(Math.min(btn.w, btn.h)).toBeGreaterThanOrEqual(40);
  await page.screenshot({ path: `${SHOTS}/m6-start-${label}.png` });
  // E1 Touch: „Einstellungen“ antippen
  await tapEl(page, '#opt-settings');
  expect((await st(page)).settingsMenu).toMatchObject({ open: true, tab: 'sound' });
  // Tippen auf + / − und auf einen Wert
  await tapEl(page, '#settings .st-row[data-id="audio.music"] .st-plus');
  expect((await st(page)).settings.audio.music).toBe(75);
  await tapEl(page, '#settings .st-row[data-id="audio.music"] .st-minus');
  await tapEl(page, '#settings .st-row[data-id="audio.music"] .st-minus');
  expect((await st(page)).settings.audio.music).toBe(65);
  await tapEl(page, '#settings .st-tab[data-tab="comfort"]');
  expect((await st(page)).settingsMenu.tab).toBe('comfort');
  await call(page, 'settingsFocusRow', 4);
  await tapEl(page, '#settings .st-row[data-id="comfort.showFps"] .st-choice');
  expect((await st(page)).settings.comfort.showFps).toBe(true);
  // Z6 alle Reiter
  let min = Infinity;
  for (const t of TABS) {
    min = Math.min(min, await checkTabLayout(page, t, label));
    await call(page, 'settingsFocusRow', 0);
    await page.evaluate(() => { const r = document.querySelector('#settings .st-rows'); if (r) r.scrollTop = 0; });
    await page.screenshot({ path: `${SHOTS}/m6-${t}-${label}.png` });
  }
  log(`Z6 ${label}: kleinstes Steuerelement (px)`, Math.round(min));
  expect(min).toBeGreaterThanOrEqual(44);
  // Zurück → Pause-Liste → Weiter; FPS-Anzeige ohne Überlappung (E11)
  await tapEl(page, '#settings .st-back');
  expect((await st(page)).settingsMenu.open).toBe(false);
  await tapEl(page, '#start-go');
  expect((await st(page)).paused).toBe(false);
  await adv(page, 30);
  const fps = (await box(page, '#fps'))!;
  expect(fps, `${label}: FPS sichtbar`).not.toBeNull();
  expect(inside(fps, view)).toBe(true);
  for (const sel of ['.time-switch', '#drive', '#score-box', '.tbtn-pause', '#energy', '#heart-medal', '#prio']) {
    const b = await box(page, sel);
    if (b) expect(overlap(fps, b), `${label}: FPS überlappt ${sel} ${JSON.stringify([fps, b])}`).toBe(false);
  }
  await page.screenshot({ path: `${SHOTS}/m6-fps-${label}.png` });
  expect(errors).toEqual([]);
}

test.describe('M6 Stufe 1 – Touch quer', () => {
  test.use(land);
  for (const vp of [{ width: 640, height: 360 }, { width: 844, height: 390 }, null, { width: 915, height: 412 }] as const) {
    const label = vp ? `${vp.width}x${vp.height}` : 'pixel7-quer';
    test(`TT1/TT3 ${label}: Pause-Knopf → Einstellungen, alle Reiter, Maße, Inhaltshinweis, FPS (Z6, R6, E11)`, async ({ page }) => {
      test.setTimeout(180_000);
      if (vp) await page.setViewportSize(vp);
      await run(page, label);
    });
  }
});

test.describe('M6 Stufe 1 – Touch hoch', () => {
  test.use(port);
  for (const vp of [null, { width: 412, height: 915 }] as const) {
    const label = vp ? `${vp.width}x${vp.height}` : 'pixel7-hoch';
    test(`TT1/TT3 ${label}: Pause-Knopf → Einstellungen, alle Reiter, Maße, Inhaltshinweis, FPS (Z6, R6, E11)`, async ({ page }) => {
      test.setTimeout(180_000);
      if (vp) await page.setViewportSize(vp);
      await run(page, label);
    });
  }
});
