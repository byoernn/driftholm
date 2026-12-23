/**
 * M7 Stufe 2 – E2E (docs/specs/M7-sturmguertel.md 20.2 T2–T4, TT3; A11–A19, A26): Blitzmal und Einschlag (Gebäude, Boden neben der
 * Figur – Schubs, kein Schaden), Blitzfänger fängt im Radius, Ladung im HUD „⚡n“, Lichtsicherheit (≤ 3 Aufhellungen je s),
 * Sturmgut (Ansage ohne Beidrehen, Bündel, Fanghaken, Abliefern am Steg, Speichern/Laden), Herzstein nie Ziel; Pixel-7-Hochformat:
 * Trefferzähler „Räuber besiegt:“ überlappt kein HUD-Element (Lead-Punkt 2). Screenshots `tests/e2e/screenshots/m7-s2-*`.
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { SHOTS, type S, boot, st, adv, advUntil, call, log } from './m3-qa-helpers';
import { toStormBelt } from './m7-helpers';
import { overlap, type R } from './m6-helpers';

const SS = TUNING.storm.strike, B = TUNING.build.buildings.lightningRod, C = TUNING.travel.cargo;
const strip = <T extends object>(d: T) => { const { defaultBrowserType: _d, ...rest } = d as T & { defaultBrowserType?: string }; void _d; return rest; };

/** Sturmgürtel F, Blitzfänger (Kristall) auf Sockel 2, Sockel 0/1 Türme */
async function rodIsland(page: Page) {
  await toStormBelt(page);
  await call(page, 'setEnergy', 300);
  expect(await call(page, 'build', 2, 'lightningRod', 'crystal', { instant: true, free: true })).toBeTruthy();
  await adv(page, 2);
  const s: S = await st(page);
  expect(s.rods.list.length).toBe(1);
  expect(s.rods.list[0]).toMatchObject({ socket: 2, charges: 0, max: B.charges, radius: B.radius });
  return s;
}

