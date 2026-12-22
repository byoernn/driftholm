/**
 * M5 – Reisen, Etappe 2: Touch-Abnahme TT4 (docs/specs/M5-reisen.md 18.3; R50/R51) auf 640×360 und Pixel 7 quer – Kontextknopf
 * „Handeln“, Tausch-Tafel (Zeilen ≥ 48 px, keine Überlappung mit ✕ und Kontextknopf, Gürtel ausgeblendet), Wrack-Rückfrage im
 * Herzstein-Menü; Screenshots der drei Ereignisse `tests/e2e/screenshots/m5-ereignis-*`.
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { SHOTS, type S, boot, st, adv, advQ, call, advUntil, log, finishWave } from './m3-qa-helpers';

const phoneDev = devices['Pixel 7 landscape'] ?? { ...devices['Pixel 7'], viewport: { width: 863, height: 360 } };
const { defaultBrowserType: _dbt, ...phone } = phoneDev as typeof phoneDev & { defaultBrowserType?: string };
void _dbt;
const A = TUNING.travel.ambush;

async function tapAt(page: Page, x: number, y: number) {
  await page.touchscreen.tap(x, y);
  await adv(page, 2);
}
async function tapEl(page: Page, sel: string, nth = 0) {
  const b = (await page.locator(sel).nth(nth).boundingBox())!;
  await tapAt(page, b.x + b.width / 2, b.y + b.height / 2);
}
type R = { x: number; y: number; width: number; height: number };
const overlap = (a: R, b: R) => a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5;
async function rect(page: Page, sel: string): Promise<R | null> {
  return page.locator(sel).first().evaluate((el) => {
    for (let p: HTMLElement | null = el as HTMLElement; p; p = p.parentElement) { const c = getComputedStyle(p); if (c.display === 'none' || c.visibility === 'hidden' || c.opacity === '0') return null; }
    const b = el.getBoundingClientRect();
    return b.width > 0 && b.height > 0 ? { x: b.x, y: b.y, width: b.width, height: b.height } : null;
  });
}
async function rows(page: Page): Promise<R[]> {
  return page.locator('#bmenu .bm-row').evaluateAll((els) => els.map((e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; }));
}
/** Mission 1 gewonnen, „Weiter bauen“, Speicher voll, Figur auf der Heimatinsel */
async function wonFree(page: Page) {
  await call(page, 'startWave', 5, { skipWarning: true });
  await adv(page, 2);
  await finishWave(page);
  await adv(page, 2);
  await tapEl(page, '#panel .pn-btn', 1);
  await call(page, 'teleport', 0, 4, 5);
  await adv(page, 30);
  await call(page, 'setEnergy', (await st(page)).energy.capacity);
}
async function toEvent(page: Page, to: string, kind?: string) {
  expect(await call(page, 'travelTo', to, kind ? { event: kind } : {})).toBe('');
  await call(page, 'advanceTrip', 10000);
  expect(await advUntil(page, "s.voyage.trip && s.voyage.trip.status === 'event' && s.voyage.trip.event.phase === 'active'", 60 * 40, 10)).toBeGreaterThanOrEqual(0);
}
/** Figur an die Kante Richtung (x, z) stellen, Blick dorthin */
async function lookOut(page: Page, x: number, z: number, inset: number) {
  const d = Math.hypot(x, z), ux = x / d, uz = z / d;
  const px = ux * inset, pz = uz * inset;
  await call(page, 'teleport', px, 6, pz);
  await adv(page, 40);
  await call(page, 'setCameraYaw', Math.atan2(-ux, -uz));
  await adv(page, 30);
}

