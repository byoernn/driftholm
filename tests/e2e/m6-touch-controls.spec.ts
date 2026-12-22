/**
 * M6 Stufe 2 – Touch (docs/specs/M6-klang-einstellungen.md 13, 12.2, 21.2): TT2/E7 Knopfgröße 130 % ohne Überlappung,
 * Linkshänder-Spiegelung, Deckkraft 40 %, Vorschau, Vibration (R2 Touch), Hochformat-HUD (Pixel 7) ohne Überlappung.
 * Screenshots `tests/e2e/screenshots/m6-touch-*` und `m6-hud-portrait-*`.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, devices, type Page } from '@playwright/test';
import { SHOTS, type S, boot, st, adv, call, log, nearSocket, tap, advUntil } from './m3-qa-helpers';
import { inside, overlap, type R } from './m6-helpers';

const strip = <T extends object>(d: T) => { const { defaultBrowserType: _d, ...rest } = d as T & { defaultBrowserType?: string }; void _d; return rest; };
const touchDev = strip(devices['Pixel 7']);
const SIZES: [string, number, number][] = [['640x360', 640, 360], ['844x390', 844, 390], ['pixel7-quer', 863, 360], ['pixel7-hoch', 412, 839]];

/** Touch-Knöpfe im Bild und ohne Überlappung (Zeitschalter eingeschlossen) */
async function checkButtons(page: Page, label: string) {
  const vw = page.viewportSize()!;
  const view: R = { x: 0, y: 0, w: vw.width, h: vw.height };
  const r: S[] = await call(page, 'touchRects');
  for (const b of r) expect(inside(b as R, view), `${label}: ${b.key} im Bild`).toBe(true);
  for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) {
    expect(overlap(r[i] as R, r[j] as R), `${label}: ${r[i].key} ↔ ${r[j].key}`).toBe(false);
  }
  return r;
}
/** zurück zur Touch-Steuerung nach Debug-Tasten (simulierte Tasten schalten auf Tastatur) */
async function touchAgain(page: Page) {
  const vw = page.viewportSize()!;
  await page.touchscreen.tap(vw.width * 0.5, vw.height * 0.45);
  await adv(page, 2);
}

