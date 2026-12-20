/**
 * M2 – QA-Nachprüfung Touch: Bauen, Gebäudemenü, Zeitschalter bei 640×360 und 844×390 (echte Touch-Taps),
 * Überlappungen und Lage im Bild für alle sichtbaren Bedienelemente je Zustand. Screenshots nach tests/e2e/screenshots/qa-*.
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';

const phone = devices['Pixel 7 landscape'] ?? { ...devices['Pixel 7'], viewport: { width: 863, height: 360 } };
test.use({ ...phone, browserName: 'chromium' });
/* eslint-disable @typescript-eslint/no-explicit-any */
type S = any;
const SHOTS = 'tests/e2e/screenshots';

const KEYS = ['belt', 'energy', 'time', 'timeSwitch', 'pause', 'jump', 'interact', 'gear', 'confirm', 'cancel', 'drop', 'menu', 'viewInfo'];
type Rect = { x: number; y: number; w: number; h: number; visible: boolean } | null;
const overlap = (a: Rect, b: Rect) => !!a && !!b && a.visible && b.visible && a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;

for (const [W, H] of [[640, 360], [844, 390]] as const) {
  test(`Touch ${W}×${H}: Bauen, Gebäudemenü, Zeitschalter, keine Überlappungen`, async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.setViewportSize({ width: W, height: H });
    await page.goto('/?test&webgl');
    await page.waitForFunction(() => !!(window as any).__driftholm, null, { timeout: 60_000 });
    const d = (fn: string, ...args: unknown[]) => page.evaluate(([fn, args]) => (window as any).__driftholm[fn as string](...(args as unknown[])), [fn, args] as const);
    const st = (): Promise<S> => d('state') as Promise<S>;
    const adv = (n: number) => d('advance', n, 1 / 60);
    const tapEl = async (sel: string) => { const b = (await page.locator(sel).boundingBox())!; await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); };
    const findings: string[] = [];
    const checkLayout = async (label: string) => {
      const r = (await d('hudRects')) as Record<string, Rect>;
      const vis = KEYS.filter((k) => r[k]?.visible);
      for (const k of vis) {
        const a = r[k]!;
        if (a.x < -0.5 || a.y < -0.5 || a.x + a.w > W + 0.5 || a.y + a.h > H + 0.5) findings.push(`${label}: ${k} ragt aus dem Bild (${a.x.toFixed(0)},${a.y.toFixed(0)},${a.w.toFixed(0)}×${a.h.toFixed(0)})`);
      }
      for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) if (overlap(r[vis[i]], r[vis[j]])) findings.push(`${label}: ${vis[i]} überlappt ${vis[j]}`);
      return r;
    };
    await d('stopLoop');
    await d('teleport', 0, 8, 2);
    await adv(90);
    await expect(page.locator('#touch')).toHaveClass(/active/);
    await checkLayout('zu Fuß');

    // Zeitschalter: drei Felder ≥ 44 px, jedes Feld wählt direkt
    for (const step of ['slow', 'fast', 'normal']) {
      const seg = page.locator(`.time-switch .tseg[data-step="${step}"]`);
      const b = (await seg.boundingBox())!;
      expect(Math.min(b.width, b.height), `Feld ${step}`).toBeGreaterThanOrEqual(44);
      await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
      await adv(2);
      expect((await st()).timeScale.step).toBe(step);
      await expect(seg).toHaveClass(/on/);
    }
    // Zeitlupe mit leerer Reserve per Touch → verweigert
    await d('setReserve', 0.3);
    await tapEl('.time-switch .tseg[data-step="slow"]');
    await adv(2);
    expect((await st()).timeScale.step).toBe('normal');
    await d('setReserve', 6);

    // Bauen: Gürtelplatz 1 → Bauansicht; Sockel antippen (Trefferradius ≥ 44 px prüfen: 40 px daneben) → „Bauen ✓“
    const slot = (await page.locator('#belt .slot').first().boundingBox())!;
    await page.touchscreen.tap(slot.x + slot.width / 2, slot.y + slot.height / 2);
    await adv(41);
    let s = await st();
    expect(s.buildView.open).toBe(true);
    const pts = s.buildView.points as { x: number; y: number }[];
    let minGap = 1e9;
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) minGap = Math.min(minGap, Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y));
    console.log(`[MESS] Touch ${W}x${H} Bauansicht: Kamerahöhe ${s.buildView.height} m, kleinster Sockelabstand ${minGap.toFixed(0)} px`);
    // B13 (Touch): Höhe ≤ 50 m, Sockel gut treffbar
    expect(s.buildView.height).toBeLessThanOrEqual(50);
    expect(minGap).toBeGreaterThanOrEqual(TUNING.build.view.touchHitPx);
    await checkLayout('Bauansicht');
    // alle Sockel-Marker (Radius 17 px) im Bild und nicht unter Bedienelementen
    const MARK = 17;
    const under = (p: { x: number; y: number }, q: Rect) => !!q && q.visible && p.x > q.x - MARK && p.x < q.x + q.w + MARK && p.y > q.y - MARK && p.y < q.y + q.h + MARK
      && Math.hypot(Math.max(q.x - p.x, 0, p.x - q.x - q.w), Math.max(q.y - p.y, 0, p.y - q.y - q.h)) < MARK;
    const r = (await d('hudRects')) as Record<string, Rect>;
    for (const [i, p] of s.buildView.points.entries()) {
      expect(p.x > MARK && p.x < W - MARK && p.y > MARK && p.y < H - MARK, `Sockel ${i} im Bild`).toBe(true);
      for (const k of ['belt', 'confirm', 'cancel', 'drop', 'viewInfo', 'timeSwitch', 'pause', 'energy']) {
        if (under(p, r[k])) findings.push(`Bauansicht: Sockel ${i} liegt unter ${k}`);
      }
    }
    // H7: Toast in der Bauansicht verdeckt keinen Sockel
    await d('setReserve', 0.3);
    await tapEl('.time-switch .tseg[data-step="slow"]');
    await adv(2);
    expect((await st()).hud.toast).toContain('Zeitreserve');
    const toast = await page.evaluate(() => { const b = document.getElementById('toast')!.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, visible: true }; });
    for (const [i, p] of s.buildView.points.entries()) if (under(p, toast)) findings.push(`Bauansicht: Sockel ${i} liegt unter dem Toast`);
    await page.screenshot({ path: `${SHOTS}/qa-touch-${W}x${H}-bauansicht-toast.png` });
    await d('setReserve', 6);
    const target = s.buildView.marks.findIndex((m: string, i: number) => m === 'free' && i !== s.buildView.socket);
    expect(target).toBeGreaterThanOrEqual(0);
    const p = s.buildView.points[target];
    await page.touchscreen.tap(p.x + 30, p.y + 28); // ≈ 41 px daneben
    await adv(1);
    s = await st();
    expect(s.buildView.socket).toBe(target);
    expect((await d('sockets') as S[])[target].state).toBe('empty');
    await page.screenshot({ path: `${SHOTS}/qa-touch-${W}x${H}-bauansicht.png` });
    await tapEl('.tbtn-confirm');
    await adv(1);
    s = await st();
    expect(s.buildView.open).toBe(false);
    expect((await d('sockets') as S[])[target].state).toBe('building');
    await adv(40);

    // Zeitschalter in der Bauansicht bedienbar (3× zum Abwarten des Baus)
    await d('giveRelic', 'windmill', 'crystal', 1);
    await d('beltTap', 0); await adv(41);
    await tapEl('.time-switch .tseg[data-step="fast"]'); await adv(2);
    s = await st();
    expect(s.buildView.open).toBe(true);
    expect(s.timeScale.step).toBe('fast');
    await tapEl('.tbtn-cancel'); await adv(41);
    s = await st();
    expect(s.buildView.open).toBe(false);
    expect(s.timeScale.step).toBe('fast');
    await tapEl('.time-switch .tseg[data-step="normal"]'); await adv(2);

    // Gebäudemenü am Turm über ⚙; Zeilen ≥ 48 px, im Bild; Zeile antippen = ausführen
    const t0 = (await d('turretPositions') as S[])[0];
    const len = Math.hypot(t0.x, t0.z);
    await d('teleport', t0.x - (t0.x / len) * 3.4, t0.y + 3, t0.z - (t0.z / len) * 3.4);
    await adv(90);
    await expect(page.locator('.tbtn-gear')).toBeVisible();
    await checkLayout('am Turm');
    await tapEl('.tbtn-gear'); await adv(12);
    s = await st();
    expect(s.buildingMenu.open).toBe(true);
    await checkLayout('Gebäudemenü');
    const rows = page.locator('#bmenu .bm-row');
    const n = await rows.count();
    for (let i = 0; i < n; i++) {
      const b = (await rows.nth(i).boundingBox())!;
      expect(b.height).toBeGreaterThanOrEqual(48);
      expect(b.y + b.height).toBeLessThanOrEqual(H + 0.5);
    }
    // R3: Tipp auf den Menükopf schließt nicht
    await tapEl('#bmenu .bm-title'); await adv(2);
    expect((await st()).buildingMenu.open).toBe(true);
    // Zeitlupe im Menü: verbraucht Reserve (Entscheidung Producer, Spezifikation 6.6)
    await tapEl('.time-switch .tseg[data-step="slow"]'); await adv(2);
    const r0 = (await st()).reserve.value;
    await adv(60);
    expect((await st()).reserve.value).toBeCloseTo(r0 - 1, 1);
    await page.screenshot({ path: `${SHOTS}/qa-touch-${W}x${H}-gebaeudemenue.png` });
    await tapEl('#bmenu .bm-row[data-id="close"]'); await adv(2);
    expect((await st()).buildingMenu.open).toBe(false);
    await tapEl('.time-switch .tseg[data-step="normal"]'); await adv(2);

    // Windrad: Kontextknopf „⚙ Gebäude“ öffnet Menü mit Abriss; Abriss per Touch
    const sk = (await d('sockets') as S[])[target];
    await adv(600); // Bau fertig
    const l2 = Math.hypot(sk.x, sk.z);
    await d('teleport', sk.x - (sk.x / l2) * 3.4, sk.y + 3, sk.z - (sk.z / l2) * 3.4);
    await adv(90);
    s = await st();
    const label = await page.locator('.tbtn-interact').textContent();
    await tapEl('.tbtn-interact'); await adv(12);
    s = await st();
    const menuRows = s.buildingMenu.rows;
    if (s.buildingMenu.open) {
      await tapEl('#bmenu .bm-row[data-id="demolish"]'); await adv(130);
    }
    const after = (await d('sockets') as S[])[target];
    console.log(`[MESS] Touch ${W}x${H} Windrad: Knopf „${label}“, Menü offen ${s.buildingMenu.open}, Zeilen ${JSON.stringify(menuRows)}, nach Abriss ${after.state}`);
    expect(s.buildingMenu.open).toBe(true);
    expect(after.state).toBe('empty');
    await page.screenshot({ path: `${SHOTS}/qa-touch-${W}x${H}-zufuss.png` });
    console.log(`[MESS] Touch ${W}x${H} Layout-Befunde: ${JSON.stringify(findings)}`);
    // F3 behoben: Gebäudemenü überdeckt weder Gürtel noch ✕; keine Überlappung erlaubt
    expect(findings).toEqual([]);
    expect(errors).toEqual([]);
  });
}
