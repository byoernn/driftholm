/**
 * M7 Stufe 4 – E2E (docs/specs/M7-sturmguertel.md 8, 9, 20.2 T6–T9, TT2, TT4): Mission 5 „Auge des Sturms“ mit dem Sturmträger –
 * Ankunft an H (Ruhe 120 s), Vorhut, Auftauchen (Ankunfts-Ruf), Bedrohungs-Leiste, Schwachstellen, Luke nur offen verwundbar,
 * Sturmhülle × hullMul, Segelwerk fällt (Tempo, +40 E, Reserve), Teppich (Bodenkreise), Blitzruf (3 Blitzmale), Phase 3 mit
 * Checkpoint, Speichern/Laden, Absturz, Fracht-/Beuteschirme, Epilog mit zwei Knöpfen, Kampagnenstand, Sturmgürtel danach Stufe 1,
 * Ausblick „Glutriff – folgt“, „Auge des Sturms erneut“. Touch: Leiste überlappt nichts, Epilog-Knöpfe ≥ 48 px.
 * Screenshots `tests/e2e/screenshots/m7-s4-*`.
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { SHOTS, type S, boot, st, adv, advUntil, call, log } from './m3-qa-helpers';
import { overlap, type R } from './m6-helpers';

const M5 = TUNING.missions.m5, CA = TUNING.enemies.carrier;
const strip = <T extends object>(d: T) => { const { defaultBrowserType: _d, ...rest } = d as T & { defaultBrowserType?: string }; void _d; return rest; };
/** M8 Runde 9: ART=neu prüft denselben Ablauf mit dem Sturmträger aus dem Gegner-Bausatz */
const Q = ((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.ART === 'neu') ? '?test&webgl&art=neu' : '?test&webgl';
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};

/** Mission 4 gewonnen, Ankunft am Sturmauge H ⇒ Mission 5 beginnt (Ruhe 120 s) */
async function toEye(page: Page) {
  expect(await call(page, 'winMission', 'm4')).toBe(true);
  expect(await call(page, 'travelTo', 'H', { instant: true })).toBe('');
  await adv(page, 2);
  const s: S = await st(page);
  expect(s.mission.id).toBe('m5');
  expect(s.mission.phase).toBe('calm');
  expect(s.mission.timer).toBeGreaterThan(M5.calmFirst - 2);
  expect(s.storm.region).toBe('storm');
  expect(s.carrier).toBeNull();
  return s;
}

/** Vorhut überspringen und bis zum Kreisflug des Sturmträgers laufen */
async function toCarrier(page: Page) {
  await call(page, 'setMissionPhase', 'attack');
  await adv(page, 2);
  let s: S = await st(page);
  expect(s.hud.waveText).toContain('Vorhut');
  for (let i = 0; i < 20 && s.mission.phase === 'attack'; i++) { await call(page, 'killAllEnemies'); await adv(page, 60); s = await st(page); }
  expect(s.mission.wavesDone).toBe(1);
  await advUntil(page, 's.carrier !== null', 60 * (M5.carrierDelay + 5), 10);
  s = await st(page);
  expect(s.carrier.phase).toBe(2);
  expect(s.audio.lastSounds.map((q: { id: string }) => q.id)).toContain('carrierCall');
  await advUntil(page, "s.carrier.state === 'orbit'", 60 * 40, 10);
  return st(page);
}

/** Kamera zu Fuß auf den Sturmträger richten (Rumpf-Mitte bzw. Teil; Blick leicht nach oben) */
async function lookAtCarrier(page: Page, part = '') {
  const s: S = await st(page);
  const p = part ? s.carrier.parts[part].pos : { x: s.carrier.x, z: s.carrier.z }, pl = s.player;
  await call(page, 'setCameraYaw', Math.atan2(-(p.x - pl.x), -(p.z - pl.z)));
  await call(page, 'setCameraPitch', 0.3);
  await adv(page, 1);
}

