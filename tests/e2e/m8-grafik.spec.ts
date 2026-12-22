/**
 * M8 Grafik-Neubau (docs/specs/M8-grafik-neubau.md): Vorher/Nachher-Aufnahmen und Messwerte, nur auf Anforderung.
 * `SHOTS=1 ART=alt|neu npx playwright test m8-grafik --workers 1` legt Bilder in docs/qa/grafik-shots/ ab
 * (Name: <art>-<backend>-<gerät>-<szene>.jpg) und schreibt Zeichenaufrufe/Dreiecke/Bildzeit ins Log.
 * Ohne SHOTS läuft nur der Rauchtest: ?art=neu startet fehlerfrei in WebGL2, Fotokamera und Zeicheninfo antworten.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, devices, type Page } from '@playwright/test';
import { boot, call, adv, log } from './m3-qa-helpers';

const ENV = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const SHOTS = !!ENV.SHOTS && !ENV.CI;
const ART = ENV.ART === 'neu' ? 'neu' : 'alt';
const ONLY = ENV.SCENES ? ENV.SCENES.split(',') : null;
const DIR = 'docs/qa/grafik-shots';
const strip = <T extends object>(d: T) => { const { defaultBrowserType: _d, ...rest } = d as T & { defaultBrowserType?: string }; void _d; return rest; };

/** Szenen: Kamera [x, y, z, zielX, zielY, zielZ] (Heimatinsel: Türme an Sockel 0/1, Gleiter am Steg) */
const SCENES: Record<string, number[]> = {
  total: [52, 14, 40, 0, -4, 0],
  unterseite: [34, -30, 42, 0, -14, 0],
  turm: [16.2, 3.1, -4.2, 11, 1.4, -9],
  turmnah: [13.4, 2.4, -6.4, 11, 1.7, -9],
  gleiter: [22.6, 2.6, -3.0, 25.5, 0.9, -6.8],
  gebaeude: [22, 7, 18, 6, 1.5, 6],
  rand: [-24, 3, -26, -14, 0, -16],
  gegner: [6, 5, -20, 11, 8, -32],
  himmel: [0, 6, 18, -40, 30, -60],
  boden: [-1, 2.2, -5, -6, 0.4, -12],
  wurzeln: [12, -9, 40, 4, -13, 20],
};

async function prepare(page: Page) {
  for (const [s, t, v] of [[2, 'windmill', 'crystal'], [3, 'generator', 'crystal'], [4, 'pylon', 'glut'], [5, 'hailTower', 'crystal'], [6, 'vault', 'glut'], [7, 'turret', 'glut']] as const) {
    await call(page, 'build', s, t, v, { instant: true, free: true });
  }
  await call(page, 'spawnEnemy', 'swarmer', { x: 11, y: 9, z: -30 });
  await call(page, 'spawnEnemy', 'bomber', { x: 15, y: 12, z: -38 });
  await call(page, 'setEnemyAI', false).catch(() => null);
  // Baustaub der Sofort-Bauten verfliegen lassen
  await adv(page, 300);
  await page.addStyleTag({ content: 'body *:not(canvas):not(#app){visibility:hidden !important}' });
}

async function shoot(page: Page, backend: string, device: string) {
  for (const [name, c] of Object.entries(SCENES)) {
    if (ONLY && !ONLY.includes(name)) continue;
    await call(page, 'photoCam', ...c);
    await adv(page, 3);
    const info = await call(page, 'renderInfo');
    log(`M8 ${ART} ${backend} ${device} ${name}`, info);
    await page.locator('canvas').first().screenshot({ path: `${DIR}/${ART}-${backend}-${device}-${name}.jpg`, quality: 82, type: 'jpeg' });
  }
  if (ONLY && !ONLY.includes('spielsicht')) return;
  // Spielsicht (Figur, Fußkamera)
  await call(page, 'photoCam');
  await call(page, 'teleport', 8, 2, -3);
  await call(page, 'setCameraYaw', 0.9);
  await adv(page, 60);
  await page.locator('canvas').first().screenshot({ path: `${DIR}/${ART}-${backend}-${device}-spielsicht.jpg`, quality: 82, type: 'jpeg' });
}

