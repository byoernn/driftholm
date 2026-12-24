/**
 * M9 Stufe 1 (docs/specs/M9-glutriff.md 21/22): T1 Freischaltung → Epilog → Karte → Randknoten → H→I → Kapitel-Tafel (A1, A2, A5);
 * T2 Glutriff: Sicht/Licht, Flaute, Gleiter- und Figur-Thermik, Bomben über warmer Luft, Kreiderand (A6–A8, A11, A12; ohne Stoß
 * und Glocke); T4 Steigfund auf H–I und Hochfund I2 zu Fuß (A17, A18).
 */
import { test, expect, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { SHOTS, type S, adv, advUntil, boot, call, launch, log, press, release, st } from './m3-qa-helpers';
import { atEyeDone, riffColumn, toAshHarbor, toEpilog } from './m9-helpers';

const Q = '?test&webgl';
const C2 = TUNING.campaign.chapter2, E = TUNING.ember;

async function t1(page: Page, label: string) {
  const errors = await boot(page, Q);
  let s: S = await st(page);
  // A1 vorher: Reiter gesperrt, Randknoten I mit Schloss
  expect(s.map.sheets.find((q: S) => q.id === 'ember').open).toBe(false);
  // A1 nachher: Epilog mit glimmender letzter Zeile und Zusatzzeile
  s = await toEpilog(page);
  await page.waitForTimeout(2200);
  s = await st(page);
  expect(s.epilog.rows).toContain(C2.epilogNew);
  const ep = await page.evaluate(() => {
    const g = document.querySelector('#panel .ep-glow') as HTMLElement | null, n = document.querySelector('#panel .ep-new') as HTMLElement | null;
    return { glow: g?.innerText ?? '', glowColor: g ? getComputedStyle(g).color : '', news: n?.innerText ?? '' };
  });
  expect(ep.glow).toBe(TUNING.campaign.lines[TUNING.campaign.lines.length - 1]);
  // Einblendung per CSS-Übergang (Echtzeit) – auf langsamen CI-Läufern noch unterwegs: bis 8 s warten
  await expect.poll(() => page.evaluate(() => { const g = document.querySelector('#panel .ep-glow') as HTMLElement | null; return g ? getComputedStyle(g).color : ''; }), { timeout: 8000 }).toBe('rgb(255, 138, 60)');
  void ep.glowColor;
  expect(ep.news).toBe(C2.epilogNew);
  await page.screenshot({ path: `${SHOTS}/m9-epilog-${label}.png` });
  // „Zur Himmelskarte“ ⇒ Blatt 2, Randknoten I pulsiert 6 s, Schloss weg
  await page.locator('#panel .pn-btn').nth(1).click();
  await adv(page, 2);
  s = await st(page);
  expect(s.map.open).toBe(true);
  expect(s.map.sheet).toBe('storm');
  expect(s.map.pulse).toBe('I');
  expect(s.map.teaser).toBe(true);
  expect(await page.evaluate(() => !!document.querySelector('#skymap .sm-edge.pulse'))).toBe(true);
  await page.screenshot({ path: `${SHOTS}/m9-karte-puls-${label}.png` });
  await adv(page, Math.round((C2.teaserPulseTime - 1) * 60));
  expect((await st(page)).map.pulse).toBe('I');
  await adv(page, 90);
  s = await st(page);
  expect(s.map.pulse).toBeNull();
  expect(s.ember.campaign.pulseSeen).toBe(true);
  // I wählbar von H (Randknoten: 1. Tipp wählt)
  expect(await call(page, 'mapEdgeTap', 'I')).toBe(true);
  await adv(page, 15);
  s = await st(page);
  expect(s.map.selected).toBe('I');
  expect(s.map.info.canGo).toBe(true);
  // A2: erste Abfahrt H → I – Kapitel-Tafel 3,5 s ± 1 Bild
  expect(await call(page, 'mapConfirm')).toBe('');
  const open = await advUntil(page, 's.ember.chapter.open', 10);
  expect(open).toBeGreaterThanOrEqual(0);
  await page.waitForTimeout(500);
  const box = await page.evaluate(() => { const r = document.getElementById('chapter')!.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, text: document.getElementById('chapter')!.innerText }; });
  expect(box.text).toContain(C2.chapterTitle);
  expect(box.text).toContain(C2.chapterLine);
  const vw = page.viewportSize()!;
  expect(box.x >= 0 && box.x + box.w <= vw.width && box.y >= 0 && box.y + box.h <= vw.height).toBe(true);
  await page.screenshot({ path: `${SHOTS}/m9-kapitel-${label}.png` });
  const frames = await advUntil(page, '!s.ember.chapter.open', 400);
  log(`T1 Kapitel-Tafel ${label}`, { frames: frames + 1, box });
  expect(Math.abs(frames + 1 - C2.titleTime * 60)).toBeLessThanOrEqual(1);
  s = await st(page);
  expect(s.ember.chapter.shown, 'Tafel nach Ablauf aus dem DOM').toBe(false);
  expect(await page.locator('#chapter').isVisible()).toBe(false);
  expect(s.ember.campaign.titleSeen).toBe(true);
  expect(s.ember.region).toBe('ember');
  expect(await call(page, 'musicLead')).toBe('reed');
  // Ankunft an I: Flaute-Hinweis
  expect(await call(page, 'skipTravel')).toBe(true);
  // Q1: zuerst „Aschhafen erreicht“, danach (nicht überschrieben) der Flaute-Hinweis
  await advUntil(page, `s.hud.toast && s.hud.toast.includes('erreicht')`, 60 * 12, 5);
  await advUntil(page, `s.hud.toast && s.hud.toast.includes('Flaute')`, 60 * 12, 5);
  s = await st(page);
  expect(s.ember.level).toBe(1);
  // A5: von I aus J frei, K erst nach Mission 6
  expect(await call(page, 'openMap')).toBe(true);
  expect(s.map.sheets.find((q: S) => q.id === 'ember').open).toBe(true);
  await call(page, 'mapTap', 'K');
  await adv(page, 15);
  s = await st(page);
  expect(s.map.sheet).toBe('ember');
  expect(s.map.info.canGo).toBe(false);
  expect(s.map.info.blocked).toContain('Gesperrt');
  await call(page, 'mapTap', 'J');
  await adv(page, 15);
  s = await st(page);
  expect(s.map.info.canGo).toBe(true);
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${SHOTS}/m9-karte-blatt3-${label}.png` });
  await call(page, 'closeMap');
  // einmal je Spielstand: zweite Abfahrt H → I ohne Tafel
  expect(await call(page, 'travelTo', 'H', { instant: true })).toBe('');
  expect(await call(page, 'travelTo', 'I')).toBe('');
  await adv(page, 30);
  expect((await st(page)).ember.chapter.open).toBe(false);
  expect(errors).toEqual([]);
}

async function chapterSkip(page: Page) {
  const errors = await boot(page, Q);
  await atEyeDone(page);
  expect(await call(page, 'travelTo', 'I')).toBe('');
  await advUntil(page, 's.ember.chapter.open', 10);
  await adv(page, 40);
  await press(page, 'KeyE');
  await adv(page, 1);
  await release(page, 'KeyE');
  await adv(page, 1);
  const s: S = await st(page);
  expect(s.ember.chapter.open).toBe(false);
  expect(s.ember.chapter.shown).toBe(false);
  expect(s.ember.campaign.titleSeen).toBe(true);
  expect(errors).toEqual([]);
}

async function t2(page: Page, label: string) {
  const errors = await boot(page, Q);
  let s: S = await toAshHarbor(page);
  // A12: Sicht nach 4 s, Gegner mit Randglanz
  await adv(page, Math.ceil(E.blendTime * 60) + 2);
  s = await st(page);
  expect(s.storm.fog.near).toBeCloseTo(E.fog[1].near, 0);
  expect(s.storm.fog.far).toBeCloseTo(E.fog[1].far, 0);
  expect(s.storm.fog.sun).toBeCloseTo(E.fog[1].sun, 2);
  expect(s.storm.enemyRim.level).toBeGreaterThan(0);
  // A11: Flaute
  expect(s.ember.wind).toBeGreaterThanOrEqual(E.windMin);
  expect(s.ember.wind).toBeLessThanOrEqual(E.windMax);
  expect(s.ember.columns.filter((c: S) => c.on).length).toBeGreaterThanOrEqual(3);
  expect(s.ember.view.columns).toBeGreaterThanOrEqual(3);
  const col = riffColumn(s);
  const base = col.bottom - E.thermal.riff.bottom;
  // A7: Gleiter im Kern – Steigrate nähert sich 9 m/s, Geschwindigkeit unverändert
  await launch(page);
  const sp = TUNING.glider.speedMin;
  // M10: 6 s, mindestens 6 τ (playerTau) – sonst ist die Steigrate noch nicht angekommen
  for (let k = 0; k < Math.ceil(12 * Math.max(1, E.thermal.glider.playerTau)); k++) {
    // im Kern halten: alle 0,5 s zurücksetzen (Flug nach −z, 5 m je 0,5 s; Höhe und Steigen bleiben)
    const y = (await st(page)).glider.y;
    await call(page, 'gliderPose', { x: col.x, z: col.z + 3.5, y, yaw: 0, pitch: 0, bank: 0, speed: sp, targetSpeed: sp });
    await adv(page, 30);
  }
  s = await st(page);
  log(`T2 Gleiter ${label}`, { lift: s.ember.glider.lift, speed: s.glider.speed, vy: s.glider.vy });
  expect(s.ember.glider.inColumn).toBe(true);
  expect(Math.abs(s.ember.glider.lift - E.thermal.glider.lift)).toBeLessThanOrEqual(0.1);
  expect(s.glider.speed).toBeCloseTo(sp, 1);
  await page.screenshot({ path: `${SHOTS}/m9-saeule-gleiter-${label}.png` });
  await call(page, 'gliderExit');
  await adv(page, 10);
  // A8: Figur in der Luft im Kern – + figure.lift m/s, Jetpack-Verbrauch × 0,35
  await call(page, 'teleport', col.x, base + 20, col.z);
  await adv(page, 180);
  s = await st(page);
  log(`T2 Figur ${label}`, { vy: s.player.vy, lift: s.ember.figure.lift, y: s.player.y });
  expect(s.player.grounded).toBe(false);
  expect(Math.abs(s.player.vy - E.thermal.figure.lift)).toBeLessThanOrEqual(0.05);
  expect(s.ember.figure.lift).toBeCloseTo(E.thermal.figure.lift, 3);
  await press(page, 'Space');
  await adv(page, 20);
  const f0 = (await st(page)).player.fuel;
  await adv(page, 60);
  s = await st(page);
  await release(page, 'Space');
  expect(s.player.jetpack).toBe(true);
  const burn = f0 - s.player.fuel;
  log(`T2 Jetpack ${label}`, { burn, vy: s.player.vy });
  expect(burn).toBeCloseTo(TUNING.jetpack.burnPerSec * E.thermal.figure.jetBurnMul, 2);
  // Bomben über warmer Luft: Fallbeschleunigung × 0,45
  await call(page, 'teleport', 0, base + 3, 6);
  await adv(page, 30);
  await call(page, 'dropBomb', { x: col.x, z: col.z, y: base + 28 });
  await adv(page, 60);
  const b = (await call(page, 'bombs'))[0];
  expect(b.vy).toBeCloseTo(-TUNING.enemies.bomb.gravity * E.thermal.bombGravMul, 0);
  // Bombenkreis mit Kreiderand (über der Heimatinsel)
  await call(page, 'dropBomb', { x: 8, z: 6, y: base + 28 });
  await adv(page, 12);
  s = await st(page);
  expect(s.ember.view.chalk).toBeGreaterThan(0);
  expect(errors).toEqual([]);
}

async function t4(page: Page, label: string) {
  const errors = await boot(page, Q);
  await atEyeDone(page);
  // A17: Steigfund auf H–I – Säule 220 m voraus, seitlich 50–80 m, Bündel steigt 2,5 m/s von −40 m
  expect(await call(page, 'travelTo', 'I', { event: 'updraft' })).toBe('');
  await advUntil(page, 's.ember.updraft !== null', 60 * 120, 5);
  let s: S = await st(page);
  const U = TUNING.travel.updraft, a = 60 * Math.PI / 180, fx = Math.cos(a), fz = Math.sin(a);
  const u = s.ember.updraft;
  const along = u.col.x * fx + u.col.z * fz, lat = Math.abs(-u.col.x * fz + u.col.z * fx);
  const base = riffColumn(s) ? riffColumn(s).bottom - E.thermal.riff.bottom : u.y - U.start;
  log(`T4 Steigfund ${label}`, { along, lat, y: u.y, keys: u.keys, toast: s.hud.toast });
  expect(along).toBeGreaterThan(U.ahead - 6);
  expect(along).toBeLessThanOrEqual(U.ahead + 0.5);
  expect(lat).toBeGreaterThanOrEqual(U.lateral[0] - 0.5);
  expect(lat).toBeLessThanOrEqual(U.lateral[1] + 0.5);
  expect(u.keys[0]).toBe(U.firstKey);
  expect(s.ember.view.bundle).toBe(true);
  const y0 = u.y;
  await adv(page, 600);
  s = await st(page);
  expect(s.ember.updraft.y - y0).toBeGreaterThan(U.rise * 10 - 1);
  expect(s.ember.updraft.y - y0).toBeLessThan(U.rise * 10 + 1);
  void base;
  // Fanghaken: Gleiter fliegt in die Säule zum Bündel
  await launch(page);
  s = await st(page);
  await call(page, 'gliderPose', { x: s.ember.updraft.x - 2, y: s.ember.updraft.y, z: s.ember.updraft.z, yaw: 0, pitch: 0, speed: TUNING.glider.speedMin });
  await adv(page, 2);
  s = await st(page);
  expect(s.ember.updraft.hooked).toBe(true);
  await page.screenshot({ path: `${SHOTS}/m9-steigfund-${label}.png` });
  // Ankunft ⇒ abgeliefert (vent:crystal im Gürtel)
  await call(page, 'gliderExit');
  expect(await call(page, 'skipTravel')).toBe(true);
  await adv(page, 5);
  s = await st(page);
  const keys = s.belt.slots.filter((q: S) => q).map((q: S) => q.key);
  log(`T4 Gürtel ${label}`, keys);
  expect(keys).toContain('vent:crystal');
  // A18: Hochfund I2 zu Fuß – Sprung + Jetpack in der Nadelsäule
  const r = (await call(page, 'relics')).find((q: S) => q.id === 'I2');
  let sx = 0, sz = 0, ground: number | null = null;
  for (let k = 0; k < 12 && ground === null; k++) {
    const a = k * Math.PI / 6;
    sx = r.x + Math.cos(a) * 5.5; sz = r.z + Math.sin(a) * 5.5;
    const g = await call(page, 'groundAt', sx, sz);
    if (g !== null && g > r.y - 30) ground = g;
  }
  expect(ground).not.toBeNull();
  await call(page, 'teleport', sx, ground! + 1.5, sz);
  await adv(page, 40);
  await call(page, 'setYaw', Math.atan2(-(r.x - sx), -(r.z - sz)));
  await press(page, 'Space');
  let got = false;
  // Jetpack bis knapp unter die Nadelspitze, dann loslassen (die Säule trägt weiter, + figure.lift m/s) und hinübersteuern;
  // M10: Loslasshöhe aus Auftrieb und Gehtempo (5,5 m hinüber, während die Säule weiter hebt)
  const releaseBelow = 1 + E.thermal.figure.lift * 5.5 / TUNING.player.walkSpeed;
  let over = false;
  for (let i = 0; i < 80 && !got; i++) {
    await adv(page, 8);
    s = await st(page);
    if (!over && s.player.y > r.y - releaseBelow) { over = true; await release(page, 'Space'); await press(page, 'KeyW'); }
    got = (await call(page, 'relics')).find((q: S) => q.id === 'I2').collected;
  }
  await release(page, 'Space'); await release(page, 'KeyW');
  log(`T4 Hochfund ${label}`, { got, y: s.player.y, relicY: r.y });
  expect(got).toBe(true);
  expect(errors).toEqual([]);
}

/** A18 per Haken: Gleiter streift die Nadelspitze ⇒ Hochfund im Gürtel */
async function hookHigh(page: Page) {
  const errors = await boot(page, Q);
  await toAshHarbor(page);
  const r = (await call(page, 'relics')).find((q: S) => q.id === 'K1' || q.id === 'I2');
  expect(r.id).toBe('I2');
  await launch(page);
  // Anflug waagrecht knapp über Fundhöhe (die Säule hebt beim Einflug), 6 m vor der Nadel, Flugrichtung −z
  await call(page, 'gliderPose', { x: r.x, y: r.y + 0.5, z: r.z + 6, yaw: 0, pitch: 0, bank: 0, speed: TUNING.glider.speedMin, targetSpeed: TUNING.glider.speedMin });
  for (let i = 0; i < 9; i++) {
    await adv(page, 10);
    const g = (await st(page)).glider;
    if (process.env.M9_DEBUG) log('haken', { st: g.state, p: [g.x, g.y, g.z].map((v: number) => +v.toFixed(1)), r: [r.x, r.y, r.z].map((v: number) => +v.toFixed(1)) });
  }
  const s: S = await st(page);
  expect((await call(page, 'relics')).find((q: S) => q.id === 'I2').collected).toBe(true);
  expect(s.belt.slots.filter((q: S) => q).map((q: S) => q.key)).toContain('hailTower:glut');
  expect(errors).toEqual([]);
}

test.describe('M9 Stufe 1 – Desktop 1280×720', () => {
  test('T4b Hochfund mit dem Fanghaken', async ({ page }) => { test.setTimeout(180_000); await hookHigh(page); });
  test('T1 Freischaltung, Epilog, Karte, Kapitel-Tafel, Freigaben', async ({ page }) => { test.setTimeout(240_000); await t1(page, 'desktop'); });
  test('T1b Kapitel-Tafel mit Taste überspringbar', async ({ page }) => { test.setTimeout(180_000); await chapterSkip(page); });
  test('T2 Glutriff: Sicht, Flaute, Thermik Gleiter/Figur, Bomben', async ({ page }) => { test.setTimeout(240_000); await t2(page, 'desktop'); });
  test('T4 Steigfund und Hochfund', async ({ page }) => { test.setTimeout(240_000); await t4(page, 'desktop'); });
});
