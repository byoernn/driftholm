/**
 * M6 Stufe 1 – Einstellungen, Busse, Grafik, Komfort, Inhaltshinweis (docs/specs/M6-klang-einstellungen.md 20, 21.2):
 * T1, T2, T6; E1, E2 (ohne Belegung), E5, E9–E12, K2, R1, R6, R7 (Desktop). Touch: m6-touch.spec.ts.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { SHOTS, type S, boot, reload, st, adv, advQ, call, press, release, tap, log } from './m3-qa-helpers';
import { TABS, checkTabLayout, inside, overlap, settingsJson } from './m6-helpers';

const SK = TUNING.settings.key;
const pause = async (page: Page) => { await tap(page, 'KeyP'); expect((await st(page)).paused).toBe(true); };
const menu = async (page: Page) => (await st(page)).settingsMenu;
const rects = (page: Page): Promise<S> => call(page, 'settingsRects');
/** Audio-Bus erreicht den Wert (Echtzeit-Rampe im Audio-Thread) */
const busUntil = (page: Page, cond: string) => page.waitForFunction(`(() => { const b = window.__driftholm.state().audio.buses; return ${cond}; })()`, null, { timeout: 5_000 });

/**
 * Tipp ohne Zeichnen: das Menü liest Eingaben im Spielschritt, nicht beim Zeichnen. walkAll macht ~250 Tipps; mit Zeichnen
 * (SwiftShader, Grafikstufen-Wechsel) lief der Test auf dem CI-Läufer über 4 min.
 */
const tapQ = async (page: Page, code: string) => { await press(page, code); await advQ(page, 1); await release(page, code); await advQ(page, 1); };

/** Z8: alle Zeilen aller Reiter nur mit Tasten ändern (und zurückstellen); Rückgabe: Anzahl geänderter Zeilen */
async function walkAll(page: Page, k: { down: string; left: string; right: string; next: string; confirm: string }) {
  const tap = tapQ;
  let changed = 0;
  for (let t = 0; t < TABS.length; t++) {
    expect((await menu(page)).tab).toBe(TABS[t]);
    const r = await rects(page);
    const rows = r.rows.filter((x: S) => x.kind !== 'text');
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      expect((await rects(page)).focusRow, `${TABS[t]} Fokus`).toBe(r.rows.indexOf(row));
      if (row.kind === 'bind') {
        // Belegungszeilen: Erreichbarkeit hier, Belegen selbst prüft m6-controls.spec.ts (T5)
      } else if (row.id === 'diag') {
        // Diagnose: kein Einstellungswert (eigener Speicher), Schalter prüft diag.spec.ts
      } else if (row.kind === 'button') {
        if (row.id === 'hintsReset') {
          await page.evaluate(() => localStorage.setItem('driftholm.hint.gliderPitch', '1'));
          await tap(page, k.confirm);
          expect(await page.evaluate(() => localStorage.getItem('driftholm.hint.gliderPitch'))).toBeNull();
          changed++;
        }
      } else {
        const before = await settingsJson(page);
        let back = k.left;
        await tap(page, k.right);
        if ((await settingsJson(page)) === before) { await tap(page, k.left); back = k.right; }
        expect(await settingsJson(page), `${TABS[t]}/${row.id} änderbar`).not.toBe(before);
        changed++;
        await tap(page, back);
      }
      if (i < rows.length - 1) await tap(page, k.down);
    }
    await tap(page, k.next);
  }
  return changed;
}

