/**
 * QA M5 – Reisen (Desktop/Gamepad), aus Spielersicht. Ergänzt die Engineer-Tests `m5*.spec.ts` um:
 * Fortschritts-Sicherheit mit echtem Neuladen (`?save`, pagehide) in jeder Phase der Reise, der Ereignisse und der Passage,
 * Migration aus echten v4-Spielständen (Build von main), Randfälle (Gleiter zerstört mit Treibgut am Haken, Gürtel voll beim Bergen,
 * Fanghaken im echten Flug, Hinterhalt bei niedrigem Herz, Plünderung), Zeitskala/Pause/Fahrthebel (Taste C, Gamepad R3), Rückfahrt
 * nach dem Sieg, Torwache-Anzeige, Leistung und Speicherleck (WebGL-Objektzähler) bei wiederholten Wracks.
 * Alle Tests sammeln pageerror + console.error (boot) und prüfen am Ende `errors` = []. Gefundene Fehler: `test.fail` mit F-Verweis
 * (F1–F6 in der QA-Nachbesserung behoben, Markierungen entfernt)
 * (docs/qa/M5.md).
 */
import { test, expect, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { type S, boot, reload, st, adv, advQ, call, advUntil, log, tap, finishWave, m2Won, fakePad, padTap, visibleRects, overlaps } from './m3-qa-helpers';

const SHOTS = 'tests/e2e/screenshots'; // Auswahl verkleinert in docs/qa/m5-shots
const CI = !!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI;
const SAVEQ = '?test&webgl&save';
const A = TUNING.travel.ambush, W = TUNING.travel.wreck, M3 = TUNING.missions.m3, GL = TUNING.glider;

/** Echte v4-Spielstände, erzeugt mit dem Build von main (d437122, M4) per Debug-API: M1 gewonnen (Windrad/Generator gebaut, N1 geborgen,
 *  Kniff-Auftrag „reserve“ läuft); M2 Ruhe nach W2; M2 Angriff W3 (mit Checkpoint). */
const V4: Record<string, string> = {
  'm1won': "{\"version\":4,\"savedAt\":1797915315820,\"time\":38.18333333333245,\"energy\":200,\"belt\":[{\"key\":\"windmill:crystal\",\"n\":1},{\"key\":\"pylon:crystal\",\"n\":1},{\"key\":\"turret:glut\",\"n\":1},null,null],\"beltSelected\":0,\"dropped\":[{\"key\":\"pylon:glut\",\"x\":2.414814565722671,\"y\":1.5607000270905242,\"z\":0.6470476127563006,\"reward\":true},{\"key\":\"vault:crystal\",\"x\":1.573300977624593,\"y\":1.6142359188729278,\"z\":1.9428649036424277,\"reward\":true}],\"collected\":[\"N1\"],\"crystalReturns\":[],\"sockets\":[{\"id\":0,\"state\":\"ready\",\"type\":\"turret\",\"variant\":\"crystal\",\"hp\":300},{\"id\":1,\"state\":\"ready\",\"type\":\"turret\",\"variant\":\"crystal\",\"hp\":300},{\"id\":2,\"state\":\"ready\",\"type\":\"windmill\",\"variant\":\"crystal\",\"hp\":150,\"free\":true},{\"id\":3,\"state\":\"empty\"},{\"id\":4,\"state\":\"ready\",\"type\":\"generator\",\"variant\":\"crystal\",\"hp\":250,\"free\":true},{\"id\":5,\"state\":\"empty\"},{\"id\":6,\"state\":\"empty\"},{\"id\":7,\"state\":\"empty\"}],\"progress\":{\"learned\":{\"beltSlot\":0,\"stack\":0,\"reserve\":1,\"regen\":0,\"windmill\":0,\"generator\":0},\"done\":{\"beltSlot\":0,\"stack\":0,\"reserve\":0,\"regen\":0,\"windmill\":0,\"generator\":0},\"job\":{\"id\":\"reserve\",\"level\":1,\"progress\":0,\"drawn\":0,\"held\":false},\"found\":[]},\"vault\":[null,null,null,null,null,null,null,null],\"missionId\":\"m1\",\"missionsWon\":[\"m1\"],\"mission\":{\"id\":\"m1\",\"wavesDone\":5,\"phase\":\"won\",\"calmLeft\":0,\"heartHp\":800,\"heartRepairing\":false,\"stats\":{\"kills\":18,\"escaped\":0,\"lost\":0,\"time\":38.18333333333245}},\"turretAuto\":{\"0\":true,\"1\":true},\"glider\":{\"state\":\"docked\",\"hp\":120,\"rebuildLeft\":0,\"held\":false},\"priority\":\"defense\",\"checkpoint\":null,\"missionStart\":null}",
  'm2calm': "{\"version\":4,\"savedAt\":1797915319118,\"time\":109.78333333332839,\"energy\":200,\"belt\":[{\"key\":\"windmill:crystal\",\"n\":1},{\"key\":\"pylon:crystal\",\"n\":1},{\"key\":\"turret:glut\",\"n\":1},null,null],\"beltSelected\":0,\"dropped\":[{\"key\":\"pylon:glut\",\"x\":2.414814565722671,\"y\":1.5607000270905242,\"z\":0.6470476127563006,\"reward\":true},{\"key\":\"vault:crystal\",\"x\":1.573300977624593,\"y\":1.6142359188729278,\"z\":1.9428649036424277,\"reward\":true},{\"key\":\"hailTower:crystal\",\"x\":0.13083989060735993,\"y\":1.761189143401233,\"z\":2.4965738368864345,\"reward\":true}],\"collected\":[\"N1\"],\"crystalReturns\":[],\"sockets\":[{\"id\":0,\"state\":\"ready\",\"type\":\"turret\",\"variant\":\"crystal\",\"hp\":300},{\"id\":1,\"state\":\"ready\",\"type\":\"turret\",\"variant\":\"crystal\",\"hp\":300},{\"id\":2,\"state\":\"ready\",\"type\":\"windmill\",\"variant\":\"crystal\",\"hp\":150,\"free\":true},{\"id\":3,\"state\":\"empty\"},{\"id\":4,\"state\":\"ready\",\"type\":\"generator\",\"variant\":\"crystal\",\"hp\":250,\"free\":true},{\"id\":5,\"state\":\"empty\"},{\"id\":6,\"state\":\"empty\"},{\"id\":7,\"state\":\"empty\"}],\"progress\":{\"learned\":{\"beltSlot\":0,\"stack\":0,\"reserve\":1,\"regen\":0,\"windmill\":1,\"generator\":0},\"done\":{\"beltSlot\":0,\"stack\":0,\"reserve\":1,\"regen\":0,\"windmill\":0,\"generator\":0},\"job\":null,\"found\":[]},\"vault\":[null,null,null,null,null,null,null,null],\"missionId\":\"m2\",\"missionsWon\":[\"m1\"],\"mission\":{\"id\":\"m2\",\"wavesDone\":2,\"phase\":\"calm\",\"calmLeft\":86.9833333333335,\"heartHp\":800,\"heartRepairing\":false,\"stats\":{\"kills\":33,\"escaped\":0,\"lost\":0,\"time\":71.59999999999722}},\"turretAuto\":{\"0\":true,\"1\":true},\"glider\":{\"state\":\"docked\",\"hp\":120,\"rebuildLeft\":0,\"held\":false},\"priority\":\"defense\",\"checkpoint\":null,\"missionStart\":{\"version\":4,\"savedAt\":1797915315826,\"time\":38.18333333333245,\"energy\":200,\"belt\":[{\"key\":\"windmill:crystal\",\"n\":1},{\"key\":\"pylon:crystal\",\"n\":1},{\"key\":\"turret:glut\",\"n\":1},null,null],\"beltSelected\":0,\"dropped\":[{\"key\":\"pylon:glut\",\"x\":2.414814565722671,\"y\":1.5607000270905242,\"z\":0.6470476127563006,\"reward\":true},{\"key\":\"vault:crystal\",\"x\":1.573300977624593,\"y\":1.6142359188729278,\"z\":1.9428649036424277,\"reward\":true}],\"collected\":[\"N1\"],\"crystalReturns\":[],\"sockets\":[{\"id\":0,\"state\":\"ready\",\"type\":\"turret\",\"variant\":\"crystal\",\"hp\":300},{\"id\":1,\"state\":\"ready\",\"type\":\"turret\",\"variant\":\"crystal\",\"hp\":300},{\"id\":2,\"state\":\"ready\",\"type\":\"windmill\",\"variant\":\"crystal\",\"hp\":150,\"free\":true},{\"id\":3,\"state\":\"empty\"},{\"id\":4,\"state\":\"ready\",\"type\":\"generator\",\"variant\":\"crystal\",\"hp\":250,\"free\":true},{\"id\":5,\"state\":\"empty\"},{\"id\":6,\"state\":\"empty\"},{\"id\":7,\"state\":\"empty\"}],\"progress\":{\"learned\":{\"beltSlot\":0,\"stack\":0,\"reserve\":1,\"regen\":0,\"windmill\":0,\"generator\":0},\"done\":{\"beltSlot\":0,\"stack\":0,\"reserve\":0,\"regen\":0,\"windmill\":0,\"generator\":0},\"job\":{\"id\":\"reserve\",\"level\":1,\"progress\":0,\"drawn\":0,\"held\":false},\"found\":[]},\"vault\":[null,null,null,null,null,null,null,null],\"missionId\":\"m2\",\"missionsWon\":[\"m1\"],\"mission\":{\"id\":\"m2\",\"wavesDone\":0,\"phase\":\"calm\",\"calmLeft\":150,\"heartHp\":800,\"heartRepairing\":false,\"stats\":{\"kills\":0,\"escaped\":0,\"lost\":0,\"time\":0}},\"turretAuto\":{\"0\":true,\"1\":true},\"glider\":{\"state\":\"docked\",\"hp\":120,\"rebuildLeft\":0,\"held\":false},\"priority\":\"defense\",\"checkpoint\":null,\"missionStart\":null}}",
  'm2attack': "{\"version\":4,\"savedAt\":1797915319323,\"time\":129.78333333332876,\"energy\":200,\"belt\":[{\"key\":\"windmill:crystal\",\"n\":1},{\"key\":\"pylon:crystal\",\"n\":1},{\"key\":\"turret:glut\",\"n\":1},null,null],\"beltSelected\":0,\"dropped\":[{\"key\":\"pylon:glut\",\"x\":2.414814565722671,\"y\":1.5607000270905242,\"z\":0.6470476127563006,\"reward\":true},{\"key\":\"vault:crystal\",\"x\":1.573300977624593,\"y\":1.6142359188729278,\"z\":1.9428649036424277,\"reward\":true},{\"key\":\"hailTower:crystal\",\"x\":0.13083989060735993,\"y\":1.761189143401233,\"z\":2.4965738368864345,\"reward\":true}],\"collected\":[\"N1\"],\"crystalReturns\":[],\"sockets\":[{\"id\":0,\"state\":\"ready\",\"type\":\"turret\",\"variant\":\"crystal\",\"hp\":300},{\"id\":1,\"state\":\"ready\",\"type\":\"turret\",\"variant\":\"crystal\",\"hp\":300},{\"id\":2,\"state\":\"ready\",\"type\":\"windmill\",\"variant\":\"crystal\",\"hp\":150,\"free\":true},{\"id\":3,\"state\":\"empty\"},{\"id\":4,\"state\":\"ready\",\"type\":\"generator\",\"variant\":\"crystal\",\"hp\":250,\"free\":true},{\"id\":5,\"state\":\"empty\"},{\"id\":6,\"state\":\"empty\"},{\"id\":7,\"state\":\"empty\"}],\"progress\":{\"learned\":{\"beltSlot\":0,\"stack\":0,\"reserve\":1,\"regen\":0,\"windmill\":1,\"generator\":0},\"done\":{\"beltSlot\":0,\"stack\":0,\"reserve\":1,\"regen\":0,\"windmill\":0,\"generator\":0},\"job\":null,\"found\":[]},\"vault\":[null,null,null,null,null,null,null,null],\"missionId\":\"m2\",\"missionsWon\":[\"m1\"],\"mission\":{\"id\":\"m2\",\"wavesDone\":2,\"phase\":\"attack\",\"calmLeft\":175,\"heartHp\":800,\"heartRepairing\":false,\"stats\":{\"kills\":33,\"escaped\":0,\"lost\":0,\"time\":91.59999999999609}},\"turretAuto\":{\"0\":true,\"1\":true},\"glider\":{\"state\":\"docked\",\"hp\":120,\"rebuildLeft\":0,\"held\":false},\"priority\":\"defense\",\"checkpoint\":{\"version\":4,\"savedAt\":1797915319126,\"time\":109.79999999999505,\"energy\":200,\"belt\":[{\"key\":\"windmill:crystal\",\"n\":1},{\"key\":\"pylon:crystal\",\"n\":1},{\"key\":\"turret:glut\",\"n\":1},null,null],\"beltSelected\":0,\"dropped\":[{\"key\":\"pylon:glut\",\"x\":2.414814565722671,\"y\":1.5607000270905242,\"z\":0.6470476127563006,\"reward\":true},{\"key\":\"vault:crystal\",\"x\":1.573300977624593,\"y\":1.6142359188729278,\"z\":1.9428649036424277,\"reward\":true},{\"key\":\"hailTower:crystal\",\"x\":0.13083989060735993,\"y\":1.761189143401233,\"z\":2.4965738368864345,\"reward\":true}],\"collected\":[\"N1\"],\"crystalReturns\":[],\"sockets\":[{\"id\":0,\"state\":\"ready\",\"type\":\"turret\",\"variant\":\"crystal\",\"hp\":300},{\"id\":1,\"state\":\"ready\",\"type\":\"turret\",\"variant\":\"crystal\",\"hp\":300},{\"id\":2,\"state\":\"ready\",\"type\":\"windmill\",\"variant\":\"crystal\",\"hp\":150,\"free\":true},{\"id\":3,\"state\":\"empty\"},{\"id\":4,\"state\":\"ready\",\"type\":\"generator\",\"variant\":\"crystal\",\"hp\":250,\"free\":true},{\"id\":5,\"state\":\"empty\"},{\"id\":6,\"state\":\"empty\"},{\"id\":7,\"state\":\"empty\"}],\"progress\":{\"learned\":{\"beltSlot\":0,\"stack\":0,\"reserve\":1,\"regen\":0,\"windmill\":1,\"generator\":0},\"done\":{\"beltSlot\":0,\"stack\":0,\"reserve\":1,\"regen\":0,\"windmill\":0,\"generator\":0},\"job\":null,\"found\":[]},\"vault\":[null,null,null,null,null,null,null,null],\"missionId\":\"m2\",\"missionsWon\":[\"m1\"],\"mission\":{\"id\":\"m2\",\"wavesDone\":2,\"phase\":\"warning\",\"calmLeft\":14.983333333333333,\"heartHp\":800,\"heartRepairing\":false,\"stats\":{\"kills\":33,\"escaped\":0,\"lost\":0,\"time\":71.61666666666389}},\"turretAuto\":{\"0\":true,\"1\":true},\"glider\":{\"state\":\"docked\",\"hp\":120,\"rebuildLeft\":0,\"held\":false},\"priority\":\"defense\",\"checkpoint\":null,\"missionStart\":null},\"missionStart\":{\"version\":4,\"savedAt\":1797915315826,\"time\":38.18333333333245,\"energy\":200,\"belt\":[{\"key\":\"windmill:crystal\",\"n\":1},{\"key\":\"pylon:crystal\",\"n\":1},{\"key\":\"turret:glut\",\"n\":1},null,null],\"beltSelected\":0,\"dropped\":[{\"key\":\"pylon:glut\",\"x\":2.414814565722671,\"y\":1.5607000270905242,\"z\":0.6470476127563006,\"reward\":true},{\"key\":\"vault:crystal\",\"x\":1.573300977624593,\"y\":1.6142359188729278,\"z\":1.9428649036424277,\"reward\":true}],\"collected\":[\"N1\"],\"crystalReturns\":[],\"sockets\":[{\"id\":0,\"state\":\"ready\",\"type\":\"turret\",\"variant\":\"crystal\",\"hp\":300},{\"id\":1,\"state\":\"ready\",\"type\":\"turret\",\"variant\":\"crystal\",\"hp\":300},{\"id\":2,\"state\":\"ready\",\"type\":\"windmill\",\"variant\":\"crystal\",\"hp\":150,\"free\":true},{\"id\":3,\"state\":\"empty\"},{\"id\":4,\"state\":\"ready\",\"type\":\"generator\",\"variant\":\"crystal\",\"hp\":250,\"free\":true},{\"id\":5,\"state\":\"empty\"},{\"id\":6,\"state\":\"empty\"},{\"id\":7,\"state\":\"empty\"}],\"progress\":{\"learned\":{\"beltSlot\":0,\"stack\":0,\"reserve\":1,\"regen\":0,\"windmill\":0,\"generator\":0},\"done\":{\"beltSlot\":0,\"stack\":0,\"reserve\":0,\"regen\":0,\"windmill\":0,\"generator\":0},\"job\":{\"id\":\"reserve\",\"level\":1,\"progress\":0,\"drawn\":0,\"held\":false},\"found\":[]},\"vault\":[null,null,null,null,null,null,null,null],\"missionId\":\"m2\",\"missionsWon\":[\"m1\"],\"mission\":{\"id\":\"m2\",\"wavesDone\":0,\"phase\":\"calm\",\"calmLeft\":150,\"heartHp\":800,\"heartRepairing\":false,\"stats\":{\"kills\":0,\"escaped\":0,\"lost\":0,\"time\":0}},\"turretAuto\":{\"0\":true,\"1\":true},\"glider\":{\"state\":\"docked\",\"hp\":120,\"rebuildLeft\":0,\"held\":false},\"priority\":\"defense\",\"checkpoint\":null,\"missionStart\":null}}",
};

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
/** Ablegen und bis zum angelegten Ereignis fahren */
async function toEvent(page: Page, to: string, kind?: string) {
  expect(await call(page, 'travelTo', to, kind ? { event: kind } : {})).toBe('');
  await call(page, 'advanceTrip', 10000);
  expect(await advUntil(page, "s.voyage.trip && s.voyage.trip.status === 'event' && s.voyage.trip.event.phase === 'active'", 60 * 40, 10)).toBeGreaterThanOrEqual(0);
}
/** Neuladen wie ein Spieler (pagehide speichert in Ruhe/Sieg; im Kampf gilt der Checkpoint). ?test hält die Mission an → fortsetzen. */
async function playerReload(page: Page) {
  await reload(page, SAVEQ);
  await call(page, 'resumeMission');
  await adv(page, 2);
}
const trip = async (page: Page) => (await st(page)).voyage.trip;
const partKey = (s: S) => s.wreck.parts.map((p: S) => `${p.id}:${p.key}${p.taken ? ':genommen' : ''}${p.hooked ? ':Haken' : ''}`);
async function nearPlank(page: Page) {
  const pl = (await st(page)).trader.plank;
  await call(page, 'teleport', pl.x * 0.93, pl.y + 1.2, pl.z * 0.93);
  await adv(page, 60);
}
const passage = async (page: Page) => {
  const s = await st(page), ps = await call(page, 'passageState');
  return { phase: s.mission.phase, wavesDone: s.mission.wavesDone, dist: ps.dist, time: ps.time, gate: ps.gate, drive: ps.drive, guard: ps.guard, skipped: ps.skipped, node: s.voyage.node, wave: s.hud.waveText, hp: s.heart.hp, sail: s.progress.learned.sail };
};

test.describe('QA M5 – Fortschritts-Sicherheit (Neuladen in jeder Phase)', () => {
  test('QA5-1 Reise und Wrack: Karte offen, Ablegen, unterwegs, Beidrehen, Wrack mit Teil am Haken – nichts geht verloren, nichts doppelt', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = await boot(page, SAVEQ + '&fresh');
    await wonFree(page);
    // Karte offen → Neuladen: Karte zu, Stand unverändert
    expect(await call(page, 'mapOpen')).toBe(true);
    expect(await call(page, 'mapTap', 'B')).toBe(true);
    await adv(page, 10);
    await playerReload(page);
    let s = await st(page);
    expect(s.map.open).toBe(false);
    expect(s.mission.phase).toBe('won');
    expect(s.voyage).toMatchObject({ node: 'A', trip: null });
    // Ablegen → Neuladen: Fahrt am Anfang (11.2)
    await call(page, 'teleport', 0, 4, 5);
    await adv(page, 20);
    expect(await call(page, 'travelTo', 'B')).toBe('');
    await adv(page, 120);
    expect((await trip(page)).status).toBe('undocking');
    await playerReload(page);
    let t = await trip(page);
    expect(t).toMatchObject({ leg: 'A-B', status: 'sailing' });
    expect(t.dist).toBeLessThan(1);
    // unterwegs → Neuladen: Strecke ± 0,1 m (zzgl. Echtzeit-Lauf bis stopLoop), gezogene Energie
    await advQ(page, 60 * 20);
    const t0 = await trip(page);
    await playerReload(page);
    t = await trip(page);
    log('QA5-1 unterwegs', { vorher: [t0.dist, t0.drawn], nachher: [t.dist, t.drawn] });
    expect(t.status).toBe('sailing');
    expect(t.dist).toBeGreaterThanOrEqual(t0.dist - 0.1);
    expect(t.dist - t0.dist).toBeLessThan(1);
    expect(t.drawn).toBeGreaterThanOrEqual(t0.drawn - 0.1);
    // Beidrehen (Wrack legt noch an) → Neuladen: Wrack liegt an, erstes Wrack bleibt das erste (wrecksSeen 1)
    await call(page, 'advanceTrip', 10000);
    expect(await advUntil(page, "s.voyage.trip.status === 'event'", 600)).toBeGreaterThanOrEqual(0);
    await adv(page, 60);
    expect((await trip(page)).event.phase).toBe('arrive');
    await playerReload(page);
    s = await st(page);
    expect(s.voyage.trip.status).toBe('event');
    expect(s.voyage.trip.event).toMatchObject({ kind: 'wreck', phase: 'active', first: true });
    expect(s.wreck.parts.length).toBe(W.deckCount + W.driftCount);
    // Deck-Kiste + Treibgut (Zugsegel) am Haken → Neuladen: Kiste bleibt genommen, Treibgut wieder an seinem Platz, Gleiter am Steg
    const deck = s.wreck.parts.find((p: S) => p.kind === 'deck');
    await call(page, 'teleport', deck.x, deck.y + 0.5, deck.z);
    await adv(page, 60);
    await call(page, 'teleport', 0, 4, 5);
    await adv(page, 60);
    const belt0 = (await st(page)).inventory;
    expect(await call(page, 'gliderBoard')).toBe(true);
    await advUntil(page, "s.glider.state === 'flying'", 400);
    const drifts = s.wreck.parts.filter((p: S) => p.kind === 'drift');
    const si = drifts.findIndex((p: S) => p.key === 'kniff:sail');
    expect(await call(page, 'snagDrift', si)).toBe(true);
    await adv(page, 3);
    s = await st(page);
    log('QA5-1 vor Neuladen (Haken)', partKey(s));
    expect(s.wreck.parts.find((p: S) => p.id === drifts[si].id).hooked).toBe(true);
    await playerReload(page);
    s = await st(page);
    log('QA5-1 nach Neuladen (Haken)', partKey(s));
    const sailPart = s.wreck.parts.find((p: S) => p.id === drifts[si].id);
    expect(sailPart).toMatchObject({ hooked: false, taken: false });
    expect(Math.hypot(sailPart.x - drifts[si].x, sailPart.y - drifts[si].y, sailPart.z - drifts[si].z)).toBeLessThan(0.05);
    expect(s.wreck.parts.find((p: S) => p.id === deck.id).taken).toBe(true);
    expect(s.inventory).toEqual(belt0);
    expect(s.glider.state).toBe('docked');
    expect(s.progress.learned.sail).toBe(0);
    // Zugsegel abliefern, Neuladen: gelernt bleibt 1, Rolle nicht doppelt
    await call(page, 'teleport', 0, 4, 5);
    await adv(page, 30);
    expect(await call(page, 'gliderBoard')).toBe(true);
    await advUntil(page, "s.glider.state === 'flying'", 400);
    expect(await call(page, 'snagDrift', si)).toBe(true);
    await call(page, 'gliderHome');
    expect(await advUntil(page, 's.progress.learned.sail > 0', 60 * 90, 10)).toBeGreaterThanOrEqual(0);
    await advUntil(page, "s.mode === 'foot'", 60 * 10, 10);
    await playerReload(page);
    s = await st(page);
    expect(s.progress.learned.sail).toBe(1);
    expect(s.wreck.parts.find((p: S) => p.id === drifts[si].id).taken).toBe(true);
    expect(errors).toEqual([]);
  });

  test('QA5-2 Händler und Hinterhalt: Neuladen mitten im Handel (Zähler bleiben, kein zweites Verkaufs-Kontingent), Vorwarnung, Angriff, nach der Plünderung', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = await boot(page, SAVEQ + '&fresh');
    await wonFree(page);
    await call(page, 'giveRelic', 'windmill', 'crystal', 4);
    await call(page, 'giveRelic', 'turret', 'glut', 2);
    await call(page, 'learnKniff', 'regen');
    await toEvent(page, 'C');
    await call(page, 'setEnergy', 0);
    await nearPlank(page);
    expect(await call(page, 'traderOpen')).toBe(true);
    await adv(page, 2);
    for (let i = 0; i < 2; i++) { expect(await call(page, 'traderTap', 0)).toBe(true); await adv(page, 2); }
    let s = await st(page);
    expect(s.trader.sold).toBe(2);
    const e2 = s.energy.stored, inv2 = s.inventory;
    // Fertigteil: zweiter Schritt (Relikt wählen) offen → Neuladen
    const pi = s.trader.rows.findIndex((r: S) => r.kind === 'part');
    expect(await call(page, 'traderTap', pi)).toBe(true);
    await adv(page, 2);
    expect((await st(page)).trader.giving).toBe('part');
    await playerReload(page);
    s = await st(page);
    expect(s.voyage.trip.event).toMatchObject({ kind: 'trader', sold: 2, bought: false, part: false });
    expect(s.inventory).toEqual(inv2);
    expect(s.energy.stored).toBeGreaterThanOrEqual(e2 - 0.5);
    // Ausnutzen über Neuladen: nur noch 1 Verkauf möglich (sellMax 3 je Besuch)
    await call(page, 'setEnergy', 0);
    await nearPlank(page);
    expect(await call(page, 'traderOpen')).toBe(true);
    await adv(page, 2);
    expect(await call(page, 'traderTap', 0)).toBe(true);
    await adv(page, 2);
    s = await st(page);
    expect(s.trader.sold).toBe(TUNING.travel.trader.sellMax);
    expect(s.trader.rows.filter((r: S) => r.kind === 'sell').every((r: S) => !r.enabled)).toBe(true);
    await playerReload(page);
    expect((await trip(page)).event.sold).toBe(TUNING.travel.trader.sellMax);
    expect(await call(page, 'continueTrip')).toBe('');
    await call(page, 'advanceTrip', 10000);
    await advUntil(page, '!s.voyage.trip', 60 * 40, 10);
    // Hinterhalt C–D: Neuladen in Vorwarnung und Angriff → Vorwarnung beginnt neu; nach Plünderung → bleibt geplündert
    await call(page, 'teleport', 0, 4, 5);
    await adv(page, 20);
    await call(page, 'setEnergy', (await st(page)).energy.capacity);
    expect(await call(page, 'travelTo', 'D', { event: 'ambush' })).toBe('');
    await call(page, 'advanceTrip', 10000);
    expect(await advUntil(page, 's.mission.side', 60 * 60, 5)).toBeGreaterThanOrEqual(0);
    await playerReload(page);
    s = await st(page);
    expect(s.mission.side).toBeTruthy();
    expect(s.mission.phase).toBe('warning');
    await advUntil(page, "s.mission.phase === 'attack'", 60 * 20, 5);
    await advQ(page, 60 * 5);
    await playerReload(page);
    s = await st(page);
    expect(s.mission.phase).toBe('warning');
    expect(s.mission.timer).toBeGreaterThan(A.warningTime - 1);
    expect(s.enemies.length).toBe(0);
    await advUntil(page, "s.mission.phase === 'attack'", 60 * 20, 5);
    await advQ(page, 60 * 2);
    const e0 = (await st(page)).energy.stored;
    await call(page, 'damageHeart', 1e6);
    await adv(page, 3);
    s = await st(page);
    expect(s.voyage.trip.event.outcome).toBe('plundered');
    const e1 = s.energy.stored;
    expect(e1).toBeLessThan(e0);
    await playerReload(page);
    s = await st(page);
    log('QA5-2 nach Plünderung + Neuladen', { e0, e1, e: s.energy.stored, phase: s.mission.phase, trip: s.voyage.trip.status, ev: s.voyage.trip.event.phase });
    expect(s.mission.side).toBeNull();
    expect(s.mission.phase).toBe('won');
    expect(s.voyage.trip.status).toBe('sailing');
    expect(s.energy.stored).toBeLessThan(e1 + 2);
    expect(errors).toEqual([]);
  });

  test('QA5-3 Passage: Neuladen vor dem Tor, in der Vorwarnung, am Tor, nach Niederlage, nach dem Tor, nach dem Sieg; „Mission neu beginnen“ → an D', async ({ page }) => {
    test.skip(CI, 'lange Simulation');
    test.setTimeout(300_000);
    const errors = await boot(page, SAVEQ + '&fresh');
    await m2Won(page);
    expect(await call(page, 'mapOpen')).toBe(true);
    expect(await call(page, 'mapTap', 'E')).toBe(true);
    expect(await call(page, 'mapConfirm')).toBe('');
    await adv(page, 2);
    await call(page, 'setDrive', 'drift');
    await advQ(page, 60 * 15);
    let p0 = await passage(page);
    await playerReload(page);
    let p = await passage(page);
    log('QA5-3 Ruhe', { p0, p });
    expect(p).toMatchObject({ phase: 'calm', drive: 'drift', gate: 0 });
    expect(Math.abs(p.dist - p0.dist)).toBeLessThan(0.5);
    expect(Math.abs(p.time - p0.time)).toBeLessThan(0.2);
    // Vorwarnung W1 → Checkpoint
    await advUntil(page, "s.mission.phase === 'warning'", 60 * 60, 10);
    p0 = await passage(page);
    await playerReload(page);
    p = await passage(page);
    expect(p.phase).toBe('warning');
    expect(Math.abs(p.time - p0.time)).toBeLessThan(0.3);
    await advUntil(page, "s.mission.phase === 'attack'", 60 * 30, 10);
    await finishWave(page);
    await advQ(page, 60 * 30);
    // Ruhe nach W1: Fahrzeit (bestimmt die Torwache) überlebt das Neuladen – kein Zurücksetzen der Verfolger
    p0 = await passage(page);
    await playerReload(page);
    p = await passage(page);
    expect(p.wavesDone).toBe(1);
    expect(Math.abs(p.time - p0.time)).toBeLessThan(0.3);
    // bis zum Tor
    for (let i = 0; i < 40; i++) {
      const s = await st(page);
      if (s.voyage.trip?.gate === 1) break;
      if (s.mission.phase === 'attack') await finishWave(page);
      await call(page, 'advanceTrip', 10000);
      await advQ(page, 60 * 3);
    }
    await advQ(page, 60 * 7);
    p0 = await passage(page);
    expect(p0.gate).toBe(1);
    await playerReload(page);
    p = await passage(page);
    log('QA5-3 Tor', { p0, p });
    expect(p.gate).toBe(1);
    expect(p.dist).toBeCloseTo(M3.gateAt, 0);
    expect(p.guard.gateT).toBeCloseTo(p0.guard.gateT, 1);
    // Torwelle: Niederlage → Neuladen → Torwelle beginnt neu (Herz aus dem Checkpoint)
    for (let i = 0; i < 40; i++) {
      const s = await st(page);
      if (s.mission.phase === 'attack' && s.mission.wavesDone === M3.list.length) break;
      if (s.mission.phase === 'attack') await finishWave(page);
      await advQ(page, 60 * 3);
    }
    await call(page, 'damageHeart', 1e7);
    await advUntil(page, 's.hud.panelButtons.length > 0', 60 * 10, 10);
    expect((await st(page)).hud.panelButtons).toEqual([`Welle ${M3.list.length + 1} wiederholen`, 'Mission neu beginnen']);
    await playerReload(page);
    p = await passage(page);
    expect(p).toMatchObject({ phase: 'warning', gate: 1, wavesDone: M3.list.length });
    expect(p.hp).toBe(TUNING.heart.hp);
    await advUntil(page, "s.mission.phase === 'attack'", 60 * 30, 10);
    await page.evaluate(() => { const d = (window as any).__driftholm; for (let k = 0; k < 600 && d.state().mission.phase === 'attack'; k++) { d.setHeartHp(1e9); d.killAllEnemies(); d.advanceQuiet(10, 1 / 60); } }); // eslint-disable-line @typescript-eslint/no-explicit-any
    p0 = await passage(page);
    expect(p0.gate).toBe(2);
    await playerReload(page);
    p = await passage(page);
    expect(p).toMatchObject({ gate: 2, phase: 'calm', sail: p0.sail });
    // Sieg in E → Neuladen: an E, gewonnen
    expect(await advUntil(page, "s.mission.phase === 'won'", 60 * 120, 10)).toBeGreaterThanOrEqual(0);
    await adv(page, 2);
    await playerReload(page);
    let s = await st(page);
    expect(s.voyage.node).toBe('E');
    expect(s.mission).toMatchObject({ id: 'm3', phase: 'won' });
    expect(s.mission.missionsWon).toContain('m3');
    expect(s.voyage.trip).toBeNull();
    expect(errors).toEqual([]);
  });

  test('QA5-4 Migration aus echten v4-Ständen (main): M1 gewonnen → A, M2 Ruhe → D mit Mooszahn-Relikten an A, M2 Angriff → Checkpoint; Neubeginn M2 = Startstand an D', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await boot(page);
    for (const key of ['m1won', 'm2calm', 'm2attack']) {
      const raw = JSON.parse(V4[key]);
      // erst eine Seite ohne Speichern laden (sonst überschreibt pagehide den eingesetzten Stand)
      await reload(page, '?test&webgl');
      await page.evaluate((r) => localStorage.setItem('driftholm.save.v1', r), V4[key]);
      await reload(page, SAVEQ);
      await adv(page, 2);
      const s = await st(page);
      const saved = JSON.parse((await page.evaluate(() => localStorage.getItem('driftholm.save.v1')))!);
      const socks = (await call(page, 'sockets')).map((q: S) => `${q.state}:${q.type}:${q.variant}`);
      const relics = await call(page, 'relics');
      log(`QA5-4 ${key}`, { phase: s.mission.phase, id: s.mission.id, voyage: { node: s.voyage.node, visited: s.voyage.visited, legs: s.voyage.legsDone }, ver: saved.version, ms: saved.missionStart?.voyage?.node, cp: saved.checkpoint?.voyage?.node, inv: s.inventory, job: s.progress.job });
      // resaved als aktuelle Version (verschachtelt; M5: 5, M7: 6)
      expect(saved.version).toBe(TUNING.save.version);
      expect(saved.voyage.node).toBe(raw.missionId === 'm2' ? 'D' : 'A');
      if (raw.missionStart) expect(saved.missionStart.voyage.node).toBe('D');
      if (raw.checkpoint) expect(saved.checkpoint.voyage.node).toBe('D');
      // Bauten, Gürtel, Kniffe, Funde unverändert
      const rawSock = (raw.sockets as S[]).map((q: S) => `${q.state ?? (q.type ? 'ready' : 'empty')}`);
      expect(socks.filter((x: string) => x.startsWith('ready')).length).toBe(rawSock.filter((x: string) => x === 'ready').length);
      for (const sl of raw.belt as S[]) if (sl) expect(s.inventory[sl.key]).toBeGreaterThanOrEqual(sl.n);
      expect(s.progress.learned.reserve).toBe(raw.progress.learned.reserve);
      expect(relics.find((r: S) => r.id === 'N1').collected).toBe(true);
      expect(relics.find((r: S) => r.id === 'N2').collected).toBe(false);
      if (key === 'm1won') {
        expect(s.mission).toMatchObject({ id: 'm1', phase: 'won' });
        expect(s.voyage).toMatchObject({ node: 'A', visited: ['A'], legsDone: [] });
        expect(s.progress.job?.id).toBe('reserve');
      } else {
        expect(s.mission.id).toBe('m2');
        expect(s.voyage).toMatchObject({ node: 'D', visited: ['A', 'D'], legsDone: [] });
        expect(s.mission.phase).toBe(key === 'm2calm' ? 'calm' : 'warning');
        expect(s.mission.wavesDone).toBe(2);
        // Karte: Mooszahn zeigt die zwei offenen Relikte (N2, N3), Ablegen gesperrt (Mission läuft)
        await call(page, 'teleport', 0, 4, 5);
        await adv(page, 20);
        expect(await call(page, 'mapOpen')).toBe(true);
        await adv(page, 15);
        const counts = await page.evaluate(() => [...document.querySelectorAll('#skymap .sm-count')].map((e) => e.textContent));
        expect(counts[0]).toBe('2 Relikte');
        expect((await call(page, 'mapState')).block).toBe('Erst die Mission abschließen');
        if (key === 'm2calm') await page.screenshot({ path: `${SHOTS}/m5qa-migration-karte.png` });
        await call(page, 'mapClose');
      }
    }
    // Neubeginn M2 nach Migration: Startstand an D
    await call(page, 'resumeMission');
    await advUntil(page, "s.mission.phase === 'attack'", 60 * 30, 10);
    await call(page, 'damageHeart', 1e7);
    await advUntil(page, 's.hud.panelButtons.length > 0', 60 * 10, 10);
    expect(await call(page, 'defeatChoice', 'restart')).toBe(true);
    await adv(page, 2);
    const s = await st(page);
    expect(s.mission).toMatchObject({ id: 'm2', phase: 'calm', wavesDone: 0 });
    expect(s.voyage.node).toBe('D');
    expect(errors).toEqual([]);
  });
});

