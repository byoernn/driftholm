/**
 * Playtest-Nachbesserung (Android, Pixel-7-Klasse, Touch):
 * B1 Diagnose-Band verdeckt keine Bedienelemente (✕ des Herzstein-/Gebäudemenüs, Dialoge) – Pixel 7 hoch/quer, 640 × 360.
 * B2 Ein Tipp auf ❚❚ öffnet die Pause, ein Tipp auf „Weiter“ schließt sie (der Klick desselben Tipps setzte sonst sofort fort).
 * B3 Hoch → Quer → Hoch: Leinwand (Zeichenpuffer und CSS-Größe) folgt dem Fenster, auch ohne passendes resize-Ereignis.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { SHOTS, type S, adv, advUntil, boot, call, enterTurret, st } from './m3-qa-helpers';

const diagRow = '#settings .st-row[data-id="diag"]';
const touchUse = (width: number, height: number) => ({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });

async function mockDiagApi(page: Page) {
  await page.route('**/api/v1/diag', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"accepted":1,"rejected":0}' }));
}
const tapEl = async (page: Page, sel: string) => {
  const b = (await page.locator(sel).first().boundingBox())!;
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
};

/**
 * Jedes bedienbare Element (Knopf, Touch-Knopf, Gürtelfeld, Kartenknoten …), das ohne Band an seinem Mittelpunkt getroffen wird,
 * muss es auch mit Band werden – geprüft im Mittelpunkt der Überschneidung mit dem Band. Das Band wird dafür kurz
 * „treffbar“ gemacht (pointer-events: auto), damit auch eine tippdurchlässige Marke, die einen Knopf nur optisch verdeckt, auffällt.
 */
async function bandCovers(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const band = document.getElementById('diag-band');
    if (!band || !band.classList.contains('on')) return ['kein Band'];
    const sel = 'button, .tbtn, .tseg, #belt .slot, .store-tab, .sm-node, .bm-row, .pn-btn, .st-row, input, select, a[href]';
    const els = [...document.querySelectorAll<HTMLElement>(sel)].filter((e) => !band.contains(e));
    const hit = (e: HTMLElement, x: number, y: number) => { const h = document.elementFromPoint(x, y); return !!h && (e === h || e.contains(h)); };
    const old = band.style.display;
    band.style.display = 'none';
    const live = els.map((e) => ({ e, r: e.getBoundingClientRect() }))
      .filter(({ e, r }) => r.width > 0 && r.height > 0 && hit(e, r.left + r.width / 2, r.top + r.height / 2));
    band.style.display = old;
    const st = document.createElement('style');
    st.textContent = '#diag-band, #diag-band * { pointer-events: auto !important; }';
    document.head.appendChild(st);
    const b = band.getBoundingClientRect();
    const bad: string[] = [];
    for (const { e, r } of live) {
      const x0 = Math.max(b.left, r.left), x1 = Math.min(b.right, r.right), y0 = Math.max(b.top, r.top), y1 = Math.min(b.bottom, r.bottom);
      if (x1 <= x0 || y1 <= y0) continue;
      if (!hit(e, (x0 + x1) / 2, (y0 + y1) / 2)) bad.push(`${e.tagName.toLowerCase()}.${e.className || e.id} „${(e.textContent ?? '').trim().slice(0, 20)}“`);
    }
    st.remove();
    return bad;
  });
}

async function switchDiagOn(page: Page) {
  await call(page, 'settingsOpen', 'info');
  await page.tap(`${diagRow} .st-choice`);
  await page.waitForFunction(() => (window as any).__driftholm.diag().active, null, { timeout: 10_000 });
  await call(page, 'settingsClose');
}

