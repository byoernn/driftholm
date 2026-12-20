import { describe, it, expect } from 'vitest';
import { clamp, lerp, damp, approach, angleDelta, easeInOutCubic, jumpVelocity, rng, makeNoise2D, fbm, DEG } from '../../src/core/math';

describe('core/math', () => {
  it('DEG', () => expect(180 * DEG).toBeCloseTo(Math.PI, 12));

  it('clamp', () => {
    expect(clamp(5, 0, 1)).toBe(1);
    expect(clamp(-5, 0, 1)).toBe(0);
    expect(clamp(0.3, 0, 1)).toBe(0.3);
  });

  it('lerp', () => {
    expect(lerp(2, 4, 0)).toBe(2);
    expect(lerp(2, 4, 1)).toBe(4);
    expect(lerp(2, 4, 0.5)).toBe(3);
  });

  it('damp ist bildratenunabhängig', () => {
    expect(damp(10, 0)).toBe(0);
    // zwei halbe Schritte == ein ganzer Schritt
    const full = damp(8, 1 / 30);
    const half = damp(8, 1 / 60);
    expect(1 - (1 - half) * (1 - half)).toBeCloseTo(full, 12);
    expect(damp(8, 100)).toBeCloseTo(1, 9);
  });

  it('approach überschreitet nie das Ziel', () => {
    expect(approach(0, 10, 3)).toBe(3);
    expect(approach(9, 10, 3)).toBe(10);
    expect(approach(0, -10, 3)).toBe(-3);
    expect(approach(5, 5, 1)).toBe(5);
  });

  it('angleDelta liefert kürzesten Weg in (-PI, PI]', () => {
    expect(angleDelta(0, Math.PI / 2)).toBeCloseTo(Math.PI / 2);
    expect(angleDelta(170 * DEG, -170 * DEG)).toBeCloseTo(20 * DEG);
    expect(angleDelta(-170 * DEG, 170 * DEG)).toBeCloseTo(-20 * DEG);
    expect(angleDelta(0, 4 * Math.PI + 0.1)).toBeCloseTo(0.1);
    for (let i = 0; i < 200; i++) {
      const a = (Math.random() - 0.5) * 40, b = (Math.random() - 0.5) * 40;
      const d = angleDelta(a, b);
      expect(d).toBeGreaterThan(-Math.PI - 1e-9);
      expect(d).toBeLessThanOrEqual(Math.PI + 1e-9);
      expect(Math.cos(a + d)).toBeCloseTo(Math.cos(b), 9);
      expect(Math.sin(a + d)).toBeCloseTo(Math.sin(b), 9);
    }
  });

  it('easeInOutCubic: Randwerte, Mitte, monoton, geklemmt', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5);
    expect(easeInOutCubic(-1)).toBe(0);
    expect(easeInOutCubic(2)).toBe(1);
    let prev = 0;
    for (let t = 0; t <= 1.0001; t += 0.01) { const v = easeInOutCubic(t); expect(v).toBeGreaterThanOrEqual(prev - 1e-12); prev = v; }
  });

  it('jumpVelocity ergibt die gewünschte Höhe (analytisch)', () => {
    const v = jumpVelocity(1.6, -24);
    expect(v * v / (2 * 24)).toBeCloseTo(1.6, 10);
    expect(jumpVelocity(1.6, 24)).toBe(v);
  });

  it('rng ist deterministisch und in [0,1)', () => {
    const a = rng(42), b = rng(42), c = rng(43);
    const sa = Array.from({ length: 50 }, a), sb = Array.from({ length: 50 }, b), sc = Array.from({ length: 50 }, c);
    expect(sa).toEqual(sb);
    expect(sa).not.toEqual(sc);
    for (const v of sa) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1); }
  });

  it('makeNoise2D / fbm: Werte in [0,1], deterministisch, stetig', () => {
    const n = makeNoise2D(3), n2 = makeNoise2D(3);
    for (let i = 0; i < 500; i++) {
      const x = (i * 0.37) % 50 - 25, y = (i * 0.73) % 50 - 25;
      const v = n(x, y);
      expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1);
      expect(n2(x, y)).toBe(v);
      expect(Math.abs(n(x + 1e-4, y) - v)).toBeLessThan(1e-2);
      const f = fbm(n, x, y);
      expect(f).toBeGreaterThanOrEqual(0); expect(f).toBeLessThanOrEqual(1);
    }
  });
});
