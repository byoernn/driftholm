/**
 * M3 – Kampf, Teil A (ohne Gleiter): E2E-Abnahmetests (docs/specs/M3-kampf.md, Abschnitt 15) über die Debug-API.
 * Läuft mit `/?test&webgl`; die Mission ist im Testmodus angehalten und wird per Debug-API gestartet; `setSeed(1)`.
 * Zeit deterministisch per advance(frames, dt) in Echtzeit-dt.
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { expectBeltSame } from './layout-helpers';
import { TUNING } from '../../src/config/tuning';

const DT = 1 / 60;
const SHOTS = 'tests/e2e/screenshots';
/* eslint-disable @typescript-eslint/no-explicit-any */
type S = any;

async function boot(page: Page, query = '?test&webgl') {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/' + query);
  await page.waitForFunction(() => !!(window as any).__driftholm, null, { timeout: 60_000 });
  await page.evaluate(() => { const d = (window as any).__driftholm; d.stopLoop(); d.advance(60, 1 / 60); d.setSeed(1); });
  return errors;
}
const st = (page: Page): Promise<S> => page.evaluate(() => (window as any).__driftholm.state());
const adv = (page: Page, n: number, dt = DT) => page.evaluate(([n, dt]) => (window as any).__driftholm.advance(n, dt), [n, dt] as const);
const press = (page: Page, code: string) => page.evaluate((c) => (window as any).__driftholm.press(c), code);
const release = (page: Page, code: string) => page.evaluate((c) => (window as any).__driftholm.release(c), code);
const tap = async (page: Page, code: string) => { await press(page, code); await adv(page, 1); await release(page, code); await adv(page, 1); };
const call = <T = any>(page: Page, fn: string, ...args: unknown[]): Promise<T> =>
  page.evaluate(([fn, args]) => (window as any).__driftholm[fn as string](...(args as unknown[])), [fn, args] as const);
