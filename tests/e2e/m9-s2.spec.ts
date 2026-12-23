/**
 * M9 Stufe 2 (docs/specs/M9-glutriff.md 6, 4.3, 21/22): T3 Steigschlot bauen, Klappe (E tippen 1,5 s, Halten = Menü), Säule und
 * Glocke, Speichern (A13, A28 Auszug); T5 Mission 6 „Schlotfeuer“ an J – Ankunft, Hinweis, Wellen mit Flaute, Steigstoß (forcePulse),
 * Niederlage ⇒ Checkpoint, Sieg „Das Feuer hält“ (A9, A10, A19 Auszug).
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { SHOTS, type S, adv, advUntil, boot, call, log, press, release, st, tap } from './m3-qa-helpers';

const Q = '?test&webgl';
const V = TUNING.build.buildings.vent, M6 = TUNING.missions.m6, P = TUNING.ember.pulse;
const SOCK = 6;

/** Kampagne bis Mission 5 gewonnen, Insel sofort an J – Mission 6 beginnt mit der Ruhe */
async function toKettle(page: Page) {
  expect(await call(page, 'winMission', 'm4')).toBe(true);
  expect(await call(page, 'travelTo', 'H', { instant: true })).toBe('');
  expect(await call(page, 'winMission', 'm5')).toBe(true);
  expect(await call(page, 'travelTo', 'I', { instant: true })).toBe('');
  await adv(page, 2);
  expect(await call(page, 'travelTo', 'J', { instant: true })).toBe('');
  await adv(page, 2);
  const s: S = await st(page);
  expect(s.ember.region).toBe('ember');
  return s;
}

/**
 * Figur vor den Schlot stellen – auf den Boden (nearSocket setzt 3 m darüber ab; in der Schlotsäule trüge der Aufwind die Figur
 * nach oben, Spezifikation 10.4 „Aufzug“)
 */
async function nearVent(page: Page, id: number) {
  const so = (await call(page, 'sockets'))[id];
  const l = Math.hypot(so.x, so.z);
  await call(page, 'teleport', so.x - (so.x / l) * 3.2, so.y + 1.0, so.z - (so.z / l) * 3.2);
  await advUntil(page, 's.player.grounded', 120);
  await adv(page, 20);
}

