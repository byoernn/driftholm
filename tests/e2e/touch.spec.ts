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
  await page.touchscreen.tap(vp.width / 2, vp.height / 2 + 40);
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