test.describe('M6 Stufe 1 – Einstellungen (Desktop)', () => {
  test('E9/E5/E1/T2/K2: Standard „Flugzeug“, Menü mit Maus und Tastatur, Lautstärken über Tasten, Busse, Neuladen, ?fresh', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = await boot(page);
    // E9: leerer Speicher → Gleiter invertiert, nichts geschrieben
    let s = await st(page);
    expect(s.glider.invertPitch).toBe(true);
    expect(s.settings.controls.gliderInvert).toBe(true);
    expect(await call(page, 'settingsStored')).toBeNull();
    // T1/Z10: vor der ersten Geste kein Ton (kein AudioContext)
    expect(s.audio.ctxState).toBe('none');
    // E1 Maus: Pause → Klick „Einstellungen“ (Geste startet den Ton)
    await pause(page);
    await expect(page.locator('#opt-settings')).toBeVisible();
    await expect(page.locator('#content-note')).toBeVisible();
    await page.click('#opt-settings');
    await adv(page, 2);
    expect(await menu(page)).toMatchObject({ open: true, tab: 'sound', focus: 0 });
    await expect(page.locator('#settings')).toBeVisible();
    await page.waitForFunction(() => (window as any).__driftholm.state().audio.ctxState === 'running', null, { timeout: 5_000 });
    s = await st(page);
    log('T2 Busse ab Werk', s.audio.buses);
    const B = TUNING.audio.buses;
    expect(s.audio.targets.master).toBeCloseTo(B.master * 0.8 * 0.8, 6);
    expect(s.audio.targets.music).toBeCloseTo(B.music * 0.7 * 0.7, 6);
    expect(s.audio.targets.ambience).toBeCloseTo(B.ambience * 0.9 * 0.9, 6);
    // Esc schließt → Pause-Liste, „Einstellungen“ gewählt
    await tap(page, 'Escape');
    expect((await menu(page)).open).toBe(false);
    expect((await st(page)).paused).toBe(true);
    // E1 Tastatur: ↑ ↓ wählt, Enter öffnet
    await tap(page, 'ArrowUp');
    expect((await menu(page)).pauseSel).toBe(0);
    await tap(page, 'ArrowDown');
    expect((await menu(page)).pauseSel).toBe(1);
    await expect(page.locator('#opt-settings')).toHaveClass(/kfocus/);
    await tap(page, 'Enter');
    expect(await menu(page)).toMatchObject({ open: true, tab: 'sound' });
    // K2 Musik 0 % über Tasten (↓ ↓, ← halten mit Wiederholung)
    await tap(page, 'ArrowDown'); await tap(page, 'ArrowDown');
    expect((await rects(page)).rows[(await menu(page)).focus].id).toBe('audio.music');
    await press(page, 'ArrowLeft'); await adv(page, 60); await release(page, 'ArrowLeft'); await adv(page, 1);
    // 1 s gehalten: sofort 1 Schritt, ab 0,35 s alle 0,08 s → 8–9 Schritte à 5 %
    const held = (await st(page)).settings.audio.music;
    log('T2 Musik nach 1 s ← halten', held);
    expect([70 - 9 * 5, 70 - 8 * 5]).toContain(held);
    await press(page, 'ArrowLeft'); await adv(page, 90); await release(page, 'ArrowLeft'); await adv(page, 1);
    expect((await st(page)).settings.audio.music).toBe(0);
    await busUntil(page, 'b.music < 0.001');
    s = await st(page);
    log('K2 Musik 0 %: Busse', s.audio.buses);
    expect(s.audio.buses.fx).toBeCloseTo(B.fx, 3); // Horn hängt an „Effekte“ und bleibt hörbar
    // Effekte 0 % (↑), Ambiente 0 % per Debug wie im Menü
    await tap(page, 'ArrowUp');
    await press(page, 'ArrowLeft'); await adv(page, 200); await release(page, 'ArrowLeft'); await adv(page, 1);
    expect((await st(page)).settings.audio.fx).toBe(0);
    await busUntil(page, 'b.fx < 0.001 && b.ambience > 0.5');
    await call(page, 'setSetting', 'audio.ambience', 0);
    await busUntil(page, 'b.ambience < 0.001');
    await call(page, 'setSetting', 'audio.fx', 100);
    await busUntil(page, 'b.fx > 0.99');
    await page.screenshot({ path: `${SHOTS}/m6-klang-1280x720.png` });
    // E5: gespeichert nach 0,5 s Ruhe – Neuladen behält alles
    await adv(page, 40);
    const stored = JSON.parse((await call(page, 'settingsStored'))!);
    expect(stored.audio).toMatchObject({ music: 0, fx: 100, ambience: 0 });
    await reload(page, '?test&webgl');
    s = await st(page);
    expect(s.settings.audio).toMatchObject({ master: 80, fx: 100, music: 0, ambience: 0 });
    expect(s.audio.targets.music).toBe(0);
    // „Spiel neu“ (?fresh) lässt die Einstellungen unverändert
    await reload(page, '?test&webgl&save&fresh');
    expect((await st(page)).settings.audio.music).toBe(0);
    expect(errors).toEqual([]);
  });

  test('E5 Migration: alter Schlüssel „0“ → Direkt, alter Schlüssel gelöscht; Reiter zurücksetzen mit Rückfrage', async ({ page }) => {
    const errors = await boot(page);
    await page.evaluate(() => { localStorage.removeItem('driftholm.settings'); localStorage.setItem('driftholm.opt.invertPitch', '0'); });
    await reload(page, '?test&webgl');
    let s = await st(page);
    expect(s.glider.invertPitch).toBe(false);
    expect(s.settings.controls.gliderInvert).toBe(false);
    expect(await page.evaluate(() => localStorage.getItem('driftholm.opt.invertPitch'))).toBeNull();
    expect(JSON.parse((await call(page, 'settingsStored'))!).controls.gliderInvert).toBe(false);
    // im Menü umstellen (Steuerung → Gleiter-Nicken, Klick auf den Wert)
    await call(page, 'settingsOpen', 'controls');
    await page.click('#settings .st-row[data-id="controls.gliderInvert"] .st-choice');
    await adv(page, 1);
    expect((await st(page)).glider.invertPitch).toBe(true);
    await expect(page.locator('#settings .st-row[data-id="controls.gliderInvert"] .st-choice')).toHaveText('Flugzeug (hoch = runter)');
    // Reiter zurücksetzen: Fußleiste → Rückfrage → Nein ändert nichts, Ja setzt zurück
    await call(page, 'setSetting', 'controls.autoLevel', 'strong');
    await tap(page, 'ArrowDown'); await tap(page, 'ArrowDown');
    expect((await rects(page)).focusRow).toBe(-1);
    await tap(page, 'ArrowRight');
    expect((await rects(page)).focusRow).toBe(-2);
    await tap(page, 'Enter');
    expect((await menu(page)).ask).toBe('tab');
    await expect(page.locator('#settings .st-ask')).toBeVisible();
    await tap(page, 'Enter'); // Fokus steht auf „Nein“
    expect((await menu(page)).ask).toBeNull();
    expect((await st(page)).settings.controls.autoLevel).toBe('strong');
    await page.click('#settings .st-reset');
    await page.click('#settings .st-yes');
    await adv(page, 1);
    s = await st(page);
    expect(s.settings.controls.autoLevel).toBe('normal');
    expect(s.settings.controls.gliderInvert).toBe(true);
    expect(s.glider.autoLevel).toBe('normal');
    expect(errors).toEqual([]);
  });

  test('E1/E2/Z8 nur Tastatur und nur Gamepad: jede Zeile jedes Reiters erreichbar und änderbar', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = await boot(page);
    await pause(page);
    await tap(page, 'ArrowDown'); await tap(page, 'Enter');
    const nKey = await walkAll(page, { down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', next: 'KeyE', confirm: 'Enter' });
    expect((await menu(page)).tab).toBe('sound');
    // Reiter rückwärts: Q und Umschalt+Tab
    await tap(page, 'KeyQ');
    expect((await menu(page)).tab).toBe('info');
    await page.keyboard.press('Shift+Tab'); await adv(page, 2);
    expect((await menu(page)).tab).toBe('comfort');
    await tap(page, 'Escape');
    await tap(page, 'KeyP');
    expect((await st(page)).paused).toBe(false);
    // Gamepad: Start pausiert, Steuerkreuz ↓, A öffnet; B schließt
    await call(page, 'resetSettings');
    await tap(page, 'Pad9');
    expect((await st(page)).paused).toBe(true);
    await tap(page, 'Pad13'); await tap(page, 'Pad0');
    expect(await menu(page)).toMatchObject({ open: true });
    await call(page, 'settingsOpen', 'sound');
    const nPad = await walkAll(page, { down: 'Pad13', left: 'Pad14', right: 'Pad15', next: 'Pad5', confirm: 'Pad0' });
    log('Z8 geänderte Zeilen Tastatur / Gamepad', [nKey, nPad]);
    expect(nKey).toBeGreaterThanOrEqual(24);
    // Stufe 2: mit erkanntem Gamepad zeigt „Steuerung“ zusätzlich 6 Gamepad-Zeilen (Sticks, Y, Totzone, Kurve, Vibration, Zeichen)
    expect(nPad).toBe(nKey + 6);
    await tap(page, 'Pad4');
    expect((await menu(page)).tab).toBe('info');
    await tap(page, 'Pad1');
    expect((await menu(page)).open).toBe(false);
    expect((await st(page)).paused).toBe(true);
    // Start im Menü setzt das Spiel fort („Einstellungen“ ist nach dem Schließen noch gewählt)
    expect((await menu(page)).pauseSel).toBe(1);
    await tap(page, 'Pad0');
    expect((await menu(page)).open).toBe(true);
    await tap(page, 'Pad9');
    expect((await menu(page)).open).toBe(false);
    expect((await st(page)).paused).toBe(false);
    expect(errors).toEqual([]);
  });

  test('Maus: −/+ und Ziehen über die Zeile; Z6 bei 1280×720; R6 Inhaltshinweis', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = await boot(page);
    await pause(page);
    // R6: Startbildschirm/Pause mit Inhaltshinweis, ohne Überlappung
    const note = (await page.locator('#content-note').boundingBox())!;
    expect(inside({ x: note.x, y: note.y, w: note.width, h: note.height }, { x: 0, y: 0, w: 1280, h: 720 })).toBe(true);
    for (const sel of ['#start-go', '#opt-settings', '#start h1']) {
      const b = (await page.locator(sel).boundingBox())!;
      expect(overlap({ x: note.x, y: note.y, w: note.width, h: note.height }, { x: b.x, y: b.y, w: b.width, h: b.height }), sel).toBe(false);
    }
    await expect(page.locator('#content-note')).toHaveText('Fantasy-Kämpfe gegen Flugmaschinen · kein Blut · Altersempfehlung ab 6 Jahren');
    await page.screenshot({ path: `${SHOTS}/m6-start-1280x720.png` });
    await page.click('#opt-settings');
    await adv(page, 1);
    await page.click('#settings .st-row[data-id="audio.master"] .st-plus');
    await page.click('#settings .st-row[data-id="audio.master"] .st-plus');
    await page.click('#settings .st-row[data-id="audio.master"] .st-minus');
    expect((await st(page)).settings.audio.master).toBe(85);
    // Ziehen über die Zeile: 3 Schritte nach rechts, 1 zurück
    const lab = (await page.locator('#settings .st-row[data-id="audio.ambience"] .st-label').boundingBox())!;
    const D = TUNING.settings.dragPx;
    await page.mouse.move(lab.x + 20, lab.y + lab.height / 2);
    await page.mouse.down();
    await page.mouse.move(lab.x + 20 + D * 3 + 4, lab.y + lab.height / 2, { steps: 6 });
    expect((await st(page)).settings.audio.ambience).toBe(100); // 90 → 95 → 100 (Rand)
    await page.mouse.move(lab.x + 20 - D * 2 - 4, lab.y + lab.height / 2, { steps: 6 });
    await page.mouse.up();
    expect((await st(page)).settings.audio.ambience).toBe(75);
    // Z6
    let min = Infinity;
    for (const t of TABS) min = Math.min(min, await checkTabLayout(page, t, '1280x720'));
    log('Z6 1280×720 kleinstes Steuerelement (px)', min);
    // R6: ausführlicher Hinweis im Info-Reiter
    await call(page, 'settingsOpen', 'info');
    await expect(page.locator('#settings .st-row[data-id="content"]')).toContainText('Es gibt kein Blut und keine Verletzungen');
    await expect(page.locator('#settings .st-row[data-id="flash"]')).toContainText('Blitze dämpfen');
    await expect(page.locator('#settings .st-row[data-id="version"]')).toContainText('Version');
    await page.screenshot({ path: `${SHOTS}/m6-info-1280x720.png` });
    expect(errors).toEqual([]);
  });

});

