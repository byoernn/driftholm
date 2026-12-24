/**
 * QA M3 – Touch im Kampf und im Gleiter (Hauptgerät des PO: Smartphone quer).
 * Pixel 7 quer, 640×360, 844×390: Bedienelemente per Bounding-Box auf Überlappung gemessen (zu Fuß im Angriff mit Markern, im Turm,
 * im Gleiter, in der Bauansicht, auf Sieg-/Niederlage-Tafel), Screenshots je Szene, echte Touch-Taps auf Zeitschalter und Tafel.
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { SHOTS, type S, boot, st, adv, advQ, call, advUntil, log, enterTurret, launch, finishWave } from './m3-qa-helpers';

const phoneDev = devices['Pixel 7 landscape'] ?? { ...devices['Pixel 7'], viewport: { width: 863, height: 360 } };
const { defaultBrowserType: _dbt, ...phone } = phoneDev as typeof phoneDev & { defaultBrowserType?: string };
void _dbt;

/** Bedienelemente und HUD-Blöcke, die sich nicht überlappen dürfen (Eltern/Kind-Paare ausgenommen) */
const SELS = ['.tbtn', '.time-switch', '#belt', '#energy', '#heart-medal', '#wave-line', '#glider-hud', '#time-display', '#panel .pn-btn', '#bmenu', '#view-info', '#score-box'];

interface Box { name: string; x: number; y: number; w: number; h: number; idx: number }
/** Sichtbare Elemente messen und Überlappungen (ohne Eltern/Kind) bestimmen – im Browser, damit contains() geht. */
async function measure(page: Page) {
  return page.evaluate((sels) => {
    const els: HTMLElement[] = [];
    const boxes: { name: string; x: number; y: number; w: number; h: number; idx: number }[] = [];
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
        boxes.push({ name: `${sel}${el.className && typeof el.className === 'string' && sel.startsWith('.') ? '(' + el.className + ')' : ''}${txt ? '「' + txt + '」' : ''}`, x: b.x, y: b.y, w: b.width, h: b.height, idx: els.length - 1 });
      });
    }
    const over: string[] = [];
    const outside: string[] = [];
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
    // Toast getrennt (Information, kein Bedienelement)
    const t = document.getElementById('toast');
    let toastOver: string[] = [];
    if (t && vis(t) && (t.textContent ?? '').trim()) {
      const tb = t.getBoundingClientRect();
      toastOver = boxes.filter((b) => Math.min(tb.right, b.x + b.w) - Math.max(tb.x, b.x) > 0.5 && Math.min(tb.bottom, b.y + b.h) - Math.max(tb.y, b.y) > 0.5).map((b) => b.name);
    }
    return { boxes, over, outside, toastOver };
  }, SELS);
}
/** Abstand jedes Randmarkers zu jedem Bedienelement (Touch: ≥ markerTouchClear) */
function markerViolations(markers: S[], boxes: Box[]) {
  const ctrl = boxes.filter((b) => /tbtn|time-switch|#belt|#energy|#heart-medal/.test(b.name));
  const bad: string[] = [];
  for (const m of markers) for (const b of ctrl) {
    const dx = Math.max(b.x - m.x, 0, m.x - (b.x + b.w)), dy = Math.max(b.y - m.y, 0, m.y - (b.y + b.h));
    if (Math.hypot(dx, dy) < TUNING.combat.markerTouchClear - 1) bad.push(`${m.kind}@${m.x.toFixed(0)},${m.y.toFixed(0)} ↔ ${b.name} ${Math.hypot(dx, dy).toFixed(0)} px`);
  }
  return bad;
}
/** Gürtel: Anzeige, Deckkraft (inline), Platzgrößen und Unterkante der Zeile darüber (Energie, Welle, Herz-Medaille) */
async function beltInfo(page: Page) {
  return page.evaluate(() => {
    const b = document.getElementById('belt')!;
    const r = b.getBoundingClientRect();
    const slots = [...b.querySelectorAll<HTMLElement>('.slot')].filter((el) => getComputedStyle(el).display !== 'none').map((el) => el.getBoundingClientRect().width);
    const above = ['energy', 'wave-line', 'heart-medal'].map((id) => document.getElementById(id)).filter((el): el is HTMLElement => !!el && getComputedStyle(el).display !== 'none')
      .map((el) => el.getBoundingClientRect()).filter((q) => q.right > r.left && q.left < r.right && q.height > 0);
    return { display: getComputedStyle(b).display, opacity: b.style.opacity, top: r.top, bottom: r.bottom, slots, aboveBottom: Math.max(0, ...above.map((q) => q.bottom)) };
  });
}
async function tapEl(page: Page, sel: string, nth = 0) {
  const b = (await page.locator(sel).nth(nth).boundingBox())!;
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
}
/** Gegner rund um die Kamera, damit Randmarker in alle Richtungen erscheinen */
async function ringOfEnemies(page: Page, r = 70) {
  const c = (await st(page)).camera.position;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    await call(page, 'spawnEnemy', i % 3 ? 'swarmer' : 'bomber', { x: c.x + Math.cos(a) * r, y: c.y + ((i % 3) - 1) * 25, z: c.z + Math.sin(a) * r });
  }
}