test.describe('M5 Reisen – Etappe 2 (Touch)', () => {
  test.use(phone);
  for (const vp of [{ width: 640, height: 360 }, null] as const) {
    const label = vp ? `${vp.width}x${vp.height}` : 'pixel7';
    const shot = vp ? '640' : 'pixel7';
    test(`TT4 ${label}: Händler (Kontextknopf, Tafel, Gürtel aus), Wrack-Rückfrage, Hinterhalt – Screenshots (R50, R51)`, async ({ page }) => {
      test.setTimeout(240_000);
      if (vp) await page.setViewportSize(vp);
      const errors = await boot(page);
      await expect(page.locator('#touch')).toHaveClass(/active/);
      await wonFree(page);
      const vw = page.viewportSize()!.width, vh = page.viewportSize()!.height;

      // ----- Wrack (A–B, erstes) -----
      await toEvent(page, 'B');
      let s = await st(page);
      await lookOut(page, s.wreck.x, s.wreck.z, Math.hypot(s.wreck.x, s.wreck.z) - TUNING.travel.wreck.edgeGap - TUNING.travel.wreck.radius - 4);
      await page.screenshot({ path: `${SHOTS}/m5-ereignis-wrack-${shot}.png` });
      // Rückfrage: Bergegut draußen → Medaillon → Weiterfahren → Tafel-Zeilen Frage/Zurück ≥ 48 px
      await call(page, 'teleport', 0, 4, 2.9);
      await adv(page, 60);
      await tapEl(page, '#heart-medal');
      s = await st(page);
      expect(s.buildingMenu.rows).toEqual(['repair', 'workbench', 'continue', 'map', 'close']);
      await tapEl(page, '#bmenu .bm-row', 2);
      s = await st(page);
      expect(s.buildingMenu.rows).toEqual(['confirmGo', 'back']);
      await adv(page, 30);
      await page.screenshot({ path: `${SHOTS}/m5-ereignis-wrack-rueckfrage-${shot}.png` });
      for (const r of await rows(page)) expect(r.height).toBeGreaterThanOrEqual(48);
      await expect(page.locator('#bmenu .bm-row').first()).toContainText('Trotzdem weiterfahren');
      await tapEl(page, '#bmenu .bm-row', 0);
      s = await st(page);
      expect(s.voyage.trip.status).toBe('sailing');
      expect(s.buildingMenu.open ?? false).toBe(false);
      await call(page, 'advanceTrip', 10000);
      await advUntil(page, '!s.voyage.trip', 60 * 40, 10);

      // ----- Händler (B–C mit erzwungenem Händler) -----
      await call(page, 'giveRelic', 'windmill', 'crystal', 2);
      await call(page, 'teleport', 0, 4, 5);
      await adv(page, 20);
      await toEvent(page, 'C', 'trader');
      s = await st(page);
      const pl = s.trader.plank;
      // Kontextknopf nur am Planken-Ende
      await call(page, 'teleport', 0, 4, 5);
      await adv(page, 30);
      expect(await rect(page, '#touch .tbtn-interact')).toBeNull();
      await call(page, 'teleport', pl.x * 0.93, pl.y + 1.2, pl.z * 0.93);
      await adv(page, 60);
      await call(page, 'setCameraYaw', Math.atan2(-pl.x, -pl.z));
      await adv(page, 30);
      await expect(page.locator('#touch .tbtn-interact')).toHaveText('Handeln');
      const ctx = (await rect(page, '#touch .tbtn-interact'))!;
      expect(ctx).not.toBeNull();
      await page.screenshot({ path: `${SHOTS}/m5-ereignis-haendler-${shot}.png` });
      await tapEl(page, '#touch .tbtn-interact');
      await adv(page, 30);
      s = await st(page);
      expect(s.trader.open).toBe(true);
      await expect(page.locator('#belt')).toHaveClass(/hidden/);
      const rr = await rows(page);
      log(`TT4 ${label} Tafel`, { rows: s.trader.rows.map((r: S) => r.label), h: rr.map((r) => Math.round(r.height)) });
      for (const r of rr) {
        expect(r.height).toBeGreaterThanOrEqual(48);
        expect(r.x).toBeGreaterThanOrEqual(-0.5);
        expect(r.y + r.height).toBeLessThanOrEqual(vh + 0.5);
        expect(r.x + r.width).toBeLessThanOrEqual(vw + 0.5);
      }
      const cancel = await rect(page, '#touch .tbtn-cancel');
      const ctx2 = await rect(page, '#touch .tbtn-interact');
      for (const r of rr) {
        if (cancel) expect(overlap(r, cancel)).toBe(false);
        if (ctx2) expect(overlap(r, ctx2)).toBe(false);
      }
      await page.screenshot({ path: `${SHOTS}/m5-ereignis-haendler-tafel-${shot}.png` });
      // „Leb wohl – weiterfahren“ antippen
      const ci = s.trader.rows.findIndex((r: S) => r.kind === 'continue');
      await tapEl(page, '#bmenu .bm-row', ci);
      s = await st(page);
      expect(s.voyage.trip.status).toBe('sailing');
      await call(page, 'advanceTrip', 10000);
      await advUntil(page, '!s.voyage.trip', 60 * 40, 10);

      // ----- Hinterhalt (C–D erzwungen): Vorwarnung sichtbar, auch bei offener Karte (L1) -----
      await call(page, 'teleport', 0, 4, 5);
      await adv(page, 20);
      expect(await call(page, 'travelTo', 'D', { event: 'ambush' })).toBe('');
      await call(page, 'advanceTrip', 10000);
      expect(await call(page, 'mapOpen')).toBe(true);
      expect(await advUntil(page, 's.mission.side', 60 * 60, 5)).toBeGreaterThanOrEqual(0);
      await adv(page, 15);
      s = await st(page);
      expect(s.hud.mapAlert).toMatch(/^Hinterhalt! · Vorrang: /);
      await expect(page.locator('#skymap .sm-alert')).toBeVisible();
      // L1: kein Toast über dem Kartenrand
      expect(s.hud.toast).toBe('');
      await page.screenshot({ path: `${SHOTS}/m5-ereignis-hinterhalt-karte-${shot}.png` });
      await call(page, 'mapClose');
      await adv(page, 5);
      await advQ(page, A.warningTime * 60 + 60);
      await adv(page, 30);
      s = await st(page);
      expect(s.mission.phase).toBe('attack');
      await advQ(page, 8 * 60);
      await adv(page, 5);
      s = await st(page);
      const en = s.enemies[0];
      if (en) { await call(page, 'setCameraYaw', Math.atan2(-en.x, -en.z)); await adv(page, 20); }
      await page.screenshot({ path: `${SHOTS}/m5-ereignis-hinterhalt-${shot}.png` });
      expect(errors).toEqual([]);
    });
  }
});
