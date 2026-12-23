/**
 * M7 Stufe 1 – Touch (docs/specs/M7-sturmguertel.md 20.2 T1, TT1; A1–A3, A4–A6):
 * Startbildschirm ohne `?test` auf 915×412, 844×390, 640×360 und Pixel 7 quer/hoch (HUD, Gürtel, Touch-Bedienung unsichtbar,
 * `elementFromPoint` liegt in `#start`), Himmelskarte Blatt 2 „Sturmgürtel“ mit Reitern und Randknoten (Bounding-Box, Tippfelder,
 * Abstände, Abfahrt E→F mit zwei Tipps über den Randknoten). Screenshots `tests/e2e/screenshots/m7-*`.
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { SHOTS, type S, boot, st, adv, call, log } from './m3-qa-helpers';
import { gustWarning, startScreen, tapAt, tapEl, toStormBelt } from './m7-helpers';
import { inside, overlap, type R } from './m6-helpers';

const strip = <T extends object>(d: T) => { const { defaultBrowserType: _d, ...rest } = d as T & { defaultBrowserType?: string }; void _d; return rest; };
const land = strip(devices['Pixel 7 landscape'] ?? { ...devices['Pixel 7'], viewport: { width: 863, height: 360 } });
const port = strip(devices['Pixel 7']);
const M = TUNING.travel.map;


/** TT1/A4–A6: Karte Blatt 2 per Touch, Bounding-Box, Randknoten zwei Tipps */
async function mapSheets(page: Page, label: string) {
  const errors = await boot(page);
  await expect(page.locator('#touch')).toHaveClass(/active/);
  await call(page, 'setEnergy', 300);
  // vor dem Sieg in Mission 3: Reiter „Sturmgürtel“ gesperrt
  await call(page, 'winMission', 'm2');
  await call(page, 'travelTo', 'E', { instant: true });
  await adv(page, 2);
  expect(await call(page, 'openMap')).toBe(true);
  await adv(page, 2);
  let ms: S = await call(page, 'mapState');
  expect(ms.layout.sheet).toBe('cloud');
  expect(await call(page, 'mapSheet', 'storm')).toBe(false);
  expect(ms.rects.edges).toEqual(['F']);
  await call(page, 'closeMap');
  // A4: nach dem Sieg in Mission 3 frei
  await call(page, 'winMission', 'm3');
  await call(page, 'teleport', 0, 4, 2.9);
  await adv(page, 60);
  expect(await call(page, 'openMap')).toBe(true);
  await adv(page, 2);
  ms = await call(page, 'mapState');
  expect(ms.layout.sheet).toBe('cloud');
  expect(ms.reachable.sort()).toEqual(['D', 'F', 'G']);
  const vw = page.viewportSize()!;
  const check = async (sheet: string) => {
    const m: S = await call(page, 'mapState');
    const rc = m.rects;
    expect(rc.sheet).toBe(sheet);
    // A5: Kartenfläche, Tippfelder, Abstände, Reiter, keine Überlappung
    if (vw.width > vw.height) {
      expect(m.layout.mapW, `${label}: Kartenbreite`).toBeGreaterThanOrEqual(380 - 1);
      expect(m.layout.mapH, `${label}: Kartenhöhe`).toBeGreaterThanOrEqual(300 - 1 - (vw.height < 360 ? 0 : 0) - 28);
    }
    expect(m.layout.minGap, `${label} ${sheet}: Mittelpunkt-Abstand`).toBeGreaterThanOrEqual(M.minNodeGapPx);
    const boxes: [string, R][] = [];
    for (const [id, r] of Object.entries(rc.nodes) as [string, R][]) {
      expect(Math.min(r.w, r.h), `${label}: Tippfeld ${id}`).toBeGreaterThanOrEqual(44);
      expect(inside(r, rc.map), `${label}: ${id} in der Kartenfläche`).toBe(true);
      boxes.push([`node ${id}`, r]);
    }
    for (const [id, r] of Object.entries(rc.tabs) as [string, R][]) {
      expect(r.w, `${label}: Reiter ${id} breit`).toBeGreaterThanOrEqual(M.tabPx);
      expect(r.h, `${label}: Reiter ${id} hoch`).toBeGreaterThanOrEqual(M.tabH);
      expect(inside(r, rc.map)).toBe(true);
      boxes.push([`tab ${id}`, r]);
    }
    boxes.push(['go', rc.go], ['close', rc.close]);
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      expect(overlap(boxes[i][1], boxes[j][1]), `${label} ${sheet}: ${boxes[i][0]} überlappt ${boxes[j][0]}`).toBe(false);
    }
    // Beschriftungen überlappen weder einander noch die Reiter
    const labs = Object.entries(rc.labels) as [string, R][];
    for (let i = 0; i < labs.length; i++) {
      for (const [tid, t] of Object.entries(rc.tabs) as [string, R][]) expect(overlap(labs[i][1], t), `${label}: Beschriftung ${labs[i][0]} über Reiter ${tid}`).toBe(false);
      for (let j = i + 1; j < labs.length; j++) expect(overlap(labs[i][1], labs[j][1]), `${label}: Beschriftungen ${labs[i][0]}/${labs[j][0]}`).toBe(false);
    }
    return m;
  };
  await check('cloud');
  // Reiter antippen → Blatt 2
  await tapEl(page, '#skymap .sm-tab[data-sheet="storm"]');
  ms = await check('storm');
  expect([...ms.rects.edges].sort()).toEqual(['E', 'I']); // M9: Randknoten I zum Glutriff (gesperrt bis M5)
  expect(Object.keys(ms.rects.nodes).sort()).toEqual(['E', 'F', 'G', 'H', 'I']); // M9: Randknoten I (Schloss bis M5)
  await page.screenshot({ path: `${SHOTS}/m7-map-storm-${label}.png` });
  // zurück zu Blatt 1 über den Reiter; A6: Randknoten F – 1. Tipp wählt, 2. Tipp blättert; dann „Ablegen“ = 2 Tipps bis zur Abfahrt
  await tapEl(page, '#skymap .sm-tab[data-sheet="cloud"]');
  expect((await call(page, 'mapState')).layout.sheet).toBe('cloud');
  // erst den eigenen Ankerplatz wählen (der Blattwechsel hat F schon gewählt – ein Tipp darauf würde sofort blättern)
  let c = (await call(page, 'mapNodeCenter', 'D'))!;
  await tapAt(page, c.x, c.y);
  expect((await call(page, 'mapState')).selected).toBe('D');
  c = (await call(page, 'mapNodeCenter', 'F'))!;
  await tapAt(page, c.x, c.y);
  ms = await call(page, 'mapState');
  expect(ms.selected).toBe('F');
  expect(ms.layout.sheet).toBe('cloud');
  expect(ms.info.canGo).toBe(true);
  expect(ms.info.lines.join(' ')).toContain('Sturm: Böen');
  await page.screenshot({ path: `${SHOTS}/m7-map-edge-${label}.png` });
  c = (await call(page, 'mapNodeCenter', 'F'))!;
  await tapAt(page, c.x, c.y);
  ms = await call(page, 'mapState');
  expect(ms.layout.sheet).toBe('storm');
  expect(ms.selected).toBe('F');
  // Abfahrt E→F: auf Blatt 1 mit 2 Tipps (Randknoten + Ablegen) – hier nach dem Umblättern ebenso über „Ablegen“
  await tapEl(page, '#skymap .sm-go');
  const s: S = await st(page);
  expect(s.map.open).toBe(false);
  expect(s.travel?.trip?.leg ?? (await call(page, 'travelState')).trip?.leg).toBe('E-F');
  expect(errors).toEqual([]);
}