test.describe('M6 Stufe 1 – Grafik (Pixelverhältnis 2)', () => {
  test.use({ deviceScaleFactor: 2 });
  test('E10/T6: Grafikstufen, Auto, Schatten beim Schließen, Auto-Anpassung bei Last, nicht im Kampf', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = await boot(page);
    let g = (await st(page)).graphics;
    log('E10 Auto (Desktop WebGL2)', g);
    expect(g).toMatchObject({ quality: 'auto', preset: 'mid', scale: 0.8, shadow: 1024, castShadow: true, shadowMapSize: 1024, fx: 0.75, fpsCap: 0 });
    expect(g.pixelRatio).toBeCloseTo(1.6, 6);
    // Review R16: wirksame Textur der Schattenkarte (nicht nur die Eigenschaft)
    expect(g.shadowMapTex).toBe(1024);
    // Niedrig: 0,6 × Obergrenze, Schatten erst beim Schließen aus
    await call(page, 'settingsOpen', 'graphics');
    await call(page, 'setSetting', 'graphics.quality', 'low');
    await adv(page, 2);
    g = (await st(page)).graphics;
    expect(g.pixelRatio).toBeCloseTo(1.2, 6);
    expect(g.castShadow).toBe(true);
    await call(page, 'settingsClose');
    await adv(page, 2);
    g = (await st(page)).graphics;
    expect(g).toMatchObject({ quality: 'low', shadow: 0, castShadow: false, fx: 0.5 });
    await tap(page, 'KeyP');
    expect((await st(page)).paused).toBe(false);
    await page.screenshot({ path: `${SHOTS}/m6-grafik-niedrig.png` });
    // Hoch: volle Auflösung, scharfe Schatten
    await call(page, 'setSetting', 'graphics.quality', 'high');
    await adv(page, 2);
    g = (await st(page)).graphics;
    expect(g).toMatchObject({ shadow: 2048, castShadow: true, shadowMapSize: 2048 });
    expect(g.pixelRatio).toBeCloseTo(2, 6);
    // Hoch → Niedrig → Hoch: die wirksame Schattenkarte folgt (Review R16)
    expect(g.shadowMapTex).toBe(2048);
    await call(page, 'setSetting', 'graphics.shadow', 1024);
    await adv(page, 2);
    expect((await st(page)).graphics.shadowMapTex).toBe(1024);
    await call(page, 'setSetting', 'graphics.quality', 'high');
    await adv(page, 2);
    // Einzelwert → Eigene
    await call(page, 'setSetting', 'graphics.scale', 70);
    expect((await st(page)).graphics).toMatchObject({ quality: 'custom', scale: 0.7 });
    // Auto-Anpassung: simulierte Last 20 FPS → nach ≤ 5 s −10 %
    await call(page, 'setSetting', 'graphics.quality', 'auto');
    await call(page, 'graphicsAdapt', true);
    await call(page, 'simulateFps', 20);
    let frames = -1;
    for (let i = 0; i < 6 * 60; i += 10) { await adv(page, 10); if ((await st(page)).graphics.scale < 0.8 - 1e-6) { frames = i + 10; break; } }
    log('E10 Frames bis −10 % bei 20 FPS', frames);
    expect(frames).toBeGreaterThan(0);
    expect(frames).toBeLessThanOrEqual(5 * 60);
    expect((await st(page)).graphics.scale).toBeCloseTo(0.7, 6);
    // im Kampf nie hochstufen
    await call(page, 'startWave', 1, { skipWarning: true });
    await adv(page, 2);
    expect((await st(page)).mission.phase).toBe('attack');
    await call(page, 'simulateFps', 60);
    await adv(page, 12 * 60);
    expect((await st(page)).graphics.scale).toBeCloseTo(0.7, 6);
    expect(errors).toEqual([]);
  });
});

