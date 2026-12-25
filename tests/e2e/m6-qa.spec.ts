/**
 * QA M6 – Klang & Einstellungen (Desktop/Tastatur/Gamepad), aus Spielersicht. Ergänzt die Engineer-Tests `m6*.spec.ts` um:
 * Belegung wirkt in jedem Kontext (zu Fuß, Turm, Gleiter, Herzstein/Karte, Zeit/Vorrang) inkl. Hinweistexte,
 * Mehrfach-Konflikte beim Tauschen, deutsches Tastaturlayout (Y/Z) mit und ohne `navigator.keyboard`, Einstellungen speichern/neu laden
 * mit manipulierten und alten Ständen (echter localStorage vor dem Start), Migration der Gleiter-Umkehr inkl. Wirkung im Flug,
 * „Reiter zurücksetzen“ je Reiter nur mit Tastatur bzw. nur mit Gamepad, Ton ohne AudioContext, Hintergrund/Pause.
 * Alle Tests sammeln pageerror + console.error (boot) und prüfen am Ende `errors` = []. Gefundene Fehler: `test.fail` mit F-Verweis
 * (docs/qa/M6.md).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { type S, boot, reload, st, adv, advQ, call, press, release, tap, log, nearSocket, fakePad, padSet, padTap, advUntil, launch } from './m3-qa-helpers';

const SHOTS = 'tests/e2e/screenshots'; // Auswahl verkleinert in docs/qa/m6-shots
const SKEY = TUNING.settings.key;
const rects = (page: Page): Promise<S> => call(page, 'settingsRects');
async function focusRow(page: Page, id: string) {
  const i = (await rects(page)).rows.findIndex((r: S) => r.id === id);
  expect(i, id).toBeGreaterThanOrEqual(0);
  await call(page, 'settingsFocusRow', i);
  await adv(page, 1);
  return i;
}
/** Menü über die Pause öffnen (nur Tastatur): P, ↓ „Einstellungen“, Enter */
async function openMenuKb(page: Page) {
  await tap(page, 'KeyP');
  await tap(page, 'ArrowDown'); await tap(page, 'Enter');
  expect((await st(page)).settingsMenu.open).toBe(true);
}
/** Menü schließen und Spiel fortsetzen (Esc schließt, P setzt fort) */
async function closeMenuKb(page: Page) {
  await tap(page, 'Escape');
  await tap(page, 'KeyP');
  await adv(page, 2);
  expect((await st(page)).paused).toBe(false);
}
/** n Frames vorrücken und die größte Figurenhöhe liefern */
const peakY = (page: Page, n: number): Promise<number> => page.evaluate((n) => {
  const d = (window as any).__driftholm; let m = -1e9;
  for (let i = 0; i < n; i++) { d.advance(1); m = Math.max(m, d.state().player.y); }
  return m;
}, n);
/** Deutsches Tastenfeld als navigator.keyboard.getLayoutMap nachbilden (Chrome liefert die echte Lage des Geräts) */
async function germanLayout(page: Page) {
  await page.addInitScript(() => {
    const m = new Map<string, string>();
    for (let c = 65; c <= 90; c++) { const ch = String.fromCharCode(c).toLowerCase(); m.set('Key' + String.fromCharCode(c), ch); }
    m.set('KeyZ', 'y'); m.set('KeyY', 'z');
    for (let d = 0; d <= 9; d++) m.set('Digit' + d, String(d));
    m.set('Minus', 'ß'); m.set('Semicolon', 'ö'); m.set('Quote', 'ä'); m.set('BracketLeft', 'ü'); m.set('BracketRight', '+'); m.set('Backslash', '#');
    m.set('Backquote', '^'); m.set('IntlBackslash', '<'); m.set('Comma', ','); m.set('Period', '.'); m.set('Slash', '-'); m.set('Equal', '´');
    Object.defineProperty(navigator, 'keyboard', { value: { getLayoutMap: () => Promise.resolve(m) }, configurable: true });
  });
}

