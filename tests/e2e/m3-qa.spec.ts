/**
 * QA M3 – unabhängige Abnahme (docs/qa/M3.md). Ergänzt m3.spec.ts / m3-glider.spec.ts um Abläufe und Randfälle:
 * Niederlage → Checkpoint, Sieg, Speichern/Laden in jeder Phase, Zeitsteuerung im Kampf, Gleiter unter Zeitfaktoren,
 * Gamepad an den Tafeln, Randfälle (Zerstörung bei offener Ansicht/Menü, Reparatur ohne Energie, …), Leistung Welle 5.
 * Jeder Test prüft am Ende: keine Seiten- und keine Konsolenfehler.
 */
import { test, expect, type Page } from '@playwright/test';
import { expectBeltSame } from './layout-helpers';
import { TUNING } from '../../src/config/tuning';
import {
  DT, SHOTS, type S, boot, reload, st, adv, advQ, press, release, tap, call, advUntil, log, finishWave, nearSocket, enterTurret,
  launch, sockKey, fakePad, padSet, padTap,
} from './m3-qa-helpers';

const GL = TUNING.glider;

/** Zustand, der laut Spezifikation 10 im Checkpoint stecken muss */
async function cpState(page: Page) {
  const s = await st(page);
  return {
    heart: s.heart.hp, energy: s.energy.stored, sockets: await sockKey(page), belt: s.belt,
    auto: s.turrets.map((t: S) => `${t.socket}:${t.auto}`).join(','), gliderHp: s.glider.hp, gliderSaved: s.glider.saved,
    reserveMax: s.reserve.max, wave: s.mission.wave, dropped: (await call(page, 'dropped')).length,
  };
}

/** Vorlauf: Wellen 1–3 abschließen (Belohnungen eingesammelt), danach eigener Stand */
async function progressTo4(page: Page) {
  for (const n of [1, 2, 3]) {
    await call(page, 'startWave', n, { skipWarning: true });
    await adv(page, 2);
    await finishWave(page);
  }
  // M4: Welle 3 lehrt den Kniff Uhrfeder (statt sofort +2 s) – hier gleich an der Werkbank ausgebaut, damit der Vorlauf wie in M3 bei 8 s endet
  expect((await st(page)).progress.learned.reserve).toBe(1);
  await call(page, 'completeKniff', 'reserve', 1);
  await adv(page, 1);
  const s = await st(page);
  expect(s.mission.wavesDone).toBe(3);
  expect(s.reserve.max).toBeCloseTo(8, 5);
}