test.describe('QA M3 Touch – Kampf und Gleiter', () => {
  test.use(phone);
  for (const vp of [null, { width: 640, height: 360 }, { width: 844, height: 390 }] as const) {
    const label = vp ? `${vp.width}x${vp.height}` : 'pixel7';
    test(`QA-T1 ${label}: zu Fuß im Angriff, im Turm, im Gleiter, Bauansicht, Tafeln – keine Überlappung, Marker mit Abstand, 3× per Tap gesperrt`, async ({ page }) => {
      test.setTimeout(240_000);
      test.skip(!!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI, 'Lange Simulation – läuft lokal vor jedem Merge (CI-Runner zu langsam)');
      if (vp) await page.setViewportSize(vp);
      const errors = await boot(page);
      await expect(page.locator('#touch')).toHaveClass(/active/);
      const size = page.viewportSize()!;
      const report: Record<string, unknown> = {};
      const check = async (scene: string, withMarkers = false) => {
        const m = await measure(page);
        const s = await st(page);
        const mv = withMarkers ? markerViolations(s.hud.markers, m.boxes) : [];
        report[scene] = { n: m.boxes.length, over: m.over, outside: m.outside, toastOver: m.toastOver, markers: s.hud.markers.length, markerViolations: mv };
        log(`QA-T1 ${label} ${scene}`, report[scene]);
        await page.screenshot({ path: `${SHOTS}/qa-m3-touch-${label}-${scene}.png` });
        expect(m.over, `${scene}: Überlappungen`).toEqual([]);
        expect(m.outside, `${scene}: außerhalb des Bildes`).toEqual([]);
        expect(mv, `${scene}: Marker zu nah an Bedienelementen`).toEqual([]);
      };
      // 1) zu Fuß im Angriff (Welle 4), Gegner rundum → Marker
      await call(page, 'teleport', 0, 6, 6);
      await adv(page, 60);
      await call(page, 'startWave', 4, { skipWarning: true });
      await call(page, 'setEnemyAI', false);
      await adv(page, 2);
      await ringOfEnemies(page);
      await adv(page, 40);
      await check('fuss-angriff', true);
      // Gürtel zu Fuß: kompakt direkt unter Energie-/Wellenzeile, nicht in der Bildmitte, im Angriff kompakt und gedämpft (M4 L1)
      const belt = await beltInfo(page);
      log(`QA-T1 ${label} Gürtel`, belt);
      expect(belt.display).not.toBe('none');
      for (const w of belt.slots) { expect(w).toBeGreaterThanOrEqual(40); expect(w).toBeLessThanOrEqual(44); }
      expect(belt.top).toBeGreaterThanOrEqual(belt.aboveBottom - 0.5);
      expect(belt.top - belt.aboveBottom).toBeLessThan(16);
      // M4 3.4: bei 640×360 zwei Reihen à 4 (Unterkante 50 + 87 px), sonst einreihig
      expect(belt.bottom).toBeLessThan(size.height < 380 && size.width < 700 ? TUNING.belt.touchLayout.topPx + 2 * TUNING.belt.slotPxTouch + 20 : size.height * 0.3);
      expect(Number(belt.opacity)).toBeCloseTo(TUNING.belt.combatOpacityTouch, 2);
      // Trefferbox zeigt in der Mission die besiegten Räuber, nicht Ballontreffer
      expect((await st(page)).hud.scoreText).toMatch(/^Räuber besiegt: \d+$/);
      // 3× per echtem Tap verweigert
      await tapEl(page, '.tseg[data-step="fast"]');
      await adv(page, 2);
      let s = await st(page);
      expect(s.timeScale.step).toBe('normal');
      expect(s.hud.toast).toBe('Im Kampf kein Schnellvorlauf');
      await expect(page.locator('.time-switch')).toHaveClass(/deny/);
      // 0,3× per Tap geht
      await tapEl(page, '.tseg[data-step="slow"]');
      await adv(page, 2);
      expect((await st(page)).timeScale.step).toBe('slow');
      await tapEl(page, '.tseg[data-step="normal"]');
      await adv(page, 2);
      // 2) im Turm (Kontextknopf)
      await enterTurret(page, 0);
      await adv(page, 30);
      await check('turm-angriff', true);
      expect((await beltInfo(page)).display, 'Gürtel im Turm ausgeblendet').toBe('none');
      await call(page, 'press', 'TouchInteract');
      await adv(page, 1);
      await call(page, 'release', 'TouchInteract');
      await adv(page, 30);
      if ((await st(page)).mode !== 'foot') { await tapEl(page, '.tbtn-interact'); await adv(page, 30); }
      expect((await st(page)).mode).toBe('foot');
      // 3) Gleiter im Angriff
      await launch(page);
      const H0 = (await st(page)).heart.y;
      await call(page, 'gliderPose', { x: 0, y: H0 + 40, z: 20, yaw: 0, pitch: 0, bank: 0, speed: TUNING.glider.speedCruise });
      await adv(page, 2);
      await call(page, 'killAllEnemies');
      await ringOfEnemies(page, 80);
      await adv(page, 30);
      await check('gleiter-angriff', true);
      expect((await beltInfo(page)).display, 'Gürtel im Gleiter ausgeblendet').toBe('none');
      // ⌂ per Tap → Autopilot, Landung
      await tapEl(page, '.tbtn-home');
      await adv(page, 2);
      expect((await st(page)).glider.state).toBe('autopilot');
      expect(await advUntil(page, "s.mode === 'foot'", 40 * 60, 5)).toBeGreaterThan(0);
      // 4) Bauansicht im Angriff (Zeitlupe automatisch)
      await call(page, 'teleport', 0, 6, 6);
      await adv(page, 60);
      await call(page, 'setReserve', 6);
      await tapEl(page, '#belt .slot:not(.empty)');
      await adv(page, 45);
      s = await st(page);
      expect(s.buildView.open).toBe(true);
      await check('bauansicht-angriff');
      await call(page, 'press', 'Escape'); await adv(page, 1); await call(page, 'release', 'Escape'); await adv(page, 40);
      // 5) Niederlage-Tafel
      await call(page, 'setHeartHp', 0);
      await advUntil(page, "s.hud.overlay === 'defeat'", 400);
      await adv(page, 2);
      await check('niederlage');
      for (const b of await page.locator('#panel .pn-btn').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(64);
      await tapEl(page, '#panel .pn-btn');
      await adv(page, 2);
      expect((await st(page)).mission.phase).toBe('warning');
      // 6) Sieg-Tafel
      await call(page, 'killAllEnemies');
      await call(page, 'startWave', 5, { skipWarning: true });
      await adv(page, 2);
      await finishWave(page);
      await adv(page, 2);
      expect((await st(page)).hud.overlay).toBe('victory');
      await check('sieg');
      for (const b of await page.locator('#panel .pn-btn').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(64);
      // M4: drei Knöpfe, „Weiter bauen“ ist der zweite (der erste öffnet die Himmelskarte)
      await expect(page.locator('#panel .pn-btn').nth(1)).toHaveText('Weiter bauen');
      await tapEl(page, '#panel .pn-btn', 1);
      await adv(page, 2);
      s = await st(page);
      expect(s.hud.overlay).toBe('none');
      expect(s.mission.phase).toBe('won');
      log(`QA-T1 ${label} Viewport`, size);
      expect(errors).toEqual([]);
    });
  }

  test('QA-T3 Touch: App im Hintergrund → Pause (Feind-Schleifen stumm über showPause)', async ({ page }) => {
    const errors = await boot(page);
    await call(page, 'startWave', 2, { skipWarning: true });
    await adv(page, 30);
    expect((await st(page)).paused).toBe(false);
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
    });
    await adv(page, 2);
    expect((await st(page)).paused).toBe(true);
    expect(errors).toEqual([]);
  });

  test('QA-T2 Touch: Partikel-Obergrenze 150 bei vielen Explosionen', async ({ page }) => {
    const errors = await boot(page);
    let max = 0;
    for (let k = 0; k < 6; k++) {
      for (let i = 0; i < 20; i++) await call(page, 'spawnEnemy', i % 2 ? 'bomber' : 'swarmer', { x: 30 + i * 2, y: 25, z: -20 + k * 3 });
      await call(page, 'killAllEnemies');
      for (let i = 0; i < 6; i++) { await advQ(page, 2); max = Math.max(max, (await st(page)).combat.particles); }
    }
    log('QA-T2 Partikel max (Touch)', max);
    expect(max).toBeGreaterThan(50);
    expect(max).toBeLessThanOrEqual(TUNING.combat.maxParticlesTouch);
    expect(errors).toEqual([]);
  });
});