/** Element überlappt keine Bedienelemente und liegt im Bild */
async function noOverlap(page: Page, sel: string, label: string) {
  const boxes = await page.evaluate((sel) => {
    const box = (e: Element) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
    const me = document.querySelector(sel)!;
    const others = ['#belt', '#belt .slot', '#energy-barwrap', '#heart-medal', '#prio', '#touch .tb', '#touch button', '#wave-line', '#time-display', '#wind-pennant', '#gust-touch', '#score-box', '.time-switch']
      .flatMap((q) => [...document.querySelectorAll(q)])
      .filter((e) => e !== me && !me.contains(e) && !e.contains(me))
      .filter((e) => { const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0 && r.width > 0 && r.height > 0; })
      .map((e) => ({ id: (e.id || e.className || e.tagName).toString().slice(0, 30), ...box(e) }));
    return { me: box(me), others };
  }, sel);
  const vw = page.viewportSize()!;
  expect(boxes.me.w, `${label}: ${sel} sichtbar`).toBeGreaterThan(0);
  expect(boxes.me.x >= -0.5 && boxes.me.x + boxes.me.w <= vw.width + 0.5 && boxes.me.y >= -0.5, `${label}: ${sel} im Bild`).toBe(true);
  for (const o of boxes.others) expect(overlap(boxes.me as R, o as R), `${label}: ${sel} überlappt ${o.id}`).toBe(false);
  return boxes.me;
}

