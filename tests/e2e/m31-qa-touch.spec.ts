/**
 * QA M3.1 – Touch-Weiche (Hauptgerät des PO: Smartphone quer). Pixel 7 quer, 640×360, 844×390.
 * Bounding-Box-Überlappung der Weiche (Symbole, aufgeklappte Liste, „Speicher leer“-Text) mit ALLEN sichtbaren HUD- und
 * Bedienelementen (nicht nur der Liste aus E19), in den Szenen zu Fuß, Vorwarnung mit Text + Hinweis, Zeitlupe (aufgeklappt),
 * Turm, Gleiter, Bauansicht, Gebäudemenü, Tafel. Dazu: Tap-Highlight, Ziehen vom Symbol startet keinen Stick, Tipp in Zeitlupe.
 */
import { test, expect, devices, type Page, type CDPSession } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { type S, boot, st, adv, call, advUntil, log, enterTurret, launch, nearSocket, finishWave } from './m3-qa-helpers';

const SHOTS = 'tests/e2e/screenshots'; // Auswahl verkleinert in docs/qa/m31-shots
const PR = TUNING.energy.priority;
const phoneDev = devices['Pixel 7 landscape'] ?? { ...devices['Pixel 7'], viewport: { width: 863, height: 360 } };
const { defaultBrowserType: _dbt, ...phone } = phoneDev as typeof phoneDev & { defaultBrowserType?: string };
void _dbt;

/** alles, was als eigener Block sichtbar sein kann (Container der Weiche ausgenommen per contains) */
const OTHERS = ['#touch .tbtn', '.time-switch', '.time-switch *', '#belt', '#belt .slot', '#heart-medal', '#energy-barwrap', '#energy-text', '#energy-net', '#wind-pennant',
  '#wave-line', '#time-display', '#time-hint', '#glider-hud', '#glider-reticle', '#view-info', '#score-box', '#toast', '#hint', '#bmenu', '#heat', '#fuel',
  '#hold-ring', '#crosshair', '#markers > *', '#ehp > *', '#panel', '.stick-base.visible'];
/** Weiche: Symbole, Liste (Zeitlupe), Prognose-Text */
async function measurePrio(page: Page) {
  return page.evaluate((others) => {
    const vis = (el: Element) => {
      for (let p: Element | null = el; p; p = p.parentElement) {
        const c = getComputedStyle(p as HTMLElement);
        if (c.display === 'none' || c.visibility === 'hidden' || Number(c.opacity) < 0.05) return false;
      }
      return true;
    };
    const box = (el: Element) => { const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
    const prio = document.getElementById('prio')!;
    const mine = [...prio.querySelectorAll('.pc, .plist, .peta')].filter((e) => vis(e) && (e.textContent?.trim() || e.classList.contains('pc')))
      .map((e) => ({ name: (e as HTMLElement).className.split(' ')[0] + ((e as HTMLElement).dataset.c ? ':' + (e as HTMLElement).dataset.c : ''), ...box(e) })).filter((q) => q.w >= 1 && q.h >= 1);
    const W = innerWidth, H = innerHeight;
    const over: string[] = [], outside: string[] = [];
    for (const m of mine) if (m.x < -0.5 || m.y < -0.5 || m.x + m.w > W + 0.5 || m.y + m.h > H + 0.5) outside.push(m.name);
    const seen = new Set<Element>();
    for (const sel of others) document.querySelectorAll(sel).forEach((el) => {
      if (seen.has(el) || !vis(el) || el.contains(prio) || prio.contains(el)) return;
      seen.add(el);
      const b = box(el);
      if (b.w < 1 || b.h < 1 || b.w * b.h > W * H * 0.5) return;
      if (el.id === 'toast' && !(el.textContent ?? '').trim()) return;
      for (const q of mine) {
        const ox = Math.min(q.x + q.w, b.x + b.w) - Math.max(q.x, b.x), oy = Math.min(q.y + q.h, b.y + b.h) - Math.max(q.y, b.y);
        if (ox > 0.5 && oy > 0.5) over.push(`${q.name} ↔ ${el.id ? '#' + el.id : sel}${(el as HTMLElement).className && typeof (el as HTMLElement).className === 'string' ? '.' + (el as HTMLElement).className.split(' ').join('.') : ''}「${(el.textContent ?? '').trim().slice(0, 18)}」 (${ox.toFixed(0)}×${oy.toFixed(0)})`);
      }
    });
    const tap = [...prio.querySelectorAll('.pc')].map((e) => getComputedStyle(e).getPropertyValue('-webkit-tap-highlight-color'));
    return { mine, over, outside, W, H, tap, opacity: getComputedStyle(prio).opacity };
  }, OTHERS);
}
/** Zeiger-Berührung per CDP (Ziehen) */
async function touchDrag(cdp: CDPSession, x0: number, y0: number, x1: number, y1: number, page: Page) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0, id: 1 }] });
  await adv(page, 2);
  for (let i = 1; i <= 6; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + ((x1 - x0) * i) / 6, y: y0 + ((y1 - y0) * i) / 6, id: 1 }] });
    await adv(page, 2);
  }
  const mid = { stick: await page.locator('.stick-base.visible').count(), player: (await st(page)).player };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await adv(page, 2);
  return mid;
}

