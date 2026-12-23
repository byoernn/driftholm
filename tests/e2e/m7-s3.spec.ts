/**
 * M7 Stufe 3 – E2E (docs/specs/M7-sturmguertel.md 7, 20.2 T5, TT2): Mission 4 „Gewitterwacht“ am Laternenfels G – Beginn mit
 * Ruhe und Laterne 0/6, Hinweis, Funke aus einer Ladung bei Vorrang Wartung (Lichtbogen, Kammer), Wellenzeile „Laterne n/6“,
 * volle Laterne ⇒ Schlusswelle (Stufe 3), Niederlage ⇒ „Welle wiederholen“ mit Funkenstand, Sieg ⇒ Lichtsäule; Lesbarkeit der Blitze
 * (Kontrastkante, Abdunkeln, Leuchtring). Touch: Wellenzeile und Ladungszeile überlappen nichts. Screenshots
 * `tests/e2e/screenshots/m7-s3-*`.
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { SHOTS, type S, boot, st, adv, advUntil, call, log } from './m3-qa-helpers';
import { overlap, type R } from './m6-helpers';

const M4 = TUNING.missions.m4, SS = TUNING.storm.strike;
const strip = <T extends object>(d: T) => { const { defaultBrowserType: _d, ...rest } = d as T & { defaultBrowserType?: string }; void _d; return rest; };

/** Mission 3 gewonnen, Ankunft am Laternenfels G ⇒ Mission 4 beginnt (Ruhe) */
async function toLantern(page: Page) {
  await call(page, 'winMission', 'm3');
  expect(await call(page, 'travelTo', 'G', { instant: true })).toBe('');
  await adv(page, 2);
  const s: S = await st(page);
  expect(s.mission.id).toBe('m4');
  expect(s.mission.phase).toBe('calm');
  expect(s.mission.lantern).toMatchObject({ sparks: 0, auto: 0, final: false, finalDue: false, need: M4.lanternNeed, open: true });
  expect(s.storm.region).toBe('storm');
  return s;
}

/** Blick von der Figur auf die Laterne */
async function lookAtLantern(page: Page) {
  const s: S = await st(page);
  const L = s.lantern, pl = s.player;
  await call(page, 'setCameraYaw', Math.atan2(-(L.x - pl.x), -(L.z - pl.z)));
  await adv(page, 20);
}

/** HUD-Zeile überlappt keine anderen Bedienelemente */
async function noOverlap(page: Page, sel: string, label: string) {
  const boxes = await page.evaluate((sel) => {
    const box = (e: Element) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
    const me = document.querySelector(sel)!;
    const others = ['#belt', '#energy', '#heart-medal', '#prio', '#touch .tb', '#touch button', '#wave-line', '#time-display', '#wind-pennant', '#gust-touch', '#score-box']
      .flatMap((q) => [...document.querySelectorAll(q)])
      .filter((e) => e !== me && !me.contains(e) && !e.contains(me))
      .filter((e) => { const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0 && r.width > 0 && r.height > 0; })
      .map((e) => ({ id: (e.id || e.className || e.tagName).toString().slice(0, 30), ...box(e) }));
    return { me: box(me), others };
  }, sel);
  const vw = page.viewportSize()!;
  expect(boxes.me.x >= -0.5 && boxes.me.x + boxes.me.w <= vw.width + 0.5, `${label}: ${sel} im Bild`).toBe(true);
  for (const o of boxes.others) expect(overlap(boxes.me as R, o as R), `${label}: ${sel} überlappt ${o.id}`).toBe(false);
}

