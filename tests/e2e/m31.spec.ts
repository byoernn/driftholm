/**
 * M3.1 Abnahme (E2E): Energie-Vorrang im Kampf, Weiche, Vorwarnung, Auto-Wartung, Gleiter-Nachbau, Speicherstand,
 * Gleiter-Nicken invertiert (Spezifikation docs/specs/M3-1-energie.md, Kapitel 12). Rechenregeln (E3–E9, E11, E15, E16) prüfen
 * die Unit-Tests tests/unit/m31energy.test.ts; hier geht es um Bedienung, HUD, Rückmeldung und das Zusammenspiel im Spiel.
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { SHOTS, type S, boot, st, adv, advQ, call, tap, press, release, advUntil, log, enterTurret, launch, finishWave, fakePad, padTap, reload } from './m3-qa-helpers';

const PR = TUNING.energy.priority;
const phoneDev = devices['Pixel 7 landscape'] ?? { ...devices['Pixel 7'], viewport: { width: 863, height: 360 } };
const { defaultBrowserType: _dbt, ...phone } = phoneDev as typeof phoneDev & { defaultBrowserType?: string };
void _dbt;

/** Welle läuft (Kampf), Gegner ohne KI, Mission angehalten: Schwellen gelten, nichts stört */
async function combatCalm(page: Page, wave = 1) {
  await call(page, 'startWave', wave, { skipWarning: true });
  await call(page, 'setEnemyAI', false);
  await call(page, 'killAllEnemies');
  await call(page, 'pauseMission');
  await adv(page, 2);
  expect((await st(page)).mission.phase).toBe('attack');
}
const prio = async (page: Page) => (await st(page)).energy.priority as string;
const floors = async (page: Page) => {
  const c = (await st(page)).energy.circles;
  return { defense: +c.defense.floor.toFixed(2), shield: +c.shield.floor.toFixed(2), maintenance: +c.maintenance.floor.toFixed(2) };
};

