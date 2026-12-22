/**
 * M6 Stufe 4 – Leistungsläufe (docs/specs/M6-klang-einstellungen.md 16 Z1/Z5, 21.2 T7), nur lokal: Bildrate in den M5-Szenen
 * „Kampf“ (Welle 4, Automatik-Türme) und „Fahrt“ (unterwegs nach B) bei Qualität Hoch (Desktop) bzw. Mittel (Pixel-7-Emulation,
 * CPU-Drossel 4×), je 3 × 6 s, Median. Vergleich mit main: denselben Lauf gegen einen main-Build fahren
 * (`PERF_BASE=http://localhost:4174 npx playwright test m6-perf --workers 1`); eigene Messung: `PERF=1 npx playwright test m6-perf --workers 1`; fehlende M6-Debug-Aufrufe werden dort übersprungen.
 * Z1 (Ton an/aus) zusätzlich unter Pixel-7-Emulation. Echte Gerätewerte (Pixel 7) bleiben dem Playtest vorbehalten.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, devices, type Page } from '@playwright/test';
import { boot, st, adv, advQ, call, advUntil, log, tap } from './m3-qa-helpers';

const CI = !!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI;
const BASE = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.PERF_BASE;
/** Messläufe nur auf Anforderung (PERF=1 oder PERF_BASE): parallel zur übrigen Suite verfälschen sie sich und andere Bildraten-Tests */
const PERF = !!BASE || !!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.PERF;
const strip = <T extends object>(d: T) => { const { defaultBrowserType: _d, ...rest } = d as T & { defaultBrowserType?: string }; void _d; return rest; };
const touchDev = strip(devices['Pixel 7']);

/** Bildrate der echten Schleife (requestAnimationFrame) über ms */
const fps = (page: Page, ms: number) => page.evaluate((ms) => new Promise<number>((res) => {
  let n = 0; const t0 = performance.now();
  const f = () => { n++; if (performance.now() - t0 < ms) requestAnimationFrame(f); else res(n / ((performance.now() - t0) / 1000)); };
  requestAnimationFrame(f);
}), ms);
const med = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

async function setup(page: Page, quality: string) {
  const errors = await boot(page);
  const m6 = await page.evaluate(() => typeof (window as any).__driftholm.setSetting === 'function');
  if (m6) { await call(page, 'resetSettings'); await call(page, 'setSetting', 'graphics.quality', quality); await adv(page, 2); }
  return { errors, m6 };
}
async function measure(page: Page, label: string) {
  await page.evaluate(() => (window as any).__driftholm.startLoop());
  await page.waitForTimeout(1500);
  const runs: number[] = [];
  for (let i = 0; i < 3; i++) runs.push(await fps(page, 6000));
  await page.evaluate(() => (window as any).__driftholm.stopLoop());
  const s = await st(page);
  const r = { median: +med(runs).toFixed(2), runs: runs.map((x) => +x.toFixed(2)), enemies: s.enemies?.length, particles: s.combat?.particles, quality: s.graphics?.quality ?? 'main', pixelRatio: s.graphics?.pixelRatio };
  log(`Z5 ${BASE ? 'main' : 'M6'} ${label}`, r);
  return r;
}
async function combatScene(page: Page) {
  await call(page, 'setEnergy', 500);
  for (const id of [0, 1, 2, 3]) await call(page, 'setTurretAuto', id, true).catch(() => null);
  await call(page, 'teleport', 0, 4, -7);
  await call(page, 'startWave', 4, { skipWarning: true });
  await advQ(page, 60 * 12);
}
async function travelScene(page: Page) {
  await call(page, 'startWave', 5, { skipWarning: true });
  await adv(page, 2);
  for (let i = 0; i < 30 && (await st(page)).mission.phase === 'attack'; i++) { await call(page, 'killAllEnemies'); await advQ(page, 5 * 60); }
  expect(await call(page, 'victoryChoice', 'continue')).toBe(true);
  await call(page, 'teleport', 0, 4, 5);
  await adv(page, 30);
  await call(page, 'setEnergy', (await st(page)).energy.capacity);
  expect(await call(page, 'travelTo', 'B', { event: 'calm' })).toBe('');
  expect(await advUntil(page, "s.voyage.trip && s.voyage.trip.status === 'sailing'", 60 * 60, 10)).toBeGreaterThanOrEqual(0);
  // Fahrt nimmt Fahrt auf (Anlaufen), danach messen
  await advQ(page, 60 * 10);
  expect((await st(page)).voyage.trip.status).toBe('sailing');
}

