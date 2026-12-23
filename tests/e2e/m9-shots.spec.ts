/**
 * M9 Stufe 1 – Aufnahmen und Pixel-7-Messung (nur lokal mit M9_SHOTS=<Verzeichnis>; sonst übersprungen).
 * Totale am Glutriff (J, Ruhe), Riffsäule mit Gleiter, Kapitel-Tafel, Karte Blatt 3 – je Desktop und Pixel 7 quer, ?art=neu und alt.
 * Messung: artInfo().tris, renderInfo() (Draw-Calls/Dreiecke) in der Totale J und zum Vergleich in der Sturmgürtel-Totale (H).
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { type S, adv, advUntil, boot, call, launch, log, st } from './m3-qa-helpers';
import { riffColumn } from './m9-helpers';

const ENV = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const DIR = ENV.M9_SHOTS && !ENV.CI ? ENV.M9_SHOTS : '';
const strip = <T extends object>(d: T) => { const { defaultBrowserType: _d, ...rest } = d as T & { defaultBrowserType?: string }; void _d; return rest; };

/** wie M8 prepare: sechs Gebäude, zwei Gegner (Messwerte vergleichbar mit M8 r9) */
async function prepare(page: Page) {
  for (const [s, t, v] of [[2, 'windmill', 'crystal'], [3, 'pylon', 'glut'], [4, 'generator', 'crystal'], [5, 'hailTower', 'crystal'], [6, 'vault', 'glut'], [7, 'turret', 'glut']] as const) {
    await call(page, 'build', s, t, v, { instant: true, free: true });
  }
  await call(page, 'togglePylon', 3).catch(() => null);
  await call(page, 'spawnEnemy', 'swarmer', { x: 11, y: 9, z: -30 });
  await call(page, 'spawnEnemy', 'bomber', { x: 15, y: 12, z: -38, yaw: 2.4 });
}

async function measure(page: Page, tag: string) {
  await adv(page, 3);
  const r = await call(page, 'renderInfo');
  const a = await call(page, 'artInfo');
  log(`M9 Messung ${tag}`, { calls: r.calls, triangles: r.triangles, artTris: a.tris ?? null });
  return r;
}

for (const [device, use] of [['desktop', {}], ['pixel7', strip(devices['Pixel 7 landscape'] ?? devices['Pixel 7'])]] as const) {
  for (const art of ['neu', 'alt'] as const) {
    test.describe(`M9 Aufnahmen ${device} ${art}`, () => {
      test.use({ ...(use as object), deviceScaleFactor: 1 });
      test(`Aufnahmen ${device} ${art}`, async ({ page }) => {
        test.skip(!DIR, 'nur mit M9_SHOTS=<Verzeichnis>');
        test.setTimeout(300_000);
        const shot = (n: string) => page.screenshot({ path: `${DIR}/${n}-${device}-${art}.png` });
        const errors = await boot(page, `?test&webgl&art=${art}`);
        await prepare(page);
        // Sturmgürtel-Totale (H) als Vergleich
        expect(await call(page, 'winMission', 'm4')).toBe(true);
        expect(await call(page, 'travelTo', 'H', { instant: true })).toBe('');
        await adv(page, 300);
        const TOT = [46, 26, -40, -30, -2, 28];
        await call(page, 'photoCam', ...TOT);
        const rh = await measure(page, `${device} ${art} Totale H (Sturm)`);
        // Kapitel 2 frei, Karte Blatt 3
        expect(await call(page, 'winMission', 'm5')).toBe(true);
        await call(page, 'photoCam');
        expect(await call(page, 'openMap')).toBe(true);
        await call(page, 'mapSheet', 'ember');
        await call(page, 'mapTap', 'I');
        await adv(page, 20);
        await page.waitForTimeout(300);
        await shot('karte-blatt3');
        // Abfahrt H → I: Kapitel-Tafel
        expect(await call(page, 'mapConfirm')).toBe('');
        await advUntil(page, 's.ember.chapter.open', 30);
        await adv(page, 60);
        await page.waitForTimeout(300);
        await shot('kapitel-tafel');
        await adv(page, 240);
        log('Tafel nach 5 s', (await st(page)).ember.chapter);
        // Totale am Wegpunkt J (Ruhe, Stufe 1): Heimat + Ankerinsel + Säulen
        expect(await call(page, 'travelTo', 'I', { instant: true })).toBe('');
        expect(await call(page, 'travelTo', 'J', { instant: true })).toBe('');
        await adv(page, 300);
        let s: S = await st(page);
        log('Tafel an J', s.ember.chapter);
        expect(s.ember.level).toBe(1);
        await call(page, 'photoCam', ...TOT);
        const rj = await measure(page, `${device} ${art} Totale J (Glut)`);
        log(`M9 Zuwachs ${device} ${art} Glut − Sturm`, { calls: rj.calls - rh.calls, triangles: rj.triangles - rh.triangles });
        await page.waitForTimeout(300);
        await shot('totale');
        // Riffsäule mit Gleiter (Verfolgerkamera)
        await call(page, 'photoCam');
        s = await st(page);
        const col = riffColumn(s);
        await launch(page);
        await call(page, 'gliderPose', { x: col.x + 9, z: col.z + 20, y: col.bottom + 160, yaw: 0, pitch: 0, bank: 0, speed: 16, targetSpeed: 16 });
        await adv(page, 50);
        await page.waitForTimeout(300);
        await shot('saeule-gleiter');
        // Säule von außen mit Gleiter darin
        s = await st(page);
        await call(page, 'photoCam', s.glider.x + 34, s.glider.y + 6, s.glider.z + 30, col.x, s.glider.y - 8, col.z);
        await adv(page, 2);
        await page.waitForTimeout(300);
        await shot('saeule-aussen');
        await call(page, 'photoCam');
        expect(errors).toEqual([]);
      });
    });
  }
}
