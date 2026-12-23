import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { runScenario } from '../sim/harness';
import { M4, M5 } from '../sim/m7scenarios';

/**
 * M7 Balance-Regressionen (docs/specs/M7-sturmguertel.md 15.2, Stufe 3): V7 (Auszug, Seeds 1–3), V9 (Auszug, Seeds 1–4) – Mission 4 `rhythm` auf der
 * M4-Insel. Volle Messung (V6–V9, V12): `npm run balance -- tests/sim/m7m4.test.ts`; V3/V5: `tests/sim/m7.test.ts`.
 */
describe('M7 Balance (Stufe 3)', { timeout: 120_000 }, () => {
  it('V7 (Auszug): rhythm gewinnt, 3–5 Wellen vor der Schlusswelle, Herz am Ende 45–75 % (Messwerte Kap. 26 Nachtrag)', async () => {
    const rs = await Promise.all([1, 2, 3].map((s) => runScenario(M4(s, 'rhythm'))));
    for (const r of rs) {
      expect(r.lantern!.won).toBe(true);
      expect(r.lantern!.wavesBeforeFinal).toBeGreaterThanOrEqual(3);
      expect(r.lantern!.wavesBeforeFinal).toBeLessThanOrEqual(5);
      expect(r.heartEnd / TUNING.heart.hp).toBeGreaterThanOrEqual(0.45);
      expect(r.heartEnd / TUNING.heart.hp).toBeLessThanOrEqual(0.75);
      expect(r.lantern!.sparks).toBe(TUNING.missions.m4.lanternNeed);
    }
  });

  it('V9 (Auszug): lanternFirst ist ein Wagnis – 2 Wellen, kürzer, Seeds 1–4 nicht alle gewonnen, nicht alle verloren', async () => {
    const rs = await Promise.all([1, 2, 3, 4].map((s) => runScenario(M4(s, 'lanternFirst'))));
    const won = rs.filter((r) => r.lantern!.won).length;
    expect(won).toBeGreaterThanOrEqual(1);
    expect(won).toBeLessThanOrEqual(3);
    for (const r of rs) {
      expect(r.lantern!.finalReached).toBe(true);
      expect(r.lantern!.wavesBeforeFinal).toBe(2);
      expect(r.lantern!.time).toBeLessThanOrEqual(7 * 60);
    }
  });

  it('V10 (Auszug): Auge des Sturms – podsFirst gewinnt, Phase 2+3 4–7 min, Segelwerk fällt zuerst; Messwerte Kap. 27', async () => {
    const rs = await Promise.all([1, 2].map((s) => runScenario(M5(s, 'podsFirst'))));
    for (const r of rs) {
      expect(r.carrier!.won).toBe(true);
      expect(r.carrier!.p23).toBeGreaterThanOrEqual(240);
      expect(r.carrier!.p23).toBeLessThanOrEqual(420);
      expect(r.carrier!.partsOrder[0]).toMatch(/^pod/);
      expect(r.carrier!.carpets).toBeGreaterThanOrEqual(1);
      expect(r.heartEnd).toBeGreaterThan(0);
    }
  });
});
