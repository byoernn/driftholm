/**
 * QA M6 – Touch (docs/qa/M6.md): Knopfgröße 130 % **und** Linkshänder **und** FPS-Anzeige zusammen im Gefecht (Welle, Marker,
 * Zeitlupe mit aufgeklappter Vorrang-Liste, Toast) – Touch-Knöpfe gegen alle HUD-Elemente, nicht nur untereinander;
 * Einstellungen nur mit echten Tipps (Pause-Knopf → Einstellungen → Reiter, −/+, Ziehen, Zurück) bei 640 × 360, 844 × 390,
 * Pixel 7 quer (863 × 360) und hoch (412 × 839). Fehler: `test.fail` mit F-Verweis.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, devices, type Page } from '@playwright/test';
import { type S, boot, st, adv, call, log, visibleRects, overlaps, type Rect } from './m3-qa-helpers';

const SHOTS = 'tests/e2e/screenshots';
const strip = <T extends object>(d: T) => { const { defaultBrowserType: _d, ...rest } = d as T & { defaultBrowserType?: string }; void _d; return rest; };
const touchDev = strip(devices['Pixel 7']);
const SIZES: [string, number, number][] = [['640x360', 640, 360], ['844x390', 844, 390], ['pixel7-quer', 863, 360], ['pixel7-hoch', 412, 839]];
const HUD = ['#prio .pc', '#prio .plist', '#heart-medal', '#energy-barwrap', '#energy-text', '#energy-net', '#wave-line', '#score-box', '#toast', '#belt .slot',
  '#belt .belt-tab', '#fps', '#drive'];

async function touchAgain(page: Page) {
  const vw = page.viewportSize()!;
  await page.touchscreen.tap(vw.width * 0.5, vw.height * 0.45);
  await adv(page, 2);
}
/** Touch-Knöpfe ↔ HUD und FPS ↔ alles: Überlappungen */
async function hits(page: Page) {
  const btn = await visibleRects(page, ['#touch .tbtn', '.time-switch']);
  const hud = await visibleRects(page, HUD);
  const out: string[] = [];
  for (const b of btn) for (const h of hud) if (overlaps(b, h)) out.push(`${b.name} ↔ ${h.name}`);
  const fps = hud.filter((h) => h.name.startsWith('#fps'));
  for (const f of fps) for (const h of hud) if (h !== f && overlaps(f, h)) out.push(`${f.name} ↔ ${h.name}`);
  const vw = page.viewportSize()!;
  for (const r of [...btn, ...hud] as Rect[]) if (r.x < -0.5 || r.y < -0.5 || r.x + r.width > vw.width + 0.5 || r.y + r.height > vw.height + 0.5) out.push(`${r.name} außerhalb`);
  return out;
}

