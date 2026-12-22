/**
 * M6 Stufe 4 – Effekte-Feinschliff (docs/specs/M6-klang-einstellungen.md 12.3, 20 R7, 21.2): Explosion in Schichten mit dämpfbarem
 * Blitz, Partikel-Budget × Effektdichte mit Verfall-Reihenfolge (Rauch → Funken, nie Feuer/Warnzeichen), Nah-Ausblenden,
 * Bomben-Bodenkreis, Schild an der Auftreffstelle, Kuppel-Zerfall, Bau-Staub/-Ring, Menüzeile „Effektdichte“.
 * Screenshots der Kampfmomente `tests/e2e/screenshots/m6-fx-<Größe>-<Moment>-<hoch|niedrig>.png` (Effektdichte Voll/Gering).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, devices, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { SHOTS, type S, boot, st, adv, advQ, call, log, tap } from './m3-qa-helpers';

const FX = TUNING.feedback.fx;
const fx = (page: Page): Promise<S> => call(page, 'fxState');
const strip = <T extends object>(d: T) => { const { defaultBrowserType: _d, ...rest } = d as T & { defaultBrowserType?: string }; void _d; return rest; };
const touchDev = strip(devices['Pixel 7']);

/** Figur bei (px, pz) aufstellen, Kamera blickt Richtung (tx, tz) */
async function face(page: Page, px: number, pz: number, tx: number, tz: number) {
  await call(page, 'teleport', px, 4, pz);
  await call(page, 'setCameraYaw', Math.atan2(-(tx - px), -(tz - pz)));
  await adv(page, 45);
}
/** Bomber bei (x, y, z) abschießen (echtes Kampfereignis „kill“) */
async function killBomberAt(page: Page, x: number, y: number, z: number) {
  await call(page, 'spawnEnemy', 'bomber', { x, y, z });
  await adv(page, 1);
  await call(page, 'killAllEnemies');
}

