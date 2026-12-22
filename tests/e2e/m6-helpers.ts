/**
 * Gemeinsame Hilfen der M6-Tests (m6.spec.ts, m6-touch.spec.ts): Einstellungen-Tafel über die Debug-API.
 */
import { expect, type Page } from '@playwright/test';
import { call, log, type S } from './m3-qa-helpers';

export type R = { x: number; y: number; w: number; h: number };
export const overlap = (a: R, b: R) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;
export const inside = (a: R, c: R) => a.x >= c.x - 0.5 && a.y >= c.y - 0.5 && a.x + a.w <= c.x + c.w + 0.5 && a.y + a.h <= c.y + c.h + 0.5;
export const TABS = ['sound', 'controls', 'camera', 'graphics', 'comfort', 'info'] as const;
/** harte Grenze (Spezifikation M6 Z6: ≥ 40 px, Ziel 44) */
export const MIN_TAP = 40;

/**
 * Z6 für einen Reiter: Reiter, Fußleiste und jede Zeile (nacheinander in den sichtbaren Bereich geholt) liegen im Bild,
 * Steuerelemente ≥ 40 × 40 px, keine Überlappung; aktiver Reiter sichtbar. Rückgabe: kleinstes Steuerelement (px).
 */
export async function checkTabLayout(page: Page, tab: string, label: string): Promise<number> {
  await call(page, 'settingsOpen', tab);
  await page.evaluate(() => (window as any).__driftholm.advance(2));
  const r0: S = await call(page, 'settingsRects');
  const view: R = { x: 0, y: 0, w: r0.viewport.w, h: r0.viewport.h };
  expect(r0.tab).toBe(tab);
  expect(inside(r0.panel, view), `${label} ${tab}: Tafel im Bild`).toBe(true);
  const active = r0.tabs.find((t: S) => t.active);
  expect(inside(active, view), `${label} ${tab}: aktiver Reiter im Bild`).toBe(true);
  expect(inside(active, r0.tabsClip), `${label} ${tab}: aktiver Reiter nicht abgeschnitten`).toBe(true);
  let min = Infinity;
  const fixed: R[] = [];
  for (const t of r0.tabs) {
    if (!inside(t, r0.tabsClip)) continue;
    fixed.push(t);
    min = Math.min(min, t.w, t.h);
  }
  for (const f of r0.foot) { expect(inside(f, view), `${label} ${tab}: Fußleiste im Bild`).toBe(true); fixed.push(f); min = Math.min(min, f.w, f.h); }
  for (let i = 0; i < fixed.length; i++) for (let j = i + 1; j < fixed.length; j++) {
    expect(overlap(fixed[i], fixed[j]), `${label} ${tab}: Reiter/Fußleiste überlappen ${JSON.stringify([fixed[i], fixed[j]])}`).toBe(false);
  }
  for (let i = 0; i < r0.rows.length; i++) {
    await call(page, 'settingsFocusRow', i);
    const r: S = await call(page, 'settingsRects');
    const row = r.rows[i];
    if (row.kind === 'text') { expect(row.row.w).toBeLessThanOrEqual(r.rowsClip.w + 0.5); continue; }
    expect(row.row.h, `${label} ${tab}/${row.id}: Zeilenhöhe`).toBeGreaterThanOrEqual(44);
    for (const c of row.controls) {
      expect(inside(c, r.rowsClip), `${label} ${tab}/${row.id}: ${c.kind} im Zeilenbereich ${JSON.stringify([c, r.rowsClip])}`).toBe(true);
      expect(inside(c, view), `${label} ${tab}/${row.id}: im Bild`).toBe(true);
      expect(c.w, `${label} ${tab}/${row.id}: ${c.kind} Breite`).toBeGreaterThanOrEqual(MIN_TAP);
      expect(c.h, `${label} ${tab}/${row.id}: ${c.kind} Höhe`).toBeGreaterThanOrEqual(MIN_TAP);
      min = Math.min(min, c.w, c.h);
      for (const f of fixed) expect(overlap(c, f), `${label} ${tab}/${row.id}: überlappt Reiter/Fußleiste`).toBe(false);
    }
    for (let a = 0; a < row.controls.length; a++) for (let b = a + 1; b < row.controls.length; b++) {
      expect(overlap(row.controls[a], row.controls[b]), `${label} ${tab}/${row.id}: Steuerelemente überlappen`).toBe(false);
    }
  }
  log(`Z6 ${label} ${tab}: kleinstes Steuerelement (px)`, Math.round(min));
  return min;
}

/** Wert vorher/nachher als JSON (Vergleich ohne Rundungsfragen) */
export const settingsJson = async (page: Page) => JSON.stringify((await page.evaluate(() => (window as any).__driftholm.state().settings)));