/** Bildzeit (ms je advance-Bild mit Zeichnen) über n Bilder, Median aus 3 */
async function frameTime(page: Page, n = 40) {
  const runs: number[] = [];
  for (let i = 0; i < 3; i++) {
    runs.push(await page.evaluate((n) => { const d = (window as any).__driftholm; const t = performance.now(); for (let k = 0; k < n; k++) d.advance(1); return (performance.now() - t) / n; }, n));
  }
  return +[...runs].sort((a, b) => a - b)[1].toFixed(2);
}

const DEVICES = (ENV.DEVICES ?? 'desktop,pixel7').split(',');
const BACKENDS = (ENV.BACKENDS ?? 'webgpu,webgl').split(',');
/**
 * Echtes WebGPU nur mit GPU=1 (Chromium mit --enable-unsafe-webgpu). In der Container-Umgebung verliert SwiftShader-WebGPU das
 * Gerät (alt wie neu) – ohne GPU=1 nimmt „webgpu“ den automatischen Weg des Spiels, also den WebGL2-Rückfall ohne Adapter.
 */
const LOCAL_CHROMIUM = '/opt/pw-browsers/chromium';
const gpuLaunch = { launchOptions: { executablePath: LOCAL_CHROMIUM, args: ['--enable-unsafe-webgpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } };
// ?webgl erzwingt WebGL2 auch mit dem Schalter, daher gilt er für alle Aufnahmen
if (SHOTS && ENV.GPU) test.use(gpuLaunch);
for (const [device, use] of [['desktop', {}], ['pixel7', strip(devices['Pixel 7 landscape'] ?? devices['Pixel 7'])]] as const) {
  if (!DEVICES.includes(device)) continue;
  for (const backend of BACKENDS) {
    test.describe(`M8 Grafik ${device} ${backend}`, () => {
      test.use(use as object);
      test(`Aufnahmen ${backend}`, async ({ page }) => {
        test.skip(!SHOTS, 'Aufnahmen nur mit SHOTS=1');
        test.setTimeout(300_000);
        const q = `?test${backend === 'webgl' ? '&webgl' : ''}${ART === 'neu' ? '&art=neu' : ''}`;
        const t0 = Date.now();
        // Pixel 7: CPU 4× gedrosselt wie in m6-perf (Backzeit/Startzeit als grobe Handy-Schätzung)
        if (device === 'pixel7') await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
        const errors = await boot(page, q);
        log(`M8 ${ART} ${backend} ${device} Start bis Debug-API (ms)`, Date.now() - t0);
        log(`M8 ${ART} ${backend} ${device} Renderer`, await page.evaluate(() => (window as any).__driftholm.backend));
        log(`M8 ${ART} ${backend} ${device} Stil-Info`, await call(page, 'artInfo'));
        await prepare(page);
        if (!ONLY) {
          await call(page, 'photoCam', ...SCENES.total);
          log(`M8 ${ART} ${backend} ${device} Bildzeit total (ms)`, await frameTime(page));
          await call(page, 'photoCam', ...SCENES.turm);
          log(`M8 ${ART} ${backend} ${device} Bildzeit turm (ms)`, await frameTime(page));
        }
        await shoot(page, backend, device);
        expect(errors).toEqual([]);
      });
    });
  }
}

test('M8 Rauchtest: ?art=neu startet in WebGL2 ohne Fehler', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await boot(page, '?test&webgl&art=neu');
  await prepare(page);
  await call(page, 'photoCam', ...SCENES.turm);
  await adv(page, 3);
  const info = await call(page, 'renderInfo');
  expect(info.triangles).toBeGreaterThan(0);
  await call(page, 'photoCam');
  await adv(page, 3);
  expect(errors).toEqual([]);
});
