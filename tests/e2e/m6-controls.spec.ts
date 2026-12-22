/**
 * M6 Stufe 2 – Steuerung (docs/specs/M6-klang-einstellungen.md 11.1, 12.2, 13, 20, 21.2): T5, E3, E4, Z8 (Belegen nur mit Tastatur
 * bzw. nur mit Gamepad), R2 (Rumble), R4 (Glyphen), R5 (Trigger), Hinweise aus der Belegung, Zurücksetzen, Neuladen.
 * Screenshots des Reiters „Steuerung“ (Belegen, Konflikt) bei 1280 × 720 und 640 × 360.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, type Page } from '@playwright/test';
import { SHOTS, type S, boot, reload, st, adv, advQ, call, press, release, log, enterTurret, fakePad, padSet } from './m3-qa-helpers';
import { checkTabLayout } from './m6-helpers';

/**
 * Tipp ohne Zeichnen: Menü und Spiel lesen Eingaben im Spielschritt. Mit Zeichnen je Tipp (SwiftShader) lief T5 auf dem
 * CI-Läufer an die 150-s-Grenze; gezeichnet wird weiter mit adv() (Sprung-/Laufmessung, vor Screenshots).
 */
const tap = async (page: Page, code: string) => { await press(page, code); await advQ(page, 1); await release(page, code); await advQ(page, 1); };
const rects = (page: Page): Promise<S> => call(page, 'settingsRects');
const rowIndex = async (page: Page, id: string) => (await rects(page)).rows.findIndex((r: S) => r.id === id);
const keys = async (page: Page) => (await st(page)).settings.controls;
/** Zeile fokussieren (wie ↓ bis dorthin) */
async function focusRow(page: Page, id: string) {
  const i = await rowIndex(page, id);
  expect(i, id).toBeGreaterThanOrEqual(0);
  await call(page, 'settingsFocusRow', i);
  await adv(page, 1);
  return i;
}