test.describe('QA M3 – Ablauf Niederlage / Sieg / Checkpoint', () => {
  test('QA-1 Niederlage in Welle 4 → „Welle 4 wiederholen“ stellt den Checkpoint vollständig her (auch Herz-HP < max, Gleiter, Automatik, Reserve)', async ({ page }) => {
    test.setTimeout(240_000);
    test.skip(!!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    const errors = await boot(page);
    await progressTo4(page);
    // eigener, „krummer“ Stand vor der Vorwarnung
    await call(page, 'setHeartHp', 555);
    await call(page, 'build', 4, 'windmill', 'crystal', { instant: true, free: true });
    await call(page, 'giveRelic', 'pylon', 'crystal', 1);
    await call(page, 'setTurretAuto', 1, false);
    expect(await call(page, 'gliderDamage', 40)).toBeCloseTo(40, 5);
    await call(page, 'setEnergy', 77);
    await call(page, 'setReserve', 2);
    // natürlicher Übergang calm → warning (Countdown, nicht startWave)
    await call(page, 'setMissionPhase', 'calm', 0.5);
    const f = await advUntil(page, "s.mission.phase === 'warning'", 120);
    expect(f).toBeGreaterThanOrEqual(0);
    await adv(page, 1);
    let s = await st(page);
    expect(s.mission.wave).toBe(4);
    expect(s.mission.checkpoint).toBe(true);
    const cp = await cpState(page);
    log('QA-1 Checkpoint', cp);
    expect(cp.heart).toBe(555);
    // Nachbesserung: angedockt repariert sich der Gleiter am Steg (+6 HP/s), deshalb > 80 im Checkpoint
    expect(cp.gliderHp).toBeGreaterThan(80);
    expect(cp.gliderHp).toBeLessThan(TUNING.glider.hp);
    // im Angriff alles verändern
    await advQ(page, 16 * 60);
    expect((await st(page)).mission.phase).toBe('attack');
    await call(page, 'build', 5, 'windmill', 'crystal', { instant: true, free: true });
    await call(page, 'setTurretAuto', 1, true);
    await call(page, 'setTurretAuto', 0, false);
    await call(page, 'giveRelic', 'turret', 'crystal', 1);
    await call(page, 'gliderDamage', 500);
    await adv(page, 2);
    expect((await st(page)).glider.saved).toBe('rebuilding');
    await call(page, 'setEnergy', 3);
    await call(page, 'demolish', 0, { instant: true });
    await call(page, 'damageHeart', 2000);
    await adv(page, 1);
    expect((await st(page)).mission.phase).toBe('lost');
    const fr = await advUntil(page, "s.hud.overlay === 'defeat'", 400);
    expect(fr).toBeGreaterThan(0);
    s = await st(page);
    expect(s.hud.panelButtons[0]).toBe('Welle 4 wiederholen');
    expect(s.hud.panelSel).toBe(0); // vorausgewählt
    await page.screenshot({ path: `${SHOTS}/qa-m3-niederlage-w4.png` });
    // Tastatur: Enter = vorausgewählter Knopf
    await tap(page, 'Enter');
    s = await st(page);
    const now = await cpState(page);
    log('QA-1 nach Wiederholen', now);
    expect(s.hud.overlay).toBe('none');
    expect(s.mission.phase).toBe('warning');
    expect(s.mission.wave).toBe(4);
    expect(Math.abs(s.mission.timer - 15)).toBeLessThanOrEqual(3 / 60);
    expect(s.enemies.length).toBe(0);
    expect(s.timeScale.step).toBe('normal');
    expect(now.heart, 'Herz-HP aus dem Checkpoint').toBe(cp.heart);
    expect(Math.abs(now.energy - cp.energy)).toBeLessThanOrEqual(0.1 + 3 * TUNING.energy.baseIncome / 60);
    expect(now.sockets).toEqual(cp.sockets);
    expectBeltSame(now.belt, cp.belt);
    expect(now.auto).toBe(cp.auto);
    expect(now.gliderSaved).toBe('docked');
    expect(now.gliderHp).toBeCloseTo(cp.gliderHp, 5);
    expect(now.reserveMax).toBeCloseTo(cp.reserveMax, 5);
    expect(now.dropped).toBe(cp.dropped);
    expect(s.reserve.value).toBeCloseTo(s.reserve.max, 3); // Reserve voll nach Wiederholen (Dokumentation)
    // Welle 4 läuft danach regulär: nach 15 s Angriff mit Gruppe 1 (5 S + 1 B)
    await advQ(page, 15 * 60 + 2);
    s = await st(page);
    expect(s.mission.phase).toBe('attack');
    expect(s.enemies.length).toBe(6);
    expect(s.hud.waveText).toBe('Welle 4/5 · 13 Räuber');
    expect(errors).toEqual([]);
  });

  test('QA-2 Niederlage, während die Figur im Gleiter fliegt bzw. im Turm sitzt bzw. Bauansicht/Menü offen sind', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await boot(page);
    // a) im Gleiter
    await call(page, 'startWave', 2, { skipWarning: true });
    await launch(page);
    await call(page, 'gliderPose', { x: 40, y: 60, z: -60, yaw: 0.3, pitch: 0, speed: GL.speedCruise });
    await adv(page, 30);
    await call(page, 'setHeartHp', 0);
    await adv(page, 1);
    let s = await st(page);
    expect(s.mission.phase).toBe('lost');
    expect(s.mode).toBe('foot');
    expect(s.glider.state).toBe('docked');
    await advUntil(page, "s.hud.overlay === 'defeat'", 400);
    await page.screenshot({ path: `${SHOTS}/qa-m3-niederlage-aus-gleiter.png` });
    s = await st(page);
    expect(s.player.dead).toBe(false);
    await call(page, 'defeatChoice', 'retry');
    await adv(page, 2);
    // Gleiter ist nach Wiederholen wieder besteigbar
    await launch(page);
    await call(page, 'gliderExit');
    await adv(page, 2);
    // b) im Turm, Bauansicht und Menü offen
    await enterTurret(page, 0);
    await press(page, 'Mouse0');
    await adv(page, 10);
    await call(page, 'setMissionPhase', 'attack');
    await call(page, 'setHeartHp', 0);
    await adv(page, 2);
    await release(page, 'Mouse0');
    s = await st(page);
    expect(s.mode).toBe('foot');
    expect(s.mission.phase).toBe('lost');
    await advUntil(page, "s.hud.overlay === 'defeat'", 400);
    await call(page, 'defeatChoice', 'retry');
    await adv(page, 2);
    await call(page, 'teleport', 0, 4, 6);
    await adv(page, 60);
    await tap(page, 'Digit1');
    await adv(page, 10);
    expect((await st(page)).buildView.open).toBe(true);
    await call(page, 'damageHeart', 900);
    await adv(page, 2);
    s = await st(page);
    expect(s.buildView.open).toBe(false);
    await advUntil(page, "s.hud.overlay === 'defeat'", 400);
    await call(page, 'defeatChoice', 'retry');
    await adv(page, 2);
    // Herzstein-Menü offen
    await call(page, 'setHeartHp', 400);
    await call(page, 'teleport', 0, 4, 2.9);
    await adv(page, 90);
    await tap(page, 'KeyE');
    expect((await st(page)).buildingMenu.open).toBe(true);
    await call(page, 'damageHeart', 500);
    await adv(page, 2);
    expect((await st(page)).buildingMenu.open).toBe(false);
    await advUntil(page, "s.hud.overlay === 'defeat'", 400);
    expect((await st(page)).hud.overlay).toBe('defeat');
    expect(errors).toEqual([]);
  });

  test('QA-3 Sieg mit Figur im Gleiter: Tafel friert die Welt ein, Werte stimmen, „Weiter bauen“ per Gamepad, freies Spiel, Neubeginn mit Bestätigung', async ({ page }) => {
    test.setTimeout(180_000);
    await fakePad(page);
    const errors = await boot(page);
    await progressTo4(page);
    await call(page, 'startWave', 4, { skipWarning: true });
    await adv(page, 2);
    await finishWave(page);
    await call(page, 'damage', 1, 999); // ein Gebäude verloren
    await adv(page, 2);
    await call(page, 'startWave', 5, { skipWarning: true });
    await launch(page);
    await call(page, 'gliderPose', { x: 0, y: 70, z: 0, yaw: 0, pitch: 0, speed: GL.speedCruise });
    await adv(page, 2);
    await finishWave(page);
    let s = await st(page);
    expect(s.mission.phase).toBe('won');
    expect(s.hud.overlay).toBe('victory');
    expect(s.mode).toBe('glider');
    const stats = await page.locator('#panel .pn-stats').innerText();
    log('QA-3 Sieg-Tafel', stats);
    expect(stats).toContain(`Räuber besiegt: ${s.mission.kills}`);
    expect(stats).toContain('Gebäude verloren: 1');
    expect(stats).toContain('Herzstein: 800 HP');
    await page.screenshot({ path: `${SHOTS}/qa-m3-sieg-gleiter.png` });
    // Welt steht, solange die Tafel offen ist
    const g0 = s.glider, t0 = s.time;
    await adv(page, 60);
    s = await st(page);
    expect(s.time).toBe(t0);
    expect(Math.hypot(s.glider.x - g0.x, s.glider.z - g0.z)).toBeLessThan(1e-6);
    // Gamepad: ↓ dann ↑ und wieder ↓, A → „Weiter bauen“ (M5 3.1: Knopf 0 ist „Zur Himmelskarte“)
    await padTap(page, 13);
    expect((await st(page)).hud.panelSel).toBe(1);
    await padTap(page, 12);
    expect((await st(page)).hud.panelSel).toBe(0);
    await padTap(page, 13);
    expect((await st(page)).hud.panelButtons[(await st(page)).hud.panelSel]).toBe('Weiter bauen');
    await padTap(page, 0);
    s = await st(page);
    expect(s.hud.overlay).toBe('none');
    expect(s.mode).toBe('glider');
    expect(s.glider.state).toBe('flying');
    // A im Gleiter hat nichts ausgelöst (kein Sprung o. ä.); Flug geht weiter
    await adv(page, 60);
    s = await st(page);
    expect(s.time).toBeGreaterThan(t0 + 0.9);
    // freies Spiel: Schnell erlaubt (Gamepad ↓), keine Wellen
    await padTap(page, 13);
    expect((await st(page)).timeScale.step).toBe('fast');
    await call(page, 'gliderHome');
    await advQ(page, 60 * 60);
    s = await st(page);
    expect(s.mission.phase).toBe('won');
    expect(s.enemies.length).toBe(0);
    expect(s.mode).toBe('foot');
    // Sieg-Tafel ist nur einmal gekommen; „Mission neu beginnen“ gibt es auf der Tafel (hier per Debug wieder öffnen nicht möglich) – Neubeginn über Niederlage-Pfad geprüft in QA-1/C6
    expect(errors).toEqual([]);
  });
});