/** T6 + TT2/TT4: ganzer Ablauf im Schnelldurchlauf */
async function eyeOfStorm(page: Page, label: string, touch: boolean) {
  const errors = await boot(page, Q);
  await toEye(page);
  let s: S = await toCarrier(page);
  // A23: 4 Pool-Plätze (3 Teile im Pool + Reserve 1, Luke zu)
  expect(s.carrier.reserve + ['podL', 'podR', 'hatch', 'core'].filter((p) => s.carrier.parts[p].id >= 0).length).toBe(CA.poolSlots);
  expect(s.threat).toBe(true);
  expect(s.hud.waveText).toContain('Phase 2/3');
  const bar = await noOverlap(page, '#threat', `${label} Leiste`);
  if (touch) { expect(bar.w).toBeLessThanOrEqual(TUNING.feedback.carrier.bar.wTouch + 0.5); expect(bar.w).toBeGreaterThanOrEqual(120); expect(Math.round(bar.h)).toBe(TUNING.feedback.carrier.bar.hTouch); }
  else { expect(Math.round(bar.w)).toBe(TUNING.feedback.carrier.bar.w); expect(Math.round(bar.h)).toBe(TUNING.feedback.carrier.bar.h); }
  expect(s.carrier.marks).toBeGreaterThanOrEqual(3);
  expect(s.carrier.drawCalls).toBeLessThanOrEqual(9); // Sturmträger 6 + Ringe/Bodenkreise/Schirme
  await lookAtCarrier(page);
  await page.screenshot({ path: `${SHOTS}/m7-s4-phase2-${label}.png` });
  // A22: Sturmhülle – Kiel nimmt hullMul, solange ein Segelwerk steht
  const core0 = s.carrier.parts.core.hp;
  expect(await call(page, 'damageCarrier', 'core', 100)).toBe(true);
  s = await st(page);
  expect(core0 - s.carrier.parts.core.hp).toBeCloseTo(100 * CA.hullMul, 3);
  // Luke: zu ⇒ nicht im Pool; offen ⇒ verwundbar, Richtungsmarker, Klang
  expect(s.carrier.parts.hatch.id).toBe(-1);
  expect(await call(page, 'openHatch')).toBe(true);
  await advUntil(page, 's.carrier.parts.hatch.open', 60 * 3);
  await adv(page, 30);
  s = await st(page);
  expect(s.carrier.parts.hatch.id).toBeGreaterThanOrEqual(0);
  expect(s.audio.lastSounds.map((q: { id: string }) => q.id)).toContain('hatchOpen');
  await lookAtCarrier(page, 'hatch');
  await page.screenshot({ path: `${SHOTS}/m7-s4-luke-${label}.png` });
  expect(await call(page, 'damageCarrier', 'hatch', 1e6)).toBe(true);
  await adv(page, 20); // Hit-Stop der Debug-Abschüsse hält einige Bilder an
  s = await st(page);
  expect(s.carrier.parts.hatch.open).toBe(false);
  expect(s.carrier.partsOrder).toContain('hatch');
  // A22: Segelwerk fällt ⇒ Tempo × 0,65, +40 E, Reserve +2 s
  await call(page, 'setEnergy', 50);
  await call(page, 'setReserve', 1);
  s = await st(page);
  const v0 = s.carrier.speed, res0 = s.reserve.value;
  expect(await call(page, 'damageCarrier', 'podL', 1e6)).toBe(true);
  await adv(page, 20);
  s = await st(page);
  expect(s.carrier.parts.podL.down).toBe(true);
  expect(s.carrier.speed).toBeCloseTo(v0 * (1 - CA.podSlow), 2);
  expect(s.energy.stored).toBeGreaterThan(50 + CA.podRewardE * 0.75); // +40 E abzüglich Verbrauch der 20 Bilder
  expect(s.reserve.value).toBeGreaterThan(res0 + 1.5);
  expect(s.audio.lastSounds.map((q: { id: string }) => q.id)).toContain('podDown');
  // Blitzruf (3 Blitzmale) und Teppich (Bodenkreise) abwarten
  await advUntil(page, 's.carrier.calls >= 1 || s.carrier.carpets >= 1', 60 * 60, 10);
  s = await st(page);
  if (s.carrier.calls < 1) await advUntil(page, 's.carrier.calls >= 1', 60 * 60, 10);
  s = await st(page);
  expect(s.storm.strike.marks + s.storm.strike.count).toBeGreaterThanOrEqual(1);
  await advUntil(page, 's.carrier.carpets >= 1 || s.carrier.state === "carpet"', 60 * 70, 10);
  await advUntil(page, 's.carrier.carpets >= 1', 60 * 60, 5);
  await lookAtCarrier(page);
  await page.screenshot({ path: `${SHOTS}/m7-s4-teppich-${label}.png` });
  // Phase 3 „Sturmruf“: Checkpoint, Stufe 3, Leiste rötlich
  expect(await call(page, 'carrierPhase', 3)).toBe(true);
  await adv(page, 3);
  s = await st(page);
  expect(s.carrier.phase).toBe(3);
  expect(s.mission.checkpoint).toBe(true);
  expect(s.hud.waveText).toContain('Sturmruf');
  await advUntil(page, 's.storm.level === 3', 60 * 6, 10);
  await advUntil(page, `s.carrier.y < ${CA.altitudeP3 + 2} + s.heart.y + ${TUNING.heart.height}`, 60 * 10, 10);
  await call(page, 'setHeartHp', TUNING.heart.hp);
  await advUntil(page, "!s.carrier || s.carrier.state === 'orbit'", 60 * 30, 10);
  s = await st(page);
  expect(s.carrier?.phase).toBe(3);
  await lookAtCarrier(page);
  await page.screenshot({ path: `${SHOTS}/m7-s4-phase3-${label}.png` });
  // A25: Niederlage ⇒ „Welle wiederholen“ mit Teil-HP der Phase 3
  const coreAt = s.carrier.parts.core.hp;
  await call(page, 'setHeartHp', 0);
  await advUntil(page, "s.hud.overlay === 'defeat'", 600, 10);
  expect(await call(page, 'defeatChoice', 'retry')).toBe(true);
  await adv(page, 5);
  s = await st(page);
  expect(s.mission.phase).toBe('warning');
  await advUntil(page, 's.carrier !== null', 60 * 20, 10);
  s = await st(page);
  expect(s.carrier.phase).toBe(3);
  expect(s.carrier.parts.podL.down).toBe(true);
  // Stand beim Unterschreiten der Schwelle (Checkpoint), nicht der spätere
  expect(Math.abs(s.carrier.parts.core.hp - M5.phase3At * s.carrier.parts.core.max)).toBeLessThanOrEqual(0.01 * s.carrier.parts.core.max);
  void coreAt;
  // Sieg ⇒ Absturz, Schirme, Epilog nach epilogDelay s
  await call(page, 'damageCarrier', 'podR', 1e6);
  await adv(page, 20);
  expect(await call(page, 'campaignEnd')).toBe(true);
  await adv(page, 80);
  await lookAtCarrier(page);
  await page.screenshot({ path: `${SHOTS}/m7-s4-absturz-${label}.png` });
  await advUntil(page, "s.mission.phase === 'won'", 60 * 15, 10);
  s = await st(page);
  expect(s.campaign.done).toBe(true);
  expect(s.mission.missionsWon).toContain('m5');
  await advUntil(page, "s.hud.overlay === 'epilog'", 60 * (TUNING.campaign.epilogDelay + 6), 10);
  await page.waitForTimeout(300);
  s = await st(page);
  expect(s.epilog.open).toBe(true);
  expect(s.hud.panelButtons).toEqual(['Weiter frei spielen', 'Zur Himmelskarte']);
  expect(s.hud.panelSel).toBe(0);
  expect(s.audio.lastSounds.map((q: { id: string }) => q.id)).toContain('epilog');
  const ep = await page.evaluate(() => {
    const p = document.getElementById('panel')!, r = p.getBoundingClientRect();
    return { text: p.innerText, box: { x: r.x, y: r.y, w: r.width, h: r.height }, btns: [...p.querySelectorAll('.pn-btn')].map((b) => { const q = b.getBoundingClientRect(); return { w: q.width, h: q.height, x: q.x, y: q.y }; }) };
  });
  expect(ep.text).toContain(TUNING.campaign.title);
  for (const l of TUNING.campaign.lines) expect(ep.text).toContain(l);
  expect(ep.text).toContain('Missionen 5/5');
  // QA 17: Belohnung der Sturmträger-Welle steht in der Tafel (eine Zeile), kein Toast daneben/darunter
  expect(ep.text).toContain('Belohnung:');
  expect(s.hud.toast ?? '').not.toContain('Belohnung');
  expect(s.campaign.epilogSeen).toBe(true);
  const vw = page.viewportSize()!;
  expect(ep.box.y >= -0.5 && ep.box.y + ep.box.h <= vw.height + 0.5, `${label}: Epilog im Bild`).toBe(true);
  for (const b of ep.btns) { expect(b.h).toBeGreaterThanOrEqual(48); expect(b.y + b.h).toBeLessThanOrEqual(vw.height + 0.5); }
  await page.screenshot({ path: `${SHOTS}/m7-s4-epilog-${label}.png` });
  log(`T6 ${label}`, { rows: s.epilog.rows, bar, ep: ep.box });
  // „Weiter frei spielen“ ⇒ freies Spiel; Sturmgürtel nur noch Stufe 1; Ausblick auf der Karte; „Auge des Sturms erneut“
  await page.locator('#panel .pn-btn').first().click();
  await adv(page, 60 * 5);
  s = await st(page);
  expect(s.hud.overlay).toBe('none');
  expect(s.storm.level).toBe(1);
  expect(await call(page, 'openMap')).toBe(true);
  await call(page, 'mapSheet', 'storm');
  await call(page, 'mapTap', 'H');
  await adv(page, 2);
  await page.waitForTimeout(200);
  s = await st(page);
  expect(s.map.teaser).toBe(true);
  expect(s.map.info.button).toBe('Auge des Sturms erneut');
  await page.screenshot({ path: `${SHOTS}/m7-s4-karte-${label}.png` });
  await call(page, 'closeMap');
  expect(errors).toEqual([]);
}

