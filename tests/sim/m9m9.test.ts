import { it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { applyOverrides, runScenario, type Result, type Scenario } from './harness';
import { M9, M9_TOWER } from './m7scenarios';

/**
 * M9 Messplan Stufe 4b (docs/specs/M9-glutriff.md 17.2): Mission 9 „Kalte Siegel“ – V14 (Siegel-Bot mit Schwingenhalle), V15 (ohne
 * Halle, Turm auf Sockel 2), dazu Zusatz „nie fliegen“ (Wiederholwelle, keine Sackgasse, Druck steigt).
 * `npm run balance -- tests/sim/m9m9.test.ts`. Lange Läufe – auf CI übersprungen.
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
  const w = rs.filter((r) => r.m9?.won);
  return {
    n: rs.length, won: w.length, lost: rs.filter((r) => !r.m9?.won).map((r) => r.lostWave),
    heart: mean(w.map((r) => r.m9!.heartEnd / HP)), heartMin: mean(w.map((r) => r.m9!.heartMin / HP)), time: mean(w.map((r) => r.m9!.time)),
    losses: mean(rs.map((r) => r.m9!.gliderLosses)), flights: mean(rs.map((r) => r.m9!.flights)), waves: mean(rs.map((r) => r.m9!.waves)),
    repeats: mean(rs.map((r) => r.m9!.repeats)), guards: mean(rs.map((r) => r.m9!.guards)), guardKills: mean(rs.map((r) => r.m9!.guardKills)),
    seals: [0, 1, 2].map((i) => mean(rs.filter((r) => r.m9!.sealTimes.length > i).map((r) => r.m9!.sealTimes[i]))),
    rebuild: mean(rs.map((r) => r.m9!.rebuildSec)),
  };
};
type S = ReturnType<typeof sum>;
const line = (name: string, q: S) =>
  `${name}: Sieg ${q.won}/${q.n}${q.lost.length ? ` (verloren in W${q.lost.join(',')})` : ''}, Dauer Ø ${f(q.time / 60, 1)} min, Herz Ende Ø ${pct(q.heart)} (Minimum Ø ${pct(q.heartMin)}), ` +
  `Gleiter-Verluste Ø ${f(q.losses, 1)} (Flüge Ø ${f(q.flights, 1)}, Nachbau Ø ${f(q.rebuild)} s), Wellen Ø ${f(q.waves, 1)} (Wiederholungen Ø ${f(q.repeats, 1)}), ` +
  `Siegel nach Ø ${q.seals.map((s) => f(s)).join(' / ')} s, Wächter Ø ${f(q.guards, 1)} (abgeschossen ${f(q.guardKills, 1)})`;
const runAll = (mk: (seed: number) => Scenario) => Promise.all(SEEDS.map((s) => runScenario(mk(s))));

it('M9 V14/V15: Mission 9 „Kalte Siegel“ – Siegel-Bot mit und ohne Schwingenhalle', async (ctx) => {
  if (CI) ctx.skip();
  const hall = sum(await runAll((s) => M9(s)));
  const tower = sum(await runAll((s) => M9(s, M9_TOWER)));
  const none = sum(await runAll((s) => M9(s, undefined, { m9: 'none', m9MaxTime: 1200 })));
  console.log([
    line('V14 mit Halle', hall), line('V15 ohne Halle (Turm auf 2)', tower),
    `V15 Herz-Differenz mit/ohne Halle: ${f((hall.heart - tower.heart) * 100, 1)} Pp`,
    line('(Zusatz) nie fliegen', none),
  ].join('\n'));
}, 3_600_000);
