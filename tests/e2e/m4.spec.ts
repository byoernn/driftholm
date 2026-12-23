/**
 * M4 – Ausbau: E2E-Abnahmetests (docs/specs/M4-ausbau.md, Abschnitt 17) über die Debug-API.
 * T1–T10 Desktop/Gamepad, TT1–TT7 Touch (Pixel 7 quer, 640×360, 844×390). Läuft mit `/?test&webgl`, Zeit deterministisch per
 * advance(frames, dt). Lange Simulationen sind auf CI übersprungen (laufen lokal vor jedem Merge).
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { settleBelt, expectRectsNear } from './layout-helpers';
import { TUNING } from '../../src/config/tuning';
import { SHOTS, type S, boot, reload, st, adv, advQ, call, advUntil, log, tap, press, release, finishWave, nearSocket } from './m3-qa-helpers';

const phoneDev = devices['Pixel 7 landscape'] ?? { ...devices['Pixel 7'], viewport: { width: 863, height: 360 } };
const { defaultBrowserType: _dbt, ...phone } = phoneDev as typeof phoneDev & { defaultBrowserType?: string };
void _dbt;

/** Figur neben den Herzstein stellen (Füße auf dem Boden, ≤ 2,6 m vom Rand). */
async function nearHeart(page: Page) {
  await call(page, 'teleport', 0, 4, 2.9);
  await adv(page, 90);
}
/** Toasts der nächsten n Frames in Reihenfolge sammeln (jeder Text einmal). */
async function collectToasts(page: Page, frames: number): Promise<string[]> {
  return page.evaluate((frames) => {
    const d = (window as any).__driftholm; // eslint-disable-line @typescript-eslint/no-explicit-any
    const out: string[] = [];
    for (let i = 0; i < frames; i++) {
      const t = d.state().hud.toast as string;
      if (t && out[out.length - 1] !== t) out.push(t);
      d.advanceQuiet(1, 1 / 60);
    }
    return out;
  }, frames);
}
/** verschiedene Relikt-Arten (Schlüssel) – je Gürtelplatz eine */
const KINDS = ['windmill:crystal', 'generator:crystal', 'pylon:crystal', 'turret:crystal', 'hailTower:crystal', 'windmill:glut', 'generator:glut', 'pylon:glut', 'turret:glut'];
async function giveKinds(page: Page, n: number, each = 1) {
  for (let i = 0; i < n; i++) { const [t, v] = KINDS[i].split(':'); await call(page, 'giveRelic', t, v, each); }
}

/** Bedienelemente und HUD-Blöcke, die sich nicht überlappen dürfen (Eltern/Kind-Paare ausgenommen) */
const SELS = ['.tbtn', '.time-switch', '#belt', '.store-tab', '.belt-tab', '#energy', '#heart-medal', '#wave-line', '#time-display', '#panel .pn-btn', '#bmenu', '#view-info', '#score-box', '#prio'];
async function measure(page: Page, sels: string[] = SELS) {
  return page.evaluate((sels) => {
    const els: HTMLElement[] = [];
    const boxes: { name: string; x: number; y: number; w: number; h: number }[] = [];
    const vis = (el: HTMLElement) => {
      for (let p: HTMLElement | null = el; p; p = p.parentElement) {
        const c = getComputedStyle(p);
        if (c.display === 'none' || c.visibility === 'hidden' || Number(c.opacity) < 0.05) return false;
      }
      return true;
    };
    for (const sel of sels) {
      document.querySelectorAll(sel).forEach((n) => {
        const el = n as HTMLElement;
        if (els.includes(el) || !vis(el)) return;
        const b = el.getBoundingClientRect();
        if (b.width < 1 || b.height < 1) return;
        els.push(el);
        const txt = (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 16);
        boxes.push({ name: `${sel}${txt ? '「' + txt + '」' : ''}`, x: b.x, y: b.y, w: b.width, h: b.height });
      });
    }
    const over: string[] = [], outside: string[] = [];
    const W = innerWidth, H = innerHeight;
    for (let i = 0; i < boxes.length; i++) {
      const a = boxes[i];
      if (a.x < -0.5 || a.y < -0.5 || a.x + a.w > W + 0.5 || a.y + a.h > H + 0.5) outside.push(a.name);
      for (let j = i + 1; j < boxes.length; j++) {
        const b = boxes[j];
        if (els[i].contains(els[j]) || els[j].contains(els[i])) continue;
        const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (ox > 0.5 && oy > 0.5) over.push(`${a.name} ↔ ${b.name} (${ox.toFixed(0)}×${oy.toFixed(0)} px)`);
      }
    }
    const t = document.getElementById('toast');
    let toastOver: string[] = [];
    if (t && vis(t) && (t.textContent ?? '').trim()) {
      const tb = t.getBoundingClientRect();
      toastOver = boxes.filter((b) => Math.min(tb.right, b.x + b.w) - Math.max(tb.x, b.x) > 0.5 && Math.min(tb.bottom, b.y + b.h) - Math.max(tb.y, b.y) > 0.5).map((b) => b.name);
    }
    return { boxes, over, outside, toastOver };
  }, sels);
}
function markerViolations(markers: S[], boxes: { name: string; x: number; y: number; w: number; h: number }[]) {
  const ctrl = boxes.filter((b) => /tbtn|time-switch|#belt|#energy|#heart-medal|store-tab/.test(b.name));
  const bad: string[] = [];
  for (const m of markers) for (const b of ctrl) {
    const dx = Math.max(b.x - m.x, 0, m.x - (b.x + b.w)), dy = Math.max(b.y - m.y, 0, m.y - (b.y + b.h));
    if (Math.hypot(dx, dy) < TUNING.combat.markerTouchClear - 1) bad.push(`${m.kind}@${m.x.toFixed(0)},${m.y.toFixed(0)} ↔ ${b.name}`);
  }
  return bad;
}
async function ringOfEnemies(page: Page, r = 70) {
  const c = (await st(page)).camera.position;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    await call(page, 'spawnEnemy', i % 3 ? 'swarmer' : 'bomber', { x: c.x + Math.cos(a) * r, y: c.y + ((i % 3) - 1) * 25, z: c.z + Math.sin(a) * r });
  }
}
async function tapEl(page: Page, sel: string, nth = 0) {
  const b = (await page.locator(sel).nth(nth).boundingBox())!;
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await adv(page, 2);
}

