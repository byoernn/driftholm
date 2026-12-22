/**
 * M5 – Reisen, Etappe 1: Touch-Abnahmetests TT1–TT2 (docs/specs/M5-reisen.md 18.3; R46–R48) auf 640×360, 844×390 und Pixel 7 quer
 * (863×360). Karte über Medaillon → Herzstein-Menü → Himmelskarte, Bounding-Box-Prüfung, Abfahrt mit zwei Tipps, Screenshots
 * `tests/e2e/screenshots/m5-*` (Karte und Fahrt je Größe).
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { SHOTS, type S, boot, st, adv, advQ, call, log, finishWave } from './m3-qa-helpers';

const phoneDev = devices['Pixel 7 landscape'] ?? { ...devices['Pixel 7'], viewport: { width: 863, height: 360 } };
const { defaultBrowserType: _dbt, ...phone } = phoneDev as typeof phoneDev & { defaultBrowserType?: string };
void _dbt;
const M = TUNING.travel.map;

async function tapAt(page: Page, x: number, y: number) {
  await page.touchscreen.tap(x, y);
  await adv(page, 2);
}
async function tapEl(page: Page, sel: string, nth = 0) {
  const b = (await page.locator(sel).nth(nth).boundingBox())!;
  await tapAt(page, b.x + b.width / 2, b.y + b.height / 2);
}
type R = { x: number; y: number; w: number; h: number };
const overlap = (a: R, b: R) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;
const inside = (a: R, vw: number, vh: number) => a.x >= -0.5 && a.y >= -0.5 && a.x + a.w <= vw + 0.5 && a.y + a.h <= vh + 0.5;

test.describe('M5 Reisen – Etappe 1 (Touch)', () => {
  test.use(phone);
  for (const vp of [{ width: 640, height: 360 }, null, { width: 844, height: 390 }] as const) {
    const label = vp ? `${vp.width}x${vp.height}` : 'pixel7';
    test(`TT1/TT2 ${label}: Medaillon → Himmelskarte, Maße und Abstände, Wahl mit einem Tipp, Abfahrt mit zwei Tipps (R46–R48)`, async ({ page }) => {
      test.setTimeout(180_000);
      if (vp) await page.setViewportSize(vp);
      const errors = await boot(page);
      await expect(page.locator('#touch')).toHaveClass(/active/);
      // Mission 1 gewonnen, „Weiter bauen“ (freies Spiel), Figur neben dem Herzstein
      await call(page, 'startWave', 5, { skipWarning: true });
      await adv(page, 2);
      await finishWave(page);
      await adv(page, 2);
      expect((await st(page)).hud.panelButtons[0]).toBe('Zur Himmelskarte');
      await tapEl(page, '#panel .pn-btn', 1);
      await call(page, 'teleport', 0, 4, 2.9);
      await adv(page, 90);
      await call(page, 'setEnergy', 300);
      // Medaillon → Herzstein-Menü → Zeile „Himmelskarte“
      await tapEl(page, '#heart-medal');
      let s = await st(page);
      expect(s.buildingMenu.rows).toEqual(['repair', 'workbench', 'map', 'close']);
      await tapEl(page, '#bmenu .bm-row', 2);
      await adv(page, 15);
      s = await st(page);
      expect(s.map.open).toBe(true);
      expect(s.hud.map).toBe(true);
      // HUD (Gürtel, Weiche, Medaillon, Stick-Zone) ausgeblendet
      for (const sel of ['#belt', '#prio', '#heart-medal', '#touch']) {
        const hidden = await page.locator(sel).evaluate((el) => {
          for (let p: HTMLElement | null = el as HTMLElement; p; p = p.parentElement) { const c = getComputedStyle(p); if (c.display === 'none' || c.visibility === 'hidden') return true; }
          return false;
        });
        expect(hidden, sel).toBe(true);
      }
      // R46/R47: Maße
      const ms = await call(page, 'mapState');
      const rc = ms.rects;
      log(`TT1 ${label} Karte`, { layout: ms.layout, map: rc.map, info: rc.info, go: rc.go, close: rc.close });
      expect(rc.map.w).toBeGreaterThanOrEqual(380);
      expect(rc.map.h).toBeGreaterThanOrEqual(300);
      expect(rc.info.w).toBeGreaterThanOrEqual(M.infoMinPx);
      expect(rc.go.h).toBeGreaterThanOrEqual(48);
      expect(rc.close.w).toBeGreaterThanOrEqual(40);
      expect(rc.close.h).toBeGreaterThanOrEqual(40);
      expect(ms.layout.minGap).toBeGreaterThanOrEqual(56);
      for (const [id, n] of Object.entries(rc.nodes) as [string, R][]) {
        expect(n.w, id).toBeGreaterThanOrEqual(44);
        expect(n.h, id).toBeGreaterThanOrEqual(44);
        expect(inside(n, rc.vw, rc.vh), id).toBe(true);
      }
      // keine Überlappung Kartenfläche / Infofeld / ✕, alles im Bild und innerhalb des Rahmens
      expect(overlap(rc.map, rc.info)).toBe(false);
      expect(overlap(rc.map, rc.close)).toBe(false);
      for (const r of [rc.frame, rc.map, rc.info, rc.go, rc.close]) expect(inside(r, rc.vw, rc.vh)).toBe(true);
      expect(rc.go.x).toBeGreaterThanOrEqual(rc.info.x - 0.5);
      expect(rc.go.x + rc.go.w).toBeLessThanOrEqual(rc.info.x + rc.info.w + 0.5);
      // Rand 8 px (Sicherheitsabstand der Notch kommt in CSS dazu)
      expect(rc.frame.x).toBeGreaterThanOrEqual(M.edgePx - 0.5);
      expect(rc.frame.y).toBeGreaterThanOrEqual(M.edgePx - 0.5);
      expect(rc.vw - (rc.frame.x + rc.frame.w)).toBeGreaterThanOrEqual(M.edgePx - 0.5);
      // Texte des Infofelds passen in die Spalte (kein Abschneiden unten über den Knopf)
      const textOverGo = await page.evaluate(() => {
        const go = document.querySelector('#skymap .sm-go')!.getBoundingClientRect();
        return [...document.querySelectorAll('#skymap .sm-text > div, #skymap .sm-warn, #skymap .sm-title')].some((e) => { const b = e.getBoundingClientRect(); return b.height > 0 && b.bottom > go.top + 0.5; });
      });
      expect(textOverGo).toBe(false);
      // R48: ein Tipp auf einen Wegpunkt wählt ihn (C), ein Tipp auf B, dann ein Tipp auf „Ablegen“
      const cC = await call(page, 'mapNodeCenter', 'C');
      await tapAt(page, cC.x, cC.y);
      expect((await st(page)).map.selected).toBe('C');
      const cB = await call(page, 'mapNodeCenter', 'B');
      await tapAt(page, cB.x, cB.y);
      await adv(page, 15);
      s = await st(page);
      expect(s.map.selected).toBe('B');
      expect(s.map.confirm.enabled).toBe(true);
      await page.screenshot({ path: `${SHOTS}/m5-karte-${label}.png` });
      await tapEl(page, '#skymap .sm-go');
      s = await st(page);
      expect(s.map.open).toBe(false);
      expect(s.voyage.trip).toMatchObject({ to: 'B' });
      // Touch: Szene zeichnet bei offener Karte nur jedes 2. Bild (R7) – nach dem Schließen wieder jedes
      // Fahrt-Bild: Mooszahn treibt beim Ablegen zurück (Blick Richtung 200°)
      await call(page, 'setCameraYaw', 1.22);
      await advQ(page, 60 * 9);
      await adv(page, 2);
      await page.screenshot({ path: `${SHOTS}/m5-fahrt-${label}.png` });
      // ✕ schließt
      expect(await call(page, 'mapOpen')).toBe(true);
      await adv(page, 15);
      await page.screenshot({ path: `${SHOTS}/m5-karte-unterwegs-${label}.png` });
      await tapEl(page, '#skymap .sm-close');
      expect((await st(page)).map.open).toBe(false);
      expect((await st(page)).hud.map).toBe(false);
      expect(errors).toEqual([]);
    });
  }
});

test.describe('M5 Reisen – Etappe 1 (Touch, Zeichnen)', () => {
  test.use(phone);
  test('R7: offene Karte auf Touch zeichnet die 3D-Szene nur jedes 2. Bild', async ({ page }) => {
    await page.setViewportSize({ width: 640, height: 360 });
    const errors = await boot(page);
    const count = async () => page.evaluate(() => (window as any).__driftholm.renderCount()); // eslint-disable-line @typescript-eslint/no-explicit-any
    // advance(n) zeichnet nur das letzte Bild – je Bild einzeln vorrücken
    const frames = (n: number) => page.evaluate((n) => { const d = (window as any).__driftholm; for (let i = 0; i < n; i++) d.advance(1, 1 / 60); }, n); // eslint-disable-line @typescript-eslint/no-explicit-any
    const c0 = await count();
    await frames(20);
    const c1 = await count();
    expect(await call(page, 'mapOpen')).toBe(true);
    await frames(20);
    const c2 = await count();
    log('R7 Bilder', { closed: c1 - c0, open: c2 - c1 });
    expect(c1 - c0).toBe(20);
    expect(c2 - c1).toBe(10);
    expect(errors as S[]).toEqual([]);
  });
});