test.describe('QA M5 – Randfälle', () => {
  test('QA5-5 Wrack: Gleiter zerstört mit Treibgut am Haken (zurück in 4 s), Gürtel voll beim Bergen, Zugsegel bei vollem Gürtel, Fanghaken im echten Flug (3,5 m)', async ({ page }) => {
    test.skip(CI, 'lange Simulation');
    test.setTimeout(240_000);
    const errors = await boot(page);
    await wonFree(page);
    await toEvent(page, 'B');
    let s = await st(page);
    const home = s.wreck.parts.find((p: S) => p.id === 'drift1');
    expect(await call(page, 'gliderBoard')).toBe(true);
    await advUntil(page, "s.glider.state === 'flying'", 400);
    expect(await call(page, 'snagDrift', 1)).toBe(true);
    await adv(page, 3);
    expect((await st(page)).wreck.parts.find((p: S) => p.id === 'drift1').hooked).toBe(true);
    expect(await call(page, 'gliderDestroy')).toBe(true);
    // Rückkehr in snag.returnTime (4 s) ± 1 Frame an den Platz
    let back = -1;
    for (let f = 1; f <= 300; f++) {
      await advQ(page, 1);
      const p = (await st(page)).wreck.parts.find((q: S) => q.id === 'drift1');
      if (Math.hypot(p.x - home.x, p.y - home.y, p.z - home.z) < 0.01) { back = f; break; }
    }
    log('QA5-5 Rückkehr nach Frames', back);
    expect(back / 60).toBeGreaterThan(GL.snag.returnTime - 0.2);
    expect(back / 60).toBeLessThanOrEqual(GL.snag.returnTime + 2 / 60);
    // Gürtel voll (ohne Truhe): Deck-Kiste bleibt liegen, Hinweis
    await advUntil(page, "s.mode === 'foot' && !s.player.dead", 60 * 20, 10);
    for (const k of ['windmill:crystal', 'generator:crystal', 'pylon:crystal', 'turret:crystal', 'hailTower:crystal']) { const [t, v] = k.split(':'); await call(page, 'giveRelic', t, v, 3); }
    s = await st(page);
    const deck = s.wreck.parts.find((p: S) => p.kind === 'deck');
    const inv0 = s.inventory;
    await call(page, 'teleport', deck.x, deck.y + 0.5, deck.z);
    await adv(page, 60);
    s = await st(page);
    expect(s.wreck.parts.find((p: S) => p.id === deck.id).taken).toBe(false);
    expect(s.inventory).toEqual(inv0);
    expect(s.hud.toast).toMatch(/Gürtel voll/);
    // Zugsegel-Rolle bei vollem Gürtel: Kniff wird trotzdem gelernt
    await call(page, 'teleport', 0, 4, 5);
    await adv(page, 60);
    await advUntil(page, "s.glider.state === 'docked'", 60 * 40, 10);
    expect(await call(page, 'gliderBoard')).toBe(true);
    await advUntil(page, "s.glider.state === 'flying'", 400);
    // Fanghaken im echten Flug: Vorbeiflug mit seitlichem Abstand 3,8 / 3,6 m → nicht; 3,3 m → am Haken
    const sail = (await st(page)).wreck.parts.find((p: S) => p.key === 'kniff:sail');
    const res: S[] = [];
    for (const off of [3.8, 3.6, 3.3]) {
      const ang = 0.7, fx = -Math.sin(ang), fz = -Math.cos(ang);
      await call(page, 'gliderPose', { x: sail.x - fx * 25 - fz * off, y: sail.y, z: sail.z - fz * 25 + fx * off, yaw: ang, pitch: 0, bank: 0, speed: 12, targetSpeed: 12 });
      let minD = 1e9, hooked = false;
      for (let i = 0; i < 180 && !hooked; i++) {
        await adv(page, 1);
        const q = await st(page);
        hooked = q.wreck.parts.find((z: S) => z.id === sail.id).hooked;
        minD = Math.min(minD, Math.hypot(q.glider.x - sail.x, q.glider.y - sail.y, q.glider.z - sail.z));
      }
      res.push({ off, minD: +minD.toFixed(2), hooked });
    }
    log('QA5-5 Vorbeiflüge', res);
    expect(res.map((r) => r.hooked)).toEqual([false, false, true]);
    expect(await call(page, 'gliderHome')).toBe(true);
    expect(await advUntil(page, 's.progress.learned.sail > 0', 60 * 90, 10)).toBeGreaterThanOrEqual(0);
    s = await st(page);
    expect(s.progress.learned.sail).toBe(1);
    expect(s.wreck.parts.find((p: S) => p.id === sail.id).taken).toBe(true);
    expect(errors).toEqual([]);
  });

  test('QA5-6 Hinterhalt bei niedrigem Herz (10 %): keine Plünderung ohne Treffer; Händler-Zeile „Leb wohl“ auf dem Floß', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await boot(page);
    await wonFree(page);
    await call(page, 'setHeartHp', TUNING.heart.hp * 0.1);
    expect(await call(page, 'travelTo', 'B', { event: 'ambush' })).toBe('');
    await call(page, 'advanceTrip', 10000);
    await advUntil(page, "s.mission.side && s.mission.phase === 'attack'", 60 * 80, 5);
    // die ersten 20 s Angriff: noch kein Treffer → kein Plündern (Review R2)
    await advQ(page, 60 * 20);
    let s = await st(page);
    expect(s.mission.side).toBeTruthy();
    expect(s.heart.hp).toBeCloseTo(TUNING.heart.hp * 0.1, 3);
    for (let i = 0; i < 30 && (await st(page)).mission.side; i++) { await call(page, 'killAllEnemies'); await advQ(page, 60 * 4); }
    s = await st(page);
    expect(s.voyage.trip.event.outcome).toBe('won');
    await advUntil(page, "s.voyage.trip && s.voyage.trip.status === 'sailing'", 60 * 10, 10);
    await call(page, 'advanceTrip', 10000);
    await advUntil(page, '!s.voyage.trip', 60 * 40, 10);
    // Händler B–C: Figur auf dem Floß, „Leb wohl“ → bleibt (Hinweis), Fahrt geht nicht los
    await call(page, 'teleport', 0, 4, 5);
    await adv(page, 20);
    await toEvent(page, 'C', 'trader');
    s = await st(page);
    const r = s.trader.raft, pl = s.trader.plank, L = Math.hypot(r.x - pl.x, r.z - pl.z);
    await call(page, 'teleport', pl.x + ((r.x - pl.x) / L) * 2.9, 2, pl.z + ((r.z - pl.z) / L) * 2.9);
    await adv(page, 60);
    await tap(page, 'KeyE');
    await adv(page, 3);
    s = await st(page);
    expect(s.trader.open).toBe(true);
    const ci = s.trader.rows.findIndex((q: S) => q.kind === 'continue');
    log('QA5-6 Zeile auf dem Floß', s.trader.rows[ci]);
    expect(await call(page, 'traderTap', ci)).toBe(true);
    const hint0 = await page.locator('#hint').innerText();
    await adv(page, 3);
    const hint3 = await page.locator('#hint').innerText();
    s = await st(page);
    log('QA5-6 Hinweis nach dem Tipp (sofort / 3 Frames)', { hint0, hint3, toast: s.hud.toast, row: s.trader.rows[ci] });
    // Fahrt geht nicht los (Figur nicht auf der Heimatinsel); F10 (behoben): Zeile ausgegraut mit Grund wie die Wrack-Zeile (R22)
    expect(s.voyage.trip.status).toBe('event');
    expect(s.trader.rows[ci]).toMatchObject({ enabled: false, reason: 'Erst auf die eigene Insel zurück' });
    expect(errors).toEqual([]);
  });

  test('QA5-7 F1: nach der Plünderung fallen nachfliegende Bomben weiter – das Herz sinkt unter 20 % bis auf 1 HP', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await boot(page);
    await wonFree(page);
    expect(await call(page, 'travelTo', 'B', { event: 'ambush' })).toBe('');
    await call(page, 'advanceTrip', 10000);
    await advUntil(page, "s.mission.side && s.mission.phase === 'attack'", 60 * 80, 5);
    // passiv: niemand am Turm, Automatik wehrt ab; Speicher läuft leer, Bomber treffen
    const out = await page.evaluate(() => {
      const d = (window as any).__driftholm; // eslint-disable-line @typescript-eslint/no-explicit-any
      let minAfter = Infinity, plunderedAt = -1;
      for (let k = 0; k < 60 * 200; k++) {
        d.advanceQuiet(1, 1 / 60);
        const s = d.state();
        if (plunderedAt < 0 && s.voyage.trip?.event?.outcome === 'plundered') plunderedAt = k;
        if (plunderedAt >= 0) minAfter = Math.min(minAfter, s.heart.hp);
        if (plunderedAt >= 0 && k - plunderedAt > 60 * 10) break;
        if (!s.mission.side && plunderedAt < 0) break;
      }
      return { plunderedAt, minAfter, toast: d.state().hud.toast };
    });
    log('QA5-7 Plünderung', out);
    expect(out.plunderedAt).toBeGreaterThanOrEqual(0);
    await page.screenshot({ path: `${SHOTS}/m5qa-pluenderung-herz.png` });
    expect(errors).toEqual([]);
    expect(out.minAfter).toBeGreaterThanOrEqual(A.plunderAt * TUNING.heart.hp - 0.5);
  });

  test('QA5-8 F2: Plünder-Toast bei leerem Speicher meldet „plündern 0 E“', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await boot(page);
    await wonFree(page);
    expect(await call(page, 'travelTo', 'B', { event: 'ambush' })).toBe('');
    await call(page, 'advanceTrip', 10000);
    await advUntil(page, "s.mission.side && s.mission.phase === 'attack'", 60 * 80, 5);
    await call(page, 'setEnergy', 1);
    await call(page, 'damageHeart', TUNING.heart.hp);
    await adv(page, 3);
    const s = await st(page);
    log('QA5-8 Toast', s.hud.toast);
    expect(s.voyage.trip.event.outcome).toBe('plundered');
    expect(errors).toEqual([]);
    expect(s.hud.toast).not.toMatch(/plündern 0 E/);
    // F2 (behoben): Toast nennt genau, was weg ist (Energie und/oder ein Relikt) oder dass nichts zu holen war
    expect(s.hud.toast).toMatch(/^Die Räuber (plündern (\d+ E und 1 \S+|\d+ E und drehen ab|1 \S+ und drehen ab)|finden nichts und drehen ab)$/);
  });
});

