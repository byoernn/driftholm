import { it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { applyOverrides, runScenario, type Result, type Scenario } from './harness';
import { M8 } from './m7scenarios';

/**
 * M9 Messplan Stufe 4a (docs/specs/M9-glutriff.md 17.2): Mission 8 „Aschestrom“ – V11 (Lösen-Bot free bei Fahrt / Treiben / Volle
 * Fahrt, Blockade-Zeit gegen ignore), V12 (ignore), V13 (Vorrang Schild überladen vs Abwehr, Pylon auf Sockel 3).
 * `npm run balance -- tests/sim/m9m8.test.ts`. Lange Läufe – auf CI übersprungen.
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
  const w = rs.filter((r) => r.m8?.won);
  const by: Record<string, number> = {};
  for (const r of rs) for (const [k, v] of Object.entries(r.m8!.byTarget)) by[k] = (by[k] ?? 0) + v / rs.length;
  return {
    n: rs.length, won: w.length, heart: mean(rs.map((r) => (r.m8?.won ? r.heartEnd / HP : 0))), heartWon: mean(w.map((r) => r.heartEnd / HP)),
    lost: rs.filter((r) => !r.m8?.won).map((r) => r.lostWave), time: mean(rs.map((r) => r.m8!.time)), waves: mean(rs.map((r) => r.m8!.waves)),
    spawned: mean(rs.map((r) => r.m8!.spawned)), landed: mean(rs.map((r) => r.m8!.landed)), landedDome: mean(rs.map((r) => r.m8!.landedDome)),
    freed: mean(rs.map((r) => r.m8!.freed)), repelled: mean(rs.map((r) => r.m8!.repelled)), kills: mean(rs.map((r) => r.m8!.kills)),
    allKills: mean(rs.map((r) => r.m8!.kills)), block: mean(rs.map((r) => r.m8!.blockSec + r.m8!.lostSec)), blockOnly: mean(rs.map((r) => r.m8!.blockSec)), destroyed: mean(rs.map((r) => r.m8!.destroyed)), damage: mean(rs.map((r) => r.m8!.damage)),
    trips: mean(rs.map((r) => r.m8!.trips)), away: mean(rs.map((r) => r.m8!.away)), perClamp: 0, by,
    swKills: mean(rs.map((r) => r.hits.auto.swarmer + r.hits.manned.swarmer)),
  };
};
type S = ReturnType<typeof sum>;
const line = (name: string, q: S) =>
  `${name}: Sieg ${q.won}/${q.n}${q.lost.length ? ` (verloren in W${q.lost.join(',')})` : ''}, Herz Ende Ø ${pct(q.heart)} (Siege ${pct(q.heartWon)}), Fahrzeit Ø ${f(q.time)} s, Wellen Ø ${f(q.waves, 1)}, ` +
  `Krampen Ø ${f(q.spawned, 1)} (abgeschossen ${f(q.kills, 1)}, gelandet ${f(q.landed, 1)}, davon Kuppelbereich ${f(q.landedDome, 1)}, abgeglitten ${f(q.repelled, 1)}, gelöst ${f(q.freed, 1)}), ` +
  `Ziele Ø ${Object.entries(q.by).map(([k, v]) => `${k} ${f(v, 1)}`).join(', ')}, Blockade+Ausfall Ø ${f(q.block)} Gebäude-s (blockiert ${f(q.blockOnly)}, durch Krampen zerstört Ø ${f(q.destroyed, 1)}), Krampen-Schaden Ø ${f(q.damage)} HP, ` +
  `Gänge Ø ${f(q.trips, 1)} (${f(q.away)} s außer Turm, Ø ${f(q.freed ? q.away / q.freed : 0, 1)} s je Krampe), Treffer Schwärmer Ø ${f(q.swKills)}`;
const runAll = (mk: (seed: number) => Scenario) => Promise.all(SEEDS.map((s) => runScenario(mk(s))));

it('M9 V11/V12/V13: Mission 8 „Aschestrom“ – Lösen-Bot free/ignore, Fahrthebel, Vorrang Schild vs Abwehr', async (ctx) => {
  if (CI) ctx.skip();
  const cruise = sum(await runAll((s) => M8(s, 'free')));
  const drift = sum(await runAll((s) => M8(s, 'free', { driveRule: 'fixed:drift' })));
  const full = sum(await runAll((s) => M8(s, 'free', { driveRule: 'fixed:full' })));
  const ign = sum(await runAll((s) => M8(s, 'ignore')));
  const ignDrift = sum(await runAll((s) => M8(s, 'ignore', { driveRule: 'fixed:drift' })));
  const rhythm = sum(await runAll((s) => M8(s, 'free', { driveRule: 'rhythm' })));
  const ignRhythm = sum(await runAll((s) => M8(s, 'ignore', { driveRule: 'rhythm' })));
  const shield = sum(await runAll((s) => M8(s, 'ignore', { m8Prio: 'shield', priorityRule: undefined })));
  const defense = sum(await runAll((s) => M8(s, 'ignore', { m8Prio: 'defense', priorityRule: undefined })));
  // Korrekturrunde 4c (Lead): Herz-Differenz Schild vs Abwehr ≤ 15 Pp – auch mit dem Lösen-Bot
  const shieldF = sum(await runAll((s) => M8(s, 'free', { m8Prio: 'shield', priorityRule: undefined })));
  const defenseF = sum(await runAll((s) => M8(s, 'free', { m8Prio: 'defense', priorityRule: undefined })));
  console.log([
    line('V11 free Fahrt', cruise), line('V11 free Treiben', drift), line('V11 free Volle Fahrt', full), line('V12 ignore Fahrt', ign), line('V12 ignore Treiben', ignDrift),
    line('(Zusatz) free Rhythmus', rhythm), line('(Zusatz) ignore Rhythmus', ignRhythm),
    `V11 Blockade free/ignore: Fahrt ${pct(cruise.block / Math.max(1e-9, ign.block))}, Treiben ${pct(drift.block / Math.max(1e-9, ignDrift.block))}`,
    line('V13 Vorrang Schild (ignore)', shield), line('V13 Vorrang Abwehr (ignore)', defense),
    line('V13 Vorrang Schild (free)', shieldF), line('V13 Vorrang Abwehr (free)', defenseF),
    `V13 Herz-Differenz Schild − Abwehr: ignore ${f((shield.heart - defense.heart) * 100, 1)} Pp, free ${f((shieldF.heart - defenseF.heart) * 100, 1)} Pp`,
    `V13 Landungen Kuppelbereich Schild/Abwehr: ${pct(shield.landedDome / Math.max(1e-9, defense.landedDome) - 1)}, Landungen gesamt ${pct(shield.landed / Math.max(1e-9, defense.landed) - 1)}, ` +
    `Krampen-Abschüsse ${pct(shield.kills / Math.max(1e-9, defense.kills) - 1)}, Schwärmer-Treffer ${pct(shield.swKills / Math.max(1e-9, defense.swKills) - 1)}`,
  ].join('\n'));
}, 3_600_000);
