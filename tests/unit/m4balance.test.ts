import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { runScenario, type Scenario } from '../sim/harness';
import { M1, M5 } from '../sim/m31scenarios';
import { S2, S3, S3_ABWEHR, S3_SCHILD, S4B, S6, STANDARD } from '../sim/m4scenarios';
import { BaseSim } from '../../src/systems/base';

/**
 * M4 Balance-Regressionen (Spezifikation M4-ausbau.md 11.2/11.3): kopfloses Harness mit denselben Modulen wie das Spiel
 * (Automatik, Hagelturm, Mission, Werkbank). Vollständige Messung: `npm run balance -- tests/sim/m4.test.ts`.
 */
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const runAll = (f: (seed: number) => Scenario, seeds = SEEDS) => Promise.all(seeds.map((s) => runScenario(f(s))));
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

describe('M4 Balance', { timeout: 60_000 }, () => {
  it('S1 (Auszug): M1 aus M3.1 bitgleich; M5 hält die M3.1-Ziele (Nachbesserung B1: Ermüdung der Überladung, nicht mehr bitgleich)', async () => {
    const S = [1, 2, 3, 4, 5, 6, 7, 8];
    const a = await runAll(M1, S), b = await runAll(M5, S);
    // M1 hat keine Kuppel – von der Ermüdung unberührt, weiter bitgleich zu M3.1
    expect(a.map((q) => [q.lostWave, q.heartDmg, q.kills, q.energyEnd])).toEqual([[5, 800, 47, 3], [5, 800, 43, 1], [5, 800, 47, 0], [5, 800, 47, 0], [5, 800, 46, 4], [5, 800, 46, 1], [5, 800, 46, 1], [5, 800, 46, 1]]);
    for (const q of b) expect(q.phase).toBe('won');
    expect(Math.min(...b.map((q) => q.heartEnd))).toBeGreaterThanOrEqual(0.4 * TUNING.heart.hp);
  });
  it('B1: Mission 2 – situativ (Regel active) schlägt die beste feste Stellung um ≥ 10 Pp Herz oder ≥ 2 Siege', async () => {
    const act = await runAll(S3), sh = await runAll(S3_SCHILD), ab = await runAll(S3_ABWEHR);
    const won = (r: typeof act) => r.filter((q) => q.phase === 'won').length;
    const heart = (r: typeof act) => 100 * mean(r.map((q) => q.heartEnd)) / TUNING.heart.hp;
    const best = [sh, ab].reduce((x, y) => (heart(y) > heart(x) ? y : x));
    expect(heart(act) - heart(best) >= 10 || won(act) - won(best) >= 2).toBe(true);
  });
  it('S2: Mission 2 passiv (nur Start-Türme, keine Reparatur) fällt spätestens in Welle 3 in ≥ 8/10', async () => {
    const r = await runAll(S2);
    expect(r.filter((q) => q.lostWave > 0 && q.lostWave <= 3).length).toBeGreaterThanOrEqual(8);
  });
  it('S3: Mission 2 aktiv (Standard-Insel, Vorrang-Regel active, Werkbank-Bot) – gewonnen 10/10, Herz Ø 50–75 %, Abwehr-Drossel Ø ≤ 20 s je Welle, Kniffe ausgebaut', async () => {
    const r = await runAll(S3);
    for (const q of r) expect(q.phase).toBe('won');
    const heart = mean(r.map((q) => q.heartEnd)) / TUNING.heart.hp;
    expect(heart).toBeGreaterThanOrEqual(0.5);
    expect(heart).toBeLessThanOrEqual(0.75);
    expect(mean(r.flatMap((q) => q.waveStats.map((w) => w.throttle.defense)))).toBeLessThanOrEqual(20);
    // Energie wird in W4–W6 knapp (Nachmessung 11.3): Drosselung in ≥ 7/10
    expect(r.filter((q) => q.waveStats.slice(3, 6).some((w) => w.throttle.defense + w.throttle.shield > 0.5)).length).toBeGreaterThanOrEqual(7);
    // S10 mit: jeder vor der letzten Ruhe gelernte Kniff ist spätestens in der übernächsten Ruhe fertig
    for (const q of r) for (const k of q.kniffLog) if (k.learnCalm < 6) { expect(k.doneCalm).toBeGreaterThanOrEqual(0); expect(k.doneCalm).toBeLessThanOrEqual(k.learnCalm + 1); }
    expect(r.every((q) => q.heartRepairDeferred === 0)).toBe(true);
  });
  it('S4b: gegen Schwärmer allein ist ein Automatik-Turm auf Sockel 7 besser als der Hagelturm (weniger Gebäudeschaden)', async () => {
    const a = await runAll((s) => S4B(s, 'hailTower')), b = await runAll((s) => S4B(s, 'turret'));
    expect(mean(b.map((q) => q.buildingDmg))).toBeLessThan(mean(a.map((q) => q.buildingDmg)));
  });
  it('Erzeuger-Kniffe: Einnahme der Standard-Insel M2 bei mittlerem Wind ≥ +25 %', () => {
    const inc = (done: boolean) => {
      const sim = new BaseSim();
      for (const b of STANDARD) sim.build(b.socket, b.type, b.variant, { instant: true, free: true });
      if (done) { for (const id of ['windmill', 'generator'] as const) { sim.progress.learn(id, 1); sim.progress.complete(id, 1); } sim.applyProgress(); }
      sim.windOverride = TUNING.wind.mean;
      return sim.productionRate();
    };
    expect(inc(true) / inc(false)).toBeGreaterThanOrEqual(1.25);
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
