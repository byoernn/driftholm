/**
 * M9 Stufe 1 – Touch (docs/specs/M9-glutriff.md 22.2 TT1; A3): Himmelskarte Blatt 3 „Glutriff“ auf 640×360, 844×390, 863×360
 * (Pixel 7 quer) und 915×412 – Kartenfläche, Tippfelder ≥ 44 px, Abstände ≥ 56 px, Reiter ≥ 44×40 px, keine Überlappung;
 * Kapitel-Tafel per Tipp überspringbar. Screenshots `tests/e2e/screenshots/m9-*`.
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { SHOTS, type S, boot, adv, advUntil, call, log, st } from './m3-qa-helpers';
import { tapAt, tapEl } from './m7-helpers';
import { inside, overlap, type R } from './m6-helpers';
import { atEyeDone } from './m9-helpers';

const strip = <T extends object>(d: T) => { const { defaultBrowserType: _d, ...rest } = d as T & { defaultBrowserType?: string }; void _d; return rest; };
const land = strip(devices['Pixel 7 landscape'] ?? { ...devices['Pixel 7'], viewport: { width: 863, height: 360 } });
const M = TUNING.travel.map;

async function sheet3(page: Page, label: string) {
  const errors = await boot(page);
  await expect(page.locator('#touch')).toHaveClass(/active/);
  await call(page, 'setEnergy', 300);
  await atEyeDone(page);
  expect(await call(page, 'openMap')).toBe(true);
  await adv(page, 2);
  let ms: S = await call(page, 'mapState');
  expect(ms.layout.sheet).toBe('storm');
  const vw = page.viewportSize()!;
  const check = async (sheet: string) => {
    const m: S = await call(page, 'mapState');
    const rc = m.rects;
    expect(rc.sheet).toBe(sheet);
    if (vw.width > vw.height) {
      expect(m.layout.mapW, `${label}: Kartenbreite`).toBeGreaterThanOrEqual(380 - 1);
      expect(m.layout.mapH, `${label}: Kartenhöhe`).toBeGreaterThanOrEqual(300 - 1 - 28);
    }
    expect(m.layout.minGap, `${label} ${sheet}: Mittelpunkt-Abstand`).toBeGreaterThanOrEqual(M.minNodeGapPx);
    const boxes: [string, R][] = [];
    for (const [id, r] of Object.entries(rc.nodes) as [string, R][]) {
      expect(Math.min(r.w, r.h), `${label}: Tippfeld ${id}`).toBeGreaterThanOrEqual(44);
      expect(inside(r, rc.map), `${label}: ${id} in der Kartenfläche`).toBe(true);
      boxes.push([`node ${id}`, r]);
    }
    expect(Object.keys(rc.tabs).sort()).toEqual(['cloud', 'ember', 'storm']);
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
    // Q8: Esse-Zeichen (Blatt 3) überlappt weder Windrose noch Knoten/Beschriftungen und liegt in der Karte
    if (sheet === 'ember') {
      const bell = rc.deco.bell as R, rose = rc.deco.rose as R;
      expect(bell, `${label}: Esse gezeichnet`).not.toBeNull();
      expect(overlap(bell, rose), `${label}: Esse überlappt Windrose ${JSON.stringify([bell, rose])}`).toBe(false);
      expect(inside(bell, rc.map), `${label}: Esse in der Karte`).toBe(true);
      for (const [id, r] of [...Object.entries(rc.nodes), ...Object.entries(rc.labels)] as [string, R][]) expect(overlap(bell, r), `${label}: Esse über ${id}`).toBe(false);
    }
    const labs = Object.entries(rc.labels) as [string, R][];
    for (let i = 0; i < labs.length; i++) {
      for (const [tid, t] of Object.entries(rc.tabs) as [string, R][]) expect(overlap(labs[i][1], t), `${label}: Beschriftung ${labs[i][0]} über Reiter ${tid}`).toBe(false);
      for (let j = i + 1; j < labs.length; j++) expect(overlap(labs[i][1], labs[j][1]), `${label}: Beschriftungen ${labs[i][0]}/${labs[j][0]}`).toBe(false);
    }
    return m;
  };
  ms = await check('storm');
  expect([...ms.rects.edges].sort()).toEqual(['E', 'I']);
  // Reiter „Glutriff“ antippen → Blatt 3
  await tapEl(page, '#skymap .sm-tab[data-sheet="ember"]');
  ms = await check('ember');
  expect(ms.rects.edges).toEqual(['H']);
  expect(Object.keys(ms.rects.nodes).sort()).toEqual(['H', 'I', 'J', 'K', 'L', 'M', 'N']);
  log(`TT1 ${label}`, { map: [ms.layout.mapW, ms.layout.mapH], minGap: ms.layout.minGap });
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${SHOTS}/m9-map-ember-${label}.png` });
  // Abfahrt H → I: I antippen, „Ablegen“ antippen; Kapitel-Tafel per Tipp überspringbar
  const c = (await call(page, 'mapNodeCenter', 'I'))!;
  await tapAt(page, c.x, c.y);
  ms = await call(page, 'mapState');
  expect(ms.selected).toBe('I');
  expect(ms.info.canGo).toBe(true);
  await tapEl(page, '#skymap .sm-go');
  await advUntil(page, 's.ember.chapter.open', 30);
  await adv(page, 40);
  await page.screenshot({ path: `${SHOTS}/m9-kapitel-${label}.png` });
  await tapEl(page, '#chapter');
  await adv(page, 2);
  const s: S = await st(page);
  expect(s.ember.chapter.open).toBe(false);
  expect(s.ember.chapter.shown).toBe(false);
  expect(errors).toEqual([]);
}

test.describe('M9 Stufe 1 – Touch hoch', () => {
  test.use(strip(devices['Pixel 7']));
  test('TT1 pixel7-hoch: Karte Blatt 3, Esse neben der Windrose (Q8), Bounding-Box', async ({ page }) => {
    test.setTimeout(180_000);
    await sheet3(page, 'pixel7-hoch');
  });
});

test.describe('M9 Stufe 1 – Touch quer', () => {
  test.use(land);
  for (const vp of [{ width: 915, height: 412 }, { width: 844, height: 390 }, { width: 640, height: 360 }, null] as const) {
    const label = vp ? `${vp.width}x${vp.height}` : 'pixel7-quer';
    test(`TT1 ${label}: Karte Blatt 3, Reiter, Randknoten, Bounding-Box, Kapitel-Tafel (A3)`, async ({ page }) => {
      test.setTimeout(180_000);
      if (vp) await page.setViewportSize(vp);
      await sheet3(page, label);
    });
  }
});