test.describe('QA M3.1 – Touch-Weiche gegen alle HUD-Elemente', () => {
  test.use(phone);
  for (const vp of [null, { width: 640, height: 360 }, { width: 844, height: 390 }] as const) {
    const label = vp ? `${vp.width}x${vp.height}` : 'pixel7';
    test(`QA31-T1 ${label}: keine Überlappung in 9 Szenen (inkl. Vorwarnung + Hinweis, Zeitlupe aufgeklappt, Gebäudemenü), Tap-Highlight transparent`, async ({ page }) => {
      test.setTimeout(240_000);
      if (vp) await page.setViewportSize(vp);
      const errors = await boot(page);
      await expect(page.locator('#touch')).toHaveClass(/active/);
      const result: Record<string, unknown> = {};
      const check = async (scene: string, expectVisible = true) => {
        const m = await measurePrio(page);
        const s: S = await st(page);
        const bad: string[] = [];
        for (const mk of s.hud.markers) for (const b of m.mine.filter((q) => q.name.startsWith('pc'))) {
          const dx = Math.max(b.x - mk.x, 0, mk.x - (b.x + b.w)), dy = Math.max(b.y - mk.y, 0, mk.y - (b.y + b.h));
          if (Math.hypot(dx, dy) < TUNING.combat.markerTouchClear - 1) bad.push(`${mk.kind}@${mk.x.toFixed(0)},${mk.y.toFixed(0)}`);
        }
        result[scene] = { mine: m.mine.map((q) => `${q.name} ${q.x.toFixed(0)},${q.y.toFixed(0)} ${q.w.toFixed(0)}×${q.h.toFixed(0)}`), over: m.over, outside: m.outside, markerNear: bad, opacity: m.opacity, toast: s.hud.toast };
        log(`QA31-T1 ${label} ${scene}`, result[scene]);
        await page.screenshot({ path: `${SHOTS}/qa31-touch-${label}-${scene}.png` });
        if (expectVisible) expect(m.mine.filter((q) => q.name.startsWith('pc')).length, `${scene}: Symbole`).toBe(3);
        else expect(m.mine.length, `${scene}: Weiche aus`).toBe(0);
        for (const t of m.tap) expect(t.replace(/\s/g, '')).toMatch(/rgba\(0,0,0,0\)|transparent/);
        return { over: m.over, outside: m.outside, bad };
      };
      const fails: string[] = [];
      const note = (scene: string, r: { over: string[]; outside: string[]; bad: string[] }) => { for (const o of [...r.over, ...r.outside.map((q) => 'außerhalb: ' + q), ...r.bad.map((q) => 'Marker: ' + q)]) fails.push(`${scene}: ${o}`); };
      await call(page, 'teleport', 0, 6, 6);
      await adv(page, 60);
      note('fuss', await check('fuss'));
      // Vorwarnung Rang 1 mit Text und erstem Drossel-Hinweis
      await call(page, 'startWave', 4, { skipWarning: true });
      await call(page, 'setEnemyAI', false);
      await adv(page, 2);
      const c = (await st(page)).camera.position;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.2;
        await call(page, 'spawnEnemy', i % 3 ? 'swarmer' : 'bomber', { x: c.x + Math.cos(a) * 70, y: c.y + ((i % 3) - 1) * 25, z: c.z + Math.sin(a) * 70 });
      }
      await call(page, 'pauseMission');
      for (const t of [0, 1]) await call(page, 'setTurretAuto', t, false);
      await call(page, 'setWind', 0);
      await call(page, 'build', 3, 'pylon', 'crystal', { instant: true, free: true });
      await call(page, 'build', 6, 'pylon', 'crystal', { instant: true, free: true });
      await call(page, 'setPriority', 'maintenance');
      await call(page, 'damage', 0, 200);
      await call(page, 'repair', 0);
      await call(page, 'setEnergy', 8);
      const n = await advUntil(page, "s.hud.priority.eta !== '' && s.hud.priority.hint !== ''", 30 * 60, 3);
      log(`QA31-T1 ${label} Vorwarnung nach Bildern`, n);
      const s1 = await st(page);
      log(`QA31-T1 ${label} Text / Hinweis`, [s1.hud.priority.eta, s1.hud.priority.hint]);
      note('vorwarnung', await check('vorwarnung'));
      // Zeitlupe: Liste aufgeklappt
      await call(page, 'setReserve', 8);
      await page.locator('.tseg[data-step="slow"]').tap();
      await adv(page, 30);
      let s = await st(page);
      if (!s.hud.priority.expanded) {
        const ts = (await call(page, 'hudRects')).timeSwitch;
        log(`QA31-T1 ${label} Zeitschalter`, [ts, s.timeScale.step]);
      }
      note('zeitlupe', await check('zeitlupe'));
      log(`QA31-T1 ${label} Zeitlupe aufgeklappt`, s.hud.priority.expanded);
      expect(s.hud.priority.expanded, 'Zeitlupe per Tipp auf 0,3×').toBe(true);
      // Tipp in der Zeitlupe wählt direkt
      const bx = (await page.locator('#prio .pc[data-c="shield"]').boundingBox())!;
      await page.touchscreen.tap(bx.x + bx.width / 2, bx.y + bx.height / 2);
      await adv(page, 10);
      expect((await st(page)).energy.priority).toBe('shield');
      await call(page, 'setTimeScale', 'normal');
      await adv(page, 30);
      await call(page, 'setEnergy', 100);
      await enterTurret(page, 0);
      await adv(page, 10);
      note('turm', await check('turm'));
      await page.locator('.tbtn-interact').first().tap().catch(() => undefined);
      await adv(page, 40);
      if ((await st(page)).mode === 'turret') { await call(page, 'teleport', 0, 6, 6); }
      await call(page, 'killAllEnemies');
      await adv(page, 10);
      s = await st(page);
      if (s.mode === 'foot') {
        // Gebäudemenü am Turm 1 (Halten)
        await nearSocket(page, 1);
        const it = await page.locator('.tbtn-interact').boundingBox();
        if (it) {
          const cdp = await page.context().newCDPSession(page);
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: it.x + it.width / 2, y: it.y + it.height / 2, id: 3 }] });
          await adv(page, 45);
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          await adv(page, 30);
        }
        log(`QA31-T1 ${label} Gebäudemenü offen`, (await st(page)).buildingMenu.open);
        if ((await st(page)).buildingMenu.open) note('menu', await check('menu'));
        await call(page, 'teleport', 0, 6, 6);
        await adv(page, 30);
      }
      if ((await st(page)).buildingMenu.open) { await page.keyboard.press('Escape'); await adv(page, 30); }
      await launch(page);
      await adv(page, 30);
      note('gleiter', await check('gleiter'));
      await call(page, 'gliderExit');
      await adv(page, 60);
      await call(page, 'giveRelic', 'windmill', 'crystal', 1);
      await page.locator('#belt .slot').first().tap();
      await adv(page, 40);
      expect((await st(page)).buildView.open).toBe(true);
      note('bauansicht', await check('bauansicht'));
      await call(page, 'viewTap', -1).catch(() => undefined);
      await page.locator('.tbtn-cancel').first().tap().catch(() => undefined);
      await adv(page, 40);
      // Tafel: Weiche weg
      await call(page, 'resumeMission');
      await call(page, 'setHeartHp', 0);
      await advUntil(page, "s.hud.overlay === 'defeat'", 600);
      await check('tafel', false);
      log(`QA31-T1 ${label} Befunde`, fails);
      expect(fails, 'Überlappungen der Weiche').toEqual([]);
      expect(errors).toEqual([]);
    });
  }

  test('QA31-T2 Pixel 7: Ziehen vom Symbol startet keinen Stick und bewegt die Figur nicht; Weg-Ziehen wählt nicht; Tipp neben der Weiche startet den Stick', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await boot(page);
    await call(page, 'teleport', 0, 6, 6);
    await adv(page, 60);
    const cdp = await page.context().newCDPSession(page);
    const b = (await page.locator('#prio .pc[data-c="shield"]').boundingBox())!;
    const p0 = (await st(page)).player;
    const mid = await touchDrag(cdp, b.x + b.width / 2, b.y + b.height / 2, b.x + b.width / 2 + 10, b.y + b.height / 2 + 80, page);
    let s = await st(page);
    log('QA31-T2 Ziehen vom Schild-Symbol 80 px nach unten: Stick sichtbar / Figur bewegt (m) / Vorrang', [mid.stick, Math.hypot(mid.player.x - p0.x, mid.player.z - p0.z).toFixed(3), s.energy.priority]);
    expect(mid.stick).toBe(0);
    expect(Math.hypot(mid.player.x - p0.x, mid.player.z - p0.z)).toBeLessThan(0.05);
    // innerhalb des Symbols leicht verwackelt → wählt
    const m = (await page.locator('#prio .pc[data-c="maintenance"]').boundingBox())!;
    await touchDrag(cdp, m.x + m.width / 2, m.y + m.height / 2, m.x + m.width / 2 + 4, m.y + m.height / 2 + 3, page);
    s = await st(page);
    log('QA31-T2 Tipp mit 5 px Wackeln → Vorrang', s.energy.priority);
    expect(s.energy.priority).toBe('maintenance');
    // Kontrolle: Ziehen direkt unter der Weiche startet den Stick (Stick-Zone bleibt nutzbar)
    const p1 = (await st(page)).player;
    const under = await touchDrag(cdp, b.x + b.width / 2, b.y + b.height + 70, b.x + b.width / 2, b.y + b.height + 20, page);
    log('QA31-T2 Ziehen unter der Weiche: Stick sichtbar / Figur bewegt', [under.stick, Math.hypot(under.player.x - p1.x, under.player.z - p1.z).toFixed(3)]);
    expect(under.stick).toBe(1);
    expect(errors).toEqual([]);
  });

  test('QA31-T3 Pixel 7: Erst-Hinweis Gleiter auf Touch „Stick hoch = Nase runter“; Drossel-Hinweis „Zeitlupe · Symbol antippen“; Vorwarnungs-Toast ohne Tastenname', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await boot(page);
    await page.evaluate(() => localStorage.removeItem('driftholm.hint.gliderPitch'));
    expect(await call(page, 'gliderBoard')).toBe(true);
    await adv(page, 1);
    const h = (await st(page)).hud.toast as string;
    log('QA31-T3 Gleiter-Hinweis Touch', h);
    expect(h).toBe('Stick hoch = Nase runter · umstellbar im Pausemenü');
    await advUntil(page, "s.glider.state === 'flying'", 400);
    await call(page, 'gliderExit');
    await adv(page, 60);
    await call(page, 'setPriority', 'maintenance');
    await call(page, 'startWave', 1);
    await adv(page, 2);
    const toasts: string[] = [];
    for (let i = 0; i < 100; i++) { await adv(page, 6); const t = (await st(page)).hud.toast; if (t && !toasts.includes(t)) toasts.push(t); }
    log('QA31-T3 Toasts Vorwarnung', toasts);
    expect(toasts).toContain('Räuber im Anflug · Vorrang: Wartung');
    // F5/F6 (Nachbesserung 2): Gleiter-Hinweis gilt nur im Gleiter; die Vorwarnung kommt vor anderen wartenden Toasts
    expect(toasts.some((t) => t.includes('Nase'))).toBe(false);
    expect(toasts.indexOf('Räuber im Anflug · Vorrang: Wartung')).toBeLessThanOrEqual(1);
    await call(page, 'setMissionPhase', 'attack');
    await call(page, 'setEnemyAI', false);
    await call(page, 'killAllEnemies');
    await call(page, 'pauseMission');
    await call(page, 'setWind', 0);
    await call(page, 'build', 3, 'pylon', 'crystal', { instant: true, free: true });
    await call(page, 'setPriority', 'defense');
    await call(page, 'setEnergy', 0);
    const n = await advUntil(page, "s.hud.priority.hint !== ''", 600, 3);
    const s = await st(page);
    log('QA31-T3 Drossel-Hinweis Touch', [n, s.hud.priority.hint]);
    expect(s.hud.priority.hint).toBe('Zeitlupe · Symbol antippen');
    expect(errors).toEqual([]);
  });
});
