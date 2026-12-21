import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { runScenario, type Scenario } from '../sim/harness';
import { M1, M5 } from '../sim/m31scenarios';
import { S2, S3, S6 } from '../sim/m4scenarios';

/**
 * M4 Balance-Regressionen (Spezifikation M4-ausbau.md 11.2/11.3): kopfloses Harness mit denselben Modulen wie das Spiel
 * (Automatik, Hagelturm, Mission, Werkbank). Vollständige Messung: `npm run balance -- tests/sim/m4.test.ts`.
 */
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const runAll = (f: (seed: number) => Scenario, seeds = SEEDS) => Promise.all(seeds.map((s) => runScenario(f(s))));
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

describe('M4 Balance', { timeout: 60_000 }, () => {
  it('S1 (Auszug): M1/M5 aus M3.1 bitgleich – Belohnungen wirken nur über Kniffe', async () => {
    const S = [1, 2, 3, 4, 5, 6, 7, 8];
    const a = await runAll(M1, S), b = await runAll(M5, S);
    expect(a.map((q) => [q.lostWave, q.heartDmg, q.kills, q.energyEnd])).toEqual([[5, 800, 47, 3], [5, 800, 43, 1], [5, 800, 47, 0], [5, 800, 47, 0], [5, 800, 46, 4], [5, 800, 46, 1], [5, 800, 46, 1], [5, 800, 46, 1]]);
    expect(b.map((q) => [q.phase, q.heartEnd, q.kills, q.energyEnd])).toEqual([['won', 592, 52, 14], ['won', 466, 52, 15], ['won', 549, 52, 14], ['won', 536, 52, 13], ['won', 583, 52, 13], ['won', 527, 52, 21], ['won', 452, 52, 19], ['won', 578, 52, 14]]);
  });
  it('S2: Mission 2 passiv (nur Start-Türme, keine Reparatur) fällt spätestens in Welle 3 in ≥ 8/10', async () => {
    const r = await runAll(S2);
    expect(r.filter((q) => q.lostWave > 0 && q.lostWave <= 3).length).toBeGreaterThanOrEqual(8);
  });
  it('S3: Mission 2 aktiv (Standard-Insel, Werkbank-Bot) – gewonnen 10/10, Herz Ø ≥ 40 %, Abwehr-Drossel Ø ≤ 20 s je Welle, Kniffe ausgebaut', async () => {
    const r = await runAll(S3);
    for (const q of r) expect(q.phase).toBe('won');
    expect(mean(r.map((q) => q.heartEnd))).toBeGreaterThanOrEqual(0.4 * TUNING.heart.hp);
    for (let w = 0; w < 6; w++) expect(mean(r.map((q) => q.waveStats[w].throttle.defense))).toBeLessThanOrEqual(20);
    // S10 mit: jeder vor der letzten Ruhe gelernte Kniff ist spätestens in der übernächsten Ruhe fertig
    for (const q of r) for (const k of q.kniffLog) if (k.learnCalm < 6) { expect(k.doneCalm).toBeGreaterThanOrEqual(0); expect(k.doneCalm).toBeLessThanOrEqual(k.learnCalm + 1); }
    expect(r.every((q) => q.heartRepairDeferred === 0)).toBe(true);
  });
  it('S6: Hagelturm fängt Bomben ab (M1 Welle 3, Türme aus) und senkt den Herzschaden deutlich', async () => {
    const per = TUNING.enemies.bomber.bombsPerPass;
    const seeds = [1, 2, 3, 4, 5];
    const without = await runAll((s) => S6(s, null), seeds);
    for (const sock of [2, 7] as const) {
      const a = await runAll((s) => S6(s, sock), seeds);
      const perPass = mean(a.map((q) => q.hail.bombsDowned)) / mean(a.map((q) => q.bombsDropped / per));
      expect(perPass).toBeGreaterThanOrEqual(0.6);
      expect(perPass).toBeLessThanOrEqual(1.8);
      expect(mean(a.map((q) => q.heartDmg))).toBeLessThanOrEqual(0.75 * mean(without.map((q) => q.heartDmg)));
    }
  });
});
