import { test, expect, devices, type CDPSession, type Page } from '@playwright/test';

const phone = devices['Pixel 7 landscape'] ?? { ...devices['Pixel 7'], viewport: { width: 863, height: 360 } };
test.use({ ...phone, browserName: 'chromium' });

type DH = { state: () => any; turretPositions: () => { x: number; y: number; z: number }[]; teleport: (x: number, y: number, z: number) => void };
const st = (p: Page) => p.evaluate(() => (window as unknown as { __driftholm: DH }).__driftholm.state());

async function touch(cdp: CDPSession, type: string, pts: [number, number, number][]) {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) } as never);
}

test('Touch: Start per Tippen, Stick läuft, Wischen dreht, Turm per Knopf', async ({ page, context }) => {
  await page.goto('/?webgl');
  await page.waitForFunction(() => (window as unknown as { __driftholm?: unknown }).__driftholm, null, { timeout: 60_000 });
  await expect(page.locator('#touch')).toHaveClass(/active/);
  await expect(page.locator('#start .mob').first()).toBeVisible();

  const vp = page.viewportSize()!;
  // „Tippen zum Spielen“ gezielt antippen: ein fester Punkt unter der Bildmitte lag seit M6 nur 10 px über
  // „Einstellungen“ und traf mit anderen Schriftmetriken (CI/Ubuntu) diesen Knopf – das Menü öffnet, das Spiel bleibt pausiert
  const go = (await page.locator('#start-go').boundingBox())!;
  await page.touchscreen.tap(go.x + go.width / 2, go.y + go.height / 2);
  await expect.poll(async () => (await st(page)).paused).toBe(false);

  const cdp = await context.newCDPSession(page);
  const s0 = await st(page);
  const sx = 120, sy = vp.height - 90;
  await touch(cdp, 'touchStart', [[sx, sy, 1]]);
  for (let i = 1; i <= 8; i++) { await touch(cdp, 'touchMove', [[sx, sy - i * 6, 1]]); await page.waitForTimeout(16); }
  await page.waitForTimeout(800);
  // zweiter Finger wischt rechts (Multitouch)
  await touch(cdp, 'touchMove', [[sx, sy - 48, 1], [vp.width - 300, 150, 2]]);
  for (let i = 1; i <= 10; i++) { await touch(cdp, 'touchMove', [[sx, sy - 48, 1], [vp.width - 300 + i * 10, 150, 2]]); await page.waitForTimeout(16); }
  await touch(cdp, 'touchEnd', []);
  const s1 = await st(page);
  expect(s1.player.z).toBeLessThan(s0.player.z - 1); // vorwärts = -Z
  expect(s1.camera.yaw).toBeLessThan(s0.camera.yaw - 0.1); // nach rechts gewischt

  await page.evaluate(() => { const d = (window as unknown as { __driftholm: DH }).__driftholm; const t = d.turretPositions()[0]; d.teleport(t.x - 2.6, t.y + 2, t.z + 1.5); });
  const btn = page.locator('.tbtn-interact');
  await expect(btn).toHaveText('Turm besetzen');
  const bb = (await btn.boundingBox())!;
  await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await expect.poll(async () => (await st(page)).mode).toBe('turret');
  await expect(page.locator('.tbtn-fire')).toBeVisible();
  await expect(page.locator('.tbtn-jump')).toBeHidden();
  await expect(btn).toHaveText('Aussteigen');

  const fb = (await page.locator('.tbtn-fire').boundingBox())!;
  await touch(cdp, 'touchStart', [[fb.x + fb.width / 2, fb.y + fb.height / 2, 5]]);
  await page.waitForTimeout(500);
  await touch(cdp, 'touchEnd', []);
  expect((await st(page)).turret.heat).toBeGreaterThan(0);
  await page.screenshot({ path: 'tests/e2e/screenshots/touch-turm.png' });
});