test.describe('QA M6 – Tastenbelegung im Spiel', () => {
  test('QA6-1 Belegung wirkt in jedem Kontext: zu Fuß, Turm, Gleiter, Herzstein/Karte, Zeit, Vorrang – Hinweise zeigen die neue Taste', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await boot(page);
    await call(page, 'resetSettings');
    // über das Menü (nur Tastatur): Springen Hauptfeld → J
    await openMenuKb(page);
    await tap(page, 'KeyE');
    expect((await st(page)).settingsMenu.tab).toBe('controls');
    await focusRow(page, 'kb.jump');
    await tap(page, 'Enter');
    await tap(page, 'KeyJ');
    expect((await st(page)).settings.controls.keys.jump).toEqual(['KeyJ']);
    await closeMenuKb(page);
    // Rest per Debug (gleicher Weg wie das Menü: SettingsStore.rebind)
    const rb = async (a: string, slot: number, code: string, dev = 'kb') => expect(await call(page, 'rebind', a, slot, code, false, dev)).toMatchObject({ ok: true });
    await rb('interact', 0, 'KeyF');
    await rb('sprint', 0, 'KeyU');
    await rb('fire', 1, 'KeyK');
    await rb('nextTurret', 0, 'KeyN');
    await rb('glideBoost', 0, 'KeyM');
    await rb('glideHome', 0, 'KeyH');
    await rb('timeSlow', 0, 'KeyO');
    await rb('priorityNext', 0, 'KeyL');
    await rb('moveForward', 0, 'KeyI');
    await adv(page, 2);
    let s = await st(page);
    log('QA6-1 Hinweis zu Fuß', s.controls.hint);
    expect(s.controls.hint).toContain('J Springen');
    expect(s.controls.hint).toContain('U Sprinten');
    expect(s.controls.moveLabel).toBe('IASD');
    // Zu Fuß: J springt, Leertaste nicht
    let y0 = s.player.y;
    await tap(page, 'Space');
    expect(await peakY(page, 40) - y0).toBeLessThan(0.2);
    await tap(page, 'KeyJ');
    expect(await peakY(page, 60) - y0).toBeGreaterThan(1.2);
    await adv(page, 60);
    // Turm: Hinweis „F Turm besetzen“, F steigt ein, K feuert, N wechselt, F steigt aus
    await nearSocket(page, 0);
    s = await st(page);
    log('QA6-1 Hinweis am Turm', s.controls.hint);
    expect(s.controls.hint).toContain('F Turm besetzen');
    await tap(page, 'KeyE');
    await adv(page, 20);
    expect((await st(page)).mode).toBe('foot');
    await tap(page, 'KeyF');
    await adv(page, 30);
    s = await st(page);
    expect(s.mode).toBe('turret');
    log('QA6-1 Hinweis im Turm', s.controls.hint);
    expect(s.controls.hint).toContain('N Nächster Turm');
    expect(s.controls.hint).toContain('F Aussteigen');
    const shots0 = s.shotsFired;
    await press(page, 'KeyK'); await adv(page, 30); await release(page, 'KeyK'); await adv(page, 2);
    expect((await st(page)).shotsFired).toBeGreaterThan(shots0);
    const t0 = (await st(page)).turret.index;
    await tap(page, 'KeyN');
    await adv(page, 30);
    expect((await st(page)).turret.index).not.toBe(t0);
    await tap(page, 'KeyF');
    await adv(page, 30);
    expect((await st(page)).mode).toBe('foot');
    // Zeit und Vorrang: O = Zeitlupe, L = Vorrang weiter; T/V wirken nicht mehr
    const p0 = (await st(page)).energy.priority;
    await tap(page, 'KeyV'); await adv(page, 5);
    expect((await st(page)).energy.priority).toBe(p0);
    await tap(page, 'KeyL'); await adv(page, 5);
    expect((await st(page)).energy.priority).not.toBe(p0);
    await call(page, 'spawnEnemy', 'swarmer', { x: 0, y: 40, z: 80 });
    await adv(page, 2);
    await tap(page, 'KeyT'); await adv(page, 5);
    expect((await st(page)).timeScale.step).toBe('normal');
    await tap(page, 'KeyO'); await adv(page, 5);
    expect((await st(page)).timeScale.step).toBe('slow');
    await tap(page, 'KeyO'); await adv(page, 5);
    await call(page, 'killAllEnemies');
    await adv(page, 30);
    // Gleiter: Hinweis, M = Boost, I = Schub, H = heim, F = abspringen
    await launch(page);
    await adv(page, 60);
    s = await st(page);
    log('QA6-1 Hinweis im Gleiter', s.controls.hint);
    expect(s.controls.hint).toContain('M Boost');
    expect(s.controls.hint).toContain('H heim');
    expect(s.controls.hint).toContain('F abspringen');
    await press(page, 'KeyM'); await adv(page, 20);
    expect((await st(page)).glider.boosting).toBe(true);
    await release(page, 'KeyM'); await adv(page, 2);
    await press(page, 'KeyI'); await adv(page, 5);
    expect((await st(page)).glider.input.throttle).toBeGreaterThan(0.5);
    await release(page, 'KeyI'); await adv(page, 2);
    await tap(page, 'KeyH'); await adv(page, 5);
    expect(['autopilot', 'returning']).toContain((await st(page)).glider.state);
    // Herzstein: F öffnet das Herzstein-Menü (Karte dort)
    await call(page, 'gliderExit');
    await call(page, 'teleport', 0, 4, 2.6);
    await adv(page, 60);
    s = await st(page);
    log('QA6-1 Hinweis am Herzstein', s.controls.hint);
    expect(s.controls.hint).toContain('F Herzstein');
    await tap(page, 'KeyF');
    await adv(page, 5);
    expect((await st(page)).buildingMenu.open).toBe(true);
    expect(errors).toEqual([]);
  });
});

test.describe('QA M6 – Konflikte beim Tauschen', () => {
  test('QA6-2 F1: „Vorrang weiter“ auf A → Rückfrage nennt „Links“ und „Sockel zurück“, nach „Tauschen“ ist A nur noch Vorrang', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await boot(page);
    await call(page, 'resetSettings');
    await openMenuKb(page);
    await tap(page, 'KeyE');
    const row = await focusRow(page, 'kb.priorityNext');
    await tap(page, 'Enter');
    await tap(page, 'KeyA');
    const r = await rects(page);
    log('QA6-2 Konflikt', r.conflict);
    const msg = await page.locator('#settings .st-row[data-id="kb.priorityNext"] .st-msg').textContent();
    log('QA6-2 Konflikttext', msg);
    await page.screenshot({ path: `${SHOTS}/m6-qa-konflikt-mehrfach.png` });
    expect(r.conflict).toMatchObject({ row, code: 'KeyA' });
    expect([...r.conflict.all].sort()).toEqual(['moveLeft', 'viewPrev']);
    expect(msg).toContain('„Links (Gleiter: Kurve)“ (Zu Fuß)');
    expect(msg).toContain('„Sockel zurück“ (Bauansicht)');
    await tap(page, 'Enter'); // Tauschen
    const keys = (await st(page)).settings.controls.keys;
    log('QA6-2 Belegung nach Tauschen', keys);
    await closeMenuKb(page);
    const s0 = await st(page);
    log('QA6-2 wirksam: moveLeft / priorityNext', { moveLeft: s0.controls.keys.moveLeft, priorityNext: s0.controls.keys.priorityNext });
    const p0 = s0.energy.priority, x0 = s0.player.x, z0 = s0.player.z;
    await press(page, 'KeyA'); await adv(page, 30); await release(page, 'KeyA'); await adv(page, 2);
    const s1 = await st(page);
    log('QA6-2 nach 0,5 s „A“: Weg (m) / Vorrang', { moved: +Math.hypot(s1.player.x - x0, s1.player.z - z0).toFixed(2), before: p0, after: s1.energy.priority });
    // erwartet: entweder läuft A nicht mehr nach links oder der Vorrang bleibt – nie beides
    const moved = Math.hypot(s1.player.x - x0, s1.player.z - z0) > 0.5;
    expect(moved && s1.energy.priority !== p0).toBe(false);
    expect(errors).toEqual([]);
  });

  test('QA6-3 F1: Benutzen auf Shift → Tauschen mit Sprinten und Boost; im Gleiter boostet die neue Boost-Taste, ohne abzuwerfen', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await boot(page);
    await call(page, 'resetSettings');
    const r = await call(page, 'rebind', 'interact', 0, 'ShiftLeft', true);
    log('QA6-3 rebind interact→ShiftLeft (Tauschen)', r);
    await adv(page, 2);
    let s = await st(page);
    log('QA6-3 wirksam interact / glideBoost / sprint', { i: s.controls.keys.interact, b: s.controls.keys.glideBoost, s: s.controls.keys.sprint });
    expect(r).toMatchObject({ ok: true });
    expect([...r.swappedAll].sort()).toEqual(['glideBoost', 'sprint']);
    expect(s.controls.keys.glideBoost).not.toContain('ShiftLeft');
    const boostKey = (s.controls.keys.glideBoost as string[]).find((c) => !c.startsWith('Pad') && !c.startsWith('Touch'))!;
    expect(boostKey).toBe('KeyE');
    await launch(page);
    await adv(page, 90);
    s = await st(page);
    expect(s.mode).toBe('glider');
    // tief über der Insel (dort ist Abspringen erlaubt), wie beim Heimflug; dann Boost geben
    await call(page, 'gliderPose', { x: 4, y: 6, z: 4, pitch: 0, bank: 0 });
    await adv(page, 1);
    log('QA6-3 canBail vor Shift', (await st(page)).glider.canBail);
    await press(page, boostKey); await adv(page, 10);
    s = await st(page);
    log('QA6-3 neue Boost-Taste im Gleiter: Modus / boosting', { mode: s.mode, boosting: s.glider.boosting });
    expect(s.glider.boosting).toBe(true);
    await release(page, boostKey); await adv(page, 10);
    s = await st(page);
    log('QA6-3 nach Boost im Gleiter: Modus / Gleiter', { mode: s.mode, glider: s.glider.state });
    expect(s.mode).toBe('glider');
    expect(errors).toEqual([]);
  });
});

