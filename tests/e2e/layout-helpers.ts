/**
 * Robuste Layout-Vergleiche für E2E (CI-Runner rendern Schrift und CSS-Übergänge anders/langsamer als lokal).
 * Gürtel-Rechtecke werden in Echtzeit von CSS bewegt (Auswahl hebt 4 px an, Aufnahme-Puls skaliert 0,6 s) –
 * deshalb erst auf das Ende der Gürtel-Animationen warten und dann mit wenigen px Toleranz vergleichen.
 */
import { expect, type Page } from '@playwright/test';

/** Toleranz für Layout-Vergleiche in CSS-px (Auswahl-Anhebung 4 px + Rundung) */
export const LAYOUT_TOL = 6;

type R = { x: number; y: number; w: number; h: number };
type Belt = { rects?: R[] } & Record<string, unknown>;

/** Wartet, bis keine CSS-Animation/-Transition im Gürtel mehr läuft (höchstens timeout ms). */
export async function settleBelt(page: Page, timeout = 5_000) {
  await page.waitForFunction(() => {
    const b = document.getElementById('belt');
    return !b || b.getAnimations({ subtree: true }).every((a) => a.playState !== 'running' && !a.pending);
  }, null, { timeout }).catch(() => { /* Toleranzvergleich fängt den Rest ab */ });
}

/** Gürtelzustand ohne Pixel-Rechtecke (Logik exakt vergleichbar) */
export const beltLogic = (belt: Belt) => { const { rects: _r, ...rest } = belt; return rest; };

/** Zwei Rechteck-Listen (Objekte {x,y,w,h} oder Tupel [x,y,w,h]) gleich bis auf tol px */
export function expectRectsNear(got: (R | number[])[], want: (R | number[])[], tol = LAYOUT_TOL, msg = 'Rechtecke') {
  const t = (r: R | number[]) => (Array.isArray(r) ? r : [r.x, r.y, r.w, r.h]);
  expect(got.length, `${msg}: Anzahl`).toBe(want.length);
  got.forEach((g, i) => {
    const a = t(g), b = t(want[i]);
    for (let k = 0; k < 4; k++) expect(Math.abs(a[k] - b[k]), `${msg}[${i}][${'xywh'[k]}] ${a[k]} vs ${b[k]}`).toBeLessThanOrEqual(tol);
  });
}

/** Gürtel nach Neuladen/Checkpoint: Logik exakt, Rechtecke bis auf wenige px */
export function expectBeltSame(got: Belt, want: Belt, tol = LAYOUT_TOL) {
  expect(beltLogic(got)).toEqual(beltLogic(want));
  expectRectsNear(got.rects ?? [], want.rects ?? [], tol, 'belt.rects');
}
