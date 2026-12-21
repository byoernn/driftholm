/**
 * M5 – Reisen, Etappe 2: E2E-Abnahmetests T4–T7 (docs/specs/M5-reisen.md 18.3) über die Debug-API – Wrack, Händler, Hinterhalt,
 * Laden mitten im Ereignis. Läuft mit `/?test&webgl`, Zeit deterministisch per advance(frames, dt). Lange Simulationen auf CI übersprungen.
 */
import { test, expect, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { SHOTS, type S, boot, st, adv, advQ, call, advUntil, log, tap, finishWave } from './m3-qa-helpers';

const CI = !!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI;
const W = TUNING.travel.wreck, T = TUNING.travel.trader, A = TUNING.travel.ambush;

/** Mission 1 gewinnen, „Weiter bauen“, Figur auf der Heimatinsel, Speicher voll */
async function wonFree(page: Page) {
  await call(page, 'startWave', 5, { skipWarning: true });
  await adv(page, 2);
  await finishWave(page);
  await adv(page, 2);
  expect((await st(page)).mission.phase).toBe('won');
  expect(await call(page, 'victoryChoice', 'continue')).toBe(true);
  await adv(page, 2);
  await call(page, 'teleport', 0, 4, 5);
  await adv(page, 30);
  await call(page, 'setEnergy', (await st(page)).energy.capacity);
}
/** Ablegen und bis zum angelegten Ereignis fahren (Beidrehen + Anlegen) */
async function toEvent(page: Page, to: string, kind?: string) {
  expect(await call(page, 'travelTo', to, kind ? { event: kind } : {})).toBe('');
  await call(page, 'advanceTrip', 10000);
  const n = await advUntil(page, "s.voyage.trip && s.voyage.trip.status === 'event' && s.voyage.trip.event.phase === 'active'", 60 * 40, 10);
  expect(n).toBeGreaterThanOrEqual(0);
}
async function nearHeart(page: Page) {
  await call(page, 'teleport', 0, 4, 2.9);
  await adv(page, 60);
}

test.describe('M5 Reisen – Etappe 2: Ereignisse (Desktop)', () => {
  test('T4: Wrack A–B (erstes): Beidrehen, Deck-Kiste per Fuß, Treibgut per Fanghaken, Ablieferung, Zugsegel, Rückfrage beim Weiterfahren (R14–R22)', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = await boot(page);
    await wonFree(page);
    let s = await st(page);
    expect(s.voyage.plan['A-B'].kind).toBe('wreck');
    expect(await call(page, 'travelTo', 'B')).toBe('');
    await call(page, 'advanceTrip', 10000);
    // Beidrehen bei at·Länge: Toast, Glocke, Status event
    const n = await advUntil(page, "s.voyage.trip && s.voyage.trip.status === 'event'", 60 * 60, 5);
    expect(n).toBeGreaterThanOrEqual(0);
    s = await st(page);
    expect(s.hud.toast).toBe(TUNING.travel.plan.heaveToast.wreck);
    expect(s.voyage.trip.event).toMatchObject({ kind: 'wreck', first: true });
    expect(s.voyage.trip.dist / s.voyage.trip.length).toBeGreaterThan(s.voyage.plan['A-B'].at - 0.02);
    // bremst in heaveTime, legt in dockTime an
    await advUntil(page, "s.voyage.trip.event.phase === 'active'", 60 * 30, 10);
    s = await st(page);
    expect(s.voyage.trip.speed).toBe(0);
    expect(s.wreck.parts.length).toBe(W.deckCount + W.driftCount);
    expect(Math.abs(s.wreck.gap - W.edgeGap)).toBeLessThanOrEqual(0.5);
    // Leistung: Spiel-Tick ohne Zeichnen mit angelegtem Wrack (Info)
    const tick = await page.evaluate(() => { const d = (window as any).__driftholm; const t0 = performance.now(); d.advanceQuiet(300, 1 / 60); return (performance.now() - t0) / 300; }); // eslint-disable-line @typescript-eslint/no-explicit-any
    log('T4 Tick ms (Wrack angelegt, advanceQuiet)', tick.toFixed(3));
    s = await st(page);
    const drift0 = s.wreck.parts.find((p: S) => p.kind === 'drift' && p.key === 'kniff:sail');
    expect(drift0).toBeTruthy();
    // Herzstein-Menü: „Weiterfahren“ vor „Himmelskarte“
    await nearHeart(page);
    await tap(page, 'KeyE');
    s = await st(page);
    expect(s.buildingMenu.rows).toEqual(['repair', 'workbench', 'continue', 'map', 'close']);
    await tap(page, 'Escape');
    // Screenshot: Wrack neben der Insel
    const wp = s.wreck;
    await call(page, 'setCameraYaw', Math.atan2(-(wp.x), -(wp.z)));
    await adv(page, 30);
    await page.screenshot({ path: `${SHOTS}/m5-ereignis-wrack-desktop.png` });
    // Deck-Kiste: hinlaufen (teleport) → Gürtel
    const deck = s.wreck.parts.find((p: S) => p.kind === 'deck');
    const belt0 = (await st(page)).inventory;
    await call(page, 'teleport', deck.x, deck.y + 0.5, deck.z);
    await adv(page, 60);
    s = await st(page);
    expect(s.wreck.parts.find((p: S) => p.id === deck.id).taken).toBe(true);
    log('T4 Gürtel', { vorher: belt0, nachher: s.inventory });
    // Rückfrage: Bergegut draußen → zurück auf die Insel, Weiterfahren fragt nach
    expect(await call(page, 'continueTrip')).toBe('Erst auf die eigene Insel zurück');
    await nearHeart(page);
    expect(await call(page, 'continueTrip')).toBe('confirm');
    s = await st(page);
    expect(s.wreck.confirm).toBe(true);
    // Fanghaken: Gleiter starten, an Treibgut 0 heranfliegen
    await call(page, 'teleport', 0, 4, 5);
    await adv(page, 10);
    expect(await call(page, 'gliderBoard')).toBe(true);
    await adv(page, 120);
    s = await st(page);
    const d0 = s.wreck.parts.find((p: S) => p.id === drift0.id);
    await call(page, 'gliderPose', { x: d0.x, y: d0.y, z: d0.z, speed: 10, targetSpeed: 10 });
    await adv(page, 3);
    s = await st(page);
    expect(s.wreck.parts.find((p: S) => p.id === drift0.id).hooked).toBe(true);
    expect(s.hud.toast).toMatch(/^Treibgut am Haken \(1\/2\)$/);
    // Heimflug (Autopilot) → Ablieferung beim Andocken: Zugsegel gelernt
    await call(page, 'gliderHome');
    const m = await advUntil(page, "s.progress.learned.sail > 0", 60 * 90, 10);
    log('T4 Heimflug Frames', m);
    expect(m).toBeGreaterThanOrEqual(0);
    s = await st(page);
    expect(s.wreck.parts.find((p: S) => p.id === drift0.id).taken).toBe(true);
    // Weiterfahren mit Rückfrage (noch 1 Treibgut draußen), dann bestätigt
    await advUntil(page, "s.mode === 'foot'", 60 * 10, 10);
    await nearHeart(page);
    expect(await call(page, 'continueTrip')).toBe('confirm');
    expect(await call(page, 'continueTrip', { confirm: true })).toBe('');
    await adv(page, 2);
    s = await st(page);
    expect(s.voyage.trip.status).toBe('sailing');
    expect(s.voyage.trip.event.phase).toBe('done');
    // Ankunft: Wrack weg
    await call(page, 'advanceTrip', 10000);
    await advUntil(page, '!s.voyage.trip', 60 * 40, 10);
    s = await st(page);
    expect(s.voyage.node).toBe('B');
    expect(s.wreck).toBeNull();
    // Karte: A–B mit Wrack-Symbol
    await call(page, 'teleport', 0, 4, 5);
    await adv(page, 10);
    expect(await call(page, 'mapOpen')).toBe(true);
    await adv(page, 15);
    await expect(page.locator('#skymap .sm-region.ev')).toHaveCount(1);
    await call(page, 'mapClose');
    expect(errors).toEqual([]);
  });

  test('T5: Händler A–C: Floß an der Kante, „Handeln“, Verkauf mit Limit, Glut-Kauf, Fertigteil gegen Relikt, Leb wohl (R23–R27)', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = await boot(page);
    await wonFree(page);
    expect((await st(page)).voyage.plan['A-C'].kind).toBe('trader');
    // Relikte zum Handeln (Gürtel), ein laufender Kniff-Auftrag für das Fertigteil
    await call(page, 'giveRelic', 'windmill', 'crystal', 4);
    await call(page, 'giveRelic', 'turret', 'glut', 1);
    await toEvent(page, 'C');
    let s = await st(page);
    expect(s.trader).toBeTruthy();
    expect(s.trader.raft.visible).toBe(true);
    expect(Math.abs(s.trader.gap - T.dockGap)).toBeLessThanOrEqual(0.3);
    // „Handeln“ am Planken-Ende (Kontext-Hinweis), E öffnet die Tafel
    const pl = s.trader.plank;
    await call(page, 'teleport', pl.x * 0.93, pl.y + 1.2, pl.z * 0.93);
    await adv(page, 60);
    s = await st(page);
    expect(s.trader.near).toBe(true);
    await expect(page.locator('#hint')).toContainText('Handeln');
    await call(page, 'setCameraYaw', Math.atan2(-pl.x, -pl.z));
    await adv(page, 20);
    await page.screenshot({ path: `${SHOTS}/m5-ereignis-haendler-desktop.png` });
    await tap(page, 'KeyE');
    s = await st(page);
    expect(s.trader.open).toBe(true);
    log('T5 Tafel', s.trader.rows.map((r: S) => `${r.kind}:${r.label}${r.enabled ? '' : ` [${r.reason}]`}`));
    // ohne gelernten, offenen Kniff: Kniff-Rolle „Zugsegel“ statt Fertigteil (7.2)
    expect(s.trader.rows.map((r: S) => r.kind)).toEqual(['sell', 'sell', 'buy', 'scroll', 'continue', 'close']);
    expect(await call(page, 'learnKniff', 'regen')).toBe(1);
    await adv(page, 2);
    s = await st(page);
    expect(s.trader.rows.map((r: S) => r.kind)).toEqual(['sell', 'sell', 'buy', 'part', 'continue', 'close']);
    expect(s.trader.rows[3].label).toMatch(/^Fertigteil: .+ 1\/\d$/);
    // R50: Gürtel bei offener Tafel ausgeblendet
    await expect(page.locator('#belt')).toHaveClass(/hidden/);
    // Verkauf: Speicher voll → gesperrt; Platz schaffen, 3× verkaufen, 4. gesperrt
    expect(s.trader.rows[0].enabled).toBe(false);
    expect(s.trader.rows[0].reason).toBe('Speicher voll');
    await call(page, 'setEnergy', 0);
    await adv(page, 2);
    const e0 = (await st(page)).energy.stored;
    for (let i = 0; i < 3; i++) { expect(await call(page, 'traderTap', 0)).toBe(true); await adv(page, 2); }
    s = await st(page);
    expect(s.trader.sold).toBe(T.sellMax);
    expect(s.energy.stored - e0).toBeGreaterThanOrEqual(3 * T.sellCrystal - 1);
    expect(s.trader.rows[0]).toMatchObject({ kind: 'sell', enabled: false, reason: `Höchstens ${T.sellMax} je Besuch` });
    // Glut-Kauf (60 E)
    await call(page, 'setEnergy', 100);
    await adv(page, 2);
    const bi = s.trader.rows.findIndex((r: S) => r.kind === 'buy');
    expect(await call(page, 'traderTap', bi)).toBe(true);
    await adv(page, 2);
    s = await st(page);
    expect(s.trader.bought).toBe(true);
    expect(s.energy.stored).toBeLessThanOrEqual(100 - T.buyGlut + 1);
    expect(s.inventory[s.trader.offer]).toBeGreaterThanOrEqual(1);
    // Fertigteil: Relikt wählen → Stufe sofort fertig
    const done0 = { ...s.progress.done };
    const pi = s.trader.rows.findIndex((r: S) => r.kind === 'part');
    expect(await call(page, 'traderTap', pi)).toBe(true);
    await adv(page, 2);
    s = await st(page);
    expect(s.trader.giving).toBe('part');
    expect(s.trader.rows.at(-1).kind).toBe('back');
    expect(await call(page, 'traderTap', 0)).toBe(true);
    await adv(page, 2);
    s = await st(page);
    expect(s.trader.part).toBe(true);
    const doneSum = (d: S) => Object.values(d).reduce((a: number, b) => a + (b as number), 0);
    expect(doneSum(s.progress.done)).toBe(doneSum(done0) + 1);
    // Leb wohl – weiterfahren
    const ci = s.trader.rows.findIndex((r: S) => r.kind === 'continue');
    expect(await call(page, 'traderTap', ci)).toBe(true);
    await adv(page, 2);
    s = await st(page);
    expect(s.trader.open).toBe(false);
    expect(s.voyage.trip.status).toBe('sailing');
    expect(await advUntil(page, "s.hud.toast === 'Weiterfahrt'", 60 * 30, 5)).toBeGreaterThanOrEqual(0);
    await call(page, 'advanceTrip', 10000);
    await advUntil(page, '!s.voyage.trip', 60 * 40, 10);
    expect((await st(page)).voyage.node).toBe('C');
    expect(errors).toEqual([]);
  });

  test('T6: Hinterhalt: Vorwarnung mit Vorrang, Nebenwelle, Sieg → Belohnung, Weiterfahrt nach Verzögerung; Plünderung bei 20 % Herz (R28–R32)', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = await boot(page);
    await wonFree(page);
    const hp = (await st(page)).heart.maxHp ?? (await st(page)).heart.max;
    // a) Sieg
    expect(await call(page, 'travelTo', 'B', { event: 'ambush' })).toBe('');
    await call(page, 'advanceTrip', 10000);
    expect(await advUntil(page, "s.mission.side && s.mission.side.kind === 'ambush'", 60 * 60, 5)).toBeGreaterThanOrEqual(0);
    let s = await st(page);
    expect(s.mission.phase).toBe('warning');
    expect(s.hud.toast).toMatch(/^Hinterhalt! · Vorrang: /);
    expect(s.hud.waveText).toMatch(/^Hinterhalt · 0:\d\d$/);
    expect(s.mission.checkpoint).toBe(true);
    expect(s.voyage.trip.status).toBe('event');
    expect(await call(page, 'continueTrip')).toBe('Hinterhalt läuft');
    await advQ(page, A.warningTime * 60 + 30);
    s = await st(page);
    expect(s.mission.phase).toBe('attack');
    expect(s.hud.waveText).toMatch(/^Hinterhalt · \d+ Räuber$/);
    await page.screenshot({ path: `${SHOTS}/m5-ereignis-hinterhalt-desktop.png` });
    const tick = await page.evaluate(() => { const d = (window as any).__driftholm; const t0 = performance.now(); d.advanceQuiet(300, 1 / 60); return (performance.now() - t0) / 300; }); // eslint-disable-line @typescript-eslint/no-explicit-any
    log('T6 Tick ms (Hinterhalt, 11 Räuber, advanceQuiet)', tick.toFixed(3));
    for (let i = 0; i < 20 && (await st(page)).mission.side; i++) { await call(page, 'killAllEnemies'); await advQ(page, 4 * 60); }
    s = await st(page);
    expect(s.mission.side).toBeNull();
    expect(s.mission.phase).toBe('won');
    expect(s.mission.checkpoint).toBe(false);
    expect(s.voyage.trip.event.outcome).toBe('won');
    log('T6 Sieg Toasts', s.hud.toast);
    expect(await advUntil(page, "s.voyage.trip && s.voyage.trip.status === 'sailing'", 60 * (A.resumeDelay + 3), 10)).toBeGreaterThanOrEqual(0);
    await call(page, 'advanceTrip', 10000);
    await advUntil(page, '!s.voyage.trip', 60 * 40, 10);
    // b) Plünderung: Herz auf 20 % gedrückt → Räuber nehmen 40 % und drehen ab
    expect(await call(page, 'travelTo', 'D', { event: 'ambush' })).toBe('');
    await call(page, 'advanceTrip', 10000);
    expect(await advUntil(page, "s.mission.phase === 'attack' && s.mission.side", 60 * 80, 10)).toBeGreaterThanOrEqual(0);
    await call(page, 'setEnergy', 200);
    const e0 = (await st(page)).energy.stored;
    await call(page, 'damageHeart', hp);
    await adv(page, 5);
    s = await st(page);
    expect(s.mission.side).toBeNull();
    expect(s.mission.phase).toBe('won');
    expect(s.voyage.trip.event.outcome).toBe('plundered');
    expect(s.heart.hp).toBeGreaterThanOrEqual(hp * A.plunderAt - 0.5);
    expect(s.hud.toast).toMatch(/^Die Räuber plündern \d+ E und drehen ab$/);
    log('T6 Plünderung', { e0, e1: s.energy.stored, toast: s.hud.toast });
    expect(s.energy.stored).toBeLessThan(e0);
    expect(errors).toEqual([]);
  });

  test('T7: Laden mitten im Ereignis: Wrack liegt wieder an (genommene Kisten fehlen), Hinterhalt beginnt neu ab Vorwarnung (R43/R51)', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = await boot(page);
    await wonFree(page);
    await toEvent(page, 'B');
    let s = await st(page);
    const deck = s.wreck.parts.find((p: S) => p.kind === 'deck');
    await call(page, 'teleport', deck.x, deck.y + 0.5, deck.z);
    await adv(page, 60);
    await call(page, 'teleport', 0, 4, 5);
    await adv(page, 30);
    expect(await call(page, 'save')).toBeTruthy();
    expect(await call(page, 'load')).toBe('loaded');
    await adv(page, 10);
    s = await st(page);
    expect(s.voyage.trip.status).toBe('event');
    expect(s.wreck.parts.find((p: S) => p.id === deck.id).taken).toBe(true);
    expect(s.wreck.parts.filter((p: S) => !p.taken).length).toBe(W.deckCount + W.driftCount - 1);
    // Hinterhalt: mitten im Angriff gespeichert (Checkpoint) → Laden beginnt bei der Vorwarnung
    expect(await call(page, 'continueTrip', { confirm: true })).toBe('');
    await call(page, 'advanceTrip', 10000);
    await advUntil(page, '!s.voyage.trip', 60 * 40, 10);
    expect(await call(page, 'travelTo', 'D', { event: 'ambush' })).toBe('');
    await call(page, 'advanceTrip', 10000);
    expect(await advUntil(page, "s.mission.phase === 'attack' && s.mission.side", 60 * 80, 10)).toBeGreaterThanOrEqual(0);
    await advQ(page, 120);
    // gespeichert wird im Kampf der Checkpoint vom Beginn der Vorwarnung (?test: Autospeichern aus → von Hand)
    expect(await call(page, 'save')).toBeTruthy();
    expect(await call(page, 'load')).toBe('loaded');
    await adv(page, 2);
    s = await st(page);
    expect(s.mission.side).toBeTruthy();
    expect(s.mission.phase).toBe('warning');
    expect(s.mission.timer).toBeGreaterThan(A.warningTime - 1);
    expect(s.voyage.trip.status).toBe('event');
    expect(s.voyage.trip.event.kind).toBe('ambush');
    expect(errors).toEqual([]);
  });

  test('R18: Anlauf + Sprung + Jetpack vom Inselrand erreicht das Wrack und zurück (10 Anläufe je Richtung)', async ({ page }) => {
    test.skip(CI, 'lange Simulation');
    test.setTimeout(240_000);
    const errors = await boot(page);
    await wonFree(page);
    await toEvent(page, 'B', 'wreck');
    const s = await st(page);
    const wx = s.wreck.x, wz = s.wreck.z, wd = Math.hypot(wx, wz), ux = wx / wd, uz = wz / wd;
    const homeEdge = wd - s.wreck.gap - W.radius;
    /** Bot: Blick in Richtung, W halten, ab Absprungpunkt Sprung halten (Jetpack), bis die Figur auf dem Ziel steht */
    const hop = (from: { x: number; z: number }, dir: { x: number; z: number }, jumpAt: number, stopAt: number) => page.evaluate(([from, dir, jumpAt, stopAt]) => {
      const d = (window as any).__driftholm; // eslint-disable-line @typescript-eslint/no-explicit-any
      for (let i = 0; i < 60 * 12 && d.state().player.dead; i++) d.advanceQuiet(1, 1 / 60);
      d.teleport(from.x, 6, from.z);
      d.advanceQuiet(40, 1 / 60);
      // wie ein Spieler: erst springen, wenn der Jetpack wieder voll ist
      for (let i = 0; i < 60 * 8 && d.state().player.fuel < 0.999; i++) d.advanceQuiet(1, 1 / 60);
      d.setCameraYaw(Math.atan2(-dir.x, -dir.z));
      d.advanceQuiet(5, 1 / 60);
      d.press('KeyW');
      let jumped = false, air = false, held = true;
      for (let i = 0; i < 60 * 10; i++) {
        const p = d.state().player;
        const along = (p.x - from.x) * dir.x + (p.z - from.z) * dir.z;
        if (!jumped && along >= jumpAt) { d.press('Space'); jumped = true; }
        // über dem Ziel: loslassen und landen
        if (held && along >= stopAt) { d.release('KeyW'); d.release('Space'); held = false; }
        d.advanceQuiet(1, 1 / 60);
        const q = d.state().player;
        if (jumped && !q.grounded) air = true;
        if (air && q.grounded) break;
        if (q.dead || q.y < -40) break;
      }
      d.release('KeyW'); d.release('Space');
      d.advanceQuiet(30, 1 / 60);
      return d.state().player;
    }, [from, dir, jumpAt, stopAt] as const);
    const res: string[] = [];
    let ok = 0, back = 0;
    for (const [lat, jump] of [-3, -1.5, 0, 1.5, 3].flatMap((l) => [[l, 3.8], [l, 4.4]])) {
      const lx = -uz * lat, lz = ux * lat;
      const start = { x: ux * (homeEdge - 5) + lx, z: uz * (homeEdge - 5) + lz };
      const p = await hop(start, { x: ux, z: uz }, jump, 5 + s.wreck.gap + 2);
      const onWreck = Math.hypot(p.x - wx, p.z - wz) < W.radius + 0.5 && p.grounded && !p.dead;
      if (onWreck) ok++;
      // zurück: vom Wrackrand zur Heimatinsel
      const st2 = { x: wx - ux * (W.radius - 2) + lx, z: wz - uz * (W.radius - 2) + lz };
      const q = await hop(st2, { x: -ux, z: -uz }, 1.6, W.radius - 2 + s.wreck.gap + 3);
      const home = Math.hypot(q.x, q.z) < homeEdge && q.grounded && !q.dead;
      if (home) back++;
      res.push(`${lat}: hin ${onWreck ? '✓' : `✗ (${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)})`} · zurück ${home ? '✓' : `✗ (${q.x.toFixed(1)}, ${q.y.toFixed(1)}, ${q.z.toFixed(1)})`}`);
    }
    log('R18 Sprung zum Wrack', res);
    expect(ok).toBe(10);
    expect(back).toBe(10);
    expect(errors).toEqual([]);
  });
});
