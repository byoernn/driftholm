import { expect, test } from '@playwright/test';

// Zurück-Taste (truegames-core docs/architektur.md 8.12): schließt Einstellungen, pausiert das Spiel, danach ist der Verlauf leer.
test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

test('Zurück: Einstellungen schließen, Spiel pausieren, Verlauf leer', async ({ page, context }) => {
  await page.goto('/?webgl');
  await page.waitForFunction(() => !!(window as unknown as { __driftholm?: unknown }).__driftholm, null, { timeout: 60_000 });
  const cdp = await context.newCDPSession(page);
  const at = async () => (await cdp.send('Page.getNavigationHistory')).currentIndex;
  const base = await at();
  const depth = async () => (await at()) - base;
  const start = page.locator('#start');
  await expect(start).not.toHaveClass(/hidden/);
  await page.locator('#opt-settings').click();
  await expect.poll(depth, { timeout: 20_000 }).toBe(1);
  await page.goBack();
  await expect.poll(depth).toBe(0);
  await expect(start).not.toHaveClass(/hidden/);
  await page.locator('#start-go').click();
  await expect(start).toHaveClass(/hidden/, { timeout: 20_000 });
  await expect.poll(depth, { timeout: 20_000 }).toBe(1);
  await page.goBack();
  await expect(start).not.toHaveClass(/hidden/, { timeout: 20_000 });
  await expect.poll(depth).toBe(0);
});