test('Bauen per Touch: Gürtel antippen, Sockel antippen, „Bauen ✓“, ✕, ⚙, Zeit-Schalter (B20, B26, B53)', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?test&webgl');
  await page.waitForFunction(() => (window as unknown as { __driftholm?: unknown }).__driftholm, null, { timeout: 60_000 });
  const d = (fn: string, ...args: unknown[]) => page.evaluate(([fn, args]) => (window as any).__driftholm[fn as string](...(args as unknown[])), [fn, args] as const);
  const adv = (n: number) => d('advance', n, 1 / 60);
  await d('stopLoop');
  await d('teleport', 0, 8, 2);
  await adv(90);
  await expect(page.locator('#touch')).toHaveClass(/active/);

  // B53: Gürtel oben Mitte, überlappt weder Energieleiste noch Knöpfe noch Stick-Zone (untere linke Hälfte)
  let r = await d('hudRects') as any;
  const overlap = (a: any, b: any) => a && b && b.visible && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  expect(r.belt.y).toBeLessThan(120);
  expect(Math.abs(r.belt.x + r.belt.w / 2 - 320)).toBeLessThan(4);
  for (const k of ['energy', 'interact', 'jump', 'pause', 'timeSwitch', 'gear']) expect(overlap(r.belt, r[k])).toBeFalsy();
  expect(r.belt.y + r.belt.h).toBeLessThan(360 * 0.5);

  // B20: Gürtelplatz 1 antippen → Bauansicht
  const slot = (await page.locator('#belt .slot').first().boundingBox())!;
  await page.touchscreen.tap(slot.x + slot.width / 2, slot.y + slot.height / 2);
  await adv(1);
  let s = await st(page);
  expect(s.buildView.open).toBe(true);
  await adv(40);
  r = await d('hudRects') as any;
  expect(r.confirm.visible).toBe(true);
  expect(Math.min(r.confirm.w, r.confirm.h)).toBeGreaterThanOrEqual(64);
  await expect(page.locator('.tbtn-jump')).toBeHidden();
  // Sockel 4 antippen: wählt, baut nicht
  s = await st(page);
  const p4 = s.buildView.points[4];
  await page.touchscreen.tap(p4.x + 20, p4.y + 10);
  await adv(1);
  s = await st(page);
  expect(s.buildView.socket).toBe(4);
  expect(s.buildView.open).toBe(true);
  expect((await d('sockets') as any[])[4].state).toBe('empty');
  await page.screenshot({ path: 'tests/e2e/screenshots/m2-touch-bauansicht.png' });
  // „Bauen ✓“
  const cb = (await page.locator('.tbtn-confirm').boundingBox())!;
  await page.touchscreen.tap(cb.x + cb.width / 2, cb.y + cb.height / 2);
  await adv(1);
  s = await st(page);
  expect(s.buildView.open).toBe(false);
  expect((await d('sockets') as any[])[4].state).toBe('building');
  await adv(40);
  // ✕ schließt ohne Bau
  await d('giveRelic', 'windmill', 'crystal', 1);
  await d('beltTap', 0); await adv(41);
  expect((await st(page)).buildView.open).toBe(true);
  const xb = (await page.locator('.tbtn-cancel').boundingBox())!;
  await page.touchscreen.tap(xb.x + xb.width / 2, xb.y + xb.height / 2);
  await adv(1);
  s = await st(page);
  expect(s.buildView.open).toBe(false);
  expect(s.inventory['windmill:crystal']).toBe(1);
  await adv(40);

  // B26: ⚙ nur an bebautem Sockel; Tippen öffnet Menü
  await expect(page.locator('.tbtn-gear')).toBeHidden();
  const t0 = (await d('turretPositions') as any[])[0];
  const len = Math.hypot(t0.x, t0.z);
  await d('teleport', t0.x - (t0.x / len) * 3.4, t0.y + 3, t0.z - (t0.z / len) * 3.4);
  await adv(90);
  await expect(page.locator('.tbtn-gear')).toBeVisible();
  const gb = (await page.locator('.tbtn-gear').boundingBox())!;
  await page.touchscreen.tap(gb.x + gb.width / 2, gb.y + gb.height / 2);
  await adv(12); // Öffnen-Animation 0,12 s
  s = await st(page);
  expect(s.buildingMenu.open).toBe(true);
  // R3: Tipp auf den Menükopf schließt nicht; Tippen außerhalb schließt
  const head = (await page.locator('#bmenu .bm-title').boundingBox())!;
  await page.touchscreen.tap(head.x + head.width / 2, head.y + head.height / 2);
  await adv(2);
  expect((await st(page)).buildingMenu.open).toBe(true);
  const mb = (await page.locator('#bmenu').boundingBox())!;
  await page.touchscreen.tap(mb.x + mb.width - 6, mb.y + mb.height - 3); // Panelrand unten rechts
  await adv(2);
  expect((await st(page)).buildingMenu.open).toBe(true);
  await page.touchscreen.tap(60, 240); // außerhalb
  await adv(2);
  expect((await st(page)).buildingMenu.open).toBe(false);
  await page.touchscreen.tap(gb.x + gb.width / 2, gb.y + gb.height / 2);
  await adv(12);
  expect((await st(page)).buildingMenu.open).toBe(true);
  // Zeile antippen = ausführen (Schließen)
  const close = page.locator('#bmenu .bm-row[data-id="close"]');
  const clb = (await close.boundingBox())!;
  expect(clb.height).toBeGreaterThanOrEqual(48);
  expect(clb.y + clb.height).toBeLessThanOrEqual(360);
  await page.screenshot({ path: 'tests/e2e/screenshots/m2-touch-gebaeudemenue.png' });
  await page.touchscreen.tap(clb.x + clb.width / 2, clb.y + clb.height / 2);
  await adv(2);
  expect((await st(page)).buildingMenu.open).toBe(false);

  // Zeit-Schalter: Zeitlupe direkt, Füllstand der Zeitreserve im Feld
  const seg = page.locator('.time-switch .tseg[data-step="slow"]');
  const sb = (await seg.boundingBox())!;
  expect(Math.min(sb.width, sb.height)).toBeGreaterThanOrEqual(44);
  await page.touchscreen.tap(sb.x + sb.width / 2, sb.y + sb.height / 2);
  await adv(60);
  s = await st(page);
  expect(s.timeScale.step).toBe('slow');
  const fill = await seg.evaluate((el) => parseFloat((el as HTMLElement).style.getPropertyValue('--res')));
  expect(fill).toBeLessThan(0.9);
  expect(fill).toBeGreaterThan(0.7);
  await page.screenshot({ path: 'tests/e2e/screenshots/m2-touch-zeitlupe.png' });
  expect(errors).toEqual([]);
});
