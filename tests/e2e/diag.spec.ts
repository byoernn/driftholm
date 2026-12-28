/**
 * Diagnosemodus (docs/specs/diagnose.md, Abnahme D1–D9): Schalter, ?diag=1, Band, „Datei speichern“, App-Weg, aus = Modul nicht
 * geladen, Versand an /api/v1/diag. vite preview hat keinen Worker: /api/v1/diag wird per page.route beantwortet (mockDiagApi).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, type Page } from '@playwright/test';
import { readFileSync, mkdirSync } from 'node:fs';
import { SHOTS, type S, boot, call, log, tap } from './m3-qa-helpers';

const KEY = 'truegames.diag.v1';
const SHOT_DIR = process.env.DIAG_SHOTS ?? SHOTS;
const diagState = (page: Page): Promise<{ loaded: boolean; active: boolean; run: string | null; remote: 'on' | 'off' | null }> => call(page, 'diag');
const runtimeRequested = (urls: string[]) => urls.some((u) => /\/assets\/runtime-[^/]*\.js$|\/src\/diag\/runtime\.ts/.test(u));
const attr = (list: S[], key: string) => { const a = list.find((x: S) => x.key === key); return a ? Object.values(a.value)[0] : undefined; };
const events = (req: S) => req.resourceLogs[0].scopeLogs[0].logRecords.map((r: S) => attr(r.attributes, 'event.name'));
const diagRow = '#settings .st-row[data-id="diag"]';

interface DiagReq { method: string; type: string; raw: string; body: S }
/** /api/v1/diag beantworten wie der Worker (200 { run, accepted, rejected } oder 404 diag_disabled); Anfragen sammeln */
async function mockDiagApi(page: Page, status = 200): Promise<DiagReq[]> {
  const reqs: DiagReq[] = [];
  await page.route('**/api/v1/diag', async (route) => {
    const r = route.request();
    const raw = r.postData() ?? '';
    let body: S = null;
    try { body = JSON.parse(raw); } catch { /* bleibt null */ }
    reqs.push({ method: r.method(), type: r.headers()['content-type'] ?? '', raw, body });
    const n = body?.resourceLogs?.[0]?.scopeLogs?.[0]?.logRecords?.length ?? 0;
    await route.fulfill({ status, contentType: 'application/json',
      body: JSON.stringify(status === 200 ? { run: attr(body?.resourceLogs?.[0]?.resource?.attributes ?? [], 'truegames.run'), accepted: n, rejected: 0 } : { error: 'diag_disabled' }) });
  });
  return reqs;
}
const reqRecords = (r: DiagReq): S[] => r.body.resourceLogs[0].scopeLogs[0].logRecords;

async function switchOn(page: Page) {
  await call(page, 'settingsOpen', 'info');
  await expect(page.locator(`${diagRow} .st-choice`)).toHaveText('Aus');
  await page.click(`${diagRow} .st-choice`);
  await page.waitForFunction(() => (window as any).__driftholm.diag().active, null, { timeout: 10_000 });
  return (await diagState(page)).run!;
}