test.describe('M6 Stufe 4 – Effekte', () => {
  test('Explosion in drei Schichten; Blitz ≤ 0,4 mit „Blitze dämpfen“ (R7); kalte Trümmer, langsamer Rauch', async ({ page }) => {
    const errors = await boot(page);
    await call(page, 'resetSettings');
    await call(page, 'setSetting', 'graphics.fx', 1);
    await face(page, 0, -7, 0, 10);
    await fx(page);
    await killBomberAt(page, 3, 9, 12);
    await adv(page, 1);
    let f = await fx(page);
    log('Explosion (Voll)', f);
    expect(f.flashes).toBe(1);
    expect(f.flashPeak).toBeGreaterThanOrEqual(0.75);
    // Feuerball + kalte Glut + Trümmer (Klasse 2) und Rauch (Klasse 0)
    expect(f.byPri[2]).toBe(TUNING.combat.burstBomber + TUNING.combat.fx.killCold.bomber + FX.debris.bomber);
    expect(f.byPri[0]).toBe(FX.smoke.n);
    // Blitz flash.time s, Rauch lebt ≈ smoke.life s
    await advQ(page, Math.ceil(FX.flash.time * 60) + 1);
    expect((await fx(page)).flashes).toBe(0);
    await advQ(page, 60);
    f = await fx(page);
    expect(f.byPri[2]).toBe(0);
    expect(f.byPri[0]).toBeGreaterThan(0);
    // Rauch lebt höchstens smoke.life × 1,2 (Zufall 0,8–1,2)
    await advQ(page, Math.ceil(FX.smoke.life * 1.2 * 60) - 60 - Math.ceil(FX.flash.time * 60) + 1);
    expect((await fx(page)).particles).toBe(0);
    // R7: Blitze dämpfen
    await call(page, 'setSetting', 'comfort.dimFlashes', true);
    await fx(page);
    await killBomberAt(page, 3, 9, 12);
    await adv(page, 1);
    f = await fx(page);
    log('R7 Explosions-Blitz gedämpft', f.flashPeak);
    expect(f.flashMax).toBeCloseTo(TUNING.feedback.dimFlash, 6);
    expect(f.flashPeak).toBeGreaterThan(0);
    expect(f.flashPeak).toBeLessThanOrEqual(0.4 + 1e-9);
    // auch Bomben im Flug und am Boden blitzen
    await call(page, 'setSetting', 'comfort.dimFlashes', false);
    await advQ(page, 200);
    await call(page, 'dropBomb', { x: 3, z: -1, y: 30 });
    let seen = 0;
    for (let i = 0; i < 120 && !seen; i++) { await advQ(page, 1); if ((await fx(page)).flashPeak > 0) seen = i; }
    expect(seen).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });

  test('Partikel-Budget × Effektdichte; voll ⇒ erst Rauch, dann Funken verdrängt, nie Feuer/Trümmer; nah an der Kamera ausgeblendet', async ({ page }) => {
    const errors = await boot(page);
    await call(page, 'resetSettings');
    await face(page, 0, -7, 0, 10);
    const res: Record<string, number> = {};
    for (const d of [0.5, 0.75, 1]) {
      await call(page, 'setSetting', 'graphics.fx', d);
      await advQ(page, 200);
      let max = 0;
      for (let k = 0; k < 4; k++) {
        for (let i = 0; i < 12; i++) await call(page, 'spawnEnemy', i % 2 ? 'bomber' : 'swarmer', { x: 20 + i * 2, y: 25, z: -20 + k * 3 });
        await call(page, 'killAllEnemies');
        for (let i = 0; i < 4; i++) { await advQ(page, 2); max = Math.max(max, (await fx(page)).particles); }
      }
      const f = await fx(page);
      expect(f.budget).toBe(Math.round(TUNING.combat.maxParticles * d));
      expect(max).toBeLessThanOrEqual(f.budget);
      expect(max).toBeGreaterThan(f.budget * 0.8);
      res[String(d)] = max;
    }
    log('Partikel höchstens je Effektdichte (Budget 150/225/300)', res);
    // Verfall-Reihenfolge bei Effektdichte Voll (Budget 300)
    await advQ(page, 200);
    const B = TUNING.combat.maxParticles;
    await call(page, 'fxBurst', 'plume', 0, 30, 30, B, 1);
    let f = await fx(page);
    expect(f.byPri).toEqual([B, 0, 0]);
    await call(page, 'fxBurst', 'fire', 0, 30, 30, 34, 8);
    await call(page, 'fxBurst', 'spark', 0, 30, 30, 20, 8);
    f = await fx(page);
    expect(f.byPri).toEqual([B - 54, 20, 34]);
    await call(page, 'fxBurst', 'fire', 0, 30, 30, B, 8);
    f = await fx(page);
    expect(f.byPri).toEqual([0, 0, B]);
    // voll mit Feuer: weder Rauch noch Funken verdrängen es
    await call(page, 'fxBurst', 'plume', 0, 30, 30, 10, 1);
    await call(page, 'fxBurst', 'spark', 0, 30, 30, 10, 1);
    expect((await fx(page)).byPri).toEqual([0, 0, B]);
    log('verdrängt (Rauch/Funken)', f.culled);
    // Warnzeichen sind ein eigener Pool: Bodenkreis erscheint trotz vollem Budget
    await call(page, 'dropBomb', { x: 3, z: -1, y: 30 });
    let w = 0;
    for (let i = 0; i < 100 && !w; i++) { await call(page, 'fxBurst', 'fire', 0, 30, 30, 5, 8); await advQ(page, 1); w = (await fx(page)).warnings; }
    expect(w).toBe(1);
    // Nah-Ausblenden: Partikel an der Kamera zählen, werden aber nicht gezeichnet
    await advQ(page, 400);
    expect((await fx(page)).particles).toBe(0);
    const cam = (await st(page)).camera.position;
    await call(page, 'fxBurst', 'plume', cam.x, cam.y, cam.z, 20, 0.01);
    await adv(page, 1);
    f = await fx(page);
    expect(f.particles).toBe(20);
    expect(f.drawn).toBe(0);
    expect(errors).toEqual([]);
  });

  test('Bomben-Bodenkreis: ab 1,5 s vor dem Einschlag, am Einschlagpunkt, pulsierend', async ({ page }) => {
    const errors = await boot(page);
    await call(page, 'resetSettings');
    await face(page, 0, -7, 0, 10);
    await call(page, 'dropBomb', { x: 3, z: -1, y: 60, vx: 2, vz: -1 });
    let first = -1, last = -1, at: S = null, bomb: S = null;
    for (let i = 0; i < 400; i++) {
      await advQ(page, 1);
      const f = await fx(page);
      const b = (await call(page, 'bombs'))[0];
      if (!b) { last = i; break; }
      bomb = b;
      if (f.warnings > 0 && first < 0) { first = i; at = f.warnAt; }
    }
    const lead = (last - first) / 60;
    log('Bodenkreis: Vorlauf (s), Kreis ↔ letzte Bombenlage (m)', { lead, at, bomb });
    expect(first).toBeGreaterThan(0);
    expect(lead).toBeGreaterThanOrEqual(FX.bombWarn.lead - 0.05);
    expect(lead).toBeLessThanOrEqual(FX.bombWarn.lead + 0.05);
    expect(Math.hypot(at.x - bomb.x, at.z - bomb.z)).toBeLessThan(0.5);
    expect(Math.abs(at.y - bomb.y)).toBeLessThan(1.5);
    expect((await fx(page)).warnings).toBe(0);
    expect(errors).toEqual([]);
  });

  test('Schild: Ring + Sechseck-Raster an der Auftreffstelle (nicht in der Mitte); „Kuppel fällt“ ⇒ 12 Scherben', async ({ page }) => {
    const errors = await boot(page);
    await call(page, 'resetSettings');
    await call(page, 'build', 3, 'pylon', 'crystal', { instant: true, free: true });
    await call(page, 'setEnergy', 300);
    await adv(page, 2);
    const so = (await call(page, 'sockets'))[3];
    // Bombe fällt durch die Kuppel (echter Durchtritt) ⇒ Ring + Raster an der Durchtrittsstelle
    await call(page, 'dropBomb', { x: so.x + 4, z: so.z - 3, y: 50 });
    let f: S = null;
    for (let i = 0; i < 200; i++) { await advQ(page, 1); f = await fx(page); if (f.hexes > 0) break; }
    log('Schild-Treffer', { hexes: f.hexes, rings: f.ringAt, socket: so });
    expect(f.hexes).toBeGreaterThan(0);
    expect(f.ringAt.length).toBeGreaterThan(0);
    const r = f.ringAt[0];
    expect(Math.hypot(r.x - (so.x + 4), r.z - (so.z - 3))).toBeLessThan(1);
    expect(r.y - so.y).toBeGreaterThan(2);
    await advQ(page, Math.ceil(FX.shieldHex.time * 60) + 2);
    expect((await fx(page)).hexes).toBe(0);
    // abgefangener Schaden am Herzstein ⇒ Ring + Raster auf der Kuppelhülle
    await call(page, 'damageHeart', 30);
    await adv(page, 1);
    f = await fx(page);
    expect(f.hexes).toBe(1);
    // Kuppel fällt: im Kampf ohne Energie sinkt die Versorgung unter domeDown
    await advQ(page, 30);
    await call(page, 'startWave', 1, { skipWarning: true });
    await call(page, 'setEnergy', 0);
    await call(page, 'setReserve', 0, { max: 0, regenPerSec: 0 });
    let shards = 0;
    for (let i = 0; i < 60 * 20 && !shards; i += 5) { await advQ(page, 5); shards = (await fx(page)).shards; }
    log('Kuppel fällt: Scherben', shards);
    expect(shards).toBe(FX.shards.n);
    await advQ(page, Math.ceil(FX.shards.time * 1.2 * 60) + 2);
    expect((await fx(page)).shards).toBe(0);
    expect(errors).toEqual([]);
  });

  test('Bau: Staub-Puff bei Baubeginn, Messing-Funken + Ring am Boden bei Fertigstellung (0,5 s)', async ({ page }) => {
    const errors = await boot(page);
    await call(page, 'resetSettings');
    await call(page, 'setSetting', 'graphics.fx', 1);
    await call(page, 'setEnergy', 500);
    await adv(page, 2);
    await call(page, 'build', 2, 'windmill', 'crystal', { free: true });
    await adv(page, 1);
    let f = await fx(page);
    expect(f.byPri[0]).toBe(FX.buildDust.n);
    await advQ(page, 90);
    await call(page, 'build', 7, 'windmill', 'crystal', { free: true, instant: true });
    await adv(page, 1);
    f = await fx(page);
    expect(f.byPri[1]).toBe(FX.buildDone.sparks);
    expect(f.rings).toBe(1);
    const so = (await call(page, 'sockets'))[7];
    expect(Math.hypot(f.ringAt[0].x - so.x, f.ringAt[0].z - so.z)).toBeLessThan(0.01);
    await advQ(page, Math.ceil(FX.buildDone.ringTime * 60) + 1);
    expect((await fx(page)).rings).toBe(0);
    expect(errors).toEqual([]);
  });

  test('Menü Grafik: Zeile „Effektdichte“ wirkt sofort (Budget, Windlinien), setzt „Eigene“', async ({ page }) => {
    const errors = await boot(page);
    await call(page, 'resetSettings');
    await call(page, 'settingsOpen', 'graphics');
    await adv(page, 2);
    const r: S = await call(page, 'settingsRects');
    const ids = r.rows.map((x: S) => x.id);
    expect(ids).toContain('graphics.fx');
    const i = ids.indexOf('graphics.fx');
    expect(ids[i - 1]).toBe('graphics.shadow');
    await call(page, 'settingsFocusRow', i);
    expect((await fx(page)).budget).toBe(Math.round(TUNING.combat.maxParticles * 0.75));
    await tap(page, 'ArrowRight');
    let s = await st(page);
    expect(s.settings.graphics.fx).toBe(1);
    expect(s.settings.graphics.quality).toBe('custom');
    expect((await fx(page)).budget).toBe(TUNING.combat.maxParticles);
    await tap(page, 'ArrowLeft');
    await tap(page, 'ArrowLeft');
    s = await st(page);
    expect(s.settings.graphics.fx).toBe(0.5);
    expect((await fx(page)).budget).toBe(Math.round(TUNING.combat.maxParticles * 0.5));
    await page.screenshot({ path: `${SHOTS}/m6-fx-menue-effektdichte.png` });
    await call(page, 'settingsClose');
    expect(errors).toEqual([]);
  });
});

