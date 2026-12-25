/**
 * M8 Runde 10 – Einstellung „Grafikstil“ (Neu/Einfach): Standard „Neu“ (TUNING.art.defaultStyle, PO 25.12.2026), Wechsel mit Tastatur,
 * Hinweis + „Jetzt neu laden“, Neuladen startet im gewählten Stil; ?art=… hat Vorrang; Testmodus ohne Parameter = alter Stil
 * (Menü zeigt dort „Einfach (Standard)“, passend zum laufenden Stil). Frischer Start ohne ?test (leerer Speicher) = neuer Stil.
 * Touch (Pixel 7 quer): Zeile und Knopf im Bild, Tippen schaltet. Screenshots nach `docs/qa/grafik-shots/r10-stil-*.jpg` nur mit SHOTS=1, sonst nach test-results/.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, devices, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { boot, st, adv, call, press, release, log } from './m3-qa-helpers';

// Aufnahmen nach docs/ nur auf Wunsch (SHOTS=1); ein normaler Lauf darf eingecheckte Bilder nicht überschreiben
const DIR = process.env.SHOTS && !process.env.CI ? 'docs/qa/grafik-shots' : 'test-results/m8-stil';
const strip = <T extends object>(d: T) => { const { defaultBrowserType: _d, ...rest } = d as T & { defaultBrowserType?: string }; void _d; return rest; };
const tapKey = async (page: Page, code: string) => { await press(page, code); await adv(page, 1); await release(page, code); await adv(page, 1); };
const rowSel = '#settings .st-row[data-id="graphics.style"]';
const waitBoot = async (page: Page) => {
  await page.waitForFunction(() => !!(window as any).__driftholm, null, { timeout: 90_000 });
  await page.evaluate(() => { const d = (window as any).__driftholm; d.stopLoop(); d.advance(2, 1 / 60); });
};

test.describe('M8 Runde 10 – Grafikstil (Desktop)', () => {
  test('Testmodus: Standard Einfach, Wechsel per Tastatur, Hinweis und Neuladen in den neuen Stil, ?art=alt hat Vorrang', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = await boot(page);
    expect(TUNING.art.defaultStyle).toBe('neu');
    expect((await call(page, 'artInfo')).art).toBe('alt');
    expect(await call(page, 'settingsOpen', 'graphics')).toBe(true);
    await adv(page, 2);
    await expect(page.locator(rowSel)).toBeVisible();
    // Testmodus: Standard ist „Einfach“ (läuft auch so) → kein Neuladen nötig
    await expect(page.locator(`${rowSel} .st-choice`)).toHaveText('Einfach (Standard)');
    await expect(page.locator('#settings [data-id="styleReload"]')).toHaveCount(0);
    // Tastatur: Fokus auf die Zeile, Pfeil rechts schaltet auf „Neu“ → Hinweis + Knopf
    const ids: string[] = await page.$$eval('#settings .st-row', (els) => els.map((e) => (e as HTMLElement).dataset.id ?? ''));
    await call(page, 'settingsFocusRow', ids.indexOf('graphics.style'));
    expect((await st(page)).settingsMenu.open).toBe(true);
    await tapKey(page, 'ArrowRight');
    await expect(page.locator(`${rowSel} .st-choice`)).toHaveText('Neu');
    await expect(page.locator('#settings [data-id="styleReload"] button')).toBeVisible();
    await expect(page.locator('#settings [data-id="styleNote"]')).toBeVisible();
    expect((await st(page)).settings.graphics.style).toBe('neu');
    await page.locator('#settings .st-rows').evaluate((e) => { e.scrollTop = e.scrollHeight; });
    await page.screenshot({ path: `${DIR}/r10-stil-desktop.jpg`, quality: 80, type: 'jpeg' });
    // zurück und wieder hin: Knopf verschwindet/erscheint
    await tapKey(page, 'ArrowLeft');
    await expect(page.locator('#settings [data-id="styleReload"]')).toHaveCount(0);
    await tapKey(page, 'ArrowRight');
    // „Jetzt neu laden“ → Seite startet im neuen Stil (Einstellung, nicht Adresse)
    await page.locator('#settings [data-id="styleReload"] button').click();
    await page.waitForURL(/\?test/, { timeout: 30_000 });
    await waitBoot(page);
    const info = await call(page, 'artInfo');
    log('M8 r10 Stil nach Neuladen', { art: info.art, styleSource: info.styleSource, worldMs: info.worldMs, bakeMs: info.bakeMs });
    expect(info.art).toBe('neu');
    expect(info.styleSource).toBe('setting');
    // ?art=alt überschreibt die Einstellung (Tests)
    await page.goto('/?test&webgl&art=alt');
    await waitBoot(page);
    expect((await call(page, 'artInfo'))).toMatchObject({ art: 'alt', styleSource: 'url' });
    expect(errors).toEqual([]);
  });
});

test.describe('M8 Runde 10 – Grafikstil (Touch, Pixel 7 quer)', () => {
  test.use(strip(devices['Pixel 7 landscape'] ?? { ...devices['Pixel 7'], viewport: { width: 863, height: 360 } }));
  test('Zeile und Knopf im Bild, Tippen schaltet', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await boot(page);
    expect(await call(page, 'settingsOpen', 'graphics')).toBe(true);
    await adv(page, 2);
    const tap = async (sel: string) => {
      await page.locator(sel).first().scrollIntoViewIfNeeded();
      const b = (await page.locator(sel).first().boundingBox())!;
      await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
      await adv(page, 2);
    };
    await tap(`${rowSel} .st-choice`);
    await expect(page.locator(`${rowSel} .st-choice`)).toHaveText('Neu');
    const btn = page.locator('#settings [data-id="styleReload"] button');
    await btn.scrollIntoViewIfNeeded();
    const vw = page.viewportSize()!;
    const b = (await btn.boundingBox())!;
    expect(b.x >= 0 && b.y >= 0 && b.x + b.width <= vw.width && b.y + b.height <= vw.height, 'Knopf im Bild').toBe(true);
    expect(b.height).toBeGreaterThanOrEqual(32);
    await page.screenshot({ path: `${DIR}/r10-stil-touch.jpg`, quality: 80, type: 'jpeg' });
    await tap(`${rowSel} .st-choice`);
    await expect(page.locator(`${rowSel} .st-choice`)).toHaveText('Einfach');
    expect(errors).toEqual([]);
  });
});

/** Messung (nur MEASURE=1): Kalt- und Warmstart in Pixel-7-Emulation, CPU ungebremst und 4× gebremst (CDP), je Stil */
test.describe('M8 Runde 10 – Startzeit (Pixel 7)', () => {
  test.use(strip(devices['Pixel 7 landscape'] ?? { ...devices['Pixel 7'], viewport: { width: 863, height: 360 } }));
  test('Kaltstart/Warmstart messen', async ({ page }) => {
    test.skip(!(globalThis as any).process?.env?.MEASURE, 'nur mit MEASURE=1');
    test.setTimeout(900_000);
    const cdp = await page.context().newCDPSession(page);
    const rows: any[] = [];
    for (const cpu of [1, 4]) {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
      for (const q of ['art=alt', 'art=neu']) {
        // kalt: IndexedDB-Texturspeicher und HTTP-Cache leeren
        await page.goto('/?test&webgl&art=alt');
        await waitBoot(page);
        await page.evaluate(async () => { for (const d of await indexedDB.databases()) if (d.name) indexedDB.deleteDatabase(d.name); });
        await cdp.send('Network.clearBrowserCache');
        for (const kind of ['kalt', 'warm']) {
          const t0 = Date.now();
          await page.goto(`/?test&webgl&${q}`);
          await waitBoot(page);
          const ready = Date.now() - t0;
          const i = await call(page, 'artInfo');
          rows.push({ cpu, style: q, kind, readyMs: ready, worldMs: i.worldMs, boot: i.boot, bakeMs: i.bakeMs ?? 0, bakeMode: i.bakeMode ?? '-', cacheHits: i.cacheHits ?? 0 });
        }
      }
    }
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    log('M8 r10 Startzeit', rows);
  });
});