test.describe('M4 Ausbau (Desktop/Gamepad)', () => {
  test('T1: Wellen-Kniff, Toasts in Reihenfolge, Werkbank über das Herzstein-Menü, Platz 6 frei (G2–G4, G13)', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await boot(page);
    let s = await st(page);
    expect(s.belt.slotCount).toBe(5);
    expect(s.belt.locked).toBe(3);
    expect(s.progress.learned.beltSlot).toBe(0);
    // gesperrter Platz: Taste 7 → Hinweis, keine Bauansicht
    await giveKinds(page, 1);
    await tap(page, 'Digit7');
    s = await st(page);
    expect(s.buildView.open).toBe(false);
    expect(s.hud.toast).toBe('Platz 7 gesperrt – Kniff „Gürtelöse“ an der Werkbank');
    // Welle 1 gewinnen → „überstanden“, „Belohnung: +30 E“, „Kniff gelernt …“
    await call(page, 'startWave', 1, { skipWarning: true });
    await adv(page, 2);
    await call(page, 'killAllEnemies');
    const toasts = await collectToasts(page, 14 * 60);
    log('T1 Toasts', toasts);
    const i1 = toasts.indexOf('Welle 1 überstanden'), i2 = toasts.findIndex((t) => t.startsWith('Belohnung: ')), i3 = toasts.indexOf('Kniff gelernt: Gürtelöse – an der Werkbank ausbauen');
    expect(i1).toBeGreaterThanOrEqual(0);
    expect(i2).toBeGreaterThan(i1);
    expect(i3).toBeGreaterThan(i2);
    s = await st(page);
    expect(s.progress.learned.beltSlot).toBe(1);
    expect(s.progress.ready).toBe(1);
    expect(s.workbench.hammer).toBe(true);
    await expect(page.locator('#heart-hammer')).toBeVisible();
    // Herzstein-Menü (E) → Werkbank → Gürtelöse bestätigen
    await call(page, 'setEnergy', 100);
    await nearHeart(page);
    await tap(page, 'KeyE');
    s = await st(page);
    expect(s.buildingMenu.socket).toBe(-1);
    expect(s.buildingMenu.rows).toEqual(['repair', 'workbench', 'map', 'close']);
    await tap(page, 'KeyS');
    await tap(page, 'Enter');
    s = await st(page);
    expect(s.workbench.open).toBe(true);
    expect(s.workbench.rows.map((r: S) => r.id)).toEqual(['beltSlot', 'close']);
    expect(s.workbench.rows[0]).toMatchObject({ level: 1, cost: 20, time: 8, disabled: false });
    await expect(page.locator('#bmenu .bm-title')).toContainText('Werkbank');
    await page.screenshot({ path: `${SHOTS}/m4-werkbank-desktop.png` });
    const e0 = s.energy.stored;
    await tap(page, 'Enter');
    s = await st(page);
    expect(s.workbench.open).toBe(false); // closeOnStart
    expect(s.progress.job).toMatchObject({ id: 'beltSlot', level: 1 });
    expect(s.workbench.hammer).toBe(false);
    // 8 s → fertig, −20 E (± Einnahme), Platz 6 frei
    await advQ(page, 8 * 60 + 6);
    s = await st(page);
    expect(s.progress.job).toBeNull();
    expect(s.progress.done.beltSlot).toBe(1);
    expect(s.belt.slotCount).toBe(6);
    expect(s.belt.locked).toBe(2);
    expect(s.energy.stored).toBeLessThan(e0 - 20 + 8 * 1.5 + 1);
    // Taste 6 öffnet die Bauansicht mit Platz 6
    await giveKinds(page, 6);
    await call(page, 'teleport', 4, 4, 4);
    await adv(page, 30);
    await tap(page, 'Digit6');
    s = await st(page);
    expect(s.buildView.open).toBe(true);
    expect(s.buildView.relicSlot).toBe(5);
    expect(errors).toEqual([]);
  });

  test('T2: Auftrag ruht im Kampf (held, 0 E, Sanduhr) und läuft in der Ruhe von selbst weiter (G7)', async ({ page }) => {
    const errors = await boot(page);
    await call(page, 'learnKniff', 'reserve');
    await call(page, 'setEnergy', 100);
    expect(await call(page, 'startKniff', 'reserve')).toBe(true);
    await adv(page, 60);
    let s = await st(page);
    const p0 = s.progress.job.progress, d0 = s.progress.job.drawn;
    expect(p0).toBeGreaterThan(0.1);
    await call(page, 'setMissionPhase', 'warning', 15);
    await adv(page, 2);
    // Werkbank-Zeile im Herzstein-Menü ausgegraut
    await nearHeart(page);
    await tap(page, 'KeyE');
    s = await st(page);
    expect(s.buildingMenu.enabled[s.buildingMenu.rows.indexOf('workbench')]).toBe(false);
    await tap(page, 'Escape');
    await advQ(page, 10 * 60);
    s = await st(page);
    expect(s.progress.job.held).toBe(true);
    expect(s.progress.job.progress).toBeCloseTo(p0, 1);
    expect(s.progress.job.drawn).toBeCloseTo(d0, 0);
    expect(s.energy.circles.maintenance.held).toBeGreaterThanOrEqual(1);
    await call(page, 'setMissionPhase', 'calm', 90);
    const n = await advUntil(page, 's.progress.job === null', 10 * 60);
    expect(n).toBeGreaterThan(0);
    s = await st(page);
    expect(s.progress.done.reserve).toBe(1);
    expect(s.timeScale.reserve.max).toBe(8);
    expect(s.reserve.max).toBe(8);
    expect(errors).toEqual([]);
  });

  test('T3: Abbrechen (50 % zurück), zweiter Auftrag gesperrt, Stufen-Zeile (G5, G8, G9)', async ({ page }) => {
    const errors = await boot(page);
    await call(page, 'learnKniff', 'beltSlot', 2);
    await call(page, 'learnKniff', 'stack', 1);
    await call(page, 'setEnergy', 100);
    await call(page, 'startKniff', 'beltSlot');
    expect(await call(page, 'startKniff', 'stack')).toBe(false);
    await adv(page, 120);
    await nearHeart(page);
    expect(await call(page, 'workbenchOpen')).toBe(true);
    await adv(page, 2);
    let s = await st(page);
    log('T3 Zeilen', s.workbench.rows);
    expect(s.workbench.rows.map((r: S) => r.row)).toEqual(['jobCancel', 'kniff', 'kniff', 'close']);
    const belt = s.workbench.rows.find((r: S) => r.row === 'kniff' && r.id === 'beltSlot');
    expect(belt.label).toBe('Gürtelöse 2/3');
    expect(belt.disabled).toBe(true);
    expect(belt.reason).toBe('Werkbank belegt');
    expect(s.workbench.rows.find((r: S) => r.id === 'stack').reason).toBe('Werkbank belegt');
    await expect(page.locator('#bmenu .bm-row').first()).toContainText('Gürtelöse 1/3');
    const drawn = s.progress.job.drawn, e0 = s.energy.stored;
    await call(page, 'workbenchTap', 0);
    s = await st(page);
    expect(s.progress.job).toBeNull();
    expect(s.progress.learned.beltSlot).toBe(2);
    expect(s.energy.stored).toBeGreaterThanOrEqual(e0 + drawn * 0.5 - 0.5);
    // der Abbruch-Hinweis reiht sich hinter die noch wartenden Lern-Hinweise
    const toasts = await collectToasts(page, 12 * 60);
    log('T3 Toasts', toasts);
    expect(toasts.some((t) => t.startsWith('Ausbau abgebrochen · +'))).toBe(true);
    // jetzt frei: Zeile Gürtelöse 1/3 aktiv
    s = await st(page);
    expect(s.workbench.rows.find((r: S) => r.id === 'beltSlot').disabled).toBe(false);
    expect(errors).toEqual([]);
  });

  test('T4: Fund K1 auf der Felsnase unter dem Rand – Klingeln, Aufsammeln, Rückweg mit Jetpack (G10)', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await boot(page);
    const finds = await call(page, 'finds');
    const k1 = finds.find((f: S) => f.id === 'K1');
    log('T4 K1', k1);
    // Klingeln ab 12 m
    const c0 = (await st(page)).audio.chimes;
    await call(page, 'teleport', k1.x * 0.7, k1.y + 8, k1.z * 0.7);
    await adv(page, 30);
    // an den Rand und hinunter auf die Felsnase
    await call(page, 'teleport', k1.x, k1.y + 3, k1.z);
    const toasts = await collectToasts(page, 4 * 60);
    log('T4 Toasts', toasts);
    let s = await st(page);
    expect(s.audio.chimes).toBeGreaterThan(c0);
    expect(s.player.dead).toBe(false);
    expect(s.player.grounded).toBe(true);
    expect(Math.abs(s.player.y - k1.y)).toBeLessThan(2.5);
    expect(s.progress.found).toContain('K1');
    expect(s.progress.learned.beltSlot).toBe(1);
    expect(toasts).toContain('Kniff gefunden: Gürtelöse');
    await page.screenshot({ path: `${SHOTS}/m4-fund-k1.png` });
    // Rückweg: zur Inselmitte blicken, Jetpack + vorwärts
    const yaw = Math.atan2(k1.x, k1.z); // Vorwärts = (−sin, −cos) → zur Mitte
    await call(page, 'setCameraYaw', yaw);
    // erst senkrecht hoch (die Felsnase ragt über den Rand hinaus), über der Kante dann vorwärts zur Mitte
    await press(page, 'Space');
    let back = -1, fwd = false, maxY = -1e9;
    for (let i = 0; i < 16 && back < 0; i++) {
      await adv(page, 30);
      s = await st(page);
      maxY = Math.max(maxY, s.player.y);
      if (!fwd && s.player.y > k1.y + TUNING.progress.finds[0].ledge!.below + 1) { fwd = true; await press(page, 'KeyW'); }
      const r = Math.hypot(s.player.x, s.player.z);
      if (s.player.grounded && r < (await call(page, 'homeEdge', Math.atan2(s.player.z, s.player.x))) - 1) back = i;
      if (i === 5) await release(page, 'Space');
    }
    await release(page, 'KeyW');
    await release(page, 'Space');
    log('T4 Rückweg nach Halbsekunden', { back, fwd, maxY, k1y: k1.y });
    expect(back).toBeGreaterThanOrEqual(0);
    expect(errors).toEqual([]);
  });

  test('T5: Truhenhaus – Überlauf zur Truhe, Bau aus der Truhe, Ein-/Auslagern, Zerstörung verteilt (G22–G26)', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = await boot(page);
    expect(await call(page, 'build', 5, 'vault', 'crystal', { instant: true, free: true })).toBe(true);
    // nur ein Truhenhaus
    expect(await call(page, 'build', 6, 'vault', 'crystal', { instant: true, free: true })).toBe(false);
    await giveKinds(page, 5, 3);
    let s = await st(page);
    expect(s.vault.socket).toBe(5);
    expect(s.belt.slots.every((x: S) => x && x.n === 3)).toBe(true);
    // Relikt auf Mooszahn aufsammeln → Funke zur Truhe
    const relic = (await call(page, 'relics')).find((r: S) => r.island === 'neighbor' && !r.collected);
    await call(page, 'teleport', relic.x, relic.y + 0.5, relic.z);
    await adv(page, 20);
    s = await st(page);
    expect(s.vault.flights).toBe(1);
    expect(s.hud.toast).toBe('Gürtel voll – Relikt zur Truhe');
    await advQ(page, Math.ceil(TUNING.vault.flightTime * 60) + 4);
    s = await st(page);
    expect(s.vault.flights).toBe(0);
    expect(s.vault.slots.filter(Boolean).length).toBe(1);
    // Bauansicht: F → Truhe, Bau aus der Truhe
    await call(page, 'vaultGive', 'windmill:crystal', 2);
    await call(page, 'teleport', 4, 4, 4);
    await adv(page, 60);
    await tap(page, 'KeyB');
    await adv(page, 40);
    s = await st(page);
    expect(s.buildView.open).toBe(true);
    await tap(page, 'KeyF');
    s = await st(page);
    expect(s.vault.open).toBe(true);
    await expect(page.locator('#belt')).toHaveClass(/vault/);
    await page.screenshot({ path: `${SHOTS}/m4-truhe-bauansicht-desktop.png` });
    // Fach mit dem Windrad wählen
    const slot = s.vault.slots.findIndex((x: S) => x && x.key === 'windmill:crystal');
    await tap(page, `Digit${slot + 1}`);
    await adv(page, 30);
    s = await st(page);
    const vBefore = s.vault.slots[slot].n;
    expect(s.buildView.socket).toBeGreaterThanOrEqual(0);
    await call(page, 'viewConfirm');
    await adv(page, 4);
    s = await st(page);
    expect(s.vault.slots[slot]?.n ?? 0).toBe(vBefore - 1);
    // Auslagern bei vollem Gürtel → „Gürtel voll“
    if (!s.buildView.open) { await tap(page, 'KeyB'); await adv(page, 40); await tap(page, 'KeyF'); }
    await tap(page, 'KeyX');
    s = await st(page);
    expect(s.hud.toast).toBe('Gürtel voll');
    // zurück zum Gürtel, Einlagern
    await tap(page, 'KeyF');
    s = await st(page);
    expect(s.vault.open).toBe(false);
    const used0 = s.vault.slots.reduce((a: number, x: S) => a + (x?.n ?? 0), 0), belt0 = s.inventory;
    await tap(page, 'KeyX');
    s = await st(page);
    expect(s.vault.slots.reduce((a: number, x: S) => a + (x?.n ?? 0), 0)).toBe(used0 + 1);
    log('T5 Gürtel vorher/nachher', [belt0, s.inventory]);
    await tap(page, 'Escape');
    await adv(page, 30);
    // Zerstörung: Inhalt fällt im Kreis um den Sockel
    const n = s.vault.slots.reduce((a: number, x: S) => a + (x?.n ?? 0), 0);
    const d0 = (await call(page, 'dropped')).length;
    await call(page, 'damage', 5, 9999);
    await adv(page, 2);
    s = await st(page);
    expect(s.vault.socket).toBe(-1);
    expect(s.vault.slots.every((x: S) => !x)).toBe(true);
    const dropped = await call(page, 'dropped');
    expect(dropped.length - d0).toBe(n);
    const so = (await call(page, 'sockets'))[5];
    for (const d of dropped.slice(d0)) expect(Math.hypot(d.x - so.x, d.z - so.z)).toBeLessThanOrEqual(TUNING.vault.spillRadius + 0.01);
    expect(errors).toEqual([]);
  });

  test('T6: Hagelturm – Salventakt und Schaden, Bombe abgefangen, Bombenwache, Notbetrieb (G27–G33)', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = await boot(page);
    await call(page, 'setTurretAuto', 0, false);
    await call(page, 'setTurretAuto', 1, false);
    expect(await call(page, 'build', 7, 'hailTower', 'crystal', { instant: true, free: true })).toBe(true);
    await call(page, 'setEnergy', 150);
    await call(page, 'setEnemyAI', false);
    const so = (await call(page, 'sockets'))[7];
    // Gruppe aus 3 Schwärmern 25 m außen, 12 m hoch
    const l = Math.hypot(so.x, so.z), gx = so.x + (so.x / l) * 25, gz = so.z + (so.z / l) * 25;
    const ids: number[] = [];
    for (let i = 0; i < 3; i++) ids.push(await call(page, 'spawnEnemy', 'swarmer', { x: gx + i * 1.2, y: so.y + 12, z: gz }));
    await adv(page, 6 * 60);
    let s = await st(page);
    log('T6 Hagel', s.hail);
    const h = s.hail[0];
    expect(h.bursts).toBeGreaterThanOrEqual(3);
    expect(h.bursts).toBeLessThanOrEqual(Math.ceil(6 / TUNING.combat.hail.reload) + 1);
    expect(h.hits).toBeGreaterThanOrEqual(6);
    expect(s.enemies.filter((e: S) => ids.includes(e.id)).every((e: S) => e.hp < e.maxHp)).toBe(true);
    await page.screenshot({ path: `${SHOTS}/m4-hagelturm.png` });
    await call(page, 'killAllEnemies');
    await adv(page, 30);
    // Bombe über dem Herzstein → abgefangen, kein Herzschaden
    const hp0 = s.heart.hp;
    await call(page, 'dropBomb', { x: 0.5, z: 0.5 });
    await adv(page, 3 * 60);
    s = await st(page);
    expect(s.hail[0].bombsDowned).toBe(1);
    expect(s.heart.hp).toBe(hp0);
    expect(s.combat.bombs).toBe(0);
    // Bombenwache: Bomber ≤ 45 m vom Herz → keine Salven auf Schwärmer
    const b0 = s.hail[0].bursts;
    const bomber = await call(page, 'spawnEnemy', 'bomber', { x: 30, z: 10 });
    for (let i = 0; i < 3; i++) await call(page, 'spawnEnemy', 'swarmer', { x: gx + i * 1.2, y: so.y + 12, z: gz });
    await adv(page, 3 * 60);
    s = await st(page);
    expect(s.hail[0].watch).toBe(true);
    expect(s.hail[0].bursts).toBe(b0);
    // Notbetrieb: Bomber weg, Energie 0 → Salven mit doppeltem Abstand, kostenlos
    await call(page, 'killEnemy', bomber);
    await adv(page, 30);
    const b1 = (await st(page)).hail[0].bursts;
    // Speicher dauerhaft leer halten (Grundeinnahme würde sonst einzelne Salven bezahlen)
    const starvedFrames = await page.evaluate(() => {
      const d = (window as any).__driftholm; // eslint-disable-line @typescript-eslint/no-explicit-any
      let n = 0;
      for (let i = 0; i < 8 * 60; i++) { d.setEnergy(0); d.advanceQuiet(1, 1 / 60); if (d.state().hail[0].starved) n++; }
      return n;
    });
    s = await st(page);
    expect(starvedFrames).toBeGreaterThan(8 * 60 * 0.8);
    log('T6 Notbetrieb', { bursts: s.hail[0].bursts - b1, starved: s.hail[0].starved });
    expect(s.hail[0].bursts - b1).toBeGreaterThanOrEqual(1);
    expect(s.hail[0].bursts - b1).toBeLessThanOrEqual(Math.ceil(8 / (TUNING.combat.hail.reload * TUNING.combat.hail.starvedIntervalMul)) + 1);
    // nicht bemannbar: E am Hagelturm öffnet das Gebäudemenü mit Automatik-Schalter
    await call(page, 'killAllEnemies');
    await nearSocket(page, 7);
    await tap(page, 'KeyE');
    s = await st(page);
    expect(s.mode).toBe('foot');
    expect(s.buildingMenu.rows).toContain('auto');
    expect(s.buildingMenu.rows).not.toContain('enter');
    expect(errors).toEqual([]);
  });

  test('T7: alle Kniffe ausgebaut – Werte, Zeitlupe 10 s, Erzeuger-Einnahme (G12, G35)', async ({ page }) => {
    const errors = await boot(page);
    await call(page, 'build', 4, 'generator', 'crystal', { instant: true, free: true });
    await call(page, 'build', 6, 'windmill', 'crystal', { instant: true, free: true });
    await call(page, 'setWind', 1);
    await adv(page, 10);
    const s0 = await st(page);
    for (const id of await call(page, 'kniffIds')) await call(page, 'completeKniff', id, (TUNING.progress.kniffe as S)[id].levels);
    await adv(page, 10);
    const s = await st(page);
    expect(s.belt.slotCount).toBe(8);
    expect(s.belt.locked).toBe(0);
    expect(s.belt.stackLimit).toBe(TUNING.belt.stackSteps[TUNING.belt.stackSteps.length - 1]);
    expect(s.timeScale.reserve.max).toBe(10);
    expect(s.timeScale.reserve.regen).toBeCloseTo(0.3, 6);
    expect(s.reserve.max).toBe(10);
    const P = TUNING.progress.kniffe;
    expect(s.energy.capacity - s0.energy.capacity).toBeCloseTo(P.generator.capacity, 3);
    const mill = 1.5 * 1; // Kristall-Windrad bei Wind 1
    expect(s.energy.income - s0.energy.income).toBeCloseTo(P.generator.income + mill * (P.windmill.mul - 1), 2);
    // Zeitlupe: volle 10 s Reserve
    await call(page, 'setReserve', 10);
    expect(await call(page, 'setTimeScale', 'slow')).toBe(true);
    await advQ(page, Math.round(9.8 * 60));
    expect((await st(page)).timeScale.step).toBe('slow');
    await advQ(page, 30);
    expect((await st(page)).timeScale.step).toBe('normal');
    expect(errors).toEqual([]);
  });

  test('T8: Sieg Mission 1 → Himmelskarte → Ankunft an der Sturmkante (M5 R41), Wellen der Sturmkante, Neubeginn lädt den Missions-Startstand (G36–G40)', async ({ page }) => {
    test.setTimeout(240_000);
    test.skip(!!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
    const errors = await boot(page);
    await call(page, 'startWave', 5, { skipWarning: true });
    await adv(page, 2);
    await finishWave(page);
    await adv(page, 2);
    let s = await st(page);
    expect(s.mission.phase).toBe('won');
    expect(s.hud.overlay).toBe('victory');
    expect(s.hud.panelButtons).toEqual(['Zur Himmelskarte', 'Weiter bauen', 'Mission neu beginnen']);
    expect(s.hud.panelSel).toBe(0);
    expect(s.mission.missionsWon).toContain('m1');
    await page.screenshot({ path: `${SHOTS}/m4-sieg-m1.png` });
    expect(await call(page, 'victoryChoice', 'next')).toBe(true);
    await adv(page, 2);
    s = await st(page);
    expect(s.hud.overlay).toBe('none');
    expect(s.map.open).toBe(true);
    // M5 R41: Ankunft an D (hier sofort, T8 der M5-Spezifikation) beginnt Mission 2
    expect(await call(page, 'mapClose')).toBe(true);
    expect(await call(page, 'travelTo', 'D', { instant: true })).toBe('');
    await adv(page, 2);
    s = await st(page);
    expect(s.voyage.node).toBe('D');
    expect(s.mission).toMatchObject({ id: 'm2', name: 'Sturmkante', phase: 'calm', wavesDone: 0, wavesTotal: 6, missionStart: true });
    expect(Math.abs(s.mission.timer - 150)).toBeLessThan(1);
    expect(s.hud.waveText).toMatch(/^Sturmkante · Welle 1\/6 in 2:(29|30)$/);
    // Fortschritt nach dem Start (wird beim Neubeginn verworfen), Kniffe/Gürtel bleiben
    await call(page, 'build', 4, 'windmill', 'crystal', { instant: true, free: true });
    // Wellen 1–6: Gruppen der Sturmkante
    await call(page, 'setEnemyAI', false);
    const L = TUNING.missions.m2.list;
    // Nachmessung 11.3: W4–W6 haben mehr Räuber als der Pool (maxEnemies) – spätere Gruppen warten auf Platz; die Wellen-Zeile
    // zählt erschienene und wartende
    const maxE = TUNING.combat.maxEnemies;
    for (let n = 1; n <= 6; n++) {
      await call(page, 'startWave', n, { skipWarning: true });
      const total = L[n - 1].groups.reduce((a, g) => a + g.swarmers + g.bombers, 0);
      await adv(page, 2);
      s = await st(page);
      expect(s.hud.waveText).toBe(`Welle ${n}/6 · ${total} Räuber`);
      let spawned = 0;
      for (let k = 0; k < 20; k++) {
        await advUntil(page, `s.mission.spawnedPending === 0 || s.enemies.length >= ${maxE}`, 60 * 60, 30);
        s = await st(page);
        expect(s.enemies.length).toBeLessThanOrEqual(maxE);
        spawned += s.enemies.length;
        const done = s.mission.spawnedPending === 0;
        await call(page, 'killAllEnemies');
        await adv(page, 2);
        if (done) break;
      }
      expect(spawned).toBe(total);
    }
    await call(page, 'setEnemyAI', true);
    // Sieg Mission 2: eigener Titel, zwei Knöpfe (keine weitere Mission)
    await adv(page, 2);
    s = await st(page);
    expect(s.mission.phase).toBe('won');
    expect(s.hud.overlay).toBe('victory');
    await expect(page.locator('#panel .pn-title')).toHaveText('Die Sturmkante hält');
    expect(s.hud.panelButtons).toEqual(['Zur Himmelskarte', 'Weiter bauen', 'Mission neu beginnen']);
    await page.screenshot({ path: `${SHOTS}/m4-sieg-m2.png` });
    // „Mission neu beginnen“ → Stand beim Start der Sturmkante
    expect(await call(page, 'victoryChoice', 'restart')).toBe(true);
    await adv(page, 2);
    s = await st(page);
    expect(s.mission).toMatchObject({ id: 'm2', phase: 'calm', wavesDone: 0 });
    expect((await call(page, 'sockets'))[4].state).toBe('empty');
    expect(s.heart.hp).toBe(TUNING.heart.hp);
    expect(errors).toEqual([]);
  });

  test('T8b: Review R1 – Neuladen im Kampf und „Welle wiederholen“ behalten den Startstand; Neubeginn bleibt in Mission 2', async ({ page }) => {
    test.setTimeout(120_000);
    const Q = '?test&webgl&save';
    const errors = await boot(page, Q);
    await call(page, 'build', 4, 'windmill', 'crystal', { instant: true, free: true });
    expect(await call(page, 'startMission', 'm2')).toBe(true);
    // nach dem Missionsbeginn gebaut → beim Neubeginn verworfen
    await call(page, 'build', 5, 'generator', 'crystal', { instant: true, free: true });
    await call(page, 'startWave', 1);
    await adv(page, 10);
    let s = await st(page);
    expect(s.mission).toMatchObject({ id: 'm2', phase: 'warning', missionStart: true });
    // Vorrang-Wechsel im Kampf schreibt den Checkpoint als Speicher (saveCheckpoint) – mit Startstand
    await call(page, 'setPriority', 'shield');
    const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), TUNING.save.key);
    expect(saved.missionStart).not.toBeNull();
    await reload(page, Q);
    s = await st(page);
    expect(s.mission).toMatchObject({ id: 'm2', phase: 'warning', missionStart: true });
    // Niederlage → „Welle wiederholen“ (Checkpoint) → Startstand bleibt
    await call(page, 'setMissionPhase', 'lost');
    await advUntil(page, "s.hud.overlay === 'defeat'", 400);
    expect(await call(page, 'defeatChoice', 'retry')).toBe(true);
    await adv(page, 2);
    s = await st(page);
    expect(s.mission).toMatchObject({ id: 'm2', phase: 'warning', missionStart: true });
    // Niederlage → „Mission neu beginnen“ → Stand beim Start der Sturmkante (nicht Mission 1)
    await call(page, 'setMissionPhase', 'lost');
    await advUntil(page, "s.hud.overlay === 'defeat'", 400);
    expect(await call(page, 'defeatChoice', 'restart')).toBe(true);
    await adv(page, 2);
    s = await st(page);
    expect(s.mission).toMatchObject({ id: 'm2', phase: 'calm', wavesDone: 0, missionStart: true });
    const so = await call(page, 'sockets');
    expect(so[4]).toMatchObject({ state: 'ready', type: 'windmill' });
    expect(so[5].state).toBe('empty');
    expect(errors).toEqual([]);
  });

  test('T8c: B1 – Sturmkante erklärt den Vorrang einmal zu Beginn der ersten Vorwarnung (hinter dem Vorwarnungs-Toast)', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await boot(page);
    expect(await call(page, 'startMission', 'm2')).toBe(true);
    await adv(page, 200); // Start-Toast abklingen lassen
    await call(page, 'startWave', 1);
    const t = await collectToasts(page, 60 * 12);
    const iWarn = t.findIndex((x) => x.startsWith('Räuber im Anflug · Vorrang:'));
    const iHint = t.findIndex((x) => x.startsWith('Bomber über der Insel:'));
    expect(iWarn).toBeGreaterThanOrEqual(0);
    expect(iHint).toBe(iWarn + 1);
    expect(t[iHint]).toContain('ermüdet');
    // erneute erste Vorwarnung derselben Mission: kein zweites Mal
    await call(page, 'startWave', 1);
    const t2 = await collectToasts(page, 60 * 12);
    expect(t2.some((x) => x.startsWith('Bomber über der Insel:'))).toBe(false);
    expect(errors).toEqual([]);
  });

  test('T9: Speicherstand v4 schreiben/laden, v3 migrieren (Welle 3, Sieg), manipulierte Stände (G41–G43)', async ({ page }) => {
    test.setTimeout(150_000);
    const Q = '?test&webgl&save';
    const errors = await boot(page, Q);
    const KEY = TUNING.save.key;
    const raw = () => page.evaluate((k) => localStorage.getItem(k), KEY);
    // erst eine Seite ohne Speichern laden – sonst überschreibt pagehide den eingesetzten Stand
    const put = async (v: unknown) => {
      await reload(page, '?test&webgl');
      await page.evaluate(([k, v]) => localStorage.setItem(k as string, JSON.stringify(v)), [KEY, v] as const);
    };
    await call(page, 'save');
    const fresh = JSON.parse((await raw())!);
    // aktuellen Stand (M5: v5) schreiben/laden
    await call(page, 'build', 5, 'vault', 'crystal', { instant: true, free: true });
    await call(page, 'vaultGive', 'turret:glut', 2);
    await call(page, 'learnKniff', 'stack');
    await call(page, 'completeKniff', 'beltSlot', 2);
    await call(page, 'findKniff', 'K2');
    await call(page, 'setEnergy', 80);
    await call(page, 'startKniff', 'stack');
    await adv(page, 60);
    await call(page, 'save');
    const v4 = JSON.parse((await raw())!);
    expect(v4.version).toBe(TUNING.save.version); // M5: 5, M7: 6
    expect(v4.timeReserve).toBeUndefined();
    expect(v4.beltSlots).toBeUndefined();
    await reload(page, Q);
    let s = await st(page);
    expect(s.progress.done.beltSlot).toBe(2);
    expect(s.progress.found).toEqual(['K2']);
    expect(s.progress.learned.regen).toBe(1);
    expect(s.progress.job).toMatchObject({ id: 'stack', level: 1 });
    expect(s.belt.slotCount).toBe(7);
    expect(s.vault.slots.find((x: S) => x?.key === 'turret:glut')?.n).toBe(2);
    expect(s.mission.id).toBe('m1');
    // v3 (Welle 3 überstanden, 6 Plätze, Reserve 8 s) → v4
    const v3: S = { ...fresh, version: 3, beltSlots: 6, beltStack: 3, timeReserve: { max: 8, regen: 0.2 } };
    delete v3.progress; delete v3.vault; delete v3.missionId; delete v3.missionsWon; delete v3.missionStart;
    v3.mission = { ...v3.mission, wavesDone: 3, phase: 'calm', timer: 60 };
    v3.sockets = v3.sockets.map((q: S) => (q.type === 'vault' ? { id: q.id, state: 'empty' } : q));
    v3.checkpoint = null;
    await put(v3);
    await reload(page, Q);
    s = await st(page);
    log('T9 v3 Welle 3 → v4', s.progress);
    expect(s.progress.learned.beltSlot).toBeGreaterThanOrEqual(1);
    expect(s.progress.done.beltSlot).toBe(1);
    expect(s.progress.learned.reserve).toBe(1);
    expect(s.progress.done.reserve).toBe(1);
    expect(s.belt.slotCount).toBe(6);
    expect(s.timeScale.reserve.max).toBe(8);
    expect(s.mission.wavesDone).toBe(3);
    // v3 gewonnen → Kristall-Truhenhaus als Belohnung am Herzstein, Mission 1 gewonnen
    await put({ ...v3, mission: { ...v3.mission, wavesDone: 5, phase: 'won', timer: 0 } });
    await reload(page, Q);
    s = await st(page);
    expect(s.mission.phase).toBe('won');
    expect(s.mission.missionsWon).toEqual(['m1']);
    expect((await call(page, 'dropped')).some((d: S) => d.key === 'vault:crystal')).toBe(true);
    // manipuliert: Kniff-Stufen 99, Müll in der Truhe, verschachtelter Missions-Startstand → begrenzt/verworfen, kein Absturz
    const bad: S = { ...v4, progress: { learned: { beltSlot: 99, reserve: -3, foo: 2 }, done: { beltSlot: 99 }, job: { id: 'nix', level: 9 }, found: ['K1', 'K9', 7] }, vault: { slots: [{ key: 'x:y', n: 5 }, 'z', { key: 'turret:glut', n: 1e9 }] }, missionStart: { ...v4, missionStart: { ...v4 } } };
    await put(bad);
    await reload(page, Q);
    s = await st(page);
    log('T9 manipuliert', { progress: s.progress, vault: s.vault, belt: s.belt.slotCount });
    expect(s.progress.done.beltSlot).toBe(TUNING.progress.kniffe.beltSlot.levels);
    expect(s.progress.learned.reserve).toBe(0);
    expect(s.progress.job).toBeNull();
    expect(s.progress.found).toEqual(['K1']);
    expect(s.belt.slotCount).toBe(8);
    expect(s.mission.missionStart).toBe(false);
    for (const x of s.vault.slots) if (x) expect(x.n).toBeLessThanOrEqual(s.vault.stackLimit);
    expect(errors).toEqual([]);
  });

  for (const vp of [{ width: 1280, height: 720 }, { width: 1024, height: 768 }, { width: 960, height: 520 }]) {
    test(`T10 ${vp.width}×${vp.height}: Gürtel einreihig mit 8 Feldern, keine Überlappung mit Infofeld/Toast (G21)`, async ({ page }) => {
      await page.setViewportSize(vp);
      const errors = await boot(page);
      await giveKinds(page, 3);
      await adv(page, 2);
      let s = await st(page);
      expect(s.belt.layout).toEqual({ rows: 1, cols: 8 });
      expect(s.belt.rects.length).toBe(8);
      // eine Reihe (der gewählte Platz hebt sich 4 px an)
      expect(Math.max(...s.belt.rects.map((r: S) => r.y)) - Math.min(...s.belt.rects.map((r: S) => r.y))).toBeLessThanOrEqual(5);
      expect(s.belt.rects.filter((r: S) => r.locked).length).toBe(3);
      for (const r of s.belt.rects) { expect(r.w).toBeGreaterThanOrEqual(40); expect(r.x).toBeGreaterThanOrEqual(0); expect(r.x + r.w).toBeLessThanOrEqual(vp.width); }
      // zu Fuß mit Toast
      await tap(page, 'Digit8');
      const m = await measure(page);
      expect(m.over, 'zu Fuß').toEqual([]);
      expect(m.toastOver.filter((n) => n.startsWith('#belt')), 'Toast über dem Gürtel').toEqual([]);
      // Bauansicht mit Infofeld und Truhen-Reiter
      await call(page, 'build', 5, 'vault', 'crystal', { instant: true, free: true });
      await call(page, 'teleport', 4, 4, 4);
      await adv(page, 30);
      await tap(page, 'Digit1');
      await adv(page, 40);
      s = await st(page);
      expect(s.buildView.open).toBe(true);
      const m2 = await measure(page);
      log(`T10 ${vp.width}x${vp.height} Bauansicht`, { over: m2.over, toast: m2.toastOver });
      expect(m2.over, 'Bauansicht').toEqual([]);
      await expect(page.locator('.store-tab')).toBeVisible();
      await page.screenshot({ path: `${SHOTS}/m4-desktop-${vp.width}x${vp.height}-bauansicht.png` });
      expect(errors).toEqual([]);
    });
  }
});