/** T2: Gebäude-Einschlag (Turm außerhalb des Radius), Fang im Radius (Ladung, kein Schaden), HUD ⚡; Boden neben der Figur */
async function strikes(page: Page, label: string) {
  const errors = await boot(page);
  let s = await rodIsland(page);
  const hp1: number = (await call(page, 'sockets'))[1].hp;
  // Turm 1 (−12/6) liegt 25 m vom Mast – nicht im Radius: Blitzmal 2 s, dann Einschlag mit 60 × Härte
  // Blick zum Ziel (Turm 1)
  { const q = (await call(page, 'sockets'))[1], pl = (await st(page)).player; await call(page, 'setCameraYaw', Math.atan2(-(q.x - pl.x), -(q.z - pl.z))); await adv(page, 20); }
  expect(await call(page, 'forceStrike', { socket: 1 })).toBe(true);
  await adv(page, Math.round(SS.warn * 60 * 0.5));
  s = await st(page);
  expect(s.storm.strike.phase).toBe('warn');
  expect(s.storm.strike.target).toMatchObject({ kind: 'building', socket: 1 });
  expect(s.storm.strike.marks).toBeGreaterThanOrEqual(1);
  await page.screenshot({ path: `${SHOTS}/m7-s2-blitzmal-${label}.png` });
  const frames = await advUntil(page, 's.storm.strike.count >= 1', 200);
  expect(Math.abs(frames + Math.round(SS.warn * 30) - SS.warn * 60)).toBeLessThanOrEqual(2);
  s = await st(page);
  expect(s.storm.strike.stats.building).toBe(1);
  expect(s.storm.strike.stats.damage).toBeGreaterThan(0);
  expect((await call(page, 'sockets'))[1].hp).toBeLessThan(hp1);
  expect(s.storm.flashes.strikes).toBeGreaterThanOrEqual(1);
  await adv(page, 3);
  await page.screenshot({ path: `${SHOTS}/m7-s2-einschlag-${label}.png` });
  // Turm 0 (11/−9) liegt 13 m vom Mast: umgelenkt, Mast lädt, Turm bleibt heil
  await advUntil(page, "s.storm.strike.phase !== 'warn'", 60);
  const hp0: number = (await call(page, 'sockets'))[0].hp;
  await call(page, 'setEnergy', 50);
  expect(await call(page, 'forceStrike', { socket: 0 })).toBe(true);
  s = await st(page);
  expect(s.storm.strike.target).toMatchObject({ kind: 'rod', socket: 2, from: 0 });
  await advUntil(page, 's.storm.strike.count >= 2', 200);
  await adv(page, 2);
  s = await st(page);
  expect(s.storm.strike.stats.rod).toBe(1);
  // außerhalb des Kampfs geht die Ladung sofort als Energie in den Speicher (Wartung, +30 E)
  expect(s.rods.list[0].charges).toBe(0);
  expect(s.storm.strike.stats.energy).toBeCloseTo(TUNING.combat.rod.maintenanceE, 3);
  expect((await call(page, 'sockets'))[0].hp).toBe(hp0);
  // Boden 1 m neben der Figur: Schubs, kein Schaden, Herz unverändert
  const heart0 = s.heart.hp;
  const p0 = s.player;
  await advUntil(page, "s.storm.strike.phase !== 'warn'", 60);
  expect(await call(page, 'forceStrike', { x: p0.x + 1, z: p0.z })).toBe(true);
  await advUntil(page, 's.storm.strike.count >= 3', 200);
  await adv(page, 20);
  s = await st(page);
  const moved = Math.hypot(s.player.x - p0.x, s.player.z - p0.z);
  log(`T2 ${label} Schubs`, { moved, dead: s.player.dead });
  expect(moved).toBeGreaterThan(0.5);
  expect(s.player.dead).toBe(false);
  expect(s.heart.hp).toBe(heart0);
  // Lichtsicherheit: nie mehr als 3 Aufhellungen in einem 1-s-Fenster
  const times: number[] = s.storm.flashes.times;
  for (let i = 0; i < times.length; i++) expect(times.filter((t) => t >= times[i] && t < times[i] + 1).length).toBeLessThanOrEqual(SS.maxFlashesPerSec);
  // im Kampf mit Vorrang Abwehr und ohne Räuber in 45 m bleibt die Ladung im Mast: HUD „⚡1“ am aktiven Kreis
  await call(page, 'startWave', 3, { skipWarning: true });
  await call(page, 'setPriority', 'defense');
  await adv(page, 2);
  expect(await call(page, 'setCharges', 2, 1)).toBe(true);
  await adv(page, 2);
  s = await st(page);
  expect(s.rods.total).toBe(1);
  expect(s.rods.hud).toContain('⚡1');
  await page.screenshot({ path: `${SHOTS}/m7-s2-ladung-${label}.png` });
  log(`T2 ${label}`, { stats: s.storm.strike.stats, flashes: s.storm.flashes.shown, rods: s.rods.hud });
  expect(errors).toEqual([]);
}