async function t3(page: Page, label: string) {
  const errors = await boot(page, Q);
  await toKettle(page);
  // Steigschlot auf Sockel 6 (Relikt aus dem Gürtel, gratis): Säule baut sich mit der Klappe auf
  await call(page, 'demolish', SOCK, { instant: true });
  await adv(page, 2);
  expect(await call(page, 'build', SOCK, 'vent', 'crystal', { instant: true, free: true })).toBe(true);
  await adv(page, Math.round(V.toggleTime * 60) + 10);
  let s: S = await st(page);
  let v = s.vents.find((q: S) => q.socket === SOCK);
  expect(v).toMatchObject({ variant: 'crystal', open: true, flap: 1 });
  expect(v.output).toBeCloseTo(V.output, 6);
  const col = s.ember.columns.find((c: S) => c.kind === 'vent' && c.on);
  expect(col.core).toBe(V.column.core);
  expect(s.ember.bell.active).toBe(true);
  expect(s.ember.bell.radius).toBe(V.bell);
  // Kontext-Hinweis am Schlot, E tippen ⇒ Klappe zu (1,5 s), keine Säule/Glocke, halbe Erzeugung
  await nearVent(page, SOCK);
  s = await st(page);
  expect(s.nearSocket).toBe(SOCK);
  expect(s.controls.hint).toContain('Klappe');
  await page.screenshot({ path: `${SHOTS}/m9-schlot-offen-${label}.png` });
  await tap(page, 'KeyE');
  await adv(page, Math.round(V.toggleTime * 30));
  s = await st(page);
  v = s.vents.find((q: S) => q.socket === SOCK);
  expect(v.open).toBe(false);
  expect(v.flap).toBeGreaterThan(0.2); expect(v.flap).toBeLessThan(0.8);
  await adv(page, Math.round(V.toggleTime * 30) + 6);
  s = await st(page);
  v = s.vents.find((q: S) => q.socket === SOCK);
  expect(v.flap).toBe(0);
  expect(v.output).toBeCloseTo(V.output * V.closedMul, 6);
  expect(s.ember.columns.some((c: S) => c.kind === 'vent' && c.on)).toBe(false);
  expect(s.ember.bell.active).toBe(false);
  await page.screenshot({ path: `${SHOTS}/m9-schlot-zu-${label}.png` });
  // Halten ⇒ Gebäudemenü mit „Klappe auf“
  await press(page, 'KeyE');
  await adv(page, Math.round(TUNING.build.menuHoldTime * 60) + 6);
  await release(page, 'KeyE');
  await adv(page, 2);
  s = await st(page);
  expect(s.hud.overlay === 'none' && (await page.locator('#bmenu').isVisible())).toBe(true);
  expect(await page.locator('#bmenu').innerText()).toContain('Klappe auf');
  await page.screenshot({ path: `${SHOTS}/m9-schlot-menue-${label}.png` });
  await tap(page, 'Escape');
  await adv(page, 4);
  // Speichern/Laden: Klappe zu bleibt zu
  expect(await call(page, 'save')).toBeTruthy();
  expect(await call(page, 'load')).toBeTruthy();
  await adv(page, 2);
  s = await st(page);
  v = s.vents.find((q: S) => q.socket === SOCK);
  expect(v).toMatchObject({ open: false, flap: 0 });
  // Debug setVent ⇒ wieder offen; höchstens zwei Schlote
  expect(await call(page, 'setVent', SOCK, true)).toBe(true);
  await adv(page, Math.round(V.toggleTime * 60) + 4);
  expect((await st(page)).vents.find((q: S) => q.socket === SOCK).open).toBe(true);
  await call(page, 'demolish', 4, { instant: true });
  await call(page, 'demolish', 5, { instant: true });
  await adv(page, 2);
  expect(await call(page, 'build', 4, 'vent', 'glut', { instant: true, free: true })).toBe(true);
  expect(await call(page, 'build', 5, 'vent', 'crystal', { instant: true, free: true })).toBe(false);
  // außerhalb des Glutriffs: 0,3 E/s, keine Säule
  expect(await call(page, 'travelTo', 'I', { instant: true })).toBe('');
  await adv(page, 2);
  expect(await call(page, 'travelTo', 'H', { instant: true })).toBe('');
  await adv(page, 4);
  s = await st(page);
  expect(s.ember.level).toBe(0);
  expect(s.vents.find((q: S) => q.socket === SOCK).output).toBeCloseTo(V.outsideOutput, 6);
  log(`T3 ${label}`, s.vents);
  expect(errors).toEqual([]);
}

