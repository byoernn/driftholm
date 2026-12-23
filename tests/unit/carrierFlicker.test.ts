import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { callFlicker } from '../../src/world/carrierView';

/** Review M7 (9): Blitzruf-Flackern weich und mit „Blitze dämpfen“ deutlich ruhiger */
describe('Blitzruf-Flackern', () => {
  const G = TUNING.enemies.carrier.callGlow, dt = 1 / 120;
  const sample = (dim: boolean) => {
    let lo = Infinity, hi = -Infinity, maxStep = 0, prev = callFlicker(G, 0, dim), flips = 0, prevD = 0;
    for (let t = dt; t < G; t += dt) {
      const k = callFlicker(G - t, t, dim);
      expect(k).toBeGreaterThanOrEqual(0);
      expect(k).toBeLessThanOrEqual(1);
      if (t > 0.4 && t < G - 0.4) { lo = Math.min(lo, k); hi = Math.max(hi, k); }
      maxStep = Math.max(maxStep, Math.abs(k - prev));
      const d = Math.sign(k - prev);
      if (d !== 0 && prevD !== 0 && d !== prevD) flips++;
      if (d !== 0) prevD = d;
      prev = k;
    }
    return { amp: hi - lo, peak: hi, maxStep, flips };
  };
  it('weich: kein Sprung zwischen zwei Bildern (120 Hz), Ein- und Ausblenden', () => {
    const n = sample(false);
    expect(n.maxStep).toBeLessThan(0.2);
    expect(callFlicker(G, 0, false)).toBe(0);
    expect(callFlicker(0, 1, false)).toBe(0);
  });
  it('„Blitze dämpfen“: Frequenz und Hub deutlich kleiner', () => {
    const n = sample(false), d = sample(true);
    expect(d.amp).toBeLessThan(n.amp * 0.5);
    expect(d.peak).toBeLessThan(n.peak);
    expect(d.flips).toBeLessThan(n.flips / 2);
    expect(d.maxStep).toBeLessThan(n.maxStep);
  });
});
