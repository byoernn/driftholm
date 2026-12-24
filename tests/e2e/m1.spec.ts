/**
 * M1 – Gefühl-Prototyp: E2E-Abnahmetests über die Debug-API window.__driftholm.
 * Läuft mit `/?test&webgl` (WebGL2 via SwiftShader im Headless-Chromium).
 * Die Spielschleife wird angehalten und Zeit deterministisch mit advance(frames, dt) vorgespult.
 */
import { test, expect, type Page } from '@playwright/test';
import { rng } from '../../src/core/math';
import { TUNING } from '../../src/config/tuning';

const DT = 1 / 60;
const SHOTS = 'tests/e2e/screenshots';

type State = {
  mode: 'foot' | 'turret'; fps: number; time: number;
  player: { x: number; y: number; z: number; vx: number; vy: number; vz: number; grounded: boolean; fuel: number; jetpack: boolean; dead: boolean };
  turret: { index: number; yaw: number; pitch: number; aimYaw: number; aimPitch: number; heat: number; overheated: boolean };
  camera: { fov: number; transitioning: boolean; yaw: number; pitch: number };
  score: number; shots: number; paused: boolean; nearTurret: number;
};
type V3 = { x: number; y: number; z: number };

/** Messwerte sammeln und am Ende als Anhang/Log ausgeben (Grundlage für docs/qa/M1.md). */
const measured: Record<string, unknown> = {};
const record = (k: string, v: unknown) => { measured[k] = v; console.log(`[MESS] ${k}: ${JSON.stringify(v)}`); };

async function boot(page: Page, stop = true) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/?test&webgl');
  await page.waitForFunction(() => !!(window as any).__driftholm, null, { timeout: 60_000 });
  if (stop) {
    await page.evaluate(() => { const d = (window as any).__driftholm; d.stopLoop(); d.advance(90, 1 / 60); });
  }
  return errors;
}

const st = (page: Page) => page.evaluate(() => (window as any).__driftholm.state() as State);
const adv = (page: Page, n: number, dt = DT) => page.evaluate(([n, dt]) => (window as any).__driftholm.advance(n, dt), [n, dt] as const);
const press = (page: Page, code: string) => page.evaluate((c) => (window as any).__driftholm.press(c), code);
const release = (page: Page, code: string) => page.evaluate((c) => (window as any).__driftholm.release(c), code);
const tap = async (page: Page, code: string) => { await press(page, code); await adv(page, 1); await release(page, code); };
const teleport = (page: Page, p: V3) => page.evaluate((p) => (window as any).__driftholm.teleport(p.x, p.y, p.z), p);
const turretPositions = (page: Page) => page.evaluate(() => (window as any).__driftholm.turretPositions() as V3[]);
const look = (page: Page, dx: number, dy: number) => page.evaluate(([dx, dy]) => (window as any).__driftholm.look(dx, dy), [dx, dy] as const);

/** Stellt den Spieler in horizontaler Entfernung `dist` (Mitte–Mitte) vor Turm i (Richtung Inselmitte) und lässt ihn landen. */
async function placeNearTurret(page: Page, i: number, dist: number) {
  const tp = (await turretPositions(page))[i];
  const len = Math.hypot(tp.x, tp.z);
  const ux = -tp.x / len, uz = -tp.z / len;
  await teleport(page, { x: tp.x + ux * dist, y: tp.y + 4, z: tp.z + uz * dist });
  await adv(page, 90);
  const s = await st(page);
  return { s, d: Math.hypot(s.player.x - tp.x, s.player.z - tp.z) };
}

async function enterTurret(page: Page, i = 0) {
  await placeNearTurret(page, i, 3.4);
  await tap(page, 'KeyE');
  await adv(page, 40);
  const s = await st(page);
  expect(s.mode).toBe('turret');
  return s;
}

