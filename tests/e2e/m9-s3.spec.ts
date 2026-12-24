/**
 * M9 Stufe 3 (docs/specs/M9-glutriff.md 7, 21/22): T6 Mission 7 „Hohe Kerne“ am Basaltwald – Ankunft, Hinweis, Wellenzeile,
 * spawnSoarers (Säule, Kreisen, Sturz), Kernraub, Abschuss ⇒ Kern am Schirm, Bergen per Figur, Verlust ⇒ Nachwachsen, drei Kerne ⇒
 * Schlusswelle, Sieg (A15, A20); TT2 (M7) Wellenzeile auf Touch.
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { SHOTS, type S, adv, advUntil, boot, call, log, st } from './m3-qa-helpers';

const Q = '?test&webgl';
const M7 = TUNING.missions.m7, SO = TUNING.enemies.soarer;

/** Kampagne bis Mission 6 gewonnen, Insel sofort an L – Mission 7 beginnt mit der Ruhe */
async function toBasalt(page: Page) {
  expect(await call(page, 'winMission', 'm4')).toBe(true);
  expect(await call(page, 'travelTo', 'H', { instant: true })).toBe('');
  expect(await call(page, 'winMission', 'm6')).toBe(true);
  await adv(page, 2);
  expect(await call(page, 'travelTo', 'K', { instant: true })).toBe('');
  await adv(page, 2);
  expect(await call(page, 'travelTo', 'L', { instant: true })).toBe('');
  await adv(page, 4);
  const s: S = await st(page);
  expect(s.ember.region).toBe('ember');
  return s;
}

