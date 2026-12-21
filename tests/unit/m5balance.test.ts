import { describe, expect, it } from 'vitest';
import type { LegId } from '../../src/config/tuning';
import { runScenario, runTrip } from '../sim/harness';
import { M1 } from '../sim/m31scenarios';

/**
 * M5 Balance-Regressionen Etappe 1 (Spezifikation M5-reisen.md 13.2): V1 (Auszug), V2, V3. Vollständige Messung:
 * `npm run balance -- tests/sim/m5.test.ts`.
 */
const LEGS: LegId[] = ['A-B', 'A-C', 'B-C', 'B-D', 'C-D'];
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

describe('M5 Balance (Etappe 1)', { timeout: 60_000 }, () => {
  it('V1 (Auszug): Mission 1 bitgleich – die Reise ändert M1 nicht (Werte wie M3.1/M4)', async () => {
    const r = await Promise.all([1, 2, 3].map((s) => runScenario(M1(s))));
    expect(r.map((q) => [q.lostWave, q.heartDmg, q.kills, q.energyEnd])).toEqual([[5, 800, 47, 3], [5, 800, 43, 1], [5, 800, 47, 0]]);
  });
  it('V2: M1-Ende-Insel, Speicher 50 %, „Fahrt“ – Kosten ≤ 35 % der Einnahme, Ankunft ≤ 1,1 × nominal, Speicher nie leer', () => {
    for (const leg of LEGS) for (const seed of [1, 5, 10]) {
      const q = runTrip({ leg, seed, storedShare: 0.5 });
      expect(q.arrived).toBe(true);
      expect(q.drawn / q.income).toBeLessThanOrEqual(0.35);
      expect(q.time / q.nominal).toBeLessThanOrEqual(1.1);
      expect(q.minStored).toBeGreaterThan(0);
    }
  });
  it('V3: Speicher 0, nur Grundstrom – Ankunft ≤ 2,2 × nominal in 10/10 je Teilstück, nie unter Grundfahrt', () => {
    for (const leg of LEGS) for (const seed of SEEDS) {
      const q = runTrip({ leg, seed, storedShare: 0, noProducers: true, reverse: seed % 2 === 0 });
      expect(q.arrived).toBe(true);
      expect(q.time / q.nominal).toBeLessThanOrEqual(2.2);
      expect(q.minSpeed).toBeGreaterThanOrEqual(4 * 0.99);
    }
  });
});