test.describe('M6 Stufe 2 – Touch-Layout', () => {
  test.use({ ...touchDev });

  for (const [name, w, h] of SIZES) {
    test(`TT2/E7 ${name}: 130 % ohne Überlappung (zu Fuß, Turm, Gleiter), Linkshänder gespiegelt, Deckkraft 40 %`, async ({ page }) => {
      test.setTimeout(150_000);
      await page.setViewportSize({ width: w, height: h });
      const errors = await boot(page);
      await touchAgain(page);
      const base: S[] = await call(page, 'touchRects');
      const jump0 = base.find((b) => b.key === 'jump')!;
      await call(page, 'setSetting', 'touch.scale', 130);
      await adv(page, 2);
      let s = await st(page);
      expect(s.controls.touch.scale).toBeCloseTo(1.3, 6);
      let r = await checkButtons(page, `${name} 130 % zu Fuß`);
      const jump1 = r.find((b) => b.key === 'jump')!;
      expect(jump1.w / jump0.w).toBeCloseTo(1.3, 1);
      await page.screenshot({ path: `${SHOTS}/m6-touch-130-${name}.png` });
      // Turm (Feuer, Zielen, Nächster) – bei knapper Höhe rücken Nächster/Bremse neben Zielen
      await nearSocket(page, 0); await tap(page, 'KeyE'); await adv(page, 30);
      expect((await st(page)).mode).toBe('turret');
      await touchAgain(page);
      r = await checkButtons(page, `${name} 130 % Turm`);
      log(`TT2 ${name} Turm 130 % (tight=${(await st(page)).controls.touch.tight})`, r.map((b) => `${b.key}:${Math.round(b.x)},${Math.round(b.y)},${Math.round(b.w)}`).join(' '));
      await page.screenshot({ path: `${SHOTS}/m6-touch-130-turm-${name}.png` });
      await tap(page, 'KeyE'); await adv(page, 30);
      // Gleiter
      expect(await call(page, 'gliderBoard')).toBe(true);
      await advUntil(page, "s.glider.state === 'flying'", 400);
      await touchAgain(page);
      r = await checkButtons(page, `${name} 130 % Gleiter`);
      await call(page, 'gliderExit');
      await adv(page, 60);
      await touchAgain(page);
      // Linkshänder: Sprung-Knopf links, Stick-Bereich rechts; Deckkraft 40 %
      await call(page, 'setSetting', 'touch.leftHanded', true);
      await call(page, 'setSetting', 'touch.opacity', 40);
      await adv(page, 2);
      r = await checkButtons(page, `${name} Linkshänder`);
      const jumpL = r.find((b) => b.key === 'jump')!;
      expect(jumpL.x + jumpL.w / 2, `${name}: Sprung links`).toBeLessThan(w / 2);
      expect(await page.evaluate(() => document.body.classList.contains('left-handed'))).toBe(true);
      const op = await page.evaluate(() => getComputedStyle(document.querySelector('.tbtn-jump')!).opacity);
      expect(+op).toBeCloseTo(0.4, 2);
      // Pause- und Zeitknöpfe gespiegelt, HUD ohne Überlappung mit Knöpfen
      const pauseB = (await page.locator('.tbtn-pause').boundingBox())!;
      expect(pauseB.x + pauseB.width / 2).toBeGreaterThan(w / 2);
      await page.screenshot({ path: `${SHOTS}/m6-touch-linkshaender-${name}.png` });
      // Stick links von der Mitte bewegt nicht (Linkshänder: Stick rechts)
      const p0 = (await st(page)).player;
      const cdp = await page.context().newCDPSession(page);
      const sx = w * 0.8, sy = h * 0.7;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sx, y: sy, id: 1 }] });
      await adv(page, 2);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: sx, y: sy - 60, id: 1 }] });
      await adv(page, 40);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await adv(page, 2);
      s = await st(page);
      log(`TT2 ${name} Linkshänder-Stick rechts: Weg m`, +Math.hypot(s.player.x - p0.x, s.player.z - p0.z).toFixed(2));
      expect(Math.hypot(s.player.x - p0.x, s.player.z - p0.z)).toBeGreaterThan(1);
      expect(errors).toEqual([]);
    });
  }

  test('Vorschau „Layout ansehen“, Vibration Leicht/Aus (R2 Touch), keine Haptik in Pause', async ({ page }) => {
    test.setTimeout(90_000);
    await page.addInitScript(() => { (window as any).__vib = []; navigator.vibrate = ((p: any) => { (window as any).__vib.push(p); return true; }) as any; });
    const errors = await boot(page);
    await touchAgain(page);
    let s = await st(page);
    expect(s.haptics.canVibrate).toBe(true);
    expect(s.haptics.touchMode).toBe('light');
    // Ereignis → Vibration; zweites innerhalb von 0,25 s entfällt
    await call(page, 'hapticTest', 'heartHit');
    await call(page, 'hapticTest', 'heartHit');
    s = await st(page);
    expect(s.haptics.vibrateLog.length).toBe(1);
    const vib = await page.evaluate(() => (window as any).__vib);
    log('R2 Touch-Muster heartHit (Leicht)', vib);
    expect(vib.length).toBe(1);
    // Aus → nichts
    await call(page, 'setSetting', 'touch.vibrate', 'off');
    await adv(page, 30);
    await call(page, 'hapticTest', 'heartHit');
    expect((await st(page)).haptics.vibrateLog.length).toBe(1);
    // Pause → nichts
    await call(page, 'setSetting', 'touch.vibrate', 'strong');
    { const pb = (await page.locator('.tbtn-pause').boundingBox())!; await page.touchscreen.tap(pb.x + pb.width / 2, pb.y + pb.height / 2); await adv(page, 2); }
    expect((await st(page)).paused).toBe(true);
    await call(page, 'hapticTest', 'heartHit');
    expect((await st(page)).haptics.vibrateLog.length).toBe(1);
    // Vorschau aus dem Menü: Tafel weg, Knöpfe sichtbar; Tippen schließt
    await call(page, 'settingsOpen', 'controls');
    await adv(page, 2);
    const rows = (await call(page, 'settingsRects')).rows;
    expect(rows.some((r: S) => r.id === 'touch.vibrate')).toBe(true);
    expect(rows.some((r: S) => r.id === 'kb.jump')).toBe(false); // keine Tastatur gesehen
    await page.locator('#settings .st-row[data-id="touchPreview"] button').tap();
    await adv(page, 2);
    expect((await st(page)).controls.touch.previewing).toBe(true);
    await expect(page.locator('#touch-preview')).toBeVisible();
    await expect(page.locator('#settings')).not.toBeVisible();
    await page.screenshot({ path: `${SHOTS}/m6-touch-vorschau-pixel7.png` });
    await page.locator('#touch-preview').tap();
    await adv(page, 2);
    expect((await st(page)).controls.touch.previewing).toBe(false);
    await expect(page.locator('#settings')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('Hochformat Pixel 7: Herz-Medaillon, Treffer, Energie, Zeitschalter, Vorrang und Gürtel überlappen nicht', async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 412, height: 839 });
    const errors = await boot(page);
    await touchAgain(page);
    await call(page, 'setWave', 2).catch(() => null);
    await adv(page, 10);
    const sels = ['#heart-medal', '#score-box', '#energy', '.time-switch', '#prio', '#prio .plist', '#belt', '#wave-line', '.tbtn-pause', '#drive'];
    const check = async (label: string) => {
      const out: { sel: string; r: R }[] = [];
      for (const sel of sels) {
        const l = page.locator(sel).first();
        if (!(await l.count()) || !(await l.isVisible())) continue;
        const b = (await l.boundingBox())!;
        if (b.width < 1) continue;
        out.push({ sel, r: { x: b.x, y: b.y, w: b.width, h: b.height } });
      }
      log(`Hochformat ${label}`, out.map((o) => `${o.sel} ${Math.round(o.r.x)}..${Math.round(o.r.x + o.r.w)} × ${Math.round(o.r.y)}..${Math.round(o.r.y + o.r.h)}`).join(' | '));
      for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
        expect(overlap(out[i].r, out[j].r), `${label}: ${out[i].sel} ↔ ${out[j].sel}`).toBe(false);
      }
    };
    await check('rechtshändig');
    await page.screenshot({ path: `${SHOTS}/m6-hud-portrait-pixel7.png` });
    await call(page, 'setSetting', 'touch.leftHanded', true);
    await adv(page, 2);
    await check('linkshändig');
    await page.screenshot({ path: `${SHOTS}/m6-hud-portrait-pixel7-links.png` });
    // M6 Stufe 4: Zeitlupe klappt die Vorrang-Liste auf – sie liegt neben den Knöpfen, nicht über Gürtel/Treffern
    await call(page, 'setTimeScale', 'slow', { instant: true });
    await adv(page, 3);
    expect((await st(page)).hud.priority.expanded).toBe(true);
    await expect(page.locator('#prio .plist')).toBeVisible();
    await check('Zeitlupe linkshändig');
    await page.screenshot({ path: `${SHOTS}/m6-hud-portrait-pixel7-vorrang-links.png` });
    await call(page, 'setSetting', 'touch.leftHanded', false);
    await adv(page, 3);
    await check('Zeitlupe rechtshändig');
    await page.screenshot({ path: `${SHOTS}/m6-hud-portrait-pixel7-vorrang.png` });
    expect(errors).toEqual([]);
  });
});