test.describe('QA M5 – Zeit, Hebel, Rückfahrt, Torwache', () => {
  test('QA5-9 Zeitskala/Pause in Fahrt und Ereignis, Fahrthebel per C und Gamepad R3 nach dem Sieg, Rückfahrt E→D→B→A ohne Mission und ohne doppelte Ereignisse', async ({ page }) => {
    test.skip(CI, 'lange Simulation');
    test.setTimeout(300_000);
    await fakePad(page);
    const errors = await boot(page);
    await wonFree(page);
    // Fahrt: 3× erlaubt, Pause hält die Fahrt an, Zeitlupe erlaubt
    expect(await call(page, 'travelTo', 'B', { event: 'calm' })).toBe('');
    await advQ(page, 60 * 9);
    expect(await call(page, 'setTimeScale', 'fast', { instant: true })).toBe(true);
    let d0 = (await trip(page)).dist;
    await adv(page, 60);
    const fastM = (await trip(page)).dist - d0;
    expect(await call(page, 'setTimeScale', 'normal', { instant: true })).toBe(true);
    d0 = (await trip(page)).dist;
    await adv(page, 60);
    const normM = (await trip(page)).dist - d0;
    log('QA5-9 Strecke je Sekunde Echtzeit', { fast: fastM, normal: normM });
    expect(fastM / normM).toBeGreaterThan(2.8);
    await tap(page, 'KeyP');
    d0 = (await trip(page)).dist;
    await adv(page, 120);
    expect((await trip(page)).dist).toBe(d0);
    await tap(page, 'KeyP');
    expect(await call(page, 'setTimeScale', 'slow')).toBe(true);
    await adv(page, 30);
    await call(page, 'setTimeScale', 'normal', { instant: true });
    await call(page, 'advanceTrip', 10000);
    await advUntil(page, '!s.voyage.trip', 60 * 40, 10);
    // Hebel vor Mission 3: C ohne Wirkung, kein Hebel
    await tap(page, 'KeyC');
    expect((await st(page)).voyage).toMatchObject({ drive: 'cruise', driveUnlocked: false, driveVisible: false });
    await page.evaluate(() => { const d = (window as any).__driftholm; d.travelTo('D', { instant: true }); }); // eslint-disable-line @typescript-eslint/no-explicit-any
    await call(page, 'startWave', 6, { skipWarning: true });
    await adv(page, 2);
    await finishWave(page);
    await advQ(page, 60 * 8);
    await call(page, 'victoryChoice', 'continue');
    await call(page, 'teleport', 0, 4, 5);
    await adv(page, 30);
    // Passage schnell gewinnen
    expect(await call(page, 'travelTo', 'E')).toBe('');
    // 3× in der Ruhe der Passage, Vorwarnung schaltet auf 1×
    expect(await call(page, 'setTimeScale', 'fast', { instant: true })).toBe(true);
    await advUntil(page, "s.mission.phase === 'warning'", 60 * 60, 5);
    await adv(page, 5);
    expect((await st(page)).timeScale.step).toBe('normal');
    for (let i = 0; i < 80; i++) {
      const s = await st(page);
      if (s.mission.phase === 'won') break;
      if (s.mission.phase === 'attack') await call(page, 'killAllEnemies');
      await call(page, 'setEnergy', s.energy.capacity);
      await call(page, 'setHeartHp', 1e9);
      if (s.voyage.trip?.status === 'sailing') await call(page, 'advanceTrip', 10000);
      await advQ(page, 60 * 5);
    }
    expect((await st(page)).mission.phase).toBe('won');
    await adv(page, 2);
    await call(page, 'victoryChoice', 'continue');
    await call(page, 'teleport', 0, 4, 5);
    await adv(page, 30);
    // Hebel nach dem Sieg: sichtbar, C und R3 schalten weiter
    await call(page, 'setDrive', 'cruise');
    await tap(page, 'KeyC');
    expect((await st(page)).voyage.drive).toBe('full');
    await padTap(page, 11);
    expect((await st(page)).voyage.drive).toBe('drift');
    // Rückfahrt E→D: gewöhnliche Fahrt, keine Mission, keine Passage
    expect(await call(page, 'travelTo', 'D')).toBe('');
    await advQ(page, 60 * 15);
    let s = await st(page);
    expect(s.mission).toMatchObject({ id: 'm3', phase: 'won' });
    expect(s.voyage.trip.passage).toBe(false);
    await call(page, 'advanceTrip', 10000);
    await advUntil(page, '!s.voyage.trip', 60 * 60, 10);
    // F9 (behoben): an D nach dem Sieg heißt D–E „Passage: befahren …“, ohne „Mission 3“
    expect(await call(page, 'mapOpen')).toBe(true);
    expect(await call(page, 'mapTap', 'E')).toBe(true);
    const info = (await call(page, 'mapState')).info;
    log('QA5-9 Karte D→E nach dem Sieg', info);
    expect(info.lines.join(' ')).toContain('Passage: befahren');
    expect(JSON.stringify(info)).not.toContain('Mission 3');
    expect(info.button).toBe('Ablegen');
    await call(page, 'mapClose');
    // D→B (B–D noch unbefahren: Ereignis), B→A (befahren: keines), A→B (befahren: keines)
    const legs0 = (await st(page)).voyage.legsDone;
    log('QA5-9 befahren vor der Rückfahrt', legs0);
    for (const to of ['B', 'A', 'B']) {
      await call(page, 'teleport', 0, 4, 5);
      await adv(page, 10);
      expect(await call(page, 'travelTo', to)).toBe('');
      const leg = (await trip(page)).leg;
      let heave = false;
      for (let i = 0; i < 30; i++) {
        s = await st(page);
        if (!s.voyage.trip) break;
        if (s.voyage.trip.status === 'event') { heave = true; if (s.mission.side) { await call(page, 'killAllEnemies'); await advQ(page, 60 * 3); continue; } await call(page, 'continueTrip', { confirm: true }); }
        await call(page, 'advanceTrip', 10000);
        await advQ(page, 60 * 5);
      }
      log(`QA5-9 ${leg}`, { heave, wasDone: legs0.includes(leg) });
      if (legs0.includes(leg)) expect(heave).toBe(false);
      s = await st(page);
      expect(s.voyage.node).toBe(to);
      expect(s.mission).toMatchObject({ id: 'm3', phase: 'won' });
      legs0.push(leg);
    }
    expect(errors).toEqual([]);
  });

  test('QA5-10 Torwache lesbar: Wellenzeile nennt die Zahl, Toast vor dem Wachsen und je Stufe, Zeitlupe „+1 in“; Antriebs-Zeile in Fahrt', async ({ page }) => {
    test.skip(CI, 'lange Simulation');
    test.setTimeout(300_000);
    const errors = await boot(page);
    await m2Won(page);
    expect(await call(page, 'travelTo', 'E')).toBe('');
    await call(page, 'setDrive', 'drift');
    const toasts: string[] = [];
    let last = '', shot = false;
    for (let i = 0; i < 1200; i++) {
      const r = await page.evaluate(() => { const d = (window as any).__driftholm; const out: string[] = []; for (let k = 0; k < 30; k++) { const t = d.state().hud.toast; if (t) out.push(t); d.advanceQuiet(1, 1 / 60); } return out; }); // eslint-disable-line @typescript-eslint/no-explicit-any
      for (const t of r) if (t !== last) { toasts.push(t); last = t; }
      const s = await st(page);
      if (!shot && s.mission.phase === 'calm' && /Torwache 19/.test(s.hud.waveText)) {
        shot = true;
        // Antriebs-Zeile der Zeitlupe gibt es nur, solange der Antrieb zieht (Fahrt/Volle Fahrt) – in „Treiben“ fehlt sie: F5
        await call(page, 'setDrive', 'cruise');
        await call(page, 'setTimeScale', 'slow');
        await adv(page, 30);
        const line = await page.locator('#prio .pdrive').evaluate((el) => el.textContent ?? '');
        log('QA5-10 Zeitlupe-Zeile (Fahrt)', line);
        expect(line).toMatch(/Torwache 19 · \+1 in 0:\d\d$/);
        await page.screenshot({ path: `${SHOTS}/m5qa-torwache-zeitlupe-desktop.png` });
        await call(page, 'setDrive', 'drift');
        await call(page, 'setTimeScale', 'normal', { instant: true });
      }
      if (s.mission.phase === 'attack') await call(page, 'killAllEnemies');
      await call(page, 'setEnergy', s.energy.capacity);
      await call(page, 'setHeartHp', 1e9);
      if (s.voyage.trip?.gate === 2) break;
    }
    log('QA5-10 Toasts', toasts);
    const grow = toasts.filter((t) => /Torwache wächst|Verfolger holen auf/.test(t));
    expect(toasts.findIndex((t) => t.startsWith('Die Verfolger holen auf: ab 1:35'))).toBeGreaterThanOrEqual(0);
    expect(grow.length).toBe(1 + M3.gateGrow.max);
    expect(toasts).toContain(`Torwache: ${18 + M3.gateGrow.max} Räuber`);
    expect(errors).toEqual([]);
  });

  test('QA5-10b F5: in „Treiben“ fehlt die Antriebs-Zeile der Zeitlupe samt „Torwache n · +1 in …“', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await boot(page);
    await m2Won(page);
    expect(await call(page, 'travelTo', 'E')).toBe('');
    await call(page, 'setDrive', 'drift');
    await advQ(page, 60 * 12);
    expect(await call(page, 'setTimeScale', 'slow')).toBe(true);
    await adv(page, 30);
    expect((await st(page)).hud.priority.expanded).toBe(true);
    const line = await page.locator('#prio .pdrive').evaluate((el) => el.textContent ?? '');
    log('QA5-10b Zeitlupe-Zeile (Treiben)', JSON.stringify(line));
    await page.screenshot({ path: `${SHOTS}/m5qa-zeitlupe-treiben-desktop.png` });
    expect(errors).toEqual([]);
    expect(line).toContain('Torwache');
  });

  test('QA5-10c F6/F7 (behoben): Desktop-Zeitlupe – die aufgeklappte Weiche liegt unter der (längeren) Wellenzeile der Passage; „Torwache 18 · wächst in m:ss“', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await boot(page);
    await m2Won(page);
    expect(await call(page, 'travelTo', 'E')).toBe('');
    await advQ(page, 60 * 12);
    expect(await call(page, 'setTimeScale', 'slow')).toBe(true);
    await adv(page, 30);
    const wl = (await visibleRects(page, ['#wave-line']))[0];
    const list = (await visibleRects(page, ['#prio .plist']))[0];
    log('QA5-10c', { wave: (await st(page)).hud.waveText, wl, list });
    expect(errors).toEqual([]);
    expect(wl && list).toBeTruthy();
    expect(overlaps(wl, list)).toBe(false);
    // sichtbarer Text der Wellenzeile frei von Liste und Medaillon
    const text = await page.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.getElementById('wave-line')!); const b = r.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height, name: 'wave-text' }; });
    const medal = (await visibleRects(page, ['#heart-medal']))[0];
    expect(overlaps(text, list)).toBe(false);
    expect(overlaps(text, medal)).toBe(false);
    // F7 (behoben): vor dem ersten Wachsen steht die Frist ausgeschrieben in der Wellenzeile und in der Zeitlupe-Zeile
    const s = await st(page);
    expect(s.hud.waveText).toMatch(/Torwache 18 · wächst in \d:\d\d$/);
    expect(await page.locator('#prio .pdrive').evaluate((el) => el.textContent ?? '')).toMatch(/Torwache 18 · wächst in \d:\d\d$/);
  });

  test('QA5-11 F3: „Ankunft in …“ direkt nach dem Tor liegt um mehr als das Doppelte daneben', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await boot(page);
    await m2Won(page);
    expect(await call(page, 'travelTo', 'E')).toBe('');
    await call(page, 'setDrive', 'drift');
    for (let i = 0; i < 80; i++) {
      const s = await st(page);
      if (s.voyage.trip?.gate === 1 && s.mission.phase === 'attack' && s.mission.wavesDone === M3.list.length) break;
      if (s.mission.phase === 'attack') await call(page, 'killAllEnemies');
      await call(page, 'setEnergy', s.energy.capacity);
      await call(page, 'setHeartHp', 1e9);
      if (s.voyage.trip?.status === 'sailing' && s.voyage.trip.gate === 0) await call(page, 'advanceTrip', 10000);
      await advQ(page, 60 * 3);
    }
    // Torwelle Bild für Bild beenden, Anzeige im ersten Bild nach dem Tor lesen
    await page.evaluate(() => { const d = (window as any).__driftholm; for (let k = 0; k < 60 * 300 && d.state().voyage.trip.gate !== 2; k++) { d.setHeartHp(1e9); if (k % 30 === 0) d.killAllEnemies(); d.advanceQuiet(1, 1 / 60); } }); // eslint-disable-line @typescript-eslint/no-explicit-any
    await adv(page, 1);
    const eta0 = (await st(page)).hud.waveText;
    const t0 = (await call(page, 'passageState')).time;
    await advUntil(page, "s.mission.phase === 'won'", 60 * 200, 5);
    const real = (await call(page, 'passageState')).time - t0;
    const m = /Ankunft in (\d+):(\d\d)/.exec(eta0)!;
    const shown = Number(m[1]) * 60 + Number(m[2]);
    log('QA5-11', { eta0, shown, real });
    expect(errors).toEqual([]);
    expect(shown).toBeLessThan(real * 1.5);
  });
});

