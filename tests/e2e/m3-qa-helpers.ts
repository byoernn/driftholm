/**
 * Gemeinsame Hilfen der QA-Tests M3 (m3-qa.spec.ts, m3-qa-touch.spec.ts).
 * Alles über die Debug-API `window.__driftholm`, Zeit deterministisch per advance(frames, dt).
 * boot() sammelt Seitenfehler UND Konsolenfehler (console.error) – jeder QA-Test prüft am Ende `errors` = [].
 */
import { expect, type Page } from '@playwright/test';

export const DT = 1 / 60;
export const SHOTS = 'tests/e2e/screenshots';
/* eslint-disable @typescript-eslint/no-explicit-any */
export type S = any;

export async function boot(page: Page, query = '?test&webgl', opts: { seed?: number; warm?: number } = {}) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console.error: ' + m.text()); });
  await page.goto('/' + query);
  await page.waitForFunction(() => !!(window as any).__driftholm, null, { timeout: 60_000 });
  await page.evaluate(([seed, warm]) => {
    const d = (window as any).__driftholm; d.stopLoop(); d.advance(warm, 1 / 60); d.setSeed(seed);
  }, [opts.seed ?? 1, opts.warm ?? 60] as const);
  return errors;
}
/** Seite neu laden (gleiche Fehlerliste weiterführen) */
export async function reload(page: Page, query: string) {
  await page.goto('/' + query);
  await page.waitForFunction(() => !!(window as any).__driftholm, null, { timeout: 60_000 });
  await page.evaluate(() => { const d = (window as any).__driftholm; d.stopLoop(); d.advance(2, 1 / 60); });
}
export const st = (page: Page): Promise<S> => page.evaluate(() => (window as any).__driftholm.state());
export const adv = (page: Page, n: number, dt = DT) => page.evaluate(([n, dt]) => (window as any).__driftholm.advance(n, dt), [n, dt] as const);
export const advQ = (page: Page, n: number, dt = DT) => page.evaluate(([n, dt]) => (window as any).__driftholm.advanceQuiet(n, dt), [n, dt] as const);
export const press = (page: Page, code: string) => page.evaluate((c) => (window as any).__driftholm.press(c), code);
export const release = (page: Page, code: string) => page.evaluate((c) => (window as any).__driftholm.release(c), code);
export const tap = async (page: Page, code: string) => { await press(page, code); await adv(page, 1); await release(page, code); await adv(page, 1); };
export const call = <T = any>(page: Page, fn: string, ...args: unknown[]): Promise<T> =>
  page.evaluate(([fn, args]) => (window as any).__driftholm[fn as string](...(args as unknown[])), [fn, args] as const);
