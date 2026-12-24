/**
 * M9 Stufe 4b (docs/specs/M9-glutriff.md 9, 21/22): T8 Mission 9 „Kalte Siegel“ – Start am Glutriff-Kern über die Karte, Hinweis,
 * Wellenzeile „Siegel n/3“, Durchflug des Gleiters von unten durch den Ostring schließt das Siegel, von oben nicht; alle Siegel ⇒
 * Schlusswelle ⇒ Sieg. T3 Schwingenhalle: Bau, Nachbau 6 s statt 20 s. Aufnahmen (M9_SHOTS=<Verzeichnis>): Siegelring, Wächter, Halle.
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { type S, adv, advUntil, boot, call, log, st } from './m3-qa-helpers';

const Q = '?test&webgl';
const M9 = TUNING.missions.m9, HG = TUNING.build.buildings.hangar;
const ENV = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const DIR = ENV.M9_SHOTS && !ENV.CI ? ENV.M9_SHOTS : '';
const strip = <T extends object>(d: T) => { const { defaultBrowserType: _d, ...rest } = d as T & { defaultBrowserType?: string }; void _d; return rest; };

/** Kampagne bis Mission 8 gewonnen, Insel am Glutriff-Kern (M); Mission 9 über die Karte beginnen */
async function startM9(page: Page) {
  expect(await call(page, 'winMission', 'm4')).toBe(true);
  expect(await call(page, 'travelTo', 'H', { instant: true })).toBe('');
  expect(await call(page, 'winMission', 'm8')).toBe(true);
  await adv(page, 4);
  let s: S = await st(page);
  expect(s.voyage.node).toBe('M');
  expect(await call(page, 'mapOpen')).toBe(true);
  await adv(page, 10);
  expect(await call(page, 'mapTap', 'M')).toBe(true);
  await adv(page, 10);
  const ms: S = await call(page, 'mapState');
  expect(ms.info.canGo).toBe(true);
  expect(ms.info.button).toBe('Mission beginnen');
  expect(await call(page, 'mapConfirm')).toBe('');
  await adv(page, 10);
  s = await st(page);
  expect(s.mission.id).toBe('m9');
  expect(s.mission.phase).toBe('calm');
  return s;
}

/** Gleiter besteigen und unter bzw. über Ring i stellen (Steigflug bzw. Sinkflug durch die Mitte) */
async function throughRing(page: Page, i: number, up: boolean) {
  const p: S = await call(page, 'sealPos', i);
  let s: S = await st(page);
  if (s.mode !== 'glider') {
    expect(await call(page, 'gliderBoard')).toBe(true);
    await adv(page, 20);
  }
  const yaw = Math.atan2(-p.x, -p.z);
  await call(page, 'gliderPose', { x: p.x, y: p.y + (up ? -4 : 4), z: p.z, yaw, pitch: up ? 1.2 : -1.2, speed: 18, targetSpeed: 18 });
  for (let k = 0; k < 60; k++) {
    await adv(page, 2);
    s = await st(page);
    if (up ? s.glider.y > p.y + 3 : s.glider.y < p.y - 3) break;
  }
  return s;
}

test.describe('M9 Stufe 4b: Mission 9 Kalte Siegel und Schwingenhalle', () => {
  test('T8 Siegel: Durchflug von unten schließt, von oben nicht; drei Siegel ⇒ Schlusswelle ⇒ Sieg', async ({ page }) => {
    test.setTimeout(300_000);
    const errors = await boot(page, Q);
    let s = await startM9(page);
    expect(s.hud.toast ?? '').toContain('Siegel');
    expect(s.mission.seals.closed).toBe(0);
    await call(page, 'setEnemyAI', false);
    // von oben durch den Ostring: kein Siegel
    s = await throughRing(page, 0, false);
    expect(s.mission.seals.east).toBe(false);
    // von unten: Siegel zu
    s = await throughRing(page, 0, true);
    log('T8 Ost', { y: s.glider.y, seals: s.mission.seals, toast: s.hud.toast });
    expect(s.mission.seals.east).toBe(true);
    expect(s.mission.seals.closed).toBe(1);
    // Toast „Siegel geschlossen“ (ggf. nach dem Gleiter-Hinweis aus der Warteschlange)
    expect(await advUntil(page, "String(s.hud.toast).includes('Siegel geschlossen')", 60 * 8, 10)).toBeGreaterThanOrEqual(0);
    await call(page, 'gliderExit');
    await adv(page, 4);
    // restliche Siegel (Debug) ⇒ Schlusswelle nach finalDelay ⇒ Sieg
    expect(await call(page, 'closeSeal', 'south')).toBe(true);
    expect(await call(page, 'closeSeal', 'north')).toBe(true);
    await adv(page, 4);
    s = await st(page);
    expect(s.mission.seals.closed).toBe(3);
    expect(s.mission.seals.finalDue).toBe(true);
    expect(await advUntil(page, "s.mission.phase === 'attack'", 60 * (M9.finalDelay + TUNING.waves.warningTime + 5), 10)).toBeGreaterThanOrEqual(0);
    s = await st(page);
    expect(s.mission.seals.final).toBe(true);
    for (let k = 0; k < 40 && s.mission.phase !== 'won'; k++) { await call(page, 'killAllEnemies'); await adv(page, 60); s = await st(page); }
    expect(s.mission.phase).toBe('won');
    expect(s.mission.missionsWon).toContain('m9');
    expect(s.hud.overlay).toBe('victory');
    await expect(page.locator('#panel')).toContainText(M9.victoryTitle);
    expect(errors).toEqual([]);
  });

  test('T3 Schwingenhalle: Bau aus dem Relikt, Nachbau 6 s statt 20 s, Gleiter-HP', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = await boot(page, Q);
    await startM9(page);
    const socks: S[] = await call(page, 'sockets');
    const free = socks.findIndex((q) => q.state === 'empty');
    expect(await call(page, 'build', free, 'hangar', 'crystal', { instant: true, free: true })).toBeTruthy();
    await adv(page, 4);
    expect((await call(page, 'sockets'))[free].type).toBe('hangar');
    // zweite Halle nicht möglich
    const other = (await call(page, 'sockets') as S[]).findIndex((q) => q.state === 'empty');
    expect(await call(page, 'build', other, 'hangar', 'crystal', { free: true })).toBeFalsy();
    // Gleiter zerstören ⇒ Nachbau mit der Halle
    expect(await call(page, 'gliderBoard')).toBe(true);
    await adv(page, 30);
    await call(page, 'gliderDamage', 999);
    await adv(page, 10);
    let s: S = await st(page);
    expect(s.glider.saved).toBe('rebuilding');
    expect(s.glider.rebuildLeft).toBeLessThanOrEqual(HG.rebuildTime + 0.01);
    expect(await advUntil(page, "s.glider.saved === 'docked'", 60 * (HG.rebuildTime + 3), 10)).toBeGreaterThanOrEqual(0);
    s = await st(page);
    expect(s.glider.maxHp).toBe(TUNING.glider.hp);
    expect(errors).toEqual([]);
  });
});