test.describe('M6 Stufe 2 – Belegen (Desktop)', () => {
  test('T5/E3/E4/Z8 Tastatur: Benutzen auf F (kein Konflikt), auf Leertaste → Tauschen, gesperrte Codes, Spielen mit neuer Belegung, Hinweise, Neuladen, Zurücksetzen', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = await boot(page);
    await tap(page, 'KeyP');
    await tap(page, 'ArrowDown'); await tap(page, 'Enter');
    await tap(page, 'KeyE');
    expect((await st(page)).settingsMenu.tab).toBe('controls');
    const r0 = await rects(page);
    // Tastatur-Bereich sichtbar (Desktop), Gamepad-Bereich erst mit Pad
    expect(r0.rows.some((r: S) => r.id === 'kb.interact')).toBe(true);
    expect(r0.rows.some((r: S) => r.id === 'pad.interact')).toBe(false);
    // E3 Teil 1: Benutzen (Zweitfeld) auf F – F ist auch „Gürtel/Truhe“, aber in der Bauansicht → kein Konflikt
    const row = await focusRow(page, 'kb.interact');
    await tap(page, 'ArrowRight');
    expect((await rects(page)).slot).toBe(1);
    await tap(page, 'Enter');
    expect((await rects(page)).capture).toEqual({ row, slot: 1 });
    await expect(page.locator(`#settings .st-row[data-id="kb.interact"] .st-key.listen`)).toHaveCount(1);
    await adv(page, 1);
    await page.screenshot({ path: `${SHOTS}/m6-controls-listen-1280x720.png` });
    await tap(page, 'KeyF');
    expect((await rects(page)).capture).toBeNull();
    expect((await keys(page)).keys.interact).toEqual(['KeyE', 'KeyF']);
    // E4: gesperrte Codes (F5, Pad9 am Tastaturfeld zählt nicht) werden nicht belegt; Escape bricht ab
    await tap(page, 'ArrowLeft');
    await tap(page, 'Enter');
    await tap(page, 'F5');
    let r = await rects(page);
    expect(r.capture).toEqual({ row, slot: 0 });
    await expect(page.locator('#settings .st-row[data-id="kb.interact"] .st-msg')).toContainText('gesperrt');
    await tap(page, 'Escape');
    r = await rects(page);
    expect(r.capture).toBeNull();
    expect((await st(page)).settingsMenu.open).toBe(true);
    expect((await keys(page)).keys.interact).toEqual(['KeyE', 'KeyF']);
    // Debug-Weg wie im Menü: gesperrt bzw. Konflikt ohne Tauschen ändert nichts
    expect(await call(page, 'rebind', 'jump', 0, 'Escape')).toMatchObject({ ok: false, reason: 'reserved' });
    expect(await call(page, 'rebind', 'sprint', 0, 'KeyP')).toMatchObject({ ok: false, reason: 'fixed', conflict: { action: 'pause' } });
    // E3 Teil 2: Benutzen (Hauptfeld) auf Leertaste → Konflikt mit Springen (Zu Fuß) → Tauschen ⇒ Springen = E
    await tap(page, 'Enter');
    await tap(page, 'Space');
    r = await rects(page);
    expect(r.conflict).toMatchObject({ row, code: 'Space', action: 'jump', context: 'foot', fixed: false, swap: true });
    await expect(page.locator('#settings .st-row[data-id="kb.interact"] .st-msg')).toHaveText('Leertaste ist schon „Springen / Jetpack“ (Zu Fuß). Tauschen?');
    await adv(page, 1);
    await page.screenshot({ path: `${SHOTS}/m6-controls-conflict-1280x720.png` });
    // ← → wechselt zwischen Tauschen/Abbrechen, Enter wählt
    await tap(page, 'ArrowRight');
    expect((await rects(page)).conflict.swap).toBe(false);
    await tap(page, 'ArrowLeft');
    await tap(page, 'Enter');
    let c = await keys(page);
    log('E3 Belegung nach Tauschen', c.keys);
    expect(c.keys.interact).toEqual(['Space', 'KeyF']);
    expect(c.keys.jump).toEqual(['KeyE']);
    // Z6 mit Belegungszeilen
    await checkTabLayout(page, 'controls', '1280x720');
    // Hinweise lesen die aktuelle Belegung
    await tap(page, 'Escape'); await tap(page, 'KeyP');
    expect((await st(page)).paused).toBe(false);
    await adv(page, 2);
    let s = await st(page);
    log('Hinweis zu Fuß nach dem Tauschen', s.controls.hint);
    expect(s.controls.hint).toContain('E Springen');
    // Spielen: E springt, Leertaste nicht mehr
    const y0 = s.player.y;
    await tap(page, 'Space');
    let ys: number[] = await page.evaluate(() => { const d = (window as any).__driftholm; const o: number[] = []; for (let i = 0; i < 40; i++) { d.advance(1); o.push(d.state().player.y); } return o; });
    expect(Math.max(...ys) - y0).toBeLessThan(0.2);
    await tap(page, 'KeyE');
    ys = await page.evaluate(() => { const d = (window as any).__driftholm; const o: number[] = []; for (let i = 0; i < 60; i++) { d.advance(1); o.push(d.state().player.y); } return o; });
    log('E3 Sprunghöhe mit E (m)', +(Math.max(...ys) - y0).toFixed(3));
    expect(Math.max(...ys) - y0).toBeGreaterThan(1.2);
    // Bewegung als Aktion: Vorwärts auf I – I läuft, W nicht mehr
    expect(await call(page, 'rebind', 'moveForward', 0, 'KeyI')).toMatchObject({ ok: true });
    await adv(page, 60);
    s = await st(page);
    let p0 = s.player;
    await press(page, 'KeyW'); await adv(page, 30); await release(page, 'KeyW'); await adv(page, 2);
    s = await st(page);
    expect(Math.hypot(s.player.x - p0.x, s.player.z - p0.z)).toBeLessThan(0.05);
    p0 = s.player;
    await press(page, 'KeyI'); await adv(page, 30); await release(page, 'KeyI'); await adv(page, 2);
    s = await st(page);
    expect(Math.hypot(s.player.x - p0.x, s.player.z - p0.z)).toBeGreaterThan(1);
    expect(s.controls.moveLabel).toBe('IASD');
    // Neuladen behält die Belegung (Speichern nach 0,5 s)
    await adv(page, 40);
    const stored = JSON.parse((await call(page, 'settingsStored'))!);
    expect(stored.controls.keys).toEqual({ interact: ['Space', 'KeyF'], jump: ['KeyE'], moveForward: ['KeyI', 'ArrowUp'] });
    await reload(page, '?test&webgl');
    s = await st(page);
    expect(s.settings.controls.keys.jump).toEqual(['KeyE']);
    expect(s.controls.keys.jump).toContain('KeyE');
    expect(s.controls.keys.jump).not.toContain('Space');
    // Reiter zurücksetzen (Steuerung) → Standard, Hinweis wieder „Leertaste Springen“
    await call(page, 'settingsOpen', 'controls');
    await call(page, 'settingsFocusRow', 0);
    await tap(page, 'ArrowUp'); // Fußleiste über „↑ aus der ersten Zeile“ geht nicht – direkt: ↓ bis Fußleiste ist lang; Rückfrage per Klick
    await page.click('#settings .st-reset');
    await page.click('#settings .st-yes');
    await adv(page, 2);
    expect((await keys(page)).keys).toEqual({});
    await call(page, 'settingsClose');
    await tap(page, 'KeyP');
    await adv(page, 2);
    expect((await st(page)).controls.hint).toContain('Leertaste Springen');
    expect(errors).toEqual([]);
  });

  test('T5/Z8 Gamepad: Bereich erscheint mit dem Pad, Belegen mit A, B bricht ab, Start gesperrt, Konflikt mit Bauansicht → Tauschen, Spielen; Glyphen-Familien (R4)', async ({ page }) => {
    test.setTimeout(120_000);
    await fakePad(page);
    const errors = await boot(page);
    // Xbox-Kennung → Buchstaben A/B/X/Y (wie M1–M5)
    expect(await call(page, 'padProfile', '045e-02fd-Xbox Wireless Controller')).toBe('xbox');
    await tap(page, 'Pad9');
    await tap(page, 'Pad13'); await tap(page, 'Pad0');
    await tap(page, 'Pad5');
    expect((await st(page)).settingsMenu.tab).toBe('controls');
    const row = await focusRow(page, 'pad.jump');
    await tap(page, 'Pad0');
    expect((await rects(page)).capture).toEqual({ row, slot: 0 });
    // Start (Pad9) ist gesperrt, das Menü bleibt offen
    await tap(page, 'Pad9');
    expect((await st(page)).settingsMenu.open).toBe(true);
    expect((await rects(page)).capture).toEqual({ row, slot: 0 });
    // B bricht ab
    await tap(page, 'Pad1');
    expect((await rects(page)).capture).toBeNull();
    expect((await st(page)).settingsMenu.open).toBe(true);
    // Springen auf X (Pad2) → Konflikt mit Bauansicht → Tauschen ⇒ Bauansicht = A
    await tap(page, 'Pad0');
    await tap(page, 'Pad2');
    const r = await rects(page);
    expect(r.conflict).toMatchObject({ code: 'Pad2', action: 'buildView', context: 'foot' });
    await tap(page, 'Pad0');
    const c = await keys(page);
    log('T5 Gamepad-Belegung', c.pad);
    expect(c.pad).toEqual({ jump: 'Pad2', buildView: 'Pad0' });
    // Spielen: X springt
    await tap(page, 'Pad1');
    await tap(page, 'Pad9');
    expect((await st(page)).paused).toBe(false);
    const y0 = (await st(page)).player.y;
    await tap(page, 'Pad2');
    const ys: number[] = await page.evaluate(() => { const d = (window as any).__driftholm; const o: number[] = []; for (let i = 0; i < 60; i++) { d.advance(1); o.push(d.state().player.y); } return o; });
    expect(Math.max(...ys) - y0).toBeGreaterThan(1.2);
    // Hinweis am Gamepad (Stick kurz bewegt → Gamepad aktiv): Buchstaben A/B/X/Y
    await padSet(page, { axes: [0, 0, 0.5, 0] }); await adv(page, 2); await padSet(page, {}); await adv(page, 2);
    let s = await st(page);
    log('Hinweis Gamepad (A/B/X/Y)', s.controls.hint);
    expect(s.controls.hint).toContain('X Springen');
    // R4: DualSense-Kennung → L1/R1 + Positions-Glyphen; unbekannt → Neutral
    expect(await call(page, 'padProfile', '054c-0ce6-Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)')).toBe('ps');
    await adv(page, 2);
    s = await st(page);
    expect(s.controls.family).toBe('ps');
    await expect(page.locator('#hint .pg-w').first()).toBeVisible(); // Springen = West-Position
    expect(s.controls.hint).not.toContain('X Springen');
    await call(page, 'gliderBoard');
    await adv(page, 200);
    expect((await st(page)).controls.hint).toContain('L1/R1 Kurve');
    await page.screenshot({ path: `${SHOTS}/m6-glyphs-ps-1280x720.png` });
    expect(await call(page, 'padProfile', 'Some Unknown Pad (Vendor: 1234 Product: 5678)')).toBe('neutral');
    await adv(page, 2);
    expect((await st(page)).controls.family).toBe('neutral');
    expect(await call(page, 'padProfile', '045e-02fd-Xbox Wireless Controller')).toBe('xbox');
    await adv(page, 2);
    expect((await st(page)).controls.hint).toContain('LB/RB Kurve');
    // Auswahl im Menü schlägt die Erkennung
    await call(page, 'setSetting', 'controls.padGlyphs', 'neutral');
    await adv(page, 2);
    expect((await st(page)).controls.family).toBe('neutral');
    expect(errors).toEqual([]);
  });

  test('R5/R2/R3: Trigger-Schwelle 0,3, Rumble mit Abstand, radiale Totzone am nachgebildeten Pad', async ({ page }) => {
    test.setTimeout(90_000);
    await fakePad(page);
    const errors = await boot(page);
    await enterTurret(page, 0);
    // R5: RT 0,25 → kein Schuss, 0,35 → Schuss
    const setTrig = (v: number) => page.evaluate((v) => { const p = (window as any).__pad; p.buttons[7] = { pressed: v > 0.1, touched: v > 0, value: v }; }, v);
    const shots0 = (await st(page)).shotsFired;
    await setTrig(0.25); await adv(page, 30);
    expect((await st(page)).shotsFired).toBe(shots0);
    await setTrig(0.35); await adv(page, 30);
    const shots1 = (await st(page)).shotsFired;
    log('R5 Schüsse bei 0,25 / 0,35', [0, shots1 - shots0]);
    expect(shots1).toBeGreaterThan(shots0);
    // R2 Gamepad: Rumble je bemanntem Schuss, höchstens eins je 0,1 s
    let s = await st(page);
    log('R2 Rumble-Protokoll (Schüsse)', { n: s.haptics.rumbleCount, last: s.haptics.rumbleLog.slice(-3) });
    expect(s.haptics.rumbleLog.some((e: S) => e.pattern === 'shot')).toBe(true);
    const ts = s.haptics.rumbleLog.map((e: S) => e.t);
    for (let i = 1; i < ts.length; i++) expect(ts[i] - ts[i - 1]).toBeGreaterThanOrEqual(0.1 - 1e-6);
    await setTrig(0); await adv(page, 2);
    // Gamepad-Vibration 0 % → nichts
    await call(page, 'setSetting', 'controls.padVibrate', 0);
    const n0 = (await st(page)).haptics.rumbleCount;
    await setTrig(1); await adv(page, 30); await setTrig(0); await adv(page, 2);
    expect((await st(page)).haptics.rumbleCount).toBe(n0);
    // R3 radial: (0,1; 0,1) → 0; (0,96; 0) → 1 (Blick-Stick Feinzone im Turm: volle Auslenkung bleibt 1)
    await padSet(page, { axes: [0, 0, 0.1, 0.1] });
    await adv(page, 2);
    s = await st(page);
    expect(s.controls.look.x).toBe(0);
    await call(page, 'setSetting', 'camera.sensPad', 1);
    await padSet(page, { axes: [0, 0, 0.96, 0] });
    await adv(page, 2);
    const full = (await st(page)).controls.look.x;
    await padSet(page, { axes: [0, 0, 1, 0] });
    await adv(page, 2);
    expect((await st(page)).controls.look.x).toBeCloseTo(full, 6);
    await padSet(page, {});
    // nicht-standardisiertes Mapping → Hinweis einmal je Gerät
    await page.evaluate(() => { const p = (window as any).__pad; p.mapping = ''; p.id = 'Odd Pad'; });
    await adv(page, 2);
    expect((await st(page)).hud.toast).toContain('ohne Standard-Belegung');
    expect(errors).toEqual([]);
  });

  test('Screenshots Reiter „Steuerung“ 640 × 360 (Belegen, Konflikt) und Z6', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 640, height: 360 });
    const errors = await boot(page);
    await tap(page, 'KeyP');
    await call(page, 'settingsOpen', 'controls');
    await adv(page, 2);
    await checkTabLayout(page, 'controls', '640x360');
    await focusRow(page, 'kb.sprint');
    await tap(page, 'Enter');
    await page.screenshot({ path: `${SHOTS}/m6-controls-listen-640x360.png` });
    await tap(page, 'KeyB');
    expect((await rects(page)).conflict).toMatchObject({ action: 'buildView', context: 'foot' });
    await page.screenshot({ path: `${SHOTS}/m6-controls-conflict-640x360.png` });
    // Konflikt-Zeile: Steuerelemente ≥ 40 px, im Bild
    const r = await rects(page);
    const row = r.rows[r.conflict.row];
    for (const c of row.controls) { expect(Math.min(c.w, c.h)).toBeGreaterThanOrEqual(40); expect(c.y + c.h).toBeLessThanOrEqual(r.rowsClip.y + r.rowsClip.h + 0.5); }
    await tap(page, 'Escape');
    expect((await rects(page)).conflict).toBeNull();
    expect((await keys(page)).keys).toEqual({});
    expect(errors).toEqual([]);
  });
});