test.describe('Diagnose', () => {
  test('D1/D2/D3/D6: aus = Modul nicht geladen; Schalter, Band, Datei speichern (gültiges JSON), Neuladen, Beenden', async ({ page }) => {
    test.setTimeout(120_000);
    const urls: string[] = [];
    page.on('request', (r) => urls.push(r.url()));
    const sent = await mockDiagApi(page);
    const errors = await boot(page);
    // D6: aus → kein Diagnose-Paket, kein Speicher, kein Versand
    expect(await diagState(page)).toEqual({ loaded: false, active: false, run: null, remote: null });
    expect(runtimeRequested(urls)).toBe(false);
    await page.evaluate(() => { console.warn('aus'); window.dispatchEvent(new PageTransitionEvent('pagehide')); });
    await page.waitForTimeout(500);
    expect(sent).toHaveLength(0);
    expect(urls.some((u) => u.includes('/api/'))).toBe(false);
    expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).toBeNull();
    await expect(page.locator('#diag-band')).toHaveCount(0);
    // Info-Reiter: Schalter und Datenschutztext
    await call(page, 'settingsOpen', 'info');
    await expect(page.locator('#settings .st-row[data-id="diagPrivacy"]')).toContainText('sendet es diese Einträge an den Diagnosedienst von TrueGames bei Cloudflare');
    await expect(page.locator('#settings .st-row[data-id="diagPrivacy"]')).toContainText('nach höchstens 7 Tagen');
    mkdirSync(SHOT_DIR, { recursive: true });
    await page.locator(diagRow).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOT_DIR}/diag-schalter-aus.png` });
    // D1: einschalten
    const run = await switchOn(page);
    expect(run).toMatch(/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{10}$/);
    expect(runtimeRequested(urls)).toBe(true);
    await expect(page.locator(`${diagRow} .st-choice`)).toHaveText('An');
    await expect(page.locator('#settings .st-row[data-id="diagSave"] button')).toBeVisible();
    await expect(page.locator('#diag-band')).toBeVisible();
    await expect(page.locator('#diag-band .db-text')).toHaveText(`Diagnose aktiv · ${run}`);
    await page.locator(diagRow).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOT_DIR}/diag-schalter-an.png` });
    await call(page, 'settingsClose');
    await tap(page, 'KeyP');
    expect((await page.evaluate(() => (window as any).__driftholm.state())).paused).toBe(false);
    await page.evaluate(() => (window as any).__driftholm.advance(2, 1 / 60));
    await page.screenshot({ path: `${SHOT_DIR}/diag-band.png` });
    // Band oben links, klein, im Bild; Knöpfe ≥ 40 px
    const bandBox = (await page.locator('#diag-band').boundingBox())!;
    expect(bandBox.x).toBeGreaterThanOrEqual(0);
    expect(bandBox.y).toBeGreaterThanOrEqual(0);
    expect(bandBox.x + bandBox.width).toBeLessThanOrEqual(300);
    expect(bandBox.height).toBeLessThanOrEqual(80);
    for (const b of await page.locator('#diag-band button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(40);
    // Einträge: Konsole (geschwärzt), Fehler, Missionsereignis als Kennung
    await page.evaluate(() => {
      console.warn('Testwarnung https://example.org/a.js?geheim=1#x');
      window.dispatchEvent(new ErrorEvent('error', { message: 'Testfehler', filename: `${location.origin}/assets/x.js?q=1`, lineno: 3, colno: 7 }));
    });
    // D3: Datei speichern → Download mit gültigem OTLP-JSON
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#diag-band .db-save')]);
    expect(dl.suggestedFilename()).toBe(`truegames-diag-driftholm-${run}.json`);
    const req = JSON.parse(readFileSync((await dl.path())!, 'utf8'));
    const res = req.resourceLogs[0].resource.attributes;
    expect(attr(res, 'service.name')).toBe('driftholm');
    expect(attr(res, 'truegames.run')).toBe(run);
    expect(String(attr(res, 'service.version'))).toMatch(/^1\.0\.0\+/);
    expect(req.resourceLogs[0].scopeLogs[0].scope).toEqual({ name: 'truegames.diag', version: '1' });
    const ev = events(req);
    expect(ev).toEqual(expect.arrayContaining(['diag.start', 'render.backend', 'metric', 'console.warn', 'js.error']));
    const recs = req.resourceLogs[0].scopeLogs[0].logRecords;
    const rb = recs.find((r: S) => attr(r.attributes, 'event.name') === 'render.backend');
    expect(rb.body.stringValue).toBe('WebGL2');
    const metrics = recs.filter((r: S) => attr(r.attributes, 'event.name') === 'metric').map((r: S) => attr(r.attributes, 'truegames.metric.name'));
    expect(metrics).toEqual(expect.arrayContaining(['load.rapier', 'load.world']));
    const warn = recs.find((r: S) => attr(r.attributes, 'event.name') === 'console.warn');
    expect(warn.body.stringValue).toBe('Testwarnung https://example.org/a.js');
    const err = recs.find((r: S) => attr(r.attributes, 'event.name') === 'js.error');
    expect(attr(err.attributes, 'code.filepath')).toBe('/assets/x.js');
    expect(err.severityNumber).toBe(17);
    await expect(page.locator('#diag-band .db-note')).toHaveText('Datei gespeichert');
    // Neuladen: Lauf läuft weiter (gleiche Lauf-ID), Band wieder da
    await page.reload();
    await page.waitForFunction(() => (window as any).__driftholm?.diag().active, null, { timeout: 60_000 });
    expect((await diagState(page)).run).toBe(run);
    await expect(page.locator('#diag-band .db-text')).toHaveText(`Diagnose aktiv · ${run}`);
    // D2: Beenden → aus, Einträge gelöscht
    await page.click('#diag-band .db-stop');
    expect((await diagState(page)).active).toBe(false);
    await expect(page.locator('#diag-band')).toBeHidden();
    expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).toBeNull();
    expect(errors).toEqual([]);
  });

  test('D4: ?diag=1 fragt einmal nach (Einstellungen › Info, Zeile Diagnose); Bestätigen per Taste', async ({ page }) => {
    test.setTimeout(90_000);
    await mockDiagApi(page);
    const errors = await boot(page, '?test&webgl&diag=1');
    const s = (await page.evaluate(() => (window as any).__driftholm.state())).settingsMenu;
    expect(s).toMatchObject({ open: true, tab: 'info' });
    const r: S = await call(page, 'settingsRects');
    expect(r.rows[r.focusRow].id).toBe('diag');
    await expect(page.locator(diagRow)).toContainText('Über die Adresse angefragt');
    expect((await diagState(page)).active).toBe(false);
    await tap(page, 'Enter');
    await page.waitForFunction(() => (window as any).__driftholm.diag().active, null, { timeout: 10_000 });
    await expect(page.locator('#diag-band')).toBeVisible();
    // Zeile behält den Fokus, Hinweis „angefragt“ ist weg; erneut Enter = aus
    const r2: S = await call(page, 'settingsRects');
    expect(r2.rows[r2.focusRow].id).toBe('diag');
    await expect(page.locator(diagRow)).not.toContainText('Über die Adresse angefragt');
    await tap(page, 'Enter');
    await page.waitForFunction(() => !(window as any).__driftholm.diag().active, null, { timeout: 10_000 });
    expect(errors).toEqual([]);
  });

  test('D5: App-Weg mit window.TrueGames (v1: diag-Nachrichten ≤ 64 KB/200 Einträge/10 je s; v2: saveFile)', async ({ page }) => {
    test.setTimeout(120_000);
    await page.addInitScript(() => {
      const w = window as any;
      w.__tgMsgs = [];
      w.TrueGames = { apiVersion: 1, postMessage(m: string) { w.__tgMsgs.push({ t: performance.now(), m }); } };
    });
    await mockDiagApi(page);
    const errors = await boot(page);
    const run = await switchOn(page);
    await page.waitForFunction(() => (window as any).__tgMsgs.length > 0, null, { timeout: 5_000 });
    // viele Einträge (≈ 500 KB; Leerzeichen, sonst schwärzt redact() lange Zeichenfolgen als Token) und dreimal „Datei speichern“ (App v1: alle Einträge an die App) → Takt begrenzt
    await page.evaluate(() => { for (let i = 0; i < 260; i++) console.warn(`W${i} ` + 'ab '.repeat(630)); });
    for (let i = 0; i < 3; i++) await page.evaluate(() => (document.querySelector("#diag-band .db-save") as HTMLButtonElement).click());
    await expect(page.locator('#diag-band .db-note')).toHaveText('An die App übergeben');
    await page.waitForFunction(() => (window as any).__tgMsgs.length >= 15, null, { timeout: 10_000 });
    await page.waitForTimeout(3500);
    const msgs: { t: number; m: string }[] = await page.evaluate(() => (window as any).__tgMsgs);
    let total = 0;
    for (const { m } of msgs) {
      expect(new TextEncoder().encode(m).length).toBeLessThanOrEqual(64 * 1024);
      const j = JSON.parse(m);
      expect(j.type).toBe('diag');
      expect(j.records.length).toBeGreaterThan(0);
      expect(j.records.length).toBeLessThanOrEqual(200);
      total += j.records.length;
    }
    expect(total).toBeGreaterThan(260);
    for (const a of msgs) expect(msgs.filter((b) => b.t > a.t - 1000 && b.t <= a.t).length).toBeLessThanOrEqual(10);
    log('D5 Nachrichten an die App / Einträge / Zeitspanne (ms)', [msgs.length, total, Math.round(msgs[msgs.length - 1].t - msgs[0].t)]);
    // apiVersion 2: „Datei speichern“ über saveFile an die App
    await page.evaluate(() => { const w = window as any; w.__tgMsgs.length = 0; w.TrueGames.apiVersion = 2; });
    await page.evaluate(() => (document.querySelector('#diag-band .db-save') as HTMLButtonElement).click());
    await page.waitForFunction(() => (window as any).__tgMsgs.some((x: any) => JSON.parse(x.m).type === 'saveFile'), null, { timeout: 5_000 });
    const sf = await page.evaluate(() => (window as any).__tgMsgs.map((x: any) => JSON.parse(x.m)).find((x: any) => x.type === 'saveFile'));
    expect(sf).toMatchObject({ name: `truegames-diag-driftholm-${run}.json`, mime: 'application/json', encoding: 'utf8' });
    expect(JSON.parse(sf.data).resourceLogs[0].scopeLogs[0].logRecords.length).toBeGreaterThan(10);
    expect(errors).toEqual([]);
  });
});

