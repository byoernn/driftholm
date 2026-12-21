import { it } from 'vitest';
import { runTrip, type TripResult } from './harness';
import { TUNING, type LegId } from '../../src/config/tuning';

/**
 * M5 Messplan Etappe 1 (Spezifikation M5-reisen.md 13.2): V2, V3 – `npm run balance -- tests/sim/m5.test.ts`.
 * V1 (Regression M1/M2) = tests/sim/m31.test.ts und m4.test.ts unverändert (Ausgabe vorher/nachher verglichen).
 * Kein Abnahmetest – misst und protokolliert; Regressionen stehen in tests/unit/m5balance.test.ts.
 */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const SEEDS = (env.SEEDS ?? '1,2,3,4,5,6,7,8,9,10').split(',').map(Number);
const LEGS: LegId[] = ['A-B', 'A-C', 'B-C', 'B-D', 'C-D'];
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const f = (n: number, d = 0) => n.toFixed(d);

it('M5 V2/V3: Teilstücke bei „Fahrt“', () => {
  const rows: string[] = [];
  let v2ok = true, v3ok = true;
  for (const leg of LEGS) {
    const v2: TripResult[] = SEEDS.map((seed) => runTrip({ leg, seed, storedShare: 0.5 }));
    const v3: TripResult[] = SEEDS.map((seed) => runTrip({ leg, seed, storedShare: 0, noProducers: true }));
    const share = v2.map((r) => r.drawn / r.income);
    const ratio2 = v2.map((r) => r.time / r.nominal);
    const ratio3 = v3.map((r) => r.time / r.nominal);
    const ok2 = share.every((s) => s <= 0.35) && ratio2.every((x) => x <= 1.1) && v2.every((r) => r.minStored > 0 && r.arrived);
    const ok3 = ratio3.every((x) => x <= 2.2) && v3.every((r) => r.arrived);
    v2ok &&= ok2; v3ok &&= ok3;
    rows.push(`${leg} | ${TUNING.travel.legs.find((l) => l.id === leg)!.length} m | V2: Zeit ${f(mean(v2.map((r) => r.time)), 1)} s (× ${f(Math.max(...ratio2), 3)}), gezogen ${f(mean(v2.map((r) => r.drawn)), 1)} E, Einnahme ${f(mean(v2.map((r) => r.income)), 0)} E, Anteil max ${f(Math.max(...share) * 100, 1)} %, Speicher min ${f(Math.min(...v2.map((r) => r.minStored)), 0)} E ${ok2 ? '✓' : '✗'} | V3: Zeit ${f(mean(ratio3.map((x, i) => v3[i].time)), 1)} s (× ${f(Math.max(...ratio3), 2)} nominal), v min ${f(Math.min(...v3.map((r) => r.minSpeed)), 2)} m/s, Versorgung Ø ${f(mean(v3.map((r) => r.avgSupply)), 2)} ${ok3 ? '✓' : '✗'}`);
  }
  console.log(['[M5] Teilstück | Länge | V2 (M1-Ende-Insel, Speicher 50 %) | V3 (Speicher 0, nur Grundstrom)', ...rows, `[M5] V2 ${v2ok ? 'erfüllt' : 'VERFEHLT'} · V3 ${v3ok ? 'erfüllt' : 'VERFEHLT'}`].join('\n'));
});
