/**
 * M5 Nachlauf: Himmelskarte im Hochformat (Karte oben über die volle Breite, Infofeld darunter, Beschriftungen ohne Überschneidung)
 * und gesperrte Passage vor dem Sieg in Mission 2 (Stille Bucht an der Sturmkante nicht erreichbar, Grund im Infofeld).
 * Screenshots `tests/e2e/screenshots/m5n-karte-*` je Größe (Hoch- und Querformat, Desktop).
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { SHOTS, type S, boot, st, adv, advQ, call, log, finishWave } from './m3-qa-helpers';

const M = TUNING.travel.map;
type R = { x: number; y: number; w: number; h: number };
const overlap = (a: R, b: R) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;
const within = (a: R, b: R) => a.x >= b.x - 0.5 && a.y >= b.y - 0.5 && a.x + a.w <= b.x + b.w + 0.5 && a.y + a.h <= b.y + b.h + 0.5;

const { defaultBrowserType: _dbt, ...pixel7 } = devices['Pixel 7'] as typeof devices['Pixel 7'] & { defaultBrowserType?: string };
void _dbt;

/** Mission 1 gewonnen, „Weiter bauen“, Figur auf der Heimatinsel, Karte offen */
async function openMapAfterM1(page: Page) {
  await call(page, 'startWave', 5, { skipWarning: true });
  await adv(page, 2);
  await finishWave(page);
  await adv(page, 2);
  expect(await call(page, 'victoryChoice', 'continue')).toBe(true);
  await call(page, 'teleport', 0, 4, 2.9);
  await adv(page, 60);
  expect(await call(page, 'mapOpen')).toBe(true);
  await adv(page, 15);
}

/** Beschriftungen (und Relikt-Zähler) überschneiden sich nicht und liegen in der Kartenfläche */
async function checkLabels(page: Page, label: string) {
  const ms = await call(page, 'mapState');
  const rc = ms.rects;
  const counts: Record<string, R> = await page.evaluate(() => {
    const out: Record<string, { x: number; y: number; w: number; h: number }> = {};
    document.querySelectorAll<HTMLElement>('#skymap .sm-node').forEach((n) => {
      const c = n.querySelector('.sm-count')!;
      if (!c.textContent) return;
      const b = c.getBoundingClientRect();
      out[n.dataset.node!] = { x: b.left, y: b.top, w: b.width, h: b.height };
    });
    return out;
  });
  const boxes = [...Object.entries(rc.labels as Record<string, R>).map(([id, r]) => [`Name ${id}`, r] as const), ...Object.entries(counts).map(([id, r]) => [`Zähler ${id}`, r] as const)];
  log(`Karte ${label}`, { portrait: ms.layout.portrait, map: rc.map, info: rc.info, labels: rc.labels });
  for (const [n, r] of boxes) expect(within(r, rc.map), `${label}: ${n} in der Kartenfläche`).toBe(true);
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    expect(overlap(boxes[i][1], boxes[j][1]), `${label}: ${boxes[i][0]} ∩ ${boxes[j][0]}`).toBe(false);
  }
  // Tippbereiche ≥ 44 px, Mittelpunkte in der Kartenfläche, Abstand ≥ 56 px
  for (const [id, n] of Object.entries(rc.nodes) as [string, R][]) {
    expect(n.w, id).toBeGreaterThanOrEqual(M.nodeHitPx);
    expect(n.h, id).toBeGreaterThanOrEqual(M.nodeHitPx);
    const c = { x: n.x + n.w / 2, y: n.y + n.h / 2 };
    expect(c.x > rc.map.x && c.x < rc.map.x + rc.map.w && c.y > rc.map.y && c.y < rc.map.y + rc.map.h, `${id} in der Karte`).toBe(true);
  }
  expect(ms.layout.minGap).toBeGreaterThanOrEqual(M.minNodeGapPx);
  expect(overlap(rc.map, rc.info)).toBe(false);
  expect(overlap(rc.map, rc.close)).toBe(false);
  expect(rc.go.h).toBeGreaterThanOrEqual(M.confirmHeightPx);
  expect(rc.close.w).toBeGreaterThanOrEqual(M.closePx);
  return ms;
}