test.describe('M6 Stufe 1 – Komfort und Ton', () => {

  test('E11/R1/R7: FPS-Anzeige, Wackel-Obergrenze und 0 %, Blitze dämpfen, Treffer-Stopp', async ({ page }) => {
    const errors = await boot(page);
    // E11
    await expect(page.locator('#fps')).toBeHidden();
    await call(page, 'setSetting', 'comfort.showFps', true);
    await adv(page, 30);
    await expect(page.locator('#fps')).toBeVisible();
    await expect(page.locator('#fps')).toHaveText(/^\d+ FPS$/);
    const f = (await page.locator('#fps').boundingBox())!, sc = (await page.locator('#score-box').boundingBox())!;
    expect(overlap({ x: f.x, y: f.y, w: f.width, h: f.height }, { x: sc.x, y: sc.y, w: sc.width, h: sc.height })).toBe(false);
    // R1: 10 nahe Explosionen in 0,5 s → Summe ≤ 0,6
    for (let i = 0; i < 10; i++) { await call(page, 'addShake', 0.35); await adv(page, 3); }
    let fb = (await st(page)).feedback;
    log('R1 shakeSum nach 10 Stößen à 0,35 in 0,5 s', fb.shakeSum);
    expect(fb.shakeSum).toBeLessThanOrEqual(TUNING.feedback.shake.maxSum + 1e-9);
    expect(fb.shakeSum).toBeGreaterThan(0.5);
    await adv(page, 120);
    // Wackeln 0 % → kein Stoß kommt an
    await call(page, 'setSetting', 'comfort.shake', 0);
    await adv(page, 240);
    const q0 = (await st(page)).camera.quaternion;
    for (let i = 0; i < 10; i++) await call(page, 'addShake', 0.5);
    await adv(page, 1);
    fb = (await st(page)).feedback;
    expect(fb.shakeSum).toBe(0);
    expect(fb.shake).toBeLessThan(1e-3);
    const q1 = (await st(page)).camera.quaternion;
    for (const k of ['x', 'y', 'z', 'w']) expect(Math.abs(q1[k] - q0[k])).toBeLessThan(1e-3);
    // R7: Blitze dämpfen → Aufhellung ≤ 0,4
    await call(page, 'flashTest'); await adv(page, 1);
    fb = (await st(page)).feedback;
    expect(fb.heartFlash).toBe(1);
    await call(page, 'setSetting', 'comfort.dimFlashes', true);
    await adv(page, 30);
    await call(page, 'flashTest'); await adv(page, 1);
    fb = (await st(page)).feedback;
    log('R7 Aufhellung Herzstein/Kuppel gedämpft', [fb.heartFlash, fb.domeFlash]);
    expect(fb.heartFlash).toBeLessThanOrEqual(0.4);
    expect(fb.domeFlash).toBeLessThanOrEqual(0.4);
    // Treffer-Stopp aus: Bomber-Abschuss friert nicht ein
    await call(page, 'setSetting', 'comfort.hitStop', false);
    expect((await st(page)).settings.comfort.hitStop).toBe(false);
    // Bewegung reduzieren: Faktoren aus 12.1/10.5
    await call(page, 'setSetting', 'comfort.reduceMotion', true);
    fb = (await st(page)).feedback;
    expect(fb).toMatchObject({ shakeScale: 0, kickMul: TUNING.feedback.reduceMotion.kickMul, rollMul: 0, boostFovMul: 0 });
    // Sichtfeld zu Fuß
    await call(page, 'setSetting', 'camera.fovFoot', 75);
    await adv(page, 120);
    expect((await st(page)).camera.fov).toBeCloseTo(75, 0);
    expect(errors).toEqual([]);
  });

  test('T1/Z10: kein Ton vor der Geste; Seite versteckt → suspended; zurück und Geste → running', async ({ page }) => {
    const errors = await boot(page);
    expect((await st(page)).audio.ctxState).toBe('none');
    await pause(page);
    await page.click('#opt-settings');
    await page.waitForFunction(() => (window as any).__driftholm.state().audio.ctxState === 'running', null, { timeout: 5_000 });
    const t0 = Date.now();
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
    });
    await page.waitForFunction(() => (window as any).__driftholm.state().audio.ctxState === 'suspended', null, { timeout: 2_000 });
    log('Z10 bis suspended (ms)', Date.now() - t0);
    expect(Date.now() - t0).toBeLessThan(1_500);
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
      document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
    });
    // pausiert (Menü offen): erst die nächste Geste setzt fort
    await page.mouse.click(5, 5);
    await page.waitForFunction(() => (window as any).__driftholm.state().audio.ctxState === 'running', null, { timeout: 3_000 });
    // „Ton im Hintergrund“ an → bleibt beim Verstecken an
    await call(page, 'setSetting', 'audio.bgAudio', true);
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
    });
    await page.waitForTimeout(400);
    expect((await st(page)).audio.ctxState).toBe('running');
    expect(errors).toEqual([]);
  });
});

test.describe('M6 Stufe 1 – prefers-reduced-motion (E12)', () => {
  test.use({ reducedMotion: 'reduce' });
  test('E12: leerer Speicher → Wackeln 0, Bewegung reduzieren an', async ({ page }) => {
    const errors = await boot(page);
    const s = await st(page);
    expect(s.settings.comfort).toMatchObject({ shake: 0, reduceMotion: true });
    expect(s.feedback).toMatchObject({ shakeScale: 0, rollMul: 0, boostFovMul: 0 });
    expect(errors).toEqual([]);
  });
});