test.describe('QA M3 – Speichern / Laden', () => {
  const Q = '?test&webgl&save';
  test('QA-4 Speichern/Laden in Ruhe, Vorwarnung, Angriff und auf der Niederlage-Tafel; kein Live-Stand im Kampf', async ({ page }) => {
    test.setTimeout(240_000);
    test.skip(!!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    const errors = await boot(page, Q + '&fresh');
    const raw = () => page.evaluate(() => localStorage.getItem('driftholm.save.v1'));
    // Ruhe nach Welle 2 (Relikt-Belohnung liegt am Herzstein), Countdown läuft
    for (const n of [1, 2]) {
      await call(page, 'startWave', n, { skipWarning: true });
      await adv(page, 2);
      await finishWave(page);
    }
    await call(page, 'setHeartHp', 610);
    await call(page, 'setTurretAuto', 0, false);
    await advQ(page, 20 * 60); // Countdown 90 → 70, Autospeichern alle 10 s
    let s = await st(page);
    const calmLeft = s.mission.timer;
    log('QA-4 calm Rest vor Neuladen', calmLeft.toFixed(2));
    // Neuladen ohne expliziten save(): pagehide schreibt den Stand
    await reload(page, Q);
    s = await st(page);
    log('QA-4 calm Rest nach Neuladen', s.mission.timer.toFixed(2));
    expect(s.mission.phase).toBe('calm');
    expect(s.mission.wavesDone).toBe(2);
    expect(Math.abs(s.mission.timer - calmLeft)).toBeLessThanOrEqual(1);
    expect(s.heart.hp).toBe(610);
    expect(s.turrets.find((t: S) => t.socket === 0).auto).toBe(false);
    expect((await call(page, 'dropped')).some((d: S) => d.key === 'generator:glut')).toBe(true);
    // Vorwarnung: Neuladen nach 9 s → volle 15 s neu
    await call(page, 'resumeMission');
    await call(page, 'setMissionPhase', 'calm', 0.2);
    await advQ(page, 30);
    expect((await st(page)).mission.phase).toBe('warning');
    const cpRaw = JSON.parse((await raw())!);
    expect(cpRaw.version).toBe(TUNING.save.version); // M5 11: Version 5, M7 13: Version 6
    expect(cpRaw.checkpoint).not.toBeNull();
    expect(cpRaw.checkpoint.checkpoint ?? null).toBeNull();
    await advQ(page, 9 * 60);
    await reload(page, Q);
    s = await st(page);
    expect(s.mission.phase).toBe('warning');
    expect(s.mission.wave).toBe(3);
    expect(s.mission.timer).toBeGreaterThan(14.9);
    expect(s.hud.toast).toBe('Welle 3 beginnt erneut');
    // Angriff: 11 s mit Veränderungen → im Speicher steht weiterhin der Checkpoint (kein Live-Stand), auch nach visibilitychange/pagehide
    await call(page, 'resumeMission');
    await advQ(page, 16 * 60);
    expect((await st(page)).mission.phase).toBe('attack');
    const before = await raw();
    await call(page, 'build', 6, 'windmill', 'crystal', { instant: true, free: true });
    await call(page, 'setEnergy', 12);
    await advQ(page, 11 * 60);
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('pagehide'));
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    });
    expect(await raw()).toBe(before);
    // Niederlage-Tafel: Neuladen = Welle wiederholen
    await call(page, 'setHeartHp', 0);
    await advUntil(page, "s.hud.overlay === 'defeat'", 400);
    expect(await raw()).toBe(before);
    await reload(page, Q);
    s = await st(page);
    expect(s.mission.phase).toBe('warning');
    expect(s.mission.wave).toBe(3);
    expect(s.hud.overlay).toBe('none');
    expect(s.heart.hp).toBe(610);
    expect((await call(page, 'sockets'))[6].state).toBe('empty');
    // Wellenende → Checkpoint gelöscht, wavesDone + 1 gespeichert
    await call(page, 'resumeMission');
    await advQ(page, 16 * 60);
    await finishWave(page);
    await adv(page, 2);
    const after = JSON.parse((await raw())!);
    log('QA-4 Stand nach Wellenende', after.mission);
    expect(after.checkpoint).toBeNull();
    expect(after.mission.wavesDone).toBe(3);
    expect(after.mission.phase).toBe('calm');
    await call(page, 'clearSave');
    expect(errors).toEqual([]);
  });
});

test.describe('QA M3 – Zeitsteuerung im Kampf', () => {
  test('QA-5 Rückfall 3× → 1× beim natürlichen Vorwarnungsbeginn, 3× gesperrt (Taste, Gamepad, API), Zeitlupe/Reserve, Pause in der Welle', async ({ page }) => {
    test.setTimeout(180_000);
    await fakePad(page);
    const errors = await boot(page);
    await call(page, 'resumeMission');
    await call(page, 'setMissionPhase', 'calm', 3);
    await tap(page, 'KeyG');
    expect((await st(page)).timeScale.step).toBe('fast');
    await adv(page, 30);
    expect((await st(page)).timeScale.current).toBeGreaterThan(2.9);
    // Countdown läuft in 3× ab → warning; Rückfall in ≤ 0,36 s Echtzeit auf ≥ 95 %
    const f = await advUntil(page, "s.mission.phase === 'warning'", 120);
    expect(f).toBeGreaterThan(0);
    await adv(page, 22);
    let s = await st(page);
    log('QA-5 Faktor 0,37 s nach Vorwarnung', s.timeScale.current.toFixed(4));
    expect(s.timeScale.step).toBe('normal');
    expect(s.timeScale.current - 1).toBeLessThanOrEqual(0.05 * 2);
    expect(s.hud.toast).toBe('Angriff naht! Zeit normal');
    // Sperre in warning: Taste G, Gamepad ↓ (Pad13), API
    for (const how of ['key', 'pad'] as const) {
      if (how === 'key') await tap(page, 'KeyG'); else await padTap(page, 13);
      s = await st(page);
      expect(s.timeScale.step, how).toBe('normal');
      expect(s.hud.toast, how).toBe('Im Kampf kein Schnellvorlauf');
    }
    expect(await call(page, 'setTimeScale', 'fast')).toBe(false);
    // Angriff: Zeitlupe per T, Reserve läuft 1 s/s Echtzeit ab, leer → Normal
    await advQ(page, 15 * 60);
    expect((await st(page)).mission.phase).toBe('attack');
    await call(page, 'setReserve', 2);
    await tap(page, 'KeyT');
    expect((await st(page)).timeScale.step).toBe('slow');
    const r0 = (await st(page)).reserve.value;
    await adv(page, 60);
    s = await st(page);
    log('QA-5 Reserve-Verbrauch in 1 s Echtzeit', (r0 - s.reserve.value).toFixed(4));
    expect(Math.abs(r0 - s.reserve.value - 1)).toBeLessThanOrEqual(0.02);
    await advUntil(page, "s.timeScale.step === 'normal'", 120);
    s = await st(page);
    expect(s.reserve.value).toBe(0);
    expect(s.hud.toast).toBe('Zeitreserve leer – Zeit normal');
    // Pause während der Welle (P): Simulation, Missionstimer, Reserve und Gegner stehen
    await call(page, 'setReserve', 3);
    await tap(page, 'KeyT');
    await adv(page, 30);
    await tap(page, 'KeyP');
    s = await st(page);
    expect(s.paused).toBe(true);
    const snap = { t: s.time, timer: s.mission.timer, res: s.reserve.value, e: s.enemies.map((q: S) => [q.x, q.y, q.z]) };
    await adv(page, 120);
    s = await st(page);
    expect(s.time).toBe(snap.t);
    expect(s.mission.timer).toBe(snap.timer);
    expect(s.reserve.value).toBe(snap.res);
    expect(s.enemies.map((q: S) => [q.x, q.y, q.z])).toEqual(snap.e);
    await page.screenshot({ path: `${SHOTS}/qa-m3-pause-im-angriff.png` });
    // Fortsetzen (Gamepad Start = Pad9): Zeitlupe bleibt
    await padTap(page, 9);
    s = await st(page);
    expect(s.paused).toBe(false);
    expect(s.timeScale.step).toBe('slow');
    await adv(page, 30);
    expect((await st(page)).time).toBeGreaterThan(snap.t);
    expect(errors).toEqual([]);
  });

  test('QA-6 Zeitreserve-Boni: Abschuss durch Automatik/Debug +0,25 / +1,0 s, gedeckelt bei 6 bzw. 8 s (nach Welle 3); Pause während der Niederlage-Sequenz', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await boot(page);
    await call(page, 'setEnemyAI', false);
    await call(page, 'setTurretAuto', 1, false);
    await call(page, 'setEnergy', 100);
    // ohne Aufladen messen
    await call(page, 'setReserve', 1, { regenPerSec: 0 });
    // Automatik-Abschuss eines Schwärmers
    const t = (await st(page)).turrets.find((q: S) => q.socket === 0);
    const len = Math.hypot(t.pivot.x, t.pivot.z);
    const id = await call(page, 'spawnEnemy', 'swarmer', { x: t.pivot.x + (t.pivot.x / len) * 40, y: t.pivot.y + 8, z: t.pivot.z + (t.pivot.z / len) * 40 });
    const f = await advUntil(page, `!s.enemies.some((e) => e.id === ${id})`, 600);
    expect(f).toBeGreaterThan(0);
    let s = await st(page);
    log('QA-6 Reserve nach Automatik-Abschuss Schwärmer', s.reserve.value);
    expect(s.reserve.value).toBeCloseTo(1.25, 3);
    const b = await call(page, 'spawnEnemy', 'bomber', { x: 150, y: 40, z: 0 });
    await call(page, 'killEnemy', b);
    await adv(page, 1);
    expect((await st(page)).reserve.value).toBeCloseTo(2.25, 3);
    // Deckel 6 s
    await call(page, 'setReserve', 5.5);
    for (let i = 0; i < 3; i++) { const q = await call(page, 'spawnEnemy', 'bomber', { x: 150, y: 40, z: i * 10 }); await call(page, 'killEnemy', q); }
    await adv(page, 1);
    expect((await st(page)).reserve.value).toBeCloseTo(6, 6);
    // nach Welle 3: Kniff Uhrfeder gelernt, Kapazität bleibt 6 bis zum Ausbau (M4), danach 8
    for (const n of [1, 2, 3]) { await call(page, 'startWave', n, { skipWarning: true }); await adv(page, 2); await finishWave(page); }
    s = await st(page);
    expect(s.reserve.max).toBeCloseTo(6, 6);
    await call(page, 'completeKniff', 'reserve', 1);
    await adv(page, 1);
    s = await st(page);
    expect(s.reserve.max).toBeCloseTo(8, 6);
    await call(page, 'setReserve', 7.5);
    const q2 = await call(page, 'spawnEnemy', 'bomber', { x: 150, y: 40, z: 0 });
    await call(page, 'killEnemy', q2);
    await adv(page, 1);
    expect((await st(page)).reserve.value).toBeCloseTo(8, 6);
    // Pause während der Niederlage-Sequenz hält die Sequenz an
    await call(page, 'startWave', 4, { skipWarning: true });
    await adv(page, 2);
    await call(page, 'setHeartHp', 0);
    await adv(page, 60); // 1 s der 2,5 s
    await tap(page, 'KeyP');
    expect((await st(page)).paused).toBe(true);
    const dt0 = (await st(page)).combat.defeatTimer;
    await adv(page, 300);
    s = await st(page);
    expect(s.combat.defeatTimer).toBe(dt0);
    expect(s.hud.overlay).toBe('none');
    await tap(page, 'KeyP');
    const fr = await advUntil(page, "s.hud.overlay === 'defeat'", 200);
    log('QA-6 Frames bis Tafel nach Pause', fr);
    expect(fr).toBeGreaterThan(60);
    expect(errors).toEqual([]);
  });
});