/** T4/TT3: Sturmgut E→F – Ansage ohne Beidrehen, 3 Bündel voraus, Fanghaken, Abliefern, Speichern/Laden */
async function cargoRun(page: Page, label: string) {
  const errors = await boot(page);
  await call(page, 'setEnergy', 300);
  await call(page, 'winMission', 'm3');
  await call(page, 'travelTo', 'E', { instant: true });
  await adv(page, 30);
  await call(page, 'setEnergy', (await st(page)).energy.capacity);
  expect(await call(page, 'travelTo', 'F', { event: 'cargo' })).toBe('');
  await call(page, 'advanceTrip', 10000);
  expect(await advUntil(page, "s.voyage.trip && s.voyage.trip.event && s.voyage.trip.event.phase === 'active'", 60 * 60, 10)).toBeGreaterThanOrEqual(0);
  let s: S = await st(page);
  expect(s.voyage.trip.status).toBe('sailing');
  expect(s.voyage.trip.event.kind).toBe('cargo');
  expect(s.hud.toast).toContain('Sturmgut voraus');
  expect(s.cargo.parts.length).toBe(C.count);
  expect(s.cargo.parts[0].key).toBe(C.firstKey);
  const near = Math.min(...s.cargo.parts.map((q: S) => Math.hypot(q.x, q.z)));
  log(`T4 ${label} Bündel`, s.cargo.parts.map((q: S) => ({ key: q.key, x: Math.round(q.x), y: Math.round(q.y), z: Math.round(q.z) })));
  expect(near).toBeGreaterThan(C.lateral[0]);
  // Ansicht zum ersten Bündel (Lichtsäule)
  const q0 = s.cargo.parts[0];
  await call(page, 'setCameraYaw', Math.atan2(-q0.x, -q0.z));
  await adv(page, 30);
  await page.screenshot({ path: `${SHOTS}/m7-s2-sturmgut-${label}.png` });
  // Gleiter: an Bündel 0 heran → Haken; Heimflug → Abliefern
  await call(page, 'teleport', 0, 4, 5);
  await adv(page, 10);
  expect(await call(page, 'gliderBoard')).toBe(true);
  await adv(page, 120);
  s = await st(page);
  const b = s.cargo.parts[0];
  await call(page, 'gliderPose', { x: b.x, y: b.y, z: b.z, speed: 10, targetSpeed: 10 });
  await adv(page, 3);
  s = await st(page);
  expect(s.cargo.parts[0].hooked).toBe(true);
  // Speichern/Laden mitten im Sturmgut: laufend bleibt laufend, Haken-Bündel geliefert oder am Haken
  const belt0 = JSON.stringify(s.inventory);
  await call(page, 'gliderHome');
  expect(await advUntil(page, 's.cargo && s.cargo.parts[0].taken', 60 * 90, 10)).toBeGreaterThanOrEqual(0);
  s = await st(page);
  expect(JSON.stringify(s.inventory) !== belt0 || s.vault.slots.some((x: S) => x && x.key === C.firstKey)).toBe(true);
  expect(await call(page, 'save')).toBeTruthy();
  expect(await call(page, 'load')).toBe('loaded');
  await adv(page, 10);
  s = await st(page);
  expect(s.voyage.trip.event.kind).toBe('cargo');
  expect(s.cargo.parts[0].taken).toBe(true);
  expect(s.cargo.parts.filter((q: S) => !q.taken && !q.gone).length).toBe(C.count - 1);
  // Ankunft: Sturmgut verschwindet
  await call(page, 'advanceTrip', 10000);
  await advUntil(page, '!s.voyage.trip', 60 * 60, 10);
  s = await st(page);
  expect(s.cargo).toBeNull();
  expect(errors).toEqual([]);
}

/** Lead-Punkt 2: laufende Mission – „Räuber besiegt:“ überlappt weder Gürtel noch andere HUD-Elemente */
async function scoreNoOverlap(page: Page, label: string) {
  const errors = await boot(page);
  await call(page, 'resumeMission');
  await adv(page, 10);
  const s: S = await st(page);
  expect(s.hud.scoreText).toContain('Räuber besiegt');
  const boxes = await page.evaluate(() => {
    const box = (e: Element) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
    const me = box(document.getElementById('score-box')!);
    const others = ['#belt', '#energy', '#heart-medal', '#prio', '#touch .tb', '#touch button', '#wave-line', '#time-display', '#wind-pennant', '#gust-touch']
      .flatMap((q) => [...document.querySelectorAll(q)])
      .filter((e) => { const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0 && r.width > 0 && r.height > 0; })
      .map((e) => ({ id: (e.id || e.className || e.tagName).toString().slice(0, 30), ...box(e) }));
    return { me, others };
  });
  log(`Zähler ${label}`, boxes);
  await page.screenshot({ path: `${SHOTS}/m7-s2-zaehler-${label}.png` });
  const vw = page.viewportSize()!;
  expect(boxes.me.x >= 0 && boxes.me.x + boxes.me.w <= vw.width).toBe(true);
  for (const o of boxes.others) expect(overlap(boxes.me as R, o as R), `${label}: „Räuber besiegt:“ überlappt ${o.id}`).toBe(false);
  expect(errors).toEqual([]);
}

