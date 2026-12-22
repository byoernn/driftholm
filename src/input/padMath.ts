import { TUNING } from '../config/tuning';

/**
 * M6 13 (Stufe 2): Stick-Rechnung, DOM-frei. Radiale Totzone statt je Achse (keine „Ecken“), Kurven für den Blick-Stick,
 * Feinzone im Turm. Schreibt in `out` (keine Allokation je Bild).
 */
export interface Vec2 { x: number; y: number }

/**
 * Radiale Totzone: Auslenkung m = |(x, y)|; unter inner → 0, ab outer → 1, dazwischen linear neu skaliert; Richtung bleibt.
 * Für Auslenkungen über 1 (nur bei nachgebildeten Pads mit quadratischem Bereich) wird nicht weiter verkleinert – die Achsen
 * werden danach ohnehin je Verwendung auf −1..1 begrenzt (so verhalten sich M1–M5-Tests mit (1, −1) wie bisher).
 */
export function radialDeadzone(x: number, y: number, inner: number, outer: number, out: Vec2): Vec2 {
  const m = Math.hypot(x, y);
  if (m <= inner || m === 0) { out.x = 0; out.y = 0; return out; }
  const r = Math.min(1, (m - inner) / Math.max(1e-6, outer - inner));
  const k = r / Math.min(m, 1);
  out.x = x * k; out.y = y * k;
  return out;
}

/** Kurve auf die Auslenkung (0..1): m^exp */
export const curve = (m: number, exp: number) => (m <= 0 ? 0 : Math.pow(Math.min(1, m), exp));

/**
 * Turm-Feinzone: unter below → Kurve × mul (präzises Nachführen); darüber stetig zurück zur vollen Kurve bei 1
 * (kein Sprung an der Grenze: f(below) = c(below)·mul, f(1) = 1, monoton steigend).
 */
export function turretFine(m: number, exp: number, below: number = TUNING.pad.turretFine.below, mul: number = TUNING.pad.turretFine.mul): number {
  const c = curve(m, exp);
  if (m < below) return c * mul;
  const cb = curve(below, exp);
  return c - cb * (1 - mul) * (1 - Math.min(1, m)) / (1 - below);
}

/** Blick-Stick: Totzone (bereits angewandt) → Kurve auf die Länge, Richtung bleibt. turret → Feinzone. */
export function shapeLook(v: Vec2, exp: number, turret: boolean): Vec2 {
  const m = Math.hypot(v.x, v.y);
  if (m === 0) return v;
  const mm = Math.min(1, m);
  const t = turret ? turretFine(mm, exp) : curve(mm, exp);
  const k = t / m;
  v.x *= k; v.y *= k;
  return v;
}
