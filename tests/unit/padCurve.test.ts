/** M6 13 (Stufe 2): radiale Totzone (R3), Kurven, Turm-Feinzone, Trigger-Schwelle (R5) */
import { describe, it, expect } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { curve, radialDeadzone, shapeLook, turretFine } from '../../src/input/padMath';

const P = TUNING.pad;
const dz = (x: number, y: number, inner = 0.15) => radialDeadzone(x, y, inner, P.deadOuter, { x: 0, y: 0 });

describe('radiale Totzone (R3)', () => {
  it('(0,1; 0,1) ⇒ 0; (0,96; 0) ⇒ 1; Diagonale (0,7; 0,7) ⇒ Länge ≥ 0,99', () => {
    expect(dz(0.1, 0.1)).toEqual({ x: 0, y: 0 });
    const a = dz(0.96, 0);
    expect(a.x).toBeCloseTo(1, 6); expect(a.y).toBe(0);
    const d = dz(0.7, 0.7);
    expect(Math.hypot(d.x, d.y)).toBeGreaterThanOrEqual(0.99);
    expect(d.x).toBeCloseTo(d.y, 9);
  });
  it('stetig ab der Totzone, Richtung bleibt, nachgebildete Ecke (1, −1) bleibt (1, −1)', () => {
    const j = dz(0.16, 0);
    expect(j.x).toBeGreaterThan(0); expect(j.x).toBeLessThan(0.02);
    const c = dz(1, -1);
    expect(c.x).toBeCloseTo(1, 9); expect(c.y).toBeCloseTo(-1, 9);
    const t = dz(0.3, 0.4);
    expect(t.y / t.x).toBeCloseTo(4 / 3, 9);
  });
  it('Totzone aus den Einstellungen (5–30 %)', () => {
    expect(dz(0.2, 0, 0.25)).toEqual({ x: 0, y: 0 });
    expect(dz(0.2, 0, 0.05).x).toBeGreaterThan(0);
  });
});

describe('Kurven und Turm-Feinzone', () => {
  it('Linear = 1:1, Standard/Fein weicher in der Mitte, Endwert 1', () => {
    expect(curve(0.5, P.curves.linear)).toBeCloseTo(0.5, 9);
    expect(curve(0.5, P.curves.standard)).toBeLessThan(0.5);
    expect(curve(0.5, P.curves.fine)).toBeLessThan(curve(0.5, P.curves.standard));
    for (const e of Object.values(P.curves)) expect(curve(1, e)).toBe(1);
  });
  it('Feinzone: unter der Grenze × mul, stetig an der Grenze, monoton, f(1) = 1', () => {
    const e = P.curves.standard, b = P.turretFine.below;
    expect(turretFine(0.2, e)).toBeCloseTo(curve(0.2, e) * P.turretFine.mul, 9);
    expect(turretFine(b - 1e-9, e)).toBeCloseTo(turretFine(b, e), 6);
    expect(turretFine(1, e)).toBeCloseTo(1, 9);
    let prev = 0;
    for (let m = 0; m <= 1.0001; m += 0.01) { const v = turretFine(m, e); expect(v).toBeGreaterThanOrEqual(prev - 1e-12); prev = v; }
  });
  it('shapeLook formt die Länge, nicht die Richtung', () => {
    const v = shapeLook({ x: 0.3, y: 0.4 }, P.curves.standard, false);
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(curve(0.5, P.curves.standard), 9);
    expect(v.y / v.x).toBeCloseTo(4 / 3, 9);
  });
});

describe('Trigger (R5)', () => {
  it('Schwelle 0,3 für LT/RT', () => {
    expect(P.trigger).toBe(0.3);
    expect(0.25 >= P.trigger).toBe(false);
    expect(0.35 >= P.trigger).toBe(true);
    expect([...P.triggerButtons]).toEqual([6, 7]);
  });
});