/** Profil (nur PROFILE=1): Start mit ?art=neu, CPU 4×, Selbstzeit je Funktion (Top 40) – Grundlage für Startzeit-Arbeit */
test.describe('M8 Runde 11 – Startprofil', () => {
  test.use(strip(devices['Pixel 7 landscape'] ?? { ...devices['Pixel 7'], viewport: { width: 863, height: 360 } }));
  test('Profil Weltbau', async ({ page }) => {
    test.skip(!(globalThis as any).process?.env?.PROFILE, 'nur mit PROFILE=1');
    test.setTimeout(600_000);
    const cdp = await page.context().newCDPSession(page);
    await page.goto('/?test&webgl&art=neu');
    await waitBoot(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
    await cdp.send('Profiler.start');
    await page.goto('/?test&webgl&art=neu');
    await waitBoot(page);
    const { profile } = await cdp.send('Profiler.stop') as any;
    const self = new Map<string, number>();
    const byId = new Map<number, any>(profile.nodes.map((n: any) => [n.id, n]));
    const dt: number[] = profile.timeDeltas;
    profile.samples.forEach((id: number, i: number) => {
      const n = byId.get(id); const f = n.callFrame;
      const k = `${f.functionName || '(anon)'} ${String(f.url).split('/').pop()}:${f.lineNumber + 1}`;
      self.set(k, (self.get(k) ?? 0) + (dt[i] ?? 0) / 1000);
    });
    const top = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => `${v.toFixed(0).padStart(6)} ms  ${k}`);
    log('M8 r11 Profil (Selbstzeit, ms, CPU 4×)', '\n' + top.join('\n'));
    // Gesamtzeit je Funktion (inklusive Aufgerufene; Rekursion nur einmal gezählt)
    const selfById = new Map<number, number>();
    profile.samples.forEach((id: number, i: number) => selfById.set(id, (selfById.get(id) ?? 0) + (dt[i] ?? 0) / 1000));
    const incl = new Map<string, number>();
    const walk = (id: number, seen: Set<string>): number => {
      const n = byId.get(id); const f = n.callFrame;
      const k = `${f.functionName || '(anon)'} ${String(f.url).split('/').pop()}:${f.lineNumber + 1}`;
      let t = selfById.get(id) ?? 0;
      const s2 = new Set(seen); const first = !seen.has(k); s2.add(k);
      for (const c of n.children ?? []) t += walk(c, s2);
      if (first) incl.set(k, (incl.get(k) ?? 0) + t);
      return t;
    };
    walk(profile.nodes[0].id, new Set());
    const topI = [...incl.entries()].filter(([k]) => !k.startsWith('(') && ((globalThis as any).process?.env?.PROFILE === 'art' ? k.includes('install-') : true)).sort((a, b) => b[1] - a[1]).slice(0, 60).map(([k, v]) => `${v.toFixed(0).padStart(6)} ms  ${k}`);
    log('M8 r11 Profil (gesamt, ms, CPU 4×)', '\n' + topI.join('\n'));
    const i = await call(page, 'artInfo');
    log('M8 r11 Etappen neu (warm, 4×)', { boot: i.boot, hookMs: i.hookMs, bakeMs: i.bakeMs, worldMs: i.worldMs });
    await page.goto('/?test&webgl&art=alt');
    await waitBoot(page);
    const j = await call(page, 'artInfo');
    log('M8 r11 Etappen alt (4×)', { boot: j.boot, worldMs: j.worldMs });
  });
});