for (const [W, H, name] of [[412, 915, 'Pixel 7 hoch'], [915, 412, 'Pixel 7 quer'], [640, 360, '640 × 360']] as const) {
  test.describe(`B1 Diagnose-Band ${name}`, () => {
    test.use(touchUse(W, H));
    test(`verdeckt keine Bedienelemente (${W}×${H})`, async ({ page }) => {
      test.setTimeout(180_000);
      await mockDiagApi(page);
      const errors = await boot(page);
      await expect(page.locator('body')).toHaveClass(/touch-mode/);
      await switchDiagOn(page);
      mkdirSync(SHOTS, { recursive: true });
      const shot = (k: string) => page.screenshot({ path: `${SHOTS}/playtest-diag-${W}x${H}-${k}.png` });
      const check = async (k: string) => {
        await shot(k);
        expect(await bandCovers(page), k).toEqual([]);
      };
      // Pause (nach dem Einschalten): volles Band mit Knöpfen ≥ 40 px, oben rechts
      await adv(page, 2);
      expect((await st(page)).paused).toBe(true);
      await expect(page.locator('#diag-band .db-save')).toBeVisible();
      for (const btn of await page.locator('#diag-band button').all()) expect((await btn.boundingBox())!.height).toBeGreaterThanOrEqual(40);
      await check('pause');
      // Spiel läuft: kleine Marke unten links, ohne Knöpfe, tippdurchlässig
      await tapEl(page, '#start-go');
      await adv(page, 2);
      expect((await st(page)).paused).toBe(false);
      await expect(page.locator('#diag-band .db-mini')).toBeVisible();
      await expect(page.locator('#diag-band .db-save')).toBeHidden();
      expect(await page.locator('#diag-band').evaluate((e) => getComputedStyle(e).pointerEvents)).toBe('none');
      await check('zu-fuss');
      // Herzstein-Menü (✕ oben rechts): neben den Herzstein stellen (Menü schließt sonst wegen Abstand)
      const g = await call(page, 'groundAt', 3, 0);
      await call(page, 'teleport', 3, (typeof g === 'number' ? g : 4) + 1.5, 0);
      await adv(page, 60);
      await call(page, 'heartMenuOpen');
      await adv(page, 30);
      await expect(page.locator('.tbtn-cancel')).toBeVisible();
      await check('herzstein');
      // alle Zeilen (auch „Schließen“) ganz im Bild – im Hochformat ragte die rechte Spalte über den Rand
      const out = await page.$$eval('#bmenu .bm-row', (rows) => rows.filter((r) => { const b = r.getBoundingClientRect(); return b.left < 0 || b.right > innerWidth || b.bottom > innerHeight; })
        .map((r) => r.textContent));
      expect(out).toEqual([]);
      await tapEl(page, '.tbtn-cancel');
      await adv(page, 30);
      expect((await st(page)).menu?.open ?? false).toBeFalsy();
      // Bauansicht (Gürtel unten, ✓ / Ablegen / ✕)
      await call(page, 'giveRelic', 'windmill', 'crystal', 1);
      await call(page, 'beltTap', 0); await adv(page, 41);
      expect((await st(page)).buildView.open).toBe(true);
      await expect(page.locator('#diag-band')).toBeHidden(); // Gürtel liegt unten → Marke ausgeblendet
      await check('bauansicht');
      await tapEl(page, '.tbtn-cancel'); await adv(page, 41);
      // Himmelskarte (✕ der Karte)
      expect(await call(page, 'mapOpen')).toBe(true);
      await adv(page, 30);
      await check('karte');
      await tapEl(page, '#skymap .sm-close'); await adv(page, 30);
      expect((await call(page, 'mapState')).open).toBe(false);
      // Gleiter
      if (await call(page, 'enterGlider')) { await adv(page, 30); await check('gleiter'); await call(page, 'gliderExit'); await adv(page, 60); }
      // Turm (Feuer, Zoom, Turmwechsel, Aussteigen)
      const tid = ((await call(page, 'sockets')) as S[]).find((q) => q.type === 'turret' && q.state === 'ready')?.id;
      if (tid !== undefined) { await enterTurret(page, tid); await check('turm'); }
      // Niederlage-Tafel
      await call(page, 'setHeartHp', 0);
      expect(await advUntil(page, "s.hud.overlay === 'defeat'", 600)).toBeGreaterThanOrEqual(0);
      await adv(page, 2);
      await check('tafel');
      // Einstellungen
      await call(page, 'settingsOpen', 'info');
      await adv(page, 2);
      await check('einstellungen');
      expect(errors).toEqual([]);
    });
  });
}

test.describe('B2 Pause per Touch', () => {
  test.use(touchUse(915, 412));
  test('ein Tipp auf ❚❚ öffnet die Pause, ein Tipp auf „Weiter“ schließt sie', async ({ page, context }) => {
    test.setTimeout(120_000);
    const errors = await boot(page);
    await expect(page.locator('body')).toHaveClass(/touch-mode/);
    // laufende Bildschleife wie auf dem Handy (Pause öffnet beim pointerdown, der Klick folgt beim Loslassen)
    await call(page, 'startLoop');
    const paused = async () => (await st(page)).paused as boolean;
    expect(await paused()).toBe(false);
    // 1) langsamer Tipp: Finger bleibt liegen, bis die Pause offen ist – Loslassen darf sie nicht wieder schließen
    const cdp = await context.newCDPSession(page);
    const pb = (await page.locator('.tbtn-pause').boundingBox())!;
    const pt = { x: pb.x + pb.width / 2, y: pb.y + pb.height / 2, id: 1 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt] } as never);
    await page.waitForFunction(() => (window as any).__driftholm.state().paused === true, null, { timeout: 10_000 });
    await page.waitForTimeout(80);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] } as never);
    await page.waitForTimeout(400);
    expect(await paused()).toBe(true);
    await expect(page.locator('#start')).toBeVisible();
    // 2) ein Tipp auf „Weiter“ schließt
    await tapEl(page, '#start-go');
    await expect.poll(paused).toBe(false);
    await expect(page.locator('#start')).toBeHidden();
    // 3) schneller Tipp (page.touchscreen.tap) auf ❚❚ öffnet, und zwar bleibend
    for (let i = 0; i < 3; i++) {
      await tapEl(page, '.tbtn-pause');
      await expect.poll(paused).toBe(true);
      await page.waitForTimeout(300);
      expect(await paused(), `Durchgang ${i}`).toBe(true);
      await tapEl(page, '#start-go');
      await expect.poll(paused).toBe(false);
      await page.waitForTimeout(200);
    }
    await call(page, 'stopLoop');
    expect(errors).toEqual([]);
  });
});