test.describe('QA M3 – Gleiter unter Zeitfaktoren', () => {
  for (const step of ['slow', 'fast'] as const) {
    test(`QA-7 Gleiter bei ${step === 'slow' ? '0,3×' : '3×'}: Besteigen/Startlauf, Autopilot aus 150 m, Abspringen, Zerstörung und Nachbau in Simulationszeit`, async ({ page }) => {
      test.setTimeout(300_000);
      test.skip(!!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
      const errors = await boot(page);
      const factor = step === 'slow' ? TUNING.time.slow : TUNING.time.fast;
      await call(page, 'setWind', 0);
      await call(page, 'setReserve', 900, { max: 900 });
      expect(await call(page, 'setTimeScale', step, { instant: true })).toBe(true);
      const L = (await st(page)).launchPad;
      const ux = Math.cos(L.angle), uz = Math.sin(L.angle);
      // Besteigen + Startlauf: Simulationszeit bis flying
      let s = await st(page);
      let t0 = s.time;
      expect(await call(page, 'gliderBoard')).toBe(true);
      const nl = await advUntil(page, "s.glider.state === 'flying'", 2000);
      s = await st(page);
      log(`QA-7 ${step} Startlauf Sim-s / Echtzeit-s`, [(s.time - t0).toFixed(3), (nl / 60).toFixed(3)]);
      expect(nl).toBeGreaterThan(0);
      expect(Math.abs(s.glider.speed - GL.speedCruise)).toBeLessThanOrEqual(1);
      // Abspringen 12 m über der Insel → leerer Gleiter kehrt heim
      const H0 = s.heart.y;
      await call(page, 'gliderPose', { x: 6, y: H0 + 12, z: 6, yaw: 0, pitch: 0, bank: 0, speed: GL.speedCruise });
      await adv(page, 1);
      await tap(page, 'KeyE');
      s = await st(page);
      expect(s.mode).toBe('foot');
      expect(s.glider.state).toBe('returning');
      const nr = await advUntil(page, "s.glider.state === 'docked'", Math.ceil((40 / factor) * 60), 5);
      expect(nr).toBeGreaterThan(0);
      await launch(page);
      // Autopilot aus 150 m: Simulationszeit ≤ 150/Reise + 6
      await call(page, 'gliderPose', { x: L.tip.x + ux * 150, y: L.deckY + 20, z: L.tip.z + uz * 150, yaw: Math.atan2(uz, -ux), pitch: 0, bank: 0, speed: GL.speedCruise });
      await call(page, 'gliderInput', null);
      await tap(page, 'KeyR');
      expect((await st(page)).glider.state).toBe('autopilot');
      t0 = (await st(page)).time;
      const na = await advUntil(page, "s.mode === 'foot'", Math.ceil((14 / factor) * 60));
      s = await st(page);
      log(`QA-7 ${step} Autopilot Sim-s (Grenze ${(150 / GL.speedCruise + 6).toFixed(2)})`, (s.time - t0).toFixed(2));
      expect(na).toBeGreaterThan(0);
      expect(s.time - t0).toBeLessThanOrEqual(150 / GL.speedCruise + 6);
      const fx = s.player.x - L.foot.x, fz = s.player.z - L.foot.z;
      const along = Math.max(0, Math.min(L.length, fx * ux + fz * uz));
      expect(Math.hypot(fx - ux * along, fz - uz * along)).toBeLessThanOrEqual(3);
      await advQ(page, Math.ceil((2 / factor) * 60));
      expect((await st(page)).glider.state).toBe('docked');
      // Zerstörung und Nachbau: 20 s Simulationszeit, −30 E
      await call(page, 'setEnergy', 100);
      await launch(page);
      const H0b = (await st(page)).heart.y;
      await call(page, 'gliderPose', { x: 6, y: H0b + 12, z: 6, yaw: 0, pitch: 0, bank: 0, speed: GL.speedCruise });
      await call(page, 'gliderDamage', 999);
      await adv(page, 1);
      s = await st(page);
      expect(s.mode).toBe('foot');
      expect(s.glider.saved).toBe('rebuilding');
      const e0 = s.energy.stored;
      t0 = s.time;
      const nb = await advUntil(page, "s.glider.saved === 'docked'", Math.ceil((22 / factor) * 60));
      s = await st(page);
      const dur = s.time - t0;
      const spent = e0 - s.energy.stored + dur * TUNING.energy.baseIncome;
      log(`QA-7 ${step} Nachbau Sim-s / E / Echtzeit-s`, [dur.toFixed(3), spent.toFixed(3), (nb / 60).toFixed(2)]);
      expect(nb).toBeGreaterThan(0);
      expect(Math.abs(dur - 20)).toBeLessThanOrEqual(factor / 60 + 1e-6);
      expect(Math.abs(spent - 30)).toBeLessThanOrEqual(0.2);
      expect(Math.abs(nb / 60 - 20 / factor)).toBeLessThanOrEqual(2 / 60);
      expect(errors).toEqual([]);
    });
  }

  test('QA-9 (F1, behoben) Abspringen nach einer früheren Landung: leerer Gleiter fliegt heim und dockt am Liegeplatz an', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await boot(page);
    const H0 = (await st(page)).heart.y;
    const L = (await st(page)).launchPad;
    // 1. Flug: Abspringen, leerer Gleiter landet am Steg (Phase endet in „turn“)
    await launch(page);
    await call(page, 'gliderPose', { x: 6, y: H0 + 12, z: 6, yaw: 0, pitch: 0, bank: 0, speed: GL.speedCruise });
    await adv(page, 1);
    await tap(page, 'KeyE');
    expect((await st(page)).glider.state).toBe('returning');
    expect(await advUntil(page, "s.glider.state === 'docked'", 60 * 60, 5)).toBeGreaterThan(0);
    // 2. Flug: wieder abspringen
    await launch(page);
    await call(page, 'gliderPose', { x: 6, y: H0 + 12, z: 6, yaw: 0, pitch: 0, bank: 0, speed: GL.speedCruise });
    await adv(page, 1);
    await tap(page, 'KeyE');
    await adv(page, 2);
    const s = await st(page);
    const dPad = Math.hypot(s.glider.x - L.dock.x, s.glider.z - L.dock.z);
    log('QA-9 Gleiter 2 Frames nach dem 2. Abspringen', { state: s.glider.state, x: s.glider.x.toFixed(1), y: (s.glider.y - H0).toFixed(1), z: s.glider.z.toFixed(1), abstandLiegeplatz: dPad.toFixed(1) });
    expect(s.glider.state).toBe('returning');
    // landet wirklich am Liegeplatz (nicht in der Luft angedockt)
    expect(await advUntil(page, "s.glider.state === 'docked'", 60 * 60, 5)).toBeGreaterThan(0);
    const d = await st(page);
    expect(Math.hypot(d.glider.x - L.dock.x, d.glider.z - L.dock.z)).toBeLessThan(0.5);
    expect(Math.abs(d.glider.y - (L.deckY + 0.7))).toBeLessThan(0.1);
    expect(errors).toEqual([]);
  });

  test('QA-8 Gleiter im Kampf: Vorwarnung während Flug in 3× → Normal, 3× im Flug gesperrt, Bolzen treffen den Gleiter, Zerstörung über dem Abgrund → Figur fällt, Respawn', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await boot(page);
    const H0 = (await st(page)).heart.y;
    await call(page, 'resumeMission');
    await launch(page);
    await call(page, 'gliderPose', { x: 0, y: H0 + 40, z: 0, yaw: 0, pitch: 0, bank: 0, speed: GL.speedCruise });
    await tap(page, 'KeyG');
    expect((await st(page)).timeScale.step).toBe('fast');
    await call(page, 'setMissionPhase', 'calm', 1);
    await advUntil(page, "s.mission.phase === 'warning'", 120);
    await adv(page, 2);
    let s = await st(page);
    expect(s.timeScale.step).toBe('normal');
    expect(s.mode).toBe('glider');
    await tap(page, 'KeyG');
    expect((await st(page)).timeScale.step).toBe('normal');
    // Schwärmer mit Ziel Gleiter: kreisend mit Reisegeschwindigkeit (Messung) und frontal mit Mindestgeschwindigkeit (Bolzen treffen)
    await call(page, 'setMissionPhase', 'attack');
    await call(page, 'killAllEnemies');
    await call(page, 'gliderInput', { steerX: 0.3 });
    s = await st(page);
    for (let i = 0; i < 6; i++) await call(page, 'spawnEnemy', 'swarmer', { x: s.glider.x + 30 + i * 3, y: s.glider.y + 4, z: s.glider.z + 10, target: 'glider' });
    let hp0 = s.glider.hp;
    await advQ(page, 20 * 60);
    s = await st(page);
    log('QA-8 Gleiter-HP nach 20 s Kreisflug 24 m/s mit 6 Schwärmern (Ziel Gleiter)', [hp0, s.glider.hp, s.enemies.filter((e: S) => e.target === 'glider').length]);
    await call(page, 'killAllEnemies');
    await call(page, 'gliderPose', { x: 0, y: H0 + 40, z: 60, yaw: 0, pitch: 0, bank: 0, speed: 14, targetSpeed: 14 });
    await call(page, 'gliderInput', { brake: true });
    s = await st(page);
    hp0 = s.glider.hp;
    for (let i = 0; i < 4; i++) await call(page, 'spawnEnemy', 'swarmer', { x: s.glider.x - 6 + i * 4, y: s.glider.y, z: s.glider.z - 70, target: 'glider' });
    await advQ(page, 6 * 60);
    s = await st(page);
    log('QA-8 Gleiter-HP nach 6 s frontal 14 m/s gegen 4 Schwärmer', [hp0, s.glider.hp]);
    expect(s.glider.hp).toBeLessThan(hp0);
    expect((hp0 - s.glider.hp) % 6).toBe(0);
    await call(page, 'gliderInput', null);
    // weit draußen über dem Abgrund zerstört → Figur fällt, Respawn wie M1, keine Fehler
    await call(page, 'killAllEnemies');
    await call(page, 'gliderPose', { x: 200, y: H0 - 20, z: 0, yaw: 0, pitch: 0, speed: GL.speedCruise });
    await call(page, 'gliderDamage', 999);
    await adv(page, 1);
    s = await st(page);
    expect(s.mode).toBe('foot');
    const nd = await advUntil(page, 's.player.dead', 20 * 60, 5);
    log('QA-8 Figur stürzt nach Auswurf über dem Abgrund (Frames bis dead)', nd);
    const nback = await advUntil(page, '!s.player.dead && s.player.grounded', 20 * 60, 5);
    s = await st(page);
    log('QA-8 Respawn', { nd, nback, p: [s.player.x, s.player.y, s.player.z].map((v: number) => v.toFixed(1)) });
    expect(nback).toBeGreaterThanOrEqual(0);
    expect(Math.hypot(s.player.x, s.player.z)).toBeLessThan(60);
    expect(errors).toEqual([]);
  });
});