/** Kampfmomente (Explosion, Bodenkreis, Schildtreffer, Kuppel fällt, Bau) je Effektdichte Voll/Gering als Screenshot */
async function moments(page: Page, size: string) {
  const errors = await boot(page);
  await call(page, 'resetSettings');
  await call(page, 'setEnergy', 500);
  const vw = page.viewportSize()!;
  await page.touchscreen?.tap(vw.width * 0.5, vw.height * 0.45).catch(() => null);
  for (const [name, d] of [['hoch', 1], ['niedrig', 0.5]] as const) {
    await call(page, 'setSetting', 'graphics.fx', d);
    const shot = (m: string) => page.screenshot({ path: `${SHOTS}/m6-fx-${size}-${m}-${name}.png` });
    await face(page, 0, -7, 0, 10);
    // Explosion: erstes Bild nach dem Abschuss (Blitz am hellsten), dazu ein zweiter Abschuss tiefer vor Boden
    await killBomberAt(page, 3, 8, 8);
    await call(page, 'spawnEnemy', 'swarmer', { x: -4, y: 4, z: 4 });
    await adv(page, 1);
    await call(page, 'killAllEnemies');
    await adv(page, 2);
    await shot('explosion');
    await advQ(page, 200);
    // Bodenkreis: Bombe im Fall, Kreis am Einschlagpunkt
    await call(page, 'dropBomb', { x: 3, z: -1, y: 40 });
    for (let i = 0; i < 200; i++) { await advQ(page, 1); if ((await fx(page)).warnings > 0) break; }
    await adv(page, 30);
    await shot('bodenkreis');
    await advQ(page, 200);
    // Schildtreffer: Bombe durch die Kuppel + abgefangener Herzstein-Treffer
    await call(page, 'build', 3, 'pylon', 'crystal', { instant: true, free: true });
    await adv(page, 2);
    const so = (await call(page, 'sockets'))[3];
    await call(page, 'dropBomb', { x: so.x - 6, z: so.z - 9, y: 40 });
    for (let i = 0; i < 200; i++) { await advQ(page, 1); if ((await fx(page)).hexes > 0) break; }
    await call(page, 'damageHeart', 20);
    await adv(page, 2);
    await shot('schild');
    await advQ(page, 200);
    await call(page, 'fxTest', 'shatter', 3);
    await adv(page, 10);
    await shot('kuppel-faellt');
    await advQ(page, 200);
    // Bau: Staub bei Baubeginn (Sockel 2), Ring + Funken bei Fertigstellung (Sockel 7)
    await face(page, 10, -2, 15.9, 1.8);
    await call(page, 'build', 2, 'windmill', 'crystal', { free: true });
    await adv(page, 8);
    await shot('bau-beginn');
    await face(page, 0, -4, 3.62, -13.52);
    await call(page, 'build', 7, 'windmill', 'crystal', { free: true, instant: true });
    await adv(page, 6);
    await shot('bau-fertig');
    await call(page, 'demolish', 2, { instant: true });
    await call(page, 'demolish', 3, { instant: true });
    await call(page, 'demolish', 7, { instant: true });
    await advQ(page, 200);
  }
  expect(errors).toEqual([]);
}

test.describe('M6 Stufe 4 – Screenshots Kampfmomente (Desktop)', () => {
  test('1280 × 720: Explosion, Bodenkreis, Schild, Kuppel fällt, Bau – Effektdichte Voll/Gering', async ({ page }) => {
    test.setTimeout(150_000);
    await moments(page, '1280x720');
  });
});

test.describe('M6 Stufe 4 – Screenshots Kampfmomente (Touch)', () => {
  test.use({ ...touchDev });
  for (const [name, w, h] of [['640x360', 640, 360], ['pixel7-quer', 863, 360], ['pixel7-hoch', 412, 839]] as const) {
    test(`${name}: Explosion, Bodenkreis, Schild, Kuppel fällt, Bau – Effektdichte Voll/Gering`, async ({ page }) => {
      test.setTimeout(150_000);
      await page.setViewportSize({ width: w, height: h });
      await moments(page, name);
    });
  }
});