async function t6(page: Page, label: string) {
  const errors = await boot(page, Q);
  let s: S = await toBasalt(page);
  expect(s.mission.id).toBe('m7');
  expect(s.mission.phase).toBe('calm');
  expect(s.mission.timer).toBeGreaterThan(M7.calmFirst - 3);
  // V8: zu Beginn glüht nur der erste Kern, die übrigen wachsen in den Ruhen nach (schlummern bis dahin)
  expect(s.mission.cores.list.map((q: S) => q.st)).toEqual(M7.cores.map((c) => (c.ripe > 0 ? 'regrow' : 'needle')));
  expect(await advUntil(page, `(s.hud.toast || '').includes(${JSON.stringify(M7.hint)})`, 60 * 12, 10)).toBeGreaterThanOrEqual(0);
  s = await st(page);
  expect(s.hud.waveText).toContain('Kerne 0/3');
  expect(s.hud.waveText).toContain('Welle 1 in');
  // Nadelsäulen der Kerne
  for (const c of M7.cores) expect(s.ember.columns.some((q: S) => q.id === `L:${c.id}` && q.on)).toBe(true);
  await page.screenshot({ path: `${SHOTS}/m9-m7-ruhe-${label}.png` });
  // Figur birgt Kern 1 (Debug: auf die Nadelspitze stellen)
  const c0 = s.mission.cores.list[0];
  await call(page, 'teleport', c0.x, c0.y + 0.2, c0.z);
  await advUntil(page, 's.mission.cores.got.length === 1', 120, 2);
  s = await st(page);
  expect(s.mission.cores.got).toEqual(['c1']);
  expect(s.hud.waveText).toContain('Kerne 1/3');
  // übrige Kerne auf die Nadeln (Debug; im Spiel reifen sie nach Welle 1–3)
  expect(await call(page, 'setCores', 1)).toBe(true);
  // Welle: Segler in der Säule von Kern 2 kreisen, kippen und stoßen auf den Kern
  await call(page, 'setMissionPhase', 'calm', 1);
  await advUntil(page, 's.mission.phase === "attack"', 60 * 40, 10);
  await call(page, 'killAllEnemies');
  // Automatik aus (die Nadeln stehen in Turmreichweite) – der Segler soll den Raub zeigen
  for (let i = 0; i < TUNING.build.sockets.length; i++) await call(page, 'setTurretAuto', i, false);
  await adv(page, 2);
  const ids: number[] = await call(page, 'spawnSoarers', 1, { column: 'L:c2', phase: 'circle' });
  expect(ids.length).toBe(1);
  await adv(page, 30);
  s = await st(page);
  const so = s.soarers.find((q: S) => q.id === ids[0]);
  expect(so.phase).toBe('circle');
  expect(so.col).toBe('L:c2');
  await page.screenshot({ path: `${SHOTS}/m9-segler-kreisend-${label}.png` });
  // Raub: bis der Segler den Kern trägt
  expect(await advUntil(page, `s.mission.cores.list[1].st === 'carried'`, 60 * 60, 10)).toBeGreaterThanOrEqual(0);
  s = await st(page);
  expect(s.soarers.find((q: S) => q.id === ids[0]).phase).toBe('carry');
  await page.screenshot({ path: `${SHOTS}/m9-kern-geraubt-${label}.png` });
  // Abschuss ⇒ Kern sinkt am Schirm
  await call(page, 'killEnemy', ids[0]);
  await adv(page, 2);
  s = await st(page);
  expect(s.mission.cores.list[1].st).toBe('falling');
  expect(await call(page, 'takeCore', 1)).toBe(true);
  // zweiter Segler: Raub und Entkommen ⇒ Kern verloren, wächst nach 90 s nach
  const id2: number[] = await call(page, 'spawnSoarers', 1, { column: 'L:c3', phase: 'circle' });
  expect(await call(page, 'stealCore', id2[0], 2)).toBe(true);
  await adv(page, Math.round((SO.coreCarry + 1) * 60));
  s = await st(page);
  expect(s.mission.cores.list[2].st).toBe('regrow');
  // Sturz eines Seglers ohne Kern (Ziel Gebäude): Pfeil-Einschlag
  const id3: number[] = await call(page, 'spawnSoarers', 1, { column: 'L:c3', phase: 'dive' });
  expect(id3.length).toBe(1);
  expect(await advUntil(page, `s.darts.darts >= 1`, 60 * 30, 5)).toBeGreaterThanOrEqual(0);
  s = await st(page);
  const sd = s.soarers.find((q: S) => q.id === id3[0]);
  if (sd) expect(['dive', 'pull', 'glide', 'circle']).toContain(sd.phase);
  await page.screenshot({ path: `${SHOTS}/m9-segler-sturz-${label}.png` });
  for (let i = 0; i < TUNING.build.sockets.length; i++) await call(page, 'setTurretAuto', i, true);
  await call(page, 'setHeartHp', TUNING.heart.hp);
  for (let k = 0; k < M7.regrow + 1; k += 10) { await call(page, 'killAllEnemies'); await adv(page, 600); }
  s = await st(page);
  expect(s.mission.cores.list[2].st).toBe('needle');
  // drei Kerne ⇒ Schlusswelle
  expect(await call(page, 'takeCore', 2)).toBe(true);
  // ein Bild weiter, damit die Wellenzeile den neuen Stand zeigt (Ruhe ist mit calmBetween 50 jetzt oft schon da)
  await adv(page, 2);
  // laufende Welle beenden ⇒ Ruhe finalDelay s mit „Schlusswelle“ in der Wellenzeile
  for (let i = 0; i < 60; i++) {
    s = await st(page);
    if (s.mission.cores.finalDue && s.mission.phase === 'calm') break;
    if (s.mission.phase === 'attack') await call(page, 'killAllEnemies');
    await adv(page, 30);
  }
  expect(s.mission.cores.finalDue).toBe(true);
  expect(s.mission.timer).toBeLessThanOrEqual(M7.finalDelay + 0.1);
  expect(s.hud.waveText).toContain('Schlusswelle');
  await advUntil(page, 's.mission.phase === "attack"', 60 * 40, 10);
  s = await st(page);
  expect(s.mission.cores.final).toBe(true);
  expect(s.ember.level).toBe(3);
  for (let i = 0; i < 60; i++) {
    await call(page, 'killAllEnemies');
    await adv(page, 60);
    s = await st(page);
    if (s.mission.phase !== 'attack') break;
  }
  expect(s.mission.phase).toBe('won');
  expect(s.mission.missionsWon).toContain('m7');
  await page.waitForTimeout(300);
  expect(await page.locator('#panel').innerText()).toContain(M7.victoryTitle);
  await page.screenshot({ path: `${SHOTS}/m9-m7-sieg-${label}.png` });
  log(`T6 ${label}`, { wave: s.hud.waveText, darts: s.darts });
  expect(errors).toEqual([]);
}