/** Frames vorrücken, bis cond(state) wahr ist (höchstens max Frames); gibt die Zahl der Frames zurück (−1 = nie). */
async function advUntil(page: Page, cond: string, max: number, chunk = 1): Promise<number> {
  return page.evaluate(([cond, max, chunk]) => {
    const d = (window as any).__driftholm;
    const f = new Function('s', `return (${cond});`) as (s: unknown) => boolean;
    for (let i = 0; i < (max as number); i += chunk as number) {
      if (f(d.state())) return i;
      d.advance(chunk, 1 / 60);
    }
    return f(d.state()) ? max : -1;
  }, [cond, max, chunk] as const);
}
const log = (name: string, v: unknown) => console.log(`[MESS] ${name}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
/** Punkt in horizontaler Entfernung dist vom Drehpunkt eines Turms, nach außen (weg von der Inselmitte), dy über dem Drehpunkt. */
async function outward(page: Page, socket: number, dist: number, dy: number) {
  const t = (await st(page)).turrets.find((q: S) => q.socket === socket);
  const len = Math.hypot(t.pivot.x, t.pivot.z);
  return { x: t.pivot.x + (t.pivot.x / len) * dist, y: t.pivot.y + dy, z: t.pivot.z + (t.pivot.z / len) * dist };
}
/** Laufende Welle per killAllEnemies abschließen (auch zeitversetzte Gruppen). */
async function finishWave(page: Page) {
  for (let i = 0; i < 20 && (await st(page)).mission.phase === 'attack'; i++) {
    await call(page, 'killAllEnemies');
    await adv(page, 2);
    if ((await st(page)).mission.phase !== 'attack') break;
    await adv(page, 5 * 60);
  }
}
/** Figur neben den Herzstein stellen (Füße auf dem Boden). */
async function nearHeart(page: Page) {
  await call(page, 'teleport', 0, 4, 2.9);
  await adv(page, 90);
}

test.describe('M3 Kampf (E2E)', () => {
  test('C1, C2: Herzstein-Lage, Deko-Abstand, Rissstufen und Medaillon', async ({ page }) => {
    const errors = await boot(page);
    const s = await st(page);
    expect(s.heart.hp).toBe(800);
    expect(s.heart.max).toBe(800);
    expect(Math.abs(s.heart.x)).toBeLessThan(0.05);
    expect(Math.abs(s.heart.z)).toBeLessThan(0.05);
    const decor = await call(page, 'decor');
    for (const d of decor.home) expect(Math.hypot(d.x, d.z)).toBeGreaterThanOrEqual(TUNING.heart.clearRadius);
    expect(s.mission.phase).toBe('calm');
    expect(s.mission.paused).toBe(true);
    for (const [hp, stage, text] of [[500, 1, '63 %'], [250, 2, '31 %'], [100, 3, '13 %']] as const) {
      await call(page, 'setHeartHp', hp);
      await adv(page, 2);
      const q = await st(page);
      expect(q.heart.crackStage).toBe(stage);
      expect(q.hud.heartText).toBe(text);
    }
    await expect(page.locator('#heart-medal')).toHaveClass(/low/);
    await page.screenshot({ path: `${SHOTS}/m3-heart-cracks.png` });
    expect(errors).toEqual([]);
  });

  test('C3: Reparatur am Herzstein über das Menü (16 s, −20 E)', async ({ page }) => {
    await boot(page);
    await call(page, 'setHeartHp', 400);
    await nearHeart(page);
    let s = await st(page);
    expect(s.heart.near).toBe(true);
    await tap(page, 'KeyE');
    s = await st(page);
    expect(s.buildingMenu.open).toBe(true);
    expect(s.buildingMenu.socket).toBe(-1);
    // M4 2.4: Herzstein-Menü hat die Zeile Werkbank
    expect(s.buildingMenu.rows).toEqual(['repair', 'workbench', 'map', 'close']);
    await expect(page.locator('#bmenu .bm-title')).toContainText('Herzstein');
    await expect(page.locator('#bmenu .bm-title small')).toContainText('HP 400 / 800 · Welle 1/5');
    await expect(page.locator('#bmenu .bm-row').first()).toContainText('≈ 20 E');
    await call(page, 'setEnergy', 100);
    const e0 = (await st(page)).energy.stored;
    const t0 = (await st(page)).time;
    await tap(page, 'KeyE'); // Zeile „Reparieren“ ist vorgewählt
    expect((await st(page)).heart.repairing).toBe(true);
    await adv(page, 15 * 60);
    const frames = await advUntil(page, 's.heart.hp >= 800', 120);
    s = await st(page);
    const dur = s.time - t0;
    log('C3 Reparaturdauer s', dur.toFixed(3));
    expect(frames).toBeGreaterThan(0);
    expect(Math.abs(dur - 16)).toBeLessThanOrEqual(2 / 60 + 1e-6);
    // Energie: −20 E, Einnahmen (Grundstrom) herausgerechnet
    const spent = e0 - s.energy.stored + dur * TUNING.energy.baseIncome;
    log('C3 Energie für Reparatur E', spent.toFixed(3));
    expect(Math.abs(spent - 20)).toBeLessThanOrEqual(0.2);
    expect(s.heart.repairing).toBe(false);
  });

  test('C4–C6: Niederlage-Sequenz, Tafel, Checkpoint wiederholen, Mission neu', async ({ page }) => {
    const errors = await boot(page);
    await call(page, 'startWave', 2);
    await adv(page, 2);
    let s = await st(page);
    expect(s.mission.phase).toBe('warning');
    expect(s.mission.checkpoint).toBe(true);
    const cp = { energy: s.energy.stored, sockets: (await call(page, 'sockets')).map((q: S) => [q.state, q.type]), belt: s.belt };
    await call(page, 'build', 3, 'windmill', 'crystal', { instant: true, free: true });
    await adv(page, 16 * 60); // Angriff läuft
    s = await st(page);
    expect(s.mission.phase).toBe('attack');
    expect(s.enemies.length).toBeGreaterThan(0);
    const reserve0 = s.reserve.value;
    await call(page, 'setHeartHp', 1);
    await call(page, 'damageHeart', 5);
    await adv(page, 1);
    s = await st(page);
    expect(s.mission.phase).toBe('lost');
    expect(s.hud.overlay).toBe('none');
    const t0 = s.time;
    // 2,5 s Echtzeit in 0,3×
    const frames = await advUntil(page, "s.hud.overlay === 'defeat'", 400);
    s = await st(page);
    log('C4 Niederlage-Sequenz Frames (Echtzeit)', frames + 1);
    expect(Math.abs((frames + 1) / 60 - TUNING.mission.defeatTime)).toBeLessThanOrEqual(1 / 60 + 1e-6);
    expect((s.time - t0) / ((frames + 1) / 60)).toBeCloseTo(TUNING.mission.defeatScale, 1);
    expect(s.reserve.value).toBeCloseTo(reserve0, 3);
    expect(s.enemies).toEqual([]);
    expect(s.combat.enemyShots + s.combat.bombs + s.combat.playerShots).toBe(0);
    expect(s.hud.panelButtons).toEqual(['Welle 2 wiederholen', 'Mission neu beginnen']);
    await expect(page.locator('#panel')).toHaveClass(/open/);
    await expect(page.locator('#panel .pn-title')).toHaveText('Der Herzstein ist zerbrochen');
    const btn = await page.locator('#panel .pn-btn').first().boundingBox();
    expect(btn!.height).toBeGreaterThanOrEqual(64);
    await page.screenshot({ path: `${SHOTS}/m3-defeat.png` });
    // Eingaben ruhen: W bewegt die Figur nicht
    const p0 = s.player;
    await press(page, 'KeyW'); await adv(page, 30); await release(page, 'KeyW');
    s = await st(page);
    expect(Math.hypot(s.player.x - p0.x, s.player.z - p0.z)).toBeLessThan(0.01);
    // C5: Welle wiederholen → Checkpoint
    await call(page, 'defeatChoice', 'retry');
    await adv(page, 1);
    s = await st(page);
    expect(s.hud.overlay).toBe('none');
    expect(s.mission.phase).toBe('warning');
    expect(s.mission.wave).toBe(2);
    expect(Math.abs(s.mission.timer - 15)).toBeLessThanOrEqual(2 / 60);
    expect(s.heart.hp).toBe(800);
    expect(Math.abs(s.energy.stored - cp.energy)).toBeLessThanOrEqual(0.1 + 2 * TUNING.energy.baseIncome / 60);
    expect((await call(page, 'sockets')).map((q: S) => [q.state, q.type])).toEqual(cp.sockets);
    expectBeltSame(s.belt, cp.belt);
    // C6: Mission neu (Bestätigung über die Tafel)
    await call(page, 'setHeartHp', 0);
    await advUntil(page, "s.hud.overlay === 'defeat'", 400);
    // erster Klick schärft nur (Bestätigungsfrage)
    await page.locator('#panel .pn-btn').nth(1).dispatchEvent('pointerdown');
    await adv(page, 1);
    s = await st(page);
    expect(s.hud.overlay).toBe('defeat');
    expect(s.hud.panelArmed).toBe(true);
    // Doppeltipp bestätigt nicht, erst ein zweiter Klick nach 1 s
    await page.evaluate(() => {
      const d = (window as any).__driftholm, b = () => document.querySelectorAll('#panel .pn-btn')[1];
      const tap = () => { b().dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); d.advance(1); };
      d.press('Escape'); d.advance(1); d.release('Escape'); d.advance(1); // Frage zurücknehmen
      tap(); tap();
    });
    s = await st(page);
    expect(s.hud.overlay).toBe('defeat');
    expect(s.hud.panelArmed).toBe(true);
    await page.waitForTimeout(1100);
    await page.locator('#panel .pn-btn').nth(1).dispatchEvent('pointerdown');
    await adv(page, 2);
    s = await st(page);
    expect(s.hud.overlay).toBe('none');
    expect(s.mission.phase).toBe('calm');
    expect(s.mission.wavesDone).toBe(0);
    expect(Math.abs(s.mission.timer - 150)).toBeLessThanOrEqual(0.1);
    expect(s.heart.hp).toBe(800);
    const ss = await call(page, 'sockets');
    expect(ss.map((q: S) => q.state)).toEqual(['ready', 'ready', 'empty', 'empty', 'empty', 'empty', 'empty', 'empty']);
    expect(errors).toEqual([]);
  });

  test('C7, C8, C14: Fluggeschwindigkeit, Zielwahl, Beute und Reserve-Bonus', async ({ page }) => {
    await boot(page);
    const sw = await call(page, 'spawnEnemy', 'swarmer', { x: 220, y: 30, z: 0 });
    const bo = await call(page, 'spawnEnemy', 'bomber', { x: -220, z: 0 });
    await call(page, 'setTurretAuto', 0, false);
    await call(page, 'setTurretAuto', 1, false);
    await adv(page, 60);
    let s = await st(page);
    const e1 = s.enemies.find((q: S) => q.id === sw), e2 = s.enemies.find((q: S) => q.id === bo);
    const hs = Math.hypot(e1.vx, e1.vz), hb = Math.hypot(e2.vx, e2.vz);
    log('C7 Horizontalgeschwindigkeit Schwärmer / Bomber', [hs.toFixed(2), hb.toFixed(2)]);
    expect(Math.abs(hs - 16)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(hb - 6)).toBeLessThanOrEqual(0.2);
    // C8: nächster Turm (von x = +200 aus: Turm 0 bei (11, −9))
    expect(e1.target).toBe(0);
    expect(e2.target).toBe('heart');
    // Turm 0 abgerissen → nächster Turm; alle Türme weg, kein Gebäude → Herz
    await call(page, 'demolish', 0, { instant: true });
    await adv(page, 16);
    s = await st(page);
    expect(s.enemies.find((q: S) => q.id === sw).target).toBe(1);
    await call(page, 'demolish', 1, { instant: true });
    await adv(page, 16);
    s = await st(page);
    expect(s.enemies.find((q: S) => q.id === sw).target).toBe('heart');
    // C14: Beute und Reserve-Bonus
    await call(page, 'setEnergy', 50);
    await call(page, 'setReserve', 3);
    await call(page, 'killEnemy', sw);
    await adv(page, 1);
    s = await st(page);
    expect(s.energy.stored).toBeCloseTo(52 + TUNING.energy.baseIncome / 60, 1);
    expect(Math.abs(s.reserve.value - 3.25)).toBeLessThanOrEqual(0.02); // + Aufladen eines Frames
    await call(page, 'killEnemy', bo);
    await adv(page, 1);
    s = await st(page);
    expect(s.energy.stored).toBeCloseTo(62 + 2 * TUNING.energy.baseIncome / 60, 1);
    expect(Math.abs(s.reserve.value - 4.25)).toBeLessThanOrEqual(0.02);
    // gedeckelt
    await call(page, 'setEnergy', 99.5);
    await call(page, 'setReserve', 5.9);
    const b2 = await call(page, 'spawnEnemy', 'bomber', { x: -220, z: 0 });
    await call(page, 'killEnemy', b2);
    await adv(page, 1);
    s = await st(page);
    expect(s.energy.stored).toBeLessThanOrEqual(100);
    expect(s.reserve.value).toBeLessThanOrEqual(s.reserve.max + 1e-9);
  });

  test('C15–C17, C20: Phasen, Wellengruppen, Wellenende mit Belohnung, Übungsballons', async ({ page }) => {
    await boot(page);
    await call(page, 'resumeMission');
    let s = await st(page);
    expect(s.mission.phase).toBe('calm');
    expect(Math.abs(s.mission.timer - 150)).toBeLessThanOrEqual(0.1 + 70 / 60);
    // Ruhe abkürzen: Rest 1 s → warning 15 s
    await call(page, 'setMissionPhase', 'calm', 1);
    await adv(page, 61);
    s = await st(page);
    expect(s.mission.phase).toBe('warning');
    expect(s.mission.wave).toBe(1);
    expect(Math.abs(s.mission.timer - 15)).toBeLessThanOrEqual(2 / 60);
    expect(s.mission.checkpoint).toBe(true);
    // C20: Ballons in warning unsichtbar und nicht treffbar
    expect((await call(page, 'targets')).every((t: S) => !t.visible)).toBe(true);
    expect(s.hud.waveText).toMatch(/^Räuber im Anflug · 0:1[45]$/);
    await expect(page.locator('#wave-line')).toHaveClass(/warn/);
    // C16: Welle 3 mit eingefrorener KI: Gruppen nach Zeitplan
    await call(page, 'setEnemyAI', false);
    const W = TUNING.waves.list;
    for (const n of [3, 5]) {
      await call(page, 'killAllEnemies');
      await call(page, 'startWave', n, { skipWarning: true });
      const groups = W[n - 1].groups;
      const times = [...new Set(groups.map((g) => g.t))].sort((a, b) => a - b);
      let seen = 0;
      for (const t of times) {
        const want = groups.filter((g) => g.t <= t).reduce((a, g) => a + g.swarmers + g.bombers, 0);
        // eine Frame vor t: noch nicht da (außer t = 0)
        if (t > 0) {
          // bis 2 Frames vor t (Angriffszeit der Mission; Frames ohne Schritt, z. B. Hit-Stop, zählen nicht)
          const now = (await st(page)).mission.attackTime;
          await adv(page, Math.max(0, Math.round((t - now) * 60) - 30));
          await advUntil(page, `s.mission.attackTime >= ${t} - 2.5 / 60`, 120);
          expect((await st(page)).enemies.length).toBe(seen);
        }
        await adv(page, t > 0 ? 3 : 1);
        s = await st(page);
        expect(s.enemies.length).toBe(want);
        for (const g of groups.filter((q) => q.t === t)) {
          const sum = s.enemies.filter((e: S) => {
            const a = ((Math.atan2(e.z, e.x) * 180) / Math.PI + 360) % 360;
            const da = Math.abs(((a - g.dir + 540) % 360) - 180);
            return da <= 5;
          });
          expect(sum.filter((e: S) => e.type === 'swarmer').length).toBeGreaterThanOrEqual(g.swarmers);
          expect(sum.filter((e: S) => e.type === 'bomber').length).toBeGreaterThanOrEqual(g.bombers);
        }
        seen = want;
      }
      for (const e of s.enemies) {
        expect(Math.abs(Math.hypot(e.x, e.z) - 220)).toBeLessThanOrEqual(5);
        expect(e.y).toBeGreaterThanOrEqual(18);
        expect(e.y).toBeLessThanOrEqual(45);
      }
      const total = groups.reduce((a, g) => a + g.swarmers + g.bombers, 0);
      expect(s.enemies.length).toBe(total);
      expect(s.mission.enemiesLeft).toBe(total);
      expect(s.hud.waveText).toBe(`Welle ${n}/5 · ${total} Räuber`);
    }
    await call(page, 'setEnemyAI', true);
    // C17: Wellenende Welle 1 → +30 E, calm 90, Checkpoint gelöscht
    await call(page, 'killAllEnemies');
    await call(page, 'startWave', 1, { skipWarning: true });
    await adv(page, 2);
    await call(page, 'setEnergy', 40);
    await call(page, 'killAllEnemies'); // 4 · 2 E Beute
    await adv(page, 1);
    s = await st(page);
    expect(s.mission.phase).toBe('calm');
    expect(s.mission.wavesDone).toBe(1);
    expect(Math.abs(s.mission.timer - 90)).toBeLessThanOrEqual(2 / 60);
    expect(s.mission.checkpoint).toBe(false);
    expect(s.energy.stored).toBeCloseTo(40 + 8 + 30 + TUNING.energy.baseIncome / 60, 1);
    expect(s.hud.toast).toBe('Welle 1 überstanden');
    expect((await call(page, 'targets')).some((t: S) => t.visible)).toBe(true);
    expect(s.hud.waveText).toMatch(/^Welle 2\/5 in 1:(29|30)$/);
    // Welle 2 → Relikt am Herzstein
    await call(page, 'startWave', 2, { skipWarning: true });
    await adv(page, 2);
    await finishWave(page);
    const dropped = await call(page, 'dropped');
    log('C17 Belohnung Welle 2', dropped);
    expect(dropped.some((d: S) => d.key === 'generator:glut' && Math.hypot(d.x, d.z) <= 3)).toBe(true);
    // Welle 3 → M4 8.1: Kniff „Uhrfeder“ (gelernt, Reserve wächst erst nach dem Ausbau an der Werkbank)
    const r0 = (await st(page)).reserve.max;
    await call(page, 'startWave', 3, { skipWarning: true });
    await adv(page, 2);
    await finishWave(page);
    expect((await st(page)).reserve.max).toBeCloseTo(r0, 5);
    expect((await st(page)).progress.learned.reserve).toBe(1);
    // Kniff-Toast folgt dem Wellen-Toast
    await advUntil(page, "s.hud.toast.startsWith('Kniff gelernt')", 600, 10);
    expect((await st(page)).hud.toast).toBe('Kniff gelernt: Uhrfeder – an der Werkbank ausbauen');
  });

  test('C18, C19: Timeout nach 180 s, Sieg-Tafel und freies Spiel', async ({ page }) => {
    test.setTimeout(240_000);
    test.skip(!!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    await boot(page);
    await call(page, 'setTurretAuto', 0, false);
    await call(page, 'setTurretAuto', 1, false);
    await call(page, 'setEnemyAI', false);
    await call(page, 'startWave', 1, { skipWarning: true });
    await adv(page, 2);
    expect((await st(page)).enemies.length).toBe(4);
    const frames = await advUntil(page, "s.mission.phase === 'calm'", 181 * 60, 30);
    let s = await st(page);
    log('C18 Timeout nach s', (frames / 60).toFixed(2));
    expect(Math.abs(frames / 60 - 180)).toBeLessThanOrEqual(0.6);
    expect(s.mission.wavesDone).toBe(1);
    expect(s.mission.escaped).toBe(4);
    expect(s.enemies.every((e: S) => e.state === 'leave')).toBe(true);
    // C19: letzte Welle → Sieg
    await call(page, 'setEnemyAI', true);
    await call(page, 'killAllEnemies');
    await call(page, 'startWave', 5, { skipWarning: true });
    await adv(page, 2);
    expect((await st(page)).mission.spawnedPending).toBeGreaterThan(0);
    for (let i = 0; i < 20 && (await st(page)).mission.phase === 'attack'; i++) {
      await call(page, 'killAllEnemies');
      await adv(page, 5 * 60);
    }
    s = await st(page);
    expect(s.mission.phase).toBe('won');
    expect(s.hud.overlay).toBe('victory');
    await expect(page.locator('#panel .pn-title')).toHaveText('Die Insel hält stand');
    // M5 3.1: „Zur Himmelskarte“ vorausgewählt, dann „Weiter bauen“, „Mission neu beginnen“
    expect(s.hud.panelButtons).toEqual(['Zur Himmelskarte', 'Weiter bauen', 'Mission neu beginnen']);
    expect(s.hud.panelSel).toBe(0);
    await page.screenshot({ path: `${SHOTS}/m3-victory.png` });
    // Tastatur: ↓ ↓ dann ↑ und Enter → „Weiter bauen“
    await tap(page, 'ArrowDown');
    await tap(page, 'ArrowDown');
    expect((await st(page)).hud.panelSel).toBe(2);
    await tap(page, 'ArrowUp');
    expect((await st(page)).hud.panelSel).toBe(1);
    await tap(page, 'Enter');
    s = await st(page);
    expect(s.hud.overlay).toBe('none');
    expect(s.hud.waveText).toBe('Insel gehalten');
    expect(await call(page, 'setTimeScale', 'fast', { instant: true })).toBe(true);
    // 10 min freies Spiel (in 3×): keine Wellen
    await adv(page, 200 * 60 / 1, DT);
    s = await st(page);
    expect(s.mission.phase).toBe('won');
    expect(s.enemies.length).toBe(0);
    log('C19 Spielzeit nach freiem Spiel s', s.time.toFixed(0));
  });

  test('C23, C24, C26: Automatik feuert, Schussabstand, Reichweite, Energie, Bomber-Abschuss', async ({ page }) => {
    test.setTimeout(240_000);
    test.skip(!!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)'); // C26: Bomber 480 HP, ≈ 12 s Simulationszeit Bild für Bild
    await boot(page);
    await call(page, 'setEnemyAI', false);
    await call(page, 'setTurretAuto', 1, false);
    await call(page, 'setEnergy', 100);
    // C23: 80 m → kein Feuer
    let p = await outward(page, 0, 80, 8);
    let id = await call(page, 'spawnEnemy', 'swarmer', p);
    await adv(page, 90);
    let s = await st(page);
    expect(s.turrets.find((q: S) => q.socket === 0).shotsFired).toBe(0);
    await call(page, 'killAllEnemies');
    // 60 m → Feuer innerhalb 1,0 s
    p = await outward(page, 0, 60, 8);
    id = await call(page, 'spawnEnemy', 'swarmer', p);
    const f = await advUntil(page, 's.turrets.find((q) => q.socket === 0).shotsFired > 0', 120);
    log('C23 erstes Feuer nach s', ((f + 1) / 60).toFixed(3));
    expect(f).toBeGreaterThanOrEqual(0);
    expect((f + 1) / 60).toBeLessThanOrEqual(1.0);
    // Schussabstand messen (Schüsse 2..6) an einem Bomber (300 HP)
    await call(page, 'killAllEnemies');
    await call(page, 'spawnEnemy', 'bomber', await outward(page, 0, 60, 8));
    await advUntil(page, 's.turrets.find((q) => q.socket === 0).target >= 0', 60);
    const times: number[] = [];
    let last = (await st(page)).turrets.find((q: S) => q.socket === 0).shotsFired;
    for (let i = 0; i < 120 && times.length < 6; i++) {
      await adv(page, 1);
      s = await st(page);
      const n = s.turrets.find((q: S) => q.socket === 0).shotsFired;
      if (n > last) { times.push(s.time); last = n; }
      if (!s.enemies.length) break;
    }
    const gaps = times.slice(1).map((t, i) => t - times[i]);
    log('C23 Schussabstände s', gaps.map((g) => g.toFixed(3)));
    const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    expect(Math.abs(mean - 0.22)).toBeLessThanOrEqual(0.02);
    await call(page, 'killAllEnemies');
    // C24: Energie A.energyPerShot je Schuss; ohne Energie Notbetrieb (kostenlos, Rate ÷ starvedIntervalMul) statt Stille (M3.1 Nachtrag)
    const AT = TUNING.combat.autoTurret;
    id = await call(page, 'spawnEnemy', 'bomber', await outward(page, 0, 60, 8));
    await adv(page, 60);
    await call(page, 'setEnergy', 0);
    const nStarve = (await st(page)).turrets.find((q: S) => q.socket === 0).shotsFired;
    for (let i = 0; i < 120; i++) { await call(page, 'setEnergy', 0.2); await adv(page, 1); }
    const starvedShots = (await st(page)).turrets.find((q: S) => q.socket === 0).shotsFired - nStarve;
    const fullRate = 2 / (TUNING.turret.fireInterval * AT.intervalMul);
    log('C24 Notbetrieb-Schüsse in 2 s (volle Rate)', [starvedShots, fullRate.toFixed(1)]);
    expect(starvedShots).toBeGreaterThanOrEqual(1);
    expect(starvedShots).toBeLessThanOrEqual(fullRate / AT.starvedIntervalMul + 1.5);
    const n0 = (await st(page)).turrets.find((q: S) => q.socket === 0).shotsFired;
    await call(page, 'setEnergy', 100);
    const e0 = (await st(page)).energy.stored;
    await adv(page, 60);
    s = await st(page);
    const shots = s.turrets.find((q: S) => q.socket === 0).shotsFired - n0;
    const used = e0 - s.energy.stored + TUNING.energy.baseIncome;
    log('C24 Schüsse / Energie in 1 s', [shots, used.toFixed(3)]);
    // < ½ Schuss Abweichung (Nachfüllen des Abwehr-Guthabens nach dem Notbetrieb kostet einige Zehntel E)
    expect(Math.abs(used - shots * AT.energyPerShot)).toBeLessThanOrEqual(0.4 * AT.energyPerShot);
    await call(page, 'killAllEnemies');
    // C26: eingefrorener Bomber 60 m → Abschuss nach hp/Schaden Treffern (480/10 = 48), mit einer Überhitzungspause
    const T = TUNING.turret, A = TUNING.combat.autoTurret, BHP = TUNING.enemies.bomber.hp;
    const need = Math.ceil(BHP / T.damage);
    const burst = Math.ceil(1 / T.heatPerShot - 1e-9); // Schüsse bis zur Überhitzung (38)
    const gap = T.fireInterval * A.intervalMul;
    const recover = T.coolDelay + (1 - T.overheatRecover) / T.coolPerSec; // 1,35 s
    const pauses = Math.floor((need - 1) / burst);
    const expectKill = (need - 1 - pauses) * gap + pauses * recover + 60 / T.projectileSpeed;
    await advUntil(page, 's.turrets.find((q) => q.socket === 0).heat < 0.01', 1200, 10); // Hitze abkühlen
    id = await call(page, 'spawnEnemy', 'bomber', await outward(page, 0, 60, 8));
    const before = (await st(page)).turrets.find((q: S) => q.socket === 0).shotsFired;
    await advUntil(page, `s.turrets.find((q) => q.socket === 0).shotsFired > ${before}`, 120);
    const tFirst = (await st(page)).time;
    let hits = 0, lastHp = BHP, killT = -1, shotsAtKill = 0;
    for (let i = 0; i < 20 * 60; i++) {
      await adv(page, 1);
      s = await st(page);
      const b = s.enemies.find((q: S) => q.id === id);
      if (!b) { killT = s.time; hits++; shotsAtKill = s.turrets.find((q: S) => q.socket === 0).shotsFired - before; break; }
      if (b.hp < lastHp - 1e-6) { hits += Math.round((lastHp - b.hp) / T.damage); lastHp = b.hp; }
    }
    log('C26 Treffer bis Abschuss / Zeit ab erstem Schuss (Soll) / Schüsse bis dahin', [hits, (killT - tFirst).toFixed(3), expectKill.toFixed(3), shotsAtKill]);
    expect(Math.abs(hits - need)).toBeLessThanOrEqual(1);
    // (need − 1 − Pausen) Schussabstände + Überhitzungspause(n) + Flugzeit 60 m / 140 m/s
    expect(Math.abs(killT - tFirst - expectKill)).toBeLessThanOrEqual(0.3);
  });

  test('C25, C27, C28: Vorrang Bomber, Automatik-Schalter im Menü, bemannt ohne Automatik', async ({ page }) => {
    await boot(page);
    await call(page, 'setEnemyAI', false);
    await call(page, 'setTurretAuto', 1, false);
    const t = (await st(page)).turrets.find((q: S) => q.socket === 0);
    const len = Math.hypot(t.pivot.x, t.pivot.z);
    const ux = t.pivot.x / len, uz = t.pivot.z / len;
    // Schwärmer 30 m vor dem Turm (nach außen), Bomber 40 m vom Herzstein (gleiche Richtung) → ~ 22 m vom Turm
    const sw = await call(page, 'spawnEnemy', 'swarmer', { x: t.pivot.x + ux * 30, y: t.pivot.y + 6, z: t.pivot.z + uz * 30 });
    // Bomber seitlich, ≤ 75 m vom Turm und 40 m vom Herzstein
    const bx = -uz * 40, bz = ux * 40;
    const bo = await call(page, 'spawnEnemy', 'bomber', { x: bx, y: t.pivot.y + 20, z: bz });
    // ohne Energie wählt die Automatik Ziele, feuert aber nicht (Ziele bleiben am Leben)
    for (let i = 0; i < 3; i++) { await call(page, 'setEnergy', 0); await adv(page, 10); }
    let s = await st(page);
    expect(s.turrets.find((q: S) => q.socket === 0).target).toBe(bo);
    // Bomber 60 m vom Herzstein → Schwärmer
    await call(page, 'killEnemy', bo);
    const bo2 = await call(page, 'spawnEnemy', 'bomber', { x: -uz * 60 + t.pivot.x * 0.2, y: t.pivot.y + 20, z: ux * 60 + t.pivot.z * 0.2 });
    for (let i = 0; i < 3; i++) { await call(page, 'setEnergy', 0); await adv(page, 10); }
    s = await st(page);
    log('C25 Ziel bei Bomber 60 m vom Herz', s.turrets.find((q: S) => q.socket === 0).target);
    expect(s.turrets.find((q: S) => q.socket === 0).target).toBe(sw);
    await call(page, 'killAllEnemies');
    await call(page, 'setEnergy', 100);
    void bo2;
    // C27: Menü am Turm
    const so = (await call(page, 'sockets'))[0];
    const l = Math.hypot(so.x, so.z);
    await call(page, 'teleport', so.x - (so.x / l) * 3.2, so.y + 3, so.z - (so.z / l) * 3.2);
    await adv(page, 90);
    await press(page, 'KeyE'); await adv(page, Math.ceil(TUNING.build.menuHoldTime * 60) + 4); await release(page, 'KeyE'); await adv(page, 1);
    s = await st(page);
    expect(s.buildingMenu.open).toBe(true);
    expect(s.buildingMenu.rows).toEqual(['enter', 'auto', 'repair', 'demolish', 'close']);
    await tap(page, 'KeyS');
    await tap(page, 'KeyE');
    s = await st(page);
    expect(s.turrets.find((q: S) => q.socket === 0).auto).toBe(false);
    await expect(page.locator('#bmenu .bm-row[data-id="auto"]')).toContainText('Automatik aus');
    await tap(page, 'Escape');
    // aus → keine Automatik-Schüsse
    const p = await outward(page, 0, 50, 8);
    await call(page, 'spawnEnemy', 'swarmer', p);
    const n0 = (await st(page)).turrets.find((q: S) => q.socket === 0).shotsFired;
    await adv(page, 120);
    expect((await st(page)).turrets.find((q: S) => q.socket === 0).shotsFired).toBe(n0);
    // C28: bemannt feuert nicht automatisch; nach Aussteigen übernimmt die Automatik ≤ 0,5 s
    await call(page, 'teleport', so.x - (so.x / l) * 3.2, so.y + 3, so.z - (so.z / l) * 3.2);
    await adv(page, 90);
    await tap(page, 'KeyE');
    await adv(page, 30);
    s = await st(page);
    expect(s.mode).toBe('turret');
    await call(page, 'setTurretAuto', 0, true);
    const m0 = s.turrets.find((q: S) => q.socket === 0).shotsFired;
    await adv(page, 60);
    s = await st(page);
    expect(s.turrets.find((q: S) => q.socket === 0).manned).toBe(true);
    expect(s.turrets.find((q: S) => q.socket === 0).shotsFired).toBe(m0);
    await tap(page, 'KeyE');
    const f = await advUntil(page, `s.turrets.find((q) => q.socket === 0).target >= 0`, 60);
    log('C28 Automatik übernimmt nach s', ((f + 1) / 60).toFixed(3));
    expect(f).toBeGreaterThanOrEqual(0);
    expect((f + 1) / 60).toBeLessThanOrEqual(0.5);
    // Speichern des Schalters
    await call(page, 'setTurretAuto', 1, false);
    await call(page, 'save');
    await call(page, 'setTurretAuto', 1, true);
    await call(page, 'load');
    expect((await st(page)).turrets.find((q: S) => q.socket === 1).auto).toBe(false);
    await call(page, 'clearSave');
  });

  test('C29, C30, C32: Kuppel dämpft das Herz, bleibt bei leerem Speicher an (M3.1), Turm zerstört mit Spieler', async ({ page }) => {
    await boot(page);
    expect(TUNING.build.buildings.pylon.radius).toBe(15);
    await call(page, 'build', 3, 'pylon', 'crystal', { instant: true, free: true });
    await call(page, 'setEnergy', 100);
    await adv(page, 2);
    let s = await st(page);
    expect(s.heart.shielded).toBe(true);
    const e0 = s.energy.stored;
    await call(page, 'damageHeart', 100);
    s = await st(page);
    expect(s.heart.hp).toBeCloseTo(760, 5);
    expect(e0 - s.energy.stored).toBeCloseTo(3.0, 1);
    expect(s.combat.lastDamage.target).toBe('heart');
    expect(s.combat.lastDamage.amount).toBeCloseTo(40, 6);
    expect(s.combat.lastDamage.absorbed).toBeCloseTo(60, 6);
    // C30 (ersetzt durch M3.1 E7): leerer Speicher (Ruhe, kein Vorstrecken) → Pylon bleibt an, nur der bezahlbare Teil wird gedämpft
    await call(page, 'setEnergy', 0);
    await call(page, 'damageHeart', 100);
    await adv(page, 2);
    s = await st(page);
    expect(s.heart.hp).toBeCloseTo(660, 0);
    expect((await call(page, 'sockets'))[3].on).toBe(true);
    expect(s.hud.toast).not.toBe('Schild abgeschaltet – keine Energie');
    // ohne Kuppel (von Hand aus) −100
    await call(page, 'togglePylon', 3);
    expect((await call(page, 'sockets'))[3].on).toBe(false);
    await call(page, 'damageHeart', 100);
    expect((await st(page)).heart.hp).toBeCloseTo(560, 0);
    // C32: Turm mit Spieler zerstört → zu Fuß am Ausstiegspunkt, Toast
    const so = (await call(page, 'sockets'))[0];
    const l = Math.hypot(so.x, so.z);
    await call(page, 'teleport', so.x - (so.x / l) * 3.2, so.y + 3, so.z - (so.z / l) * 3.2);
    await adv(page, 90);
    await tap(page, 'KeyE');
    await adv(page, 30);
    expect((await st(page)).mode).toBe('turret');
    await call(page, 'damage', 0, 1000);
    await adv(page, 2);
    s = await st(page);
    expect(s.mode).toBe('foot');
    expect(s.hud.toast).toBe('Turm zerstört!');
    expect(s.mission.lost).toBe(1);
  });

  test('C48, C49, C50: Zeit fällt bei Vorwarnung auf Normal, Schnell gesperrt, Bauansicht-Zeitlupe', async ({ page }) => {
    await boot(page);
    expect(await call(page, 'setTimeScale', 'fast', { instant: true })).toBe(true);
    await call(page, 'startWave', 1);
    await adv(page, 1); // Vorwarnung beginnt im nächsten Schritt
    await adv(page, Math.round(0.36 * 60));
    let s = await st(page);
    expect(s.timeScale.step).toBe('normal');
    log('C48 Faktor 0,36 s nach Vorwarnungsbeginn', s.timeScale.current.toFixed(4));
    // ≥ 95 % des Wegs 3× → 1× zurückgelegt
    expect(s.timeScale.current - 1).toBeLessThanOrEqual(0.05 * (TUNING.time.fast - 1));
    expect(s.hud.toast).toBe('Angriff naht! Zeit normal');
    expect(s.timeScale.enemiesActive).toBe(true);
    // C49: G verweigert
    await tap(page, 'KeyG');
    s = await st(page);
    expect(s.timeScale.step).toBe('normal');
    expect(s.hud.toast).toBe('Im Kampf kein Schnellvorlauf');
    expect(await call(page, 'setTimeScale', 'fast')).toBe(false);
    // C50: Bauansicht im Angriff mit Reserve ≥ 1 s → Zeitlupe
    await call(page, 'setMissionPhase', 'attack');
    await adv(page, 2);
    await call(page, 'teleport', 0, 4, 6);
    await adv(page, 60);
    await call(page, 'setReserve', 6);
    await tap(page, 'Digit1');
    await adv(page, 10);
    s = await st(page);
    expect(s.buildView.open).toBe(true);
    expect(s.buildView.autoSlowed).toBe(true);
    expect(s.timeScale.step).toBe('slow');
    await tap(page, 'Escape');
    await adv(page, 30);
    s = await st(page);
    expect(s.buildView.open).toBe(false);
    expect(s.timeScale.step).toBe('normal');
    await call(page, 'setReserve', 0.5);
    await tap(page, 'Digit1');
    await adv(page, 10);
    s = await st(page);
    expect(s.buildView.open).toBe(true);
    expect(s.buildView.autoSlowed).toBe(false);
    expect(s.timeScale.step).toBe('normal');
    await tap(page, 'Escape');
    // in calm erlaubt
    await call(page, 'killAllEnemies');
    await call(page, 'setMissionPhase', 'calm');
    await adv(page, 30);
    expect(await call(page, 'setTimeScale', 'fast')).toBe(true);
  });

  test('C51: Hit-Stop bei Bomber-Abschuss (40 ms Echtzeit, ohne Reserve)', async ({ page }) => {
    await boot(page);
    await call(page, 'setEnemyAI', false);
    const id = await call(page, 'spawnEnemy', 'bomber', { x: 100, y: 40, z: 0 });
    await call(page, 'setTimeScale', 'slow', { instant: true });
    await adv(page, 30);
    await call(page, 'damageEnemy', id, 1000);
    await adv(page, 1); // Abschuss wird verarbeitet, Hit-Stop beginnt
    const t0 = (await st(page)).time;
    let frozen = 0;
    for (let i = 0; i < 10; i++) {
      const a = await st(page);
      await adv(page, 1);
      const b = await st(page);
      if (b.time === a.time) {
        frozen++;
        // Hit-Stop verbraucht keine Reserve
        expect(b.reserve.value).toBeCloseTo(a.reserve.value, 9);
      }
    }
    const s = await st(page);
    log('C51 eingefrorene Frames', frozen);
    expect(frozen * (1000 / 60)).toBeGreaterThanOrEqual(40 - 17);
    expect(frozen * (1000 / 60)).toBeLessThanOrEqual(40 + 17);
    expect(s.time).toBeGreaterThan(t0);
  });

  test('C52–C54: Wellen-Zeile, Richtungs-Marker, Horn und Trommel', async ({ page }) => {
    await boot(page);
    let s = await st(page);
    expect(s.hud.waveText).toMatch(/^Welle 1\/5 in 2:(29|30)$/);
    await call(page, 'startWave', 1);
    await adv(page, 2);
    s = await st(page);
    expect(s.audio.horn).toBe(true);
    expect(s.audio.drums).toBe(true);
    // in warning: großer Gruppen-Pfeil
    expect(s.hud.markers.some((m: S) => m.kind === 'group')).toBe(true);
    await call(page, 'setCameraYaw', 0);
    await call(page, 'setMissionPhase', 'attack');
    await call(page, 'setEnemyAI', false);
    await adv(page, 2);
    s = await st(page);
    const c = s.camera.position;
    // Gegner rechts hinter der Kamera (Kamera blickt bei yaw 0 nach −z); die Wellen-Räuber verschwinden
    await call(page, 'killAllEnemies');
    const id = await call(page, 'spawnEnemy', 'swarmer', { x: c.x + 80, y: c.y, z: c.z + 5 });
    await adv(page, 2);
    s = await st(page);
    expect(s.hud.waveText).toBe('Welle 1/5 · 1 Räuber');
    const mk = s.hud.markers.filter((m: S) => m.kind === 'swarm');
    expect(mk.length).toBe(1);
    // Kameraraum: rechts (x+), Höhe gleich → Pfeil am rechten Rand, Winkel ≈ 0 (± 10°)
    log('C53 Marker', mk[0]);
    expect(mk[0].x).toBeGreaterThan(1280 - 100);
    expect(Math.abs(mk[0].angle)).toBeLessThanOrEqual((10 * Math.PI) / 180);
    await page.screenshot({ path: `${SHOTS}/m3-marker.png` });
    // höchstens 8 Marker
    for (let i = 0; i < 12; i++) await call(page, 'spawnEnemy', 'swarmer', { x: c.x - 50 + i * 8, y: c.y + 5, z: c.z + 80 });
    await adv(page, 2);
    s = await st(page);
    expect(s.hud.markers.length).toBeLessThanOrEqual(8);
    expect(s.audio.voices).toBeLessThanOrEqual(24);
    // Wellenende → Trommel klingt 4 s aus
    await call(page, 'killAllEnemies');
    await adv(page, 2);
    s = await st(page);
    expect(s.mission.phase).toBe('calm');
    expect(s.audio.drums).toBe(true);
    await adv(page, 4 * 60 + 2);
    expect((await st(page)).audio.drums).toBe(false);
    void id;
  });

  test('C55, C56: Speicherstand v3 in calm, Neuladen im Angriff lädt den Checkpoint', async ({ page }) => {
    await boot(page, '?test&webgl&save&fresh');
    await call(page, 'setTurretAuto', 1, false);
    await call(page, 'setHeartHp', 432);
    await call(page, 'setMissionPhase', 'calm', 77);
    await call(page, 'save');
    await page.goto('/?test&webgl&save');
    await page.waitForFunction(() => !!(window as any).__driftholm, null, { timeout: 60_000 });
    await page.evaluate(() => { const d = (window as any).__driftholm; d.stopLoop(); d.advance(2, 1 / 60); });
    let s = await st(page);
    expect(s.mission.phase).toBe('calm');
    expect(Math.abs(s.mission.timer - 77)).toBeLessThanOrEqual(1);
    expect(s.heart.hp).toBe(432);
    expect(s.turrets.find((q: S) => q.socket === 1).auto).toBe(false);
    expect(s.glider.state).toBe('docked');
    // C56: Welle 3 – Vorwarnung schreibt Checkpoint, Neuladen im Angriff
    await call(page, 'build', 4, 'windmill', 'crystal', { instant: true, free: true });
    await call(page, 'startWave', 3);
    await adv(page, 2);
    const cpSockets = (await call(page, 'sockets')).map((q: S) => [q.state, q.type]);
    const cpEnergy = (await st(page)).energy.stored;
    await adv(page, 16 * 60);
    s = await st(page);
    expect(s.mission.phase).toBe('attack');
    await call(page, 'build', 5, 'windmill', 'crystal', { instant: true, free: true });
    await page.goto('/?test&webgl&save');
    await page.waitForFunction(() => !!(window as any).__driftholm, null, { timeout: 60_000 });
    await page.evaluate(() => { const d = (window as any).__driftholm; d.stopLoop(); d.advance(2, 1 / 60); });
    s = await st(page);
    expect(s.mission.phase).toBe('warning');
    expect(s.mission.wave).toBe(3);
    expect(s.enemies.length).toBe(0);
    expect((await call(page, 'sockets')).map((q: S) => [q.state, q.type])).toEqual(cpSockets);
    // Einnahmen der Frames bis zum Anhalten der Schleife nach dem Neuladen herausgerechnet
    expect(Math.abs(s.energy.stored - cpEnergy - s.time * s.energy.income)).toBeLessThanOrEqual(0.3);
    expect(s.hud.toast).toBe('Welle 3 beginnt erneut');
    await call(page, 'clearSave');
  });

  test('C58: Grenzen der Pools (Gegner, Geschosse, Partikel)', async ({ page }) => {
    await boot(page);
    let ids = 0;
    for (let i = 0; i < 40; i++) if ((await call(page, 'spawnEnemy', 'swarmer', { x: 60 + i * 3, y: 30, z: (i % 5) * 6 })) >= 0) ids++;
    expect(ids).toBe(TUNING.combat.maxEnemies);
    // alle Türme feuern, bemannt Dauerfeuer
    const so = (await call(page, 'sockets'))[0];
    const l = Math.hypot(so.x, so.z);
    await call(page, 'teleport', so.x - (so.x / l) * 3.2, so.y + 3, so.z - (so.z / l) * 3.2);
    await adv(page, 90);
    await tap(page, 'KeyE');
    await press(page, 'Mouse0');
    let max = { shots: 0, bolts: 0, bombs: 0, parts: 0, enemies: 0 };
    for (let i = 0; i < 30; i++) {
      await call(page, 'setEnergy', 100);
      await adv(page, 20);
      const s = await st(page);
      max = {
        shots: Math.max(max.shots, s.combat.playerShots), bolts: Math.max(max.bolts, s.combat.enemyShots), bombs: Math.max(max.bombs, s.combat.bombs),
        parts: Math.max(max.parts, s.combat.particles), enemies: Math.max(max.enemies, s.enemies.length),
      };
    }
    await release(page, 'Mouse0');
    log('C58 Höchstwerte', max);
    expect(max.shots).toBeLessThanOrEqual(200);
    expect(max.bolts).toBeLessThanOrEqual(64);
    expect(max.bombs).toBeLessThanOrEqual(24);
    expect(max.parts).toBeLessThanOrEqual(300);
    expect(max.enemies).toBeLessThanOrEqual(24);
  });

  test('C22: Welle 5 nur mit Start-Türmen schwer beschädigt; Kristall-Kuppel auf Sockel 3 ≤ 45 %, Seeds 1–8', async ({ page }) => {
    // Balance (Spezifikation 9.5, Messtabelle): passiv 2 Türme → 3 Bomber-Überflüge ≈ 434 Schaden; Kuppel ≈ 40 % davon.
    // Schwellen mit Abstand zur Messung, damit kleine Tuning-Änderungen den Test nicht kippen.
    test.setTimeout(1_500_000);
    test.skip(!!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    const seeds = [1, 2, 3, 4, 5, 6, 7, 8];
    const runWave5 = async (seed: number, pylon: boolean) => {
      await boot(page);
      await call(page, 'setSeed', seed);
      await call(page, 'teleport', 0, 4, 22);
      if (pylon) await call(page, 'build', 3, 'pylon', 'crystal', { instant: true, free: true });
      await call(page, 'startWave', 5, { skipWarning: true });
      for (let i = 0; i < 60 && (await st(page)).mission.phase === 'attack'; i++) {
        await call(page, 'setEnergy', 100); // „genug Energie“ – Kampfbalance ohne Energieknappheit (Knappheit: M3.1, tests/sim/m31.test.ts)
        await adv(page, 3 * 60);
      }
      const s = await st(page);
      const h = s.combat.hits.auto;
      return {
        dmg: Math.round(800 - s.heart.hp), phase: s.mission.phase, kills: s.mission.kills, lost: s.mission.lost, t: Math.round(s.mission.time),
        autoHits: `${h.swarmer}/${h.bomber}`, shots: s.combat.shotsTotal,
      };
    };
    const out: S[] = [];
    for (const seed of seeds) {
      const a = await runWave5(seed, false);
      const b = await runWave5(seed, true);
      out.push({ seed, ohne: a, mit: b });
      log(`C22 Seed ${seed}`, out[out.length - 1]);
      expect(['won', 'lost']).toContain(a.phase);
      expect(['won', 'lost']).toContain(b.phase);
      // ohne Kuppel: schwer beschädigt (≥ 2 volle Überflüge) oder verloren
      expect(a.dmg, `Seed ${seed} ohne Kuppel`).toBeGreaterThanOrEqual(250);
      // mit Kuppel: deutlich weniger
      expect(b.dmg, `Seed ${seed} mit Kuppel`).toBeLessThanOrEqual(0.45 * a.dmg + 1);
    }
    const mean = out.reduce((q, o) => q + o.ohne.dmg, 0) / out.length;
    log('C22 Zusammenfassung', { schadenOhne: out.map((o) => o.ohne.dmg), schadenMit: out.map((o) => o.mit.dmg), mittelOhne: Math.round(mean),
      verlorenOhne: out.filter((o) => o.ohne.phase === 'lost').length });
    // nicht trivial, aber für einen aktiven Spieler nicht chancenlos: im Mittel 40–80 % der Herz-HP
    expect(mean).toBeGreaterThanOrEqual(320);
    expect(mean).toBeLessThanOrEqual(640);
  });

  test('C21: Welle 1 nur mit den Start-Türmen (Automatik), Seeds 1–10', async ({ page }) => {
    test.setTimeout(900_000);
    test.skip(!!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    const results: S[] = [];
    for (let seed = 1; seed <= 10; seed++) {
      await boot(page);
      await call(page, 'setSeed', seed);
      await call(page, 'teleport', 0, 4, 22); // Figur aus dem Weg
      await call(page, 'startWave', 1, { skipWarning: true });
      const f = await advUntil(page, "s.mission.phase !== 'attack'", 180 * 60, 30);
      const s = await st(page);
      const towers = (await call(page, 'sockets')).filter((q: S) => q.state === 'ready' && q.type === 'turret').length;
      results.push({ seed, t: (f / 60).toFixed(1), phase: s.mission.phase, heart: s.heart.hp, towers, kills: s.mission.kills, escaped: s.mission.escaped });
      expect(s.mission.phase).toBe('calm');
      expect(s.heart.hp).toBe(800);
      expect(towers).toBeGreaterThanOrEqual(1);
    }
    log('C21 Welle 1 je Seed', results);
  });
});

test.describe('M3 Kampf – Bild und Touch', () => {
  test('Screenshot: Angriff mit Schwärmern und Bomber (Desktop)', async ({ page }) => {
    const errors = await boot(page);
    await call(page, 'build', 3, 'pylon', 'crystal', { instant: true, free: true });
    await call(page, 'startWave', 4, { skipWarning: true });
    await adv(page, 2);
    // Gegner näher holen: Anflug 12 s
    await adv(page, 12 * 60);
    await call(page, 'teleport', -4, 6, 10);
    await call(page, 'setCameraYaw', -0.5);
    await page.evaluate(() => (window as any).__driftholm.look(0, -60));
    await adv(page, 60);
    const s = await st(page);
    log('Bild: Gegner / Geschosse / Partikel', [s.enemies.length, s.combat.playerShots, s.combat.enemyShots, s.combat.particles]);
    await page.screenshot({ path: `${SHOTS}/m3-angriff.png` });
    expect(errors).toEqual([]);
  });
});

const phone = devices['Pixel 7 landscape'] ?? { ...devices['Pixel 7'], viewport: { width: 863, height: 360 } };
test.describe('M3 Touch 640×360', () => {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { defaultBrowserType: _b, ...phoneOpts } = phone as typeof phone & { defaultBrowserType?: string };
  test.use(phoneOpts);
  type Rect = { x: number; y: number; width: number; height: number };
  const rect = async (page: Page, sel: string): Promise<Rect | null> => page.locator(sel).first().boundingBox();
  const inside = (a: Rect, b: Rect) => a.x >= b.x - 0.5 && a.y >= b.y - 0.5 && a.x + a.width <= b.x + b.width + 0.5 && a.y + a.height <= b.y + b.height + 0.5;
  const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

  test('C52, C53, C4: Wellen-Zeile im Energierahmen, Medaillon, Marker mit Abstand, Tafel-Knöpfe', async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 640, height: 360 });
    const errors = await boot(page);
    await call(page, 'teleport', 0, 6, 6);
    await adv(page, 60);
    await expect(page.locator('#touch')).toHaveClass(/active/);
    const energy = (await rect(page, '#energy'))!;
    const wave = (await rect(page, '#wave-line'))!;
    const medal = (await rect(page, '#heart-medal'))!;
    const belt = (await rect(page, '#belt'))!;
    log('Touch Rechtecke energy/wave/medal/belt', [energy, wave, medal, belt]);
    expect(inside(wave, { ...energy, height: energy.height + 16 })).toBe(true);
    expect(overlaps(wave, belt)).toBe(false);
    expect(medal.x).toBeGreaterThanOrEqual(energy.x + energy.width - 50);
    expect(medal.x + medal.width).toBeLessThanOrEqual(640);
    expect(Math.round(medal.width)).toBe(40);
    for (const sel of ['.time-switch', '.tbtn-pause']) {
      const r = await rect(page, sel);
      if (r) expect(overlaps(medal, r), sel).toBe(false);
    }
    // Gegner rundum außerhalb des Bilds → Marker halten 56 px Abstand zu Bedienelementen
    await call(page, 'startWave', 5, { skipWarning: true });
    await call(page, 'setEnemyAI', false);
    await adv(page, 2);
    const c = (await st(page)).camera.position;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      await call(page, 'spawnEnemy', i % 2 ? 'swarmer' : 'bomber', { x: c.x + Math.cos(a) * 60, y: c.y + (i % 3 - 1) * 20, z: c.z + Math.sin(a) * 60 });
    }
    await adv(page, 40);
    const s = await st(page);
    expect(s.hud.markers.length).toBeGreaterThan(2);
    const controls: Rect[] = [];
    for (const sel of ['.tbtn', '.time-switch', '#belt', '#energy', '#heart-medal']) {
      for (const el of await page.locator(sel).all()) {
        if (!(await el.isVisible())) continue;
        const b = await el.boundingBox();
        if (b && b.width > 0) controls.push(b);
      }
    }
    for (const m of s.hud.markers) {
      for (const b of controls) {
        const dx = Math.max(b.x - m.x, 0, m.x - (b.x + b.width)), dy = Math.max(b.y - m.y, 0, m.y - (b.y + b.height));
        expect(Math.hypot(dx, dy), `Marker ${JSON.stringify(m)} an ${JSON.stringify(b)}`).toBeGreaterThanOrEqual(TUNING.combat.markerTouchClear - 1);
      }
    }
    await page.screenshot({ path: `${SHOTS}/m3-touch-640-angriff.png` });
    // Turm-Menü mit 5 Zeilen passt ins Bild
    await call(page, 'killAllEnemies');
    await call(page, 'setMissionPhase', 'calm');
    const so = (await call(page, 'sockets'))[0];
    const l = Math.hypot(so.x, so.z);
    await call(page, 'teleport', so.x - (so.x / l) * 3.2, so.y + 3, so.z - (so.z / l) * 3.2);
    await adv(page, 90);
    const gear = (await rect(page, '.tbtn-gear'))!;
    await page.touchscreen.tap(gear.x + gear.width / 2, gear.y + gear.height / 2);
    await adv(page, 20);
    expect((await st(page)).buildingMenu.rows).toEqual(['enter', 'auto', 'repair', 'demolish', 'close']);
    const menuR = (await rect(page, '#bmenu'))!;
    expect(menuR.y).toBeGreaterThanOrEqual(-0.5);
    expect(menuR.y + menuR.height).toBeLessThanOrEqual(360.5);
    await page.screenshot({ path: `${SHOTS}/m3-touch-640-turmmenue.png` });
    await tap(page, 'Escape');
    // Niederlage-Tafel: Knöpfe ≥ 64 px, im Bild, per Touch bedienbar
    await call(page, 'startWave', 1);
    await adv(page, 2);
    await call(page, 'setHeartHp', 0);
    await advUntil(page, "s.hud.overlay === 'defeat'", 400, 10);
    const panel = (await rect(page, '#panel'))!;
    expect(panel.y).toBeGreaterThanOrEqual(-0.5);
    expect(panel.y + panel.height).toBeLessThanOrEqual(360.5);
    for (const b of await page.locator('#panel .pn-btn').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(64);
    await page.screenshot({ path: `${SHOTS}/m3-touch-640-niederlage.png` });
    const first = (await page.locator('#panel .pn-btn').first().boundingBox())!;
    await page.touchscreen.tap(first.x + first.width / 2, first.y + first.height / 2);
    await adv(page, 2);
    expect((await st(page)).hud.overlay).toBe('none');
    expect((await st(page)).mission.phase).toBe('warning');
    expect(errors).toEqual([]);
  });
});