/** V18: Phase 3 mit Sturmträger + 20 Gegnern, Stufe 3 – perfRun (Tick ohne Zeichnen, danach Bilder mit Zeichnen) */
async function perfPhase3(page: Page, label: string) {
  const errors = await boot(page, Q);
  await toEye(page);
  await toCarrier(page);
  await call(page, 'carrierPhase', 3);
  await advUntil(page, 's.storm.level === 3', 60 * 8, 10);
  // 20 weitere Gegner (Luke + Begleitung)
  for (let i = 0; i < 20; i++) { const a = i * 18 * Math.PI / 180, d = 120 + i * 3; await call(page, 'spawnEnemy', i % 4 === 0 ? 'bomber' : 'swarmer', { x: Math.cos(a) * d, z: Math.sin(a) * d }); }
  await adv(page, 30);
  const r = await page.evaluate(() => (window as any).__driftholm.perfRun(600, 120));
  // V18 laut 15.2: Tick mit advanceQuiet (Simulation ohne Darstellung), wie die Leistungstests aus M4/M5
  const quiet = await page.evaluate(() => { const d = (window as any).__driftholm; d.setHeartHp(1e9); const t0 = performance.now(); d.advanceQuiet(600, 1 / 60); return (performance.now() - t0) / 600; });
  log(`T9 V18 ${label}`, { ...r, quiet });
  expect(quiet).toBeLessThanOrEqual(1.5 * 4);
  expect(r.tickAvg).toBeLessThanOrEqual(1.5 * 4); // SwiftShader/CI-Maschine: Ziel Spiel ≤ 1,5 ms – Wert steht im Nachweis
  expect(r.carrierCalls).toBeLessThanOrEqual(9);
  expect(errors).toEqual([]);
}