test.describe('QA M6 – Touch', () => {
  test.use({ ...touchDev });
  for (const [name, w, h] of SIZES) {
    test(`QA6-T1 ${name}: 130 % + Linkshänder + FPS im Gefecht – Touch-Knöpfe überdecken kein HUD`, async ({ page }) => {
      test.fail(name === '640x360', 'F5 (docs/qa/M6.md): Linkshänder bei 640 × 360 – Herz-Medaillon liegt auf „0,3×“ des Zeitschalters');
      test.setTimeout(150_000);
      await page.setViewportSize({ width: w, height: h });
      const errors = await boot(page);
      await call(page, 'resetSettings');
      for (const [k, v] of [['touch.leftHanded', true], ['comfort.showFps', true]] as const) await call(page, 'setSetting', k, v);
      await touchAgain(page);
      await call(page, 'startWave', 3, { skipWarning: true });
      await adv(page, 240);
      await touchAgain(page);
      const found: Record<string, string[]> = {};
      found.links100 = await hits(page);
      // Tipp auf den sichtbaren Teil von „0,3×“, der unter dem Medaillon liegt
      const ov = await page.evaluate(() => {
        const a = document.querySelector('.tseg[data-step="slow"]')!.getBoundingClientRect(), b = document.querySelector('#heart-medal')!.getBoundingClientRect();
        const x0 = Math.max(a.left, b.left), x1 = Math.min(a.right, b.right), y0 = Math.max(a.top, b.top), y1 = Math.min(a.bottom, b.bottom);
        return { slow: [a.left, a.top, a.width, a.height].map(Math.round), medal: [b.left, b.top, b.width, b.height].map(Math.round), inter: x1 > x0 && y1 > y0 ? { x: (x0 + x1) / 2, y: (y0 + y1) / 2, frac: +(((x1 - x0) * (y1 - y0)) / (a.width * a.height)).toFixed(2) } : null };
      });
      if (ov.inter) {
        await page.touchscreen.tap(ov.inter.x, ov.inter.y);
        await adv(page, 3);
        const s = await st(page);
        log(`QA6-T1 ${name} Tipp auf „0,3×“ unter dem Medaillon`, { ...ov, step: s.timeScale.step, menu: s.buildingMenu.open });
        await call(page, 'setTimeScale', 'normal', { instant: true });
        if (s.buildingMenu.open) { await call(page, 'settingsOpen'); await call(page, 'settingsClose'); }
        await adv(page, 3);
      }
      await call(page, 'setSetting', 'touch.scale', 130);
      await adv(page, 3);
      found.kampf = await hits(page);
      await page.screenshot({ path: `${SHOTS}/m6-qa-touch-${name}-kampf.png` });
      await call(page, 'setTimeScale', 'slow', { instant: true });
      await adv(page, 4);
      found.zeitlupe = await hits(page);
      await page.screenshot({ path: `${SHOTS}/m6-qa-touch-${name}-zeitlupe.png` });
      await call(page, 'setTimeScale', 'normal', { instant: true });
      await adv(page, 4);
      // Rechtshändig zum Vergleich
      await call(page, 'setSetting', 'touch.leftHanded', false);
      await adv(page, 3);
      found.rechts = await hits(page);
      log(`QA6-T1 ${name} Überlappungen`, found);
      await call(page, 'killAllEnemies');
      expect([...found.links100, ...found.kampf, ...found.zeitlupe, ...found.rechts]).toEqual([]);
      expect(errors).toEqual([]);
    });
  }

  for (const [name, w, h] of SIZES) {
    test(`QA6-T2 ${name}: Einstellungen nur mit Tipps – Pause-Knopf, Einstellungen, alle Reiter, −/+, Ziehen, Zurück; Spiel reagiert nicht auf Menü-Tipps`, async ({ page }) => {
      test.setTimeout(150_000);
      await page.setViewportSize({ width: w, height: h });
      const errors = await boot(page);
      await call(page, 'resetSettings');
      await touchAgain(page);
      const tapEl = async (sel: string) => { const b = (await page.locator(sel).first().boundingBox())!; await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await adv(page, 2); };
      await tapEl('.tbtn-pause');
      expect((await st(page)).paused).toBe(true);
      await tapEl('#opt-settings');
      expect((await st(page)).settingsMenu.open).toBe(true);
      const y0 = (await st(page)).player.y, shots0 = (await st(page)).shotsFired;
      // jeder Reiter per Tipp, aktiver Reiter sichtbar
      for (const tab of ['controls', 'camera', 'graphics', 'comfort', 'info', 'sound']) {
        await tapEl(`#settings .st-tab[data-tab="${tab}"]`);
        expect((await st(page)).settingsMenu.tab).toBe(tab);
      }
      // Klang: + bei Musik, − bei Gesamt
      await tapEl('#settings .st-row[data-id="audio.music"] .st-plus');
      await tapEl('#settings .st-row[data-id="audio.master"] .st-minus');
      let s = await st(page);
      expect(s.settings.audio.music).toBe(75);
      expect(s.settings.audio.master).toBe(75);
      // Ziehen über die Zeile „Effekte“ nach links (CDP-Touch: start, move, end)
      const row = (await page.locator('#settings .st-row[data-id="audio.fx"] .st-label').boundingBox())!;
      const cdp = await page.context().newCDPSession(page);
      const x = row.x + row.width / 2, y = row.y + row.height / 2;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 7 }] });
      for (let i = 1; i <= 6; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - i * 25, y, id: 7 }] }); await adv(page, 1); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await adv(page, 2);
      s = await st(page);
      log(`QA6-T2 ${name} Effekte nach Ziehen 150 px nach links`, s.settings.audio.fx);
      expect(s.settings.audio.fx).toBeLessThan(100);
      // Steuerung: Linkshänder per Tipp
      await tapEl('#settings .st-tab[data-tab="controls"]');
      await page.locator('#settings .st-row[data-id="touch.leftHanded"]').scrollIntoViewIfNeeded();
      await tapEl('#settings .st-row[data-id="touch.leftHanded"] .st-choice');
      expect((await st(page)).settings.touch.leftHanded).toBe(true);
      await page.screenshot({ path: `${SHOTS}/m6-qa-touch-${name}-menue.png` });
      // Zurück → Pause; Weiter
      await tapEl('#settings .st-back');
      s = await st(page);
      expect(s.settingsMenu.open).toBe(false);
      expect(s.paused).toBe(true);
      await tapEl('#start-go');
      await adv(page, 30);
      s = await st(page);
      expect(s.paused).toBe(false);
      expect(Math.abs(s.player.y - y0)).toBeLessThan(0.3);
      expect(s.shotsFired).toBe(shots0);
      // Neuladen: Werte bleiben
      await adv(page, 40);
      await page.reload();
      await page.waitForFunction(() => !!(window as any).__driftholm);
      s = await st(page);
      expect(s.settings.audio.music).toBe(75);
      expect(s.settings.touch.leftHanded).toBe(true);
      expect(errors).toEqual([]);
    });
  }
});
