/**
 * QA M6 – Lesbarkeit der Effekte (docs/qa/M6.md, Spezifikation 12.3) und Effektdichte-Leistung.
 * Messung: dieselbe Szene je Zeitpunkt einmal ohne und einmal mit Effekt (zwei Seiten im gleichen deterministischen Zustand,
 * `stopLoop` + `advance`), Bildschirmausschnitt um den projizierten Effektpunkt, Pixel mit Δ > 24/255 in einem Kanal = „sichtbar“.
 * Pixel 7 quer (863 × 360 CSS-px, DPR 2,625, Touch). Kampfbilder aus echten Wellen (M2 Welle 6, M3 Torwelle) für die Sichtprüfung.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, devices, type Page, type Browser } from '@playwright/test';
import sharp from 'sharp';
import { TUNING } from '../../src/config/tuning';
import { type S, boot, st, adv, advQ, call, log, finishWave } from './m3-qa-helpers';

const CI = !!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI;
const SHOTS = 'tests/e2e/screenshots';
const strip = <T extends object>(d: T) => { const { defaultBrowserType: _d, ...rest } = d as T & { defaultBrowserType?: string }; void _d; return rest; };
/** QA-Tuning-Vorschlag für TUNING.feedback.fx (docs/qa/M6.md, Abschnitt Effekte) */
const PROPOSAL = { flash: { time: 0.14, gain: 2.4, swarmer: 4.5, bomber: 7, bomb: 5.5, air: 3.5 }, smoke: { n: 8, life: 2.4, size: 2.6, color: [0.2, 0.19, 0.2] } };
const P7Q = { ...strip(devices['Pixel 7']), viewport: { width: 863, height: 360 }, screen: { width: 915, height: 412 } };

type V3 = { x: number; y: number; z: number };
/** Weltpunkt → Bildschirm (CSS-px) aus Kameralage, Quaternion und FOV; r = Weltradius → px */
function project(cam: S, p: V3, r: number, W: number, H: number) {
  const q = cam.quaternion, d = { x: p.x - cam.position.x, y: p.y - cam.position.y, z: p.z - cam.position.z };
  // inverse Drehung (konjugiertes Quaternion)
  const qx = -q.x, qy = -q.y, qz = -q.z, qw = q.w;
  const ix = qw * d.x + qy * d.z - qz * d.y, iy = qw * d.y + qz * d.x - qx * d.z, iz = qw * d.z + qx * d.y - qy * d.x, iw = -qx * d.x - qy * d.y - qz * d.z;
  const c = { x: ix * qw + iw * -qx + iy * -qz - iz * -qy, y: iy * qw + iw * -qy + iz * -qx - ix * -qz, z: iz * qw + iw * -qz + ix * -qy - iy * -qx };
  const t = Math.tan((cam.fov * Math.PI) / 360), depth = -c.z;
  return { x: (c.x / depth / (t * (W / H)) + 1) / 2 * W, y: (1 - c.y / depth / t) / 2 * H, r: (r / depth / t) * H / 2, depth };
}
/** Bildschirmpunkt (Anteil 0..1 der Breite/Höhe) in depth m Tiefe → Weltpunkt */
function unproject(cam: S, fx: number, fy: number, depth: number, W: number, H: number): V3 {
  const t = Math.tan((cam.fov * Math.PI) / 360);
  const c = { x: (fx * 2 - 1) * t * (W / H) * depth, y: (1 - fy * 2) * t * depth, z: -depth };
  const q = cam.quaternion;
  // v' = q v q*
  const ix = q.w * c.x + q.y * c.z - q.z * c.y, iy = q.w * c.y + q.z * c.x - q.x * c.z, iz = q.w * c.z + q.x * c.y - q.y * c.x, iw = -q.x * c.x - q.y * c.y - q.z * c.z;
  return {
    x: cam.position.x + ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y,
    y: cam.position.y + iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z,
    z: cam.position.z + iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x,
  };
}
async function raw(page: Page) {
  const png = await page.screenshot();
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height, ch: info.channels, png };
}
/** Unterschied zweier Bilder im Kreis (cx, cy, r in Bild-px): Fläche sichtbar veränderter Pixel, größtes Δ, mittlere Helligkeit vorher/nachher */
function diff(a: Awaited<ReturnType<typeof raw>>, b: Awaited<ReturnType<typeof raw>>, cx: number, cy: number, r: number) {
  let n = 0, vis = 0, max = 0, la = 0, lb = 0, dl = 0;
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(a.w - 1, Math.ceil(cx + r)), y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(a.h - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
    const i = (y * a.w + x) * a.ch;
    let m = 0;
    for (let k = 0; k < 3; k++) m = Math.max(m, Math.abs(a.data[i + k] - b.data[i + k]));
    const LA = 0.2126 * a.data[i] + 0.7152 * a.data[i + 1] + 0.0722 * a.data[i + 2], LB = 0.2126 * b.data[i] + 0.7152 * b.data[i + 1] + 0.0722 * b.data[i + 2];
    n++; la += LA; lb += LB; dl += Math.abs(LB - LA);
    if (m > 24) vis++;
    max = Math.max(max, m);
  }
  return { area: vis, frac: +(vis / Math.max(1, n)).toFixed(3), max, lumBg: Math.round(la / Math.max(1, n)), lumFx: Math.round(lb / Math.max(1, n)), meanDL: +(dl / Math.max(1, n)).toFixed(1) };
}