test.describe('M6 Stufe 4 – Leistung Desktop (Qualität Hoch)', () => {
  test.skip(CI || !PERF, 'Messlauf – nur mit PERF=1, allein (--workers 1)');
  if (BASE) test.use({ baseURL: BASE });
  test('Z5 Kampf Welle 4', async ({ page }) => {
    test.setTimeout(180_000);
    const { errors } = await setup(page, 'high');
    await combatScene(page);
    await measure(page, 'Desktop Kampf');
    expect(errors).toEqual([]);
  });
  test('Z5 Fahrt', async ({ page }) => {
    test.setTimeout(180_000);
    const { errors } = await setup(page, 'high');
    await travelScene(page);
    await measure(page, 'Desktop Fahrt');
    expect(errors).toEqual([]);
  });
});

test.describe('M6 Stufe 4 – Leistung Pixel-7-Emulation (Qualität Mittel, CPU 4×)', () => {
  test.skip(CI || !PERF, 'Messlauf – nur mit PERF=1, allein (--workers 1)');
  test.use({ ...touchDev, ...(BASE ? { baseURL: BASE } : {}) });
  const throttle = async (page: Page) => {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  };
  test('Z5 Kampf Welle 4', async ({ page }) => {
    test.setTimeout(240_000);
    const { errors } = await setup(page, 'mid');
    await page.touchscreen.tap(206, 400);
    await adv(page, 2);
    await combatScene(page);
    await throttle(page);
    await measure(page, 'Pixel 7 Kampf');
    expect(errors).toEqual([]);
  });
  test('Z5 Fahrt', async ({ page }) => {
    test.setTimeout(240_000);
    const { errors } = await setup(page, 'mid');
    await page.touchscreen.tap(206, 400);
    await adv(page, 2);
    await travelScene(page);
    await throttle(page);
    await measure(page, 'Pixel 7 Fahrt');
    expect(errors).toEqual([]);
  });
  test('Z1 Kampf mit/ohne Ton (Pixel-7-Emulation)', async ({ page }) => {
    test.skip(!!BASE, 'nur M6');
    test.setTimeout(240_000);
    const { errors } = await setup(page, 'mid');
    await tap(page, 'KeyP');
    await page.click('#start-go');
    await page.waitForFunction(() => (window as any).__driftholm.state().audio.bake.done, null, { timeout: 15_000 });
    if ((await st(page)).paused) await tap(page, 'KeyP');
    await combatScene(page);
    await throttle(page);
    await page.evaluate(() => (window as any).__driftholm.startLoop());
    await page.waitForTimeout(1500);
    const run = async (on: boolean) => {
      await page.evaluate(async (on) => {
        const o = (window as any).__driftholm.audioSfx();
        await (on ? o.actx.resume() : o.actx.suspend());
        (window as any).__perfIv && clearInterval((window as any).__perfIv);
        (window as any).__perfIv = on ? setInterval(() => { o.shot(); o.autoShot(15, 0.3); }, 200) : 0;
      }, on);
      await page.waitForTimeout(500);
      return fps(page, 5000);
    };
    const off: number[] = [], on: number[] = [];
    for (let i = 0; i < 5; i++) { off.push(await run(false)); on.push(await run(true)); }
    const ratio = med(on) / med(off);
    log('Z1 Pixel-7-Emulation FPS ohne/mit Ton', { off: off.map((x) => +x.toFixed(2)), on: on.map((x) => +x.toFixed(2)), ratio: +ratio.toFixed(3), nodes: (await st(page)).audio.nodes });
    expect(ratio).toBeGreaterThanOrEqual(0.97);
    expect(errors).toEqual([]);
  });
});