test.describe('QA M3 – Randfälle', () => {
  test('QA-10 Zerstörung bei offener Bauansicht / offenem Gebäudemenü, Turm zerstört während bemannt und feuernd', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await boot(page);
    await call(page, 'build', 4, 'windmill', 'crystal', { instant: true, free: true });
    await call(page, 'giveRelic', 'windmill', 'crystal', 1);
    await call(page, 'startWave', 2, { skipWarning: true });
    await call(page, 'setEnemyAI', false);
    await adv(page, 2);
    // Bauansicht offen (Zeitlupe automatisch), Windrad auf Sockel 4 wird zerstört
    await call(page, 'teleport', 0, 4, 6);
    await adv(page, 60);
    await tap(page, 'Digit1');
    await adv(page, 40); // Übergang 0,6 s Echtzeit, erst danach bestätigbar
    let s = await st(page);
    expect(s.buildView.open).toBe(true);
    expect(s.buildView.autoSlowed).toBe(true);
    const marks0 = s.buildView.marks;
    await call(page, 'damage', 4, 9999);
    await adv(page, 5);
    s = await st(page);
    log('QA-10 Markierungen vor/nach Zerstörung von Sockel 4', [marks0[4], s.buildView.marks[4]]);
    expect(s.buildView.open).toBe(true);
    expect((await call(page, 'sockets'))[4].state).toBe('empty');
    expect(s.buildView.marks[4]).toBe('free');
    // auf dem frei gewordenen Sockel bauen
    await call(page, 'viewTap', 4);
    await adv(page, 2);
    for (let i = 0; i < 8 && (await st(page)).buildView.socket !== 4; i++) await tap(page, 'KeyD');
    expect((await st(page)).buildView.socket).toBe(4);
    await tap(page, 'Enter');
    await adv(page, 2);
    s = await st(page);
    expect((await call(page, 'sockets'))[4].state).toBe('building');
    expect(s.buildView.open).toBe(false);
    expect(s.timeScale.step).toBe('normal');
    // Gebäudemenü am Turm 1 offen, Turm wird zerstört → Menü schließt
    await nearSocket(page, 1);
    await press(page, 'KeyE'); await adv(page, Math.ceil(TUNING.build.menuHoldTime * 60) + 4); await release(page, 'KeyE'); await adv(page, 1);
    expect((await st(page)).buildingMenu.open).toBe(true);
    await call(page, 'damage', 1, 9999);
    await adv(page, 2);
    s = await st(page);
    expect(s.buildingMenu.open).toBe(false);
    expect(s.hud.toast).toContain('zerstört');
    // Figur kann sich danach normal bewegen (Menü-Kontext nicht hängen geblieben)
    const p0 = s.player;
    await press(page, 'KeyW'); await adv(page, 30); await release(page, 'KeyW');
    s = await st(page);
    expect(Math.hypot(s.player.x - p0.x, s.player.z - p0.z)).toBeGreaterThan(0.5);
    // Turm 0 bemannt, Dauerfeuer; Zerstörung durch Bolzen (KI an, Turm auf 5 HP)
    await call(page, 'killAllEnemies');
    await enterTurret(page, 0);
    await press(page, 'Mouse0');
    await call(page, 'setEnemyAI', true);
    const so = (await call(page, 'sockets'))[0];
    const hp = so.hp;
    await call(page, 'damage', 0, hp - 5);
    for (let i = 0; i < 4; i++) await call(page, 'spawnEnemy', 'swarmer', { x: so.x * 2.2 + i * 3, y: 30, z: so.z * 2.2, target: 0 });
    const n = await advUntil(page, "s.mode === 'foot'", 30 * 60);
    s = await st(page);
    log('QA-10 bemannter Turm durch Bolzen zerstört nach Frames', n);
    expect(n).toBeGreaterThan(0);
    expect(s.hud.toast).toBe('Turm zerstört!');
    expect((await call(page, 'sockets'))[0].state).toBe('empty');
    await adv(page, 60);
    s = await st(page);
    expect(s.player.grounded).toBe(true);
    // Maustaste noch gehalten: zu Fuß keine Schüsse, kein Fehler
    const shots = s.shotsFired;
    await adv(page, 30);
    await release(page, 'Mouse0');
    expect((await st(page)).shotsFired).toBe(shots);
    // kein Turm mehr → Schwärmer suchen neues Ziel (Gebäude/Herz)
    s = await st(page);
    log('QA-10 Ziele der Schwärmer ohne Türme', s.enemies.map((e: S) => e.target));
    expect(s.enemies.every((e: S) => e.target !== 0 && e.target !== 1)).toBe(true);
    expect(errors).toEqual([]);
  });

  test('QA-11 Herzstein-Reparatur im Angriff ohne Energie, unter Beschuss; Energie nie < 0, Reparatur läuft nur mit Grundstrom', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await boot(page);
    await call(page, 'setTurretAuto', 0, false);
    await call(page, 'setTurretAuto', 1, false);
    await call(page, 'startWave', 2, { skipWarning: true });
    await adv(page, 2);
    await call(page, 'setHeartHp', 300);
    await call(page, 'teleport', 0, 4, 2.9);
    await adv(page, 90);
    await call(page, 'setEnergy', 0);
    await tap(page, 'KeyE');
    let s = await st(page);
    expect(s.buildingMenu.rows).toEqual(['repair', 'workbench', 'map', 'close']); // M4: Werkbank-Zeile, M5: Himmelskarte
    await tap(page, 'KeyE');
    s = await st(page);
    expect(s.heart.repairing).toBe(true);
    // 4 s: nur Grundstrom 0,5 E/s → 10 HP/s statt 25 HP/s; gleichzeitig Schaden
    const res = await page.evaluate(() => {
      const d = (window as any).__driftholm;
      let minE = Infinity, nan = false;
      const h0 = d.state().heart.hp;
      for (let i = 0; i < 240; i++) {
        d.setEnergy(0);
        if (i === 120) d.damageHeart(30);
        d.advanceQuiet(1, 1 / 60);
        const s = d.state();
        minE = Math.min(minE, s.energy.stored);
        if (!Number.isFinite(s.heart.hp) || !Number.isFinite(s.energy.stored)) nan = true;
      }
      const s = d.state();
      return { h0, h1: s.heart.hp, minE, nan, repairing: s.heart.repairing, starved: s.energy.starved };
    });
    log('QA-11 Reparatur ohne Energie (4 s, 30 Schaden dazwischen)', res);
    expect(res.nan).toBe(false);
    expect(res.minE).toBeGreaterThanOrEqual(0);
    expect(res.repairing).toBe(true);
    // 4 s · 0,5 E/s / 0,05 E/HP = 40 HP − 30 Schaden ≈ +10 (± 1 Frame)
    expect(Math.abs(res.h1 - res.h0 - (4 * TUNING.energy.baseIncome / TUNING.heart.repairCostPerHp - 30))).toBeLessThanOrEqual(1);
    // Wellenende während der Reparatur: läuft weiter; Energie wieder da → 25 HP/s
    await finishWave(page);
    await call(page, 'setEnergy', 100);
    const h0 = (await st(page)).heart.hp;
    await advQ(page, 60);
    expect((await st(page)).heart.hp - h0).toBeCloseTo(25, 0);
    expect(errors).toEqual([]);
  });

  test('QA-12 Wellenstart bei offener Bauansicht (3× in Ruhe) und Wellenende bei offener Bauansicht im Angriff', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await boot(page);
    await call(page, 'giveRelic', 'windmill', 'crystal', 1);
    await call(page, 'resumeMission');
    await call(page, 'setMissionPhase', 'calm', 6);
    await call(page, 'teleport', 0, 4, 6);
    await adv(page, 30);
    await tap(page, 'KeyG');
    await tap(page, 'Digit1');
    await adv(page, 40);
    let s = await st(page);
    expect(s.buildView.open).toBe(true);
    expect(s.timeScale.step).toBe('fast');
    expect(s.buildView.autoSlowed).toBe(false);
    await advUntil(page, "s.mission.phase === 'warning'", 120);
    await adv(page, 2);
    s = await st(page);
    expect(s.buildView.open).toBe(true);
    expect(s.timeScale.step).toBe('normal');
    expect(s.hud.toast).toBe('Angriff naht! Zeit normal');
    // Bauen geht weiter
    await tap(page, 'Enter');
    await adv(page, 2);
    s = await st(page);
    log('QA-12 Bau während Vorwarnung aus offener Bauansicht', { open: s.buildView.open, step: s.timeScale.step, sockets: await sockKey(page) });
    expect(s.buildView.open).toBe(false);
    expect(s.timeScale.step).toBe('normal');
    expect((await sockKey(page)).some((k: string) => k.startsWith('building:windmill'))).toBe(true);
    // Bauansicht im Angriff, Welle endet während sie offen ist → Zeitlupe bleibt bis Schließen, dann Normal; danach 3× wieder erlaubt
    await advQ(page, 15 * 60);
    expect((await st(page)).mission.phase).toBe('attack');
    await call(page, 'giveRelic', 'pylon', 'crystal', 1);
    await call(page, 'setReserve', 6);
    await tap(page, 'Digit1');
    await adv(page, 5);
    expect((await st(page)).timeScale.step).toBe('slow');
    await call(page, 'killAllEnemies');
    await advQ(page, 12 * 60); // Gruppen mit Zeitversatz (Welle 1: alle bei 0 s)
    await finishWave(page);
    s = await st(page);
    expect(s.mission.phase).toBe('calm');
    expect(s.buildView.open).toBe(true);
    await tap(page, 'Escape');
    await adv(page, 2);
    s = await st(page);
    expect(s.timeScale.step).toBe('normal');
    expect(await call(page, 'setTimeScale', 'fast')).toBe(true);
    expect(errors).toEqual([]);
  });
});

