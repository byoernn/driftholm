import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { runScenario } from '../sim/harness';
import { M6, M6_ISLAND, M6_VENT } from '../sim/m7scenarios';

/**
 * M9 Balance-Regressionen (docs/specs/M9-glutriff.md 17.2, Stufe 2): V6 (Auszug, Seeds 1–3) – Mission 6 auf der M6-Insel + Schlot;
 * V7 (Auszug) – ohne Schlot deutlich weniger Herz.
 * Volle Messung (V4, V6, V7, V18): `npm run balance -- tests/sim/m9m6.test.ts`; Fallzeit in der Glocke (A9): tests/unit/vent.test.ts.
 */
describe('M9 Balance (Stufe 2)', { timeout: 180_000 }, () => {
  it('V6 (Auszug): M6-Insel + Schlot gewinnt, Herz 45–75 % (Ø), Dauer 8–12 min', async () => {
    const rs = await Promise.all([1, 2, 3].map((s) => runScenario(M6(s, M6_VENT))));
    for (const r of rs) {
      expect(r.m6!.won).toBe(true);
      expect(r.m6!.time).toBeGreaterThanOrEqual(8 * 60);
      expect(r.m6!.time).toBeLessThanOrEqual(12 * 60);
      expect(r.m6!.slowMax).toBeLessThanOrEqual(0.15);
    }
    const heart = rs.reduce((a, r) => a + r.heartEnd / TUNING.heart.hp, 0) / rs.length;
    expect(heart).toBeGreaterThanOrEqual(0.45);
    expect(heart).toBeLessThanOrEqual(0.75);
  });

  it('V7 (Auszug): ohne Schlot deutlich schwerer – Herz Ø mindestens 30 Pp unter „mit Schlot“', async () => {
    const seeds = [1, 2, 3];
    const a = await Promise.all(seeds.map((s) => runScenario(M6(s, M6_VENT))));
    const b = await Promise.all(seeds.map((s) => runScenario(M6(s, M6_ISLAND))));
    const h = (rs: typeof a) => rs.reduce((x, r) => x + (r.m6!.won ? r.heartEnd / TUNING.heart.hp : 0), 0) / rs.length;
    expect(h(a) - h(b)).toBeGreaterThanOrEqual(0.3);
  });
});
