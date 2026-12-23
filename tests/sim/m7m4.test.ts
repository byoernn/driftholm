import { it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { runScenario, type Result, type Scenario } from './harness';
import { STANDARD } from './m4scenarios';
import { M4, M4_ISLAND, TWO_RODS } from './m7scenarios';

/**
 * M7 Messplan Stufe 3 (docs/specs/M7-sturmguertel.md 15.2): Mission 4 „Gewitterwacht“ – V6, V7, V8, V9, V12.
 * `npm run balance -- tests/sim/m7m4.test.ts`. Kein Abnahmetest – misst und protokolliert (Regression V7: tests/unit/m7balance).
 * Inseln (15.1): „M4-Insel“ = M3-Insel (Standard-Insel M2 + M3-Kniffe, voller Speicher, aktiver Bot an Turm 0) mit
 * Kristall-Blitzfänger statt Kristall-Windrad (Sockel 6); „Zwei Masten“ = dazu Glut-Blitzfänger statt Kristall-Generator (Sockel 4);
 * „ohne Mast“ = M3-Insel.
 */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const CI = !!env.CI;
const SEEDS = (env.SEEDS ?? '1,2,3,4,5,6,7,8,9,10').split(',').map(Number);
const HP = TUNING.heart.hp;
const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const f = (n: number, d = 0) => n.toFixed(d);
const pct = (n: number) => `${f(n * 100, 1)} %`;
const summarize = (rs: Result[]) => {
  const won = rs.filter((r) => r.lantern?.won).length;
  const heart = rs.map((r) => (r.lantern?.won ? r.heartEnd / HP : 0));
  const waves = rs.filter((r) => r.lantern?.finalReached).map((r) => r.lantern!.wavesBeforeFinal);
  const time = rs.map((r) => r.lantern?.time ?? 0);
  return {
    won, heart: mean(heart), heartWon: mean(rs.filter((r) => r.lantern?.won).map((r) => r.heartEnd / HP)), waves: mean(waves), wavesMin: Math.min(...waves), wavesMax: Math.max(...waves),
    time: mean(time), timeWon: mean(rs.filter((r) => r.lantern?.won).map((r) => r.lantern!.time)), rodSparks: mean(rs.map((r) => r.lantern?.rodSparks ?? 0)),
    strikes: mean(rs.map((r) => r.rod?.strikes ?? 0)), caught: mean(rs.map((r) => r.rod?.caught ?? 0)), chains: mean(rs.map((r) => r.rod?.chains ?? 0)),
    domes: mean(rs.map((r) => r.rod?.domes ?? 0)), dmg: mean(rs.map((r) => r.rod?.buildingDmg ?? 0)), destroyed: mean(rs.map((r) => r.rod?.destroyed ?? 0)),
    slowMax: Math.max(0, ...rs.flatMap((r) => r.waveStats.map((w) => w.slowShare))), lost: rs.map((r) => r.lostWave),
  };
};
const line = (name: string, q: ReturnType<typeof summarize>) =>
  `${name}: Sieg ${q.won}/${SEEDS.length}, Herz Ende Ø ${pct(q.heart)} (Siege ${pct(q.heartWon)}), Wellen bis Schluss Ø ${f(q.waves, 1)} (${q.wavesMin}–${q.wavesMax}), Dauer Ø ${f(q.time / 60, 2)} min, Funken aus Ladungen Ø ${f(q.rodSparks, 1)}, Blitze Ø ${f(q.strikes, 1)} (gefangen ${f(q.caught, 1)}), Kettenblitze Ø ${f(q.chains, 1)}, Funkenkuppeln Ø ${f(q.domes, 1)}, Blitzschaden Ø ${f(q.dmg)} HP, zerstört Ø ${f(q.destroyed, 1)}, Zeitlupe max ${pct(q.slowMax)}, verloren in W ${q.lost.join(',')}`;
const runAll = (mk: (seed: number) => Scenario) => Promise.all(SEEDS.map((s) => runScenario(mk(s))));

it('M7 V7/V8/V9/V6: Mission 4 „Gewitterwacht“ – rhythm, defense, lanternFirst, ohne Mast, zwei Masten', async (ctx) => {
  if (CI) ctx.skip();
  const rh = summarize(await runAll((s) => M4(s, 'rhythm')));
  const de = summarize(await runAll((s) => M4(s, 'defense')));
  const lf = summarize(await runAll((s) => M4(s, 'lanternFirst')));
  const no = summarize(await runAll((s) => M4(s, 'defense', STANDARD)));
  const two = summarize(await runAll((s) => M4(s, 'rhythm', TWO_RODS)));
  const n = SEEDS.length;
  const v7 = rh.won === n && rh.heart >= 0.45 && rh.heart <= 0.75 && rh.wavesMin >= 3 && rh.wavesMax <= 5 && rh.time >= 420 && rh.time <= 600;
  const v8 = de.won >= 8 && de.wavesMin === 6 && de.wavesMax === 6 && (de.heart <= rh.heart - 0.1 || de.won <= rh.won - 2) && no.won >= 6;
  const v9 = lf.won >= 5 && lf.won <= 8 && lf.time <= 390;
  const v6 = two.won - rh.won <= 1 && two.heart - rh.heart <= 0.08;
  console.log([
    '[M7 M4] Bot-Regel (Insel): Ergebnis',
    line('rhythm (M4-Insel)', rh), line('defense (M4-Insel)', de), line('lanternFirst (M4-Insel)', lf), line('ohne Mast (defense)', no), line('rhythm (Zwei Masten)', two),
    `[M7 V7] rhythm: Sieg ${rh.won}/${n} (10/10), Herz Ø ${pct(rh.heart)} (45–75 %), Wellen ${rh.wavesMin}–${rh.wavesMax} (3–5), Dauer Ø ${f(rh.time / 60, 2)} min (7–10) ${v7 ? '✓' : '✗'}`,
    `[M7 V8] defense: Sieg ${de.won}/${n} (≥ 8), Wellen ${de.wavesMin}–${de.wavesMax} (= 6), Herz ${pct(de.heart)} vs rhythm ${pct(rh.heart)} (≤ −10 Pp oder ≥ 2 Siege weniger); ohne Mast Sieg ${no.won}/${n} (≥ 6) ${v8 ? '✓' : '✗'}`,
    `[M7 V9] lanternFirst: Sieg ${lf.won}/${n} (5–8), Dauer Ø ${f(lf.time / 60, 2)} min (≤ 6,5) ${v9 ? '✓' : '✗'}`,
    `[M7 V6] Zwei Masten gegen M4-Insel (rhythm): Siege ${two.won - rh.won >= 0 ? '+' : ''}${two.won - rh.won} (≤ +1), Herz ${two.heart - rh.heart >= 0 ? '+' : ''}${f((two.heart - rh.heart) * 100, 1)} Pp (≤ +8) ${v6 ? '✓' : '✗'}`,
  ].join('\n'));
});

it('M7 V12: Zeitlupe-Anteil je Welle (aktiver Bot, Reserve voll ausgebaut) – Mission 4 rhythm', async (ctx) => {
  if (CI) ctx.skip();
  const rs = await runAll((s) => M4(s, 'rhythm', M4_ISLAND, { reserveModel: true, slowGreedy: true }));
  const shares = rs.flatMap((r) => r.waveStats.map((w) => w.slowShare));
  const mx = Math.max(...shares);
  console.log(`[M7 V12] Zeitlupe-Anteil je Welle: Ø ${pct(mean(shares))}, max ${pct(mx)} (Ziel ≤ 15 %) ${mx <= 0.15 ? '✓' : '✗'} · Sieg ${rs.filter((r) => r.lantern?.won).length}/${SEEDS.length}`);
});

it('M7 M4 Diagnose (nur mit DIAG=rule[,insel])', async (ctx) => {
  if (!env.DIAG) ctx.skip();
  const [rule, isl] = env.DIAG!.split(',') as [NonNullable<Scenario['lantern']>, string | undefined];
  const builds = isl === 'none' ? STANDARD : isl === 'two' ? TWO_RODS : M4_ISLAND;
  const rs = await runAll((s) => M4(s, rule, builds));
  for (const [i, r] of rs.entries()) {
    console.log(`S${SEEDS[i]} ${r.lantern?.won ? 'Sieg' : `verloren W${r.lostWave}`} Herz ${f(r.heartEnd)} · Funken ${r.lantern?.rodSparks}+${r.lantern?.auto} · vor Schluss ${r.lantern?.wavesBeforeFinal} · ${f((r.lantern?.time ?? 0) / 60, 2)} min · ` +
      r.waveStats.map((w) => `W${w.wave}: ${f(w.time)}s Herz−${f(w.heartDmg)} Geb−${f(w.buildingDmg)} B${w.bombs} E${f(w.minEnergy)}`).join(' | '));
  }
});
