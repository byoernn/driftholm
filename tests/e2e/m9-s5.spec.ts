/**
 * M9 Stufe 5 (docs/specs/M9-glutriff.md 10, 11, 21/22): T9 Mission 10 „Die kalte Esse“ – Ankunft an N beginnt die Mission, Esse
 * erscheint (Leiste mit vier Bälgen, Herd, Atem-Bogen), forgeBreathe öffnet die Bälge, damageForge zerstört sie, Phase 3 (Aufstieg,
 * Herd offen), Sieg ⇒ Erkalten ⇒ Epilog 2 mit Statistik; Flugraum −150 m an N; Speichern/Laden der Esse. T10: Wiederholung nach dem
 * Kapitelende ändert den Kampagnenstand nicht. Aufnahmen (M9_SHOTS=<Verzeichnis>) in m9-s5-shots.spec.ts.
 */
import { test, expect, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { type S, adv, advUntil, boot, call, log, st } from './m3-qa-helpers';

const Q = '?test&webgl';
const F = TUNING.enemies.forge, C2 = TUNING.campaign.chapter2;

/** Kampagne bis Mission 9 gewonnen (am Siegelriff M), dann nach N – die Ankunft beginnt Mission 10 */
export async function startM10(page: Page) {
  expect(await call(page, 'winMission', 'm4')).toBe(true);
  expect(await call(page, 'travelTo', 'H', { instant: true })).toBe('');
  expect(await call(page, 'winMission', 'm9')).toBe(true);
  await adv(page, 4);
  let s: S = await st(page);
  expect(s.voyage.node).toBe('M');
  expect(await call(page, 'travelTo', 'N', { instant: true })).toBe('');
  await adv(page, 10);
  s = await st(page);
  expect(s.voyage.node).toBe('N');
  expect(s.mission.id).toBe('m10');
  expect(s.mission.phase).toBe('calm');
  return s;
}

/** direkt zur Esse (Welle 2, Angriff) */
export async function toForge(page: Page) {
  await call(page, 'setEnemyAI', false);
  await call(page, 'startWave', 2, { skipWarning: true });
  await adv(page, 4);
  const s: S = await st(page);
  expect(s.forge).not.toBeNull();
  expect(s.forge.phase).toBe(2);
  return s;
}

test.describe('M9 Stufe 5: Mission 10 Die kalte Esse', () => {
  test('T9 Esse: Atem, Bälge, Aufstieg, Herd, Erkalten ⇒ Epilog 2', async ({ page }) => {
    test.setTimeout(300_000);
    const errors = await boot(page, Q);
    let s = await startM10(page);
    // Flugraum am Essengrund bis −150 m
    s = await toForge(page);
    log('T9 Esse', { state: s.forge.state, top: s.forge.top, breath: s.forge.breath, reserve: s.forge.reserve, gliderMinY: s.forge.gliderMinY });
    expect(s.forge.gliderMinY).toBe(TUNING.ember.boundsMinY);
    expect(s.forge.reserve).toBe(F.poolSlots);
    expect(s.forge.parts.bN.open).toBe(false);
    expect(s.threat).toBe(true);
    expect(await page.locator('#threat.forge').count()).toBe(1);
    expect(await page.locator('#threat .tp.fx').first().isVisible()).toBe(true);
    // Atem jetzt: Bälge offen (Pool), Leiste „breathe“
    expect(await call(page, 'forgeBreathe')).toBe(true);
    await adv(page, 3);
    s = await st(page);
    expect(s.forge.breath).toBe('breathe');
    expect(s.forge.parts.bN.open).toBe(true);
    expect(s.forge.marks).toBeGreaterThanOrEqual(4);
    expect(await page.locator('#threat.forge.breathe').count()).toBe(1);
    // Balg zerstört ⇒ Toast, Energie
    expect(await call(page, 'damageForge', 'bN', 1e6)).toBe(true);
    await adv(page, 2);
    s = await st(page);
    expect(s.forge.parts.bN.down).toBe(true);
    expect(s.forge.bellowsUp).toBe(3);
    // Phase 3: Aufstieg, Herd offen
    expect(await call(page, 'forgePhase', 3)).toBe(true);
    await adv(page, 2);
    s = await st(page);
    expect(s.forge.phase).toBe(3);
    expect(s.forge.state).toBe('rising');
    expect(await advUntil(page, "s.forge && s.forge.state === 'open'", 60 * (F.riseTime + 2), 30)).toBeGreaterThanOrEqual(0);
    s = await st(page);
    expect(s.forge.parts.core.open).toBe(true);
    expect(s.forge.drawCalls).toBeLessThanOrEqual(8);
    // Schlacke fliegt in Phase 3 (Bomben-Pool, Schlackenmale)
    expect(await advUntil(page, 's.forge && s.forge.slag.thrown > 0', 60 * (F.slag.everyP3 + 1), 30)).toBeGreaterThanOrEqual(0);
    // Sieg ⇒ Erkalten ⇒ Epilog 2
    expect(await call(page, 'chapter2End')).toBe(true);
    await adv(page, 2);
    s = await st(page);
    expect(s.forge.state).toBe('cool');
    expect(await advUntil(page, "s.mission.phase === 'won'", 60 * (F.coolTime + F.crashTime + 5), 30)).toBeGreaterThanOrEqual(0);
    expect(await advUntil(page, "s.hud.overlay === 'epilog2'", 60 * (C2.epilogDelay + 4), 30)).toBeGreaterThanOrEqual(0);
    s = await st(page);
    log('T9 Epilog 2', s.epilog2);
    expect(s.epilog2.title).toBe(C2.title);
    expect(s.epilog2.rows.slice(0, C2.lines.length)).toEqual([...C2.lines]);
    expect(s.epilog2.rows.join(' ')).toContain('Missionen 10/10');
    expect(s.ember.campaign.done).toBe(true);
    expect(await page.locator('#panel').innerText()).toContain(C2.title);
    // „Weiter frei spielen“ schließt die Tafel
    await page.locator('#panel .pn-btn').first().click();
    await adv(page, 3);
    s = await st(page);
    expect(s.hud.overlay).toBe('none');
    expect(errors).toEqual([]);
  });

  test('T9/T10 Speicher: Esse-Stand nach Neuladen, Phase-3-Checkpoint mit Herzboden', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = await boot(page, Q);
    await startM10(page);
    await toForge(page);
    expect(await call(page, 'forgeBreathe')).toBe(true);
    await adv(page, 3);
    expect(await call(page, 'damageForge', 'bE', 200)).toBe(true);
    for (const p of ['bN', 'bS', 'bW']) expect(await call(page, 'damageForge', p, 1e6)).toBe(true);
    await adv(page, 30);
    let s: S = await st(page);
    expect(s.forge.bellowsUp).toBe(1);
    // Treffer-Zeitlupe nach den Balg-Abschüssen: genügend Bilder vorrücken
    expect(await call(page, 'damageForge', 'bE', 1e6)).toBe(true);
    expect(await advUntil(page, 's.forge && s.forge.phase === 3', 120, 5)).toBeGreaterThanOrEqual(0);
    s = await st(page);
    expect(s.forge.phase).toBe(3);
    expect(await call(page, 'save')).toBeTruthy();
    expect(await call(page, 'load')).toBe('loaded');
    await adv(page, 4);
    s = await st(page);
    log('T10 geladen', { id: s.mission.id, phase: s.mission.phase, forge: s.forge && { phase: s.forge.phase, state: s.forge.state, down: s.forge.parts.bN.down } });
    expect(s.mission.id).toBe('m10');
    // Checkpoint Phase 3: Vorwarnung, dann die Esse oben mit offenem Herd, Bälge bleiben zerstört
    expect(await advUntil(page, "s.forge && s.forge.phase === 3 && s.forge.state === 'open'", 60 * (TUNING.waves.warningTime + 4), 30)).toBeGreaterThanOrEqual(0);
    s = await st(page);
    expect(s.forge.parts.bN.down).toBe(true);
    expect(s.forge.parts.core.open).toBe(true);
    expect(s.heart.hp).toBeGreaterThanOrEqual(TUNING.missions.m10.checkpointHeartFloor * TUNING.heart.hp - 1e-6);
    expect(errors).toEqual([]);
  });
});
