import { TUNING } from '../config/tuning';
import { DEG } from '../core/math';

/**
 * Reichweite zu einem Sockel (wie M1-Turm): horizontal ≤ interactBaseRadius + interactRange (Mitte–Mitte),
 * vertikal |Füße − Sockelunterkante| ≤ interactMaxHeight. Gibt den Abstand zum Bezugsradius zurück oder −1.
 */
export function socketReach(feetX: number, feetY: number, feetZ: number, sx: number, sy: number, sz: number): number {
  const B = TUNING.build;
  const d = Math.max(0, Math.hypot(feetX - sx, feetZ - sz) - B.interactBaseRadius);
  if (d > B.interactRange) return -1;
  if (Math.abs(feetY - sy) > B.interactMaxHeight) return -1;
  return d;
}

/**
 * Schiebt einen Punkt radial aus einem Kreis (Gebäude-Collider) heraus: Ergebnis liegt bei
 * r + extra vom Mittelpunkt. Liegt der Punkt außerhalb, bleibt er unverändert (null).
 */
export function pushOut(px: number, pz: number, cx: number, cz: number, r: number, extra: number): { x: number; z: number } | null {
  const dx = px - cx, dz = pz - cz;
  const d = Math.hypot(dx, dz);
  if (d >= r) return null;
  // genau in der Mitte: Richtung zur Inselmitte hin (dort ist Boden)
  let ux = d > 1e-6 ? dx / d : -cx, uz = d > 1e-6 ? dz / d : -cz;
  const ul = Math.hypot(ux, uz) || 1;
  ux /= ul; uz /= ul;
  return { x: cx + ux * (r + extra), z: cz + uz * (r + extra) };
}

/**
 * Mittelpunkt der Nachbarinsel: in Richtung angleDeg (atan2(z, x)) von der Heimatmitte so weit,
 * dass der Kante-zu-Kante-Abstand entlang der Verbindungslinie genau `gap` beträgt.
 * homeEdge/nbEdge: Randradius der Insel als Funktion des Winkels (lokal).
 */
export function neighborPlacement(homeEdge: (a: number) => number, nbEdge: (a: number) => number, angleDeg: number, gap: number) {
  const a = angleDeg * DEG;
  const e1 = homeEdge(a);
  const e2 = nbEdge(a + Math.PI);
  const dist = e1 + gap + e2;
  return { x: Math.cos(a) * dist, z: Math.sin(a) * dist, dist, homeEdge: e1, nbEdge: e2 };
}

/** Gemessener Kante-zu-Kante-Abstand entlang der Verbindungslinie zweier Inseln. */
export function edgeGap(cx: number, cz: number, homeEdge: (a: number) => number, nbEdge: (a: number) => number): number {
  const a = Math.atan2(cz, cx);
  return Math.hypot(cx, cz) - homeEdge(a) - nbEdge(a + Math.PI);
}

/** Relikt aufsammelbar? Horizontal ≤ pickupRadius, vertikal ≤ pickupHeight (Spielermitte ↔ Relikt). */
export function canPickup(px: number, py: number, pz: number, rx: number, ry: number, rz: number): boolean {
  const R = TUNING.relics;
  return Math.hypot(px - rx, pz - rz) <= R.pickupRadius && Math.abs(py - ry) <= R.pickupHeight;
}

/** Mindestabstand Figur ↔ Sockelmitte, unter dem ein Sockel blockiert ist (Spezifikation 5.3: 1,6 + 0,35 + 0,2 = 2,15 m). */
export function socketBlockDistance(): number {
  return TUNING.build.socketRadius + TUNING.player.radius + TUNING.build.view.playerBlockMargin;
}

/** Steht die Figur (horizontal) so nah an der Sockelmitte, dass nicht gebaut werden darf? */
export function socketBlocked(px: number, pz: number, sx: number, sz: number): boolean {
  return Math.hypot(px - sx, pz - sz) < socketBlockDistance();
}

/** Ist die Figur horizontal innerhalb des Heimatinsel-Rands + islandMargin? edge(a) = Randradius bei Winkel a. */
export function onHomeIsland(px: number, pz: number, edge: (a: number) => number): boolean {
  return Math.hypot(px, pz) <= edge(Math.atan2(pz, px)) + TUNING.build.view.islandMargin;
}
