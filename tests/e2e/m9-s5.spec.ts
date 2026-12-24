/**
 * M9 Stufe 5 (docs/specs/M9-glutriff.md 10, 11, 21/22): T9 Mission 10 „Die kalte Esse“ – Ankunft an N beginnt die Mission, Esse
 * erscheint (Leiste mit vier Bälgen, Herd, Atem-Bogen), forgeBreathe öffnet die Bälge, damageForge zerstört sie, Phase 3 (Aufstieg,
 * Herd offen), Sieg ⇒ Erkalten ⇒ Epilog 2 mit Statistik; Flugraum −150 m an N; Speichern/Laden der Esse. T10: Wiederholung nach dem
 * Kapitelende ändert den Kampagnenstand nicht. Aufnahmen (M9_SHOTS=<Verzeichnis>) in m9-s5-shots.spec.ts.
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { type S, adv, advUntil, boot, call, log, st } from './m3-qa-helpers';
import { overlap, type R } from './m6-helpers';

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

  test('T9/A27 Wiederholung nach dem Kapitelende: „<Name> erneut“ an N, M, J und L–M; Kampagnenstand bleibt', async ({ page }) => {
    test.setTimeout(300_000);
    const errors = await boot(page, Q);
    await startM10(page);
    await call(page, 'setEnemyAI', false);
    expect(await call(page, 'winMission', 'm10')).toBe(true);
    expect(await call(page, 'chapter2End')).toBe(true);
    expect(await advUntil(page, "s.hud.overlay === 'epilog2'", 60 * (C2.epilogDelay + 4), 30)).toBeGreaterThanOrEqual(0);
    await page.locator('#panel .pn-btn').first().click();
    await adv(page, 3);
    let s: S = await st(page);
    const doneAt = s.ember.campaign.doneAt;
    expect(doneAt).toBeGreaterThan(0);
    expect(s.ember.campaign.done).toBe(true);
    const won = [...s.mission.missionsWon];
    expect(won.length).toBe(10);
    const replayAt = async (node: string, name: string, id: string) => {
      expect(await call(page, 'mapOpen')).toBe(true);
      await adv(page, 10);
      expect(await call(page, 'mapTap', node)).toBe(true);
      await adv(page, 10);
      const ms: S = await call(page, 'mapState');
      log(`A27 ${node}`, ms.info);
      expect(ms.info.button).toBe(`${name} ${C2.replaySuffix}`);
      expect(ms.info.canGo).toBe(true);
      expect(await call(page, 'mapConfirm')).toBe('');
      await adv(page, 10);
      const r: S = await st(page);
      expect(r.mission.id).toBe(id);
      expect(r.ember.campaign.done).toBe(true);
      expect(r.mission.missionsWon).toEqual(won);
      return r;
    };
    // N: Die kalte Esse erneut – zuerst abbrechen (Pause-Menü), Insel wie vorher ohne Strafe
    const e0 = s.energy.stored;
    s = await replayAt('N', TUNING.missions.m10.name, 'm10');
    expect(s.mission.phase).toBe('calm');
    await page.keyboard.down('p'); await adv(page, 2); await page.keyboard.up('p'); await adv(page, 1);
    expect((await st(page)).paused).toBe(true);
    await expect(page.locator('#opt-replay-abort')).toBeVisible();
    await expect(page.locator('#opt-replay-abort')).toHaveText(C2.replayAbort);
    await page.locator('#opt-replay-abort').click();
    await adv(page, 4);
    s = await st(page);
    log('A27 abgebrochen', { id: s.mission.id, phase: s.mission.phase, paused: s.paused, e: s.energy.stored, e0 });
    expect(s.paused).toBe(false);
    expect(s.mission.id).toBe('m10');
    expect(s.mission.phase).toBe('won');
    expect(s.voyage.node).toBe('N');
    expect(s.energy.stored).toBeGreaterThanOrEqual(e0 - 1);
    expect(s.mission.missionsWon).toEqual(won);
    expect(s.ember.campaign.doneAt).toBe(doneAt);
    // erneut; Sieg ⇒ Siegtafel (kein Epilog), nur die feste Energie, doneAt unverändert
    s = await replayAt('N', TUNING.missions.m10.name, 'm10');
    await call(page, 'startWave', 2, { skipWarning: true });
    await adv(page, 4);
    expect(await call(page, 'chapter2End')).toBe(true);
    expect(await advUntil(page, "s.hud.overlay === 'victory'", 60 * (TUNING.enemies.forge.coolTime + TUNING.enemies.forge.crashTime + 6), 30)).toBeGreaterThanOrEqual(0);
    await page.locator('#panel .pn-btn').first().click();
    await adv(page, 3);
    s = await st(page);
    expect(s.ember.campaign.doneAt).toBe(doneAt);
    expect(s.mission.missionsWon).toEqual(won);
    // M: Kalte Siegel erneut
    expect(await call(page, 'travelTo', 'M', { instant: true })).toBe('');
    await adv(page, 4);
    s = await st(page);
    expect(s.mission.id).toBe('m10');
    await replayAt('M', TUNING.missions.m9.name, 'm9');
    expect(await call(page, 'winMission', 'm9')).toBe(true);
    await adv(page, 4);
    // L–M: Aschestrom erneut legt an L ab
    expect(await call(page, 'travelTo', 'L', { instant: true })).toBe('');
    await adv(page, 4);
    s = await st(page);
    expect(s.mission.id).toBe('m9');
    s = await replayAt('M', TUNING.missions.m8.name, 'm8');
    expect(s.voyage.trip).toBeTruthy();
    expect(errors).toEqual([]);
  });
});

/** Element überlappt keine Bedienelemente und liegt im Bild (wie M7 TT2) */
async function noOverlap(page: Page, sel: string, label: string) {
  const boxes = await page.evaluate((sel) => {
    const box = (e: Element) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
    const me = document.querySelector(sel)!;
    const others = ['#belt', '#belt .slot', '#energy-barwrap', '#heart-medal', '#prio', '#touch .tb', '#touch button', '#wave-line', '#time-display', '#wind-pennant', '#gust-touch', '#score-box', '.time-switch', '#drive-lever', '#switch']
      .flatMap((q) => [...document.querySelectorAll(q)])
      .filter((e) => e !== me && !me.contains(e) && !e.contains(me))
      .filter((e) => { const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0 && r.width > 0 && r.height > 0; })
      .map((e) => ({ id: (e.id || e.className || e.tagName).toString().slice(0, 30), ...box(e) }));
    return { me: box(me), others };
  }, sel);
  const vw = page.viewportSize()!;
  expect(boxes.me.w, `${label}: ${sel} sichtbar`).toBeGreaterThan(0);
  expect(boxes.me.x >= -0.5 && boxes.me.x + boxes.me.w <= vw.width + 0.5 && boxes.me.y >= -0.5 && boxes.me.y + boxes.me.h <= vw.height + 0.5, `${label}: ${sel} im Bild`).toBe(true);
  for (const o of boxes.others) expect(overlap(boxes.me as R, o as R), `${label}: ${sel} überlappt ${o.id} ${JSON.stringify([boxes.me, o])}`).toBe(false);
  return boxes.me;
}