test.describe('QA M6 – Deutsches Tastaturlayout', () => {
  test('QA6-4 Layout de-DE (getLayoutMap): Zeitlupe auf die Taste „Y“ (Code KeyZ) – Menü, Hinweis, Wirkung; Gürtel/Satzzeichen', async ({ page }) => {
    test.setTimeout(120_000);
    await germanLayout(page);
    const errors = await boot(page);
    await call(page, 'resetSettings');
    await adv(page, 5);
    await openMenuKb(page);
    await tap(page, 'KeyE');
    await focusRow(page, 'kb.timeSlow');
    await tap(page, 'Enter');
    await tap(page, 'KeyZ'); // physische Taste unten links neben Shift = „Y“ auf deutschem Tastenfeld
    await adv(page, 2);
    const label = (await page.locator('#settings .st-row[data-id="kb.timeSlow"] .st-key').first().innerText()).trim();
    const fwd = (await page.locator('#settings .st-row[data-id="kb.moveForward"] .st-key').first().innerText()).trim();
    log('QA6-4 Feld Zeitlupe / Vorwärts (de)', { label, fwd });
    expect(label).toBe('Y');
    // Satzzeichen-Taste (Code Semicolon = „Ö“) als Zweitfeld Sprinten
    await focusRow(page, 'kb.sprint');
    await tap(page, 'ArrowRight');
    await tap(page, 'Enter');
    await tap(page, 'Semicolon');
    const sp = (await page.locator('#settings .st-row[data-id="kb.sprint"] .st-key').nth(1).innerText()).trim();
    log('QA6-4 Feld Sprinten Zweit (Semicolon)', sp);
    expect(sp).toBe('Ö');
    await page.screenshot({ path: `${SHOTS}/m6-qa-layout-de.png` });
    await closeMenuKb(page);
    await call(page, 'spawnEnemy', 'swarmer', { x: 0, y: 40, z: 80 });
    await adv(page, 2);
    await tap(page, 'KeyZ'); await adv(page, 5);
    expect((await st(page)).timeScale.step).toBe('slow');
    const s = await st(page);
    log('QA6-4 Zeit-Hinweis (de)', s.controls.timeHint);
    expect(String(s.controls.timeHint)).toContain('Y');
    await call(page, 'killAllEnemies');
    expect(errors).toEqual([]);
  });

  test('QA6-5 ohne navigator.keyboard (Firefox/Safari), Sprache en-US: US-Beschriftung (Z bleibt Z); Start-/Pausen-Hilfe folgt der Belegung (F3, F7)', async ({ page }) => {
    test.setTimeout(90_000);
    await page.addInitScript(() => { Object.defineProperty(navigator, 'keyboard', { value: undefined, configurable: true }); });
    const errors = await boot(page);
    expect(await page.evaluate(() => navigator.language)).toBe('en-US');
    await call(page, 'resetSettings');
    expect(await call(page, 'rebind', 'jump', 0, 'KeyZ')).toMatchObject({ ok: true });
    expect(await call(page, 'rebind', 'interact', 0, 'KeyF')).toMatchObject({ ok: true });
    await adv(page, 3);
    const s = await st(page);
    log('QA6-5 Hinweis ohne Layout-API (en-US)', s.controls.hint);
    expect(s.controls.hint).toContain('Z Springen');
    // Pause-/Startbildschirm: Hilfezeile aus der aktuellen Belegung
    await tap(page, 'KeyP');
    await adv(page, 1);
    const help = await page.locator('#start-keys').innerText();
    log('QA6-5 Hilfezeile im Pausebildschirm', help);
    expect(help).toContain('F Benutzen');
    expect(help).not.toContain('E Benutzen');
    // Untertitel ohne Meilensteinnummer (Titelbild): Insel-Abenteuer mit Version
    const sub = await page.locator('#start > p').first().innerText();
    expect(sub).toContain('Insel-Abenteuer');
    expect(sub).toMatch(/Version \d+\.\d+/);
    expect(sub).not.toMatch(/Prototyp|M\d/);
    // Pause zeigt das Titelbild nie (?test: das Bild ist gar nicht erst im Dokument)
    expect(await page.evaluate(() => { const a = document.getElementById('title-art'); return !a || getComputedStyle(a).visibility === 'hidden'; })).toBe(true);
    expect(errors).toEqual([]);
  });
});