/** T5: ganze Gewitterwacht im Schnelldurchlauf */
async function gewitterwacht(page: Page, label: string, touch: boolean) {
  const errors = await boot(page);
  await toLantern(page);
  let s: S = await st(page);
  expect(s.hud.waveText).toContain(`Laterne 0/${M4.lanternNeed}`);
  if (!touch) expect(s.hud.waveText).toContain('Gewitterwacht');
  // Blitzfänger (Glut: 2 Ladungen) auf Sockel 2, zwei Ladungen, Vorrang Wartung ⇒ zwei Funken (auch in der Ruhe)
  await call(page, 'setEnergy', 300);
  expect(await call(page, 'build', 2, 'lightningRod', 'glut', { instant: true, free: true })).toBeTruthy();
  await adv(page, 2);
  await call(page, 'setPriority', 'defense');
  expect(await call(page, 'setCharges', 2, 2)).toBe(true);
  await adv(page, 30);
  s = await st(page);
  expect(s.mission.lantern.sparks).toBe(0);
  await lookAtLantern(page);
  await call(page, 'setPriority', 'maintenance');
  await advUntil(page, 's.mission.lantern.sparks >= 1', 120);
  await adv(page, 6);
  await page.screenshot({ path: `${SHOTS}/m7-s3-funke-${label}.png` });
  await advUntil(page, 's.mission.lantern.sparks >= 2', 120);
  s = await st(page);
  expect(s.mission.lantern.sparks).toBe(2);
  expect(s.rods.list[0].charges).toBe(0);
  expect(s.hud.waveText).toContain(`Laterne 2/${M4.lanternNeed}`);
  await noOverlap(page, '#wave-line', `${label} Wellenzeile`);
  await page.screenshot({ path: `${SHOTS}/m7-s3-ruhe-${label}.png` });
  // Laterne voll (Debug) ⇒ Toast, Schlusswelle nach der laufenden Ruhe
  expect(await call(page, 'setLantern', M4.lanternNeed)).toBe(true);
  await adv(page, 4);
  s = await st(page);
  expect(s.mission.lantern).toMatchObject({ sparks: M4.lanternNeed, finalDue: true, final: false, open: false });
  expect(s.hud.waveText).toContain('Schlusswelle');
  await call(page, 'setMissionPhase', 'warning');
  await adv(page, Math.ceil(TUNING.storm.blendTime * 60) + 30);
  s = await st(page);
  expect(s.mission.phase).toBe('warning');
  expect(s.mission.lantern.final).toBe(true);
  expect(s.storm.level).toBe(3);
  expect(s.hud.waveText).toContain('Schlusswelle');
  await noOverlap(page, '#wave-line', `${label} Schlusswelle`);
  // Lesbarkeit: Blitzmal auf Turm 0 – Himmel dunkelt kurz vor dem Einschlag ab, Leuchtring beim Einschlag
  { const q = (await call(page, 'sockets'))[0], pl = (await st(page)).player; await call(page, 'setCameraYaw', Math.atan2(-(q.x - pl.x), -(q.z - pl.z))); await adv(page, 20); }
  expect(await call(page, 'forceStrike', { socket: 0 })).toBe(true);
  const gloom = await advUntil(page, 's.storm.gloom > 0.05', Math.round(SS.warn * 60) + 10);
  expect(gloom).toBeGreaterThanOrEqual(0);
  await page.screenshot({ path: `${SHOTS}/m7-s3-blitzmal-${label}.png` });
  await advUntil(page, 's.storm.strike.phase !== "warn"', 120);
  await adv(page, 1);
  await page.screenshot({ path: `${SHOTS}/m7-s3-einschlag-${label}.png` });
  s = await st(page);
  expect(s.storm.flashes.dropped + s.storm.flashes.shown).toBeGreaterThan(0);
  // Niederlage ⇒ „Welle wiederholen“: Checkpoint der Vorwarnung mit Funkenstand
  await advUntil(page, 's.mission.phase === "attack"', 60 * 40);
  await call(page, 'setHeartHp', 0);
  await advUntil(page, "s.hud.overlay === 'defeat'", 600);
  await page.screenshot({ path: `${SHOTS}/m7-s3-niederlage-${label}.png` });
  expect(await call(page, 'defeatChoice', 'retry')).toBe(true);
  await adv(page, 10);
  s = await st(page);
  expect(s.mission.phase).toBe('warning');
  expect(s.mission.lantern).toMatchObject({ sparks: M4.lanternNeed, final: true });
  // Schlusswelle überstehen ⇒ Sieg „Das Licht hält“, Lichtsäule
  await advUntil(page, 's.mission.phase === "attack"', 60 * 40);
  for (let i = 0; i < 40; i++) {
    await call(page, 'killAllEnemies');
    await adv(page, 60);
    s = await st(page);
    if (s.mission.phase !== 'attack') break;
  }
  expect(s.mission.phase).toBe('won');
  expect(s.mission.missionsWon).toContain('m4');
  await page.waitForTimeout(300);
  expect(await page.locator('#panel').innerText()).toContain(M4.victoryTitle);
  await page.screenshot({ path: `${SHOTS}/m7-s3-sieg-${label}.png` });
  await call(page, 'victoryChoice', 'continue');
  await adv(page, 30);
  await lookAtLantern(page);
  await page.screenshot({ path: `${SHOTS}/m7-s3-lichtsaeule-${label}.png` });
  log(`T5 ${label}`, { wave: s.hud.waveText, lantern: s.mission.lantern });
  expect(errors).toEqual([]);
}

test.describe('M7 Stufe 3 – Desktop 1280×720', () => {
  test.use({ viewport: { width: 1280, height: 720 } });
  test('T5: Gewitterwacht – Funke aus Ladung, Laterne voll, Schlusswelle, Welle wiederholen, Sieg', async ({ page }) => {
    test.setTimeout(300_000);
    await gewitterwacht(page, '1280x720', false);
  });
});

test.describe('M7 Stufe 3 – Touch quer', () => {
  test.use(strip(devices['Pixel 7 landscape'] ?? { ...devices['Pixel 7'], viewport: { width: 863, height: 360 } }));
  test('TT2 pixel7-quer: Gewitterwacht', async ({ page }) => {
    test.setTimeout(300_000);
    await gewitterwacht(page, 'pixel7-quer', true);
  });
  test('TT2 640x360: Gewitterwacht', async ({ page }) => {
    test.setTimeout(300_000);
    await page.setViewportSize({ width: 640, height: 360 });
    await gewitterwacht(page, '640x360', true);
  });
});

test.describe('M7 Stufe 3 – Touch hoch', () => {
  test.use(strip(devices['Pixel 7']));
  test('TT2 pixel7-hoch: Gewitterwacht', async ({ page }) => {
    test.setTimeout(300_000);
    await gewitterwacht(page, 'pixel7-hoch', true);
  });
});