/** zwei Seiten im gleichen Zustand: Figur bei (0, -7) mit Blick +z */
async function scene(browser: Browser) {
  const ctx = await browser.newContext(P7Q);
  const page = await ctx.newPage();
  const errors = await boot(page);
  await call(page, 'resetSettings');
  await call(page, 'teleport', 0, 4, -7);
  await call(page, 'setCameraYaw', Math.atan2(0, -17));
  await adv(page, 30);
  // Blick 15° nach oben (wie beim Verfolgen eines Bombers): oberes Bilddrittel Himmel
  for (let i = 0; i < 10; i++) { await call(page, 'look', 0, -12); await adv(page, 1); }
  await adv(page, 20);
  return { ctx, page, errors };
}

test.describe('QA M6 – Lesbarkeit der Effekte (Pixel 7 quer)', () => {
  test('QA6-F1 Explosion vor Himmel und vor Gelände: sichtbare Fläche je Zeitpunkt (Blitz, Feuerball, Rauch), Ist gegen QA-Vorschlag', async ({ browser }) => {
    test.fail(true, 'F4 (docs/qa/M6.md): Explosion vor hellem Himmel kaum sichtbar (≈ 2 % des Blitzkreises deutlich verändert)');
    test.setTimeout(240_000);
    const A = await scene(browser), B = await scene(browser);
    const cam0 = (await st(B.page)).camera, vp0 = B.page.viewportSize()!;
    log('QA6-F1 Kamera', { pitch: cam0.pitch, pos: cam0.position });
    const cases = [
      { name: 'Himmel 25 m', p: unproject(cam0, 0.68, 0.36, 25, vp0.width, vp0.height) },
      { name: 'Himmel 50 m', p: unproject(cam0, 0.3, 0.4, 50, vp0.width, vp0.height) },
      { name: 'Gelände 14 m', p: unproject(cam0, 0.62, 0.72, 14, vp0.width, vp0.height) },
    ];
    log('QA6-F1 Orte', cases);
    const out: Record<string, unknown> = {};
    for (const variant of ['ist', 'vorschlag'] as const) {
      if (variant === 'vorschlag') {
        // QA-Vorschlag (nur Laufzeit, kein src-Eingriff): Blitz größer/länger/heller, Rauch dunkler/größer/mehr
        await B.page.evaluate((v) => { const F = (window as any).__driftholm.tuning.feedback.fx; Object.assign(F.flash, v.flash); Object.assign(F.smoke, v.smoke); }, PROPOSAL);
      }
      for (const c of cases) {
        for (const pg of [A.page, B.page]) await advQ(pg, 120);
        const row: Record<string, unknown> = {};
        {
          const cam = (await st(B.page)).camera, vp = B.page.viewportSize()!;
          const ra = await raw(A.page), rb = await raw(B.page), s = ra.w / vp.width;
          const pr = project(cam, c.p, TUNING.feedback.fx.flash.bomber * 1.6, vp.width, vp.height);
          row['0F (ohne Effekt, Rauschen)'] = { ...diff(ra, rb, pr.x * s, pr.y * s, Math.max(40, pr.r * s)), at: [Math.round(pr.x), Math.round(pr.y)], rPx: Math.round(pr.r), depth: +pr.depth.toFixed(1) };
        }
        await call(B.page, 'fxTest', 'explosion', c.p.x, c.p.y, c.p.z);
        let last = 0;
        for (const f of [1, 3, 8, 20, 45, 90]) {
          for (const pg of [A.page, B.page]) await adv(pg, f - last);
          last = f;
          const cam = (await st(B.page)).camera;
          const vp = B.page.viewportSize()!;
          const ra = await raw(A.page), rb = await raw(B.page);
          const s = ra.w / vp.width;
          const pr = project(cam, c.p, TUNING.feedback.fx.flash.bomber * 1.6, vp.width, vp.height);
          const d = diff(ra, rb, pr.x * s, pr.y * s, Math.max(40, pr.r * s));
          row[`${f}F`] = d;
          if (f === 3 || f === 20) await sharp(rb.png).resize(900).jpeg({ quality: 70 }).toFile(`${SHOTS}/m6-qa-fx-${variant}-${c.name.replace(/[\s]/g, '')}-${f}F.jpg`);
        }
        out[`${variant} ${c.name}`] = row;
        log(`QA6-F1 ${variant} ${c.name} (Δ>24: Fläche px, Anteil, maxΔ, Helligkeit Hintergrund→Effekt)`, row);
      }
    }
    expect([...A.errors, ...B.errors]).toEqual([]);
    // Erwartung (Lesbarkeit, QA): Explosion vor hellem Himmel in 25 m verändert im Blitz-Bild ≥ 5 % des Kreises deutlich
    // (Ist ≈ 1,6–2,2 %, QA-Vorschlag ≈ 7 %) und ist nach 0,75 s noch als Rauch zu sehen (Ist 0–9 px, Vorschlag > 1000 px)
    const sky = (out['ist Himmel 25 m'] as any);
    log('QA6-F1 Bewertung Ist', { frac3F: sky['3F'].frac, area45F: sky['45F'].area });
    expect(sky['3F'].frac, 'Explosion vor Himmel: Anteil deutlich veränderter Pixel im Blitz').toBeGreaterThanOrEqual(0.05);
    expect(sky['45F'].area, 'Explosion vor Himmel: Rauch nach 0,75 s').toBeGreaterThan(500);
    await A.ctx.close(); await B.ctx.close();
  });
});