test.describe('M7 Stufe 2 – Desktop 1280×720', () => {
  test.use({ viewport: { width: 1280, height: 720 } });
  test('T2: Blitzmal, Gebäude-Einschlag, Fang im Radius (⚡), Boden neben der Figur, Lichtsicherheit (A11–A16)', async ({ page }) => {
    test.setTimeout(180_000);
    await strikes(page, '1280x720');
  });
  test('T4: Sturmgut E→F – Ansage, Bündel, Fanghaken, Abliefern, Speichern/Laden (A19, A26)', async ({ page }) => {
    test.setTimeout(240_000);
    await cargoRun(page, '1280x720');
  });
  test('Review 1: ?art=neu – Blitzfänger mit Glaskugel und Spitzen (kein Kraftsäulen-Modell, keine NaN-Lagen)', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await boot(page, '?test&webgl&art=neu');
    for (const v of ['crystal', 'glut'] as const) {
      const sock = v === 'crystal' ? 2 : 4;
      expect(await call(page, 'build', sock, 'lightningRod', v, { instant: true, free: true })).toBeTruthy();
    }
    await adv(page, 2);
    const s: S = await st(page);
    expect(s.rods.list.length).toBe(2);
    for (const r of s.rods.list) {
      log(`Blitzfänger art=neu ${r.variant}`, r.view);
      expect(r.view).not.toBeNull();
      expect(r.view.ok).toBe(true);
      expect(r.view.orbVisible).toBe(true);
      expect(r.view.tips).toBeGreaterThan(0);
      for (const n of [...r.view.orb, ...r.view.tip]) expect(Number.isFinite(n)).toBe(true);
      // Kugel oben am Mast (über dem Sockel), nicht am Boden
      expect(r.view.orb[1]).toBeGreaterThan(B.collider.height * 0.5);
    }
    expect(errors).toEqual([]);
  });

  test('Zähler „Räuber besiegt:“ ohne Überlappung', async ({ page }) => {
    test.setTimeout(120_000);
    await scoreNoOverlap(page, '1280x720');
  });
});

test.describe('M7 Stufe 2 – Touch quer', () => {
  test.use(strip(devices['Pixel 7 landscape'] ?? { ...devices['Pixel 7'], viewport: { width: 863, height: 360 } }));
  test('TT3 pixel7-quer: Blitze und Blitzfänger', async ({ page }) => {
    test.setTimeout(180_000);
    await strikes(page, 'pixel7-quer');
  });
  test('TT3 640x360: Blitze und Blitzfänger', async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 640, height: 360 });
    await strikes(page, '640x360');
  });
  test('TT3 pixel7-quer: Sturmgut', async ({ page }) => {
    test.setTimeout(240_000);
    await cargoRun(page, 'pixel7-quer');
  });
  test('Zähler pixel7-quer / 640x360', async ({ page }) => {
    test.setTimeout(120_000);
    await scoreNoOverlap(page, 'pixel7-quer');
    await page.setViewportSize({ width: 640, height: 360 });
    await adv(page, 4);
    await scoreNoOverlap(page, '640x360');
  });
});

test.describe('M7 Stufe 2 – Touch hoch', () => {
  test.use(strip(devices['Pixel 7']));
  test('TT3 pixel7-hoch: Blitze und Blitzfänger', async ({ page }) => {
    test.setTimeout(180_000);
    await strikes(page, 'pixel7-hoch');
  });
  test('Lead-Punkt 2 pixel7-hoch: „Räuber besiegt:“ überlappt nichts', async ({ page }) => {
    test.setTimeout(120_000);
    await scoreNoOverlap(page, 'pixel7-hoch');
  });
});