test.describe('M7 Stufe 4 – Desktop 1280×720', () => {
  test.use({ viewport: { width: 1280, height: 720 } });
  test('T6: Auge des Sturms – Phasen, Teile, Teppich, Blitzruf, Checkpoint, Sieg, Epilog, Ausblick', async ({ page }) => {
    test.setTimeout(400_000);
    await eyeOfStorm(page, '1280x720', false);
  });

  test('T7: Speicher – Sturmträger-Checkpoint und Kampagne überstehen Speichern/Laden', async ({ page }) => {
    test.setTimeout(300_000);
    const errors = await boot(page, Q);
    await toEye(page);
    let s: S = await toCarrier(page);
    await call(page, 'damageCarrier', 'podR', 1e6);
    await adv(page, 20);
    expect(await call(page, 'carrierPhase', 3)).toBe(true);
    await adv(page, 3);
    s = await st(page);
    const core = s.carrier.parts.core.hp;
    expect(await call(page, 'save')).toBeTruthy();
    expect(await call(page, 'load')).toBeTruthy();
    await adv(page, 2);
    s = await st(page);
    expect(s.mission.id).toBe('m5');
    expect(['warning', 'attack']).toContain(s.mission.phase);
    await advUntil(page, 's.carrier !== null && s.mission.phase === "attack"', 60 * 20, 10);
    s = await st(page);
    expect(s.carrier.phase).toBe(3);
    expect(s.carrier.parts.podR.down).toBe(true);
    expect(s.carrier.parts.core.hp).toBeCloseTo(core, 0);
    // Kampagnenstand nach dem Sieg übersteht Speichern/Laden
    expect(await call(page, 'campaignEnd')).toBe(true);
    await advUntil(page, "s.hud.overlay === 'epilog'", 60 * 20, 10);
    s = await st(page);
    expect(await call(page, 'save')).toBeTruthy();
    expect(await call(page, 'load')).toBeTruthy();
    s = await st(page);
    expect(s.campaign.done).toBe(true);
    expect(s.campaign.doneAt).toBeGreaterThan(0);
    expect(s.campaign.epilogSeen).toBe(true);
    expect(s.epilog.due).toBeLessThan(0);
    expect(s.mission.missionsWon).toContain('m5');
    // QA 6: älterer Stand ohne epilogSeen (Spiel vor dem Epilog beendet) ⇒ Epilog wird nach dem Laden nachgeholt
    await page.locator('#panel .pn-btn').first().click();
    await adv(page, 2);
    expect((await st(page)).hud.overlay).toBe('none');
    await page.evaluate((key) => {
      const raw = JSON.parse(localStorage.getItem(key)!);
      delete raw.campaign.epilogSeen;
      localStorage.setItem(key, JSON.stringify(raw));
    }, TUNING.save.key);
    expect(await call(page, 'load')).toBeTruthy();
    s = await st(page);
    expect(s.campaign.epilogSeen).toBe(false);
    expect(s.epilog.due).toBeGreaterThan(0);
    await advUntil(page, "s.hud.overlay === 'epilog'", 60 * (TUNING.campaign.epilogDelay + 6), 10);
    s = await st(page);
    expect(s.campaign.epilogSeen).toBe(true);
    expect(errors).toEqual([]);
  });

  test('T8: Klänge – Sturmträger-Dröhnen, Ruf, Luke, Segelwerk, Epilog; Bäckerei-Länge', async ({ page }) => {
    test.setTimeout(300_000);
    const errors = await boot(page, Q);
    await toEye(page);
    await toCarrier(page);
    const seen = new Set<string>();
    const grab = async () => { for (const q of (await st(page)).audio.lastSounds as { id: string }[]) seen.add(q.id); };
    await grab();
    await adv(page, 90); await grab();
    await call(page, 'openHatch');
    await advUntil(page, 's.carrier.parts.hatch.open', 180); await adv(page, 2); await grab();
    await call(page, 'damageCarrier', 'podL', 1e6);
    await adv(page, 20); await grab();
    await call(page, 'damageCarrier', 'podR', 1e6);
    await adv(page, 20); await grab();
    await call(page, 'campaignEnd');
    await advUntil(page, "s.hud.overlay === 'epilog'", 60 * 20, 10); await adv(page, 2); await grab();
    const s: S = await st(page);
    for (const id of ['carrierHum', 'hatchOpen', 'podDown', 'epilog']) expect([...seen], id).toContain(id); // carrierCall prüft toCarrier beim Auftauchen
    expect(s.audio.bake.seconds).toBeLessThanOrEqual(24 + 1e-6);
    log('T8', { ids: [...seen], bake: s.audio.bake.seconds });
    expect(errors).toEqual([]);
  });

  test('T9 (lokal): Leistung Phase 3 mit Sturmträger + 20 Gegnern, Stufe 3', async ({ page }) => {
    test.skip(!!env.CI, 'Leistungslauf nur lokal');
    test.setTimeout(300_000);
    await perfPhase3(page, '1280x720');
  });
});