/** Kampfbilder: alle 10 Frames fxState lesen; je Effektart das erste Bild mit ihm als JPEG sichern */
async function combatShots(page: Page, tag: string, frames: number) {
  const seen: Record<string, number> = {}, count: Record<string, number> = { flash: 0, hex: 0, warn: 0, shards: 0 };
  let maxP = 0, maxDrawn = 0;
  for (let i = 0; i < frames; i += 10) {
    await page.evaluate(() => { const d = (window as any).__driftholm; d.setHeartHp(1e9); });
    await adv(page, 10);
    const f = await call(page, 'fxState');
    maxP = Math.max(maxP, f.particles); maxDrawn = Math.max(maxDrawn, f.drawn);
    const kinds: [string, boolean][] = [['explosion', f.flashes > 0], ['schild', f.hexes > 0], ['bodenkreis', f.warnings > 0], ['kuppel', f.shards > 0]];
    if (f.flashes > 0) count.flash++; if (f.hexes > 0) count.hex++; if (f.warnings > 0) count.warn++; if (f.shards > 0) count.shards++;
    for (const [k, on] of kinds) {
      if (!on || seen[k] !== undefined) continue;
      seen[k] = i;
      const png = await page.screenshot();
      await sharp(png).resize(900).jpeg({ quality: 72 }).toFile(`${SHOTS}/m6-qa-kampf-${tag}-${k}.jpg`);
    }
  }
  log(`QA6-F2 ${tag}: Bilder mit Effekt (je 10 F) / erstes Auftreten / Partikel max`, { count, seen, maxP, maxDrawn });
  return { count, seen, maxP };
}
/** Im laufenden Gefecht einen sichtbaren Gegner (Bildmitte, nicht unter dem HUD) abschießen und das Bild 2 bzw. 15 Frames danach sichern */
async function provokedKill(page: Page, tag: string) {
  const vp = page.viewportSize()!;
  for (let i = 0; i < 120; i++) {
    const s = await st(page);
    const pick = s.enemies.map((e: S) => ({ e, p: project(s.camera, e, 0, vp.width, vp.height) }))
      .filter((q: S) => q.p.depth > 8 && q.p.x > vp.width * 0.25 && q.p.x < vp.width * 0.75 && q.p.y > vp.height * 0.3 && q.p.y < vp.height * 0.7)
      .sort((a: S, b: S) => (b.e.type === 'bomber' ? 1 : 0) - (a.e.type === 'bomber' ? 1 : 0))[0];
    if (pick) {
      await call(page, 'killEnemy', pick.e.id);
      await adv(page, 2);
      await sharp(await page.screenshot()).resize(900).jpeg({ quality: 72 }).toFile(`${SHOTS}/m6-qa-kampf-${tag}-abschuss-2F.jpg`);
      await adv(page, 13);
      await sharp(await page.screenshot()).resize(900).jpeg({ quality: 72 }).toFile(`${SHOTS}/m6-qa-kampf-${tag}-abschuss-15F.jpg`);
      log(`QA6-F2 ${tag} Abschuss im Bild`, { type: pick.e.type, at: [Math.round(pick.p.x), Math.round(pick.p.y)], depth: +pick.p.depth.toFixed(1) });
      return true;
    }
    await page.evaluate(() => { const d = (window as any).__driftholm; d.setHeartHp(1e9); });
    await adv(page, 10);
  }
  return false;
}
/** Kampfkamera: Figur 13 m vor dem Herzstein, Blick zum Herzstein, 12° nach oben */
async function combatCam(page: Page) {
  await call(page, 'teleport', 0, 4, -13);
  await call(page, 'setCameraYaw', Math.atan2(0, -13));
  await adv(page, 20);
  for (let i = 0; i < 8; i++) { await call(page, 'look', 0, -12); await adv(page, 1); }
}