async function t5(page: Page, label: string) {
  const errors = await boot(page, Q);
  // Schlot-Relikt im Gürtel ⇒ Bauhinweis bei der Ankunft
  await call(page, 'giveRelic', 'vent', 'crystal', 1);
  let s: S = await toKettle(page);
  expect(s.mission.id).toBe('m6');
  expect(s.mission.phase).toBe('calm');
  expect(s.mission.timer).toBeGreaterThan(M6.calmFirst - 2);
  expect(s.ember.level).toBe(1);
  expect(await advUntil(page, `(s.hud.toast || '').includes(${JSON.stringify(M6.hintVent)})`, 60 * 12, 10)).toBeGreaterThanOrEqual(0);
  // Schlot bauen (Sockel 6), Ruhe überspringen
  await call(page, 'demolish', SOCK, { instant: true });
  await adv(page, 2);
  expect(await call(page, 'build', SOCK, 'vent', 'crystal', { instant: true, free: true })).toBe(true);
  await call(page, 'setMissionPhase', 'calm', 1);
  await advUntil(page, 's.mission.phase === "attack"', 60 * 40, 10);
  s = await st(page);
  expect(s.ember.level).toBe(2);
  // Flaute W1: Wind um 0,45
  expect(s.energy.wind).toBeLessThan(0.7);
  // Steigstoß an einer Riffsäule: Vorwarnung 2 s ⇒ Stoß
  const id = await call(page, 'forcePulse');
  expect(id).not.toBe('');
  await adv(page, 2);
  s = await st(page);
  expect(s.ember.columns.find((c: S) => c.id === id).pulse).toBe('warn');
  await adv(page, Math.round(P.warn * 60));
  s = await st(page);
  expect(s.ember.columns.find((c: S) => c.id === id).pulse).toBe('blow');
  expect(s.ember.pulses).toBeGreaterThan(0);
  await page.screenshot({ path: `${SHOTS}/m9-stoss-${label}.png` });
  // Wellen 1–3
  for (let w = 0; w < M6.finalWave; w++) {
    for (let i = 0; i < 40 && (await st(page)).mission.phase === 'attack'; i++) { await call(page, 'killAllEnemies'); await adv(page, 60); }
    s = await st(page);
    expect(s.mission.phase).toBe('calm');
    await call(page, 'setMissionPhase', 'calm', 1);
    await advUntil(page, 's.mission.phase === "attack"', 60 * 60, 10);
  }
  // Schlusswelle: Glutstufe 3; Niederlage ⇒ Welle wiederholen (Checkpoint der Vorwarnung)
  s = await st(page);
  expect(s.mission.wavesDone).toBe(M6.finalWave);
  expect(s.ember.level).toBe(3);
  await call(page, 'setHeartHp', 0);
  await advUntil(page, "s.hud.overlay === 'defeat'", 600);
  expect(await call(page, 'defeatChoice', 'retry')).toBe(true);
  await adv(page, 10);
  s = await st(page);
  expect(s.mission.id).toBe('m6');
  expect(s.mission.phase).toBe('warning');
  expect(s.vents.find((q: S) => q.socket === SOCK)).toBeTruthy();
  await advUntil(page, 's.mission.phase === "attack"', 60 * 40, 10);
  for (let i = 0; i < 40; i++) {
    await call(page, 'killAllEnemies');
    await adv(page, 60);
    s = await st(page);
    if (s.mission.phase !== 'attack') break;
  }
  expect(s.mission.phase).toBe('won');
  expect(s.mission.missionsWon).toContain('m6');
  await page.waitForTimeout(300);
  expect(await page.locator('#panel').innerText()).toContain(M6.victoryTitle);
  await page.screenshot({ path: `${SHOTS}/m9-m6-sieg-${label}.png` });
  log(`T5 ${label}`, { wave: s.hud.waveText, pulses: s.ember.pulses });
  expect(errors).toEqual([]);
}

test.describe('M9 Stufe 2 – Desktop 1280×720', () => {
  test('T3 Steigschlot: Bau, Klappe, Menü, Speichern, Höchstzahl, außerhalb', async ({ page }) => { test.setTimeout(240_000); await t3(page, 'desktop'); });
  test('T5 Mission 6 „Schlotfeuer“: Ankunft, Flaute, Steigstoß, Niederlage, Sieg', async ({ page }) => { test.setTimeout(300_000); await t5(page, 'desktop'); });
});

/** TT2 (Auszug): Klappe per Tipp auf den Kontextknopf „Klappe“ (≥ 48 px), Pixel 7 quer */
async function tt2(page: Page) {
  const errors = await boot(page, Q);
  await toKettle(page);
  await call(page, 'demolish', SOCK, { instant: true });
  await adv(page, 2);
  expect(await call(page, 'build', SOCK, 'vent', 'crystal', { instant: true, free: true })).toBe(true);
  await adv(page, Math.round(V.toggleTime * 60) + 4);
  await nearVent(page, SOCK);
  await adv(page, 4);
  const btn = page.locator('.tbtn-interact');
  await expect(btn).toContainText('Klappe');
  const b = (await btn.boundingBox())!;
  expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(47.5);
  await page.screenshot({ path: `${SHOTS}/m9-schlot-touch.png` });
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await adv(page, 10);
  expect((await st(page)).vents.find((q: S) => q.socket === SOCK).open).toBe(false);
  expect(errors).toEqual([]);
}
const phoneDev = devices['Pixel 7 landscape'] ?? { ...devices['Pixel 7'], viewport: { width: 863, height: 360 } };
const { defaultBrowserType: _dbt, ...phone } = phoneDev as typeof phoneDev & { defaultBrowserType?: string };
void _dbt;
test.describe('M9 Stufe 2 – Pixel 7 quer', () => {
  test.use(phone);
  test('TT2 Klappe per Kontextknopf', async ({ page }) => { test.setTimeout(180_000); await tt2(page); });
});