/** Frames vorrücken, bis cond(s) wahr ist (höchstens max Frames, ohne Zeichnen); gibt die Zahl der Frames zurück (−1 = nie). */
export async function advUntil(page: Page, cond: string, max: number, chunk = 1, dt = DT): Promise<number> {
  return page.evaluate(([cond, max, chunk, dt]) => {
    const d = (window as any).__driftholm;
    const f = new Function('s', `return (${cond});`) as (s: unknown) => boolean;
    for (let i = 0; i < (max as number); i += chunk as number) {
      if (f(d.state())) return i;
      d.advanceQuiet(chunk, dt);
    }
    return f(d.state()) ? max : -1;
  }, [cond, max, chunk, dt] as const);
}
export const log = (name: string, v: unknown) => console.log(`[QA] ${name}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);

/** Laufende Welle per killAllEnemies abschließen (auch zeitversetzte Gruppen). */
export async function finishWave(page: Page) {
  for (let i = 0; i < 30 && (await st(page)).mission.phase === 'attack'; i++) {
    await call(page, 'killAllEnemies');
    await adv(page, 2);
    if ((await st(page)).mission.phase !== 'attack') break;
    await advQ(page, 5 * 60);
  }
}
/** Figur vor einen Turm stellen (3,2 m innen) */
export async function nearSocket(page: Page, id: number) {
  const so = (await call(page, 'sockets'))[id];
  const l = Math.hypot(so.x, so.z);
  await call(page, 'teleport', so.x - (so.x / l) * 3.2, so.y + 3, so.z - (so.z / l) * 3.2);
  await adv(page, 90);
}
export async function enterTurret(page: Page, id: number) {
  await nearSocket(page, id);
  await tap(page, 'KeyE');
  await adv(page, 30);
  expect((await st(page)).mode).toBe('turret');
}
/** Gleiter besteigen und Startlauf abwarten */
export async function launch(page: Page) {
  expect(await call(page, 'gliderBoard')).toBe(true);
  const n = await advUntil(page, "s.glider.state === 'flying'", 400);
  expect(n).toBeGreaterThan(0);
}
export const sockKey = async (page: Page) => (await call(page, 'sockets')).map((q: S) => `${q.state}:${q.type}:${q.variant}`);

/** Nachgebildetes Gamepad (Standard-Mapping) */
export async function fakePad(page: Page) {
  await page.addInitScript(() => {
    const pad = {
      id: 'QA-Testpad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
    };
    (window as any).__pad = pad;
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad], configurable: true });
  });
}
export const padSet = (page: Page, o: { axes?: number[]; buttons?: Record<number, boolean> }) => page.evaluate((o) => {
  const p = (window as any).__pad;
  p.axes = o.axes ?? [0, 0, 0, 0];
  for (let i = 0; i < p.buttons.length; i++) { const on = !!o.buttons?.[i]; p.buttons[i] = { pressed: on, touched: on, value: on ? 1 : 0 }; }
}, o);
export async function padTap(page: Page, btn: number) {
  await padSet(page, { buttons: { [btn]: true } });
  await adv(page, 1);
  await padSet(page, {});
  await adv(page, 1);
}

export type Rect = { x: number; y: number; width: number; height: number; name: string };
export const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5;
/** Sichtbare Rechtecke aller Elemente zu den Selektoren (Name = Selektor + Klasse) */
export async function visibleRects(page: Page, sels: string[]): Promise<Rect[]> {
  return page.evaluate((sels) => {
    const out: { x: number; y: number; width: number; height: number; name: string }[] = [];
    for (const sel of sels) {
      document.querySelectorAll(sel).forEach((el) => {
        const h = el as HTMLElement;
        const cs = getComputedStyle(h);
        if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return;
        // auch Vorfahren prüfen
        for (let p: HTMLElement | null = h; p; p = p.parentElement) {
          const c = getComputedStyle(p);
          if (c.display === 'none' || c.visibility === 'hidden' || Number(c.opacity) < 0.05) return;
        }
        const b = h.getBoundingClientRect();
        if (b.width < 1 || b.height < 1) return;
        const name = (h.id ? '#' + h.id : sel) + (h.className && typeof h.className === 'string' ? '.' + h.className.split(' ').join('.') : '') + (h.textContent ? `「${h.textContent.trim().slice(0, 14)}」` : '');
        out.push({ x: b.x, y: b.y, width: b.width, height: b.height, name });
      });
    }
    return out;
  }, sels);
}

/** M5 Etappe 3 (m5-m3*.spec.ts): Mission 1 und 2 gewonnen, Insel liegt an der Sturmkante (D), freies Spiel, Speicher voll */
export async function m2Won(page: Page) {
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
  await call(page, 'startWave', 6, { skipWarning: true });
  await adv(page, 2);
  await finishWave(page);
  await advQ(page, 60 * 8);
  expect((await st(page)).mission.phase).toBe('won');
  expect(await call(page, 'victoryChoice', 'continue')).toBe(true);
  await call(page, 'teleport', 0, 4, 5);
  await adv(page, 30);
  await call(page, 'setEnergy', (await st(page)).energy.capacity);
}