/** Echter Start ohne ?test, leerer Speicher: neuer Stil, Menü „Neu (Standard)“ ohne Neuladen-Knopf */
for (const [name, dev] of [['Desktop', null], ['Pixel 7 quer', devices['Pixel 7 landscape'] ?? { ...devices['Pixel 7'], viewport: { width: 863, height: 360 } }]] as const) {
  test.describe(`M8 Grafikstil – frischer Start ohne ?test (${name})`, () => {
    if (dev) test.use(strip(dev));
    test('Standard „Neu“ läuft und wird so angezeigt', async ({ page }) => {
      test.setTimeout(180_000);
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push('pageerror: ' + String(e)));
      page.on('console', (m) => { if (m.type() === 'error') errors.push('console.error: ' + m.text()); });
      await page.goto('/?webgl');
      await waitBoot(page);
      const info = await call(page, 'artInfo');
      log(`M8 Standardstil frisch (${name})`, { art: info.art, styleSource: info.styleSource, worldMs: info.worldMs, styleFallback: info.styleFallback });
      expect(info).toMatchObject({ art: 'neu', styleSource: 'default' });
      expect(await call(page, 'settingsOpen', 'graphics')).toBe(true);
      await adv(page, 2);
      await expect(page.locator(`${rowSel} .st-choice`)).toHaveText('Neu (Standard)');
      await expect(page.locator('#settings [data-id="styleReload"]')).toHaveCount(0);
      expect(errors).toEqual([]);
    });
  });
}