const strip = <T extends object>(d: T) => { const { defaultBrowserType: _d, ...rest } = d as T & { defaultBrowserType?: string }; void _d; return rest; };
const P7 = strip(devices['Pixel 7']);
for (const [label, use] of [
  ['pixel7-hoch', P7],
  ['pixel7-quer', strip(devices['Pixel 7 landscape'] ?? { ...devices['Pixel 7'], viewport: { width: 863, height: 360 } })],
  ['640x360', { ...P7, viewport: { width: 640, height: 360 } }],
] as const) {
  test.describe(`M9 Stufe 5 Touch ${label}`, () => {
    test.use(use as object);
    test(`TT2 ${label}: Esse-Leiste und Atem-Bogen überlappen nichts; Epilog-2-Knöpfe ≥ 48 px (A29, A27)`, async ({ page }) => {
      test.setTimeout(240_000);
      const errors = await boot(page, Q);
      await expect(page.locator('#touch')).toHaveClass(/active/);
      await startM10(page);
      await toForge(page);
      expect(await call(page, 'forgeBreathe')).toBe(true);
      await adv(page, 30);
      const bar = await noOverlap(page, '#threat', `${label} Esse-Leiste`);
      const arc = await noOverlap(page, '#threat .br', `${label} Atem-Bogen`);
      log(`TT2 ${label}`, { bar, arc });
      expect(arc.w).toBeGreaterThan(20);
      // Atem-Bogen dicht unter der Leiste, mittig
      expect(arc.y).toBeGreaterThanOrEqual(bar.y + bar.h - 0.5);
      expect(arc.y - (bar.y + bar.h)).toBeLessThanOrEqual(8);
      expect(Math.abs(arc.x + arc.w / 2 - (bar.x + bar.w / 2))).toBeLessThanOrEqual(1);
      await noOverlap(page, '#wave-line', `${label} Wellenzeile`);
      // Hinweis „Die Esse atmet“ liegt nicht über Leiste und Atem-Bogen
      const toast = await page.evaluate(() => { const e = document.querySelector('#toast')!; const r = e.getBoundingClientRect(); return { show: e.classList.contains('show'), x: r.x, y: r.y, w: r.width, h: r.height }; });
      log(`TT2 ${label} Hinweis`, toast);
      expect(toast.show).toBe(true);
      expect(overlap(toast as R, bar as R) || overlap(toast as R, arc as R), `${label}: Hinweis über der Esse-Leiste`).toBe(false);
      // Korrekturrunde: Abstand Hinweis ↔ Atem-Bogen ≥ 8 px (Querformat)
      if (toast.y >= arc.y) expect(toast.y - (arc.y + arc.h), `${label}: Abstand Hinweis ↔ Atem-Bogen`).toBeGreaterThanOrEqual(8);
      // Korrekturrunde (QA M2): im Gleiter – Kontextknopf „Abspringen“ und alle Touch-Knöpfe frei von Leiste, Bogen und Wellenzeile
      expect(await call(page, 'enterGlider')).toBe(true);
      // bis der Start vorbei ist (Kontextknopf erst im Flug)
      expect(await advUntil(page, "s.mode === 'glider' && s.glider && s.glider.state !== 'launching'", 60 * 8, 15)).toBeGreaterThanOrEqual(0);
      await adv(page, 30);
      expect((await st(page)).mode).toBe('glider');
      await noOverlap(page, '#threat', `${label} Gleiter Esse-Leiste`);
      await noOverlap(page, '#threat .br', `${label} Gleiter Atem-Bogen`);
      await noOverlap(page, '#wave-line', `${label} Gleiter Wellenzeile`);
      const ctx = await page.evaluate(() => [...document.querySelectorAll('#touch .tb, #touch button')].filter((e) => { const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0 && r.width > 0; }).map((e) => ({ id: e.id || e.className, t: e.textContent?.trim() ?? '' })));
      log(`TT2 ${label} Gleiter-Knöpfe`, ctx);
      expect(ctx.some((b) => b.t.includes('Abspringen')), `${label}: Kontextknopf Abspringen sichtbar`).toBe(true);
      for (const b of ctx) { const c = b.id.split(' ').find((k) => k.startsWith('tbtn-')); if (c) await noOverlap(page, `#touch .${c}`, `${label} Gleiter ${b.t}`); }
      // Epilog 2: Knöpfe ≥ 48 px, im Bild
      expect(await call(page, 'chapter2End')).toBe(true);
      expect(await advUntil(page, "s.hud.overlay === 'epilog2'", 60 * (F.coolTime + F.crashTime + C2.epilogDelay + 6), 30)).toBeGreaterThanOrEqual(0);
      await adv(page, 60);
      const btns = await page.locator('#panel .pn-btn').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }));
      const vw = page.viewportSize()!;
      expect(btns.length).toBe(2);
      for (const b of btns) { expect(b.h).toBeGreaterThanOrEqual(48); expect(b.y + b.h).toBeLessThanOrEqual(vw.height + 0.5); expect(b.x + b.w).toBeLessThanOrEqual(vw.width + 0.5); }
      expect(overlap(btns[0] as R, btns[1] as R)).toBe(false);
      expect(errors).toEqual([]);
    });
  });
}