test.describe('QA M6 – Effekte im echten Kampf (Pixel 7 quer)', () => {
  test.use(P7Q);
  test('QA6-F2 M2 Welle 6 und M3 Torwelle: Explosion, Schild, Bodenkreis im Gefecht', async ({ page }) => {
    test.skip(CI, 'lange Simulation');
    test.setTimeout(420_000);
    const errors = await boot(page);
    await call(page, 'resetSettings');
    // Mission 1 gewinnen, nach D, M2 Welle 6 (Schildpylon an, Speicher voll)
    await call(page, 'startWave', 5, { skipWarning: true }); await adv(page, 2); await finishWave(page); await adv(page, 2);
    expect(await call(page, 'victoryChoice', 'continue')).toBe(true);
    await call(page, 'teleport', 0, 4, 5); await adv(page, 30);
    expect(await call(page, 'travelTo', 'B', { instant: true })).toBe('');
    expect(await call(page, 'travelTo', 'D', { instant: true })).toBe('');
    await adv(page, 2);
    await call(page, 'setEnergy', (await st(page)).energy.capacity);
    await call(page, 'startWave', 6, { skipWarning: true });
    await combatCam(page);
    const w6 = await combatShots(page, 'm2w6', 60 * 40);
    expect(await provokedKill(page, 'm2w6')).toBe(true);
    await finishWave(page);
    await advQ(page, 60 * 8);
    expect(w6.count.flash).toBeGreaterThan(0);
    // M3 bis zur Torwelle (wie m5-m3 T8c)
    if ((await st(page)).mission.phase === 'won') expect(await call(page, 'victoryChoice', 'continue')).toBe(true);
    await call(page, 'teleport', 0, 4, 5); await adv(page, 30);
    expect(await call(page, 'travelTo', 'E')).toBe('');
    await call(page, 'setDrive', 'full');
    await call(page, 'advanceTrip', 10000);
    for (let i = 0; i < 40; i++) {
      const s = await st(page);
      if (s.voyage.trip?.gate === 1 && s.mission.wavesDone === TUNING.missions.m3.list.length) break;
      if (s.mission.phase === 'attack') await finishWave(page);
      await call(page, 'setEnergy', s.energy.capacity);
      await advQ(page, 60 * 3);
    }
    await advQ(page, 60 * (TUNING.missions.m3.gateBrake + 1));
    expect(await advUntil2(page, "s.mission.phase === 'attack'", 60 * 30)).toBeGreaterThanOrEqual(0);
    await call(page, 'setEnergy', (await st(page)).energy.capacity);
    await combatCam(page);
    const tw = await combatShots(page, 'm3tor', 60 * 40);
    expect(await provokedKill(page, 'm3tor')).toBe(true);
    expect(tw.count.flash).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });
});
async function advUntil2(page: Page, cond: string, max: number) {
  return page.evaluate(([cond, max]) => {
    const d = (window as any).__driftholm;
    const f = new Function('s', `return (${cond});`) as (s: unknown) => boolean;
    for (let i = 0; i < (max as number); i += 5) { if (f(d.state())) return i; d.setHeartHp(1e9); d.advanceQuiet(5, 1 / 60); }
    return -1;
  }, [cond, max] as const);
}