test.describe('QA M3 – Gamepad an den Tafeln und im Kampf', () => {
  test('QA-13 Gamepad: Niederlage-Tafel ↑/↓ + A, Neubeginn nur nach Bestätigung, B entschärft; Turm bemannen/feuern, Zeit ↓ gesperrt', async ({ page }) => {
    test.setTimeout(120_000);
    await fakePad(page);
    const errors = await boot(page);
    await call(page, 'build', 4, 'windmill', 'crystal', { instant: true, free: true });
    await call(page, 'startWave', 2, { skipWarning: true });
    await adv(page, 2);
    // Turm per Y betreten, RT feuert, ↓ (Zeit schnell) verweigert
    await nearSocket(page, 0);
    await padTap(page, 3);
    await adv(page, 30);
    expect((await st(page)).mode).toBe('turret');
    const sh0 = (await st(page)).shotsFired;
    await padSet(page, { buttons: { 7: true } });
    await adv(page, 30);
    await padSet(page, {});
    expect((await st(page)).shotsFired - sh0).toBeGreaterThan(3);
    await padTap(page, 13);
    expect((await st(page)).timeScale.step).toBe('normal');
    await padTap(page, 3);
    await adv(page, 30);
    expect((await st(page)).mode).toBe('foot');
    // Niederlage
    await call(page, 'setHeartHp', 0);
    await advUntil(page, "s.hud.overlay === 'defeat'", 400);
    await padTap(page, 13);
    let s = await st(page);
    expect(s.hud.panelSel).toBe(1);
    await padTap(page, 0);
    s = await st(page);
    expect(s.hud.overlay).toBe('defeat');
    expect(s.hud.panelArmed).toBe(true);
    expect(s.hud.panelButtons[1]).toContain('Wirklich');
    // B entschärft
    await padTap(page, 1);
    s = await st(page);
    expect(s.hud.panelArmed).toBe(false);
    expect(s.hud.overlay).toBe('defeat');
    // Stick nach oben → „Welle wiederholen“, A
    await padSet(page, { axes: [0, -1, 0, 0] });
    await adv(page, 2);
    await padSet(page, {});
    await adv(page, 2);
    expect((await st(page)).hud.panelSel).toBe(0);
    await padTap(page, 0);
    s = await st(page);
    expect(s.hud.overlay).toBe('none');
    expect(s.mission.phase).toBe('warning');
    expect((await call(page, 'sockets'))[4].state).toBe('ready');
    // A auf der Tafel löst nach dem Schließen keinen Sprung aus
    expect(s.player.vy).toBeLessThan(1);
    // Neubeginn per Gamepad mit Bestätigung
    await call(page, 'setHeartHp', 0);
    await advUntil(page, "s.hud.overlay === 'defeat'", 400);
    await padTap(page, 13);
    await padTap(page, 0);
    // Doppeldruck bestätigt nicht, erst nach 1 s
    await padTap(page, 0);
    expect((await st(page)).hud.overlay).toBe('defeat');
    await page.waitForTimeout(1100);
    await padTap(page, 0);
    s = await st(page);
    expect(s.hud.overlay).toBe('none');
    expect(s.mission.phase).toBe('calm');
    expect((await call(page, 'sockets'))[4].state).toBe('empty');
    expect(errors).toEqual([]);
  });
});

