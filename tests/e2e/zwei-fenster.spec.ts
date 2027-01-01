import { expect, test, type Page } from '@playwright/test';

// Zwei Fenster teilen sich einen Spielstand: Das ältere übernimmt den neueren Stand, statt ihn zu überschreiben.
test.use({ viewport: { width: 640, height: 360 } });
const KEY = 'driftholm.save.v1';
const open = async (page: Page) => { await page.goto('/?test&webgl&save'); await ready(page); };
const ready = async (page: Page) => { await page.waitForFunction(() => !!(window as any).__driftholm, null, { timeout: 60_000 }); await page.evaluate(() => (window as any).__driftholm.stopLoop()); };
const hp = (page: Page) => page.evaluate(() => (window as any).__driftholm.state().heart.hp as number);
const stored = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).mission.heartHp as number, KEY);

test('Zwei Fenster: Das ältere überschreibt den neueren Stand nicht', async ({ context, page: a }) => {
  const errors: string[] = []; a.on('pageerror', (e) => errors.push(e.message));
  await open(a);
  const b = await context.newPage(); b.on('pageerror', (e) => errors.push(e.message));
  // Nebeneinander sichtbar: a hat keinen Fokus und wartet
  await a.evaluate(() => { (window as any).__old = 1; document.hasFocus = () => false; });
  await open(b);
  await b.evaluate(() => { const d = (window as any).__driftholm; d.setHeartHp(610); d.save(); });
  await a.waitForTimeout(200);
  expect(await a.evaluate(() => (window as any).__driftholm.save())).toBe(false);
  await a.evaluate(() => { dispatchEvent(new PageTransitionEvent('pagehide')); });
  expect(await stored(b)).toBe(610);
  expect(await a.evaluate(() => (window as any).__old)).toBe(1);
  // Zurück in a: lädt neu, zeigt den Stand von b mit Hinweis und speichert wieder
  await a.evaluate(() => { document.hasFocus = () => true; dispatchEvent(new Event('focus')); });
  await a.waitForFunction(() => !(window as any).__old && !!(window as any).__driftholm, null, { timeout: 60_000 });
  await ready(a);
  expect(await hp(a)).toBe(610);
  await expect(a.locator('#toast')).toContainText('anderes Fenster');
  expect(await a.evaluate(() => { const d = (window as any).__driftholm; d.setHeartHp(500); return d.save(); })).toBe(true);
  expect(await stored(a)).toBe(500);
  expect(errors).toEqual([]);
});