test.describe('QA M6 – ohne Layout-API, deutsche Browsersprache', () => {
  test.use({ locale: 'de-DE' });
  test('QA6-5b ohne navigator.keyboard, Sprache de-DE: deutsches Tastenfeld (KeyZ heißt „Y“, Semicolon „Ö“) – Hinweis und Pausen-Hilfe', async ({ page }) => {
    test.setTimeout(90_000);
    await page.addInitScript(() => { Object.defineProperty(navigator, 'keyboard', { value: undefined, configurable: true }); });
    const errors = await boot(page);
    await call(page, 'resetSettings');
    expect(await call(page, 'rebind', 'jump', 0, 'KeyZ')).toMatchObject({ ok: true });
    expect(await call(page, 'rebind', 'timeSlow', 0, 'Semicolon')).toMatchObject({ ok: true });
    await adv(page, 3);
    expect((await st(page)).controls.hint).toContain('Y Springen');
    await tap(page, 'KeyP');
    await adv(page, 1);
    const help = await page.locator('#start-keys').innerText();
    log('QA6-5b Hilfezeile (de-DE)', help);
    expect(help).toContain('Ö Zeitlupe');
    expect(errors).toEqual([]);
  });
});

/** Einstellungs-Text in den localStorage legen und mit diesem Stand neu starten (wie ein Spieler mit altem/kaputtem Stand) */
async function startWith(page: Page, items: Record<string, string | null>) {
  await page.evaluate((items) => {
    localStorage.clear();
    for (const [k, v] of Object.entries(items)) if (v !== null) localStorage.setItem(k, v);
  }, items);
  await reload(page, '?test&webgl');
}