test.describe('M7 Stufe 4 – Touch quer', () => {
  test.use(strip(devices['Pixel 7 landscape'] ?? { ...devices['Pixel 7'], viewport: { width: 863, height: 360 } }));
  test('TT2/TT4 pixel7-quer: Auge des Sturms', async ({ page }) => {
    test.setTimeout(400_000);
    await eyeOfStorm(page, 'pixel7-quer', true);
  });
  test('TT9 (lokal) pixel7-quer: Leistung Phase 3 mit Sturmträger + 20 Gegnern', async ({ page }) => {
    test.skip(!!env.CI, 'Leistungslauf nur lokal');
    test.setTimeout(300_000);
    await perfPhase3(page, 'pixel7-quer');
  });
  test('TT2/TT4 640x360: Auge des Sturms', async ({ page }) => {
    test.setTimeout(400_000);
    await page.setViewportSize({ width: 640, height: 360 });
    await eyeOfStorm(page, '640x360', true);
  });
});

test.describe('M7 Stufe 4 – Touch hoch', () => {
  test.use(strip(devices['Pixel 7']));
  test('TT2/TT4 pixel7-hoch: Auge des Sturms', async ({ page }) => {
    test.setTimeout(400_000);
    await eyeOfStorm(page, 'pixel7-hoch', true);
  });
});