test.describe('M3.1 Energie-Vorrang (Desktop/Gamepad)', () => {
  test('E1, E2: Standard Abwehr vor, Schwellen 0/30/70 E; V und View weiterschalten in allen Modi, nicht in Pause; Klick wählt direkt', async ({ page }) => {
    test.setTimeout(150_000);
    await fakePad(page);
    const errors = await boot(page);
    // Kapazität 200 (Generator), Kampf
    expect(await call(page, 'build', 6, 'generator', 'crystal', { instant: true, free: true })).toBe(true);
    await combatCalm(page);
    // alle Kreise mit Verbrauchern (Nachbesserung 2, L4: sonst rücken die übrigen auf): Kuppel an, wartender Auftrag
    expect(await call(page, 'build', 3, 'pylon', 'crystal', { instant: true, free: true })).toBe(true);
    // wartender automatischer Reparaturauftrag (Gleiter bleibt für den Modus-Test heil)
    await call(page, 'setAutoMaintenance', true);
    await call(page, 'damage', 1, 250);
    await adv(page, 2);
    const s0 = await st(page);
    expect(s0.energy.capacity).toBe(200);
    expect(s0.energy.priority).toBe('defense');
    expect(await floors(page)).toEqual({ defense: 0, shield: 30, maintenance: 70 });
    // V: Abwehr → Schild → Wartung → Abwehr (zu Fuß)
    await tap(page, 'KeyV');
    expect(await prio(page)).toBe('shield');
    expect(await floors(page)).toEqual({ defense: 30, shield: 0, maintenance: 70 });
    expect((await st(page)).hud.toast).toBe('Vorrang: Schild');
    await tap(page, 'KeyV');
    expect(await prio(page)).toBe('maintenance');
    expect(await floors(page)).toEqual({ defense: 30, shield: 70, maintenance: 0 });
    await tap(page, 'KeyV');
    expect(await prio(page)).toBe('defense');
    // Gamepad View (Pad8)
    await padTap(page, 8);
    expect(await prio(page)).toBe('shield');
    // Klick auf ein Symbol (freier Mauszeiger im Test)
    const r = (await call(page, 'hudRects')).prioMaint;
    expect(r.visible).toBe(true);
    await page.mouse.click(r.x + r.w / 2, r.y + r.h / 2);
    await adv(page, 2);
    expect(await prio(page)).toBe('maintenance');
    // im Turm
    await enterTurret(page, 0);
    await tap(page, 'KeyV');
    expect(await prio(page)).toBe('defense');
    await tap(page, 'KeyE');
    await adv(page, 30);
    expect((await st(page)).mode).toBe('foot');
    // in der Bauansicht
    await call(page, 'giveRelic', 'windmill', 'crystal', 1);
    await tap(page, 'KeyB');
    await adv(page, 40);
    expect((await st(page)).buildView.open).toBe(true);
    await tap(page, 'KeyV');
    expect(await prio(page)).toBe('shield');
    await tap(page, 'Escape');
    await adv(page, 40);
    // im Gleiter
    await launch(page);
    await tap(page, 'KeyV');
    expect(await prio(page)).toBe('maintenance');
    await padTap(page, 8);
    expect(await prio(page)).toBe('defense');
    await call(page, 'gliderExit');
    await adv(page, 30);
    // Pause: wirkt nicht
    await tap(page, 'KeyP');
    await adv(page, 2);
    await tap(page, 'KeyV');
    await padTap(page, 8);
    expect(await prio(page)).toBe('defense');
    await page.screenshot({ path: `${SHOTS}/m31-e2-pause.png` });
    expect(errors).toEqual([]);
  });

  test('E10: bemannter Turm, Schild vor, Speicher unter der Abwehr-Schwelle → Notbetrieb mit Grund; Abwehr vor → volle Rate mit Kosten', async ({ page }) => {
    const errors = await boot(page);
    // Kapazität 100: Abwehr-Schwelle bei Schild vor 15 E; Wind 0 → Einnahme nur Grundstrom (Abwehr-Anteil 0,17 E/s < ein Schuss je 1,5 s)
    await call(page, 'setWind', 0);
    await combatCalm(page);
    // eingeschaltete Kuppel: sonst hat Schild keine Verbraucher und die Abwehr rückt auf Rang 1 (Nachbesserung 2, L4)
    await call(page, 'build', 3, 'pylon', 'crystal', { instant: true, free: true });
    await call(page, 'setPriority', 'shield');
    await enterTurret(page, 0);
    await call(page, 'setEnergy', 10);
    await press(page, 'Mouse0');
    await adv(page, 30);
    let s = await st(page);
    log('E10 Schild vor: heat / stored', [s.hud.heat, s.energy.stored.toFixed(2)]);
    expect(s.turret.starved).toBe(true);
    expect(s.hud.heat).toBe('Notbetrieb – Schild hat Vorrang');
    // Speicher bleibt für den Schild (Notbetrieb kostet nichts): Abnahme höchstens die Grundlast der überladenen Kuppel (0,5 s)
    const PY = TUNING.build.buildings.pylon;
    expect(10 - s.energy.stored).toBeLessThanOrEqual(PY.drain * PY.boostDrainMul * 0.5 + 0.05);
    await call(page, 'setPriority', 'defense');
    const e0 = (await st(page)).energy.stored;
    await adv(page, 30);
    s = await st(page);
    log('E10 Abwehr vor: heat / ΔE', [s.hud.heat, (e0 - s.energy.stored).toFixed(2)]);
    expect(s.turret.starved).toBe(false);
    expect(s.hud.heat).not.toMatch(/Notbetrieb/);
    expect(e0 - s.energy.stored).toBeGreaterThan(0.5);
    await release(page, 'Mouse0');
    expect(errors).toEqual([]);
  });

  test('E7, E11: Kuppel bleibt bei leerem Speicher an (Teilversorgung); Ruhe zieht 0 E/s, Vorwarnung fährt in 2 s hoch', async ({ page }) => {
    const errors = await boot(page);
    await call(page, 'setCalmRules', true);
    await call(page, 'build', 3, 'pylon', 'crystal', { instant: true, free: true });
    await call(page, 'setWind', 0);
    await call(page, 'setEnergy', 50);
    await adv(page, 30);
    let s = await st(page);
    expect(s.energy.pylons[0].on).toBe(true);
    expect(s.energy.drain).toBe(0);
    expect(s.energy.pylons[0].absorbEff).toBe(0);
    // Vorwarnung → Hochfahren
    await call(page, 'setMissionPhase', 'warning', 15);
    await call(page, 'pauseMission');
    const n = await advUntil(page, `s.energy.pylons[0].absorbEff >= ${TUNING.build.buildings.pylon.absorb - 1e-6}`, 400);
    log('E11 Hochfahren (s)', (n / 60).toFixed(2));
    expect(Math.abs(n / 60 - TUNING.build.buildings.pylon.spinUp)).toBeLessThanOrEqual(0.1);
    await adv(page, 30);
    expect((await st(page)).energy.drain).toBeCloseTo(1, 3);
    // leerer Speicher: bleibt an, Versorgung ≈ Grundstrom-Anteil
    await call(page, 'setEnergy', 0);
    await advQ(page, 15 * 60);
    s = await st(page);
    log('E7 Kuppel bei 0 E: on / supply / Kreis', [s.energy.pylons[0].on, s.energy.pylons[0].supply.toFixed(3), s.energy.circles.shield.supply.toFixed(3)]);
    expect(s.energy.pylons[0].on).toBe(true);
    expect(s.energy.pylons[0].supply).toBeGreaterThan(0.3);
    expect(s.energy.pylons[0].supply).toBeLessThan(0.7);
    expect(errors).toEqual([]);
  });

  test('E12, E13: Auto-Wartung – im Kampf wartet der Auftrag (Sanduhr), Menü startet sofort; in Ruhe ohne Eingabe; Herz-Erinnerung 1× je Ruhe', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = await boot(page);
    await call(page, 'setAutoMaintenance', true);
    await call(page, 'setEnergy', 100);
    await combatCalm(page);
    await call(page, 'damage', 0, 150);
    await call(page, 'damage', 1, 150);
    await call(page, 'damageHeart', 100);
    await adv(page, 10);
    let s = await st(page);
    expect(s.energy.circles.maintenance.held).toBe(2);
    let so = await call(page, 'sockets');
    expect(so[0].held).toBe(true);
    expect(so[0].repairAuto).toBe(true);
    await expect(page.locator('#prio .pc[data-c="maintenance"]')).toHaveClass(/held/);
    const hp0 = so[0].hp;
    await adv(page, 60);
    expect((await call(page, 'sockets'))[0].hp).toBe(hp0);
    // ausdrücklich (Menü) → läuft sofort
    expect(await call(page, 'repair', 0)).toBe(true);
    await adv(page, 60);
    so = await call(page, 'sockets');
    expect(so[0].hp).toBeGreaterThan(hp0);
    expect(so[0].held).toBe(false);
    expect((await st(page)).energy.circles.maintenance.held).toBe(1);
    // Wellenende → Ruhe: Rest läuft ohne Eingabe, Herzstein nicht, Erinnerung genau einmal
    await call(page, 'resumeMission');
    await finishWave(page);
    const toasts: string[] = [];
    for (let i = 0; i < 40; i++) { await advQ(page, 15); const t = (await st(page)).hud.toast; if (t && !toasts.includes(t)) toasts.push(t); }
    s = await st(page);
    so = await call(page, 'sockets');
    log('E12 Toasts in Ruhe', toasts);
    expect(s.mission.phase).toBe('calm');
    expect(so[1].repairing || so[1].hp === TUNING.build.buildings.turret.hp).toBe(true);
    expect(s.heart.repairing).toBe(false);
    expect(toasts.filter((t) => t.startsWith('Herzstein beschädigt')).length).toBe(1);
    expect(s.hud.priority.heartWrench).toBe(true);
    await advQ(page, 30 * 60);
    expect((await call(page, 'sockets'))[1].hp).toBe(TUNING.build.buildings.turret.hp);
    expect(errors).toEqual([]);
  });

  test('E14: Gleiter im Kampf zerstört → wartet (0 E); Halten E am Steg 0,35 s startet sofort; sonst Nachbau bei Wellenende', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = await boot(page);
    await call(page, 'setAutoMaintenance', true);
    await call(page, 'build', 6, 'generator', 'crystal', { instant: true, free: true });
    await call(page, 'setEnergy', 150);
    await combatCalm(page);
    expect(await call(page, 'gliderDestroy')).toBe(true);
    await adv(page, 60);
    let s = await st(page);
    expect(s.glider.held).toBe(true);
    const left0 = s.glider.rebuildLeft ?? null;
    log('E14 wartend: rebuildLeft', left0);
    // Halten am Steg
    const dock = s.launchPad.dock;
    await call(page, 'teleport', dock.x, s.launchPad.deckY + 2, dock.z);
    await adv(page, 60);
    await press(page, 'KeyE');
    await adv(page, Math.round(TUNING.maintenance.holdTime * 60) - 4);
    expect((await st(page)).glider.held).toBe(true);
    await adv(page, 8);
    await release(page, 'KeyE');
    await adv(page, 30);
    s = await st(page);
    expect(s.glider.ordered).toBe(true);
    expect(s.glider.held).toBe(false);
    // zweiter Fall: Nachbau startet erst bei Wellenende
    await call(page, 'resumeMission');
    await finishWave(page);
    await advUntil(page, "s.glider.state !== 'rebuilding'", 30 * 60, 30);
    await combatCalm(page, 2);
    expect(await call(page, 'gliderDestroy')).toBe(true);
    await adv(page, 120);
    expect((await st(page)).glider.held).toBe(true);
    await call(page, 'resumeMission');
    await finishWave(page);
    await adv(page, 5);
    s = await st(page);
    expect(s.mission.phase).toBe('calm');
    expect(s.glider.held).toBe(false);
    expect(errors).toEqual([]);
  });

  test('E15, E17: Drosselung – Toast und Klang je Kreis 1×, Hinweis „[T] Zeitlupe · [V] Vorrang“ einmal je Mission (4 s)', async ({ page }) => {
    const errors = await boot(page);
    await call(page, 'build', 6, 'generator', 'crystal', { instant: true, free: true });
    await call(page, 'setWind', 0);
    await combatCalm(page);
    // Wartungsbedarf: beschädigter Turm, ausdrücklich repariert; Speicher knapp über der Wartungs-Schwelle (70 E)
    await call(page, 'damage', 0, 250);
    await call(page, 'repair', 0);
    await call(page, 'build', 3, 'pylon', 'crystal', { instant: true, free: true });
    await call(page, 'setEnergy', 72);
    const toasts: string[] = [];
    let hint = '', hintFrames = 0;
    // der Hinweis zählt ab dem tatsächlichen Anzeigen (nach dem Drossel-Toast, Nachbesserung 2 F4) – daher bis 12 s
    for (let i = 0; i < 12 * 60; i += 2) {
      await adv(page, 2);
      const s = await st(page);
      if (s.hud.toast && !toasts.includes(s.hud.toast)) toasts.push(s.hud.toast);
      if (s.hud.priority.hint) { hint = s.hud.priority.hint; hintFrames += 2; }
      if (i > 60 && !s.hud.priority.hint && hint) break;
    }
    const s = await st(page);
    log('E15/E17 Toasts / Hinweis / Frames', [toasts, hint, hintFrames]);
    expect(s.energy.circles.maintenance.throttled).toBe(true);
    expect(toasts.filter((t) => t.startsWith('Wartung gedrosselt')).length).toBe(1);
    expect(hint).toBe('[T] Zeitlupe · [V] Vorrang wechseln');
    expect(Math.abs(hintFrames / 60 - PR.hintTime)).toBeLessThan(0.2);
    await expect(page.locator('#prio .pc[data-c="maintenance"]')).toHaveClass(/throttled/);
    // Erholung und erneute Drosselung: kein zweiter Hinweis, kein zweiter Toast in derselben Welle
    await call(page, 'setEnergy', 100);
    await adv(page, 10);
    await call(page, 'setEnergy', 70.5);
    let again = false, prev = (await st(page)).hud.toast;
    for (let i = 0; i < 120; i++) {
      await adv(page, 1);
      const q = await st(page);
      if (q.hud.priority.hint) again = true;
      if (q.hud.toast !== prev && q.hud.toast.startsWith('Wartung gedrosselt')) again = true;
      prev = q.hud.toast;
    }
    expect((await st(page)).energy.circles.maintenance.throttled).toBe(true);
    expect(again).toBe(false);
    expect(errors).toEqual([]);
  });

  test('E16, E18: Rang-1-Prognose „Speicher leer in 0:10“; Zeitlupe klappt die Weiche auf, Umschalten kostet keine Reserve', async ({ page }) => {
    const errors = await boot(page);
    await call(page, 'setWind', 0);
    await combatCalm(page);
    await call(page, 'build', 3, 'pylon', 'crystal', { instant: true, free: true });
    await call(page, 'build', 6, 'pylon', 'crystal', { instant: true, free: true });
    await call(page, 'setPriority', 'shield');
    await call(page, 'setEnergy', 30);
    // Bilanz −1,5 E/s: Prognose erscheint ≥ 9 s vor leer
    let warnAt = -1, emptyAt = -1, eta = '';
    for (let i = 0; i < 40 * 60 && emptyAt < 0; i += 6) {
      await advQ(page, 6);
      const s = await st(page);
      if (warnAt < 0 && s.hud.priority.eta) { warnAt = i; eta = s.hud.priority.eta; }
      if (s.energy.free < 0.01) emptyAt = i;
    }
    log('E16 Prognose / Vorlauf (s)', [eta, ((emptyAt - warnAt) / 60).toFixed(2)]);
    expect(eta).toMatch(/^Speicher leer in 0:(10|09)$/);
    expect((emptyAt - warnAt) / 60).toBeGreaterThanOrEqual(9);
    // Zeitlupe: aufgeklappt, Prognose-Texte je Kreis
    await call(page, 'setEnergy', 25);
    await call(page, 'setReserve', 8);
    await tap(page, 'KeyT');
    await adv(page, 20);
    let s = await st(page);
    expect(s.hud.slowmo).toBe(true);
    expect(s.hud.priority.expanded).toBe(true);
    const txt = await page.locator('#prio').innerText();
    log('E18 aufgeklappt', txt.replace(/\s+/g, ' '));
    expect(txt).toMatch(/Abwehr: (kein Bedarf|\d+ %)/);
    // Stufe 2 mit gemessener Prognose → „drosselt in“; sonst Stufe 1/Textform „wird knapp“ (Nachbesserung 2, F1/F7)
    expect(txt).toMatch(/Schild( drosselt in 0:\d\d|: \d+ %|: wird knapp)/);
    expect(txt).toMatch(/Wartung: (kein Bedarf|\d+ %)/);
    await page.screenshot({ path: `${SHOTS}/m31-e18-zeitlupe.png` });
    // Reserve-Verbrauch mit und ohne Umschalten gleich
    const r0 = (await st(page)).reserve.value;
    await adv(page, 30);
    const r1 = (await st(page)).reserve.value;
    for (let i = 0; i < 3; i++) { await press(page, 'KeyV'); await adv(page, 5); await release(page, 'KeyV'); await adv(page, 5); }
    const r2 = (await st(page)).reserve.value;
    log('E18 Reserve ohne/mit Umschalten (30 Frames)', [(r0 - r1).toFixed(4), (r1 - r2).toFixed(4)]);
    expect(Math.abs((r0 - r1) - (r1 - r2))).toBeLessThan(1e-3);
    await tap(page, 'KeyT');
    await adv(page, 30);
    s = await st(page);
    expect(s.hud.priority.expanded).toBe(false);
    expect(errors).toEqual([]);
  });

  test('E19 (Desktop): Kerben an den Schwellen (± 2 px), wandern beim Umschalten; Weiche an der Energieleiste', async ({ page }) => {
    const errors = await boot(page);
    await call(page, 'build', 6, 'generator', 'crystal', { instant: true, free: true });
    await combatCalm(page);
    // Kerben nur für Kreise mit Verbrauchern (Nachbesserung 2, L4): Kuppel an, wartender Gleiter-Nachbau (kein Gleiterflug im Test)
    await call(page, 'build', 3, 'pylon', 'crystal', { instant: true, free: true });
    expect(await call(page, 'gliderDestroy')).toBe(true); // Nachbau wartet: Auftrag des Kreises Wartung
    await adv(page, 30);
    const check = async (want: Record<string, number>) => {
      // CSS-Übergang der Kerben läuft in Echtzeit – auf langsamen CI-Runnern warten, bis die Kerben stehen
      await expect.poll(async () => {
        const q = (await st(page)).hud.priority;
        const g: Record<string, number> = {};
        for (const n of q.notches) g[n.circle] = n.x;
        return Object.entries(want).every(([c, f]) => g[c] !== undefined && Math.abs(g[c] - (q.bar.x + q.bar.w * f)) <= 2);
      }, { timeout: 5000 }).toBe(true);
      const p = (await st(page)).hud.priority;
      const got: Record<string, number> = {};
      for (const n of p.notches) got[n.circle] = n.x;
      for (const [c, f] of Object.entries(want)) expect(Math.abs(got[c] - (p.bar.x + p.bar.w * f)), `Kerbe ${c}`).toBeLessThanOrEqual(2);
      expect(Object.keys(got).sort()).toEqual(Object.keys(want).sort());
      return got;
    };
    const a = await check({ shield: PR.floors[1], maintenance: PR.floors[2] });
    await tap(page, 'KeyV');
    await adv(page, Math.ceil(PR.notchMoveTime * 60) + 4);
    const b = await check({ defense: PR.floors[1], maintenance: PR.floors[2] });
    log('E19 Kerben vorher / nachher', [a, b]);
    // L4: Kuppel aus → Schild ohne Verbraucher, keine Kerbe; Wartung rückt auf Rang 2 (15 %)
    await call(page, 'togglePylon', 3);
    await adv(page, Math.ceil(PR.notchMoveTime * 60) + 4);
    await page.waitForTimeout(PR.notchMoveTime * 1000 + 150); // CSS-Übergang läuft in Echtzeit
    await check({ maintenance: PR.floors[1] });
    expect((await st(page)).energy.circles.shield.active).toBe(false);
    await call(page, 'togglePylon', 3);
    await adv(page, Math.ceil(PR.notchMoveTime * 60) + 4);
    const rr = await call(page, 'hudRects');
    for (const k of ['prioDefense', 'prioShield', 'prioMaint']) { expect(rr[k].visible).toBe(true); expect(rr[k].w).toBeGreaterThanOrEqual(26); }
    await page.screenshot({ path: `${SHOTS}/m31-e19-desktop.png` });
    expect(errors).toEqual([]);
  });

  test('E20: Vorrang und wartender Gleiter im Speicherstand; ungültig → Abwehr', async ({ page }) => {
    const errors = await boot(page);
    await call(page, 'setPriority', 'maintenance');
    expect(await call(page, 'save')).toBe(true);
    await reload(page, '?test&webgl');
    expect(await call(page, 'load')).not.toBe('none');
    expect(await prio(page)).toBe('maintenance');
    await page.evaluate(() => {
      const k = Object.keys(localStorage).find((q) => q.startsWith('driftholm.save'))!;
      const d = JSON.parse(localStorage.getItem(k)!);
      d.priority = 'quatsch';
      localStorage.setItem(k, JSON.stringify(d));
    });
    await reload(page, '?test&webgl');
    await call(page, 'load');
    expect(await prio(page)).toBe('defense');
    expect(errors).toEqual([]);
  });

  // M6 Stufe 1: der Schalter „Gleiter-Nicken“ ist aus der Pause ins Einstellungen-Menü (Steuerung) gewandert,
  // gespeichert wird in den Einstellungen (alter Schlüssel nur noch Migration) – Ablauf sonst unverändert
  test('E21: Gleiter-Nicken standardmäßig invertiert, Schalter (Pause → Einstellungen) bleibt nach Neuladen, gespeichertes „0“ wird respektiert', async ({ page }) => {
    const errors = await boot(page);
    await page.evaluate(() => { localStorage.removeItem('driftholm.opt.invertPitch'); localStorage.removeItem('driftholm.settings'); });
    await reload(page, '?test&webgl');
    expect((await st(page)).glider.invertPitch).toBe(true);
    await call(page, 'settingsOpen', 'controls');
    const sw = page.locator('#settings .st-row[data-id="controls.gliderInvert"] .st-choice');
    await expect(sw).toHaveText('Flugzeug (hoch = runter)');
    await sw.click();
    expect((await st(page)).glider.invertPitch).toBe(false);
    await expect(sw).toHaveText('Direkt (hoch = hoch)');
    await adv(page, 40);
    await reload(page, '?test&webgl');
    expect((await st(page)).glider.invertPitch).toBe(false);
    // Nickrichtung im Flug: Stick hoch → Nase runter
    await call(page, 'setSetting', 'controls.gliderInvert', true);
    await adv(page, 40);
    await reload(page, '?test&webgl');
    await launch(page);
    await call(page, 'gliderAutoLevel', false);
    await call(page, 'gliderPose', { y: 60, pitch: 0, bank: 0, speed: 20 });
    const p0 = (await st(page)).glider.pitchDeg;
    await call(page, 'gliderInput', { steerY: 1 });
    await adv(page, 15);
    const p1 = (await st(page)).glider.pitchDeg;
    log('E21 Nicken bei steerY=1 (°)', [p0.toFixed(1), p1.toFixed(1)]);
    expect(p1).toBeLessThan(p0 - 5);
    expect(errors).toEqual([]);
  });
});