/** Mittlere Farbe eines Streifens am rechten Rand (Bildschirmfoto, Bildmitte senkrecht) */
async function rightEdge(page: Page): Promise<{ r: number; g: number; b: number; bg: number }> {
  const png = (await page.screenshot()).toString('base64');
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + b64;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const g = c.getContext('2d')!;
    g.drawImage(img, 0, 0);
    // rechter Rand, mittlere Hälfte der Höhe (HUD-Knöpfe liegen oben/unten)
    const x0 = img.width - 24, y0 = Math.round(img.height * 0.3), h = Math.round(img.height * 0.4);
    const d = g.getImageData(x0, y0, 16, h).data;
    let r = 0, gg = 0, bb = 0, bg = 0;
    const n = d.length / 4;
    for (let i = 0; i < d.length; i += 4) {
      r += d[i]; gg += d[i + 1]; bb += d[i + 2];
      // Seitenhintergrund (im Test magenta gefärbt) = leere Fläche ohne 3D-Bild
      if (d[i] >= 250 && d[i + 1] <= 5 && d[i + 2] >= 250) bg++;
    }
    return { r: r / n, g: gg / n, b: bb / n, bg: bg / n };
  }, png);
}

for (const noEvents of [false, true]) {
  test.describe(`B3 Drehen${noEvents ? ' ohne resize-Ereignis' : ''}`, () => {
    test.use(touchUse(412, 915));
    test(`Hoch → Quer → Hoch: Leinwand füllt das Fenster${noEvents ? ' (nur Nachprüfung je Bild)' : ''}`, async ({ page }) => {
      test.setTimeout(120_000);
      if (noEvents) {
        // Gerät, dessen resize-Ereignis mit der alten Größe kommt: die Ereignisse fehlen hier ganz – die Nachprüfung je Bild muss reichen
        await page.addInitScript(() => {
          const skip = new Set(['resize', 'orientationchange']);
          const wrap = (t: EventTarget | undefined) => {
            if (!t) return;
            const orig = t.addEventListener;
            t.addEventListener = function (this: EventTarget, type: string, ...rest: any[]) {
              if (skip.has(type)) return;
              return (orig as any).call(this, type, ...rest);
            } as any;
          };
          wrap(window);
          wrap(window.visualViewport ?? undefined);
        });
      }
      const errors = await boot(page);
      // Seitenhintergrund unverwechselbar färben (sonst ähnelt er dem Himmel)
      await page.addStyleTag({ content: 'html, body { background: #ff00ff !important; }' });
      const size = () => page.evaluate(() => {
        const c = document.querySelector('#app canvas') as HTMLCanvasElement;
        const pr = (window as any).__driftholm.state().graphics?.pixelRatio;
        return { iw: innerWidth, ih: innerHeight, cw: c.clientWidth, ch: c.clientHeight, bw: c.width, bh: c.height, pr };
      });
      for (const [w, h] of [[412, 915], [915, 412], [412, 915], [915, 412]] as const) {
        await page.setViewportSize({ width: w, height: h });
        await adv(page, 3);
        const s: S = await size();
        expect(s.iw).toBe(w);
        expect([s.cw, s.ch], `CSS-Größe ${w}×${h}`).toEqual([w, h]);
        // Zeichenpuffer im Seitenverhältnis des Fensters (Pixelverhältnis darf < 1 sein)
        expect(Math.abs(s.bw / s.bh - w / h), `Puffer ${s.bw}×${s.bh}`).toBeLessThan(0.02);
        const edge = await rightEdge(page);
        expect(edge.bg, `rechter Rand leer bei ${w}×${h}: ${JSON.stringify(edge)}`).toBeLessThan(0.5);
      }
      mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: `${SHOTS}/playtest-drehen${noEvents ? '-ohne-ereignis' : ''}.png` });
      expect(errors).toEqual([]);
    });
  });
}
