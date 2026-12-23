import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { runScenario } from '../sim/harness';
import { M4 } from '../sim/m7scenarios';

/**
 * M7 Balance-Regressionen (docs/specs/M7-sturmguertel.md 15.2, Stufe 3): V7 (Auszug, Seeds 1–3) – Mission 4 `rhythm` auf der
 * M4-Insel. Volle Messung (V6–V9, V12): `npm run balance -- tests/sim/m7m4.test.ts`; V3/V5: `tests/sim/m7.test.ts`.
 */
describe('M7 Balance (Stufe 3)', { timeout: 120_000 }, () => {
  it('V7 (Auszug): rhythm gewinnt, 3 Wellen vor der Schlusswelle, Herz am Ende 60–90 % (Messwerte Kap. 26)', async () => {
    const rs = await Promise.all([1, 2, 3].map((s) => runScenario(M4(s, 'rhythm'))));
    for (const r of rs) {
      expect(r.lantern!.won).toBe(true);
      expect(r.lantern!.wavesBeforeFinal).toBeGreaterThanOrEqual(3);
      expect(r.lantern!.wavesBeforeFinal).toBeLessThanOrEqual(5);
      expect(r.heartEnd / TUNING.heart.hp).toBeGreaterThanOrEqual(0.6);
      expect(r.heartEnd / TUNING.heart.hp).toBeLessThanOrEqual(0.9);
      expect(r.lantern!.sparks).toBe(TUNING.missions.m4.lanternNeed);
    }
  });
});
