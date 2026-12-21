/**
 * M2 – QA-Nachprüfung (qa-engineer): Lücken aus dem Engineer-Bericht und explorative Tests.
 * B6 (10/10), B34 (Glut-Turm-Überhitzung), B36/B37, B39, B42, B13-Vermessung,
 * kaputte Speicherstände, Zeitreserve-Grenzfälle. Touch-Tests: tests/e2e/m2-qa-touch.spec.ts.
 * Messwerte erscheinen als [MESS]-Zeilen in der Ausgabe und fließen in docs/qa/M2.md.
 */
import { test, expect, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';

const DT = 1 / 60;
/* eslint-disable @typescript-eslint/no-explicit-any */
type S = any;

async function boot(page: Page, query = '?test&webgl') {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/' + query);
  await page.waitForFunction(() => !!(window as any).__driftholm, null, { timeout: 60_000 });
  await page.evaluate(() => { const d = (window as any).__driftholm; d.stopLoop(); d.advance(60, 1 / 60); });
  return errors;
}
const st = (page: Page): Promise<S> => page.evaluate(() => (window as any).__driftholm.state());
const adv = (page: Page, n: number, dt = DT) => page.evaluate(([n, dt]) => (window as any).__driftholm.advance(n, dt), [n, dt] as const);
const press = (page: Page, code: string) => page.evaluate((c) => (window as any).__driftholm.press(c), code);
const release = (page: Page, code: string) => page.evaluate((c) => (window as any).__driftholm.release(c), code);
const tap = async (page: Page, code: string) => { await press(page, code); await adv(page, 1); await release(page, code); };
const call = <T = any>(page: Page, fn: string, ...args: unknown[]): Promise<T> =>
  page.evaluate(([fn, args]) => (window as any).__driftholm[fn as string](...(args as unknown[])), [fn, args] as const);
const sockets = (page: Page): Promise<S[]> => call(page, 'sockets');
const mess = (label: string, v: unknown) => console.log(`[MESS] ${label}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);

async function placeNear(page: Page, id: number, dist: number) {
  const s = (await sockets(page))[id];
  const len = Math.hypot(s.x, s.z);
  await call(page, 'teleport', s.x - (s.x / len) * dist, s.y + 3, s.z - (s.z / len) * dist);
  await adv(page, 90);
  return st(page);
}
async function placeSafe(page: Page) { await call(page, 'teleport', 0, 8, 2); await adv(page, 90); }

test.describe('M2 QA-Nachprüfung', () => {
  test('B6: Sprung zur Nachbarinsel 10/10, nur Sprung 0/5, Rückweg mit Jetpack 10/10', async ({ page }) => {
    test.setTimeout(900_000);
    test.skip(!!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    const errors = await boot(page);
    const nb = await call(page, 'neighborIsland');
    const a = (TUNING.neighborIsland.angleDeg * Math.PI) / 180;
    const e1 = await call<number>(page, 'homeEdge', a);
    const homeGround = (await call(page, 'neighborIsland')).homeGroundY;
    const onNb = (p: S) => Math.hypot(p.x - nb.x, p.z - nb.z) < TUNING.neighborIsland.radius * 1.1 && p.y > nb.groundY - 1 && p.grounded && !p.dead;
    const onHome = (p: S) => Math.hypot(p.x, p.z) < e1 + 1 && p.y > homeGround - 6 && p.grounded && !p.dead;

    /** Hinweg: Variation von Anlauf (Startabstand), seitlichem Versatz, Absprungpunkt vor der Kante und Richtung. */
    const out = async (i: number, hold: boolean) => {
      await call(page, 'setTimeScale', 'normal', { instant: true });
      const lat = ((i % 5) - 2) * 0.8; // −1,6 … +1,6 m seitlich
      const back = 6 + (i % 3); // 6–8 m Anlauf
      const take = 0.3 + (i % 4) * 0.35; // Absprung 0,3–1,35 m vor der Kante
      const dAng = ((i % 3) - 1) * 0.06; // ±3,4° Richtung
      const px = -Math.sin(a), pz = Math.cos(a);
      await call(page, 'teleport', Math.cos(a) * (e1 - back) + px * lat, 8, Math.sin(a) * (e1 - back) + pz * lat);
      await adv(page, 240); // landen + Treibstoff voll
      const f0 = (await st(page)).player.fuel;
      const ang = a + dAng;
      await call(page, 'setCameraYaw', Math.atan2(-Math.cos(ang), -Math.sin(ang)));
      await press(page, 'ShiftLeft'); await press(page, 'KeyW');
      for (let k = 0; k < 160; k++) {
        await adv(page, 1);
        const p = (await st(page)).player;
        if (p.x * Math.cos(a) + p.z * Math.sin(a) > e1 - take) break;
      }
      await press(page, 'Space');
      let landed = false;
      for (let f = 0; f < 600; f += 5) {
        await adv(page, 5);
        if (!hold && f >= 5) await release(page, 'Space');
        const p = (await st(page)).player;
        if (Math.hypot(p.x - nb.x, p.z - nb.z) < TUNING.neighborIsland.radius * 0.4) { await release(page, 'KeyW'); }
        if (f > 30 && p.grounded) { landed = true; break; }
        if (p.y < nb.groundY - 8) break;
      }
      await release(page, 'Space'); await release(page, 'ShiftLeft'); await release(page, 'KeyW');
      await adv(page, 120);
      const s = await st(page);
      return { ok: onNb(s.player), landed, fuel0: f0, fuelEnd: s.player.fuel, pos: [s.player.x, s.player.y, s.player.z].map((v: number) => +v.toFixed(1)) };
    };
    // Kante von Mooszahn Richtung Heimat ermitteln (Abtasten)
    const back = a + Math.PI;
    let nbEdge = 6;
    for (let d = 6; d <= 16; d += 0.5) {
      await call(page, 'teleport', nb.x + Math.cos(back) * d, nb.groundY + 1.5, nb.z + Math.sin(back) * d);
      await adv(page, 20);
      const p = (await st(page)).player;
      if (p.grounded && p.y > nb.groundY - 1.5) nbEdge = d; else break;
    }
    mess('B6 Mooszahn-Kante Richtung Heimat (m ab Mitte)', nbEdge);
    const ret = async (i: number) => {
      await call(page, 'setTimeScale', 'normal', { instant: true });
      const lat = ((i % 5) - 2) * 0.8;
      const px = -Math.sin(back), pz = Math.cos(back);
      const run = 5 + (i % 3);
      await call(page, 'teleport', nb.x + Math.cos(back) * (nbEdge - run) + px * lat, nb.groundY + 2, nb.z + Math.sin(back) * (nbEdge - run) + pz * lat);
      await adv(page, 240);
      await call(page, 'setCameraYaw', Math.atan2(-Math.cos(back), -Math.sin(back)));
      await press(page, 'ShiftLeft'); await press(page, 'KeyW');
      for (let k = 0; k < 160; k++) {
        await adv(page, 1);
        const p = (await st(page)).player;
        if ((p.x - nb.x) * Math.cos(back) + (p.z - nb.z) * Math.sin(back) > nbEdge - 0.3 - (i % 4) * 0.3) break;
      }
      await press(page, 'Space');
      for (let f = 0; f < 600; f += 5) {
        await adv(page, 5);
        const p = (await st(page)).player;
        if (Math.hypot(p.x, p.z) < e1 - 4) await release(page, 'KeyW');
        if (f > 30 && p.grounded) break;
        if (p.y < nb.groundY - 8) break;
      }
      await release(page, 'Space'); await release(page, 'ShiftLeft'); await release(page, 'KeyW');
      await adv(page, 120);
      const s = await st(page);
      return { ok: onHome(s.player), pos: [s.player.x, s.player.y, s.player.z].map((v: number) => +v.toFixed(1)) };
    };
    const hin: S[] = [], nur: S[] = [], rueck: S[] = [];
    for (let i = 0; i < 10; i++) hin.push(await out(i, true));
    for (let i = 0; i < 5; i++) nur.push(await out(i * 2 + 1, false));
    for (let i = 0; i < 10; i++) rueck.push(await ret(i));
    mess('B6 Hinweg (Sprint+Sprung+Halten)', hin.map((r) => (r.ok ? 'ok' : `FEHL@${r.pos}`)).join(' '));
    mess('B6 Treibstoff Rest nach Hinweg', hin.map((r) => +r.fuelEnd.toFixed(2)));
    mess('B6 nur Sprung', nur.map((r) => (r.ok ? `LANDET@${r.pos}` : 'nicht')).join(' '));
    mess('B6 Rückweg (Jetpack)', rueck.map((r) => (r.ok ? 'ok' : `FEHL@${r.pos}`)).join(' '));
    expect(hin.filter((r) => r.ok).length).toBe(10);
    expect(nur.filter((r) => r.ok).length).toBe(0);
    expect(rueck.filter((r) => r.ok).length).toBe(10);
    expect(errors).toEqual([]);
  });

  test('B34: Glut-Turm überhitzt nach 53 ± 2 Schuss, HP 450 (Vergleich Kristall 38)', async ({ page }) => {
    test.setTimeout(300_000);
    test.skip(!!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    await boot(page);
    await call(page, 'setWind', 0);
    const overheatShots = async (socket: number) => {
      await call(page, 'setEnergy', 100);
      const s0 = await placeNear(page, socket, 3.4);
      expect(s0.nearTurret).toBe(socket);
      await tap(page, 'KeyE'); await adv(page, 30);
      let s = await st(page);
      expect(s.mode).toBe('turret');
      expect(s.turret.index).toBe(socket);
      // state().shots = aktive Geschosse (nicht Summe) → Schusszahl über den Energieverbrauch (0,25 E/Schuss, Wind 0)
      await call(page, 'setEnergy', 90);
      const e0 = (await st(page)).energy.stored;
      await press(page, 'Mouse0');
      let frames = 0, heatSteps = 0, lastHeat = (await st(page)).turret.heat;
      while (!(s = await st(page)).turret.overheated && frames < 900) {
        await adv(page, 1); frames++;
        const h = (await st(page)).turret.heat;
        if (h > lastHeat + 1e-6) heatSteps++;
        lastHeat = h;
      }
      await release(page, 'Mouse0');
      const used = e0 - s.energy.stored + (frames / 60) * TUNING.energy.baseIncome;
      const n = Math.round(used / 0.25);
      expect(s.turret.starved).toBe(false);
      await adv(page, 200);
      await tap(page, 'KeyE'); await adv(page, 40);
      return { n, used: +used.toFixed(2), heatSteps, seconds: +(frames / 60).toFixed(2) };
    };
    await call(page, 'build', 2, 'turret', 'glut', { instant: true, free: true });
    expect((await sockets(page))[2].hp).toBe(450);
    const glut = await overheatShots(2);
    const kristall = await overheatShots(0);
    mess('B34 Glut-Turm Schuss bis Überhitzung / Dauer s', glut);
    mess('B34 Kristall-Turm Schuss bis Überhitzung / Dauer s', kristall);
    expect(Math.abs(glut.n - 53)).toBeLessThanOrEqual(2);
    expect(Math.abs(kristall.n - 38)).toBeLessThanOrEqual(2);
  });

  test('B36, B37: Windrad-Erzeugung, wind(t) im Band, Generator-Abriss kappt Kapazität und Speicher', async ({ page }) => {
    test.setTimeout(300_000);
    test.skip(!!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    await boot(page);
    await placeSafe(page);
    // B36: Erzeugung bei Wind 1 / 0,4
    await call(page, 'build', 2, 'windmill', 'crystal', { instant: true, free: true });
    await call(page, 'setWind', 1); await adv(page, 2);
    const i1 = (await st(page)).energy.income - TUNING.energy.baseIncome;
    await call(page, 'setWind', 0.4); await adv(page, 2);
    const i04 = (await st(page)).energy.income - TUNING.energy.baseIncome;
    mess('B36 Windrad-Erzeugung bei Wind 1 / 0,4 (E/s)', [+i1.toFixed(4), +i04.toFixed(4)]);
    expect(Math.abs(i1 - 1.5)).toBeLessThanOrEqual(0.01);
    expect(Math.abs(i04 - 0.6)).toBeLessThanOrEqual(0.01);
    // wind(t) über 300 s Spielzeit bei 3×: immer in [0,4; 1,0], entspricht der Formel
    await call(page, 'setWind', null);
    await call(page, 'setTimeScale', 'fast', { instant: true });
    let lo = 9, hi = -9, maxErr = 0;
    for (let k = 0; k < 100; k++) {
      await adv(page, 60);
      const s = await st(page);
      const t = s.time;
      const w = Math.min(1, Math.max(0.4, 0.7 + 0.2 * Math.sin((2 * Math.PI * t) / 47) + 0.1 * Math.sin((2 * Math.PI * t) / 13 + 1.3)));
      lo = Math.min(lo, s.energy.wind); hi = Math.max(hi, s.energy.wind);
      maxErr = Math.max(maxErr, Math.abs(w - s.energy.wind));
    }
    mess('B36 wind(t) min/max über 300 s, max. Abweichung zur Formel', [+lo.toFixed(3), +hi.toFixed(3), +maxErr.toFixed(4)]);
    expect(lo).toBeGreaterThanOrEqual(0.4);
    expect(hi).toBeLessThanOrEqual(1.0);
    expect(maxErr).toBeLessThan(0.01);
    await call(page, 'setTimeScale', 'normal', { instant: true });
    // B37: Generator +1,2 E/s konstant (unabhängig vom Wind), Kapazität +100
    await call(page, 'demolish', 2, { instant: true });
    await call(page, 'build', 4, 'generator', 'crystal', { instant: true, free: true });
    const gen: number[] = [];
    for (const w of [0.4, 0.7, 1]) { await call(page, 'setWind', w); await adv(page, 2); gen.push((await st(page)).energy.income - TUNING.energy.baseIncome); }
    const cap = (await st(page)).energy.capacity;
    mess('B37 Generator-Erzeugung bei Wind 0,4/0,7/1 (E/s), Kapazität', [...gen.map((g) => +g.toFixed(4)), cap]);
    gen.forEach((g) => expect(Math.abs(g - 1.2)).toBeLessThanOrEqual(0.01));
    expect(cap).toBe(200);
    // Speicher wird bei vollem Generator über 100 gefüllt
    await call(page, 'setEnergy', 180); await adv(page, 2);
    expect((await st(page)).energy.stored).toBeGreaterThan(179);
    // Abriss (regulär, 2 s): danach Kapazität 100, stored gekappt
    await call(page, 'demolish', 4);
    await adv(page, 60);
    const mid = (await st(page)).energy;
    await adv(page, 70);
    const e = (await st(page)).energy;
    mess('B37 während Abriss (cap/stored) → nach Abriss (cap/stored)', [mid.capacity, +mid.stored.toFixed(2), e.capacity, +e.stored.toFixed(2)]);
    expect((await sockets(page))[4].state).toBe('empty');
    expect(e.capacity).toBe(100);
    expect(e.stored).toBeLessThanOrEqual(100);
    // Abriss sofort (instant) ebenso
    await call(page, 'build', 4, 'generator', 'glut', { instant: true, free: true });
    await call(page, 'setEnergy', 190); await adv(page, 1);
    await call(page, 'demolish', 4, { instant: true }); await adv(page, 1);
    const e2 = (await st(page)).energy;
    mess('B37 Glut-Generator Kapazität vor Abriss/nach instant-Abriss stored', [200, e2.capacity, +e2.stored.toFixed(2)]);
    expect(e2.capacity).toBe(100);
    expect(e2.stored).toBeLessThanOrEqual(100);
  });

  test('B39: Bau bei leerem Speicher 2,5 %/s; eingeschalteter Pylon bleibt bei 0 an (M3.1 Teilversorgung), Bau läuft mit dem Wartungsanteil 0,83 %/s weiter', async ({ page }) => {
    await boot(page);
    await placeSafe(page);
    await call(page, 'setWind', 0);
    await call(page, 'setEnergy', 0);
    await call(page, 'giveRelic', 'windmill', 'crystal', 1);
    expect(await call(page, 'build', 5, 'windmill', 'crystal')).toBe(true);
    await adv(page, 60);
    const p0 = (await sockets(page))[5].progress;
    await adv(page, 240);
    const p1 = (await sockets(page))[5].progress;
    const rate = ((p1 - p0) / 4) * 100;
    const s1 = await st(page);
    mess('B39 Fortschritt bei leerem Speicher (%/s), starved, stored', [+rate.toFixed(3), s1.energy.starved, +s1.energy.stored.toFixed(4)]);
    expect(Math.abs(rate - 2.5)).toBeLessThanOrEqual(0.1);
    expect(s1.energy.starved).toBe(true);
    // eingeschalteter Pylon: Bedarf 1,0 > Einnahme 0,5
    await call(page, 'build', 3, 'pylon', 'crystal', { instant: true, free: true });
    await call(page, 'setEnergy', 0);
    await adv(page, 30);
    const q0 = (await sockets(page))[5].progress;
    const samples: S[] = [];
    for (let k = 0; k < 8; k++) { await adv(page, 30); const sk = (await sockets(page)); samples.push({ p: +sk[5].progress.toFixed(4), pw: sk[3].powered, on: sk[3].on, st: +(await st(page)).energy.stored.toFixed(3) }); }
    const q1 = (await sockets(page))[5].progress;
    const s2 = await st(page);
    mess('B39 mit Pylon: Fortschritt %/s, starved, Verlauf', [+(((q1 - q0) / 4) * 100).toFixed(3), s2.energy.starved, samples]);
    // M3.1 (ersetzt F2): Pylon bleibt an und teilt sich die Einnahme mit dem Bau → keine Sackgasse, Bau läuft weiter.
    // Einnahme-Teilung in Ruhe (Abwehr vor: Schild Gewicht 2, Wartung 1): Bau bekommt ⅓ von 0,5 E/s = 0,167 E/s → 0,833 %/s
    expect(samples.every((x) => x.on === true && x.pw === true)).toBe(true);
    const shareMaint = TUNING.energy.baseIncome * TUNING.energy.priority.weights[2] / (TUNING.energy.priority.weights[1] + TUNING.energy.priority.weights[2]);
    expect(Math.abs(((q1 - q0) / 4) * 100 - (shareMaint / TUNING.build.buildings.windmill.cost) * 100)).toBeLessThanOrEqual(0.05);
  });

  test('B42: 0 ≤ stored ≤ capacity in jedem Frame (10 min Zufalls-Skript, wechselnde Zeitfaktoren)', async ({ page }) => {
    test.setTimeout(1_200_000);
    test.skip(!!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    await page.setViewportSize({ width: 320, height: 180 });
    const errors = await boot(page);
    const res = await page.evaluate(() => {
      const d = (window as any).__driftholm;
      let seed = 12345;
      const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      const types = ['windmill', 'generator', 'turret', 'pylon'];
      const variants = ['crystal', 'glut'];
      const steps = ['slow', 'normal', 'fast'];
      let frames = 0, violations = 0, minS = 1e9, maxOver = -1e9, worst = '';
      const actions: Record<string, number> = {};
      const act = (k: string) => { actions[k] = (actions[k] ?? 0) + 1; };
      // Figur in den Turm 0 setzen, damit gefeuert werden kann
      const s0 = d.sockets()[0];
      const len = Math.hypot(s0.x, s0.z);
      d.teleport(s0.x - (s0.x / len) * 3.4, s0.y + 3, s0.z - (s0.z / len) * 3.4);
      d.advance(90, 1 / 60);
      d.press('KeyE'); d.advance(1, 1 / 60); d.release('KeyE'); d.advance(30, 1 / 60);
      const inTurret = d.state().mode === 'turret';
      let firing = false;
      while (true) {
        const s = d.state();
        if (s.time >= 600) break;
        if (frames % 20 === 0) {
          const r = rnd();
          const sock = 2 + Math.floor(rnd() * 6);
          if (r < 0.25) { d.build(sock, types[Math.floor(rnd() * 4)], variants[Math.floor(rnd() * 2)], { free: rnd() < 0.3, instant: rnd() < 0.2 }); act('build'); }
          else if (r < 0.4) { d.demolish(sock, { instant: rnd() < 0.3 }); act('demolish'); }
          else if (r < 0.5) { d.damage(sock, Math.floor(rnd() * 200)); act('damage'); }
          else if (r < 0.6) { d.repair(sock); act('repair'); }
          else if (r < 0.68) { d.setTimeScale(steps[Math.floor(rnd() * 3)], { instant: rnd() < 0.5 }); d.setReserve(6); act('time'); }
          else if (r < 0.74) { d.togglePylon(sock); act('pylon'); }
          else if (r < 0.8) { d.setWind(rnd() < 0.3 ? null : rnd()); act('wind'); }
          else if (r < 0.84) { d.setEnergy(rnd() < 0.5 ? 0 : rnd() * 300); act('setEnergy'); }
          else if (r < 0.92 && inTurret) { firing = !firing; if (firing) d.press('Mouse0'); else d.release('Mouse0'); act('fire'); }
          else if (r < 0.96) { d.giveRelic(types[Math.floor(rnd() * 4)], variants[Math.floor(rnd() * 2)], 1); act('relic'); }
          else { d.demolish(Math.floor(rnd() * 2), { instant: true }); d.build(Math.floor(rnd() * 2), 'turret', 'crystal', { instant: true, free: true }); act('turretSwap'); }
        }
        d.advance(1, 1 / 60);
        frames++;
        const e = d.state().energy;
        if (!(e.stored >= 0) || !(e.stored <= e.capacity + 1e-9)) { violations++; if (!worst) worst = JSON.stringify({ frames, stored: e.stored, cap: e.capacity }); }
        minS = Math.min(minS, e.stored);
        maxOver = Math.max(maxOver, e.stored - e.capacity);
      }
      d.release('Mouse0');
      return { frames, violations, minS, maxOver, worst, actions, inTurret, time: d.state().time };
    });
    mess('B42 Zufalls-Skript', res);
    expect(res.time).toBeGreaterThanOrEqual(600);
    expect(res.violations).toBe(0);
    expect(errors).toEqual([]);
  });

  test('B13: Vermessung Kamerahöhe/Neigung/FOV, Sockel im Bild (5 Seitenverhältnisse × 4 Blickrichtungen)', async ({ page }) => {
    test.setTimeout(300_000);
    test.skip(!!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    await boot(page);
    await placeSafe(page);
    const rows: S[] = [];
    for (const [w, h] of [[1280, 720], [1024, 768], [640, 360], [844, 390], [390, 844]]) {
      await page.setViewportSize({ width: w, height: h });
      await adv(page, 2);
      for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        await call(page, 'setCameraYaw', yaw);
        await adv(page, 2);
        await tap(page, 'Digit1'); await adv(page, 40);
        const s = await st(page);
        const q = s.camera.quaternion;
        const pitch = (Math.asin(-(2 * (q.y * q.z - q.w * q.x))) * 180) / Math.PI;
        const inside = s.buildView.points.every((p: S) => p.x > 0 && p.x < w && p.y > 0 && p.y < h);
        rows.push({ vp: `${w}x${h}`, yaw: +yaw.toFixed(2), height: s.buildView.height, pitch: +pitch.toFixed(2), fov: s.camera.fov, inside });
        await tap(page, 'Escape'); await adv(page, 40);
      }
    }
    mess('B13 Vermessung', rows);
    for (const r of rows) {
      expect(Math.abs(r.pitch + 68)).toBeLessThanOrEqual(1);
      expect(r.fov).toBeCloseTo(50, 1);
      expect(r.inside).toBe(true);
    }
  });

  test('Explorativ: kaputte/fremde Speicherstände → Start ohne Fehler, frischer oder bereinigter Stand', async ({ page }) => {
    test.setTimeout(600_000);
    test.skip(!!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    const cases: [string, string][] = [
      ['kaputtes JSON', '{kaputt'],
      ['leerer String', ''],
      ['null', 'null'],
      ['Zahl', '42'],
      ['Array', '[1,2,3]'],
      ['String', '"hallo"'],
      ['fremdes Objekt', JSON.stringify({ foo: 'bar', highscore: 99 })],
      ['Version 99', JSON.stringify({ version: 99, energy: 50 })],
      ['Version 2 ohne Felder', JSON.stringify({ version: 2 })],
      ['Version 2 falsche Typen', JSON.stringify({ version: 2, time: 'x', energy: {}, belt: 5, collected: 'H1', sockets: {} })],
      ['Version 2 Sockel-ID 99', JSON.stringify({ version: 2, time: 1, energy: 50, belt: [], collected: [], sockets: [{ id: 99, state: 'ready', type: 'turret', variant: 'crystal' }] })],
      ['Version 2 unbekannter Gebäudetyp', JSON.stringify({ version: 2, time: 1, energy: 50, belt: [], collected: [], sockets: [{ id: 2, state: 'ready', type: 'rakete', variant: 'crystal' }] })],
      ['Version 2 Müll im Gürtel/dropped', JSON.stringify({ version: 2, time: 1, energy: 1e9, belt: [{ key: 'foo:bar', n: 2 }, { key: 'windmill:crystal', n: -4 }, 'x', null, { key: 'turret:glut', n: 2.7 }], dropped: [{ key: 'pylon:crystal', x: 'a' }, null], collected: ['H1', 'XX', 7], crystalReturns: [{ key: 'nix', remaining: 3 }], sockets: [] })],
      ['Version 2 negative Energie/Zeit', JSON.stringify({ version: 2, time: -50, energy: -20, belt: [], collected: [], sockets: [] })],
      ['Version 1 kaputt', JSON.stringify({ version: 1, inventory: 'x' })],
    ];
    const rows: S[] = [];
    for (const [name, raw] of cases) {
      await boot(page);
      await page.evaluate(([k, v]) => localStorage.setItem(k, v), [TUNING.save.key, raw] as const);
      const warns: string[] = [];
      const onConsole = (m: any) => { if (m.type() === 'warning' || m.type() === 'error') warns.push(m.text()); };
      page.on('console', onConsole);
      const errs = await boot(page, '?test&webgl&save');
      await adv(page, 120);
      const s = await st(page);
      const sk = await sockets(page);
      page.off('console', onConsole);
      const sane = Number.isFinite(s.energy.stored) && s.energy.stored >= 0 && s.energy.stored <= s.energy.capacity && sk.length === 8 && s.belt.slots.length >= 5 && Number.isFinite(s.time) && s.time >= 0;
      rows.push({ name, errs: errs.length, sane, stored: +s.energy.stored.toFixed(1), belt: s.belt.slots.map((x: S) => (x ? `${x.key}×${x.n}` : '-')).join(','), warn: warns.some((w) => w.includes('Spielstand')) });
      expect(errs, name).toEqual([]);
      expect(sane, name).toBe(true);
    }
    mess('Speicherstand-Robustheit', rows);
    await boot(page);
    await call(page, 'clearSave');
  });

  test('F1: manipulierter Stand mit riesigem Stapel (n = 200000) → Start in < 30 s, Stapel gekappt', async ({ page }) => {
    // F1 (docs/qa/M2.md) behoben: Stapel auf max(stackSteps) gekappt, abgelegte Relikte ≤ save.maxDropped
    test.setTimeout(180_000);
    await boot(page);
    await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({
      version: 2, time: 1, energy: 50, belt: [{ key: 'windmill:crystal', n: 200000 }, null, null, null, null], collected: [], sockets: [],
    })), TUNING.save.key);
    const t0 = Date.now();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/?test&webgl&save');
    let ok = true;
    try { await page.waitForFunction(() => !!(window as any).__driftholm, null, { timeout: 30_000 }); } catch { ok = false; }
    const bootMs = Date.now() - t0;
    let dropped = -1, frameMs = -1;
    if (ok) {
      dropped = await page.evaluate(() => (window as any).__driftholm.dropped().length);
      frameMs = await page.evaluate(() => { const d = (window as any).__driftholm; d.stopLoop(); const t = performance.now(); d.advance(5, 1 / 60); return (performance.now() - t) / 5; });
    }
    mess('Riesiger Stapel: Start ok, Startzeit ms, abgelegte Relikte, ms/Frame', [ok, bootMs, dropped, +frameMs.toFixed(1)]);
    if (ok) { await page.evaluate(() => (window as any).__driftholm.clearSave()); }
    expect(ok).toBe(true);
    expect(dropped).toBeLessThanOrEqual(TUNING.save.maxDropped);
    expect(errors).toEqual([]);
  });

  test('Explorativ: Zeitreserve-Grenzfälle (Pause, Zeitlupe→Schnell, Bauansicht, autoSlow mit leerer Reserve)', async ({ page }) => {
    test.setTimeout(300_000);
    test.skip(!!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    const errors = await boot(page);
    await placeSafe(page);
    const R = async () => (await st(page)).reserve;
    const step = async () => (await st(page)).timeScale.step;
    const log: S = {};
    // 1) Pause während Zeitlupe: nichts verbraucht; T in der Pause?
    await tap(page, 'KeyT'); await adv(page, 60);
    const r1 = (await R()).value;
    await tap(page, 'KeyP'); await adv(page, 120);
    const r2 = (await R()).value;
    await tap(page, 'KeyT'); await adv(page, 30); // T in der Pause
    const stepInPause = await step();
    const r3 = (await R()).value;
    await tap(page, 'KeyP'); await adv(page, 60);
    log.pause = { vorPause: +r1.toFixed(3), nachPause2s: +r2.toFixed(3), stufeNachTInPause: stepInPause, reserveNachTInPause: +r3.toFixed(3), stufeNachFortsetzen: await step(), reserveNach1s: +(await R()).value.toFixed(3) };
    expect(Math.abs(r2 - r1)).toBeLessThan(1e-6);
    // 2) Zeitlupe → Schnell direkt: kein Verbrauch, kein Aufladen bei 3×; danach Normal lädt nach 1,5 s
    await call(page, 'setTimeScale', 'normal', { instant: true });
    await call(page, 'setReserve', 4);
    await tap(page, 'KeyT'); await adv(page, 30);
    const a0 = (await R()).value;
    await tap(page, 'KeyG');
    const afterG = await step();
    await adv(page, 30); // Rampe läuft (0,3 → 3)
    const a1 = (await R()).value;
    await adv(page, 180);
    const a2 = (await R()).value;
    await tap(page, 'KeyG'); // → Normal
    await adv(page, 60);
    const a3 = (await R()).value;
    await adv(page, 120);
    const a4 = (await R()).value;
    log.slowToFast = { stufeNachG: afterG, r_vorG: +a0.toFixed(3), r_nach0_5s: +a1.toFixed(3), r_nach3_5s: +a2.toFixed(3), r_normal1s: +a3.toFixed(3), r_normal3s: +a4.toFixed(3) };
    expect(afterG).toBe('fast');
    expect(a0 - a1).toBeLessThanOrEqual(0.5 / 60 * 30); // höchstens Übergangsverbrauch
    expect(Math.abs(a2 - a1)).toBeLessThan(1e-6);
    expect(a4).toBeGreaterThan(a3);
    // 3) Bauansicht während Zeitlupe: Reserve läuft weiter ab, leer → Normal, Ansicht bleibt offen und bedienbar
    await call(page, 'setTimeScale', 'normal', { instant: true });
    await call(page, 'setReserve', 2);
    await tap(page, 'KeyT'); await adv(page, 2);
    await tap(page, 'Digit1'); await adv(page, 40);
    let s = await st(page);
    const viewOpen = s.buildView.open;
    let frames = 0;
    while ((await step()) === 'slow' && frames < 400) { await adv(page, 5); frames += 5; }
    s = await st(page);
    log.buildView = { offen: viewOpen, zeitlupeEndeNachS: +((frames + 42) / 60).toFixed(2), stufe: s.timeScale.step, ansichtNochOffen: s.buildView.open, toast: s.hud.toast, reserve: +s.reserve.value.toFixed(3) };
    expect(viewOpen).toBe(true);
    expect(s.timeScale.step).toBe('normal');
    expect(s.buildView.open).toBe(true);
    // Bauen klappt noch
    await tap(page, 'Enter'); await adv(page, 2);
    await tap(page, 'Mouse0'); await adv(page, 40);
    log.buildView.gebaut = (await sockets(page)).some((x: S) => x.state === 'building');
    if ((await st(page)).buildView.open) { await tap(page, 'Escape'); await adv(page, 40); }
    // 4) autoSlow 'always' mit Reserve 0,5 (unter Mindestwert): Ansicht öffnet trotzdem? Zeitlupe?
    await call(page, 'giveRelic', 'windmill', 'crystal', 1);
    await page.evaluate(() => { (window as any).__driftholm.tuning.build.view.autoSlow = 'always'; });
    await call(page, 'setReserve', 0.5);
    await tap(page, 'Digit1'); await adv(page, 5);
    s = await st(page);
    log.autoSlowLeer = { offen: s.buildView.open, stufe: s.timeScale.step, autoSlowed: s.buildView.autoSlowed };
    await tap(page, 'Escape'); await adv(page, 40);
    log.autoSlowLeer.stufeNachSchliessen = await step();
    // 5) autoSlow 'always', Reserve läuft in der Ansicht leer → nach Schließen Normal (nicht Zeitlupe/Schnell)
    await call(page, 'setReserve', 1.5);
    await tap(page, 'Digit1'); await adv(page, 120);
    s = await st(page);
    log.autoSlowAbgelaufen = { stufeInAnsicht: s.timeScale.step, autoSlowed: s.buildView.autoSlowed };
    await tap(page, 'Escape'); await adv(page, 40);
    log.autoSlowAbgelaufen.stufeNachSchliessen = await step();
    await page.evaluate(() => { (window as any).__driftholm.tuning.build.view.autoSlow = 'combat'; });
    // 6) Zeitlupe zu Beginn mit exakt 1,0 s Reserve erlaubt, 0,99 verweigert
    await call(page, 'setTimeScale', 'normal', { instant: true });
    await call(page, 'setReserve', 1.0); await tap(page, 'KeyT');
    const at1 = await step();
    await call(page, 'setTimeScale', 'normal', { instant: true });
    await call(page, 'setReserve', 0.99); await tap(page, 'KeyT');
    const at099 = await step();
    log.grenze = { bei1_0: at1, bei0_99: at099 };
    // 7) Touch-Feld Zeitlupe mit leerer Reserve
    await call(page, 'setTimeScale', 'normal', { instant: true });
    await call(page, 'setReserve', 0.2); await tap(page, 'TouchTimeSlow');
    log.grenze.touchLeer = await step();
    // 8) Gebäudemenü + Zeitlupe, dann Menü zu → Verbrauch wieder an (schon im 6.6-Test); Tod während Zeitlupe
    await call(page, 'setReserve', 6);
    await tap(page, 'KeyT'); await adv(page, 10);
    await call(page, 'teleport', 0, -100, 0); await adv(page, 60);
    s = await st(page);
    log.tod = { tot: s.player.dead, stufe: s.timeScale.step, reserve: +s.reserve.value.toFixed(3) };
    await adv(page, 400);
    s = await st(page);
    log.tod.nachRespawn = { tot: s.player.dead, stufe: s.timeScale.step, reserve: +s.reserve.value.toFixed(3) };
    mess('Zeitreserve-Grenzfälle', log);
    expect(at1).toBe('slow');
    expect(at099).toBe('normal');
    // R4/H4: Zeitlupe verweigert → autoSlowed bleibt false, Ansicht offen in 1×
    expect(log.autoSlowLeer).toMatchObject({ offen: true, stufe: 'normal', autoSlowed: false, stufeNachSchliessen: 'normal' });
    // H2: Tod während Zeitlupe → Normal, Respawn-Warten verbraucht keine Reserve
    expect(log.tod.stufe).toBe('normal');
    expect(log.tod.nachRespawn.reserve).toBeGreaterThan(5);
    expect(log.grenze.touchLeer).toBe('normal');
    expect(errors).toEqual([]);
  });
});