test.describe('QA M3 – Leistung und Pool-Grenzen (headless, nur grober Indikator)', () => {
  test('QA-14 Welle 5: 18 Gegner, 3 Türme, Gleiter fliegt und feuert – Frame-Zeit (echte Schleife) und Pool-Höchstwerte je Frame', async ({ page }) => {
    test.setTimeout(400_000);
    test.skip(!!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    const errors = await boot(page);
    expect(await call(page, 'build', 5, 'turret', 'crystal', { instant: true, free: true })).toBe(true);
    await call(page, 'build', 3, 'pylon', 'crystal', { instant: true, free: true });
    for (const t of [0, 1, 5]) await call(page, 'setTurretAuto', t, false);
    await call(page, 'startWave', 5, { skipWarning: true });
    // alle drei Gruppen (0/15/35 s) erscheinen, Türme halten noch still
    await advQ(page, 36 * 60);
    let s = await st(page);
    log('QA-14 Gegner gleichzeitig nach 36 s', s.enemies.length);
    expect(s.enemies.length).toBe(18);
    for (const t of [0, 1, 5]) await call(page, 'setTurretAuto', t, true);
    await launch(page);
    await call(page, 'gliderPose', { x: 40, y: s.heart.y + 35, z: 40, yaw: 0.8, pitch: 0, bank: 0, speed: GL.speedCruise });
    await call(page, 'gliderInput', { steerX: 0.35, fire: true });
    // a) CPU-Kosten je Frame mit Zeichnen (advance(1) misst Simulation + Render in SwiftShader)
    const cost = await page.evaluate(() => {
      const d = (window as any).__driftholm;
      const ts: number[] = [];
      for (let i = 0; i < 90; i++) { const t0 = performance.now(); d.advance(1, 1 / 60); ts.push(performance.now() - t0); }
      ts.sort((a, b) => a - b);
      const q = (p: number) => ts[Math.min(ts.length - 1, Math.floor(p * ts.length))];
      return { mean: ts.reduce((a, b) => a + b, 0) / ts.length, p50: q(0.5), p95: q(0.95), max: ts[ts.length - 1], quietMs: (() => { const t0 = performance.now(); d.advanceQuiet(60, 1 / 60); return (performance.now() - t0) / 60; })() };
    });
    log('QA-14 Kosten je Frame headless (ms) – mit Zeichnen / nur Simulation', cost);
    // b) echte Schleife 6 s (requestAnimationFrame)
    const real = await page.evaluate(async () => {
      const d = (window as any).__driftholm;
      d.startLoop();
      const deltas: number[] = [];
      let last = performance.now();
      await new Promise<void>((res) => {
        const end = last + 6000;
        const f = (t: number) => { deltas.push(t - last); last = t; if (t < end) requestAnimationFrame(f); else res(); };
        requestAnimationFrame(f);
      });
      const fpsState = d.state().fps;
      d.stopLoop();
      deltas.sort((a, b) => a - b);
      return { frames: deltas.length, meanMs: deltas.reduce((a, b) => a + b, 0) / deltas.length, p95Ms: deltas[Math.floor(deltas.length * 0.95)], fpsState };
    });
    log('QA-14 echte Schleife 6 s (headless SwiftShader)', real);
    // c) Pool-Grenzen je Frame bis Wellenende (Gleiter + Türme feuern)
    const pools = await page.evaluate(() => {
      const d = (window as any).__driftholm;
      const m = { enemies: 0, playerShots: 0, enemyShots: 0, bombs: 0, particles: 0, voices: 0, frames: 0 };
      for (let i = 0; i < 150 * 60; i++) {
        d.advanceQuiet(1, 1 / 60);
        const s = d.state();
        m.frames++;
        m.enemies = Math.max(m.enemies, s.enemies.length);
        m.playerShots = Math.max(m.playerShots, s.combat.playerShots);
        m.enemyShots = Math.max(m.enemyShots, s.combat.enemyShots);
        m.bombs = Math.max(m.bombs, s.combat.bombs);
        m.particles = Math.max(m.particles, s.combat.particles);
        m.voices = Math.max(m.voices, s.audio.voices);
        if (s.mission.phase !== 'attack') break;
      }
      return { ...m, phase: d.state().mission.phase, heart: d.state().heart.hp };
    });
    log('QA-14 Pool-Höchstwerte je Frame', pools);
    expect(pools.enemies).toBeLessThanOrEqual(TUNING.combat.maxEnemies);
    expect(pools.playerShots).toBeLessThanOrEqual(TUNING.combat.maxPlayerShots);
    expect(pools.enemyShots).toBeLessThanOrEqual(TUNING.combat.maxEnemyShots);
    expect(pools.bombs).toBeLessThanOrEqual(TUNING.combat.maxBombs);
    expect(pools.particles).toBeLessThanOrEqual(TUNING.combat.maxParticles);
    expect(pools.voices).toBeLessThanOrEqual(24);
    await page.screenshot({ path: `${SHOTS}/qa-m3-welle5-leistung.png` });
    expect(errors).toEqual([]);
  });

  test('QA-15 Grenzen unter Last: 24 Gegner feuern auf ein Ziel, Bomben-Hagel, Partikel – Pools nie überschritten, Spawn wartet', async ({ page }) => {
    test.setTimeout(240_000);
    test.skip(!!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    const errors = await boot(page);
    for (const t of [0, 1]) await call(page, 'setTurretAuto', t, false);
    let ok = 0;
    for (let i = 0; i < 24; i++) if ((await call(page, 'spawnEnemy', i % 3 ? 'swarmer' : 'bomber', { x: 40 + (i % 6) * 6, y: 30, z: -20 + Math.floor(i / 6) * 8 })) >= 0) ok++;
    expect(ok).toBe(24);
    expect(await call(page, 'spawnEnemy', 'swarmer', { x: 0, y: 40, z: 90 })).toBe(-1);
    // Welle 1 starten, während 24 Gegner existieren: Gruppe muss warten, nicht verworfen werden
    await call(page, 'startWave', 1, { skipWarning: true });
    await adv(page, 2);
    let s = await st(page);
    log('QA-15 Welle 1 bei vollem Pool: wartend / Gegner', [s.mission.spawnedPending, s.enemies.length]);
    expect(s.mission.spawnedPending).toBe(4);
    const m = await page.evaluate(() => {
      const d = (window as any).__driftholm;
      const r = { playerShots: 0, enemyShots: 0, bombs: 0, particles: 0, enemies: 0 };
      for (let i = 0; i < 40 * 60; i++) {
        if (i === 1) { d.setTurretAuto(0, true); d.setTurretAuto(1, true); }
        if (i % 60 === 0) { d.setEnergy(100); d.setHeartHp(800); }
        d.advanceQuiet(1, 1 / 60);
        const s = d.state();
        r.playerShots = Math.max(r.playerShots, s.combat.playerShots);
        r.enemyShots = Math.max(r.enemyShots, s.combat.enemyShots);
        r.bombs = Math.max(r.bombs, s.combat.bombs);
        r.particles = Math.max(r.particles, s.combat.particles);
        r.enemies = Math.max(r.enemies, s.enemies.length);
      }
      return r;
    });
    s = await st(page);
    log('QA-15 Höchstwerte je Frame / danach', [m, { pending: s.mission.spawnedPending, enemies: s.enemies.length, phase: s.mission.phase, heart: s.heart.hp }]);
    expect(m.enemies).toBeLessThanOrEqual(24);
    expect(m.enemyShots).toBeLessThanOrEqual(64);
    expect(m.bombs).toBeLessThanOrEqual(24);
    expect(m.playerShots).toBeLessThanOrEqual(200);
    expect(m.particles).toBeLessThanOrEqual(300);
    expect(m.playerShots).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });
});

test.describe('QA M3 – Nachprüfung Gegner im echten Spiel (C9, C10)', () => {
  test('QA-16 Schwärmer kreist um Turm 0 auf der echten Insel (14–22 m, über Grund); Figur im Schussfeld wird weder getroffen noch geschoben', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await boot(page);
    await call(page, 'setTurretAuto', 0, false);
    await call(page, 'setTurretAuto', 1, false);
    const so = (await call(page, 'sockets'))[0];
    const id = await call(page, 'spawnEnemy', 'swarmer', { x: so.x * 6, y: 30, z: so.z * 6, target: 0 });
    await advUntil(page, `s.enemies.find((e) => e.id === ${id}).state === 'circle'`, 30 * 60);
    await advQ(page, 6 * 60);
    // Figur direkt an den Turm (Schussrichtung der Bolzen), 10 s jedes Frame messen
    const l = Math.hypot(so.x, so.z);
    await call(page, 'teleport', so.x + (so.x / l) * 1.6, so.y + 2, so.z + (so.z / l) * 1.6);
    await adv(page, 60);
    const r = await page.evaluate(([id, sx, sz]) => {
      const d = (window as any).__driftholm;
      const p0 = d.state().player;
      const hp0 = d.sockets()[0].hp;
      let minR = Infinity, maxR = 0, minDy = Infinity, maxMove = 0;
      for (let i = 0; i < 600; i++) {
        d.advanceQuiet(1, 1 / 60);
        const s = d.state();
        const e = s.enemies.find((q: any) => q.id === id);
        if (!e) break;
        const rr = Math.hypot(e.x - (sx as number), e.z - (sz as number));
        minR = Math.min(minR, rr); maxR = Math.max(maxR, rr);
        minDy = Math.min(minDy, e.y - s.heart.y);
        maxMove = Math.max(maxMove, Math.hypot(s.player.x - p0.x, s.player.z - p0.z));
      }
      return { minR, maxR, minDyOverHeartBase: minDy, maxMove, sockDmg: hp0 - d.sockets()[0].hp };
    }, [id, so.x, so.z] as const);
    log('QA-16 Kreisbahn um Turm 0 / Figur', r);
    expect(r.minR).toBeGreaterThanOrEqual(14);
    expect(r.maxR).toBeLessThanOrEqual(22);
    expect(r.minDyOverHeartBase).toBeGreaterThanOrEqual(3);
    expect(r.sockDmg).toBeGreaterThan(0);
    expect(r.sockDmg % 6).toBeCloseTo(0, 6);
    expect(r.maxMove).toBeLessThan(0.01);
    expect(errors).toEqual([]);
  });

  test('QA-17 Trefferbox: ?test zeigt Ballontreffer, in der Mission „Räuber besiegt: N“ (Ballons zählen dort nicht)', async ({ page }) => {
    const errors = await boot(page);
    let s = await st(page);
    expect(s.mission.paused).toBe(true);
    expect(s.hud.scoreText).toMatch(/^Treffer \d+$/);
    await call(page, 'startWave', 1, { skipWarning: true });
    await adv(page, 10);
    s = await st(page);
    expect(s.hud.scoreText).toBe('Räuber besiegt: 0');
    const e0 = s.enemies[0];
    await call(page, 'damageEnemy', e0.id, 1e4);
    await adv(page, 10);
    s = await st(page);
    expect(s.mission.kills).toBe(1);
    expect(s.hud.scoreText).toBe('Räuber besiegt: 1');
    expect(errors).toEqual([]);
  });
});