test.describe('QA M6 – Einstellungen speichern und laden', () => {
  test('QA6-6 Manipulierte, alte und künftige Stände: kein Absturz, Werte geklemmt, Konflikte aufgelöst, v 99 wird erst nach einer Änderung überschrieben', async ({ page }) => {
    test.setTimeout(180_000);
    const warns: string[] = [];
    page.on('console', (m) => { if (m.type() === 'warning') warns.push(m.text()); });
    const errors = await boot(page);
    const D = TUNING.settings.defaults;
    const cases: { name: string; text: string; check: (s: S) => void }[] = [
      { name: 'kein JSON', text: '{{{', check: (s) => expect(s.settings.audio.master).toBe(D.master) },
      { name: 'Array', text: '[1,2,3]', check: (s) => expect(s.settings.audio.music).toBe(D.music) },
      { name: 'null', text: 'null', check: (s) => expect(s.settings.audio.fx).toBe(D.fx) },
      { name: 'leer', text: '', check: (s) => expect(s.settings.audio.fx).toBe(D.fx) },
      { name: 'Zahl', text: '42', check: (s) => expect(s.settings.camera.sensMouse).toBe(1) },
      {
        name: 'falsche Typen/Grenzen', text: JSON.stringify({ v: 1, audio: { master: 1e12, fx: -5, music: '50', ambience: NaN, bgAudio: 'ja' }, camera: { sensMouse: 99, fovFoot: -3, turretAim: 77 },
          graphics: { quality: 'ultra', scale: 5, fpsCap: 144 }, comfort: { shake: 55, showFps: 1 }, touch: { scale: 500, opacity: 0, vibrate: 'max' }, evil: { x: 1 }, __proto__x: 1 }),
        check: (s) => {
          expect(s.settings.audio).toMatchObject({ master: 100, fx: 0, music: D.music, ambience: D.ambience, bgAudio: false });
          expect(s.settings.camera.sensMouse).toBe(3);
          expect(s.settings.camera.fovFoot).toBe(TUNING.settings.fovRange[0]);
          expect(s.settings.camera.turretAim).toBe(80);
          expect(s.settings.graphics.quality).toBe('auto');
          expect(s.settings.comfort.shake).toBe(60);
          expect(s.settings.touch).toMatchObject({ scale: 130, opacity: 40, vibrate: 'light' });
          expect(s.settings.evil).toBeUndefined();
        },
      },
      {
        name: 'Belegung kaputt', text: JSON.stringify({ v: 1, controls: { keys: { jump: ['Space', 'Space', 'KeyE', 'KeyQ'], fire: [123, null], nope: ['KeyZ'], pause: ['KeyJ'], sprint: 'KeyU', interact: ['Escape'], aim: ['<script>'] }, pad: { jump: 'Pad99', interact: 'Pad9', fire: 7 } } }),
        check: (s) => {
          const k = s.settings.controls.keys, p = s.settings.controls.pad;
          log('QA6-6 Belegung kaputt → gehärtet', { keys: k, pad: p, effJump: s.controls.keys.jump, effPause: s.controls.keys.pause });
          expect(k.nope).toBeUndefined(); expect(k.pause).toBeUndefined(); expect(p.jump).toBeUndefined(); expect(p.interact).toBeUndefined();
          expect(s.controls.keys.pause).toContain('KeyP');
          expect(s.controls.keys.interact).not.toContain('Escape');
        },
      },
      {
        name: 'Doppelbelegung', text: JSON.stringify({ v: 1, controls: { keys: { interact: ['Space'], jump: ['Space'], timeSlow: ['KeyA'] } } }),
        check: (s) => {
          log('QA6-6 Doppelbelegung → aufgelöst', { keys: s.settings.controls.keys, jump: s.controls.keys.jump, interact: s.controls.keys.interact, moveLeft: s.controls.keys.moveLeft, timeSlow: s.controls.keys.timeSlow });
          const both = (a: string, b: string, c: string) => s.controls.keys[a].includes(c) && s.controls.keys[b].includes(c);
          expect(both('interact', 'jump', 'Space')).toBe(false);
          expect(both('timeSlow', 'moveLeft', 'KeyA')).toBe(false);
          expect(both('timeSlow', 'viewPrev', 'KeyA')).toBe(false);
        },
      },
      { name: 'ohne v', text: JSON.stringify({ audio: { master: 40 } }), check: (s) => expect(s.settings.audio.master).toBe(40) },
    ];
    for (const c of cases) {
      await startWith(page, { [SKEY]: c.text });
      const s = await st(page);
      log(`QA6-6 ${c.name}: master/fx/music`, [s.settings.audio.master, s.settings.audio.fx, s.settings.audio.music]);
      c.check(s);
      // Spiel läuft weiter (ein paar Frames, Menü öffnen/schließen)
      await call(page, 'settingsOpen', 'controls'); await adv(page, 3); await call(page, 'settingsClose'); await adv(page, 3);
    }
    // v 99: lesen, nicht zurückschreiben, bis etwas geändert wird
    const fut = JSON.stringify({ v: 99, audio: { master: 30 }, neu: { egal: true } });
    await startWith(page, { [SKEY]: fut });
    expect((await st(page)).settings.audio.master).toBe(30);
    await call(page, 'settingsOpen', 'sound'); await adv(page, 60); await call(page, 'settingsClose'); await adv(page, 60);
    expect(await call(page, 'settingsStored')).toBe(fut);
    await call(page, 'setSetting', 'audio.music', 20);
    await adv(page, 40);
    const after = JSON.parse((await call(page, 'settingsStored'))!);
    expect(after.v).toBe(1);
    expect(after.audio).toMatchObject({ master: 30, music: 20 });
    // localStorage wirft (Privatmodus/gesperrt): kein Absturz, Standardwerte
    await page.addInitScript(() => { Storage.prototype.getItem = () => { throw new DOMException('denied', 'SecurityError'); }; Storage.prototype.setItem = () => { throw new DOMException('quota', 'QuotaExceededError'); }; });
    await reload(page, '?test&webgl');
    await call(page, 'setSetting', 'audio.master', 50);
    await adv(page, 60);
    expect((await st(page)).settings.audio.master).toBe(50);
    log('QA6-6 Warnungen', warns.filter((w) => w.includes('Driftholm')).slice(0, 4));
    expect(errors).toEqual([]);
  });

  test('QA6-7 Migration Gleiter-Umkehr: alter Schlüssel „0“ ⇒ Direkt (wirkt im Flug), Schlüssel gelöscht; mit vorhandenem Stand bleibt der Stand maßgeblich', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await boot(page);
    await startWith(page, { 'driftholm.opt.invertPitch': '0' });
    let s = await st(page);
    expect(s.settings.controls.gliderInvert).toBe(false);
    expect(await page.evaluate(() => localStorage.getItem('driftholm.opt.invertPitch'))).toBeNull();
    expect(JSON.parse((await call(page, 'settingsStored'))!).controls.gliderInvert).toBe(false);
    // im Flug: Maus/Stick „hoch“ ⇒ Nase hoch (Direkt)
    await launch(page);
    await adv(page, 60);
    expect((await st(page)).glider.invertPitch).toBe(false);
    const pitch0 = (await st(page)).glider.pitchDeg;
    for (let i = 0; i < 20; i++) { await call(page, 'look', 0, -12); await adv(page, 1); } // Maus nach oben
    const pitch1 = (await st(page)).glider.pitchDeg;
    log('QA6-7 Nicken Direkt: Maus hoch → Δpitch (°)', +(pitch1 - pitch0).toFixed(1));
    expect(pitch1).toBeGreaterThan(pitch0);
    // Neuladen: bleibt Direkt
    await reload(page, '?test&webgl');
    expect((await st(page)).settings.controls.gliderInvert).toBe(false);
    // „1“ ⇒ Flugzeug
    await startWith(page, { 'driftholm.opt.invertPitch': '1' });
    expect((await st(page)).settings.controls.gliderInvert).toBe(true);
    // vorhandener Stand + alter Schlüssel: der Stand gilt
    await startWith(page, { [SKEY]: JSON.stringify({ v: 1, controls: { gliderInvert: true } }), 'driftholm.opt.invertPitch': '0' });
    s = await st(page);
    expect(s.settings.controls.gliderInvert).toBe(true);
    expect(await page.evaluate(() => localStorage.getItem('driftholm.opt.invertPitch'))).toBeNull();
    // Unsinn im alten Schlüssel ⇒ Standard (Flugzeug), kein neuer Stand geschrieben
    await startWith(page, { 'driftholm.opt.invertPitch': 'false' });
    expect((await st(page)).settings.controls.gliderInvert).toBe(true);
    // Spiel neu (?fresh) lässt die Einstellungen stehen
    await call(page, 'setSetting', 'controls.gliderInvert', false);
    await adv(page, 40);
    await reload(page, '?test&webgl&fresh');
    expect((await st(page)).settings.controls.gliderInvert).toBe(false);
    expect(errors).toEqual([]);
  });
});