/** T3 Touch: Böen-Vorwarnung im Sturmgürtel (Schlierenwand, Regen, Nebel; Wimpel nur wenn sichtbar) – Screenshot m7-gust-* */
async function gust(page: Page, label: string) {
  const errors = await boot(page);
  await expect(page.locator('#touch')).toHaveClass(/active/);
  await toStormBelt(page);
  await gustWarning(page, label);
  expect(errors).toEqual([]);
}

test.describe('M7 Stufe 1 – Touch quer', () => {
  test.use(land);
  for (const vp of [{ width: 915, height: 412 }, { width: 844, height: 390 }, { width: 640, height: 360 }, null] as const) {
    const label = vp ? `${vp.width}x${vp.height}` : 'pixel7-quer';
    test(`T1 ${label}: Startbildschirm ohne ?test – HUD/Gürtel/Touch unsichtbar, Treffer in #start, Einstellungen, Start (A1–A3)`, async ({ page }) => {
      test.setTimeout(120_000);
      if (vp) await page.setViewportSize(vp);
      await startScreen(page, label, true);
    });
    test(`TT1 ${label}: Karte Blatt 2, Reiter, Randknoten, Bounding-Box (A4–A6)`, async ({ page }) => {
      test.setTimeout(150_000);
      if (vp) await page.setViewportSize(vp);
      await mapSheets(page, label);
    });
    test(`TT1 ${label}: Böen-Vorwarnung im Sturmgürtel`, async ({ page }) => {
      test.setTimeout(120_000);
      if (vp) await page.setViewportSize(vp);
      await gust(page, label);
    });
  }
});

test.describe('M7 Stufe 1 – Touch hoch', () => {
  test.use(port);
  test('T1 pixel7-hoch: Startbildschirm (A1–A3)', async ({ page }) => {
    test.setTimeout(120_000);
    await startScreen(page, 'pixel7-hoch', true);
  });
  test('TT1 pixel7-hoch: Karte Blatt 2 (A4–A6)', async ({ page }) => {
    test.setTimeout(150_000);
    await mapSheets(page, 'pixel7-hoch');
  });
  test('TT1 pixel7-hoch: Böen-Vorwarnung', async ({ page }) => {
    test.setTimeout(120_000);
    await gust(page, 'pixel7-hoch');
  });
});
