import { describe, expect, it } from 'vitest';
import { pointSegmentDistance, sphereOccludes } from '../../src/core/math';

describe('Baumkronen-Verdeckung (Fußkamera)', () => {
  const cam = { x: 0, y: 3, z: 5 }, fig = { x: 0, y: 1.5, z: 0 };
  it('Abstand Punkt–Strecke', () => {
    expect(pointSegmentDistance({ x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }, { x: 0, y: 0, z: 1 })).toBeCloseTo(1, 9);
    expect(pointSegmentDistance({ x: 0, y: 0, z: 3 }, { x: 0, y: 0, z: -1 }, { x: 0, y: 0, z: 1 })).toBeCloseTo(2, 9);
  });
  it('Krone auf der Sichtlinie verdeckt, daneben nicht; sehr nah an der Kamera verdeckt immer', () => {
    expect(sphereOccludes(cam, fig, { x: 0, y: 2.3, z: 2.5 }, 1, 0.35, 1.2)).toBe(true);
    expect(sphereOccludes(cam, fig, { x: 2.5, y: 2.3, z: 2.5 }, 1, 0.35, 1.2)).toBe(false);
    // hinter der Figur (Blick geht dorthin) → nicht ausblenden
    expect(sphereOccludes(cam, fig, { x: 0, y: 1.5, z: -3 }, 1, 0.35, 1.2)).toBe(false);
    // neben der Kamera, nicht auf der Linie, aber sehr nah → ausblenden
    expect(sphereOccludes(cam, fig, { x: 1.9, y: 3, z: 5.5 }, 1, 0.35, 1.2)).toBe(true);
  });
});