test.describe('M5 Nachlauf – Himmelskarte Hoch-/Querformat (Touch)', () => {
  test.use(pixel7);
  const sizes = [
    { label: 'pixel7-hoch', vp: { width: 412, height: 915 }, portrait: true },
    { label: '390x844', vp: { width: 390, height: 844 }, portrait: true },
    { label: 'pixel7-quer', vp: { width: 915, height: 412 }, portrait: false },
    { label: '640x360', vp: { width: 640, height: 360 }, portrait: false },
  ];
  for (const z of sizes) {
    test(`N1 ${z.label}: Karte ${z.portrait ? 'oben über volle Breite, Infofeld darunter, ' : ''}Beschriftungen ohne Überschneidung, Tippen wählt`, async ({ page }) => {
      test.setTimeout(150_000);
      await page.setViewportSize(z.vp);
      const errors = await boot(page);
      await expect(page.locator('#touch')).toHaveClass(/active/);
      await openMapAfterM1(page);
      const ms = await checkLabels(page, z.label);
      const rc = ms.rects;
      expect(ms.layout.portrait).toBe(z.portrait);
      if (z.portrait) {
        // Karte oben, volle Breite der Tafel (abzüglich Rahmen/Polster), Infofeld darunter mindestens so breit
        expect(rc.map.y + rc.map.h).toBeLessThanOrEqual(rc.info.y + 0.5);
        expect(rc.map.w).toBeGreaterThanOrEqual(rc.frame.w - 2 * M.gapPx - 8);
        expect(rc.map.h).toBeGreaterThanOrEqual(300);
        expect(rc.info.w).toBeGreaterThanOrEqual(rc.map.w - 1);
        expect(rc.go.y + rc.go.h).toBeLessThanOrEqual(rc.frame.y + rc.frame.h + 0.5);
      } else {
        expect(rc.map.w).toBeGreaterThanOrEqual(380);
        expect(rc.info.w).toBeGreaterThanOrEqual(M.infoMinPx);
      }
      // echter Tipp auf jeden erreichbaren Wegpunkt wählt ihn
      for (const id of ms.reachable as string[]) {
        const c = await call(page, 'mapNodeCenter', id);
        await page.touchscreen.tap(c.x, c.y);
        await adv(page, 2);
        expect((await st(page)).map.selected).toBe(id);
      }
      await adv(page, 15);
      await page.screenshot({ path: `${SHOTS}/m5n-karte-${z.label}.png` });
      expect(errors).toEqual([]);
    });
  }
});

test.describe('M5 Nachlauf – Himmelskarte Desktop', () => {
  test('N2 Desktop 1280×720: Beschriftungen ohne Überschneidung', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await boot(page);
    await openMapAfterM1(page);
    const ms = await checkLabels(page, 'desktop');
    expect(ms.layout.portrait).toBe(false);
    await page.screenshot({ path: `${SHOTS}/m5n-karte-desktop.png` });
    expect(errors).toEqual([]);
  });

  test('N3 Sturmkante in Mission 2: Stille Bucht gesperrt mit Grund, nach dem Sieg Passage „Mission beginnen“', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await boot(page);
    await call(page, 'startWave', 5, { skipWarning: true });
    await adv(page, 2);
    await finishWave(page);
    await adv(page, 2);
    expect(await call(page, 'victoryChoice', 'continue')).toBe(true);
    await call(page, 'teleport', 0, 4, 5);
    await adv(page, 30);
    expect(await call(page, 'travelTo', 'B', { instant: true })).toBe('');
    expect(await call(page, 'travelTo', 'D', { instant: true })).toBe('');
    await adv(page, 2);
    expect((await st(page)).mission).toMatchObject({ id: 'm2', phase: 'calm' });
    expect(await call(page, 'mapOpen')).toBe(true);
    await adv(page, 15);
    let ms: S = await call(page, 'mapState');
    expect(ms.reachable).not.toContain('E');
    expect(ms.reachable.sort()).toEqual(['B', 'C']);
    await expect(page.locator('#skymap .sm-node[data-node="E"]')).not.toHaveClass(/\breach\b/);
    expect(await call(page, 'mapTap', 'E')).toBe(true);
    await adv(page, 15);
    ms = await call(page, 'mapState');
    expect(ms.info.canGo).toBe(false);
    expect(ms.info.blocked).toBe('Gesperrt – Öffnet nach dem Sieg in Mission 2');
    await expect(page.locator('#skymap .sm-warn')).toHaveText('Gesperrt – Öffnet nach dem Sieg in Mission 2');
    await expect(page.locator('#skymap .sm-go')).toHaveClass(/off/);
    expect(await call(page, 'mapConfirm')).toContain('Gesperrt');
    expect((await st(page)).voyage.trip).toBeFalsy();
    await page.screenshot({ path: `${SHOTS}/m5n-karte-passage-gesperrt.png` });
    expect(await call(page, 'mapClose')).toBe(true);
    // Mission 2 gewinnen → Passage offen
    await call(page, 'startWave', 6, { skipWarning: true });
    await adv(page, 2);
    await finishWave(page);
    await advQ(page, 60 * 8);
    expect((await st(page)).mission.phase).toBe('won');
    expect(await call(page, 'victoryChoice', 'continue')).toBe(true);
    await call(page, 'teleport', 0, 4, 5);
    await adv(page, 30);
    expect(await call(page, 'mapOpen')).toBe(true);
    expect(await call(page, 'mapTap', 'E')).toBe(true);
    await adv(page, 15);
    ms = await call(page, 'mapState');
    expect(ms.reachable).toContain('E');
    expect(ms.info.button).toBe('Mission beginnen');
    expect(ms.info.blocked).toBe('');
    await expect(page.locator('#skymap .sm-node[data-node="E"]')).toHaveClass(/\breach\b/);
    expect(errors).toEqual([]);
  });
});
