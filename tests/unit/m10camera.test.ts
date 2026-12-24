/** M10 Maßstab & Tempo: Hochformat-FOV und Kameraabstand (docs/specs/M10-massstab-tempo.md 3.2, A3). */
import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { footDistance, portraitFov } from '../../src/camera/cameraRig';

const C = TUNING.camera, P = C.portrait;
const hfov = (v: number, a: number) => (2 * Math.atan(Math.tan((v * Math.PI) / 360) * a) * 180) / Math.PI;

describe('M10 Kamera', () => {
  it('Querformat: FOV unverändert (Desktop, Pixel 7 quer)', () => {
    expect(portraitFov(C.fovFoot, 1280 / 720)).toBe(C.fovFoot);
    expect(portraitFov(C.fovFoot, 915 / 412)).toBe(C.fovFoot);
    expect(portraitFov(C.fovFoot, 1)).toBe(C.fovFoot);
    expect(footDistance(16 / 9)).toBe(C.distance);
  });
  it('Pixel 7 hoch: vertikal ≤ maxVFov, waagrecht ≥ 44° (A3)', () => {
    const a = 412 / 915, v = portraitFov(C.fovFoot, a);
    expect(v).toBeLessThanOrEqual(P.maxVFovDeg + 1e-9);
    expect(v).toBeGreaterThan(C.fovFoot);
    expect(hfov(v, a)).toBeGreaterThanOrEqual(44);
    expect(footDistance(a)).toBeCloseTo(C.distance * P.distanceMul, 9);
  });
  it('leicht hochkant: genau minHFov waagrecht; nie unter der Basis (FOV-Regler, Gleiter)', () => {
    const a = 0.6, v = portraitFov(C.fovFoot, a);
    expect(hfov(v, a)).toBeCloseTo(P.minHFovDeg, 6);
    expect(portraitFov(80, 0.95)).toBe(80);
    expect(portraitFov(TUNING.glider.fov, 0.45)).toBeGreaterThanOrEqual(TUNING.glider.fov);
    expect(portraitFov(C.fovFoot, 0)).toBe(C.fovFoot);
  });
});
