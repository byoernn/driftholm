/**
 * M9 Stufe 4a (docs/specs/M9-glutriff.md 8, 5.3, 21/22): T7 Mission 8 „Aschestrom“ – Passage L→M (Karte „Mission beginnen“, Hinweis,
 * Welle an der Streckenmarke), Krampe krallt sich fest (Gebäude blockiert, Krallen-Funken), Figur löst sie mit E halten (0,8 s);
 * Ankunft an M = Sieg „Aus der Asche“ mit Steigschlot-Relikt; M–N bleibt gesperrt („Mission 9 – folgt“). Fester Händler am
 * Glimmhang (K): Floß an der Kante, Glut-Ankauf zu station.sellGlut, kein „Weiterfahren“. TT (Touch): Kontextknopf „Lösen“ halten.
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { type S, adv, advUntil, boot, call, log, press, release, st } from './m3-qa-helpers';

const Q = '?test&webgl';
const M8 = TUNING.missions.m8, K = TUNING.enemies.clamp, ST = TUNING.travel.trader.station;
const strip = <T extends object>(d: T) => { const { defaultBrowserType: _d, ...rest } = d as T & { defaultBrowserType?: string }; void _d; return rest; };

/** Kampagne bis Mission 7 gewonnen, Insel am Basaltwald (L) */
async function atBasaltWon(page: Page) {
  expect(await call(page, 'winMission', 'm4')).toBe(true);
  expect(await call(page, 'travelTo', 'H', { instant: true })).toBe('');
  expect(await call(page, 'winMission', 'm7')).toBe(true);
  await adv(page, 4);
  const s: S = await st(page);
  expect(s.voyage.node).toBe('L');
  return s;
}

/** Mission 8 über die Karte beginnen (wie „Mission beginnen“) */
async function startM8(page: Page) {
  expect(await call(page, 'mapOpen')).toBe(true);
  await adv(page, 10);
  expect(await call(page, 'mapTap', 'M')).toBe(true);
  await adv(page, 10);
  const ms: S = await call(page, 'mapState');
  expect(ms.info.canGo).toBe(true);
  expect(ms.info.button).toBe('Mission beginnen');
  expect(await call(page, 'mapConfirm')).toBe('');
  await adv(page, 10);
  const s: S = await st(page);
  expect(s.mission.id).toBe('m8');
  expect(s.voyage.trip?.leg).toBe('L-M');
  return s;
}

/** Figur aufs Gebäude stellen (innerhalb freeRange) */
async function toBuilding(page: Page, socket: number) {
  const so = (await call(page, 'sockets'))[socket];
  const l = Math.hypot(so.x, so.z);
  await call(page, 'teleport', so.x - (so.x / l) * 2.2, so.y + 2, so.z - (so.z / l) * 2.2);
  await adv(page, 60);
}

/** Generator-Sockel der Standard-Insel suchen bzw. bauen */
async function generatorSocket(page: Page) {
  let socks: S[] = await call(page, 'sockets');
  let g = socks.findIndex((q) => q.state === 'ready' && q.type === 'generator');
  if (g < 0) {
    g = socks.findIndex((q) => q.state === 'empty');
    expect(await call(page, 'build', g, 'generator', 'crystal', { instant: true, free: true })).toBeTruthy();
    await adv(page, 2);
    socks = await call(page, 'sockets');
  }
  expect(socks[g].type).toBe('generator');
  return g;
}

