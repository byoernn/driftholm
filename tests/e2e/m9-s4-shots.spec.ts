/**
 * M9 Stufe 4a – Aufnahmen (nur lokal mit M9_SHOTS=<Verzeichnis>; sonst übersprungen): Krampen-Traube im Anflug, Krampe festgekrallt
 * (nah, mit Funkenkette), Figur beim Lösen (Halte-Ring), Passage L–M (Aschestrom, Wellenzeile), fester Händler am Glimmhang (Floß und
 * Tafel) – je Desktop und Pixel 7 quer, ?art=neu und alt. Messung: renderInfo() mit drei festgekrallten Krampen.
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { type S, adv, advUntil, boot, call, log, press, release, st } from './m3-qa-helpers';

const ENV = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const DIR = ENV.M9_SHOTS && !ENV.CI ? ENV.M9_SHOTS : '';
const strip = <T extends object>(d: T) => { const { defaultBrowserType: _d, ...rest } = d as T & { defaultBrowserType?: string }; void _d; return rest; };
const K = TUNING.enemies.clamp;

async function generatorSocket(page: Page) {
  const socks: S[] = await call(page, 'sockets');
  let g = socks.findIndex((q) => q.state === 'ready' && q.type === 'generator');
  if (g < 0) { g = socks.findIndex((q) => q.state === 'empty'); await call(page, 'build', g, 'generator', 'crystal', { instant: true, free: true }); await adv(page, 2); }
  return g;
}

for (const [device, use] of [['desktop', {}], ['pixel7', strip(devices['Pixel 7 landscape'] ?? devices['Pixel 7'])]] as const) {
  for (const art of ['neu', 'alt'] as const) {
    test.describe(`M9 Stufe 4a Aufnahmen ${device} ${art}`, () => {
      test.use({ ...(use as object), deviceScaleFactor: 1 });
      test(`Aufnahmen ${device} ${art}`, async ({ page }) => {
        test.skip(!DIR, 'nur mit M9_SHOTS=<Verzeichnis>');
        test.setTimeout(400_000);
        const shot = async (n: string) => { await page.waitForTimeout(300); await page.screenshot({ path: `${DIR}/${n}-${device}-${art}.png` }); };
        const errors = await boot(page, `?test&webgl&art=${art}`);
        expect(await call(page, 'revealAll')).toBe(true);
        expect(await call(page, 'winMission', 'm4')).toBe(true);
        expect(await call(page, 'travelTo', 'H', { instant: true })).toBe('');
        expect(await call(page, 'winMission', 'm6')).toBe(true);
        await adv(page, 2);
        // fester Händler am Glimmhang
        expect(await call(page, 'travelTo', 'K', { instant: true })).toBe('');
        await adv(page, 60);
        await call(page, 'giveRelic', 'generator', 'glut', 1);
        let s: S = await st(page);
        const pl = s.station.plank;
        // Lead 4a: Floß aus größerem Abstand (Totale über die Kante: Floß, Ballon und Inselrand)
        const rl = Math.hypot(pl.x, pl.z), rx = pl.x / rl, rz = pl.z / rl;
        await call(page, 'photoCam', pl.x - rx * 26 - rz * 14, pl.y + 9, pl.z - rz * 26 + rx * 14, pl.x + rx * 6, pl.y + 3, pl.z + rz * 6);
        await adv(page, 30);
        await shot('haendler-floss');
        await call(page, 'photoCam');
        await call(page, 'teleport', pl.x * 0.9, pl.y + 1.2, pl.z * 0.9);
        await call(page, 'setCameraYaw', Math.atan2(-pl.x, -pl.z));
        await adv(page, 60);
        await press(page, 'KeyE'); await adv(page, 1); await release(page, 'KeyE'); await adv(page, 10);
        await shot('haendler-tafel');
        await press(page, 'Escape'); await adv(page, 1); await release(page, 'Escape'); await adv(page, 10);
        // Mission 8: Passage L→M
        expect(await call(page, 'travelTo', 'L', { instant: true })).toBe('');
        expect(await call(page, 'winMission', 'm7')).toBe(true);
        await adv(page, 10);
        expect(await call(page, 'travelTo', 'M')).toBe('');
        await advUntil(page, "s.mission.phase === 'attack'", 60 * 60, 10);
        await call(page, 'killAllEnemies');
        for (let i = 0; i < TUNING.build.sockets.length; i++) await call(page, 'setTurretAuto', i, false);
        await adv(page, 2);
        // Traube im Anflug (aus Richtung 0°, Kamera seitlich)
        const ids: number[] = await call(page, 'spawnClamps', null, { n: 3, dir: 20 });
        expect(ids.length).toBe(3);
        await adv(page, 60 * 5);
        s = await st(page);
        const f = s.clamps.fly[1] ?? s.clamps.fly[0];
        await call(page, 'photoCam', f.x - 14, f.y + 3, f.z + 10, f.x, f.y, f.z);
        await adv(page, 2);
        await shot('krampen-anflug');
        await call(page, 'photoCam');
        // festgekrallt auf dem Generator
        const g = await generatorSocket(page);
        await call(page, 'killAllEnemies');
        await call(page, 'spawnClamps', g, { n: 3 });
        await advUntil(page, 's.clamps.attached.length >= 3', 60 * 15, 5);
        await adv(page, 20);
        s = await st(page);
        const so = (await call(page, 'sockets'))[g];
        const l = Math.hypot(so.x, so.z), ux = so.x / l, uz = so.z / l;
        await call(page, 'photoCam', so.x + ux * 7 - uz * 3, so.y + 6, so.z + uz * 7 + ux * 3, so.x, so.y + 3, so.z);
        await adv(page, 2);
        const r = await call(page, 'renderInfo');
        log(`M9 S4 Messung ${device} ${art} (3 Krampen)`, { calls: r.calls, triangles: r.triangles, drawn: s.clamps.drawn });
        await shot('krampe-fest');
        await call(page, 'photoCam');
        // Figur beim Lösen (Halten bei ½)
        await call(page, 'teleport', so.x - ux * 2.2, so.y + 2, so.z - uz * 2.2);
        await call(page, 'setCameraYaw', Math.atan2(-ux, -uz));
        await adv(page, 60);
        await press(page, 'KeyE');
        await adv(page, Math.round(60 * K.freeHold * 0.5));
        await shot('loesen-halten');
        await adv(page, Math.round(60 * K.freeHold * 0.6));
        await release(page, 'KeyE');
        await adv(page, 12);
        await shot('loesen-fall');
        // Passage-Totale: Wellenzeile, Aschestrom
        await call(page, 'photoCam', 0, 40, 60, 0, 0, 0);
        await adv(page, 2);
        await shot('passage-totale');
        await call(page, 'photoCam');
        log(`M9 S4 ${device} ${art}`, { wave: (await st(page)).hud.waveText });
        expect(errors).toEqual([]);
      });
    });
  }
}