test.describe('M1 Abnahme (E2E)', () => {
  test('Start: WebGL2-Backend, Testmodus aktiv, keine Fehler', async ({ page }) => {
    const errors = await boot(page);
    const backend = await page.evaluate(() => (window as any).__driftholm.backend);
    const s = await st(page);
    record('backend', backend);
    expect(backend).toBe('WebGL2');
    expect(s.paused).toBe(false);
    expect(s.mode).toBe('foot');
    expect(s.player.grounded).toBe(true);
    expect(errors).toEqual([]);
    await page.screenshot({ path: `${SHOTS}/m1-zu-fuss.png` });
  });

  test('A1: Laufgeschwindigkeit nach 0,5 s W = walkSpeed (M10: 3,6) ± 0,1 m/s (+ A16 diagonal)', async ({ page }) => {
    await boot(page);
    await press(page, 'KeyW');
    await adv(page, 24);
    const a = await st(page);
    await adv(page, 6); // 0,5 s
    const b = await st(page);
    await release(page, 'KeyW');
    const vState = Math.hypot(b.player.vx, b.player.vz);
    const vPos = Math.hypot(b.player.x - a.player.x, b.player.z - a.player.z) / (6 * DT);
    record('A1 v(state) m/s', +vState.toFixed(3));
    record('A1 v(Weg 0,4–0,5 s) m/s', +vPos.toFixed(3));
    expect(Math.abs(vState - TUNING.player.walkSpeed)).toBeLessThanOrEqual(0.1);
    expect(Math.abs(vPos - TUNING.player.walkSpeed)).toBeLessThanOrEqual(0.1);

    // A16 (E2E-Ergänzung): W+D gleichzeitig
    await adv(page, 30);
    await press(page, 'KeyW'); await press(page, 'KeyD');
    let maxDiag = 0;
    for (let i = 0; i < 30; i++) { await adv(page, 1); const s = await st(page); maxDiag = Math.max(maxDiag, Math.hypot(s.player.vx, s.player.vz)); }
    await release(page, 'KeyW'); await release(page, 'KeyD');
    record('A16 v max diagonal m/s', +maxDiag.toFixed(3));
    expect(maxDiag).toBeLessThanOrEqual(TUNING.player.walkSpeed + 1e-6);

    // A2 (E2E-Ergänzung): Sprint
    await adv(page, 30);
    await press(page, 'KeyS'); await press(page, 'ShiftLeft');
    await adv(page, 30);
    const c = await st(page);
    await release(page, 'KeyS'); await release(page, 'ShiftLeft');
    record('A2 v Sprint m/s', +Math.hypot(c.player.vx, c.player.vz).toFixed(3));
    expect(Math.abs(Math.hypot(c.player.vx, c.player.vz) - TUNING.player.sprintSpeed)).toBeLessThanOrEqual(0.1);
  });

  test('A5: Sprunghöhe beim Tippen = jumpHeight (M10: 1,25) ± 0,15 m', async ({ page }) => {
    await boot(page);
    const y0 = (await st(page)).player.y;
    await tap(page, 'Space');
    const ys = await page.evaluate(() => {
      const d = (window as any).__driftholm; const out: number[] = [];
      for (let i = 0; i < 90; i++) { d.advance(1, 1 / 60); out.push(d.state().player.y); }
      return out;
    });
    const h = Math.max(...ys) - y0;
    const s = await st(page);
    record('A5 Sprunghöhe m', +h.toFixed(3));
    expect(Math.abs(h - TUNING.player.jumpHeight)).toBeLessThanOrEqual(0.15);
    expect(s.player.grounded).toBe(true);
    expect(s.player.fuel).toBeCloseTo(1, 5); // Tippen verbraucht keinen Treibstoff
  });

  test('A7: Jetpack hebt, Treibstoff sinkt, leer → fällt (+ A8 Aufladen)', async ({ page }) => {
    await boot(page);
    const y0 = (await st(page)).player.y;
    await press(page, 'Space');
    const trace = await page.evaluate(() => {
      const d = (window as any).__driftholm; const out: { y: number; vy: number; fuel: number; jet: boolean }[] = [];
      for (let i = 0; i < 60 * 4; i++) { d.advance(1, 1 / 60); const s = d.state().player; out.push({ y: s.y, vy: s.vy, fuel: s.fuel, jet: s.jetpack }); if (i === 60) break; }
      return out;
    });
    await page.screenshot({ path: `${SHOTS}/m1-jetpack-luft.png` });
    const trace2 = await page.evaluate(() => {
      const d = (window as any).__driftholm; const out: { y: number; vy: number; fuel: number; jet: boolean }[] = [];
      for (let i = 0; i < 60 * 3; i++) { d.advance(1, 1 / 60); const s = d.state().player; out.push({ y: s.y, vy: s.vy, fuel: s.fuel, jet: s.jetpack }); }
      return out;
    });
    const all = [...trace, ...trace2];
    const firstJet = all.findIndex((t) => t.jet);
    const empty = all.findIndex((t) => t.fuel <= 0);
    const peak = Math.max(...all.map((t) => t.y)) - y0;
    record('A7 Jetpack aktiv ab Frame', firstJet);
    record('A7 Treibstoff leer nach s', +((empty + 1) * DT).toFixed(3));
    record('A7 Gipfelhöhe über Start m', +peak.toFixed(2));
    expect(firstJet).toBeGreaterThan(0);
    expect(peak).toBeGreaterThan(TUNING.player.jumpHeight + 1);
    // Treibstoff sinkt monoton während aktiv
    for (let i = 1; i < all.length; i++) if (all[i].jet) expect(all[i].fuel).toBeLessThan(all[i - 1].fuel);
    expect(empty).toBeGreaterThan(firstJet);
    const after = all.slice(empty + 5);
    expect(after.every((t) => !t.jet)).toBe(true);
    expect(after.some((t) => t.vy < 0)).toBe(true);
    await release(page, 'Space');

    // A8: landen und aufladen
    const land = await page.evaluate(() => {
      const d = (window as any).__driftholm;
      let i = 0;
      while (!d.state().player.grounded && i < 600) { d.advance(1, 1 / 60); i++; }
      const atLanding = d.state().player.fuel;
      d.advance(60, 1 / 60);
      const after1s = d.state().player.fuel;
      let j = 0;
      while (d.state().player.fuel < 1 && j < 600) { d.advance(1, 1 / 60); j++; }
      return { atLanding, after1s, fullAfter: 1 + j / 60, grounded: d.state().player.grounded };
    });
    record('A8 Treibstoff bei Landung / nach 1 s', [+land.atLanding.toFixed(3), +land.after1s.toFixed(3)]);
    record('A8 voll nach s am Boden', +land.fullAfter.toFixed(2));
    expect(land.grounded).toBe(true);
    // Spieler ist zu diesem Zeitpunkt i. d. R. schon gelandet (Fall aus 15 m < 3 s) – Aufladung läuft bereits
    expect(land.atLanding).toBeLessThan(0.3);
    expect(land.after1s - land.atLanding).toBeCloseTo(TUNING.jetpack.regenPerSec, 2);
    expect(land.fullAfter).toBeLessThan(10);
  });

  test('A9: Fall unter y = −80 → Respawn auf der Insel nach 3 s', async ({ page }) => {
    await boot(page);
    const spawn = (await st(page)).player;
    await teleport(page, { x: 200, y: 0, z: 200 });
    const r = await page.evaluate(() => {
      const d = (window as any).__driftholm;
      let deadAt = -1, aliveAt = -1, minY = Infinity;
      for (let i = 0; i < 60 * 12; i++) {
        d.advance(1, 1 / 60);
        const s = d.state().player;
        minY = Math.min(minY, s.y);
        if (deadAt < 0 && s.dead) deadAt = i;
        if (deadAt >= 0 && !s.dead) { aliveAt = i; break; }
      }
      return { deadAt, aliveAt, minY, s: d.state().player };
    });
    const respawnSecs = (r.aliveAt - r.deadAt) * DT;
    record('A9 Respawn-Verzögerung s', +respawnSecs.toFixed(3));
    record('A9 Respawn-Position', { x: +r.s.x.toFixed(2), y: +r.s.y.toFixed(2), z: +r.s.z.toFixed(2) });
    expect(r.deadAt).toBeGreaterThan(0);
    expect(r.minY).toBeLessThan(-80);
    expect(Math.abs(respawnSecs - 3)).toBeLessThanOrEqual(2 * DT);
    expect(Math.hypot(r.s.x - spawn.x, r.s.z - spawn.z)).toBeLessThan(1);
    await adv(page, 60);
    const s = await st(page);
    expect(s.player.grounded).toBe(true);
    expect(s.player.y).toBeGreaterThan(-5);
  });

  test('A10: E in Turm-Nähe → Modus turret; zu weit → nichts', async ({ page }) => {
    await boot(page);
    // zu weit: 3,0 m vom Sockelrand-Bezugsradius (1,4 m) entfernt
    const far = await placeNearTurret(page, 0, 4.4);
    expect(far.s.nearTurret).toBe(-1);
    await tap(page, 'KeyE'); await adv(page, 5);
    expect((await st(page)).mode).toBe('foot');
    // nah: 2,4 m vom äußeren Sockelrand (r = 1,55 m)
    const near = await placeNearTurret(page, 0, 1.55 + 2.4);
    record('A10 Abstand Mitte (nah) m', +near.d.toFixed(2));
    record('A10 Abstand Mitte (fern) m', +far.d.toFixed(2));
    expect(near.s.nearTurret).toBe(0);
    // M2: Einsteigen beim Loslassen von E (Tippen < 0,35 s) → ein Bild nach dem Loslassen
    await tap(page, 'KeyE'); await adv(page, 1);
    expect((await st(page)).mode).toBe('turret');
    // Grenze ermitteln (Mitte–Mitte)
    let edge = -1;
    for (let dist = 3.6; dist <= 4.6; dist += 0.1) {
      const tp = (await turretPositions(page))[0];
      const len = Math.hypot(tp.x, tp.z);
      const x = tp.x - (tp.x / len) * dist, z = tp.z - (tp.z / len) * dist;
      const nt = await page.evaluate(([x, z, y]) => { const d = (window as any).__driftholm; d.teleport(x, y, z); return d.state().nearTurret; }, [x, z, tp.y + 2] as const);
      if (nt === -1) { edge = dist; break; }
    }
    record('A10 effektive Reichweite Mitte–Mitte m (erste Distanz ohne Treffer)', +edge.toFixed(2));
  });

  test('A11: Kameraübergang 0,35 s ± 1 Frame, ohne Sprung', async ({ page }) => {
    await boot(page);
    await placeNearTurret(page, 0, 3.4);
    const measure = (key: string) => page.evaluate((key) => {
      const d = (window as any).__driftholm;
      d.press(key); d.advance(1, 1 / 60); d.release(key);
      const fovs: number[] = [d.state().camera.fov];
      let frames = d.state().camera.transitioning ? 1 : 0;
      for (let i = 0; i < 60; i++) {
        d.advance(1, 1 / 60);
        const s = d.state();
        fovs.push(s.camera.fov);
        if (s.camera.transitioning) frames++; else break;
      }
      return { frames, mode: d.state().mode, fovs };
    }, key);
    const enter = await measure('KeyE');
    await adv(page, 30);
    const sw = await measure('KeyQ');
    await adv(page, 30);
    const exit = await measure('KeyE');
    const expected = Math.round(0.35 / DT);
    record('A11 Frames Einsteigen', enter.frames);
    record('A11 Frames Turmwechsel', sw.frames);
    record('A11 Frames Aussteigen', exit.frames);
    for (const r of [enter, sw, exit]) {
      expect(Math.abs(r.frames - expected)).toBeLessThanOrEqual(1);
      // FOV-Verlauf: keine Sprünge (max. Änderung pro Frame begrenzt, monoton)
      const steps = r.fovs.slice(1).map((f, i) => f - r.fovs[i]);
      const maxStep = Math.max(...steps.map(Math.abs));
      expect(maxStep).toBeLessThan(1.5);
    }
    expect(enter.mode).toBe('turret');
    expect(exit.mode).toBe('foot');
  });

  test('A13: Überhitzung nach 4,0 ± 0,5 s Dauerfeuer; feuerbereit ≤ 1,5 s nach Loslassen, erst ≤ 35 % Hitze', async ({ page }) => {
    await boot(page);
    await enterTurret(page, 0);
    await page.screenshot({ path: `${SHOTS}/m1-turm.png` });
    await press(page, 'Mouse0');
    const r = await page.evaluate(() => {
      const d = (window as any).__driftholm;
      const shots0 = d.state().shots;
      let frames = 0, firstShot = -1, prevHeat = d.state().turret.heat;
      while (!d.state().turret.overheated && frames < 60 * 10) {
        d.advance(1, 1 / 60); frames++;
        const h = d.state().turret.heat;
        if (firstShot < 0 && h > prevHeat + 1e-9) firstShot = frames;
        prevHeat = h;
      }
      return { secs: (frames - firstShot) / 60, frames, firstShot, shots: d.state().shots - shots0, heat: d.state().turret.heat };
    });
    await release(page, 'Mouse0');
    const rec = await page.evaluate(() => {
      const d = (window as any).__driftholm;
      let waited = 0;
      while (d.state().turret.overheated && waited < 600) { d.advance(1, 1 / 60); waited++; }
      const heatReady = d.state().turret.heat;
      // wieder feuern: der erste Schritt mit gedrücktem Feuer schießt
      const prev = d.state().turret.heat;
      d.press('Mouse0'); d.advance(1, 1 / 60); d.release('Mouse0');
      return { waited, heatReady, fired: d.state().turret.heat > prev + 1e-9 };
    });
    record('A13 Zeit bis Überhitzung bei Dauerfeuer s', +r.secs.toFixed(2));
    record('A13 feuerbereit nach Loslassen s', +(rec.waited / 60).toFixed(2));
    record('A13 Hitze bei Feuerbereitschaft', +rec.heatReady.toFixed(4));
    expect(r.firstShot).toBeGreaterThan(0);
    expect(Math.abs(r.secs - 4.0)).toBeLessThanOrEqual(0.5);
    expect(rec.waited / 60).toBeLessThanOrEqual(1.5);
    expect(rec.heatReady).toBeLessThanOrEqual(TUNING.turret.overheatRecover + 1e-9);
    expect(rec.fired).toBe(true);
  });

  test('R1: Sprung löst bei 144 Hz zuverlässig aus (Flanke bis zum nächsten Fixed-Step gepuffert)', async ({ page }) => {
    await boot(page);
    const r = await page.evaluate(() => {
      const d = (window as any).__driftholm;
      const results: { jumped: boolean; vy: number }[] = [];
      // 144:60 = 12:5 → 12 Versuche mit je 1 Frame Phasenversatz decken alle Lagen des Akkumulators ab
      for (let trial = 0; trial < 12; trial++) {
        d.advance(1, 1 / 144);
        d.press('Space'); d.advance(1, 1 / 144); d.release('Space');
        d.advance(3, 1 / 144); // spätestens hier lief ein Fixed-Step
        const vy = d.state().player.vy;
        results.push({ jumped: vy > 3, vy });
        d.advance(10, 0.1); // landen (Fixed-Steps laufen trotzdem in 1/60 s)
      }
      return results;
    });
    record('R1 vy kurz nach Tippen bei 144 Hz', r.map((x) => +x.vy.toFixed(2)));
    expect(r.every((x) => x.jumped)).toBe(true);
  });

  test('Debug-API: Kameraposition und Ziele abrufbar', async ({ page }) => {
    await boot(page);
    const s = await st(page) as State & { camera: { position: V3 } };
    const tg = await page.evaluate(() => (window as any).__driftholm.targets() as (V3 & { alive: boolean })[]);
    expect(Number.isFinite(s.camera.position.x)).toBe(true);
    expect(tg.length).toBe(TUNING.targets.count);
    expect(tg.every((t) => t.alive)).toBe(true);
  });

  test('A14: Q/Tab wechselt zum nächsten Turm ohne Aussteigen', async ({ page }) => {
    await boot(page);
    const s0 = await enterTurret(page, 0);
    expect(s0.turret.index).toBe(0);
    await tap(page, 'KeyQ');
    const s1 = await st(page);
    expect(s1.mode).toBe('turret');
    expect(s1.turret.index).toBe(1);
    expect(s1.camera.transitioning).toBe(true);
    await adv(page, 30);
    await tap(page, 'Tab');
    const s2 = await st(page);
    expect(s2.mode).toBe('turret');
    expect(s2.turret.index).toBe(0);
    // Zu Fuß bewirkt Q nichts
    await adv(page, 30);
    await tap(page, 'KeyE'); await adv(page, 30);
    await tap(page, 'KeyQ');
    expect((await st(page)).mode).toBe('foot');
  });

  test('A15: Treffer → +1 Punkt, Ballon verschwindet, kommt nach 4 s wieder', async ({ page }) => {
    await boot(page);
    const s0 = await enterTurret(page, 0);
    const tp = (await turretPositions(page))[s0.turret.index];
    const pivot = { x: tp.x, y: tp.y + TUNING.turret.pivotHeight, z: tp.z };

    // Nachbildung der Ballonbahnen aus src/world/targets.ts (deterministisch, rng(7))
    const T = TUNING.targets;
    const r = rng(7);
    type Tg = { radius: number; speed: number; phase: number; height: number };
    const reset = (): Tg => {
      const radius = T.orbitMin + r() * (T.orbitMax - T.orbitMin);
      const speed = (0.05 + r() * 0.08) * (r() < 0.5 ? 1 : -1);
      const phase = r() * Math.PI * 2;
      const height = 4 + r() * 30;
      return { radius, speed, phase, height };
    };
    const tgs: Tg[] = Array.from({ length: T.count }, reset);
    const posAt = (g: Tg, t: number) => {
      const a = g.phase + t * g.speed;
      return { x: Math.cos(a) * g.radius, y: g.height + Math.sin(t * 0.7 + g.phase) * 1.5, z: Math.sin(a) * g.radius };
    };
    const V = TUNING.turret.projectileSpeed;
    const G = TUNING.turret.projectileGravity;
    const ad = (a: number, b: number) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d <= -Math.PI) d += 2 * Math.PI; return d; };
    const solve = (g: Tg, t: number) => {
      let tf = 0.3, yaw = 0, pitch = 0, dist = 0;
      for (let k = 0; k < 6; k++) {
        const p = posAt(g, t + tf);
        const dx = p.x - pivot.x, dz = p.z - pivot.z;
        const dy = p.y + 0.5 * G * tf * tf - pivot.y; // Geschoss-Sinkrate (tuning) → Fall 0,5·G·t²
        dist = Math.hypot(dx, dy, dz);
        yaw = Math.atan2(-dx, -dz);
        pitch = Math.asin(dy / dist);
        tf = Math.max(0, dist - 2.05) / V;
      }
      return { yaw, pitch, dist };
    };
    const sens = TUNING.turret.aimSensitivity;
    const minP = TUNING.turret.minPitchDeg * Math.PI / 180, maxP = TUNING.turret.maxPitchDeg * Math.PI / 180;

    /**
     * Verfolgt Ziel g im Browser (eine evaluate-Schleife, schnell) und schießt, sobald das Geschütz
     * genau genug ausgerichtet ist. Liefert Score-Differenz und Diagnose.
     */
    const K = TUNING.turret.aimGain;
    const engage = (g: Tg, maxFrames = 600, maxMiss = 0.6) => page.evaluate(({ g, pivot, V, G, K, sens, maxFrames, maxMiss }) => {
      const d = (window as any).__driftholm;
      const ad = (a: number, b: number) => { let x = (b - a) % (2 * Math.PI); if (x > Math.PI) x -= 2 * Math.PI; if (x <= -Math.PI) x += 2 * Math.PI; return x; };
      const posAt = (t: number) => { const a = g.phase + t * g.speed; return { x: Math.cos(a) * g.radius, y: g.height + Math.sin(t * 0.7 + g.phase) * 1.5, z: Math.sin(a) * g.radius }; };
      const solve = (t: number) => {
        let tf = 0.3, yaw = 0, pitch = 0, dist = 0;
        for (let k = 0; k < 6; k++) {
          const p = posAt(t + tf);
          const dx = p.x - pivot.x, dz = p.z - pivot.z, dy = p.y + 0.5 * G * tf * tf - pivot.y;
          dist = Math.hypot(dx, dy, dz); yaw = Math.atan2(-dx, -dz); pitch = Math.asin(dy / dist);
          tf = Math.max(0, dist - 2.05) / V;
        }
        return { yaw, pitch, dist };
      };
      // Spieler-Vorhalt: Der Turm folgt dem Zielpunkt mit Nachlauf ω/aimGain → Zielpunkt um diesen Betrag vorverlegen
      const solLead = (t: number) => {
        const a = solve(t), b = solve(t + 0.1);
        return { yaw: a.yaw + ad(a.yaw, b.yaw) / 0.1 / K, pitch: a.pitch + (b.pitch - a.pitch) / 0.1 / K };
      };
      const start = d.state().score;
      let shotsFired = 0, since = 999, minMiss = Infinity;
      for (let f = 0; f < maxFrames; f++) {
        const s = d.state();
        if (s.score > start) return { gained: s.score - start, shotsFired, frames: f, minMiss };
        const sol = solve(s.time + 1 / 60);
        const lead = solLead(s.time + 1 / 60);
        d.look(-ad(s.turret.aimYaw, lead.yaw) / sens, (s.turret.aimPitch - lead.pitch) / sens);
        const ey = ad(s.turret.yaw, sol.yaw), ep = s.turret.pitch - sol.pitch;
        const miss = Math.hypot(ey * Math.cos(sol.pitch), ep) * sol.dist;
        minMiss = Math.min(minMiss, miss);
        if (maxMiss > 0 && miss < maxMiss && since > 30 && !s.turret.overheated) {
          d.press('Mouse0'); d.advance(1, 1 / 60); d.release('Mouse0'); shotsFired++; since = 0;
        } else { d.advance(1, 1 / 60); since++; }
      }
      return { gained: d.state().score - start, shotsFired, frames: maxFrames, minMiss };
    }, { g, pivot, V, G, K, sens, maxFrames, maxMiss });

    // Ziel wählen: kleinster Schwenkwinkel, Höhenwinkel innerhalb der Turmgrenzen
    const now = (await st(page)).time;
    const cand = tgs.map((g, i) => ({ i, sol: solve(g, now) }))
      .filter((c) => c.sol.pitch > minP + 0.05 && c.sol.pitch < maxP - 0.05)
      .sort((a, b) => Math.abs(ad(s0.turret.yaw, a.sol.yaw)) - Math.abs(ad(s0.turret.yaw, b.sol.yaw)));
    expect(cand.length).toBeGreaterThan(0);
    const target = cand[0].i;
    const hit1 = await engage(tgs[target]);
    record('A15 erster Treffer', { target, ...hit1 });
    expect(hit1.gained).toBe(1);
    // Partikelburst verbraucht 18×5 rng-Aufrufe (targets.ts burst)
    for (let k = 0; k < 18 * 5; k++) r();
    await adv(page, 2);

    // Verschwunden: auf die alte Bahn weiterschießen → kein Punkt (innerhalb der 4 s)
    const ghost = await engage(tgs[target], 120, 1.0);
    record('A15 Schüsse auf verschwundenen Ballon (Punkte)', ghost);
    expect(ghost.shotsFired).toBeGreaterThanOrEqual(2);
    expect(ghost.gained).toBe(0);

    // Respawn nach 4 s mit neuen Bahndaten (rng)
    const elapsed = 4 - (2 + ghost.frames) * DT;
    await adv(page, Math.ceil(elapsed / DT) + 2);
    tgs[target] = reset();
    const hit2 = await engage(tgs[target], 900);
    record('A15 Treffer nach Respawn', hit2);
    await page.screenshot({ path: `${SHOTS}/m1-turm-treffer.png` });
    expect(hit2.gained).toBe(1);
  });

  test('A17 (Hinweis): FPS bei echter Laufzeit, Headless SwiftShader 1280×720', async ({ page }) => {
    await boot(page, false);
    await page.waitForTimeout(6000);
    const s = await st(page);
    const raf = await page.evaluate(() => new Promise<number>((res) => {
      let n = 0; const t0 = performance.now();
      const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else res(n / ((performance.now() - t0) / 1000)); };
      requestAnimationFrame(f);
    }));
    record('A17 state().fps (headless, nur Hinweis)', s.fps);
    record('A17 rAF/s gemessen (headless, nur Hinweis)', +raf.toFixed(1));
    expect(s.fps).toBeGreaterThan(0);
  });
});