test.describe('QA M5 – Leistung', () => {
  test('QA5-12 Tick und Bildzeit Ruhe/Fahrt/Torwelle (relativ, SwiftShader); WebGL-Objekte bei sechs Wracks auf drei Teilstücken', async ({ page }) => {
    test.skip(CI, 'lange Simulation');
    test.setTimeout(300_000);
    await page.addInitScript(() => {
      const w = window as any; // eslint-disable-line @typescript-eslint/no-explicit-any
      w.__gl = { buf: 0, tex: 0, vao: 0, prog: 0 };
      const P = WebGL2RenderingContext.prototype as any; // eslint-disable-line @typescript-eslint/no-explicit-any
      const wrap = (c: string, d: string, k: string) => {
        const oc = P[c], od = P[d];
        P[c] = function (...a: unknown[]) { const r = oc.apply(this, a); if (r) w.__gl[k]++; return r; };
        P[d] = function (x: unknown, ...a: unknown[]) { if (x) w.__gl[k]--; return od.call(this, x, ...a); };
      };
      wrap('createBuffer', 'deleteBuffer', 'buf'); wrap('createTexture', 'deleteTexture', 'tex'); wrap('createVertexArray', 'deleteVertexArray', 'vao'); wrap('createProgram', 'deleteProgram', 'prog');
    });
    const gl = () => page.evaluate(() => ({ ...(window as any).__gl })); // eslint-disable-line @typescript-eslint/no-explicit-any
    const tick = () => page.evaluate(() => { const d = (window as any).__driftholm; const t0 = performance.now(); d.advanceQuiet(300, 1 / 60); return (performance.now() - t0) / 300; }); // eslint-disable-line @typescript-eslint/no-explicit-any
    const frames = () => page.evaluate(async () => {
      const d = (window as any).__driftholm; d.startLoop(); // eslint-disable-line @typescript-eslint/no-explicit-any
      await new Promise((r) => setTimeout(r, 500));
      const t: number[] = []; const t0 = performance.now();
      await new Promise<void>((res) => { const f = (now: number) => { t.push(now); if (now - t0 < 3000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
      d.stopLoop();
      const dt = t.slice(1).map((x, i) => x - t[i]);
      return dt.reduce((a, b) => a + b, 0) / dt.length;
    });
    const errors = await boot(page);
    await wonFree(page);
    const R: Record<string, S> = {};
    R.ruhe = { tick: await tick(), frame: await frames() };
    expect(await call(page, 'travelTo', 'C', { event: 'calm' })).toBe('');
    await advQ(page, 60 * 12);
    R.fahrt = { tick: await tick(), frame: await frames() };
    await call(page, 'advanceTrip', 10000);
    await advUntil(page, '!s.voyage.trip', 60 * 40, 10);
    await adv(page, 30);
    const g0 = await gl();
    const after: S[] = [];
    // sechs Wracks auf drei verschiedenen Teilstücken (verschiedene Ereignis-Seeds): C→A→B→C→A→B→C
    for (const to of ['A', 'B', 'C', 'A', 'B', 'C']) {
      await call(page, 'teleport', 0, 4, 5);
      await adv(page, 10);
      expect(await call(page, 'travelTo', to)).toBe('');
      await advQ(page, 60 * 10);
      expect(await call(page, 'forceEvent', 'wreck')).toBe(true);
      await advUntil(page, "s.voyage.trip.event.phase === 'active'", 60 * 20, 10);
      await adv(page, 20);
      await call(page, 'continueTrip', { confirm: true });
      await call(page, 'advanceTrip', 10000);
      await advUntil(page, '!s.voyage.trip', 60 * 40, 10);
      await adv(page, 30);
      after.push(await gl());
    }
    log('QA5-12 WebGL-Objekte', { g0, after });
    // nach dem ersten Wrack (Materialien/Deko einmal angelegt) wächst nichts mehr
    expect(after[5].buf - after[1].buf).toBeLessThanOrEqual(4);
    expect(after[5].tex).toBe(after[1].tex);
    expect(after[5].vao - after[1].vao).toBeLessThanOrEqual(1);
    // Torwelle
    await page.goto('/?test&webgl');
    await page.waitForFunction(() => !!(window as any).__driftholm); // eslint-disable-line @typescript-eslint/no-explicit-any
    await page.evaluate(() => { const d = (window as any).__driftholm; d.stopLoop(); d.advance(60, 1 / 60); d.setSeed(1); }); // eslint-disable-line @typescript-eslint/no-explicit-any
    await m2Won(page);
    expect(await call(page, 'travelTo', 'E')).toBe('');
    await call(page, 'setDrive', 'drift');
    for (let i = 0; i < 60; i++) {
      const s = await st(page);
      if (s.voyage.trip?.gate === 1 && s.mission.wavesDone === M3.list.length && s.mission.phase === 'attack') break;
      if (s.mission.phase === 'attack') await finishWave(page);
      await call(page, 'setEnergy', s.energy.capacity);
      await call(page, 'setHeartHp', 1e9);
      await advQ(page, 60 * 10);
    }
    await page.evaluate(() => { const d = (window as any).__driftholm; for (let k = 0; k < 40; k++) { d.setHeartHp(1e9); d.advanceQuiet(10, 1 / 60); } }); // eslint-disable-line @typescript-eslint/no-explicit-any
    const n = (await st(page)).enemies.length;
    const guard = (await call(page, 'passageState')).guard;
    await call(page, 'setHeartHp', 1e9);
    R.torwelle = { tick: await tick(), frame: await frames(), enemies: n, guard };
    log('QA5-12 Leistung', R);
    expect(n).toBeLessThanOrEqual(24);
    expect(R.torwelle.tick).toBeLessThanOrEqual(1.5);
    expect(R.fahrt.frame / R.ruhe.frame).toBeLessThan(1.3);
    expect(R.torwelle.frame / R.ruhe.frame).toBeLessThan(1.5);
    await page.screenshot({ path: `${SHOTS}/m5qa-torwelle-desktop.png` });
    expect(errors).toEqual([]);
  });
});