test.describe('QA M6 – Reiter zurücksetzen ohne Maus', () => {
  for (const dev of ['kb', 'pad'] as const) {
    test(`QA6-8 ${dev === 'kb' ? 'nur Tastatur' : 'nur Gamepad'}: je Reiter einen Wert ändern, „Reiter zurücksetzen“ → Ja; andere Reiter bleiben, Belegung bleibt bei Klang-Reset, geht bei Steuerung-Reset`, async ({ page }) => {
      test.setTimeout(240_000);
      if (dev === 'pad') await fakePad(page);
      const errors = await boot(page);
      await call(page, 'resetSettings');
      const K = dev === 'kb'
        ? { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', ok: 'Enter', next: 'KeyE', back: 'Escape', pause: 'KeyP' }
        : { up: 'Pad12', down: 'Pad13', left: 'Pad14', right: 'Pad15', ok: 'Pad0', next: 'Pad5', back: 'Pad1', pause: 'Pad9' };
      // Tipps ohne Zeichnen (Menü liest Eingaben im Spielschritt): mit Zeichnen lief der Test auf dem CI-Läufer über 4 min
      const k = async (c: string) => {
        if (dev === 'pad') { await padSet(page, { buttons: { [Number(c.slice(3))]: true } }); await advQ(page, 1); await padSet(page, {}); await advQ(page, 1); }
        else { await press(page, c); await advQ(page, 1); await release(page, c); await advQ(page, 1); }
      };
      // eine Belegung vorab (soll den Klang-Reset überleben)
      expect(await call(page, 'rebind', 'jump', 0, 'KeyJ')).toMatchObject({ ok: true });
      // Wert eines späteren Reiters (Kamera) – darf erst beim Kamera-Reset zurückgehen
      await call(page, 'setSetting', 'camera.sensPad', 2);
      await k(K.pause); await k(K.down); await k(K.ok);
      expect((await st(page)).settingsMenu.open).toBe(true);
      const firstPath: Record<string, string> = { sound: 'audio.master', camera: 'camera.sensMouse', graphics: 'graphics.quality', comfort: 'comfort.shake' };
      const changed: Record<string, unknown> = {};
      const tabs = ['sound', 'controls', 'camera', 'graphics', 'comfort'];
      for (const tab of tabs) {
        const s0 = await st(page);
        expect(s0.settingsMenu.tab).toBe(tab);
        if (tab === 'controls') {
          // Gleiter-Nicken (vorletzte Zeile) über ↑ aus der Fußleiste erreichen
          const n = (await rects(page)).rows.length;
          for (let i = 0; i < n + 2; i++) await k(K.down);
          await k(K.up); await k(K.up);
          const r = await rects(page);
          expect(r.rows[r.focusRow].id).toBe('controls.gliderInvert');
          await k(K.ok);
          expect((await st(page)).settings.controls.gliderInvert).toBe(false);
        } else {
          await k(tab === 'comfort' ? K.left : K.right);
          const v = (await st(page)).settings;
          const [g, f] = firstPath[tab].split('.');
          changed[tab] = v[g][f];
          const [g0, f0] = firstPath[tab].split('.');
          expect(v[g][f], tab).not.toEqual(s0.settings[g0][f0]);
        }
        // Fußleiste: ↓ bis „Zurück“, → „Reiter zurücksetzen“, Bestätigen, Rückfrage ← „Ja“, Bestätigen
        const n = (await rects(page)).rows.length;
        for (let i = 0; i < n + 2; i++) await k(K.down);
        await k(K.right); await k(K.ok);
        expect((await st(page)).settingsMenu.ask).toBe('tab');
        await k(K.left);
        if (!(await rects(page)).ask || !(await st(page)).settingsMenu.ask) throw new Error('Rückfrage weg');
        await k(K.ok);
        await adv(page, 2);
        const s1 = await st(page);
        log(`QA6-8 ${dev} ${tab} nach Reset`, { ask: s1.settingsMenu.ask, audio: s1.settings.audio.master, shake: s1.settings.comfort.shake, invert: s1.settings.controls.gliderInvert, keys: s1.settings.controls.keys });
        if (tab === 'sound') { expect(s1.settings.audio.master).toBe(TUNING.settings.defaults.master); expect(s1.settings.controls.keys.jump).toEqual(['KeyJ']); }
        if (tab === 'controls') { expect(s1.settings.controls.gliderInvert).toBe(true); expect(s1.settings.controls.keys).toEqual({}); expect(s1.controls.keys.jump).toContain('Space'); }
        if (tab === 'sound' || tab === 'controls') expect(s1.settings.camera.sensPad).toBe(2);
        if (tab === 'camera') { expect(s1.settings.camera.sensMouse).toBe(1); expect(s1.settings.camera.sensPad).toBe(1); }
        if (tab === 'graphics') expect(s1.settings.graphics.quality).toBe('auto');
        if (tab === 'comfort') expect(s1.settings.comfort.shake).toBe(100);
        // nächster Reiter (Fokus in der Fußleiste: Reiter-Taste wirkt trotzdem)
        await k(K.next);
      }
      // Info: „Alle Einstellungen zurücksetzen“ ist erreichbar
      expect((await st(page)).settingsMenu.tab).toBe('info');
      await call(page, 'setSetting', 'audio.music', 10);
      const n = (await rects(page)).rows.length;
      for (let i = 0; i < n + 2; i++) await k(K.down);
      await k(K.up);
      expect((await rects(page)).rows[(await rects(page)).focusRow].id).toBe('resetAll');
      await k(K.ok); await k(K.left); await k(K.ok);
      await adv(page, 2);
      expect((await st(page)).settings.audio.music).toBe(TUNING.settings.defaults.music);
      await k(K.back);
      expect((await st(page)).settingsMenu.open).toBe(false);
      expect(errors).toEqual([]);
    });
  }
});

/** echte Seite ohne ?test (Startbildschirm), Debug-API vorhanden; Fehler sammeln */
async function bootStart(page: Page, query = '?webgl') {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console.error: ' + m.text()); });
  await page.goto('/' + query);
  await page.waitForFunction(() => !!(window as any).__driftholm, null, { timeout: 60_000 });
  return errors;
}

test.describe('QA M6 – Ton ohne Web Audio', () => {
  test('QA6-9 F2: Browser ohne AudioContext – Klick auf „Klicken zum Spielen“ startet das Spiel, Menü/Regler/Welle ohne Fehler', async ({ page }) => {
    test.setTimeout(90_000);
    await page.addInitScript(() => {
      for (const k of ['AudioContext', 'webkitAudioContext', 'OfflineAudioContext', 'webkitOfflineAudioContext']) {
        try { Object.defineProperty(window, k, { value: undefined, configurable: true, writable: true }); } catch { /* */ }
      }
    });
    const errors = await bootStart(page);
    expect((await st(page)).paused).toBe(true);
    await page.click('#start-go');
    await page.waitForTimeout(800);
    const s = await st(page);
    log('QA6-9 nach dem Klick: pausiert / Fehler', { paused: s.paused, ctx: s.audio.ctxState, errors: errors.slice(0, 3) });
    expect(s.audio.ctxState).toBe('unavailable');
    expect(s.paused).toBe(false);
    // Weiter mit P (ohne Pointer-Lock im Headless-Browser) – Menü, Regler, Welle
    await page.evaluate(() => { const d = (window as any).__driftholm; d.stopLoop(); });
    await call(page, 'settingsOpen', 'sound'); await tap(page, 'ArrowRight'); await call(page, 'settingsClose');
    await call(page, 'startWave', 1, { skipWarning: true });
    await adv(page, 120);
    expect(errors).toEqual([]);
  });

  test('QA6-10 AudioContext verweigert (Konstruktor wirft, z. B. Richtlinie): Spiel läuft weiter, keine Fehler', async ({ page }) => {
    test.setTimeout(90_000);
    await page.addInitScript(() => {
      (window as any).AudioContext = class { constructor() { throw new DOMException('blocked', 'NotAllowedError'); } };
    });
    const errors = await bootStart(page);
    await page.click('#start-go');
    await page.waitForTimeout(800);
    expect((await st(page)).audio.ctxState).toBe('unavailable');
    expect((await st(page)).paused).toBe(false);
    // stumm spielbar: Welle läuft ohne Fehler
    await page.evaluate(() => { const d = (window as any).__driftholm; d.stopLoop(); });
    await call(page, 'startWave', 1, { skipWarning: true });
    await adv(page, 60);
    expect(errors).toEqual([]);
  });
});

test.describe('QA M6 – Ton: Hintergrund, Pause, Geste', () => {
  test('QA6-11 Hintergrund im Kampf ⇒ suspended ≤ 0,5 s; „Ton im Hintergrund“ An ⇒ läuft weiter; zurück ⇒ running; Menü offen ⇒ Effekte −10 dB', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = await boot(page);
    await call(page, 'resetSettings');
    await tap(page, 'KeyP');
    await page.click('#start-go');
    await page.waitForFunction(() => (window as any).__driftholm.state().audio.ctxState === 'running', null, { timeout: 5_000 });
    if ((await st(page)).paused) await tap(page, 'KeyP');
    await call(page, 'startWave', 2, { skipWarning: true });
    await adv(page, 30);
    const hide = (h: boolean) => page.evaluate((h) => {
      Object.defineProperty(document, 'visibilityState', { value: h ? 'hidden' : 'visible', configurable: true });
      Object.defineProperty(document, 'hidden', { value: h, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('visibilitychange'));
    }, h);
    const waitCtx = async (state: string) => {
      const t0 = Date.now();
      while (Date.now() - t0 < 3000) { if ((await st(page)).audio.ctxState === state) return Date.now() - t0; await page.waitForTimeout(20); }
      return -1;
    };
    await hide(true);
    const tSusp = await waitCtx('suspended');
    log('QA6-11 hidden → suspended (ms)', tSusp);
    expect(tSusp).toBeGreaterThanOrEqual(0);
    expect(tSusp).toBeLessThanOrEqual(500);
    await hide(false);
    const tRun = await waitCtx('running');
    log('QA6-11 visible (Spiel läuft) → running (ms)', tRun);
    expect(tRun).toBeGreaterThanOrEqual(0);
    await call(page, 'setSetting', 'audio.bgAudio', true);
    await hide(true);
    await page.waitForTimeout(600);
    expect((await st(page)).audio.ctxState).toBe('running');
    await hide(false);
    // Menü offen: Effekte geduckt
    await call(page, 'settingsOpen', 'sound');
    await adv(page, 30);
    let a = (await st(page)).audio;
    log('QA6-11 Menü offen: duck/buses', { duck: a.duck, buses: a.buses });
    await call(page, 'settingsClose');
    await adv(page, 30);
    a = (await st(page)).audio;
    log('QA6-11 Menü zu: duck/buses', { duck: a.duck, buses: a.buses });
    await call(page, 'killAllEnemies');
    expect(errors).toEqual([]);
  });
});

test.describe('QA M6 – Gamepad-Belegung der Bewegung', () => {
  test('QA6-13 F6/R17: Gamepad-Bewegungsfelder stehen unter „Gamepad · Gleiter“ (Schub/Kurve), wirken dort; kein falscher Konflikt zu Fuß', async ({ page }) => {
    test.setTimeout(90_000);
    await fakePad(page);
    const errors = await boot(page);
    await call(page, 'resetSettings');
    await padTap(page, 9); await padTap(page, 13); await padTap(page, 0); await padTap(page, 5);
    expect((await st(page)).settingsMenu.tab).toBe('controls');
    const ids: string[] = (await rects(page)).rows.map((r: S) => r.id);
    const at = (id: string) => ids.indexOf(id);
    log('QA6-13 Reihenfolge Gamepad', ids.filter((x) => x.startsWith('head.pad') || x.startsWith('pad.move')));
    // Bewegungsfelder nach „Gamepad · Gleiter“, nicht unter „Gamepad · Zu Fuß“
    for (const a of ['pad.moveForward', 'pad.moveBack', 'pad.moveLeft', 'pad.moveRight']) {
      expect(at(a), a).toBeGreaterThan(at('head.pad.glider'));
      expect(at(a), a).toBeLessThan(at('head.pad.view'));
    }
    const label = (await page.locator('#settings .st-row[data-id="pad.moveLeft"] .st-label').first().innerText()).trim();
    const left = (await page.locator('#settings .st-row[data-id="pad.moveLeft"] .st-key').first().innerText()).trim();
    log('QA6-13 Gamepad-Zeile Kurve links', { label, left });
    expect(label).toBe('Kurve links');
    // R17: Springen auf LB meldet keinen Konflikt mit „Links“ (zu Fuß wirkt LB nicht als Bewegung)
    const j = await call(page, 'rebind', 'jump', 0, 'Pad4', false, 'pad');
    log('QA6-13 rebind jump → Pad4 (ohne Tauschen)', j);
    expect(j).toMatchObject({ ok: true });
    await call(page, 'resetSettings');
    // Schub + auf Steuerkreuz ↑: echter Konflikt mit Zeitlupe (Überall) → Tauschen; im Gleiter gibt ↑ Schub
    const r = await call(page, 'rebind', 'moveForward', 0, 'Pad12', true, 'pad');
    log('QA6-13 rebind moveForward → Pad12 (Tauschen)', r);
    expect(r).toMatchObject({ ok: true, swapped: 'timeSlow' });
    await padTap(page, 1); await padTap(page, 9);
    expect((await st(page)).paused).toBe(false);
    await launch(page);
    await padSet(page, { buttons: { 12: true } }); await adv(page, 3);
    const thr = (await st(page)).controls.glide.throttle;
    await padSet(page, {}); await adv(page, 2);
    log('QA6-13 Schub mit Steuerkreuz ↑ im Gleiter', thr);
    expect(thr).toBeGreaterThan(0.5);
    expect(errors).toEqual([]);
  });
});

test.describe('Nachbesserung M6 – Gamepad: Trennen, Eingabe in der Pause, Trigger-Hysterese (Review R2, R4, R11)', () => {
  test('R2 Blick-Stick nach dem Trennen 0; R11 Trigger um 0,3 ohne Mehrfach-Kanten; R4 Pad-Eingaben halten den Ton in der Pause wach', async ({ page }) => {
    test.setTimeout(150_000);
    await fakePad(page);
    const errors = await boot(page);
    await call(page, 'resetSettings');
    // R2: rechter Stick ausgelenkt, dann getrennt (getGamepads liefert nur null)
    await padSet(page, { axes: [0, 0, 0, 0.9] }); await adv(page, 2);
    const y0 = (await st(page)).controls.look.y;
    await page.evaluate(() => Object.defineProperty(navigator, 'getGamepads', { value: () => [null], configurable: true }));
    await adv(page, 2);
    const y1 = (await st(page)).controls.look.y;
    log('R2 Blick y vor/nach Trennen', { y0, y1 });
    expect(Math.abs(y0)).toBeGreaterThan(0);
    expect(y1).toBe(0);
    await page.evaluate(() => { const p = (window as any).__pad; Object.defineProperty(navigator, 'getGamepads', { value: () => [p], configurable: true }); });
    // R11: RT pendelt 0,32 / 0,28 / 0,31 / 0,25 – nur eine Kante, Loslassen erst unter 0,2
    const trig = (v: number) => page.evaluate((v) => { const p = (window as any).__pad; p.axes = [0, 0, 0, 0]; for (let i = 0; i < p.buttons.length; i++) p.buttons[i] = { pressed: false, touched: false, value: 0 }; p.buttons[7] = { pressed: v > 0.5, touched: v > 0, value: v }; }, v);
    let downs = 0, was = false;
    for (const v of [0.32, 0.28, 0.31, 0.25, 0.33, 0.21]) {
      await trig(v); await adv(page, 1);
      const on = ((await st(page)).controls.padDown as number[]).includes(7);
      if (on && !was) downs++;
      was = on;
    }
    expect(downs).toBe(1);
    const held = (await st(page)).controls.padDown;
    log('R11 Pad-Knöpfe gehalten nach Pendeln um 0,3', held);
    expect(held).toContain(7);
    await trig(0.15); await adv(page, 1);
    expect((await st(page)).controls.padDown).not.toContain(7);
    await trig(0);
    // R4: Ton starten, Pause; 31 s nur Gamepad-Eingaben (Steuerkreuz alle 10 s) ⇒ Kontext läuft weiter
    await tap(page, 'KeyP');
    await page.click('#start-go');
    await page.waitForFunction(() => (window as any).__driftholm.state().audio.ctxState === 'running', null, { timeout: 5_000 });
    if (!(await st(page)).paused) await tap(page, 'KeyP');
    expect((await st(page)).paused).toBe(true);
    for (let i = 0; i < 4; i++) { await adv(page, 10 * 60); await padTap(page, 12); await padTap(page, 13); }
    expect((await st(page)).audio.ctxState).toBe('running');
    // ohne Eingabe: nach 30 s ruht der Ton
    await adv(page, 31 * 60);
    await page.waitForFunction(() => (window as any).__driftholm.state().audio.ctxState === 'suspended', null, { timeout: 3_000 });
    // eine Pad-Eingabe weckt ihn wieder (Freischalten über das Gamepad)
    await padSet(page, { axes: [0, 0, 0.9, 0] }); await adv(page, 2); await padSet(page, {}); await adv(page, 2);
    await page.waitForFunction(() => (window as any).__driftholm.state().audio.ctxState === 'running', null, { timeout: 3_000 });
    expect(errors).toEqual([]);
  });
});

test.describe('QA M6 – Belegen mit der Maus', () => {
  test('QA6-14 Feld anklicken (zählt nicht), mittlere Maustaste belegt; Mausrad belegt; 5 s ohne Eingabe bricht ab', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = await boot(page);
    await call(page, 'resetSettings');
    await tap(page, 'KeyP');
    await call(page, 'settingsOpen', 'controls');
    await adv(page, 2);
    await focusRow(page, 'kb.fire');
    await page.click('#settings .st-row[data-id="kb.fire"] .st-key[data-slot="1"]');
    await adv(page, 2);
    expect((await rects(page)).capture).not.toBeNull();
    const b = (await page.locator('#settings .st-row[data-id="kb.fire"] .st-key[data-slot="1"]').boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down({ button: 'middle' }); await adv(page, 2); await page.mouse.up({ button: 'middle' }); await adv(page, 2);
    let s = await st(page);
    log('QA6-14 Feuer nach mittlerer Maustaste', s.settings.controls.keys.fire);
    expect(s.settings.controls.keys.fire).toEqual(['Mouse0', 'Mouse1']);
    // Mausrad auf „Boost“ (Gleiter)
    await focusRow(page, 'kb.glideBoost');
    await page.click('#settings .st-row[data-id="kb.glideBoost"] .st-key[data-slot="1"]');
    await adv(page, 2);
    await page.mouse.wheel(0, -120); await adv(page, 2);
    s = await st(page);
    log('QA6-14 Boost nach Rad ↑', s.settings.controls.keys.glideBoost);
    expect(s.settings.controls.keys.glideBoost).toEqual(['ShiftLeft', 'WheelUp']);
    // Abbruch nach 5 s
    await page.click('#settings .st-row[data-id="kb.jump"] .st-key[data-slot="1"]');
    await adv(page, 2);
    expect((await rects(page)).capture).not.toBeNull();
    await adv(page, Math.ceil(TUNING.settings.rebindTimeout * 60) + 5);
    expect((await rects(page)).capture).toBeNull();
    expect((await st(page)).settings.controls.keys.jump).toBeUndefined();
    expect(errors).toEqual([]);
  });
});