test.describe('M9 Stufe 4a: Mission 8 Aschestrom und fester Händler', () => {
  test('T7 Passage L→M: Marke, Krampe krallt sich fest, E halten löst, Ankunft = Sieg mit Schlot-Relikt; M–N gesperrt', async ({ page }) => {
    test.setTimeout(300_000);
    const errors = await boot(page, Q);
    await atBasaltWon(page);
    let s: S = await startM8(page);
    expect(s.mission.phase).toBe('calm');
    expect(await advUntil(page, `(s.hud.toast || '').includes(${JSON.stringify(M8.hint)})`, 60 * 8, 10)).toBeGreaterThanOrEqual(0);
    // Welle 1 erst an der Marke 40 m
    expect(await advUntil(page, "s.mission.phase === 'warning'", 60 * 60, 10)).toBeGreaterThanOrEqual(0);
    s = await st(page);
    expect(s.voyage.trip.dist).toBeGreaterThanOrEqual(M8.list[0].at!);
    expect(s.hud.waveText).toContain('Räuber im Anflug');
    expect(s.hud.waveText).toContain(`/${M8.length} m`);
    expect(await advUntil(page, "s.mission.phase === 'attack'", 60 * (M8.warningTime + 2), 10)).toBeGreaterThanOrEqual(0);
    await call(page, 'killAllEnemies');
    // Krampe direkt aufs Dach des Generators
    const g = await generatorSocket(page);
    const ids: number[] = await call(page, 'spawnClamps', g, { n: 1 });
    expect(ids.length).toBe(1);
    expect(await advUntil(page, 's.clamps.attached.length === 1', 60 * 10, 5)).toBeGreaterThanOrEqual(0);
    s = await st(page);
    expect(s.clamps.attached[0].building).toBe(g);
    expect(s.clamps.blocked).toContain(g);
    expect(s.clamps.drawn.attached).toBeGreaterThanOrEqual(1);
    // Figur hin, E halten (kurz loslassen bricht ab)
    await toBuilding(page, g);
    s = await st(page);
    expect(s.clamps.near).toBe(g);
    expect(s.controls.hint).toContain('Krampe lösen');
    await press(page, 'KeyE');
    await adv(page, Math.round(60 * K.freeHold * 0.5));
    await release(page, 'KeyE');
    await adv(page, 2);
    s = await st(page);
    expect(s.clamps.attached.length).toBe(1);
    await press(page, 'KeyE');
    await adv(page, Math.round(60 * (K.freeHold + 0.2)));
    await release(page, 'KeyE');
    await adv(page, 2);
    s = await st(page);
    expect(s.clamps.attached.length).toBe(0);
    expect(s.clamps.blocked).toEqual([]);
    expect(s.clamps.stats.freed).toBe(1);
    expect(s.clamps.falling).toBeGreaterThanOrEqual(1);
    // Ankunft: Strecke vorrücken – die laufende Welle endet, Sieg mit dem Schlot-Relikt
    await call(page, 'advanceTrip', M8.length);
    expect(await advUntil(page, "s.mission.phase === 'won'", 60 * 30, 10)).toBeGreaterThanOrEqual(0);
    s = await st(page);
    expect(s.voyage.node).toBe('M');
    expect(s.mission.missionsWon).toContain('m8');
    log('T7 Sieg', { toast: s.hud.toast, overlay: s.hud.overlay });
    expect(s.hud.overlay).toBe('victory');
    await expect(page.locator('#panel')).toContainText(M8.victoryTitle);
    // Steigschlot-Relikt (kein Schlot im Besitz) liegt als Belohnung aus
    expect((await call(page, 'dropped')).some((d: S) => d.key === M8.ventRelic)).toBe(true);
    // Stufe 4b: am Glutriff-Kern folgt Mission 9 – erste Schaltfläche beginnt sie
    await expect(page.locator('#panel .pn-btn').first()).toContainText(TUNING.missions.m9.name);
    await page.locator('#panel .pn-btn').first().click();
    await adv(page, 10);
    s = await st(page);
    expect(s.mission.id).toBe('m9');
    expect(s.mission.phase).toBe('calm');
    expect(s.mission.seals.closed).toBe(0);
    expect(errors).toEqual([]);
  });

  test('5.3 fester Händler am Glimmhang: Floß an der Kante, Glut-Ankauf, kein „Weiterfahren“', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = await boot(page, Q);
    expect(await call(page, 'winMission', 'm4')).toBe(true);
    expect(await call(page, 'travelTo', 'H', { instant: true })).toBe('');
    expect(await call(page, 'winMission', 'm6')).toBe(true);
    await adv(page, 2);
    expect(await call(page, 'travelTo', 'K', { instant: true })).toBe('');
    await adv(page, 30);
    await call(page, 'giveRelic', 'generator', 'glut', 2);
    await call(page, 'setEnergy', 0);
    let s: S = await st(page);
    expect(s.station).toBeTruthy();
    expect(s.station.raft.visible).toBe(true);
    const pl = s.station.plank;
    await call(page, 'teleport', pl.x * 0.93, pl.y + 1.2, pl.z * 0.93);
    await adv(page, 60);
    s = await st(page);
    expect(s.station.near).toBe(true);
    await press(page, 'KeyE'); await adv(page, 1); await release(page, 'KeyE'); await adv(page, 2);
    s = await st(page);
    expect(s.station.open).toBe(true);
    log('5.3 Tafel', s.station.rows.map((r: S) => `${r.kind}:${r.label} ${r.sub}${r.enabled ? '' : ` [${r.reason}]`}`));
    expect(s.station.rows.some((r: S) => r.kind === 'continue')).toBe(false);
    const si = s.station.rows.findIndex((r: S) => r.kind === 'sell' && r.key === 'generator:glut');
    expect(si).toBeGreaterThanOrEqual(0);
    expect(s.station.rows[si].sub).toContain(`+${ST.sellGlut} E`);
    const e0 = (await st(page)).energy.stored;
    expect(await call(page, 'traderTap', si)).toBe(true);
    await adv(page, 2);
    s = await st(page);
    expect(s.station.sold).toBe(1);
    log('5.3 Energie', { vorher: e0, nachher: s.energy.stored });
    await page.screenshot({ path: 'test-results/m9-s4-haendler.png' });
    expect(errors).toEqual([]);
  });
});

test.describe('M9 Stufe 4a Touch (Pixel 7)', () => {
  test.use({ ...strip(devices['Pixel 7']) });
  test('TT Kontextknopf „Lösen“ halten löst die Krampe; Knopf im Bild, ≥ 48 px', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = await boot(page, Q);
    await atBasaltWon(page);
    await startM8(page);
    expect(await advUntil(page, "s.mission.phase === 'attack'", 60 * 70, 10)).toBeGreaterThanOrEqual(0);
    await call(page, 'killAllEnemies');
    const g = await generatorSocket(page);
    await call(page, 'spawnClamps', g, { n: 1 });
    expect(await advUntil(page, 's.clamps.attached.length === 1', 60 * 10, 5)).toBeGreaterThanOrEqual(0);
    await toBuilding(page, g);
    const btn = page.locator('#touch .tbtn-interact');
    await expect(btn).toHaveText('Lösen');
    const r = (await btn.boundingBox())!;
    const vp = page.viewportSize()!;
    expect(r.width).toBeGreaterThanOrEqual(48);
    expect(r.height).toBeGreaterThanOrEqual(48);
    expect(r.x >= 0 && r.y >= 0 && r.x + r.width <= vp.width && r.y + r.height <= vp.height).toBe(true);
    // halten: echter Touch-Druck (CDP), Simulation läuft weiter
    const cdp = await page.context().newCDPSession(page);
    const pt = [{ x: r.x + r.width / 2, y: r.y + r.height / 2 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt });
    await adv(page, Math.round(60 * (K.freeHold + 0.2)));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await adv(page, 2);
    const s: S = await st(page);
    expect(s.clamps.attached.length).toBe(0);
    expect(s.clamps.stats.freed).toBe(1);
    expect(errors).toEqual([]);
  });
});