test.describe('Diagnose: Versand an /api/v1/diag', () => {
  test('D8: an = Versand (OTLP/HTTP JSON, ≤ 64 KB/200 Einträge, jeder Eintrag einmal), alle 10 s, beim Verlassen; Beenden = Schluss', async ({ page }) => {
    test.setTimeout(120_000);
    const sent = await mockDiagApi(page);
    const errors = await boot(page);
    expect(sent).toHaveLength(0);
    const run = await switchOn(page);
    await call(page, 'settingsClose');
    // erste Sendung gleich beim Einschalten
    await expect.poll(() => sent.length, { timeout: 5_000 }).toBeGreaterThan(0);
    const first = sent[0];
    expect(first.method).toBe('POST');
    expect(first.type).toMatch(/^application\/json/);
    const res = first.body.resourceLogs[0].resource.attributes;
    expect(attr(res, 'service.name')).toBe('driftholm');
    expect(attr(res, 'truegames.run')).toBe(run);
    expect(String(attr(res, 'service.version'))).toMatch(/^1\.0\.0\+/);
    expect(attr(res, 'truegames.core.version')).toBe('0.14.2');
    expect(first.body.resourceLogs[0].scopeLogs[0].scope).toEqual({ name: 'truegames.diag', version: '1' });
    expect(events(first.body)).toEqual(expect.arrayContaining(['diag.start', 'render.backend', 'metric']));
    expect(await diagState(page)).toMatchObject({ active: true, remote: 'on' });
    // neue Einträge (auch viele, große) gehen mit dem nächsten Takt (≤ 10 s) in mehreren Sendungen
    const n0 = sent.length;
    await page.evaluate(() => {
      console.warn('Versandprobe https://example.org/a.js?geheim=1#x');
      for (let i = 0; i < 230; i++) console.warn(`V${i} ` + 'ab '.repeat(200));
    });
    await expect.poll(() => sent.slice(n0).reduce((a, r) => a + reqRecords(r).length, 0), { timeout: 15_000 }).toBeGreaterThanOrEqual(231);
    expect(sent.length - n0).toBeGreaterThanOrEqual(2);
    const bodies: string[] = [];
    for (const r of sent) {
      expect(new TextEncoder().encode(r.raw).length).toBeLessThanOrEqual(64 * 1024);
      expect(reqRecords(r).length).toBeGreaterThan(0);
      expect(reqRecords(r).length).toBeLessThanOrEqual(200);
      for (const rec of reqRecords(r)) bodies.push(JSON.stringify(rec));
    }
    expect(new Set(bodies).size).toBe(bodies.length); // nichts doppelt
    expect(sent.flatMap(reqRecords).some((r: S) => r.body.stringValue === 'Versandprobe https://example.org/a.js')).toBe(true);
    // Verlassen der Seite: neue Einträge sofort (fetch mit keepalive)
    const n1 = sent.length;
    await page.evaluate(() => { console.warn('Abschied'); window.dispatchEvent(new PageTransitionEvent('pagehide')); });
    await expect.poll(() => sent.length, { timeout: 3_000 }).toBe(n1 + 1);
    expect(reqRecords(sent[n1]).map((r: S) => r.body.stringValue)).toEqual(['Abschied']);
    // Beenden: keine Sendung mehr
    await page.click('#diag-band .db-stop');
    expect((await diagState(page)).active).toBe(false);
    const n2 = sent.length;
    await page.evaluate(() => { console.warn('nach dem Beenden'); window.dispatchEvent(new PageTransitionEvent('pagehide')); });
    await page.waitForTimeout(11_000);
    expect(sent.length).toBe(n2);
    log('D8 Sendungen / Einträge', [sent.length, bodies.length]);
    expect(errors).toEqual([]);
  });

  test('D9: Worker ohne Binding/TG_SALT (404 diag_disabled) → Versand aus, Datei geht weiter', async ({ page }) => {
    test.setTimeout(90_000);
    const sent = await mockDiagApi(page, 404);
    const errors = await boot(page);
    const run = await switchOn(page);
    await expect.poll(() => sent.length, { timeout: 5_000 }).toBe(1);
    await expect.poll(async () => (await diagState(page)).remote, { timeout: 3_000 }).toBe('off');
    await page.evaluate(() => { console.warn('nach 404'); window.dispatchEvent(new PageTransitionEvent('pagehide')); });
    await page.waitForTimeout(11_000);
    expect(sent).toHaveLength(1);
    await call(page, 'settingsClose');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#diag-band .db-save')]);
    expect(dl.suggestedFilename()).toBe(`truegames-diag-driftholm-${run}.json`);
    expect(events(JSON.parse(readFileSync((await dl.path())!, 'utf8')))).toContain('console.warn');
    // einzige Konsolenmeldung: der Browser meldet die 404-Antwort
    expect(errors.filter((e) => !/Failed to load resource.*404/.test(e))).toEqual([]);
  });
});

