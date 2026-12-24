/**
 * M2 – Aufbau: E2E-Abnahmetests (docs/specs/M2-aufbau.md, Abschnitt 13) über die Debug-API window.__driftholm.
 * Läuft mit `/?test&webgl`; Zeit deterministisch per advance(frames, dt) in Echtzeit-dt.
 */
import { test, expect, type Page } from '@playwright/test';
import { settleBelt, expectBeltSame } from './layout-helpers';
import { TUNING } from '../../src/config/tuning';

const DT = 1 / 60;
const SHOTS = 'tests/e2e/screenshots';
type V3 = { x: number; y: number; z: number };
/* eslint-disable @typescript-eslint/no-explicit-any */
type S = any;

async function boot(page: Page, query = '?test&webgl') {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/' + query);
  await page.waitForFunction(() => !!(window as any).__driftholm, null, { timeout: 60_000 });
  await page.evaluate(() => { const d = (window as any).__driftholm; d.stopLoop(); d.advance(60, 1 / 60); });
  return errors;
}
const st = (page: Page): Promise<S> => page.evaluate(() => (window as any).__driftholm.state());
const adv = (page: Page, n: number, dt = DT) => page.evaluate(([n, dt]) => (window as any).__driftholm.advance(n, dt), [n, dt] as const);
const press = (page: Page, code: string) => page.evaluate((c) => (window as any).__driftholm.press(c), code);
const release = (page: Page, code: string) => page.evaluate((c) => (window as any).__driftholm.release(c), code);
const tap = async (page: Page, code: string) => { await press(page, code); await adv(page, 1); await release(page, code); };
const call = <T = any>(page: Page, fn: string, ...args: unknown[]): Promise<T> =>
  page.evaluate(([fn, args]) => (window as any).__driftholm[fn as string](...(args as unknown[])), [fn, args] as const);
const sockets = (page: Page): Promise<S[]> => call(page, 'sockets');

/** Figur in horizontaler Entfernung dist (Mitte–Mitte) vor Sockel id, Richtung Inselmitte, und landen lassen. */
async function placeNear(page: Page, id: number, dist: number) {
  const s = (await sockets(page))[id];
  const len = Math.hypot(s.x, s.z);
  await call(page, 'teleport', s.x - (s.x / len) * dist, s.y + 3, s.z - (s.z / len) * dist);
  await adv(page, 90);
  return st(page);
}
/** Figur an einen sicheren Ort ohne Sockel/Relikt in der Nähe. */
async function placeSafe(page: Page) {
  await call(page, 'teleport', 0, 8, 2);
  await adv(page, 90);
}
const yawToCenter = (x: number, z: number) => Math.atan2(x, z); // vorne = (−sin, −cos) → zeigt von (x,z) zur Mitte