test.describe('QA M6 – Leistung: Effektdichte und Ton (relativ, SwiftShader)', () => {
  test.use(P7Q);
  test('QA6-P1 Bildzeit bei Explosionsdichte (8/s Bomber-Explosionen + Welle) für Gering/Normal/Voll und mit/ohne Ton', async ({ page }) => {
    test.skip(CI, 'lange Simulation');
    test.setTimeout(300_000);
    const errors = await boot(page);
    await call(page, 'resetSettings');
    await tapStart(page);
    await call(page, 'startWave', 4, { skipWarning: true });
    await combatCam(page);
    const run = (n: number) => page.evaluate((n) => {
      const d = (window as any).__driftholm; const t: number[] = [];
      for (let i = 0; i < n; i++) {
        if (i % 8 === 0) d.fxTest('explosion', -10 + (i % 40), 12 + (i % 5), 15 + (i % 7));
        d.setHeartHp(1e9);
        const t0 = performance.now(); d.advance(1, 1 / 60); t.push(performance.now() - t0);
      }
      t.sort((a, b) => a - b);
      return { mean: +(t.reduce((a, b) => a + b, 0) / n).toFixed(2), p95: +t[Math.floor(n * 0.95)].toFixed(2), particles: d.fxState().particles };
    }, n);
    const res: Record<string, unknown> = {};
    for (const rep of [1, 2]) {
      for (const fx of [0.5, 0.75, 1]) {
        await call(page, 'setSetting', 'graphics.fx', fx);
        await run(30);
        res[`fx ${fx} #${rep}`] = await run(180);
      }
      for (const snd of ['an', 'aus']) {
        await page.evaluate((on) => { const d = (window as any).__driftholm; const a = d.audioSfx?.(); const ctx = a?.actx ?? a?.ctx; if (ctx) return on ? ctx.resume() : ctx.suspend(); }, snd === 'an');
        await page.waitForTimeout(200);
        await call(page, 'setSetting', 'graphics.fx', 1);
        await run(30);
        res[`Ton ${snd} #${rep}`] = { ...(await run(180)), ctx: (await st(page)).audio.ctxState };
      }
    }
    log('QA6-P1 Bildzeit je Frame (ms, Mittel/p95) und Partikel', res);
    expect(errors).toEqual([]);
  });
});
async function tapStart(page: Page) {
  await page.evaluate(() => (window as any).__driftholm.press('KeyP'));
  await adv(page, 1);
  await page.evaluate(() => (window as any).__driftholm.release('KeyP'));
  await page.click('#start-go').catch(() => null);
  await page.waitForTimeout(500);
  if ((await st(page)).paused) { await page.evaluate(() => (window as any).__driftholm.press('KeyP')); await adv(page, 1); await page.evaluate(() => (window as any).__driftholm.release('KeyP')); await adv(page, 1); }
}