test.describe('M3.1 Nachbesserung', () => {
  test('Finding 2: Kuppel im Ruhebetrieb zeigt kein „kein Strom“ (setCalmRules); nach dem Hochfahren mit Versorgung auch nicht', async ({ page }) => {
    const errors = await boot(page);
    await call(page, 'setCalmRules', true);
    await call(page, 'build', 3, 'pylon', 'crystal', { instant: true, free: true });
    await call(page, 'setEnergy', 50);
    await adv(page, 30);
    let so = (await call(page, 'sockets'))[3];
    log('F2 Ruhe: spin / powered / noPower', [so.spin, so.powered, so.label.noPower]);
    expect((await st(page)).mission.phase).toBe('calm');
    expect(so.on).toBe(true);
    expect(so.spin).toBe(0);
    expect(so.label.noPower).toBe(false);
    await call(page, 'setMissionPhase', 'warning', 15);
    await call(page, 'pauseMission');
    await adv(page, 150);
    so = (await call(page, 'sockets'))[3];
    expect(so.spin).toBe(1);
    expect(so.label.noPower).toBe(false);
    // zurück in Ruhe: wieder Ruhebetrieb, wieder kein Hinweis
    await call(page, 'setMissionPhase', 'calm', 60);
    await adv(page, 10);
    so = (await call(page, 'sockets'))[3];
    expect(so.spin).toBe(0);
    expect(so.label.noPower).toBe(false);
    expect(errors).toEqual([]);
  });

  test('Finding 3: Erst-Hinweis „hoch = Nase runter“ beim ersten Gleiterstart, je Gerät nur einmal', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await boot(page);
    await page.evaluate(() => localStorage.removeItem('driftholm.hint.gliderPitch'));
    expect(await call(page, 'gliderBoard')).toBe(true);
    await adv(page, 1);
    const t0 = (await st(page)).hud.toast as string;
    log('F3 Hinweis', t0);
    expect(t0).toBe('Maus hoch = Nase runter · umstellbar im Pausemenü');
    // ≈ 4 s sichtbar (Echtzeit)
    const n = await advUntil(page, "!s.hud.toast.includes('Nase runter')", 600);
    expect(Math.abs(n / 60 - TUNING.glider.pitchHintTime)).toBeLessThan(0.2);
    await reload(page, '?test&webgl');
    expect(await call(page, 'gliderBoard')).toBe(true);
    const seen: string[] = [];
    for (let i = 0; i < 300; i += 10) { await adv(page, 10); seen.push((await st(page)).hud.toast); }
    expect(seen.some((t) => t.includes('Nase'))).toBe(false);
    expect(errors).toEqual([]);
  });

  test('Finding 4 + Lead C: mehrere Schritte je Bild – „Wartung läuft“ und „Energie war knapp“ gehen am Wellenende nicht verloren', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = await boot(page);
    await call(page, 'setAutoMaintenance', true);
    await call(page, 'build', 3, 'pylon', 'crystal', { instant: true, free: true });
    await call(page, 'setWind', 0);
    await call(page, 'setEnergy', 100);
    await combatCalm(page);
    await call(page, 'damage', 0, 150);
    // leerer Speicher im Kampf: Kreis Schild (Rang 2) gedrosselt
    await call(page, 'setEnergy', 0);
    await adv(page, 30);
    expect((await st(page)).energy.circles.shield.active).toBe(true);
    await call(page, 'resumeMission');
    // grobe Bilder (3 feste Schritte je Bild): Wellenende und Ruhebeginn fallen oft in dasselbe Bild
    const toasts: string[] = [];
    for (let i = 0; i < 400; i++) {
      if ((await st(page)).mission.phase === 'attack') await call(page, 'killAllEnemies');
      await adv(page, 1, 0.05);
      const t = (await st(page)).hud.toast as string;
      if (t && !toasts.includes(t)) toasts.push(t);
      if (toasts.some((x) => x.startsWith('Energie war knapp')) && toasts.some((x) => x.startsWith('Wartung läuft'))) break;
    }
    log('F4/C Toasts am Wellenende', toasts);
    const i0 = toasts.findIndex((t) => t.startsWith('Welle 1 überstanden'));
    expect(i0).toBeGreaterThanOrEqual(0);
    expect(toasts[i0 + 1]).toMatch(/^Belohnung/);
    // wartende Kampf-Hinweise (Drosselung, Zeitlupe) veralten mit dem Wellenende
    expect(toasts.slice(i0).some((t) => t.includes('gedrosselt') || t.includes('Zeitlupe'))).toBe(false);
    expect(toasts.filter((t) => t.startsWith('Wartung läuft')).length).toBe(1);
    expect(toasts.filter((t) => t === 'Energie war knapp – mehr Erzeuger bauen').length).toBe(1);
    // nur einmal je Ruhephase
    let prev = (await st(page)).hud.toast as string, again = 0;
    for (let i = 0; i < 40; i++) {
      await advQ(page, 15);
      const t = (await st(page)).hud.toast as string;
      if (t !== prev && t.startsWith('Energie war knapp')) again++;
      prev = t;
    }
    expect(again).toBe(0);
    expect(errors).toEqual([]);
  });
});

