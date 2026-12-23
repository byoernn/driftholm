/**
 * M5 – Reisen, Etappe 1: E2E-Abnahmetests T1–T3 (docs/specs/M5-reisen.md, Abschnitt 18.3) über die Debug-API.
 * Läuft mit `/?test&webgl`, Zeit deterministisch per advance(frames, dt). Lange Simulationen sind auf CI übersprungen.
 */
import { test, expect, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { SHOTS, type S, boot, st, adv, advQ, call, advUntil, log, tap, finishWave } from './m3-qa-helpers';

const CI = !!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI;

/** Mission 1 gewinnen (Welle 5 ohne Vorwarnung, alle besiegen) – Sieg-Tafel offen */
async function winM1(page: Page) {
  await call(page, 'startWave', 5, { skipWarning: true });
  await adv(page, 2);
  await finishWave(page);
  await adv(page, 2);
  expect((await st(page)).mission.phase).toBe('won');
}
/** Figur neben den Herzstein stellen */
async function nearHeart(page: Page) {
  await call(page, 'teleport', 0, 4, 2.9);
  await adv(page, 90);
}
/** Karte nachzeichnen lassen (Infofeld wird alle 0,2 s Echtzeit aufgefrischt) */
const mapTick = (page: Page) => adv(page, 15);

test.describe('M5 Reisen – Etappe 1 (Desktop/Gamepad)', () => {
  test('T1: Karte in M1-Ruhe gesperrt, Sieg → „Zur Himmelskarte“, Wahl per Tastatur/Gamepad/Klick, Infofeld, Sperren, Ablegen (R1–R7)', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await boot(page);
    let s = await st(page);
    // R1: frischer Stand
    expect(s.voyage).toMatchObject({ seed: 1, node: 'A', visited: ['A'], legsDone: [], trip: null, drive: 'cruise' });
    // M7: der Plan enthält auch die Sturm-Teilstücke (dort zusätzlich „Sturmgut“ cargo); Wolkenmeer wie M5
    // M9 3.3: und die Glut-Teilstücke (Blatt „ember“, dort statt cargo der Steigfund „updraft“)
    const sheetOf = (id: string) => TUNING.travel.legs.find((l) => l.id === id)?.sheet ?? 'cloud';
    const extra = (id: string) => (sheetOf(id) === 'storm' ? ['cargo'] : sheetOf(id) === 'ember' ? ['updraft'] : []);
    expect(Object.entries(s.voyage.plan).every(([id, e]: [string, S]) => [...['wreck', 'trader', 'ambush', 'calm'], ...extra(id)].includes(e.kind) && e.at >= 0.35 && e.at <= 0.65)).toBe(true);
    expect(s.voyage.plan).toEqual(await call(page, 'voyagePlan', 1));
    expect(s.voyage.anchor).toMatchObject({ node: 'A', colliders: true, present: true });
    const nb = await call(page, 'neighborIsland');
    expect(s.voyage.anchor.x).toBe(nb.x);
    expect(s.voyage.anchor.z).toBe(nb.z);
    expect(nb.edgeGap).toBeCloseTo(12, 6);
    // Herzstein-Menü: repair, workbench, map, close – „Himmelskarte“ öffnet die Karte (S, S, Enter)
    await nearHeart(page);
    await tap(page, 'KeyE');
    s = await st(page);
    expect(s.buildingMenu.rows).toEqual(['repair', 'workbench', 'map', 'close']);
    await tap(page, 'KeyS');
    await tap(page, 'KeyS');
    await tap(page, 'Enter');
    await mapTick(page);
    s = await st(page);
    expect(s.map.open).toBe(true);
    expect(s.hud.map).toBe(true);
    expect(s.buildingMenu.open ?? false).toBe(false);
    expect(s.map.selected).toBe('B');
    expect(s.map.confirm).toMatchObject({ enabled: false, reason: 'Erst die Mission abschließen', label: 'Ablegen' });
    await expect(page.locator('#skymap .sm-go')).toHaveClass(/off/);
    await expect(page.locator('#skymap .sm-warn')).toHaveText('Erst die Mission abschließen');
    // R7: Simulation läuft weiter, HUD-Gürtel ausgeblendet, Zeitschalter wirkt (G = schnell)
    const t0 = s.time;
    await adv(page, 60);
    s = await st(page);
    expect(s.time - t0).toBeGreaterThan(0.9);
    await expect(page.locator('#belt')).toBeHidden();
    await tap(page, 'KeyG');
    expect((await st(page)).timeScale.step).toBe('fast');
    await tap(page, 'KeyG');
    expect((await st(page)).timeScale.step).toBe('normal');
    // Esc schließt (R4)
    await tap(page, 'Escape');
    s = await st(page);
    expect(s.map.open).toBe(false);
    expect(s.hud.map).toBe(false);
    await expect(page.locator('#belt')).toBeVisible();

    // R2: Sieg M1 → Tafel mit drei Knöpfen, „Zur Himmelskarte“ vorausgewählt, Enter öffnet die Karte
    await winM1(page);
    s = await st(page);
    expect(s.hud.overlay).toBe('victory');
    expect(s.hud.panelButtons).toEqual(['Zur Himmelskarte', 'Weiter bauen', 'Mission neu beginnen']);
    expect(s.hud.panelSel).toBe(0);
    await tap(page, 'Enter');
    await mapTick(page);
    s = await st(page);
    expect(s.hud.overlay).toBe('none');
    expect(s.map.open).toBe(true);
    expect(s.map.reachable).toEqual(['B', 'C']);
    // M7: F liegt auf Blatt 2 – auf dem Wolkenmeer zeigt der Randknoten F das Schloss, bis Mission 3 gewonnen ist
    await expect(page.locator('#skymap .sm-edge[data-edge="F"][data-sheet="cloud"]')).toHaveClass(/locked/);
    await expect(page.locator('#skymap .sm-edge[data-edge="F"][data-sheet="cloud"]')).toBeVisible();
    // R4: Tastatur A/D, Gamepad-Steuerkreuz, Klick und mapTap ergeben dieselbe Wahl
    expect(s.map.selected).toBe('B');
    await tap(page, 'KeyD');
    expect((await st(page)).map.selected).toBe('C');
    await tap(page, 'KeyA');
    expect((await st(page)).map.selected).toBe('B');
    await tap(page, 'Pad15');
    expect((await st(page)).map.selected).toBe('C');
    await tap(page, 'Pad14');
    expect((await st(page)).map.selected).toBe('B');
    const cC = await call(page, 'mapNodeCenter', 'C');
    await page.mouse.click(cC.x, cC.y);
    await adv(page, 2);
    expect((await st(page)).map.selected).toBe('C');
    // nicht erreichbarer Wegpunkt: Karte ohne Knopf
    expect(await call(page, 'mapTap', 'D')).toBe(true);
    await mapTick(page);
    s = await st(page);
    expect(s.map.selected).toBe('D');
    expect(s.map.info).toMatchObject({ lines: ['Nicht direkt erreichbar'], button: '' });
    await expect(page.locator('#skymap .sm-go')).toBeHidden();
    // R3: Infofeld A→B
    await call(page, 'mapTap', 'B');
    await call(page, 'setEnergy', 300);
    await mapTick(page);
    s = await st(page);
    log('T1 Infofeld A→B', s.map.info);
    expect(s.map.info.title).toBe('Lichtbank');
    expect(s.map.info.sub).toBe('Rast · 1 Relikt');
    expect(s.map.info.lines[0]).toBe('640 m · ≈ 1:20 · ≈ 80 E');
    expect(s.map.info.lines).toContain('Wolkenbank: ruhige Luft, Treibgut gesichtet');
    expect(Math.abs(s.map.estimate.time - 80)).toBeLessThanOrEqual(5);
    expect(Math.abs(s.map.estimate.cost - 80)).toBeLessThanOrEqual(5);
    expect(s.map.confirm).toMatchObject({ enabled: true, reason: '' });
    await page.screenshot({ path: `${SHOTS}/m5-karte-desktop.png` });
    // Speicher 0 → Bernstein-Hinweis mit Abdeckung und Grundfahrt-Zeit, Knopf bleibt aktiv
    await call(page, 'setEnergy', 0);
    await mapTick(page);
    s = await st(page);
    expect(s.map.info.warn).toMatch(/^Speicher reicht für ≈ \d+ % – danach Grundfahrt \(langsamer, ≈ \d:\d\d\)$/);
    expect(s.map.confirm.enabled).toBe(true);
    // R5: Figur auf Mooszahn → grau mit Grund; zurück → aktiv
    await call(page, 'teleport', nb.x, nb.groundY + 2, nb.z);
    await adv(page, 30);
    await mapTick(page);
    s = await st(page);
    expect(s.map.confirm).toMatchObject({ enabled: false, reason: 'Erst auf die eigene Insel zurück' });
    await call(page, 'teleport', 0, 4, 5);
    await adv(page, 30);
    await mapTick(page);
    expect((await st(page)).map.confirm.enabled).toBe(true);
    // Ablegen mit Enter (zwei Schritte ab offener Karte: wählen, Ablegen)
    await call(page, 'setEnergy', 300);
    await tap(page, 'Enter');
    s = await st(page);
    expect(s.map.open).toBe(false);
    expect(s.voyage.trip).toMatchObject({ leg: 'A-B', from: 'A', to: 'B', status: 'undocking' });
    expect(s.hud.toast).toBe('Ablegen – Kurs Lichtbank');
    // unterwegs: Herzstein-Zeile „Fahrt: Lichtbank · n %“, Karte nur ansehen
    await call(page, 'advanceTrip', 320);
    await adv(page, 2);
    await nearHeart(page);
    await tap(page, 'KeyE');
    s = await st(page);
    expect(s.buildingMenu.rows).toEqual(['repair', 'workbench', 'map', 'close']);
    expect(s.hud.waveText).toMatch(/^Fahrt: Lichtbank · \d+ %$/);
    await tap(page, 'Escape');
    expect(await call(page, 'mapOpen')).toBe(true);
    await mapTick(page);
    s = await st(page);
    expect(s.map.selected).toBe('B');
    expect(s.map.confirm).toMatchObject({ enabled: false, reason: 'Unterwegs', label: 'Ablegen' });
    expect(s.map.info.lines[0]).toMatch(/^Fahrt · \d+ %$/);
    await call(page, 'mapClose');
    expect(errors).toEqual([]);
  });

  test('T2: Fahrt A–B (Stille): 640 m in 80 s, 1 E/s im Kreis Wartung, Ankerinsel-Wechsel, Welt zieht vorbei, B1 aufsammeln (R8, R10, R12)', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await boot(page);
    await winM1(page);
    expect(await call(page, 'victoryChoice', 'continue')).toBe(true);
    await adv(page, 2);
    // Ablegen nur von der Heimatinsel; Speicher voll gehalten (R8: voll versorgt)
    await call(page, 'teleport', 0, 4, 5);
    await adv(page, 30);
    const cap = (await st(page)).energy.capacity;
    await call(page, 'setEnergy', cap);
    const wind0 = (await call(page, 'travelState')).windFromDeg;
    expect(wind0).toBe(TUNING.wind.fromDeg);
    expect(await call(page, 'travelTo', 'B', { event: 'calm' })).toBe('');
    const rec = await page.evaluate((cap) => {
      const d = (window as any).__driftholm; // eslint-disable-line @typescript-eslint/no-explicit-any
      const r = { sail: 0, undock: 0, dock: 0, demand: 0, users: 0, aCollOffAtGap: -1, aGoneAt: -1, bShownAt: -1, bCollOnAtGap: -1, streaksAt: -1, maxWind: 0, drawn: 0, offset0: 0, offsetEnd: 0, distAtOffset: 0, prodDiff: 0 };
      let aColl = true, aPresent = true, bPresent = false, bColl = false;
      for (let i = 0; i < 60 * 140; i++) {
        const ts = d.travelState();
        if (!ts.trip) break;
        const A = ts.anchors.find((a: any) => a.id === 'A'), B = ts.anchors.find((a: any) => a.id === 'B'); // eslint-disable-line @typescript-eslint/no-explicit-any
        if (aColl && !A.colliders) { aColl = false; r.aCollOffAtGap = A.gap; }
        if (aPresent && !A.present) { aPresent = false; r.aGoneAt = ts.trip.status === 'sailing' ? ts.trip.dist : -2; }
        if (!bPresent && B.present) { bPresent = true; r.bShownAt = ts.remaining; }
        if (!bColl && B.colliders && B.present) { bColl = true; r.bCollOnAtGap = B.gap; }
        if (ts.trip.status === 'sailing') {
          r.sail++;
          if (ts.trip.ramp >= 1) { r.demand = Math.max(r.demand, ts.trip.demand); r.users = Math.max(r.users, d.state().energy.circles?.maintenance?.users ? 1 : 0); }
          if (r.streaksAt < 0 && ts.streaks) r.streaksAt = ts.trip.speed;
          r.maxWind = Math.max(r.maxWind, Math.abs(ts.windFromDeg - 250));
          r.distAtOffset = ts.trip.dist;
          r.offsetEnd = Math.hypot(ts.offset.x, ts.offset.z);
        } else if (ts.trip.status === 'undocking') r.undock++;
        else r.dock++;
        r.drawn = ts.trip.drawn;
        d.setEnergy(cap);
        d.advanceQuiet(1, 1 / 60);
      }
      return r;
    }, cap);
    log('T2 Fahrt A–B', rec);
    // R8: 640 m in 80 ± 2 s, 1,0 ± 0,05 E/s, 80 ± 3 E
    expect(Math.abs(rec.sail / 60 - 80)).toBeLessThanOrEqual(2);
    expect(Math.abs(rec.demand - 1)).toBeLessThanOrEqual(0.05);
    expect(Math.abs(rec.drawn - 80)).toBeLessThanOrEqual(3);
    expect(Math.abs(rec.undock / 60 - TUNING.travel.dock.undockTime)).toBeLessThan(0.1);
    expect(Math.abs(rec.dock / 60 - TUNING.travel.dock.dockTime)).toBeLessThan(0.1);
    // R10: Collider der alten Ankerinsel ab 40 m aus, Darstellung ab 400 m weg; neue ab 400 m sichtbar, Collider ab 40 m
    expect(rec.aCollOffAtGap).toBeGreaterThanOrEqual(TUNING.travel.dock.colliderDrop - 1);
    expect(rec.aCollOffAtGap).toBeLessThan(TUNING.travel.dock.colliderDrop + 2);
    expect(rec.aGoneAt).toBeGreaterThan(0);
    expect(rec.bShownAt).toBeLessThanOrEqual(TUNING.travel.dock.spawnDistance);
    expect(rec.bCollOnAtGap).toBeLessThanOrEqual(TUNING.travel.dock.colliderDrop);
    // R12: Windlinien erst über 6 m/s, Wolken-/Inselversatz wächst mit der Strecke, Windräder drehen in den scheinbaren Wind
    expect(rec.streaksAt).toBeGreaterThan(TUNING.travel.visual.streaks.minSpeed);
    expect(rec.offsetEnd).toBeGreaterThan(rec.distAtOffset);
    expect(rec.maxWind).toBeGreaterThan(5);
    let s = await st(page);
    expect(s.voyage.node).toBe('B');
    expect(s.voyage.trip).toBeNull();
    expect(s.voyage.visited).toEqual(['A', 'B']);
    expect(s.voyage.legsDone).toEqual(['A-B']);
    expect(s.voyage.anchor).toMatchObject({ node: 'B', colliders: true, present: true });
    const ts = await call(page, 'travelState');
    const B = ts.anchors.find((a: S) => a.id === 'B');
    expect(Math.abs(B.gap - 12)).toBeLessThanOrEqual(0.3);
    expect(B.x).toBe(B.dockX);
    expect(ts.anchors.filter((a: S) => a.present).map((a: S) => a.id)).toEqual(['B']);
    expect(ts.windFromDeg).toBe(TUNING.wind.fromDeg);
    // Mooszahn-Relikte verborgen, B1 liegt auf der Lichtbank und lässt sich aufsammeln
    const rel = await call(page, 'relics');
    const b1 = rel.find((r: S) => r.id === 'B1');
    expect(b1).toMatchObject({ island: 'B', building: 'windmill', variant: 'crystal', hidden: false, collected: false });
    expect(rel.filter((r: S) => r.island === 'neighbor').every((r: S) => r.hidden)).toBe(true);
    // Blick zum Ankerplatz (135°): vorwärts = (−sin yaw, −cos yaw)
    await call(page, 'setCameraYaw', 2.36);
    await adv(page, 30);
    await page.screenshot({ path: `${SHOTS}/m5-ankunft-lichtbank.png` });
    await call(page, 'teleport', b1.x, b1.y + 1, b1.z);
    await adv(page, 60);
    expect((await call(page, 'relics')).find((r: S) => r.id === 'B1').collected).toBe(true);
    // Karte: Teilstück befahren, Lichtbank ohne offene Relikte, Mooszahn mit 3
    await call(page, 'teleport', 0, 4, 5);
    await adv(page, 30);
    expect(await call(page, 'mapOpen')).toBe(true);
    await adv(page, 15);
    await expect(page.locator('#skymap .sm-node[data-node="A"] .sm-count')).toHaveText('3 Relikte');
    await expect(page.locator('#skymap .sm-node[data-node="B"] .sm-count')).toHaveText('');
    await expect(page.locator('#skymap .sm-node[data-node="B"]')).toHaveClass(/here/);
    s = await st(page);
    expect(s.map.reachable.sort()).toEqual(['A', 'C', 'D']);
    await call(page, 'mapClose');
    expect(errors).toEqual([]);
  });

  test('T2b: Fahrt-Darstellung im Bild (Screenshot), Zeitschnell 3× verkürzt die Echtzeit, Rückfahrt ohne Ereignis (R11, R13)', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await boot(page);
    await winM1(page);
    await call(page, 'victoryChoice', 'continue');
    await call(page, 'teleport', 0, 4, 5);
    await adv(page, 30);
    await call(page, 'setEnergy', 400);
    expect(await call(page, 'travelTo', 'B', { event: 'calm' })).toBe('');
    // Ablegen: Mooszahn treibt zurück (Kurs 20° → Abfahrt Richtung 200°), Blick dorthin
    await call(page, 'setCameraYaw', 1.22);
    await advQ(page, 60 * 9);
    await adv(page, 2);
    await page.screenshot({ path: `${SHOTS}/m5-fahrt-desktop.png` });
    // R11: unterwegs bauen und laufen
    await advQ(page, 60 * 11);
    expect((await call(page, 'build', 4, 'windmill', 'crystal', { instant: true, free: true }))).toBeTruthy();
    await adv(page, 2);
    // R11: Gleiter starten und per Autopilot wieder am Steg landen (der Gleiter fliegt im Bezugssystem der Insel)
    expect(await call(page, 'gliderBoard')).toBe(true);
    expect(await advUntil(page, "s.glider.state === 'flying'", 400)).toBeGreaterThan(0);
    await advQ(page, 180);
    expect(await call(page, 'gliderHome')).toBe(true);
    const landed = await advUntil(page, "s.mode === 'foot' && s.glider.state === 'docked'", 60 * 90, 10);
    log('T2b Gleiter gelandet nach Frames', landed);
    expect(landed).toBeGreaterThan(0);
    expect((await st(page)).voyage.trip).not.toBeNull();
    // Zeitschnell: 3 Simulationssekunden je Echtzeit-Sekunde
    await tap(page, 'KeyG');
    let s = await st(page);
    expect(s.timeScale.step).toBe('fast');
    const d0 = s.voyage.trip.dist;
    await adv(page, 60);
    s = await st(page);
    // Umschalten blendet kurz über (Zeitschalter M2) – ≥ 90 % der dreifachen Strecke
    expect(s.voyage.trip.dist - d0).toBeGreaterThan(3 * 8 * 0.9);
    await tap(page, 'KeyG');
    const n = await advUntil(page, 's.voyage.trip === null', 60 * 120, 30);
    expect(n).toBeGreaterThan(0);
    s = await st(page);
    expect(s.voyage.node).toBe('B');
    // R13: zurück nach A – kein Ereignis, gleiche Kosten
    await call(page, 'setEnergy', 400);
    expect(await call(page, 'travelTo', 'A')).toBe('');
    s = await st(page);
    expect(s.voyage.trip.event).toBeNull();
    expect(s.voyage.trip.dir).toBe(-1);
    expect(await advUntil(page, 's.voyage.trip === null', 60 * 120, 30)).toBeGreaterThan(0);
    s = await st(page);
    expect(s.voyage.node).toBe('A');
    const ts = await call(page, 'travelState');
    expect(ts.anchors.find((a: S) => a.id === 'A')).toMatchObject({ present: true, colliders: true });
    const nb = await call(page, 'neighborIsland');
    expect(ts.anchors.find((a: S) => a.id === 'A').x).toBe(nb.x);
    expect((await call(page, 'relics')).filter((r: S) => r.island === 'neighbor').every((r: S) => !r.hidden)).toBe(true);
    expect(errors).toEqual([]);
  });

  test('T3: Speicher 0, Erzeuger zerstört → Fahrt kommt an, Bau läuft parallel (R9)', async ({ page }) => {
    test.setTimeout(180_000);
    test.skip(CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    const errors = await boot(page);
    await winM1(page);
    await call(page, 'victoryChoice', 'continue');
    await call(page, 'teleport', 0, 4, 5);
    await adv(page, 30);
    const so = await call(page, 'sockets');
    for (const q of so) if (q.type === 'windmill' || q.type === 'generator') await call(page, 'demolish', q.id, { instant: true });
    await call(page, 'setEnergy', 0);
    expect(await call(page, 'travelTo', 'C', { event: 'calm' })).toBe('');
    // parallel: Bau mit einem Kristall-Relikt (Energie über die Zeit)
    await call(page, 'giveRelic', 'generator', 'crystal', 1);
    const free = (await call(page, 'sockets')).find((q: S) => q.state === 'empty');
    const built = await call(page, 'build', free.id, 'generator', 'crystal');
    log('T3 Bau gestartet', { socket: free.id, built });
    const rec = await page.evaluate(() => {
      const d = (window as any).__driftholm; // eslint-disable-line @typescript-eslint/no-explicit-any
      let minV = Infinity, frames = 0;
      for (let i = 0; i < 60 * 400; i++) {
        const ts = d.travelState();
        if (!ts.trip) break;
        if (ts.trip.status === 'sailing' && ts.trip.ramp >= 1) minV = Math.min(minV, ts.trip.speed);
        frames++;
        d.advanceQuiet(1, 1 / 60);
      }
      return { minV, time: frames / 60 };
    });
    log('T3 Grundfahrt', rec);
    const s = await st(page);
    expect(s.voyage.node).toBe('C');
    expect(rec.minV).toBeGreaterThanOrEqual(4 * 0.99);
    expect(rec.time).toBeLessThan(2.2 * 720 / 8 + 16);
    const sock = (await call(page, 'sockets'))[free.id];
    log('T3 Sockel nach der Fahrt', sock);
    expect(sock.state === 'building' || sock.state === 'ready').toBe(true);
    if (sock.state === 'building') expect(sock.progress).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });

  test('R41/R42: Ankunft an der Sturmkante startet Mission 2 (missionStart = Stand bei Ankunft); Neubeginn M1 behält den Seed', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await boot(page);
    await call(page, 'setVoyageSeed', 4242);
    const plan = await call(page, 'voyagePlan');
    await winM1(page);
    await call(page, 'victoryChoice', 'continue');
    await call(page, 'teleport', 0, 4, 5);
    await adv(page, 30);
    await call(page, 'setEnergy', 400);
    expect(await call(page, 'travelTo', 'C', { event: 'calm' })).toBe('');
    expect(await advUntil(page, 's.voyage.trip === null', 60 * 140, 30)).toBeGreaterThan(0);
    await call(page, 'setEnergy', 400);
    expect(await call(page, 'travelTo', 'D', { event: 'calm' })).toBe('');
    // vorher: Infofeld der Sturmkante kündigt die Mission an (aus C)
    expect(await advUntil(page, 's.voyage.trip === null', 60 * 140, 30)).toBeGreaterThan(0);
    await adv(page, 2);
    let s = await st(page);
    log('R41 Ankunft D', { mission: s.mission, toast: s.hud.toast });
    expect(s.voyage.node).toBe('D');
    expect(s.mission).toMatchObject({ id: 'm2', phase: 'calm', wavesDone: 0, missionStart: true });
    expect(Math.abs(s.mission.timer - 150)).toBeLessThan(1);
    expect(s.hud.toast).toMatch(/^Sturmkante erreicht – Räuber in 2:(29|30)$/);
    // Ablegen in der M2-Ruhe gesperrt
    expect(await call(page, 'travelTo', 'B')).toBe('Erst die Mission abschließen');
    // zweite Ankunft nach Sieg: keine Mission (hier: Missionsstand gewonnen setzen und zurück/hin)
    await call(page, 'startWave', 6, { skipWarning: true });
    await finishWave(page);
    await advQ(page, 60 * 8);
    s = await st(page);
    expect(s.mission.phase).toBe('won');
    expect(s.hud.panelButtons).toEqual(['Zur Himmelskarte', 'Weiter bauen', 'Mission neu beginnen']);
    await call(page, 'victoryChoice', 'continue');
    await call(page, 'teleport', 0, 4, 5);
    await adv(page, 30);
    expect(await call(page, 'travelTo', 'B', { instant: true })).toBe('');
    expect(await call(page, 'travelTo', 'D', { instant: true })).toBe('');
    await adv(page, 2);
    s = await st(page);
    expect(s.mission).toMatchObject({ id: 'm2', phase: 'won' });
    expect(s.hud.toast).toBe('Sturmkante erreicht');
    expect(errors).toEqual([]);

    // R42: neue Seite, Reise, dann „Mission neu beginnen“ in M1 → frischer Stand an A mit demselben Seed/Plan
    const errors2 = await boot(page);
    await call(page, 'setVoyageSeed', 4242);
    expect(await call(page, 'voyagePlan')).toEqual(plan);
    await winM1(page);
    expect(await call(page, 'victoryChoice', 'restart')).toBe(true);
    await adv(page, 2);
    s = await st(page);
    expect(s.voyage).toMatchObject({ seed: 4242, node: 'A', visited: ['A'] });
    expect(s.voyage.plan).toEqual(plan);
    expect(s.mission).toMatchObject({ id: 'm1', phase: 'calm' });
    expect(errors2).toEqual([]);
  });
});