test.describe('Diagnose (Touch 844 × 390)', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  test('D7: Band im Touch-Modus: Pause oben rechts mit Knöpfen ≥ 40 px, im Spiel kleine Marke unten links ohne Knöpfe', async ({ page }) => {
    test.setTimeout(90_000);
    await mockDiagApi(page);
    const errors = await boot(page);
    await expect(page.locator('body')).toHaveClass(/touch-mode/);
    await call(page, 'settingsOpen', 'info');
    await page.tap(`${diagRow} .st-choice`);
    await page.waitForFunction(() => (window as any).__driftholm.diag().active, null, { timeout: 10_000 });
    await call(page, 'settingsClose');
    await expect(page.locator('body')).toHaveClass(/touch-mode/);
    // Pausebildschirm: volles Band oben rechts
    const b = (await page.locator('#diag-band').boundingBox())!;
    expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(844);
    expect(b.x + b.width).toBeGreaterThan(844 - 20);
    for (const btn of await page.locator('#diag-band button').all()) expect((await btn.boundingBox())!.height).toBeGreaterThanOrEqual(40);
    mkdirSync(SHOT_DIR, { recursive: true });
    await page.screenshot({ path: `${SHOT_DIR}/diag-band-touch-844x390.png` });
    // Spiel läuft: Marke „Diagnose“ unten links, tippdurchlässig (Playtest: Band oben rechts deckte ✕/„Benutzen“ ab)
    await page.tap('#start-go');
    await page.evaluate(() => (window as any).__driftholm.advance(2, 1 / 60));
    await expect(page.locator('#diag-band button').first()).toBeHidden();
    await expect(page.locator('#diag-band .db-mini')).toHaveText('Diagnose');
    const m = (await page.locator('#diag-band').boundingBox())!;
    expect(m.x).toBeLessThan(20);
    expect(m.y + m.height).toBeLessThanOrEqual(390);
    expect(m.y + m.height).toBeGreaterThan(390 - 10);
    expect(m.height).toBeLessThanOrEqual(20);
    expect(await page.locator('#diag-band').evaluate((e) => getComputedStyle(e).pointerEvents)).toBe('none');
    await page.screenshot({ path: `${SHOT_DIR}/diag-band-touch-844x390-spiel.png` });
    expect(errors).toEqual([]);
  });
});