/** Bedienelemente, die die Touch-Weiche nicht überlappen darf */
const OTHERS = ['.tbtn', '.time-switch', '#belt', '#heart-medal', '#energy', '#wave-line', '#glider-hud', '#time-display', '#view-info', '#score-box'];
async function prioRects(page: Page) {
  return page.evaluate((others) => {
    const vis = (el: Element) => {
      for (let p: Element | null = el; p; p = p.parentElement) {
        const c = getComputedStyle(p as HTMLElement);
        if (c.display === 'none' || c.visibility === 'hidden' || Number(c.opacity) < 0.05) return false;
      }
      return true;
    };
    const box = (el: Element) => { const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
    const btns = [...document.querySelectorAll('#prio .pc')].filter(vis).map((el) => ({ c: (el as HTMLElement).dataset.c, ...box(el) }));
    const prio = document.getElementById('prio')!;
    const pb = box(prio);
    const over: string[] = [];
    for (const sel of others) document.querySelectorAll(sel).forEach((el) => {
      if (!vis(el) || el.contains(prio) || prio.contains(el)) return;
      const b = box(el);
      if (b.w < 1 || b.h < 1) return;
      for (const q of [pb, ...btns]) {
        const ox = Math.min(q.x + q.w, b.x + b.w) - Math.max(q.x, b.x), oy = Math.min(q.y + q.h, b.y + b.h) - Math.max(q.y, b.y);
        if (ox > 0.5 && oy > 0.5) { over.push(`${sel}${(el as HTMLElement).className ? '.' + (el as HTMLElement).className : ''} (${ox.toFixed(0)}×${oy.toFixed(0)})`); break; }
      }
    });
    return { btns, prio: pb, over, W: innerWidth, H: innerHeight, opacity: getComputedStyle(prio).opacity };
  }, OTHERS);
}

test.describe('M3.1 Nachbesserung 2', () => {
  test('F5: Gleiter-Hinweis sofort beim Einsteigen (verdrängter Toast kommt danach), Gerät-Schlüssel erst beim Anzeigen, beim Aussteigen weg', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await boot(page);
    await page.evaluate(() => localStorage.removeItem('driftholm.hint.gliderPitch'));
    // sichtbarer Toast vor dem Einsteigen
    await call(page, 'build', 3, 'pylon', 'crystal', { instant: true, free: true });
    await adv(page, 1);
    expect((await st(page)).hud.toast).toBe('Bau fertig: Schildpylon');
    expect(await page.evaluate(() => localStorage.getItem('driftholm.hint.gliderPitch'))).toBeNull();
    expect(await call(page, 'gliderBoard')).toBe(true);
    await adv(page, 1);
    expect((await st(page)).hud.toast).toBe('Maus hoch = Nase runter · umstellbar im Pausemenü');
    expect(await page.evaluate(() => localStorage.getItem('driftholm.hint.gliderPitch'))).toBe('1');
    // aussteigen, solange der Hinweis noch steht: Hinweis verschwindet, der verdrängte Toast kommt danach
    await advUntil(page, "s.glider.state === 'flying'", 400);
    await call(page, 'gliderExit');
    const seen: string[] = [];
    for (let i = 0; i < 20; i++) { await adv(page, 6); const t = (await st(page)).hud.toast; if (t && !seen.includes(t)) seen.push(t); }
    log('F5 nach dem Aussteigen', seen);
    expect(seen.some((t) => t.includes('Nase'))).toBe(false);
    expect(seen).toContain('Bau fertig: Schildpylon');
    expect(errors).toEqual([]);
  });

  test('F6: Vorwarnungs-Toast „Räuber im Anflug · Vorrang“ steht vor anderen wartenden Toasts', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await boot(page);
    await call(page, 'setAutoMaintenance', true);
    await call(page, 'build', 3, 'pylon', 'crystal', { instant: true, free: true });
    await adv(page, 1);
    // Herz-Erinnerung reiht sich hinter den sichtbaren Toast
    await call(page, 'setHeartHp', TUNING.heart.hp - 100);
    await adv(page, 2);
    await call(page, 'setPriority', 'maintenance');
    await call(page, 'startWave', 1);
    const seen: string[] = [];
    for (let i = 0; i < 80; i++) { await adv(page, 6); const t = (await st(page)).hud.toast; if (t && !seen.includes(t)) seen.push(t); }
    log('F6 Reihenfolge', seen);
    const iWarn = seen.indexOf('Räuber im Anflug · Vorrang: Wartung [V]');
    const iHeart = seen.findIndex((t) => t.startsWith('Herzstein beschädigt'));
    expect(iWarn).toBeGreaterThanOrEqual(0);
    expect(iHeart).toBeGreaterThan(iWarn);
    expect(errors).toEqual([]);
  });

  test('L4: Schild vor ohne Kuppel – Abwehr Rang 1 (Schwelle 0, keine Kerben), Liste nach Rang mit Schild „kein Bedarf“', async ({ page }) => {
    const errors = await boot(page);
    await call(page, 'build', 6, 'generator', 'crystal', { instant: true, free: true });
    await combatCalm(page);
    await call(page, 'setPriority', 'shield');
    await call(page, 'setEnergy', 16);
    await adv(page, 10);
    const s = await st(page);
    expect(s.energy.circles.shield.users).toBe(false);
    expect(s.energy.circles.defense.rank).toBe(1);
    expect(s.energy.circles.defense.floor).toBe(0);
    expect(s.hud.priority.notches.length).toBe(0);
    // Zeitlupe: Liste nach Rang (Abwehr oben), Schild „kein Bedarf“
    await call(page, 'setReserve', 8);
    await tap(page, 'KeyT');
    await adv(page, 20);
    const txt = (await page.locator('#prio').innerText()).replace(/\s+/g, ' ');
    log('L4 Liste', txt);
    expect(txt).toMatch(/Schild: kein Bedarf/);
    const order = await page.evaluate(() => [...document.querySelectorAll('#prio .pl')].sort((a, b) => a.getBoundingClientRect().y - b.getBoundingClientRect().y).map((el) => (el as HTMLElement).innerText.split(/[: ]/)[0]));
    expect(order[0]).toBe('Abwehr');
    expect(errors).toEqual([]);
  });
});

