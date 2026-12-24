import { it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { applyOverrides, runScenario, type Result, type Scenario } from './harness';
import { M6, M6_ISLAND, M6_TWO_VENTS, M6_VENT } from './m7scenarios';

/**
 * M9 Messplan Stufe 2 (docs/specs/M9-glutriff.md 17.2): Mission 6 „Schlotfeuer“ – V4 (Glocke: Fallzeit, Hagelturm-Abfang), V6 (M6-Insel
 * + Schlot), V7 (ohne Schlot; zwei Schlote), V18 (Zeitlupe-Anteil je Welle). `npm run balance -- tests/sim/m9m6.test.ts`.
 * Aktiver Bot an Turm 0 (wie M7 M5), Vorrang-Regel active, Zeitlupe-Bot. Lange Läufe – auf CI übersprungen.
 */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
applyOverrides(env.OV);
const CI = !!env.CI;
const SEEDS = (env.SEEDS ?? '1,2,3,4,5,6,7,8,9,10').split(',').map(Number);
const HP = TUNING.heart.hp;
const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const f = (n: number, d = 0) => n.toFixed(d);
const pct = (n: number) => `${f(n * 100, 1)} %`;
const sum = (rs: Result[]) => {
  const w = rs.filter((r) => r.m6?.won);
  return {
    n: rs.length, won: w.length, heart: mean(rs.map((r) => (r.m6?.won ? r.heartEnd / HP : 0))), heartWon: mean(w.map((r) => r.heartEnd / HP)),
    time: mean(w.map((r) => r.m6!.time)), slow: Math.max(0, ...rs.map((r) => r.m6!.slowMax)), lost: rs.filter((r) => !r.m6?.won).map((r) => r.lostWave),
    pulses: mean(rs.map((r) => r.ember!.pulses)), kicks: mean(rs.map((r) => r.ember!.bombKicks)), ventE: mean(rs.map((r) => r.vent!.energy)),
    fall: mean(rs.map((r) => r.ember!.bombFallTime)), heartFall: mean(rs.filter((r) => r.ember!.heartBombs > 0).map((r) => r.ember!.heartFallTime)),
    dropped: mean(rs.map((r) => r.bombsDropped)), downed: mean(rs.map((r) => r.hail.bombsDowned)),
    minE: mean(rs.map((r) => r.minEnergy)),
  };
};
type S = ReturnType<typeof sum>;
const line = (name: string, q: S) =>
  `${name}: Sieg ${q.won}/${q.n}${q.lost.length ? ` (verloren in W${q.lost.join(',')})` : ''}, Herz Ende Ø ${pct(q.heart)} (Siege ${pct(q.heartWon)}), Dauer Ø ${f(q.time / 60, 2)} min, ` +
  `Steigstöße Ø ${f(q.pulses, 1)}, Bomben-Kicks Ø ${f(q.kicks, 1)}, Schlot-Energie Ø ${f(q.ventE)} E, Speicher min Ø ${f(q.minE)} E, ` +
  `Bomben Ø ${f(q.dropped, 1)} (Hagel ab ${f(q.downed, 1)} = ${pct(q.dropped ? q.downed / q.dropped : 0)}), Fallzeit Ø ${f(q.fall, 2)} s, Bombenkreis in der Glocke Ø ${f(q.heartFall, 2)} s, Zeitlupe max ${pct(q.slow)}`;
const runAll = (mk: (seed: number) => Scenario) => Promise.all(SEEDS.map((s) => runScenario(mk(s))));

it('M9 V6/V7/V18/V4: Mission 6 „Schlotfeuer“ – mit Schlot, ohne, zwei Schlote, Klappe zu', async (ctx) => {
  if (CI) ctx.skip();
  const one = sum(await runAll((s) => M6(s, M6_VENT)));
  const none = sum(await runAll((s) => M6(s, M6_ISLAND)));
  const two = sum(await runAll((s) => M6(s, M6_TWO_VENTS)));
  const closed = sum(await runAll((s) => M6(s, M6_VENT, { ventClosed: true })));
  const n = SEEDS.length;
  const v6 = one.won === n && one.heart >= 0.45 && one.heart <= 0.75 && one.time >= 480 && one.time <= 720;
  const v7 = none.won >= 6 && none.won <= 9 && two.won - one.won <= 1 && (two.heart - one.heart) * 100 <= 8;
  const v18 = Math.max(one.slow, none.slow, two.slow) <= 0.15;
  const rate = (q: S) => (q.dropped ? q.downed / q.dropped : 0);
  const gain = rate(closed) > 0 ? rate(one) / rate(closed) - 1 : 0;
  // Fallzeit aus 28 m über dem Herzstein: tests/unit/vent.test.ts (A9); hier die Vorhersage des Bombenkreises für Abwürfe in der Glocke
  const v4 = gain >= 0.25 && gain <= 0.5;
  console.log([
    '[M9 M6] Insel: Ergebnis',
    line('M6-Insel + Schlot', one), line('M6-Insel ohne Schlot', none), line('Zwei Schlote', two), line('+ Schlot, Klappe zu (ohne Glocke)', closed),
    `[M9 V6] + Schlot: Sieg ${one.won}/${n} (10/10), Herz Ø ${pct(one.heart)} (45–75 %), Dauer Ø ${f(one.time / 60, 2)} min (8–12) ${v6 ? '✓' : '✗'}`,
    `[M9 V7] ohne Schlot: Sieg ${none.won}/${n} (6–9); zwei Schlote: Siege ${two.won - one.won >= 0 ? '+' : ''}${two.won - one.won} (≤ +1), Herz ${f((two.heart - one.heart) * 100, 1)} Pp (≤ +8) ${v7 ? '✓' : '✗'}`,
    `[M9 V18] Zeitlupe-Anteil je Welle max ${pct(Math.max(one.slow, none.slow, two.slow))} (≤ 15 %) ${v18 ? '✓' : '✗'}`,
    `[M9 V4] Bombenkreis bei Abwurf in der Glocke Ø ${f(one.heartFall, 2)} s (Abwurfhöhe verschieden; ohne Glocke alle Bomben Ø ${f(closed.fall, 2)} s gemessen); Hagelturm-Abfang je Bombe ${pct(rate(one))} gegen ${pct(rate(closed))} ohne Glocke = ${gain >= 0 ? '+' : ''}${f(gain * 100, 0)} % (+25…+50) ${v4 ? '✓' : '✗'}`,
  ].join('\n'));
});