for (const [device, use] of [['desktop', {}], ['pixel7', strip(devices['Pixel 7 landscape'] ?? devices['Pixel 7'])]] as const) {
  for (const art of ['neu', 'alt'] as const) {
    test.describe(`M9 Stufe 4b Aufnahmen ${device} ${art}`, () => {
      test.use({ ...(use as object), deviceScaleFactor: 1 });
      test(`Aufnahmen ${device} ${art}`, async ({ page }) => {
        test.skip(!DIR, 'nur mit M9_SHOTS=<Verzeichnis>');
        test.setTimeout(400_000);
        const shot = async (n: string) => { await page.waitForTimeout(300); await page.screenshot({ path: `${DIR}/${n}-${device}-${art}.png` }); };
        const errors = await boot(page, `?test&webgl&art=${art}`);
        expect(await call(page, 'revealAll')).toBe(true);
        await startM9(page);
        // Halle auf einem freien Sockel
        const socks: S[] = await call(page, 'sockets');
        const free = socks.findIndex((q) => q.state === 'empty');
        await call(page, 'build', free, 'hangar', 'glut', { instant: true, free: true });
        // Bau-Aufdeckung (Stufen) abwarten
        await adv(page, 60 * 8);
        const so: S = (await call(page, 'sockets'))[free];
        const l = Math.hypot(so.x, so.z);
        await call(page, 'photoCam', so.x + (so.x / l) * 9 + (so.z / l) * 4, so.y + 5, so.z + (so.z / l) * 9 - (so.x / l) * 4, so.x, so.y + 1.5, so.z);
        await adv(page, 10);
        await shot('halle');
        // Siegelring Ost (Totale mit Insel) und nah
        const p: S = await call(page, 'sealPos', 0);
        await call(page, 'photoCam', p.x * 1.45, p.y + 12, p.z * 1.45 + 10, p.x * 0.4, p.y - 2, p.z * 0.4);
        await adv(page, 10);
        await shot('siegel-totale');
        await call(page, 'photoCam', p.x + 11, p.y + 4, p.z + 6, p.x, p.y, p.z);
        await adv(page, 10);
        await shot('siegel-nah');
        // Wächter: bis zur ersten Welle, Wächter kreisen im offenen Ring
        await call(page, 'photoCam');
        expect(await advUntil(page, 's.mission.seals.inRing.some(Boolean)', 60 * 160, 30)).toBeGreaterThanOrEqual(0);
        const s: S = await st(page);
        const gi = (s.mission.seals.inRing as boolean[]).findIndex(Boolean);
        const g: S = await call(page, 'sealPos', gi);
        await call(page, 'photoCam', g.x + 12, g.y + 5, g.z + 8, g.x, g.y, g.z);
        await adv(page, 6);
        await shot('waechter');
        await call(page, 'photoCam');
        await call(page, 'closeSeal', 0);
        await adv(page, 20);
        await call(page, 'photoCam', p.x + 11, p.y + 4, p.z + 6, p.x, p.y, p.z);
        await adv(page, 10);
        await shot('siegel-zu');
        await call(page, 'photoCam');
        // HUD mit Wellenzeile
        await adv(page, 10);
        await shot('hud');
        expect(errors).toEqual([]);
      });
    });
  }
}