test.describe('M3.1 Touch-Weiche', () => {
  test.use(phone);
  for (const vp of [null, { width: 640, height: 360 }, { width: 844, height: 390 }] as const) {
    const label = vp ? `${vp.width}x${vp.height}` : 'pixel7';
    test(`E19/E2 Touch ${label}: Tippziele ≥ 40 px, keine Überlappung (zu Fuß, Angriff mit Markern, Turm, Gleiter, Bauansicht), Tipp wählt direkt`, async ({ page }) => {
      test.setTimeout(180_000);
      if (vp) await page.setViewportSize(vp);
      const errors = await boot(page);
      await expect(page.locator('#touch')).toHaveClass(/active/);
      const scenes: Record<string, unknown> = {};
      const check = async (scene: string) => {
        const m = await prioRects(page);
        const s: S = await st(page);
        // Randmarker: Abstand zur Weiche
        const bad: string[] = [];
        for (const mk of s.hud.markers) for (const b of m.btns) {
          const dx = Math.max(b.x - mk.x, 0, mk.x - (b.x + b.w)), dy = Math.max(b.y - mk.y, 0, mk.y - (b.y + b.h));
          if (Math.hypot(dx, dy) < TUNING.combat.markerTouchClear - 1) bad.push(`${mk.kind}@${mk.x.toFixed(0)},${mk.y.toFixed(0)}`);
        }
        scenes[scene] = { btns: m.btns.map((b) => `${b.c} ${b.x.toFixed(0)},${b.y.toFixed(0)} ${b.w.toFixed(0)}×${b.h.toFixed(0)}`), over: m.over, markers: s.hud.markers.length, bad, opacity: m.opacity };
        log(`E19 ${label} ${scene}`, scenes[scene]);
        await page.screenshot({ path: `${SHOTS}/m31-touch-${label}-${scene}.png` });
        expect(m.btns.length, `${scene}: Weiche sichtbar`).toBe(3);
        for (const b of m.btns) {
          expect(b.w, `${scene}: Tippziel ${b.c}`).toBeGreaterThanOrEqual(PR.touchTargetPx - 0.5);
          expect(b.h, `${scene}: Tippziel ${b.c}`).toBeGreaterThanOrEqual(PR.touchTargetPx - 0.5);
          expect(b.x).toBeGreaterThanOrEqual(0);
          expect(b.y + b.h).toBeLessThanOrEqual(m.H);
        }
        expect(m.over, `${scene}: Überlappungen`).toEqual([]);
        expect(bad, `${scene}: Randmarker zu nah`).toEqual([]);
        // oben links, über der Stick-Zone (obere Bildhälfte)
        expect(m.prio.y + m.prio.h).toBeLessThan(m.H * 0.5);
      };
      await call(page, 'teleport', 0, 6, 6);
      await adv(page, 60);
      await check('fuss');
      // Tipp wählt direkt, startet keinen Stick, bewegt die Figur nicht
      const before = (await st(page)).player;
      const b = (await page.locator('#prio .pc[data-c="shield"]').boundingBox())!;
      await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
      await adv(page, 20);
      let s = await st(page);
      expect(s.energy.priority).toBe('shield');
      expect(Math.hypot(s.player.x - before.x, s.player.z - before.z)).toBeLessThan(0.05);
      expect(await page.locator('.stick-base.visible').count()).toBe(0);
      const m = (await page.locator('#prio .pc[data-c="maintenance"]').boundingBox())!;
      await page.touchscreen.tap(m.x + m.width / 2, m.y + m.height / 2);
      await adv(page, 5);
      expect((await st(page)).energy.priority).toBe('maintenance');
      await call(page, 'setPriority', 'defense');
      // Angriff mit Gegnern rundum (Randmarker)
      await call(page, 'startWave', 4, { skipWarning: true });
      await call(page, 'setEnemyAI', false);
      await adv(page, 2);
      const c = (await st(page)).camera.position;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.2;
        await call(page, 'spawnEnemy', i % 3 ? 'swarmer' : 'bomber', { x: c.x + Math.cos(a) * 70, y: c.y + ((i % 3) - 1) * 25, z: c.z + Math.sin(a) * 70 });
      }
      await adv(page, 40);
      await check('angriff');
      await enterTurret(page, 0);
      await adv(page, 10);
      await check('turm');
      s = await st(page);
      // Turm: gedämpft (80 %), nach Berührung voll
      const dim = await prioRects(page);
      expect(Number(dim.opacity)).toBeCloseTo(PR.touchDimOpacity, 1);
      await tap(page, 'KeyE');
      await adv(page, 30);
      await call(page, 'killAllEnemies');
      await call(page, 'pauseMission');
      await launch(page);
      await adv(page, 30);
      await check('gleiter');
      await call(page, 'gliderExit');
      await adv(page, 60);
      await call(page, 'giveRelic', 'windmill', 'crystal', 1);
      await page.locator('#belt .slot').first().tap();
      await adv(page, 40);
      expect((await st(page)).buildView.open).toBe(true);
      await check('bauansicht');
      expect(errors).toEqual([]);
    });
  }
});