test.describe('M9 Stufe 3 – Desktop 1280×720', () => {
  test('T6 Mission 7 „Hohe Kerne“: Kerne, Segler, Raub, Schirm, Nachwachsen, Schlusswelle, Sieg', async ({ page }) => { test.setTimeout(420_000); await t6(page, 'desktop'); });
  test('Q7 Randmarker der Segler (von unten) bleiben über der Gürtelleiste', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await boot(page, Q);
    await toBasalt(page);
    await call(page, 'setMissionPhase', 'attack');
    await adv(page, 2);
    await call(page, 'killAllEnemies');
    // Segler tief unter der Insel (keine Säule): Marker zeigen nach unten
    expect((await call(page, 'spawnSoarers', 6)).length).toBeGreaterThan(0);
    await adv(page, 90);
    const belt = await page.evaluate(() => { const b = document.getElementById('belt')!.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; });
    const s: S = await st(page);
    const down = s.hud.markers.filter((m: S) => Math.sin(m.angle) > 0.3);
    log('Q7 Marker', { belt, markers: s.hud.markers });
    expect(down.length, 'Marker nach unten vorhanden').toBeGreaterThan(0);
    for (const m of s.hud.markers) expect(m.y, `Marker ${m.kind} über der Gürtelleiste`).toBeLessThanOrEqual(belt.y);
    expect(errors).toEqual([]);
  });
  test('Q2 nach Sieg M7: L–M öffnet als Passage „Aschestrom“ (Stufe 4a), m8 gilt nicht als gewonnen', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await boot(page, Q);
    await toBasalt(page);
    expect(await call(page, 'winMission', 'm7')).toBe(true);
    await adv(page, 4);
    expect(await call(page, 'mapOpen')).toBe(true);
    await adv(page, 15);
    let ms: S = await call(page, 'mapState');
    expect(ms.reachable).toContain('M');
    expect(await call(page, 'mapTap', 'M')).toBe(true);
    await adv(page, 15);
    ms = await call(page, 'mapState');
    expect(ms.info.canGo).toBe(true);
    expect(ms.info.button).toBe('Mission beginnen');
    expect(ms.info.sub).toContain('Aschestrom');
    expect((await st(page)).voyage.trip).toBeFalsy();
    expect((await st(page)).mission.missionsWon).not.toContain('m8');
    expect(errors).toEqual([]);
  });
});

/** TT2 (M7): Wellenzeile auf Touch kurz („Kerne 0/3 · W1 · 1:30“), keine Überdeckung mit Bedienelementen */
async function tt2(page: Page) {
  const errors = await boot(page, Q);
  await toBasalt(page);
  await adv(page, 10);
  const s: S = await st(page);
  expect(s.hud.waveText).toMatch(/^Kerne 0\/3 · W1 · \d:\d\d$/);
  const wl = (await page.locator('#wave-line').boundingBox())!;
  for (const sel of ['.tbtn', '#belt', '#energy', '#heart-medal']) {
    for (const b of await page.locator(sel).all()) {
      if (!(await b.isVisible())) continue;
      const r = (await b.boundingBox())!;
      const overlap = !(r.x > wl.x + wl.width || r.x + r.width < wl.x || r.y > wl.y + wl.height || r.y + r.height < wl.y);
      expect(overlap, `${sel} überdeckt die Wellenzeile`).toBe(false);
    }
  }
  await page.screenshot({ path: `${SHOTS}/m9-m7-touch.png` });
  expect(errors).toEqual([]);
}
const phoneDev = devices['Pixel 7 landscape'] ?? { ...devices['Pixel 7'], viewport: { width: 863, height: 360 } };
const { defaultBrowserType: _dbt, ...phone } = phoneDev as typeof phoneDev & { defaultBrowserType?: string };
void _dbt;
test.describe('M9 Stufe 3 – Pixel 7 quer', () => {
  test.use(phone);
  test('TT2 (M7) Wellenzeile Hohe Kerne', async ({ page }) => { test.setTimeout(180_000); await tt2(page); });
});
