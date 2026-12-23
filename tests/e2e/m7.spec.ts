/**
 * M7 Stufe 1 – Desktop (docs/specs/M7-sturmguertel.md 20.2): T1 Startbildschirm 1280×720 (A1–A3), T2 Karte mit Tastatur ohne
 * Sturmgut (A4, A6), T3 Böen (A9, A10, A17; Gleiter-Versatz, Figur am Boden/in der Luft), Wolkenmeer bleibt still.
 */
import { test, expect } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { SHOTS, type S, boot, st, adv, advUntil, call, log, tap, press, release } from './m3-qa-helpers';
import { gustTiming, gustWarning, startScreen, toStormBelt } from './m7-helpers';

test.use({ viewport: { width: 1280, height: 720 } });

test('T1 1280x720: Startbildschirm ohne ?test (A1–A3)', async ({ page }) => {
  test.setTimeout(120_000);
  await startScreen(page, '1280x720', false);
});

test('T2: Karte mit Tastatur – Reiter gesperrt bis M3, Q/Tab blättern, E legt ab (A4, A6)', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await boot(page);
  await call(page, 'setEnergy', 300);
  await call(page, 'winMission', 'm2');
  await call(page, 'travelTo', 'E', { instant: true });
  await adv(page, 2);
  expect(await call(page, 'openMap')).toBe(true);
  await adv(page, 2);
  await tap(page, 'Tab');
  let s: S = await st(page);
  expect(s.map.sheet, 'gesperrt: Tab blättert nicht').toBe('cloud');
  expect(s.map.sheets).toEqual([{ id: 'cloud', open: true }, { id: 'storm', open: false }, { id: 'ember', open: false }]); // M9: dritter Reiter
  await tap(page, 'Escape');
  await call(page, 'winMission', 'm3');
  await adv(page, 30);
  expect(await call(page, 'openMap')).toBe(true);
  await adv(page, 2);
  await tap(page, 'Tab');
  s = await st(page);
  expect(s.map.sheet).toBe('storm');
  expect(s.map.open).toBe(true);
  await page.screenshot({ path: `${SHOTS}/m7-map-storm-1280x720.png` });
  await tap(page, 'KeyQ');
  expect((await st(page)).map.sheet).toBe('cloud');
  // E auf der Karte = Ablegen, nicht „Blatt weiter“; F per A/D wählen (Randknoten)
  for (let i = 0; i < 6 && (await st(page)).map.selected !== 'F'; i++) await tap(page, 'KeyD');
  s = await st(page);
  expect(s.map.selected).toBe('F');
  expect(s.map.info.lines.join(' ')).toContain('Sturm: Böen');
  await tap(page, 'KeyE');
  s = await st(page);
  expect(s.map.open).toBe(false);
  expect((await call(page, 'travelState')).trip?.leg).toBe('E-F');
  // Region wechselt mit der Abfahrt ins Sturmblatt: Stufe 1
  await adv(page, 2);
  expect((await st(page)).storm.level).toBe(1);
  expect(errors).toEqual([]);
});

test('T3: Böen im Sturmgürtel – Wimpel, Schlierenwand, Zeiten, Gleiter, Figur (A9, A10, A17)', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = await boot(page);
  // A9: Wolkenmeer still, auch forceGust wirkt dort nicht
  let s: S = await st(page);
  expect(s.storm.level).toBe(0);
  expect(s.storm.region).toBe('cloud');
  await call(page, 'forceGust', 250, 2);
  await adv(page, 200);
  s = await st(page);
  expect(s.storm.gust.phase).toBe('idle');
  expect(s.storm.gust.count).toBe(0);
  expect(s.storm.fog.near).toBe(180);
  await toStormBelt(page);
  await gustWarning(page, '1280x720');
  await advUntil(page, "s.storm.gust.phase === 'idle'", 600);
  await gustTiming(page);
  // Figur in der Luft (Sprung, dann Jetpack): 2 ± 0,05 m/s² bei Stufe 2
  await call(page, 'forceGust', 250, 2);
  await advUntil(page, "s.storm.gust.phase === 'blow' && s.storm.gust.env >= 1", 400);
  await press(page, 'Space');
  await adv(page, 12);
  s = await st(page);
  await release(page, 'Space');
  log('Figur Luft', { grounded: s.player.grounded, gust: s.storm.player.gust, y: s.player.y });
  expect(s.player.grounded).toBe(false);
  expect(Math.abs(s.storm.player.gust - TUNING.storm.levels[2].airAccel)).toBeLessThanOrEqual(0.05);
  await advUntil(page, "s.storm.gust.phase === 'idle' && s.player.grounded", 600);
  // Gleiter: Querversatz in Schubrichtung (nach 70°), Rollimpuls fängt das Auto-Level ab
  await call(page, 'gliderBoard');
  expect(await advUntil(page, "s.glider.state === 'flying'", 300)).toBeGreaterThan(0);
  await call(page, 'gliderInput', {});
  await call(page, 'forceGust', 250, 2);
  await advUntil(page, "s.storm.gust.phase === 'blow'", 400);
  await adv(page, Math.round(TUNING.storm.gust.duration * 60) - 2);
  s = await st(page);
  const d = s.storm.glider, ux = s.storm.gust.ux, uz = s.storm.gust.uz;
  const along = d.driftX * ux + d.driftZ * uz, across = Math.abs(d.driftX * -uz + d.driftZ * ux);
  log('Gleiter-Versatz', { driftX: d.driftX, driftZ: d.driftZ, along, across });
  // v = ∫a dt über die Böe (Anstieg/Abfall je 0,5 s) ≈ 6 · 2,5 = 15 m/s
  expect(along).toBeGreaterThan(12);
  expect(across).toBeLessThan(0.5);
  await adv(page, 6 * 60);
  s = await st(page);
  expect(Math.hypot(s.storm.glider.driftX, s.storm.glider.driftZ)).toBeLessThan(1);
  expect(errors).toEqual([]);
});

test('Review 2: Sturm-Glanz der Gegner wirkt auch unter ?art=neu und färbt nur die Rümpfe', async ({ page }) => {
  test.setTimeout(120_000);
  for (const q of ['?test&webgl', '?test&webgl&art=neu']) {
    const errors = await boot(page, q);
    let s: S = await st(page);
    expect(s.storm.enemyRim.level).toBe(0);
    await toStormBelt(page);
    await adv(page, 2);
    s = await st(page);
    log(`Sturm-Glanz ${q}`, s.storm.enemyRim);
    expect(s.storm.enemyRim.art).toBe(q.includes('art=neu'));
    expect(s.storm.enemyRim.level).toBeGreaterThan(0.3);
    expect(s.storm.enemyRim.others).toBe(0);
    expect(errors).toEqual([]);
  }
});