test.describe('M2 Aufbau (E2E)', () => {
  test('B1–B3, B53: Sockel, Deko-Abstand, frischer Stand, Energie-HUD', async ({ page }) => {
    const errors = await boot(page);
    const ss = await sockets(page);
    expect(ss).toHaveLength(8);
    TUNING.build.sockets.forEach((t, i) => {
      expect(Math.abs(ss[i].x - t.x)).toBeLessThan(0.05);
      expect(Math.abs(ss[i].z - t.z)).toBeLessThan(0.05);
    });
    expect(ss.slice(0, 2).map((s) => [s.state, s.type, s.variant])).toEqual([['ready', 'turret', 'crystal'], ['ready', 'turret', 'crystal']]);
    expect(ss.slice(2).every((s) => s.state === 'empty')).toBe(true);
    for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) expect(Math.hypot(ss[i].x - ss[j].x, ss[i].z - ss[j].z)).toBeGreaterThanOrEqual(8);
    const decor = await call(page, 'decor');
    for (const d of decor.home) for (const s of ss) expect(Math.hypot(d.x - s.x, d.z - s.z)).toBeGreaterThanOrEqual(4.5);
    const s = await st(page);
    expect(s.energy.stored - s.time * TUNING.energy.baseIncome).toBeCloseTo(60, 1);
    expect(s.energy.capacity).toBe(100);
    expect(s.belt.slots).toEqual([{ key: 'windmill:crystal', n: 1 }, null, null, null, null]);
    expect(s.belt.selected).toBe(0);
    // M5: B1/C1 liegen auf den Rastplatz-Inseln (an A verborgen) – sichtbar sind die 6 Relikte von Heimatinsel und Mooszahn; M7: F1 (Funkenriff) und E1 ebenso
    const all = await call(page, 'relics');
    const relics = all.filter((r: S) => !r.hidden);
    expect(relics).toHaveLength(6);
    // M7 Stufe 2: E1 (Blitzfänger an der Stillen Bucht) ebenso verborgen
    expect(all.filter((r: S) => r.hidden).map((r: S) => r.id).sort()).toEqual(['B1', 'C1', 'E1', 'F1', 'I1', 'I2', 'K1']); // M9: Glutriff-Fundorte ebenso verborgen
    expect(all.every((r: S) => !r.collected)).toBe(true);
    expect(await call(page, 'dropped')).toEqual([]);
    // B53: Energietext und Bilanz
    await call(page, 'setEnergy', 42.4);
    await adv(page, 2);
    const e = await st(page);
    await expect(page.locator('#energy-text')).toHaveText(`${Math.round(e.energy.stored)} / 100`);
    await expect(page.locator('#energy-net')).not.toHaveClass(/neg/);
    await call(page, 'build', 3, 'pylon', 'crystal', { instant: true, free: true }); // fertige Pylone sind eingeschaltet
    await call(page, 'setEnergy', 50);
    await adv(page, 120);
    await expect(page.locator('#energy-net')).toHaveClass(/neg/);
    // leerer Speicher bei wartendem Bau → starved (der Pylon schaltet sich bei 0 selbst ab, 3.3)
    await call(page, 'build', 5, 'windmill', 'crystal');
    await call(page, 'setEnergy', 0);
    await adv(page, 60);
    await expect(page.locator('#energy')).toHaveClass(/starved/);
    // Gürtel unten Mitte (Desktop)
    const r = await call(page, 'hudRects');
    expect(r.belt.y + r.belt.h).toBeGreaterThan(720 - 120);
    expect(Math.abs(r.belt.x + r.belt.w / 2 - 640)).toBeLessThan(4);
    expect(errors).toEqual([]);
  });

  test('B4, B8: Relikt aufsammeln (1,2 m ja, 1,4 m nein), Gürtel voll', async ({ page }) => {
    await boot(page);
    const h3 = (await call(page, 'relics')).find((r: S) => r.id === 'H3');
    // 1,4 m horizontal → nicht
    await call(page, 'teleport', h3.x + 1.4, h3.y + 0.5, h3.z);
    await adv(page, 5);
    expect((await call(page, 'relics')).find((r: S) => r.id === 'H3').collected).toBe(false);
    await call(page, 'teleport', h3.x + 1.0, h3.y + 0.5, h3.z);
    await adv(page, 3);
    const s = await st(page);
    expect((await call(page, 'relics')).find((r: S) => r.id === 'H3').collected).toBe(true);
    expect(s.inventory['windmill:glut']).toBe(1);
    expect(s.hud.toast).toContain('Relikt gefunden');
    // B8: Gürtel mit 5 Arten voll → 6. Art bleibt liegen, Toast höchstens 1× je 3 s
    await call(page, 'giveRelic', 'generator', 'glut', 1);
    await call(page, 'giveRelic', 'pylon', 'glut', 1);
    await call(page, 'giveRelic', 'turret', 'crystal', 1);
    const b = (await st(page)).belt.slots;
    expect(b.every((x: S) => x !== null)).toBe(true);
    const h1 = (await call(page, 'relics')).find((r: S) => r.id === 'H1');
    await adv(page, 200); // vorigen Toast ablaufen lassen
    await call(page, 'teleport', h1.x + 0.5, h1.y + 0.3, h1.z);
    await adv(page, 2);
    const s2 = await st(page);
    expect((await call(page, 'relics')).find((r: S) => r.id === 'H1').collected).toBe(false);
    expect(s2.hud.toast).toContain('Gürtel voll');
    // weiter im Radius: Toast nicht erneut vor 3 s
    const toastFrames: number[] = [];
    for (let i = 0; i < 300; i += 10) { await call(page, 'teleport', h1.x + 0.5, h1.y + 0.3, h1.z); await adv(page, 10); toastFrames.push((await st(page)).hud.toast ? 1 : 0); }
    const visible = toastFrames.reduce((a, b) => a + b, 0);
    expect(visible).toBeLessThan(toastFrames.length); // zwischendurch ausgeblendet (2,5 s Toast, 3 s Sperre)
  });

  test('B5, B6: Nachbarinsel begehbar, Abstand 12 m, Sprung mit Jetpack', async ({ page }) => {
    await boot(page);
    const nb = await call(page, 'neighborIsland');
    expect(Math.abs(nb.edgeGap - 12)).toBeLessThanOrEqual(1);
    expect(Math.abs(nb.y - TUNING.neighborIsland.yOffset)).toBeLessThanOrEqual(0.5);
    await call(page, 'teleport', nb.x, nb.groundY + 3, nb.z);
    await adv(page, 120);
    let s = await st(page);
    expect(s.player.grounded).toBe(true);
    expect(s.player.y).toBeLessThan(nb.groundY + 2);
    await page.screenshot({ path: `${SHOTS}/m2-nachbarinsel.png` });

    // Sprung: von der Heimatkante Richtung Mooszahn
    const a = (TUNING.neighborIsland.angleDeg * Math.PI) / 180;
    const run = async (holdJetpack: boolean) => {
      await boot(page);
      const e1 = await call<number>(page, 'homeEdge', a);
      const sx = Math.cos(a) * (e1 - 7), sz = Math.sin(a) * (e1 - 7);
      await call(page, 'teleport', sx, 8, sz);
      await adv(page, 90);
      await call(page, 'setCameraYaw', Math.atan2(-Math.cos(a), -Math.sin(a)));
      await press(page, 'ShiftLeft'); await press(page, 'KeyW');
      for (let i = 0; i < 120; i++) {
        await adv(page, 1);
        const p = (await st(page)).player;
        if (Math.hypot(p.x, p.z) > e1 - 0.8) break;
      }
      await press(page, 'Space');
      // Spieler lässt die Richtung los, sobald er über Mooszahn ist (wie im Spiel)
      for (let f = 0; f < 400; f += 5) {
        await adv(page, 5);
        if (!holdJetpack && f >= 5) await release(page, 'Space');
        const p = (await st(page)).player;
        if (Math.hypot(p.x - nb.x, p.z - nb.z) < TUNING.neighborIsland.radius * 0.4) break;
        if (p.y < nb.groundY - 6) break;
      }
      await release(page, 'Space'); await release(page, 'ShiftLeft'); await release(page, 'KeyW');
      await adv(page, 240);
      return st(page);
    };
    s = await run(true);
    const onNb = (p: S) => Math.hypot(p.x - nb.x, p.z - nb.z) < TUNING.neighborIsland.radius * 1.1 && p.y > nb.groundY - 1 && !p.dead;
    expect(onNb(s.player)).toBe(true);
    s = await run(false);
    expect(onNb(s.player)).toBe(false);
  });

  test('B7, B9, B10: Stapeln bis Limit (n/Limit, „Stapel voll“), setBelt, ortsfeste Plätze, Ablegen', async ({ page }) => {
    await boot(page);
    // Start: Stapellimit 3
    expect(await call(page, 'giveRelic', 'windmill', 'crystal', 8)).toBe(2);
    expect(await call(page, 'giveRelic', 'windmill', 'crystal', 1)).toBe(0);
    await adv(page, 1);
    await expect(page.locator('#belt .slot').first().locator('.n')).toHaveText('3/3');
    // Fundort gleicher Art bei vollem Stapel → „Stapel voll“, bleibt liegen
    const n3 = (await call(page, 'relics')).find((r: S) => r.id === 'N3');
    await call(page, 'teleport', n3.x + 0.5, n3.y + 0.3, n3.z); await adv(page, 2);
    expect((await st(page)).hud.toast).toContain('Stapel voll');
    expect((await call(page, 'relics')).find((r: S) => r.id === 'N3').collected).toBe(false);
    // Fortschritt (M4): 8 Plätze, Limit 9 – per Debug
    await call(page, 'setBelt', 8, 9);
    expect(await call(page, 'giveRelic', 'windmill', 'crystal', 9)).toBe(6);
    await adv(page, 1);
    let s = await st(page);
    expect(s.belt.slotCount).toBe(8);
    expect(s.belt.stackLimit).toBe(9);
    await expect(page.locator('#belt .slot:not(.hidden-slot)')).toHaveCount(8);
    await expect(page.locator('#belt .slot').first().locator('.n')).toHaveText('9/9');
    await page.screenshot({ path: `${SHOTS}/m2-guertel-erweitert.png` });
    expect(await call(page, 'setBelt', 5, 3)).toBe(6); // Überzähliges wird abgelegt, nicht verloren
    expect(await call(page, 'dropped')).toHaveLength(6);
    await boot(page);
    expect(await call(page, 'giveRelic', 'windmill', 'crystal', 2)).toBe(2);
    await call(page, 'giveRelic', 'generator', 'crystal', 1);
    await call(page, 'giveRelic', 'turret', 'crystal', 1);
    await call(page, 'giveRelic', 'generator', 'crystal', -1);
    s = await st(page);
    expect(s.belt.slots[1]).toBeNull();
    expect(s.belt.slots[2].key).toBe('turret:crystal');
    await call(page, 'giveRelic', 'pylon', 'crystal', 1);
    expect((await st(page)).belt.slots[1].key).toBe('pylon:crystal');
    s = await st(page);

    // Ablegen in der Bauansicht (Platz 3: Turm)
    await placeSafe(page);
    await tap(page, 'Digit3');
    await adv(page, 40);
    s = await st(page);
    expect(s.buildView.open).toBe(true);
    const p = s.player;
    await tap(page, 'KeyX');
    await adv(page, 1);
    const dr = await call(page, 'dropped');
    expect(dr).toHaveLength(1);
    expect(Math.abs(Math.hypot(dr[0].x - p.x, dr[0].z - p.z) - 1.2)).toBeLessThanOrEqual(0.1);
    expect(dr[0].pickable).toBe(false);
    expect((await st(page)).inventory['turret:crystal']).toBeUndefined();
    // nicht sofort wieder aufgesammelt, auch nach 2 s nicht, solange die Figur im Radius bleibt
    await tap(page, 'Escape'); await adv(page, 120);
    expect(await call(page, 'dropped')).toHaveLength(1);
    // Radius verlassen → pickable, zurückgehen → aufgenommen
    await call(page, 'teleport', p.x + 5, p.y + 1, p.z); await adv(page, 30);
    expect((await call(page, 'dropped'))[0].pickable).toBe(true);
    await call(page, 'teleport', dr[0].x, dr[0].y - 0.3, dr[0].z); await adv(page, 3);
    expect(await call(page, 'dropped')).toHaveLength(0);
    expect((await st(page)).inventory['turret:crystal']).toBe(1);
    // im Flug verweigert
    await call(page, 'teleport', 0, 30, 2); await adv(page, 2);
    await tap(page, 'Digit1'); await adv(page, 2);
    expect((await st(page)).buildView.open).toBe(true);
    await tap(page, 'KeyX'); await adv(page, 1);
    expect(await call(page, 'dropped')).toHaveLength(0);
  });

  test('B11, B29, B31, B33: Abriss, Abbruch, Zerstörung, Rückgabe bei vollem Gürtel', async ({ page }) => {
    await boot(page);
    await placeSafe(page);
    await call(page, 'setEnergy', 100);
    expect(await call(page, 'build', 2, 'windmill', 'crystal', { instant: true })).toBe(true);
    // B29: 2,0 s, +10 E, Relikt zurück
    await call(page, 'setWind', 0);
    await call(page, 'setEnergy', 50);
    const e0 = (await st(page)).energy.stored;
    await call(page, 'demolish', 2);
    await adv(page, 119);
    expect((await sockets(page))[2].state).toBe('demolishing');
    await adv(page, 2);
    let s = await st(page);
    expect((await sockets(page))[2].state).toBe('empty');
    expect(s.inventory['windmill:crystal']).toBe(1);
    expect(s.energy.stored - e0 - 121 / 60 * TUNING.energy.baseIncome).toBeCloseTo(10, 0);
    // B31: Abbruch bei 50 %
    await call(page, 'setEnergy', 100);
    await call(page, 'build', 2, 'windmill', 'crystal');
    await adv(page, 180);
    const e1 = (await st(page)).energy.stored;
    await call(page, 'demolish', 2);
    s = await st(page);
    expect((await sockets(page))[2].state).toBe('empty');
    expect(s.inventory['windmill:crystal']).toBe(1);
    expect(s.energy.stored - e1).toBeCloseTo(5, 0);
    // B33: Zerstörung Kristall → nach 20 s zurück; Glut nicht
    await call(page, 'build', 2, 'windmill', 'crystal', { instant: true });
    await call(page, 'damage', 2, 1000);
    await adv(page, 60 * 20 - 2);
    expect((await st(page)).inventory['windmill:crystal']).toBeUndefined();
    await adv(page, 4);
    expect((await st(page)).inventory['windmill:crystal']).toBe(1);
    // B11: Kristall-Abriss bei vollem Gürtel (5 andere Arten)
    await call(page, 'build', 2, 'windmill', 'crystal', { instant: true });
    for (const [t, v] of [['generator', 'crystal'], ['turret', 'crystal'], ['pylon', 'crystal'], ['turret', 'glut'], ['generator', 'glut']]) await call(page, 'giveRelic', t, v, 1);
    await call(page, 'demolish', 2, { instant: true });
    await adv(page, 2);
    const dr = await call(page, 'dropped');
    expect(dr.map((d: S) => d.key)).toEqual(['windmill:crystal']);
    const sk = (await sockets(page))[2];
    expect(Math.hypot(dr[0].x - sk.x, dr[0].z - sk.z)).toBeLessThan(4);
  });

  test('B12, B13: Bauansicht öffnet sofort, Übergang 0,6 s Echtzeit bei 0,3/1/3, Pose', async ({ page }) => {
    await boot(page);
    await placeSafe(page);
    for (const step of ['slow', 'normal', 'fast']) {
      await call(page, 'setTimeScale', step, { instant: true });
      await press(page, 'Digit1');
      await adv(page, 1);
      await release(page, 'Digit1');
      let s = await st(page);
      expect(s.buildView.open).toBe(true);
      expect(s.buildView.relicSlot).toBe(0);
      let frames = 1;
      while (s.camera.transitioning && frames < 80) { await adv(page, 1); frames++; s = await st(page); }
      expect(Math.abs(frames - 36)).toBeLessThanOrEqual(1);
      expect(s.buildView.transition).toBeCloseTo(1, 5);
      // B13: Höhe, Neigung, FOV
      const bv = s.buildView;
      // Höhe 36 m, automatisch angehoben, bis alle Sockel frei von Infofeld/Gürtel im Bild liegen (Abweichung, siehe Bericht)
      expect(Math.abs(s.camera.position.y - bv.focus.y - bv.height)).toBeLessThanOrEqual(0.5);
      expect(bv.height).toBeGreaterThanOrEqual(36);
      expect(bv.height).toBeLessThanOrEqual(48);
      console.log(`[MESS] B13 Kamerahöhe ${bv.height} m`);
      const q = s.camera.quaternion;
      const fy = -(2 * (q.y * q.z - q.w * q.x)); // Blickrichtung (0,0,−1) gedreht: y-Komponente
      expect(Math.abs((Math.asin(fy) * 180) / Math.PI + 68)).toBeLessThanOrEqual(1);
      expect(s.camera.fov).toBeCloseTo(50, 1);
      await tap(page, 'Escape');
      await adv(page, 40);
      expect((await st(page)).buildView.open).toBe(false);
    }
    await call(page, 'setTimeScale', 'normal', { instant: true });
    for (const [w, h] of [[1280, 720], [1024, 768], [640, 360]]) {
      await page.setViewportSize({ width: w, height: h });
      await adv(page, 2);
      await tap(page, 'Digit1');
      await adv(page, 40);
      const s = await st(page);
      const info = (await call(page, 'hudRects')).viewInfo;
      for (const p of s.buildView.points) {
        expect(p.x).toBeGreaterThan(0); expect(p.x).toBeLessThan(w);
        expect(p.y).toBeGreaterThan(0); expect(p.y).toBeLessThan(h >= 720 ? info.y : h);
      }
      if (w === 1280) await page.screenshot({ path: `${SHOTS}/m2-bauansicht.png` });
      await tap(page, 'Escape'); await adv(page, 40);
    }
  });

  test('B14, B15, B16, B23: Ort, Markierungen, Blockade, E am leeren Sockel', async ({ page }) => {
    await boot(page);
    // B14: Mooszahn → nicht öffnen
    const nb = await call(page, 'neighborIsland');
    await call(page, 'teleport', nb.x, nb.groundY + 3, nb.z); await adv(page, 90);
    await tap(page, 'Digit1'); await adv(page, 1);
    let s = await st(page);
    expect(s.buildView.open).toBe(false);
    expect(s.hud.toast).toBe('Nur auf deiner Insel');
    await tap(page, 'KeyB'); await adv(page, 1);
    expect((await st(page)).buildView.open).toBe(false);
    // im Turm: keine Reaktion
    await placeNear(page, 0, 3.4);
    await tap(page, 'KeyE'); await adv(page, 30);
    expect((await st(page)).mode).toBe('turret');
    await tap(page, 'Digit1'); await adv(page, 2);
    expect((await st(page)).buildView.open).toBe(false);
    await tap(page, 'KeyE'); await adv(page, 30);
    // B15: Kristall-Pylon
    await placeSafe(page);
    await call(page, 'giveRelic', 'pylon', 'crystal', 1);
    await tap(page, 'Digit2'); await adv(page, 2);
    s = await st(page);
    expect(s.buildView.marks).toEqual(['occupied', 'occupied', 'unsuitable', 'free', 'unsuitable', 'unsuitable', 'free', 'unsuitable']);
    await tap(page, 'Digit1'); await adv(page, 2);
    s = await st(page);
    expect(s.buildView.marks.slice(2)).toEqual(['free', 'free', 'free', 'free', 'free', 'free']);
    await tap(page, 'Escape'); await adv(page, 40);
    // B16: 1,5 m neben Sockelmitte 2 → blockiert
    const s2 = (await sockets(page))[2];
    const len = Math.hypot(s2.x, s2.z);
    await call(page, 'teleport', s2.x - (s2.x / len) * 1.5, s2.y + 2.5, s2.z - (s2.z / len) * 1.5);
    await adv(page, 2);
    await tap(page, 'Digit1'); await adv(page, 2);
    s = await st(page);
    expect(s.buildView.marks[2]).toBe('blocked');
    expect(s.buildView.socket).not.toBe(2);
    expect(await call(page, 'build', 2, 'windmill', 'crystal')).toBe(false);
    await tap(page, 'Escape'); await adv(page, 40);
    await call(page, 'teleport', s2.x - (s2.x / len) * 2.5, s2.y + 1, s2.z - (s2.z / len) * 2.5);
    await adv(page, 60);
    await tap(page, 'Digit1'); await adv(page, 2);
    expect((await st(page)).buildView.marks[2]).toBe('free');
    await tap(page, 'Escape'); await adv(page, 40);
    // B23: E an leerem Sockel 4
    await placeNear(page, 4, 3.4);
    expect((await st(page)).nearSocket).toBe(4);
    await tap(page, 'KeyE'); await adv(page, 1);
    s = await st(page);
    expect(s.buildView.open).toBe(true);
    expect(s.buildView.socket).toBe(4);
  });

  test('B17, B18, B19, B21, B22: Auswahl per Taste/Rad/Cursor/Stick, Bestätigen, Welt läuft', async ({ page }) => {
    await boot(page);
    await placeSafe(page);
    await tap(page, 'Digit1'); await adv(page, 40);
    let s = await st(page);
    const pts = s.buildView.points as { x: number; y: number }[];
    const c = s.buildView.camera;
    // Uhrzeigersinn auf dem Bildschirm um die projizierte Inselmitte
    const free = [2, 3, 4, 5, 6, 7];
    const cx = pts.reduce((a, p) => a + p.x, 0) / 8, cy = pts.reduce((a, p) => a + p.y, 0) / 8;
    const ang = (i: number) => { let a = Math.atan2(pts[i].y - cy, pts[i].x - cx) + Math.PI / 2; if (a < 0) a += 2 * Math.PI; return a; };
    const expected = [...free].sort((a, b) => ang(a) - ang(b));
    const seq: number[] = [];
    let cur = s.buildView.socket;
    for (let i = 0; i < 7; i++) { await tap(page, 'KeyD'); await adv(page, 1); cur = (await st(page)).buildView.socket; seq.push(cur); }
    // jede Folge-Auswahl ist der nächste in der Uhrzeiger-Reihenfolge (zyklisch)
    for (let i = 1; i < seq.length; i++) expect(seq[i]).toBe(expected[(expected.indexOf(seq[i - 1]) + 1) % expected.length]);
    expect(seq).not.toContain(0); expect(seq).not.toContain(1);
    await tap(page, 'WheelUp'); await adv(page, 1);
    expect((await st(page)).buildView.socket).toBe(seq[seq.length - 2]);
    // B18: Cursor 60 px neben Sockel 3
    s = await st(page);
    const cur0 = s.buildView.cursor;
    await page.evaluate(([dx, dy]) => (window as any).__driftholm.look(dx, dy), [pts[3].x + 60 - cur0.x, pts[3].y - cur0.y]);
    await adv(page, 1);
    expect((await st(page)).buildView.socket).toBe(3);
    // 120 px von jedem wählbaren Sockel → unverändert (Ecke oben links)
    s = await st(page);
    await page.evaluate(([dx, dy]) => (window as any).__driftholm.look(dx, dy), [5 - s.buildView.cursor.x, 5 - s.buildView.cursor.y]);
    await adv(page, 1);
    s = await st(page);
    expect(Math.min(...free.map((i) => Math.hypot(pts[i].x - 5, pts[i].y - 5)))).toBeGreaterThan(120);
    expect(s.buildView.socket).toBe(3);
    // B19: Stick 0,7 Richtung Nachbar
    const target = free.filter((i) => i !== 3).sort((a, b) => Math.hypot(pts[a].x - pts[3].x, pts[a].y - pts[3].y) - Math.hypot(pts[b].x - pts[3].x, pts[b].y - pts[3].y))[0];
    const dx = pts[target].x - pts[3].x, dy = pts[target].y - pts[3].y, dl = Math.hypot(dx, dy);
    await call(page, 'setStick', (dx / dl) * 0.4, (dy / dl) * 0.4); await adv(page, 2);
    expect((await st(page)).buildView.socket).toBe(3);
    await call(page, 'setStick', (dx / dl) * 0.7, (dy / dl) * 0.7); await adv(page, 1);
    expect((await st(page)).buildView.socket).toBe(target);
    // gehalten: frühestens nach 0,25 s nächster Wechsel
    const t0 = (await st(page)).buildView.socket;
    await call(page, 'setStick', -(dx / dl) * 0.7, -(dy / dl) * 0.7);
    await call(page, 'setStick', (dx / dl) * 0.7, (dy / dl) * 0.7); // weiter ausgelenkt
    await adv(page, 13);
    expect((await st(page)).buildView.socket).toBe(t0);
    await call(page, 'clearStick'); await adv(page, 1);
    // B22: Figur steht, look ändert nichts, Welt läuft
    s = await st(page);
    const yaw0 = s.camera.yaw;
    const balloons0 = await call(page, 'targets');
    // (Leertaste ist in der Bauansicht „Bestätigen“ – Sprung wird über die gesperrte Fußsteuerung geprüft)
    await press(page, 'KeyW'); await press(page, 'ShiftLeft');
    await page.evaluate(() => (window as any).__driftholm.look(200, 0));
    await adv(page, 10);
    s = await st(page);
    expect(Math.hypot(s.player.vx, s.player.vz)).toBeLessThan(1e-6);
    expect(s.camera.yaw).toBe(yaw0);
    expect(s.player.grounded).toBe(true);
    expect(s.shots).toBe(0);
    expect(JSON.stringify(await call(page, 'targets'))).not.toBe(JSON.stringify(balloons0));
    await release(page, 'KeyW'); await release(page, 'ShiftLeft'); await adv(page, 2);
    // B21: Bestätigen
    s = await st(page);
    const sel = s.buildView.socket;
    const e0 = s.energy.stored;
    await tap(page, 'Enter'); await adv(page, 1);
    s = await st(page);
    expect(s.buildView.open).toBe(false);
    expect(s.belt.slots[0]).toBeNull();
    expect((await sockets(page))[sel].state).toBe('building');
    expect(s.camera.transitioning).toBe(true);
    let frames = 0;
    while ((await st(page)).camera.transitioning && frames < 80) { await adv(page, 1); frames++; }
    expect(Math.abs(frames + 1 - 36)).toBeLessThanOrEqual(1);
    // ohne wählbaren Sockel: nichts
    await call(page, 'giveRelic', 'pylon', 'crystal', 1);
    await call(page, 'build', 3, 'windmill', 'crystal', { free: true, instant: true });
    await call(page, 'build', 6, 'windmill', 'crystal', { free: true, instant: true });
    await tap(page, 'Digit1'); await adv(page, 40);
    s = await st(page);
    expect(s.buildView.socket).toBe(-1);
    const e1 = s.energy.stored;
    await tap(page, 'Enter'); await adv(page, 1);
    s = await st(page);
    expect(s.buildView.open).toBe(true);
    expect(s.inventory['pylon:crystal']).toBe(1);
    expect((await sockets(page)).filter((x: S) => x.state === 'building')).toHaveLength(1);
    expect(e0 + e1).toBeGreaterThan(0);
  });

  test('B24, B25, B27, B28: Gebäudemenü (Tippen/Halten, Zeilen, Reichweite)', async ({ page }) => {
    await boot(page);
    // B24 Tippen → Turm
    await placeNear(page, 0, 3.4);
    await press(page, 'KeyE'); await adv(page, 5); await release(page, 'KeyE'); await adv(page, 1);
    let s = await st(page);
    expect(s.mode).toBe('turret');
    expect(s.buildingMenu.open).toBe(false);
    await tap(page, 'KeyE'); await adv(page, 30);
    // Halten → Menü nach 0,35 s ± 1 Frame
    await placeNear(page, 0, 3.4);
    await press(page, 'KeyE');
    let frames = 0;
    for (; frames < 40; frames++) { await adv(page, 1); if ((await st(page)).buildingMenu.open) break; }
    expect(Math.abs(frames - 21)).toBeLessThanOrEqual(1);
    s = await st(page);
    expect(s.mode).toBe('foot');
    expect(s.buildingMenu.openedByHold).toBe(true);
    // M3 5.1: Zeile „Automatik“ zwischen Besetzen und Reparieren
    expect(s.buildingMenu.rows).toEqual(['enter', 'auto', 'repair', 'demolish', 'close']);
    await release(page, 'KeyE'); await adv(page, 5);
    s = await st(page);
    expect(s.buildingMenu.open).toBe(true);
    expect(s.mode).toBe('foot');
    await adv(page, 10);
    await page.screenshot({ path: `${SHOTS}/m2-gebaeudemenue.png` });
    // B28: Reparieren bei vollen HP ausgegraut
    await tap(page, 'KeyS'); await adv(page, 1);
    await tap(page, 'KeyS'); await adv(page, 1);
    expect((await st(page)).buildingMenu.hovered).toBe(2);
    await tap(page, 'Enter'); await adv(page, 1);
    expect((await sockets(page))[0].repairing).toBe(false);
    expect((await st(page)).buildingMenu.open).toBe(true);
    await tap(page, 'Backspace'); await adv(page, 2);
    expect((await st(page)).buildingMenu.open).toBe(false);
    // B25: Windrad / Baustelle / Pylon
    await call(page, 'build', 2, 'windmill', 'crystal', { instant: true, free: true });
    await placeNear(page, 2, 3.6);
    await press(page, 'KeyE'); await adv(page, 1);
    s = await st(page);
    expect(s.buildingMenu.open).toBe(true);
    expect(s.buildingMenu.rows).toEqual(['repair', 'demolish', 'close']);
    await release(page, 'KeyE'); await tap(page, 'Escape'); await adv(page, 2);
    await call(page, 'build', 4, 'generator', 'crystal', { free: true });
    await placeNear(page, 4, 3.6);
    await tap(page, 'KeyE'); await adv(page, 1);
    expect((await st(page)).buildingMenu.rows).toEqual(['cancel', 'close']);
    // B27: Menü schließt bei > 5 m
    const s4 = (await sockets(page))[4];
    const l4 = Math.hypot(s4.x, s4.z);
    await call(page, 'teleport', s4.x - (s4.x / l4) * 4.8, s4.y + 1.5, s4.z - (s4.z / l4) * 4.8); await adv(page, 30);
    expect((await st(page)).buildingMenu.open).toBe(true);
    await call(page, 'teleport', s4.x - (s4.x / l4) * 5.3, s4.y + 1.5, s4.z - (s4.z / l4) * 5.3); await adv(page, 30);
    expect((await st(page)).buildingMenu.open).toBe(false);
    await placeNear(page, 4, 4.3);
    expect((await st(page)).nearSocket).toBe(-1);
    // Pylon: Tippen schaltet, Menüzeilen
    await call(page, 'build', 3, 'pylon', 'crystal', { instant: true, free: true });
    await placeNear(page, 3, 3.5);
    expect((await sockets(page))[3].on).toBe(true); // fertig = eingeschaltet
    await tap(page, 'KeyE'); await adv(page, 2);
    expect((await sockets(page))[3].on).toBe(false);
    await press(page, 'KeyE'); await adv(page, 25); await release(page, 'KeyE'); await adv(page, 1);
    expect((await st(page)).buildingMenu.rows).toEqual(['toggle', 'repair', 'demolish', 'close']);
  });

  test('B30, B32, B34: Glut-Abriss mit Rückfrage (Echtzeit-Frist), Reparatur, Glut-Werte', async ({ page }) => {
    await boot(page);
    await call(page, 'giveRelic', 'windmill', 'glut', 1);
    await call(page, 'build', 2, 'windmill', 'glut', { instant: true });
    await call(page, 'setWind', 1);
    await adv(page, 70);
    expect((await st(page)).energy.income - TUNING.energy.baseIncome).toBeCloseTo(2.25, 2);
    await call(page, 'setTimeScale', 'fast', { instant: true });
    await placeNear(page, 2, 3.6);
    await tap(page, 'KeyE'); await adv(page, 1);
    await tap(page, 'KeyS'); await adv(page, 1); // Abreißen
    expect((await st(page)).buildingMenu.rows[1]).toBe('demolish');
    await tap(page, 'Enter'); await adv(page, 1);
    let s = await st(page);
    expect(s.buildingMenu.glutArmed).toBe(true);
    expect((await sockets(page))[2].state).toBe('ready');
    await adv(page, 60 * 3 + 2); // 3 s Echtzeit bei 3×
    expect((await st(page)).buildingMenu.glutArmed).toBe(false);
    await tap(page, 'Enter'); await adv(page, 1);
    await tap(page, 'Enter'); await adv(page, 1);
    expect((await sockets(page))[2].state).toBe('demolishing');
    await adv(page, 60);
    s = await st(page);
    expect(s.inventory['windmill:glut']).toBeUndefined();
    await call(page, 'setTimeScale', 'normal', { instant: true });
    // B32: Reparatur
    await call(page, 'setWind', 0);
    await call(page, 'build', 2, 'windmill', 'crystal', { instant: true, free: true });
    await call(page, 'damage', 2, 120);
    expect((await sockets(page))[2].hp).toBe(30);
    await call(page, 'setEnergy', 100);
    const e0 = (await st(page)).energy.stored;
    await call(page, 'repair', 2);
    await adv(page, 240);
    const sk = (await sockets(page))[2];
    expect(sk.hp).toBeCloseTo(150, 0);
    const e1 = (await st(page)).energy.stored;
    expect(e0 - e1 + 4 * TUNING.energy.baseIncome).toBeCloseTo(8, 0);
    // B34: Glut-Turm HP
    await call(page, 'giveRelic', 'turret', 'glut', 1);
    await call(page, 'build', 4, 'turret', 'glut', { instant: true });
    expect((await sockets(page))[4].hp).toBe(450);
  });

  test('B35–B41: Energie (Grundstrom, Windrad, Generator, Bau, Pylon, Turmschuss)', async ({ page }) => {
    await boot(page);
    await placeSafe(page);
    await call(page, 'setEnergy', 0);
    await adv(page, 600);
    expect((await st(page)).energy.stored).toBeCloseTo(5, 1);
    await call(page, 'build', 2, 'windmill', 'crystal', { instant: true, free: true });
    await call(page, 'setWind', 1); await adv(page, 2);
    expect((await st(page)).energy.income - TUNING.energy.baseIncome).toBeCloseTo(1.5, 2);
    await call(page, 'setWind', 0.4); await adv(page, 2);
    expect((await st(page)).energy.income - TUNING.energy.baseIncome).toBeCloseTo(0.6, 2);
    await call(page, 'build', 4, 'generator', 'crystal', { instant: true, free: true });
    await adv(page, 2);
    expect((await st(page)).energy.capacity).toBe(200);
    // B38: Windrad-Bau 6 s, −20 E
    await call(page, 'setWind', 0);
    await call(page, 'demolish', 4, { instant: true });
    await call(page, 'setEnergy', 80);
    await call(page, 'giveRelic', 'windmill', 'crystal', 1);
    const e0 = (await st(page)).energy.stored;
    await call(page, 'build', 5, 'windmill', 'crystal');
    await adv(page, 180);
    expect((await sockets(page))[5].progress).toBeCloseTo(0.5, 1);
    await adv(page, 179);
    expect((await sockets(page))[5].state).toBe('building');
    await adv(page, 2);
    expect((await sockets(page))[5].state).toBe('ready');
    const e1 = (await st(page)).energy.stored;
    // −20 E + Einnahmen (Grundstrom, Wind 0)
    expect(e0 - e1 + (361 / 60) * TUNING.energy.baseIncome).toBeCloseTo(20, 0);
    // B41: Pylon nur auf 3/6; Tippen schaltet
    expect(await call(page, 'build', 2, 'pylon', 'crystal', { free: true })).toBe(false);
    expect(await call(page, 'build', 6, 'pylon', 'crystal', { free: true, instant: true })).toBe(true);
    await adv(page, 2);
    expect((await sockets(page))[6].powered).toBe(true);
    await call(page, 'setEnergy', 0);
    await adv(page, 60);
    // M3.1 (ersetzt M2 3.3 / QA F2): leer → bleibt an, teilversorgt aus der Einnahme, kein Abschalt-Hinweis
    let p6 = (await sockets(page))[6];
    expect(p6.on).toBe(true);
    expect(p6.powered).toBe(true);
    expect(p6.supply).toBeGreaterThan(0.2);
    expect(p6.supply).toBeLessThan(1);
    expect((await st(page)).hud.toast).not.toContain('Schild abgeschaltet');
    // Tippen schaltet aus und wieder ein
    await call(page, 'togglePylon', 6);
    expect((await sockets(page))[6].on).toBe(false);
    expect((await sockets(page))[6].powered).toBe(false);
    await call(page, 'setEnergy', 10.5);
    await call(page, 'togglePylon', 6);
    await adv(page, 2);
    p6 = (await sockets(page))[6];
    expect(p6.on).toBe(true);
    expect(p6.powered).toBe(true);
    await page.screenshot({ path: `${SHOTS}/m2-insel-gebaeude-test.png` });
  });

  test('B40, B57: Turmschuss kostet Energie, Notbetrieb, Turmwechsel nur fertige, Herausschieben', async ({ page }) => {
    await boot(page);
    await call(page, 'build', 2, 'turret', 'crystal', { free: true });
    const s0 = await placeNear(page, 0, 3.4);
    expect(s0.nearTurret).toBe(0);
    await tap(page, 'KeyE'); await adv(page, 30);
    expect((await st(page)).mode).toBe('turret');
    await tap(page, 'KeyQ'); await adv(page, 2);
    expect((await st(page)).turret.index).toBe(1);
    await tap(page, 'KeyQ'); await adv(page, 2);
    expect((await st(page)).turret.index).toBe(0);
    // Schuss: 0,25 E
    await call(page, 'setWind', 0);
    await call(page, 'setEnergy', 50);
    const e0 = (await st(page)).energy.stored;
    const shots0 = (await st(page)).shotsFired;
    await press(page, 'Mouse0'); await adv(page, 60); await release(page, 'Mouse0'); await adv(page, 1);
    const s1 = await st(page);
    const n = s1.shotsFired - shots0;
    expect(n).toBeGreaterThan(5);
    expect(e0 - s1.energy.stored + (61 / 60) * TUNING.energy.baseIncome).toBeCloseTo(n * 0.25, 0);
    // Notbetrieb
    await adv(page, 120);
    await call(page, 'setEnergy', 0);
    await press(page, 'Mouse0'); await adv(page, 2);
    expect((await st(page)).turret.starved).toBe(true);
    await adv(page, 58); await release(page, 'Mouse0');
    expect((await st(page)).energy.stored).toBeGreaterThanOrEqual(0);
    await tap(page, 'KeyE'); await adv(page, 30);
    // Figur steht bei Fertigstellung im Gebäude → herausgeschoben, danach am Boden
    const sk = (await sockets(page))[2];
    await call(page, 'teleport', sk.x + 0.4, sk.y + 3.5, sk.z);
    await call(page, 'build', 2, 'turret', 'crystal', { free: true, instant: false });
    await call(page, 'demolish', 2);
    await call(page, 'build', 5, 'turret', 'crystal', { free: true });
    const s5 = (await sockets(page))[5];
    await call(page, 'teleport', s5.x + 0.3, s5.y + 3.2, s5.z);
    await adv(page, 60 * 8 + 5);
    const p = (await st(page)).player;
    expect(Math.hypot(p.x - s5.x, p.z - s5.z)).toBeGreaterThan(TUNING.build.buildings.turret.collider.radius);
    await adv(page, 30);
    expect((await st(page)).player.grounded).toBe(true);
  });

  test('B43–B52: Zeitsteuerung', async ({ page }) => {
    await boot(page);
    await placeSafe(page);
    // B43
    for (const [step, f] of [['slow', 0.3], ['normal', 1], ['fast', 3]] as const) {
      await call(page, 'setTimeScale', step, { instant: true });
      const t0 = (await st(page)).time;
      await adv(page, 60);
      expect((await st(page)).time - t0).toBeCloseTo(f, 2);
    }
    await call(page, 'setTimeScale', 'normal', { instant: true });
    // B44
    const step = async () => (await st(page)).timeScale.step;
    await tap(page, 'KeyT'); expect(await step()).toBe('slow');
    await tap(page, 'KeyT'); expect(await step()).toBe('normal');
    await tap(page, 'KeyG'); expect(await step()).toBe('fast');
    await tap(page, 'KeyG'); expect(await step()).toBe('normal');
    await tap(page, 'KeyG'); await tap(page, 'KeyT'); expect(await step()).toBe('slow');
    await tap(page, 'Pad12'); expect(await step()).toBe('normal');
    await tap(page, 'Pad13'); expect(await step()).toBe('fast');
    await tap(page, 'TouchTimeSlow'); expect(await step()).toBe('slow');
    await tap(page, 'TouchTimeNormal'); expect(await step()).toBe('normal');
    // B45 Rampe
    await adv(page, 60);
    await press(page, 'KeyG');
    let prev = (await st(page)).timeScale.current;
    let maxJump = 0;
    for (let i = 0; i < 22; i++) {
      await adv(page, 1); await release(page, 'KeyG');
      const c = (await st(page)).timeScale.current;
      maxJump = Math.max(maxJump, c - prev); prev = c;
    }
    expect(prev).toBeGreaterThanOrEqual(1 + 0.95 * 2);
    expect(maxJump).toBeLessThanOrEqual(0.5 * 2);
    // B46: Windrad bei Schnell: 2,0 s Echtzeit, −20 E
    await call(page, 'setTimeScale', 'fast', { instant: true });
    await call(page, 'setWind', 0);
    await call(page, 'setEnergy', 80);
    const e0 = (await st(page)).energy.stored;
    await call(page, 'build', 2, 'windmill', 'crystal');
    let frames = 0;
    while ((await sockets(page))[2].state === 'building' && frames < 200) { await adv(page, 1); frames++; }
    expect(Math.abs(frames - 120)).toBeLessThanOrEqual(1);
    expect(e0 - (await st(page)).energy.stored + (frames / 20) * TUNING.energy.baseIncome).toBeCloseTo(20, 0);
    // B51: 10 FPS bei 3× → ≤ 12 Schritte, Anzeige ≈ 2,0×
    await adv(page, 30, 0.1);
    let s = await st(page);
    expect(s.timeScale.steps).toBeLessThanOrEqual(12);
    expect(s.timeScale.display).toBeCloseTo(2.0, 1);
    await expect(page.locator('#time-label')).toHaveText('2×');
    await adv(page, 30);
    await expect(page.locator('#time-label')).toHaveText('3×');
    // B47: Sprunghöhe bei 0,3× und 1×
    const jump = async (stp: string, frames: number) => {
      await call(page, 'setTimeScale', 'normal', { instant: true });
      await placeSafe(page);
      await call(page, 'setTimeScale', stp, { instant: true });
      const y0 = (await st(page)).player.y;
      await press(page, 'Space'); await adv(page, 1); await release(page, 'Space');
      let max = y0;
      for (let i = 0; i < frames; i += 5) { await adv(page, 5); max = Math.max(max, (await st(page)).player.y); }
      return max - y0;
    };
    await call(page, 'setReserve', 6);
    const j1 = await jump('normal', 90);
    const j3 = await jump('slow', 300);
    expect(j1).toBeCloseTo(TUNING.player.jumpHeight, 0);
    expect(Math.abs(j1 - j3)).toBeLessThan(0.1);
    // B48: look unabhängig vom Faktor; Toast 2,5 s Echtzeit
    const yawDelta = async (stp: string) => {
      await call(page, 'setTimeScale', stp, { instant: true });
      const y0 = (await st(page)).camera.yaw;
      await page.evaluate(() => (window as any).__driftholm.look(100, 0));
      await adv(page, 1);
      return (await st(page)).camera.yaw - y0;
    };
    await call(page, 'setReserve', 6);
    const ys = await yawDelta('slow'), yf = await yawDelta('fast');
    expect(Math.abs(ys - yf)).toBeLessThanOrEqual(Math.abs(ys) * 0.01);
    await call(page, 'setTimeScale', 'normal', { instant: true });
    await adv(page, 200);
    await call(page, 'teleport', 0, 30, 2); await adv(page, 2); // Luft: kein Ablegen; Insel ok
    const nb = await call(page, 'neighborIsland');
    await call(page, 'teleport', nb.x, nb.groundY + 2, nb.z); await adv(page, 2);
    await tap(page, 'Digit1');
    frames = 0;
    while ((await st(page)).hud.toast && frames < 300) { await adv(page, 5); frames += 5; }
    expect(Math.abs(frames - 150)).toBeLessThanOrEqual(6);
    // B49: Pause bei Zeitlupe (Pause verbraucht keine Reserve)
    await placeSafe(page);
    await call(page, 'setReserve', 6);
    await call(page, 'setTimeScale', 'slow', { instant: true });
    await tap(page, 'KeyP');
    const tp = (await st(page)).time;
    const rp = (await st(page)).reserve.value;
    await adv(page, 60);
    expect((await st(page)).time).toBe(tp);
    expect((await st(page)).reserve.value).toBe(rp);
    await tap(page, 'KeyP'); await adv(page, 30);
    s = await st(page);
    expect(s.timeScale.step).toBe('slow');
    expect(s.time).toBeGreaterThan(tp);
    // B52: Anzeige, Vignette, Tiefpass
    await adv(page, 30);
    await expect(page.locator('#time-label')).toHaveText('0,3×');
    expect(s.hud.slowmo).toBe(true);
    expect(Math.abs(s.audio.lowpass - 2200)).toBeLessThanOrEqual(100);
    await page.screenshot({ path: `${SHOTS}/m2-zeitlupe.png` });
    await tap(page, 'KeyT'); await adv(page, 30);
    s = await st(page);
    await expect(page.locator('#time-label')).toHaveText('1×');
    expect(s.hud.slowmo).toBe(false);
    expect(s.audio.lowpass).toBeGreaterThan(15000);
    await tap(page, 'KeyG'); await adv(page, 30);
    await expect(page.locator('#time-label')).toHaveText('3×');
    await expect(page.locator('#time-display')).toHaveClass(/fast/);
    // B50: Bauansicht ohne Tempowechsel; mit 'always' Zeitlupe, Rücknahme beim Schließen
    await tap(page, 'KeyG'); await adv(page, 2);
    await call(page, 'giveRelic', 'windmill', 'crystal', 1); // Platz 1 wurde in B46 verbaut
    await call(page, 'setReserve', 6);
    await tap(page, 'Digit1'); await adv(page, 40);
    s = await st(page);
    expect(s.buildView.open).toBe(true);
    expect(s.buildView.autoSlowed).toBe(false);
    expect(s.timeScale.step).toBe('normal');
    await tap(page, 'Escape'); await adv(page, 40);
    await page.evaluate(() => { (window as any).__driftholm.tuning.build.view.autoSlow = 'always'; });
    await tap(page, 'Digit1'); await adv(page, 2);
    s = await st(page);
    expect(s.buildView.autoSlowed).toBe(true);
    expect(s.timeScale.step).toBe('slow');
    await tap(page, 'Escape'); await adv(page, 40);
    expect((await st(page)).timeScale.step).toBe('normal');
    await tap(page, 'Digit1'); await adv(page, 2);
    await tap(page, 'KeyG'); await adv(page, 2);
    await tap(page, 'Escape'); await adv(page, 40);
    expect((await st(page)).timeScale.step).toBe('fast');
    await page.evaluate(() => { (window as any).__driftholm.tuning.build.view.autoSlow = 'combat'; });
  });

  test('6.6: Zeitreserve – 6 s Zeitlupe → Normal, Aktivieren unter 1 s verweigert, Aufladen, kein Aufladen bei 3×', async ({ page }) => {
    test.setTimeout(240_000);
    test.skip(!!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    await boot(page);
    await placeSafe(page);
    let s = await st(page);
    expect(s.reserve.value).toBe(6);
    await tap(page, 'KeyT');
    let frames = 1;
    while ((await st(page)).timeScale.step === 'slow' && frames < 500) { await adv(page, 1); frames++; }
    expect(Math.abs(frames - 360)).toBeLessThanOrEqual(1);
    s = await st(page);
    expect(s.reserve.value).toBe(0);
    expect(s.hud.toast).toContain('Zeitreserve leer');
    // Aufladen erst nach 1,5 s, dann 0,2 s/s
    await adv(page, 88);
    expect((await st(page)).reserve.value).toBeLessThan(0.01);
    await adv(page, 302);
    expect((await st(page)).reserve.value).toBeCloseTo(1, 1);
    // 0,5 s → verweigert
    await call(page, 'setReserve', 0.5);
    await tap(page, 'KeyT'); await adv(page, 1);
    expect((await st(page)).timeScale.step).toBe('normal');
    await expect(page.locator('#time-display')).toHaveClass(/low/);
    // bei 3× kein Aufladen
    await tap(page, 'KeyG'); await adv(page, 1);
    const r0 = (await st(page)).reserve.value;
    await adv(page, 300);
    expect((await st(page)).reserve.value).toBeCloseTo(r0, 6);
    // Entscheidung Producer: Gebäudemenü verbraucht ebenfalls (nur Pause nicht)
    await tap(page, 'KeyG'); await call(page, 'setReserve', 6);
    await placeNear(page, 0, 3.4);
    await press(page, 'KeyE'); await adv(page, 25); await release(page, 'KeyE'); await adv(page, 1);
    expect((await st(page)).buildingMenu.open).toBe(true);
    await tap(page, 'KeyT'); await adv(page, 1);
    const r1 = (await st(page)).reserve.value;
    await adv(page, 120);
    s = await st(page);
    expect(s.buildingMenu.open).toBe(true);
    expect(s.timeScale.step).toBe('slow');
    expect(s.reserve.value).toBeCloseTo(r1 - 2, 1);
    await tap(page, 'Escape'); await adv(page, 60);
    expect((await st(page)).reserve.value).toBeCloseTo(r1 - 3, 1);
    // Tod während Zeitlupe: sofort Normal, keine Reserve verbraucht bis zum Respawn; T im Tod verweigert
    const r2 = (await st(page)).reserve.value;
    await call(page, 'teleport', 0, -100, 0);
    let dead = false, f = 0;
    while (!dead && f < 600) { await adv(page, 1); f++; s = await st(page); dead = s.player.dead; }
    expect(dead).toBe(true);
    await adv(page, 1);
    s = await st(page);
    expect(s.timeScale.step).toBe('normal');
    expect(s.reserve.value).toBeGreaterThanOrEqual(r2 - (f + 1) / 60 - 1e-6);
    const r3 = s.reserve.value;
    await tap(page, 'KeyT'); await adv(page, 60);
    s = await st(page);
    expect(s.player.dead).toBe(true);
    expect(s.timeScale.step).toBe('normal');
    expect(s.reserve.value).toBeGreaterThanOrEqual(r3);
    await adv(page, 200);
    expect((await st(page)).player.dead).toBe(false);
    await page.screenshot({ path: `${SHOTS}/m2-zeitreserve.png` });
  });

  test('B54, B55, B56: Persistenz, Migration, ?test speichert nicht', async ({ page }) => {
    // B56
    await boot(page);
    await call(page, 'build', 2, 'windmill', 'crystal');
    await adv(page, 30);
    expect(await page.evaluate((k) => localStorage.getItem(k), TUNING.save.key)).toBeNull();
    // B54
    await boot(page, '?test&webgl&save');
    await call(page, 'clearSave');
    await boot(page, '?test&webgl&save');
    await call(page, 'build', 2, 'windmill', 'crystal', { instant: true });
    await adv(page, 60);
    const h3 = (await call(page, 'relics')).find((r: S) => r.id === 'H3');
    await call(page, 'teleport', h3.x + 0.5, h3.y + 0.3, h3.z); await adv(page, 3);
    await call(page, 'giveRelic', 'generator', 'crystal', 2);
    await placeSafe(page);
    await tap(page, 'Digit2'); await adv(page, 40); // Platz 2: Generator ×2 (Platz 1 = Glut-Windrad aus H3)
    await tap(page, 'KeyX'); await adv(page, 2);
    await tap(page, 'Escape'); await adv(page, 2);
    await call(page, 'setTimeScale', 'fast', { instant: true });
    await adv(page, 3);
    await call(page, 'save');
    const before = { s: await st(page), sk: await sockets(page), dr: await call(page, 'dropped'), rel: await call(page, 'relics') };
    expect(before.dr).toHaveLength(1);
    await page.reload();
    await page.waitForFunction(() => !!(window as any).__driftholm, null, { timeout: 60_000 });
    await page.evaluate(() => (window as any).__driftholm.stopLoop());
    await settleBelt(page);
    const after = { s: await st(page), sk: await sockets(page), dr: await call(page, 'dropped'), rel: await call(page, 'relics') };
    expect(after.sk.map((x: S) => [x.state, x.type, x.variant])).toEqual(before.sk.map((x: S) => [x.state, x.type, x.variant]));
    expectBeltSame(after.s.belt, before.s.belt); // Rechtecke ± wenige px (Auswahl-Anhebung läuft in Echtzeit)
    expect(after.dr.map((d: S) => d.key)).toEqual(before.dr.map((d: S) => d.key));
    expect(after.rel.map((r: S) => r.collected)).toEqual(before.rel.map((r: S) => r.collected));
    // Energie ± 1 E (Einnahmen der Frames bis zum Anhalten der Schleife nach dem Neuladen herausgerechnet)
    expect(Math.abs(after.s.energy.stored - before.s.energy.stored - after.s.time * after.s.energy.income)).toBeLessThanOrEqual(1);
    expect(after.s.timeScale.step).toBe('normal');
    // ?fresh → Startzustand
    await boot(page, '?test&webgl&save&fresh');
    expect((await sockets(page))[2].state).toBe('empty');
    // kaputtes JSON (vorher auf eine Seite ohne Speichern wechseln: pagehide speichert sonst darüber)
    await boot(page);
    await page.evaluate((k) => localStorage.setItem(k, '{kaputt'), TUNING.save.key);
    const errs = await boot(page, '?test&webgl&save');
    expect((await st(page)).energy.stored).toBeGreaterThan(55);
    expect(errs).toEqual([]);
    // B55 Migration
    await boot(page);
    await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({
      version: 1, savedAt: 0, time: 10, energy: 50, collected: [], crystalReturns: [],
      inventory: { 'windmill:crystal': 2, 'generator:crystal': 1, 'turret:crystal': 1, 'pylon:crystal': 1, 'windmill:glut': 1, 'turret:glut': 1 },
      sockets: [{ id: 0, state: 'ready', type: 'turret', variant: 'crystal', hp: 300 }, { id: 1, state: 'ready', type: 'turret', variant: 'crystal', hp: 300 }],
    })), TUNING.save.key);
    await boot(page, '?test&webgl&save');
    const s = await st(page);
    expect(s.belt.slots.filter((x: S) => x).length).toBe(5);
    const dr = await call(page, 'dropped');
    expect(dr).toHaveLength(1);
    expect(Math.hypot(dr[0].x - TUNING.player.spawnX, dr[0].z - TUNING.player.spawnZ)).toBeLessThan(4);
    expect(JSON.parse((await page.evaluate((k) => localStorage.getItem(k), TUNING.save.key))!).version).toBe(TUNING.save.version);
    await call(page, 'clearSave');
  });

  test('Screenshot: Insel mit Gebäuden (Bau läuft, Kuppel, Windrad)', async ({ page }) => {
    await boot(page);
    await call(page, 'build', 2, 'windmill', 'crystal', { instant: true, free: true });
    await call(page, 'build', 3, 'pylon', 'crystal', { instant: true, free: true });
    await call(page, 'build', 4, 'generator', 'glut', { instant: true, free: true });
    await call(page, 'build', 7, 'windmill', 'glut', { free: true });
    await call(page, 'setWind', 0.9);
    await adv(page, 200);
    // Kamera hinter die Figur Richtung Sockel 3/4 (Süden)
    await call(page, 'teleport', 0, 8, -6);
    await call(page, 'setCameraYaw', Math.PI);
    await page.evaluate(() => (window as any).__driftholm.look(0, -40));
    await adv(page, 60);
    await page.screenshot({ path: `${SHOTS}/m2-insel-gebaeude.png` });
    expect(yawToCenter(1, 1)).toBeCloseTo(Math.PI / 4, 5);
  });

  test('R8: Gamepad-Verdrahtung – Y tippen/halten am Turm, Steuerkreuz im Menü, Y = Ablegen in der Bauansicht', async ({ page }) => {
    const errors = await boot(page);
    // Y tippen am Turm → einsteigen beim Loslassen; Y im Turm → aussteigen
    await placeNear(page, 0, 3.4);
    await press(page, 'Pad3'); await adv(page, 5); await release(page, 'Pad3'); await adv(page, 2);
    let s = await st(page);
    expect(s.mode).toBe('turret');
    expect(s.buildingMenu.open).toBe(false);
    await tap(page, 'Pad3'); await adv(page, 30);
    expect((await st(page)).mode).toBe('foot');
    // Y halten → Gebäudemenü nach 0,35 s, Loslassen bestätigt nichts
    await placeNear(page, 0, 3.4);
    await press(page, 'Pad3'); await adv(page, Math.ceil(TUNING.build.menuHoldTime * 60) + 2);
    s = await st(page);
    expect(s.buildingMenu.open).toBe(true);
    expect(s.buildingMenu.openedByHold).toBe(true);
    await release(page, 'Pad3'); await adv(page, 2);
    s = await st(page);
    expect(s.buildingMenu.open).toBe(true);
    expect(s.mode).toBe('foot');
    // Steuerkreuz ↓/↑ bewegt die Markierung statt die Zeit zu ändern
    expect(s.buildingMenu.hovered).toBe(0);
    await tap(page, 'Pad13'); await adv(page, 1);
    s = await st(page);
    expect(s.buildingMenu.hovered).toBe(1);
    expect(s.timeScale.step).toBe('normal');
    await tap(page, 'Pad12'); await adv(page, 1);
    s = await st(page);
    expect(s.buildingMenu.hovered).toBe(0);
    expect(s.timeScale.step).toBe('normal');
    // B schließt
    await tap(page, 'Pad1'); await adv(page, 2);
    expect((await st(page)).buildingMenu.open).toBe(false);
    // X öffnet die Bauansicht, Y legt ab
    await placeSafe(page);
    await tap(page, 'Pad2'); await adv(page, 40);
    s = await st(page);
    expect(s.buildView.open).toBe(true);
    const n0 = s.belt.slots[0].n, d0 = (await call(page, 'dropped')).length;
    await tap(page, 'Pad3'); await adv(page, 2);
    s = await st(page);
    expect(s.belt.slots[0]?.n ?? 0).toBe(n0 - 1);
    expect((await call(page, 'dropped')).length).toBe(d0 + 1);
    expect(errors).toEqual([]);
  });

  test('Kamera zu Fuß: Baumkrone zwischen Kamera und Figur wird ausgeblendet, Kamera springt nicht', async ({ page }) => {
    const errors = await boot(page);
    const dec = (await call(page, 'decor')).home as { x: number; z: number }[];
    let found = false;
    for (const t of dec) {
      // Figur 2,2 m vor dem Baum, Kamera blickt nach −z (dahinter = +z) → Krone liegt zwischen Kamera und Figur
      await call(page, 'setCameraYaw', 0);
      await call(page, 'teleport', t.x, 6, t.z - 2.2);
      await adv(page, 60);
      const s = await st(page);
      if (s.camera.crownsOccluding === 0) continue;
      found = true;
      expect(s.camera.crownsFaded).toBeGreaterThan(0);
      // Kamera bleibt auf Abstand (keine Kollision mit der Krone)
      const p = s.player, c = s.camera.position;
      expect(Math.hypot(c.x - p.x, c.z - p.z)).toBeGreaterThan(TUNING.camera.distance - 1);
      await page.screenshot({ path: `${SHOTS}/m2-kamera-krone.png` });
      // umdrehen: Krone liegt vor der Figur, nicht mehr verdeckend → wieder eingeblendet nach fadeTime
      await call(page, 'setCameraYaw', Math.PI);
      await adv(page, Math.ceil(TUNING.camera.crownFade.fadeTime * 60) + 30);
      const s2 = await st(page);
      expect(s2.camera.crownsOccluding).toBe(0);
      expect(s2.camera.crownsFaded).toBe(0);
      break;
    }
    expect(found).toBe(true);
    expect(errors).toEqual([]);
  });
});
