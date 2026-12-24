/**
 * M3 – Kampf, Teil B: Gleiter (docs/specs/M3-kampf.md 6, Abnahme C13, C34–C47) über die Debug-API.
 * Läuft mit `/?test&webgl`, Zeit deterministisch per advance(frames, dt). Touch-Variante im Pixel-7-Querformat und 640×360,
 * Gamepad über ein nachgebildetes navigator.getGamepads().
 */
import { test, expect, devices, type CDPSession, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';

const DT = 1 / 60;
const SHOTS = 'tests/e2e/screenshots';
const G = TUNING.glider;
const DEG = Math.PI / 180;
/* eslint-disable @typescript-eslint/no-explicit-any */
type S = any;

async function boot(page: Page, query = '?test&webgl') {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/' + query);
  await page.waitForFunction(() => !!(window as any).__driftholm, null, { timeout: 60_000 });
  await page.evaluate(() => { const d = (window as any).__driftholm; d.stopLoop(); d.advance(60, 1 / 60); d.setSeed(1); });
  return errors;
}
const st = (page: Page): Promise<S> => page.evaluate(() => (window as any).__driftholm.state());
const adv = (page: Page, n: number, dt = DT) => page.evaluate(([n, dt]) => (window as any).__driftholm.advance(n, dt), [n, dt] as const);
const press = (page: Page, code: string) => page.evaluate((c) => (window as any).__driftholm.press(c), code);
const release = (page: Page, code: string) => page.evaluate((c) => (window as any).__driftholm.release(c), code);
const tap = async (page: Page, code: string) => { await press(page, code); await adv(page, 1); await release(page, code); await adv(page, 1); };
const call = <T = any>(page: Page, fn: string, ...args: unknown[]): Promise<T> =>
  page.evaluate(([fn, args]) => (window as any).__driftholm[fn as string](...(args as unknown[])), [fn, args] as const);
/** Frames vorrücken, bis cond(state) wahr ist (höchstens max Frames); gibt die Zahl der Frames zurück (−1 = nie). */
async function advUntil(page: Page, cond: string, max: number): Promise<number> {
  return page.evaluate(([cond, max]) => {
    const d = (window as any).__driftholm;
    const f = new Function('s', `return (${cond});`) as (s: unknown) => boolean;
    for (let i = 0; i < (max as number); i++) {
      if (f(d.state())) return i;
      d.advanceQuiet(1, 1 / 60);
    }
    return f(d.state()) ? max : -1;
  }, [cond, max] as const);
}
/** n Frames vorrücken und je Frame einen Ausdruck über state (s) sammeln. */
async function sample(page: Page, expr: string, n: number): Promise<number[]> {
  return page.evaluate(([expr, n]) => {
    const d = (window as any).__driftholm;
    const f = new Function('s', 'd', `return (${expr});`) as (s: unknown, d: unknown) => number;
    const out: number[] = [];
    for (let i = 0; i < (n as number); i++) { d.advanceQuiet(1, 1 / 60); out.push(f(d.state(), d)); }
    return out;
  }, [expr, n] as const);
}
const log = (name: string, v: unknown) => console.log(`[MESS] ${name}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);

/** Stegachse: u nach außen, side quer */
async function pad(page: Page) {
  const L = (await st(page)).launchPad;
  const ux = Math.cos(L.angle), uz = Math.sin(L.angle);
  return { ...L, ux, uz, sx: -uz, sz: ux };
}
/** Figur in Abstand d (m, horizontal) vom Gleiter, inselseitig auf der Stegachse. */
async function standAt(page: Page, d: number) {
  const P = await pad(page);
  const gx = P.foot.x + P.ux * G.dockOffset, gz = P.foot.z + P.uz * G.dockOffset;
  await call(page, 'teleport', gx - P.ux * d, P.deckY + 1.6, gz - P.uz * d);
  await adv(page, 60);
}
/** Gleiter besteigen und den Startlauf abwarten (fliegt danach). */
async function launch(page: Page) {
  await call(page, 'gliderBoard');
  const n = await advUntil(page, "s.glider.state === 'flying'", 200);
  expect(n).toBeGreaterThan(0);
}
/** In der Luft in Pose bringen; Eingabe neutral überschreiben. */
async function airborne(page: Page, pose: Record<string, number>, input: Record<string, unknown> = {}) {
  if ((await st(page)).mode !== 'glider') await launch(page);
  await call(page, 'gliderInput', input);
  await call(page, 'gliderPose', pose);
}

test.describe('M3 Gleiter (E2E)', () => {
  test('C34, C35: Startsteg 345°, Besteigen ≤ 3 m mit E, Kamerawechsel 0,35 s, Startlauf 1,5 s → Reisetempo', async ({ page }) => {
    const errors = await boot(page);
    let s = await st(page);
    const L = s.launchPad;
    log('C34 Stegrichtung °', L.angleDeg.toFixed(2));
    expect(Math.abs(L.angleDeg - 345)).toBeLessThanOrEqual(2);
    expect(Math.hypot(L.tip.x, L.tip.z)).toBeGreaterThan(L.edge); // ragt über den Rand
    expect(Math.hypot(L.foot.x, L.foot.z)).toBeLessThan(L.edge);
    expect(s.glider.state).toBe('docked');
    expect(s.glider.hp).toBe(120);
    const decor = await call(page, 'decor');
    for (const d of decor.home) expect(Math.hypot(d.x - L.foot.x, d.z - L.foot.z)).toBeGreaterThanOrEqual(G.padClearRadius - 1e-6);

    // 3,5 m: keine Reaktion
    await standAt(page, 3.5);
    s = await st(page);
    expect(s.glider.near).toBe(false);
    await tap(page, 'KeyE');
    expect((await st(page)).mode).toBe('foot');
    // 2,5 m: Hinweis, E → Gleiter
    await standAt(page, 2.5);
    s = await st(page);
    expect(s.glider.near).toBe(true);
    await expect(page.locator('#hint')).toContainText('Gleiter fliegen');
    await page.screenshot({ path: `${SHOTS}/m3-glider-steg.png` });
    await press(page, 'KeyE');
    await adv(page, 1);
    await release(page, 'KeyE');
    s = await st(page);
    expect(s.mode).toBe('glider');
    expect(s.glider.state).toBe('launching');
    expect(s.camera.transitioning).toBe(true);
    const cam = await advUntil(page, '!s.camera.transitioning', 60);
    log('C34 Kamerawechsel Frames', cam + 1);
    expect(Math.abs((cam + 1) - 0.35 * 60)).toBeLessThanOrEqual(1);
    // Eingaben im Startlauf wirkungslos
    await press(page, 'KeyD'); await press(page, 'Mouse0'); await press(page, 'ShiftLeft');
    const n = await advUntil(page, "s.glider.state === 'flying'", 200);
    s = await st(page);
    const total = (cam + 1) + n; // Besteigen-Frame + Kamera + Startlauf
    log('C35 Frames bis flying (inkl. 0,35 s Kamerawechsel)', total);
    expect(Math.abs(total - (G.boardCamTime + G.launchTime) * 60)).toBeLessThanOrEqual(1);
    expect(Math.abs(s.glider.speed - G.speedCruise)).toBeLessThanOrEqual(1);
    expect(s.glider.bank).toBe(0);
    expect(s.glider.shots).toBe(0);
    expect(s.glider.boost).toBe(G.boostTime);
    await release(page, 'KeyD'); await release(page, 'Mouse0'); await release(page, 'ShiftLeft');
    await adv(page, 30);
    await page.screenshot({ path: `${SHOTS}/m3-glider-start.png` });
    expect(errors).toEqual([]);
  });

  test('C36–C39: Auto-Level, Mindestgeschwindigkeit, Höchstwerte und Boost-FOV, Kurven- und Nickraten', async ({ page }) => {
    test.setTimeout(240_000);
    test.skip(!!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    await boot(page);
    // M3.1 8: Standard ist jetzt Flugzeug-Logik (hoch = runter); C39/C45 messen die direkte Belegung
    await call(page, 'gliderInvertPitch', false);
    const H0 = (await st(page)).heart.y;
    // C36
    await airborne(page, { x: 0, y: H0 + 60, z: 0, yaw: 0, pitch: 30 * DEG, bank: 50 * DEG, speed: G.speedCruise });
    await adv(page, 108);
    let s = await st(page);
    log('C36 normal bank/pitch °', [s.glider.bankDeg.toFixed(2), s.glider.pitchDeg.toFixed(2)]);
    expect(Math.abs(s.glider.bankDeg)).toBeLessThan(3);
    expect(Math.abs(s.glider.pitchDeg)).toBeLessThan(2);
    await call(page, 'gliderAutoLevel', 'off');
    await call(page, 'gliderPose', { x: 0, y: H0 + 60, z: 0, yaw: 0, pitch: 30 * DEG, bank: 50 * DEG, speed: G.speedCruise });
    await adv(page, 108);
    s = await st(page);
    expect(Math.abs(s.glider.pitchDeg - 30)).toBeLessThanOrEqual(1);
    await call(page, 'gliderAutoLevel', 'normal');
    // C37: 20 s Vollsteigen bei Schub −1
    await call(page, 'gliderPose', { x: 0, y: H0 + 30, z: 0, yaw: 0, pitch: 0, bank: 0, speed: G.speedCruise });
    await call(page, 'gliderInput', { steerY: 1, throttle: -1 });
    const sp = await sample(page, 's.glider.speed', 20 * 60);
    const minV = Math.min(...sp);
    log('C37 min speed', minV.toFixed(3));
    expect(minV).toBeGreaterThanOrEqual(G.speedMin);
    expect(['flying']).toContain((await st(page)).glider.state);
    // C38: Schub +1 waagerecht → 34
    await call(page, 'gliderPose', { x: 0, y: H0 + 60, z: 0, yaw: 0, pitch: 0, bank: 0, speed: G.speedCruise, targetSpeed: G.speedCruise });
    await call(page, 'gliderInput', { throttle: 1 });
    await adv(page, 5 * 60);
    s = await st(page);
    log('C38 max speed', s.glider.speed.toFixed(3));
    expect(Math.abs(s.glider.speed - G.speedMax)).toBeLessThanOrEqual(0.5);
    const fov0 = s.camera.fov;
    await call(page, 'gliderInput', { boost: true });
    const empty = await advUntil(page, 's.glider.boost <= 0', 400);
    s = await st(page);
    log('C38 Boost leer nach s / v / FOV', [(empty / 60).toFixed(3), s.glider.speed.toFixed(2), s.camera.fov.toFixed(2)]);
    expect(Math.abs(empty / 60 - 3)).toBeLessThanOrEqual(0.1);
    expect(Math.abs(s.glider.speed - G.speedBoost)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(s.camera.fov - fov0 - 8)).toBeLessThanOrEqual(0.5);
    await call(page, 'gliderInput', {});
    const full = await advUntil(page, `s.glider.boost >= ${G.boostTime - 1e-6}`, 800);
    log('C38 Boost voll nach s', (full / 60).toFixed(3));
    expect(Math.abs(full / 60 - 10)).toBeLessThanOrEqual(0.15);
    // C39: Kurve und Nicken
    await call(page, 'gliderPose', { x: 0, y: H0 + 60, z: 0, yaw: 0, pitch: 0, bank: 0, speed: G.speedCruise });
    await call(page, 'gliderInput', { steerX: 1 });
    await adv(page, 90);
    s = await st(page);
    const yaws = await sample(page, 's.glider.yaw', 10);
    const rate = -(yaws[9] - yaws[0]) / (9 / 60) / DEG;
    log('C39 bank ° / Gierrate °/s', [s.glider.bankDeg.toFixed(2), rate.toFixed(2)]);
    expect(Math.abs(s.glider.bankDeg - 50)).toBeLessThanOrEqual(2);
    expect(Math.abs(rate - G.yawRateDeg)).toBeLessThanOrEqual(3);
    await call(page, 'gliderPose', { x: 0, y: H0 + 40, z: 0, yaw: 0, pitch: 0, bank: 0, speed: G.speedCruise });
    await call(page, 'gliderInput', { steerY: 1 });
    const pitches = await sample(page, 's.glider.pitchDeg', 70);
    const prate = (pitches[30] - pitches[0]) / (30 / 60);
    log('C39 Nickrate °/s / max', [prate.toFixed(2), Math.max(...pitches).toFixed(2)]);
    expect(Math.abs(prate - 75)).toBeLessThanOrEqual(3);
    expect(Math.max(...pitches)).toBeLessThanOrEqual(70 + 1e-6);
    await page.screenshot({ path: `${SHOTS}/m3-glider-flug.png` });
  });

  test('C40: frontal gegen den Inselfels → kein Durchdringen, −15 HP, weiter flying', async ({ page }) => {
    await boot(page);
    const H0 = (await st(page)).heart.y;
    // 8 m unter der Inseloberkante, 60 m südlich, Kurs auf die Inselmitte (−Z)
    await airborne(page, { x: 0, y: H0 - 8, z: 60, yaw: 0, pitch: 0, bank: 0, speed: G.speedCruise });
    const res = await page.evaluate(() => {
      const d = (window as any).__driftholm;
      let minClear = Infinity, hpAfter = -1, firstHit = -1;
      for (let i = 0; i < 240; i++) {
        d.advanceQuiet(1, 1 / 60);
        const s = d.state();
        minClear = Math.min(minClear, d.gliderClearance());
        if (firstHit < 0 && s.glider.hp < 120) { firstHit = i; }
        if (firstHit >= 0 && i === firstHit + 20) hpAfter = s.glider.hp;
      }
      return { minClear, hpAfter, firstHit, state: d.state().glider.state, mode: d.state().mode };
    });
    log('C40 min. Abstand m / HP / Frame', [res.minClear.toFixed(3), res.hpAfter, res.firstHit]);
    expect(res.firstHit).toBeGreaterThan(0);
    expect(res.minClear).toBeGreaterThanOrEqual(1.0);
    expect(res.hpAfter).toBe(120 - 15);
    expect(res.state).toBe('flying');
    expect(res.mode).toBe('glider');
  });

  test('C41: MG – Schussabstand 0,09 s, Schaden 6, überhitzt nach 40 Schuss, keine Energiekosten', async ({ page }) => {
    await boot(page);
    const H0 = (await st(page)).heart.y;
    await call(page, 'setWind', 0);
    await call(page, 'setEnergy', 50);
    // weit draußen (z 260): Bomber bei z ≈ 150 liegt außer Reichweite der Automatik-Türme (deren Schüsse kosten Energie)
    await airborne(page, { x: 0, y: H0 + 60, z: 260, yaw: 0, pitch: 0, bank: 0, speed: 14 }, { brake: true });
    await call(page, 'setEnemyAI', false);
    // eingefrorener Bomber 110 m voraus (große Trefferkugel); Gleiter mit Bremse langsam
    const s0 = await st(page);
    const id = await call<number>(page, 'spawnEnemy', 'bomber', { x: s0.glider.x, y: s0.glider.y, z: s0.glider.z - 110 });
    await call(page, 'gliderInput', { fire: true, brake: true });
    const e0 = (await st(page)).energy.stored;
    const rec = await page.evaluate(() => {
      const d = (window as any).__driftholm;
      const times: number[] = [];
      let last = d.state().glider.shots, t = 0, over = -1, minDE = Infinity, eLast = d.state().energy.stored;
      for (let i = 0; i < 400 && over < 0; i++) {
        d.advanceQuiet(1, 1 / 60); t += 1 / 60;
        const s = d.state();
        if (s.glider.shots > last) { times.push(s.time); last = s.glider.shots; } // Spielzeit (Zeitsteuerung beachtet)
        if (s.glider.overheated) over = s.glider.shots;
        minDE = Math.min(minDE, s.energy.stored - eLast); eLast = s.energy.stored;
      }
      return { times, over, t, minDE };
    });
    await call(page, 'gliderInput', {});
    await adv(page, 30);
    const s = await st(page);
    const iv = rec.times.slice(1).map((t, i) => t - rec.times[i]);
    const avg = (rec.times[rec.times.length - 1] - rec.times[0]) / (rec.times.length - 1);
    log('C41 Abstände', iv.map((d) => d.toFixed(3)).join(' '));
    log('C41 Schussabstand Mittel s / Schüsse bis Überhitzung', [avg.toFixed(4), rec.over]);
    expect(Math.abs(avg - 0.09)).toBeLessThanOrEqual(0.01);
    for (const d of iv) expect(Math.abs(d - 0.09)).toBeLessThanOrEqual(0.0101);
    expect(Math.abs(rec.over - 40)).toBeLessThanOrEqual(1);
    // keine Energiekosten: der Speicher sinkt in keinem Bild, obwohl das MG feuert
    log('C41 kleinste Energieänderung je Bild', rec.minDE.toFixed(4));
    expect(rec.minDE).toBeGreaterThanOrEqual(-1e-9);
    expect(s.energy.stored).toBeGreaterThan(e0); // Grundstrom läuft weiter
    const b = s.enemies.find((q: S) => q.id === id);
    const hits = s.combat.hits.glider.bomber;
    log('C41 Treffer am Bomber / HP', [hits, b?.hp]);
    expect(hits).toBeGreaterThan(10);
    expect(b.hp).toBeCloseTo(TUNING.enemies.bomber.hp - G.gun.damage * hits, 6); // Werte aus TUNING (Balance kann sie ändern)
  });

  test('C42: Autopilot (R) aus 150 m landet am Steg, Figur steht daneben; Lenken 0,6 bricht ab', async ({ page }) => {
    test.setTimeout(240_000);
    test.skip(!!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    await boot(page);
    const P = await pad(page);
    // 150 m vor dem Steg, Kurs quer zur Achse
    const x = P.tip.x + P.ux * 150, z = P.tip.z + P.uz * 150;
    await airborne(page, { x, y: P.deckY + 20, z, yaw: Math.atan2(-P.sx, -P.sz), pitch: 0, bank: 0, speed: G.speedCruise });
    await call(page, 'gliderInput', null);
    await tap(page, 'KeyR');
    expect((await st(page)).glider.state).toBe('autopilot');
    await expect(page.locator('#hint')).toContainText('Autopilot');
    const n = await advUntil(page, "s.mode === 'foot'", 30 * 60);
    const s = await st(page);
    log('C42 Landung nach s (Grenze)', [((n + 2) / 60).toFixed(2), (150 / G.speedCruise + 6).toFixed(2)]);
    expect(n).toBeGreaterThan(0);
    expect((n + 2) / 60).toBeLessThanOrEqual(150 / G.speedCruise + 6);
    // Abstand der Füße zur Steg-Strecke (Fuß → Spitze)
    const fx = s.player.x - P.foot.x, fz = s.player.z - P.foot.z;
    const along = Math.max(0, Math.min(G.padLength, fx * P.ux + fz * P.uz));
    const dist = Math.hypot(fx - P.ux * along, fz - P.uz * along);
    log('C42 Abstand Figur ↔ Steg m', dist.toFixed(2));
    expect(dist).toBeLessThanOrEqual(3);
    await adv(page, 90);
    expect((await st(page)).glider.state).toBe('docked');
    await page.screenshot({ path: `${SHOTS}/m3-glider-gelandet.png` });
    // Abbruch durch Lenkeingabe > 0,5
    await launch(page);
    await call(page, 'gliderInput', null);
    await tap(page, 'KeyR');
    expect((await st(page)).glider.state).toBe('autopilot');
    await call(page, 'gliderInput', { steerX: 0.4 });
    await adv(page, 2);
    expect((await st(page)).glider.state).toBe('autopilot');
    await call(page, 'gliderInput', { steerX: 0.6 });
    await adv(page, 2);
    expect((await st(page)).glider.state).toBe('flying');
  });

  test('C43: Abspringen ≤ 20 m über der Insel (voller Jetpack, Gleiter kehrt heim), bei 30 m verweigert', async ({ page }) => {
    test.setTimeout(240_000);
    test.skip(!!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    await boot(page);
    const H0 = (await st(page)).heart.y;
    await airborne(page, { x: 8, y: H0 + 30, z: 4, yaw: 0, pitch: 0, bank: 0, speed: G.speedCruise }, {});
    await tap(page, 'KeyE');
    let s = await st(page);
    expect(s.mode).toBe('glider');
    expect(s.hud.toast).toContain('Zum Abspringen tief über die Insel fliegen');
    await call(page, 'gliderPose', { x: 8, y: H0 + 15, z: 4, pitch: 0 });
    await adv(page, 1);
    expect((await st(page)).glider.canBail).toBe(true);
    await tap(page, 'KeyE');
    s = await st(page);
    expect(s.mode).toBe('foot');
    expect(s.player.fuel).toBe(1);
    expect(s.glider.state).toBe('returning');
    expect(s.glider.pilot).toBe(false);
    const n = await advUntil(page, "s.glider.state === 'docked'", 40 * 60);
    log('C43 leerer Gleiter am Steg nach s', (n / 60).toFixed(2));
    expect(n).toBeGreaterThan(0);
    expect((await st(page)).glider.hp).toBe(120);
  });

  test('C44: HP 0 → Figur ausgeworfen, Nachbau 20 s und −30 E, danach docked', async ({ page }) => {
    test.setTimeout(240_000);
    test.skip(!!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    await boot(page);
    const H0 = (await st(page)).heart.y;
    await call(page, 'setWind', 0);
    await call(page, 'setEnergy', 90);
    await airborne(page, { x: 6, y: H0 + 12, z: 6, yaw: 0, pitch: 0, bank: 0, speed: G.speedCruise });
    await call(page, 'gliderDamage', 120);
    await adv(page, 1);
    let s = await st(page);
    expect(s.mode).toBe('foot');
    expect(s.player.fuel).toBe(1);
    expect(s.glider.state).toBe('rebuilding');
    expect(s.hud.toast).toContain('Gleiter zerstört');
    const e0 = s.energy.stored, t0 = s.time;
    await adv(page, 60);
    await standAt(page, 4);
    await expect(page.locator('#hint')).toContainText('nachgebaut');
    await page.screenshot({ path: `${SHOTS}/m3-glider-nachbau.png` });
    const n = await advUntil(page, "s.glider.saved === 'docked'", 25 * 60);
    s = await st(page);
    const dur = s.time - t0;
    const spent = e0 - s.energy.stored + dur * TUNING.energy.baseIncome;
    log('C44 Nachbau s / E', [dur.toFixed(3), spent.toFixed(3)]);
    expect(n).toBeGreaterThan(0);
    expect(Math.abs(dur - 20)).toBeLessThanOrEqual(1 / 60 + 1e-6);
    expect(Math.abs(spent - 30)).toBeLessThanOrEqual(0.2);
    await adv(page, 1);
    s = await st(page);
    expect(s.glider.state).toBe('docked');
    expect(s.glider.hp).toBe(120);
    expect(await call(page, 'gliderBoard')).toBe(true);
  });

  test('C45: Flugraum – bei 330 m dreht der Gleiter ohne Eingabe in 6 s zurück, Höhe bleibt in −65…145 m', async ({ page }) => {
    await boot(page);
    // M3.1 8: Standard ist jetzt Flugzeug-Logik (hoch = runter); C39/C45 messen die direkte Belegung
    await call(page, 'gliderInvertPitch', false);
    const H0 = (await st(page)).heart.y;
    const a = 30 * DEG;
    await airborne(page, { x: Math.cos(a) * 330, y: H0 + 40, z: Math.sin(a) * 330, yaw: Math.atan2(-Math.cos(a), -Math.sin(a)), pitch: 0, bank: 0, speed: G.speedCruise });
    let s = await st(page);
    await adv(page, 1);
    expect((await st(page)).glider.inBounds).toBe(false);
    await adv(page, 1); // Hinweis folgt im nächsten Bild (Eingabephase vor dem Flugschritt)
    expect((await st(page)).hud.toast).toContain('Zu weit draußen');
    const n = await advUntil(page, 's.glider.inBounds', 6 * 60);
    log('C45 zurück im Flugraum nach s', (n / 60).toFixed(2));
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThanOrEqual(6 * 60);
    await call(page, 'gliderPose', { x: 0, y: H0 + 130, z: 0, pitch: 60 * DEG, speed: 30 });
    await call(page, 'gliderInput', { steerY: 1, boost: true });
    const ys = await sample(page, 's.glider.y', 8 * 60);
    await call(page, 'gliderPose', { x: 100, y: H0 - 50, z: 0, pitch: -60 * DEG, speed: 30 });
    await call(page, 'gliderInput', { steerY: -1 });
    const ys2 = await sample(page, 's.glider.y', 8 * 60);
    s = await st(page);
    log('C45 Höhe max/min relativ', [(Math.max(...ys) - H0).toFixed(2), (Math.min(...ys2) - H0).toFixed(2)]);
    expect(Math.max(...ys) - H0).toBeLessThanOrEqual(145);
    expect(Math.min(...ys2) - H0).toBeGreaterThanOrEqual(-65);
    expect(s.mode).toBe('glider');
  });

  test('C13: Gleiter-Aggro – 10 Schwärmer 30 m neben dem Gleiter, 9 s → 1…9 zielen auf den Gleiter', async ({ page }) => {
    await boot(page);
    const H0 = (await st(page)).heart.y;
    await airborne(page, { x: 0, y: H0 + 50, z: 120, yaw: Math.PI / 2, pitch: 0, bank: 0, speed: 14 }, { brake: true });
    // Gleiter kreist langsam (Bremse + leichte Kurve) um seinen Platz
    await call(page, 'gliderInput', { brake: true, steerX: 0.8 });
    const g = (await st(page)).glider;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      await call(page, 'spawnEnemy', 'swarmer', { x: g.x + 30 + Math.cos(a) * 3, y: g.y + Math.sin(a) * 3, z: g.z + Math.sin(a) * 3, target: 'heart' });
    }
    const counts = await sample(page, "s.enemies.filter((q) => q.target === 'glider').length", 9 * 60);
    const max = Math.max(...counts);
    log('C13 Schwärmer mit Ziel Gleiter (max über 9 s, Seed 1)', max);
    expect(max).toBeGreaterThanOrEqual(1);
    expect(max).toBeLessThanOrEqual(9);
  });
});

/** Nachgebildetes Gamepad (Standard-Mapping) */
async function fakePad(page: Page) {
  await page.addInitScript(() => {
    const pad = {
      id: 'Testpad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
    };
    (window as any).__pad = pad;
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad], configurable: true });
  });
}
const padSet = (page: Page, o: { axes?: number[]; buttons?: Record<number, boolean> }) => page.evaluate((o) => {
  const p = (window as any).__pad;
  if (o.axes) p.axes = o.axes;
  for (let i = 0; i < p.buttons.length; i++) { const on = !!o.buttons?.[i]; p.buttons[i] = { pressed: on, touched: on, value: on ? 1 : 0 }; }
}, o);

test.describe('M3 Gleiter Gamepad (E2E)', () => {
  test('C47: linker Stick lenkt, rechter Stick y Schub ± throttleAccel, L3 Boost, RT MG, LB/RB Kurve, B Autopilot, Y Abspringen', async ({ page }) => {
    await fakePad(page);
    await boot(page);
    const H0 = (await st(page)).heart.y;
    await launch(page);
    await call(page, 'gliderInput', null);
    await call(page, 'gliderPose', { x: 0, y: H0 + 60, z: 0, yaw: 0, pitch: 0, bank: 0, speed: G.speedCruise, targetSpeed: G.speedCruise });
    // linker Stick rechts/oben
    await padSet(page, { axes: [1, -1, 0, 0] });
    await adv(page, 2);
    let s = await st(page);
    expect(s.glider.input.steerX).toBeCloseTo(1, 3);
    expect(s.glider.input.steerY).toBeCloseTo(1, 3);
    expect(s.glider.bankDeg).toBeGreaterThan(5);
    // rechter Stick hoch: Zielgeschwindigkeit + throttleAccel m/s² (0,5 s → + throttleAccel/2)
    await call(page, 'gliderPose', { pitch: 0, bank: 0, targetSpeed: G.speedCruise });
    await padSet(page, { axes: [0, 0, 0, -1] });
    await adv(page, 30);
    s = await st(page);
    log('C47 Zielgeschwindigkeit nach 0,5 s', s.glider.targetSpeed.toFixed(3));
    expect(Math.abs(s.glider.targetSpeed - (G.speedCruise + G.throttleAccel / 2))).toBeLessThanOrEqual(0.2);
    await padSet(page, { axes: [0, 0, 0, 1] });
    await adv(page, 30);
    expect(Math.abs((await st(page)).glider.targetSpeed - G.speedCruise)).toBeLessThanOrEqual(0.2);
    // LB / RB
    await padSet(page, { buttons: { 4: true } });
    await adv(page, 2);
    expect((await st(page)).glider.input.steerX).toBeCloseTo(-1, 3);
    await padSet(page, { buttons: { 5: true } });
    await adv(page, 2);
    expect((await st(page)).glider.input.steerX).toBeCloseTo(1, 3);
    // L3 Boost, RT MG
    await padSet(page, { buttons: { 10: true, 7: true } });
    await adv(page, 30);
    s = await st(page);
    expect(s.glider.boosting).toBe(true);
    expect(s.glider.shots).toBeGreaterThan(3);
    await padSet(page, {});
    await adv(page, 2);
    await expect(page.locator('#hint')).toContainText('heim');
    await expect(page.locator('#hint kbd').first()).toContainText('L');
    // B → Autopilot
    await padSet(page, { buttons: { 1: true } });
    await adv(page, 1);
    await padSet(page, {});
    await adv(page, 1);
    expect((await st(page)).glider.state).toBe('autopilot');
    // Y → Abspringen über der Insel
    await call(page, 'gliderPose', { x: 5, y: H0 + 12, z: 5, pitch: 0 });
    await padSet(page, { buttons: { 3: true } });
    await adv(page, 1);
    await padSet(page, {});
    await adv(page, 1);
    s = await st(page);
    expect(s.mode).toBe('foot');
    expect(s.glider.state).toBe('returning');
  });
});

// ---------- Touch (Smartphone im Querformat, Hauptgerät des PO) ----------
const phoneDev = devices['Pixel 7 landscape'] ?? { ...devices['Pixel 7'], viewport: { width: 863, height: 360 } };
// Gerät ohne Browser-Wahl (in describe-Gruppen nicht erlaubt; Chromium ist ohnehin Standard)
const { defaultBrowserType: _dbt, ...phone } = phoneDev as typeof phoneDev & { defaultBrowserType?: string };

async function touch(cdp: CDPSession, type: string, pts: [number, number, number][]) {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) } as never);
}
const overlap = (a: S, b: S) => a && b && a.visible && b.visible && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test.describe('M3 Gleiter Touch (E2E)', () => {
  test.use(phone);

  for (const vp of [null, { width: 640, height: 360 }, { width: 844, height: 390 }] as const) {
    test(`C46: Touch im Flug ${vp ? `${vp.width}×${vp.height}` : 'Pixel 7 quer'} – Knöpfe, Stick, Bremse, keine Überlappung`, async ({ page, context }) => {
      if (vp) await page.setViewportSize(vp);
      const errors = await boot(page);
      await expect(page.locator('#touch')).toHaveClass(/active/);
      const size = page.viewportSize()!;
      // Besteigen über den Kontextknopf
      await standAt(page, 2.5);
      await adv(page, 1);
      const btn = page.locator('.tbtn-interact');
      await expect(btn).toHaveText('Gleiter fliegen');
      const bb = (await btn.boundingBox())!;
      await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
      await adv(page, 2);
      expect((await st(page)).mode).toBe('glider');
      await advUntil(page, "s.glider.state === 'flying'", 200);
      await adv(page, 2);
      await expect(btn).toHaveText('Abspringen');
      for (const sel of ['.tbtn-fire', '.tbtn-boost', '.tbtn-brake', '.tbtn-home']) await expect(page.locator(sel)).toBeVisible();
      await expect(page.locator('.tbtn-jump')).toBeHidden();
      await expect(page.locator('.tbtn-aim')).toBeHidden();
      const r = await call(page, 'hudRects');
      log(`C46 Knöpfe ${size.width}×${size.height}`, { fire: r.fire, boost: r.boost, brake: r.brake, home: r.home });
      expect(Math.min(r.fire.w, r.fire.h)).toBeGreaterThanOrEqual(88 - 0.5);
      for (const k of ['boost', 'brake', 'home']) expect(Math.min(r[k].w, r[k].h)).toBeGreaterThanOrEqual(52 - 0.5);
      const keys = ['fire', 'boost', 'brake', 'home', 'interact', 'timeSwitch', 'heartMedal', 'energy', 'pause', 'gliderHud'];
      for (let i = 0; i < keys.length; i++) {
        expect(r[keys[i]]?.visible, keys[i]).toBeTruthy();
        const q = r[keys[i]];
        expect(q.x >= 0 && q.y >= 0 && q.x + q.w <= size.width + 0.5 && q.y + q.h <= size.height + 0.5, `${keys[i]} im Bild`).toBe(true);
        for (let j = i + 1; j < keys.length; j++) {
          // Energieleiste enthält das Herz-Medaillon (Kind-Element)
          if ((keys[i] === 'heartMedal' && keys[j] === 'energy') || (keys[i] === 'energy' && keys[j] === 'heartMedal')) continue;
          expect(overlap(r[keys[i]], r[keys[j]]), `${keys[i]} ↔ ${keys[j]}`).toBeFalsy();
        }
      }
      // Gleiter-HUD liegt in der Stick-Zone (links) und fängt keine Berührungen ab
      expect(await page.locator('#glider-hud').evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
      // Stick links: nach rechts oben ziehen → steerX > 0, steerY > 0
      const cdp = await context.newCDPSession(page);
      const sx = size.width * 0.22, sy = size.height * 0.55;
      await touch(cdp, 'touchStart', [[sx, sy, 1]]);
      for (let i = 1; i <= 8; i++) await touch(cdp, 'touchMove', [[sx + i * 6, sy - i * 6, 1]]);
      await adv(page, 2);
      let s = await st(page);
      log('C46 Touch-Stick steerX/steerY', [s.glider.input.steerX.toFixed(2), s.glider.input.steerY.toFixed(2)]);
      expect(s.glider.input.steerX).toBeGreaterThan(0.5);
      expect(s.glider.input.steerY).toBeGreaterThan(0.5);
      await adv(page, 20);
      expect((await st(page)).glider.bankDeg).toBeGreaterThan(20);
      await touch(cdp, 'touchEnd', []);
      await adv(page, 2);
      expect((await st(page)).glider.input.steerX).toBe(0);
      // Bremse halten → Zielgeschwindigkeit speedMin
      const br = r.brake;
      await touch(cdp, 'touchStart', [[br.x + br.w / 2, br.y + br.h / 2, 3]]);
      await adv(page, 10);
      s = await st(page);
      expect(s.glider.targetSpeed).toBe(G.speedMin);
      // gleichzeitig Feuer halten (Multitouch)
      const fr = r.fire;
      await touch(cdp, 'touchMove', [[br.x + br.w / 2, br.y + br.h / 2, 3], [fr.x + fr.w / 2, fr.y + fr.h / 2, 4]]);
      await adv(page, 30);
      s = await st(page);
      expect(s.glider.shots).toBeGreaterThan(3);
      expect(s.glider.targetSpeed).toBe(G.speedMin);
      await touch(cdp, 'touchEnd', []);
      await adv(page, 2);
      expect((await st(page)).glider.targetSpeed).toBe(G.speedCruise);
      // Boost per Knopf
      const bo = r.boost;
      await touch(cdp, 'touchStart', [[bo.x + bo.w / 2, bo.y + bo.h / 2, 5]]);
      await adv(page, 20);
      expect((await st(page)).glider.boosting).toBe(true);
      await touch(cdp, 'touchEnd', []);
      await adv(page, 2);
      await page.screenshot({ path: `${SHOTS}/m3-glider-touch-${size.width}x${size.height}.png` });
      // ⌂ → Autopilot
      const ho = r.home;
      await page.touchscreen.tap(ho.x + ho.w / 2, ho.y + ho.h / 2);
      await adv(page, 2);
      expect((await st(page)).glider.state).toBe('autopilot');
      // Abspringen verweigert (zu hoch / nicht über der Insel) → Hinweis
      const ib = (await btn.boundingBox())!;
      await page.touchscreen.tap(ib.x + ib.width / 2, ib.y + ib.height / 2);
      await adv(page, 2);
      s = await st(page);
      if (!s.glider.canBail) expect(s.hud.toast).toContain('Zum Abspringen');
      expect(errors).toEqual([]);
    });
  }

  test('C46: Touch-Marker halten Abstand zu den Gleiter-Knöpfen', async ({ page }) => {
    await boot(page);
    const H0 = (await st(page)).heart.y;
    await launch(page);
    await call(page, 'gliderPose', { x: 0, y: H0 + 40, z: 0, yaw: 0, pitch: 0, bank: 0, speed: G.speedCruise });
    await call(page, 'setEnemyAI', false);
    // Gegner rundum (hinter, neben, unter der Kamera)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      await call(page, 'spawnEnemy', 'swarmer', { x: Math.cos(a) * 80, y: H0 + 40 + (i % 3 - 1) * 30, z: Math.sin(a) * 80 + 40 });
    }
    await adv(page, 40);
    const s = await st(page);
    const r = await call(page, 'hudRects');
    const clear = TUNING.combat.markerTouchClear;
    expect(s.hud.markers.length).toBeGreaterThan(0);
    for (const m of s.hud.markers) {
      for (const k of ['fire', 'boost', 'brake', 'home', 'interact']) {
        const b = r[k];
        if (!b?.visible) continue;
        const dx = Math.max(b.x - m.x, 0, m.x - (b.x + b.w)), dy = Math.max(b.y - m.y, 0, m.y - (b.y + b.h));
        expect(Math.hypot(dx, dy), `Marker ↔ ${k}`).toBeGreaterThanOrEqual(clear - 1);
      }
    }
  });
});
