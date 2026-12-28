import { expect, test, type Page } from '@playwright/test';

// Nach einem schnellen Wisch deutet der Browser die Bewegung als eigene Geste und verschluckt den nächsten Klick.
// Mit echter Zeit und ohne Pausen zwischen den Bewegungen, sonst tritt der Fehler nicht auf.
test.use({ viewport: { width: 863, height: 360 }, hasTouch: true, isMobile: true });

type Pt = [number, number];
const g = (page: Page) => page.evaluate(() => { const s = (window as any).__driftholm.state(); return { tab: s.settingsMenu.tab as string, fx: s.settings.audio.fx as number, paused: s.paused as boolean }; });
const mid = async (page: Page, sel: string): Promise<Pt> => { const b = (await page.locator(sel).first().boundingBox())!; return [b.x + b.width / 2, b.y + b.height / 2]; };

async function start(page: Page) {
  await page.goto('/?test&webgl');
  await page.waitForFunction(() => !!(window as any).__driftholm, null, { timeout: 60_000 });
  const cdp = await page.context().newCDPSession(page);
  const swipe = async ([x, y]: Pt, dx: number, dy: number) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 7 }] });
    for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * i, y: y + dy * i, id: 7 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  return swipe;
}

test('Einstellungen: Tipp direkt nach schnellem Wisch über einen Regler kommt an', async ({ page }) => {
  const swipe = await start(page);
  await page.evaluate(() => { const d = (window as any).__driftholm; d.stopLoop(); d.resetSettings(); d.settingsOpen(); });
  for (let i = 0; i < 8; i++) {
    const dir = i % 2 ? 1 : -1, before = (await g(page)).fx;
    await swipe(await mid(page, '#settings .st-row[data-id="audio.fx"] .st-label'), 25 * dir, i % 3); // Finger wandert leicht mit
    await page.touchscreen.tap(...await mid(page, '#settings .st-tab[data-tab="controls"]'));
    await expect.poll(async () => (await g(page)).tab, { timeout: 2_000, message: `Versuch ${i + 1}` }).toBe('controls');
    expect(Math.sign((await g(page)).fx - before), 'Regler folgt dem Wisch').toBe(dir);
    await page.touchscreen.tap(...await mid(page, '#settings .st-tab[data-tab="sound"]'));
    await expect.poll(async () => (await g(page)).tab, { timeout: 2_000 }).toBe('sound');
  }
});

test('Einstellungen: senkrechter Wisch auf einem Regler scrollt weiter und ändert nichts', async ({ page }) => {
  const swipe = await start(page);
  await page.evaluate(() => { const d = (window as any).__driftholm; d.stopLoop(); d.resetSettings(); d.settingsOpen(); });
  const top = () => page.evaluate(() => document.querySelector('#settings .st-rows')!.scrollTop);
  const fx = (await g(page)).fx;
  expect(await top()).toBe(0);
  await swipe(await mid(page, '#settings .st-row[data-id="audio.fx"] .st-label'), 1, -14);
  await expect.poll(top, { timeout: 3_000 }).toBeGreaterThan(5);
  expect((await g(page)).fx).toBe(fx);
});

test('Spiel: Pause direkt nach schnellem Umsehen, danach reagiert „Weiter“', async ({ page }) => {
  const swipe = await start(page);
  const adv = (n: number) => page.evaluate((k) => (window as any).__driftholm.advance(k), n);
  await page.evaluate(() => { (window as any).__driftholm.stopLoop(); });
  await adv(5);
  for (let i = 0; i < 4; i++) {
    await swipe([600, 180], i % 2 ? 25 : -25, 6);
    await page.touchscreen.tap(...await mid(page, '.tbtn-pause'));
    await adv(2);
    expect((await g(page)).paused, `Pause, Versuch ${i + 1}`).toBe(true);
    await page.touchscreen.tap(...await mid(page, '#start-go'));
    await expect.poll(async () => { await adv(2); return (await g(page)).paused; }, { timeout: 2_000, message: `Weiter, Versuch ${i + 1}` }).toBe(false);
  }
});