test.describe('M4 Ausbau (Touch)', () => {
  test.use(phone);
  for (const vp of [{ width: 640, height: 360 }, null, { width: 844, height: 390 }] as const) {
    const label = vp ? `${vp.width}x${vp.height}` : 'pixel7';
    const twoRow = !!vp && vp.width === 640;
    test(`TT1/TT2 ${label}: Gürtel ${twoRow ? '2 × 4' : 'einreihig'}, keine Überlappung zu Fuß, in Zeitlupe und mit Randmarkern (G16, G17)`, async ({ page }) => {
      test.setTimeout(180_000);
      test.skip(!!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
      if (vp) await page.setViewportSize(vp);
      const errors = await boot(page);
      await expect(page.locator('#touch')).toHaveClass(/active/);
      await call(page, 'teleport', 0, 6, 6);
      await adv(page, 60);
      await giveKinds(page, 4);
      await adv(page, 4);
      let s = await st(page);
      expect(s.belt.layout).toEqual(twoRow ? { rows: 2, cols: 4 } : { rows: 1, cols: 8 });
      // Nachbesserung L1: 640 eingeklappt – nur Reihe 1 (Plätze 1–4) und Lasche; sonst einreihig ohne Lasche
      const shown = (s2: S) => s2.belt.rects.filter((r: S) => r.w > 0);
      expect(shown(s).length).toBe(twoRow ? 4 : 8);
      expect(s.belt.view).toMatchObject({ folded: twoRow, tab: twoRow, compact: false, shownRows: 1 });
      for (const r of shown(s)) { expect(r.w).toBeGreaterThanOrEqual(40); expect(r.h).toBeGreaterThanOrEqual(40); }
      await expect(page.locator('.belt-tab')).toBeVisible({ visible: twoRow });
      const check = async (scene: string, markers = false) => {
        const m = await measure(page);
        const st2 = await st(page);
        const mv = markers ? markerViolations(st2.hud.markers, m.boxes) : [];
        log(`TT ${label} ${scene}`, { over: m.over, outside: m.outside, toast: m.toastOver, markers: st2.hud.markers.length, mv });
        await page.screenshot({ path: `${SHOTS}/m4-touch-${label}-${scene}.png` });
        expect(m.over, `${scene}: Überlappungen`).toEqual([]);
        expect(m.outside, `${scene}: außerhalb`).toEqual([]);
        expect(mv, `${scene}: Marker zu nah`).toEqual([]);
      };
      await check('fuss');
      if (twoRow) {
        // Lasche: zweite Reihe 4 s auf (Echtzeit), Tippziel ≥ 40 px, dann wieder eingeklappt
        const tb = (await page.locator('.belt-tab').boundingBox())!;
        expect(tb.width).toBeGreaterThanOrEqual(40);
        expect(tb.height).toBeGreaterThanOrEqual(40);
        await tapEl(page, '.belt-tab');
        await adv(page, 2);
        s = await st(page);
        expect(s.belt.view).toMatchObject({ folded: false, expanded: true, shownRows: 2 });
        expect(shown(s).length).toBe(8);
        await check('aufgeklappt');
        await adv(page, Math.round(TUNING.belt.fold.expandTime * 60) + 2);
        s = await st(page);
        expect(s.belt.view).toMatchObject({ folded: true, expanded: false });
        expect(shown(s).length).toBe(4);
      }
      expect(await call(page, 'setTimeScale', 'slow')).toBe(true);
      await adv(page, 30);
      expect((await st(page)).hud.priority.expanded).toBe(true);
      await check('zeitlupe');
      await call(page, 'setTimeScale', 'normal', { instant: true });
      await call(page, 'startWave', 5, { skipWarning: true });
      await call(page, 'setEnemyAI', false);
      await adv(page, 2);
      await ringOfEnemies(page);
      await adv(page, 40);
      s = await st(page);
      expect(s.hud.markers.length).toBeGreaterThan(0);
      // L1: im Kampf kompakt (Ring 32 px im 40-px-Tippfeld) und gedämpft
      expect(s.belt.view.compact).toBe(true);
      expect(shown(s).length).toBe(twoRow ? 4 : 8);
      for (const r of shown(s)) expect(r.w).toBeGreaterThanOrEqual(40);
      expect(Number(await page.evaluate(() => document.getElementById('belt')!.style.opacity))).toBeCloseTo(TUNING.belt.combatOpacityTouch, 2);
      const ring = await page.evaluate(() => { const el = document.querySelector('#belt .slot')!; return parseFloat(getComputedStyle(el, '::before').width); });
      expect(ring).toBeCloseTo(TUNING.belt.combatSlotPx, 0);
      await check('angriff-marker', true);
      expect(errors).toEqual([]);
    });

    test(`TT3/TT4 ${label}: gesperrter Platz per Tippen, gleiche Rechtecke nach Freischalten; Bauansicht mit Truhe (G13, G18, G19, G25)`, async ({ page }) => {
      test.setTimeout(150_000);
      if (vp) await page.setViewportSize(vp);
      const errors = await boot(page);
      await call(page, 'teleport', 4, 4, 4);
      await adv(page, 60);
      await giveKinds(page, 5);
      await adv(page, 4);
      await page.waitForTimeout(800); // Aufnahme-Puls (CSS, 0,6 s) abklingen lassen
      await settleBelt(page);
      let s = await st(page);
      const rects0 = s.belt.rects.map((r: S) => [r.x, r.y, r.w, r.h]);
      // Tippen auf gesperrten Platz 7 → Hinweis, keine Bauansicht (640: erst die Lasche aufklappen, L1)
      if (twoRow) { await tapEl(page, '.belt-tab'); await adv(page, 2); }
      await tapEl(page, '#belt .slot', 6);
      s = await st(page);
      expect(s.buildView.open).toBe(false);
      expect(s.hud.toast).toContain('Platz 7 gesperrt');
      await call(page, 'completeKniff', 'beltSlot', 3);
      await giveKinds(page, 7);
      await adv(page, twoRow ? Math.round(TUNING.belt.fold.expandTime * 60) + 4 : 4); // 640: Lasche wieder eingeklappt
      await page.waitForTimeout(800);
      await settleBelt(page);
      s = await st(page);
      expect(s.belt.slotCount).toBe(8);
      expectRectsNear(s.belt.rects, rects0); // gleiche Rechtecke bis auf wenige px (CI-Rendering)
      await call(page, 'beltTap', 6);
      await adv(page, 40);
      s = await st(page);
      expect(s.buildView.open).toBe(true);
      expect(s.buildView.relicSlot).toBe(6);
      await call(page, 'release', 'TouchCancel');
      await tap(page, 'TouchCancel');
      await adv(page, 30);
      // Bauansicht mit Truhenhaus: Leiste einreihig unten + Reiter, Kamera ≤ 50 m, Marker frei
      await call(page, 'build', 5, 'vault', 'crystal', { instant: true, free: true });
      await call(page, 'vaultGive', 'windmill:glut', 2);
      await call(page, 'beltTap', 0);
      await adv(page, 40);
      s = await st(page);
      expect(s.buildView.open).toBe(true);
      expect(s.buildView.height).toBeLessThanOrEqual(50);
      expect(Math.max(...s.belt.rects.map((r: S) => r.y)) - Math.min(...s.belt.rects.map((r: S) => r.y))).toBeLessThanOrEqual(5);
      const tabBox = (await page.locator('.store-tab').boundingBox())!;
      const beltBox = (await page.locator('#belt').boundingBox())!;
      expect(tabBox.width).toBeGreaterThanOrEqual(40);
      expect(tabBox.height).toBeGreaterThanOrEqual(40);
      expect(beltBox.y + beltBox.height).toBeGreaterThan(page.viewportSize()!.height * 0.6);
      const m = await measure(page);
      log(`TT4 ${label}`, { over: m.over, outside: m.outside });
      expect(m.over).toEqual([]);
      expect(m.outside).toEqual([]);
      // Sockel-Marker nicht unter Bedienelementen
      for (const pt of s.buildView.points) for (const b of m.boxes) {
        if (/#view-info|#score|#wave|#energy|#heart|#time/.test(b.name)) continue;
        const inside = pt.x > b.x && pt.x < b.x + b.w && pt.y > b.y && pt.y < b.y + b.h;
        expect(inside, `Marker unter ${b.name}`).toBe(false);
      }
      await page.screenshot({ path: `${SHOTS}/m4-touch-${label}-bauansicht.png` });
      await press(page, 'TouchStoreToggle');
      await adv(page, 1);
      await release(page, 'TouchStoreToggle');
      await adv(page, 2);
      s = await st(page);
      expect(s.vault.open).toBe(true);
      await expect(page.locator('.tbtn-drop')).toContainText('Auslagern');
      await page.screenshot({ path: `${SHOTS}/m4-touch-${label}-truhe.png` });
      expect(errors).toEqual([]);
    });

    test(`TT5/TT6 ${label}: Medaillon → Herzstein-Menü → Werkbank per Tippen, Gürtel ausgeblendet; Turm/Gleiter ohne Gürtel (G20, G46)`, async ({ page }) => {
      test.setTimeout(150_000);
      if (vp) await page.setViewportSize(vp);
      const errors = await boot(page);
      await call(page, 'learnKniff', 'beltSlot');
      await call(page, 'learnKniff', 'windmill');
      await nearHeart(page);
      await tapEl(page, '#heart-medal');
      let s = await st(page);
      expect(s.buildingMenu.open).toBe(true);
      expect(s.buildingMenu.socket).toBe(-1);
      await tapEl(page, '#bmenu .bm-row', 1);
      s = await st(page);
      expect(s.workbench.open).toBe(true);
      // Ausblenden läuft per CSS in 0,4 s Echtzeit – auf langsamen CI-Runnern darauf warten
      await expect.poll(() => page.locator('#belt').evaluate((el) => getComputedStyle(el).display === 'none' || Number(getComputedStyle(el).opacity) < 0.05), { timeout: 5_000 }).toBe(true);
      const m = await measure(page);
      log(`TT5 ${label}`, { over: m.over, outside: m.outside, toast: m.toastOver });
      expect(m.over).toEqual([]);
      expect(m.outside).toEqual([]);
      for (const r of await page.locator('#bmenu .bm-row').all()) expect((await r.boundingBox())!.height).toBeGreaterThanOrEqual(40);
      await page.screenshot({ path: `${SHOTS}/m4-touch-${label}-werkbank.png` });
      // Zeile antippen startet den Auftrag (Tafel schließt)
      await tapEl(page, '#bmenu .bm-row', 0);
      s = await st(page);
      expect(s.progress.job).not.toBeNull();
      expect(s.workbench.open).toBe(false);
      // Turm: Gürtel ausgeblendet
      await nearSocket(page, 0);
      await tapEl(page, '.tbtn-interact');
      await adv(page, 30);
      s = await st(page);
      expect(s.mode).toBe('turret');
      const beltGone = () => page.locator('#belt').evaluate((el) => getComputedStyle(el).display === 'none' || Number(getComputedStyle(el).opacity) < 0.05);
      await expect.poll(beltGone, { timeout: 5_000 }).toBe(true);
      // Gleiter: Gürtel ausgeblendet
      await tapEl(page, '.tbtn-interact');
      await adv(page, 30);
      expect((await st(page)).mode).toBe('foot');
      expect(await call(page, 'gliderBoard')).toBeTruthy();
      await adv(page, 30);
      expect((await st(page)).mode).toBe('glider');
      await expect.poll(beltGone, { timeout: 5_000 }).toBe(true);
      expect(errors).toEqual([]);
    });
  }
});
