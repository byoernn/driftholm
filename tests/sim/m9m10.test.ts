import { it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { applyOverrides, runScenario, type Result, type Scenario } from './harness';
import { M10 } from './m7scenarios';

/**
 * M9 Messplan Stufe 5 (docs/specs/M9-glutriff.md 17.2): Mission 10 „Die kalte Esse“ – V16 (gliderPhase2, M10-Insel mit Halle und
 * Schlot), V17 (turretsOnly), V22 (Schlacke mit/ohne Hagelturm-Wache), V23 (Atem auf dem Takt, aus den Atem-Zeitpunkten), V18
 * (Zeitlupen-Anteil je Phase). `npm run balance -- tests/sim/m9m10.test.ts`. Lange Läufe – auf CI übersprungen.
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
  const w = rs.filter((r) => r.forge?.won);
  const p23 = w.map((r) => r.forge!.phaseTimes.win - r.forge!.phaseTimes.p2);
  return {
    n: rs.length, won: w.length, lost: rs.filter((r) => !r.forge?.won).map((r) => `${r.lostWave ?? '–'}/${r.forge!.phaseTimes.p3 >= 0 ? 'P3' : 'P2'}`),
    heart: mean(w.map((r) => r.forge!.heartEnd / HP)), heartMin: mean(rs.map((r) => r.forge!.heartMin / HP)), time: mean(w.map((r) => r.forge!.time)),
    p23: mean(p23), p3: mean(w.map((r) => r.forge!.phaseTimes.win - r.forge!.phaseTimes.p3)),
    breaths: mean(rs.filter((r) => r.forge!.phaseTimes.p3 >= 0).map((r) => r.forge!.breaths)),
    losses: mean(rs.map((r) => r.forge!.gliderLosses)), sorties: mean(rs.map((r) => r.forge!.sorties)), rise: mean(rs.map((r) => r.forge!.rise)),
    slag: mean(rs.map((r) => r.forge!.slagThrown)), slagShot: mean(rs.map((r) => r.forge!.slagShot / Math.max(1, r.forge!.slagThrown))),
    slagDmg: mean(rs.map((r) => r.forge!.slagDamage)), slagDmgPerThrow: mean(rs.map((r) => r.forge!.slagDamage / Math.max(1, r.forge!.slagThrown))),
    slow2: mean(rs.map((r) => r.forge!.slowShare.p2)), slow3: mean(rs.map((r) => r.forge!.slowShare.p3)),
    shots: mean(rs.map((r) => r.forge!.shots)), deflect: mean(rs.map((r) => r.forge!.deflects / Math.max(1, r.forge!.shots))),
    hearts: rs.map((r) => `${r.forge!.won ? '' : '✗'}${f(r.forge!.heartEnd / HP * 100)}`).join(' '),
  };
};
type S = ReturnType<typeof sum>;
const line = (name: string, q: S) =>
  `${name}: Sieg ${q.won}/${q.n}${q.lost.length ? ` (verloren ${q.lost.join(', ')})` : ''}, Dauer Ø ${f(q.time / 60, 1)} min, Phase 2+3 Ø ${f(q.p23 / 60, 1)} min (P3 Ø ${f(q.p3)} s), ` +
  `Herz Ende Ø ${pct(q.heart)} (Minimum Ø ${pct(q.heartMin)}), Atemfenster bis P3 Ø ${f(q.breaths, 1)}, Steigung Ø ${f(q.rise)} m, Gleiter-Verluste Ø ${f(q.losses, 1)} ` +
  `(Einsätze Ø ${f(q.sorties, 1)}), Schlacke Ø ${f(q.slag)} (abgefangen ${pct(q.slagShot)}, Schaden Ø ${f(q.slagDmg)} = ${f(q.slagDmgPerThrow, 1)} je Brocken), Zeitlupe P2 ${pct(q.slow2)} / P3 ${pct(q.slow3)}, ` +
  `Bot-Schüsse Ø ${f(q.shots)} (davon abgeprallt ${pct(q.deflect)}), Herz Ende je Seed [${q.hearts}] %`;
const runAll = (mk: (seed: number) => Scenario) => Promise.all(SEEDS.map((s) => runScenario(mk(s))));

it('M9 V16/V17/V22/V23: Mission 10 „Die kalte Esse“', async (ctx) => {
  if (CI) ctx.skip();
  const rs = await runAll((s) => M10(s));
  const glide = sum(rs);
  // ONLY=V16: nur der Gleiter-Lauf (Stellschrauben-Suche)
  if (env.ONLY === 'V16') { console.log(line('V16 gliderPhase2', glide)); return; }
  const turrets = sum(await runAll((s) => M10(s, 'turretsOnly', { m10MaxTime: 1800 })));
  const noHail = sum(await runAll((s) => M10(s, 'gliderPhase2', { slagNoHail: true })));
  // V23: Atem-Beginn relativ zum Beginn der Phase 2 – Vielfache des Zyklus plus Glühen (Takt-Raster 2,5 s), Abweichung in Bildern
  const bar = (60 / TUNING.enemies.forge.bpm) * TUNING.enemies.forge.beatsPerBar;
  let worst = 0, starts = 0;
  for (const r of rs) {
    starts += r.forge!.breathStarts.length;
    const b = r.forge!.breathStarts;
    for (let i = 0; i < b.length; i++) { const k = (b[i] - b[0]) / bar; worst = Math.max(worst, Math.abs(k - Math.round(k)) * bar * 60); }
  }
  console.log([
    line('V16 gliderPhase2', glide), line('V17 turretsOnly', turrets),
    `V17 Dauer-Verhältnis (falls Sieg): ${turrets.won ? f(turrets.time / Math.max(1, glide.time), 2) : '–'}`,
    line('V22 ohne Hagel-Wache gegen Schlacke', noHail),
    `V22 Schlackenschaden ohne/mit Hagel-Wache: ${f(noHail.slagDmg / Math.max(1, glide.slagDmg), 2)} ×; abgefangen mit Wache ${pct(glide.slagShot)}`,
    `V23 Atem-Beginn auf dem Takt-Raster: größte Abweichung ${f(worst, 2)} Bilder über ${starts} Atem-Beginne`,
  ].join('\n'));
}, 3_600_000);
