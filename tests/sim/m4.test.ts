import { it } from 'vitest';
import { applyOverrides, runScenario, type Result, type Scenario } from './harness';
import { S2, S3, S4, S5, S6, S7, S8 } from './m4scenarios';
import { TUNING } from '../../src/config/tuning';

/**
 * M4 Messplan S2–S10 (Spezifikation M4-ausbau.md 11.2): `npm run balance -- tests/sim/m4.test.ts`. S1 ist tests/sim/m31.test.ts
 * (bitgleich zu M3.1). Kein Abnahmetest – misst und protokolliert; Regressionen stehen in tests/unit/m4balance.test.ts.
 * Umgebungsvariablen: SEEDS="1,2,3", RUNS="S2,S3", OV="combat.hail.damage=12" (Tuning-Überschreibung).
 */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
applyOverrides(env.OV);
const SEEDS = (env.SEEDS ?? '1,2,3,4,5,6,7,8,9,10').split(',').map(Number);
const RUNS = (env.RUNS ?? 'S2,S3,S4,S5,S6,S7,S8,S9,S10').split(',');

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const f = (n: number, d = 0) => (Number.isFinite(n) ? n.toFixed(d) : '-');
const all = (g: (s: number) => Scenario) => Promise.all(SEEDS.map((s) => runScenario(g(s))));
const won = (r: Result[]) => r.filter((q) => q.phase === 'won').length;
/** Mittel über Seeds je Welle */
const perWave = (r: Result[], g: (w: Result['waveStats'][number]) => number, n = 6) =>
  Array.from({ length: n }, (_, i) => mean(r.map((q) => q.waveStats[i]).filter(Boolean).map(g)));
const fw = (a: number[], d = 0) => a.map((x) => f(x, d)).join('/');

const campaignLine = (name: string, r: Result[]) => {
  console.log(`${name}: ${won(r)}/${r.length} gewonnen [${r.map((q) => (q.phase === 'won' ? 'W' : `L${q.lostWave}`)).join(',')}] | Herz Ende Ø${f(mean(r.map((q) => q.heartEnd)))} (${f(100 * mean(r.map((q) => q.heartEnd)) / TUNING.heart.hp)} %)`
    + ` | Abwehr-Drossel je Welle Ø ${fw(perWave(r, (w) => w.throttle.defense), 1)} s | Gebäudeschaden je Welle Ø ${fw(perWave(r, (w) => w.buildingDmg))}`
    + ` | Herzschaden je Welle Ø ${fw(perWave(r, (w) => w.heartDmg))} | E Wellenende Ø ${fw(perWave(r, (w) => w.energyEnd))}`
    + ` | Hagel: Salven Ø${f(mean(r.map((q) => q.hail.bursts)))} Schwärmer-Treffer Ø${f(mean(r.map((q) => q.hail.swarmerHits)))} Bomben ab Ø${f(mean(r.map((q) => q.hail.bombsDowned)), 1)}/${f(mean(r.map((q) => q.bombsDropped)), 1)} E Ø${f(mean(r.map((q) => q.hail.energy)))}`
    + ` | Kniffe je Ruhe Ø ${fw(Array.from({ length: 6 }, (_, i) => mean(r.map((q) => q.kniffeDone[i] ?? 0))), 1)}`);
};

it('M4 Messplan', async () => {
  const out: Record<string, unknown> = {};
  if (RUNS.includes('S2')) {
    const r = await all(S2);
    const early = r.filter((q) => q.lostWave > 0 && q.lostWave <= 3).length;
    console.log(`S2 (passiv): verloren bis W3 in ${early}/${r.length} [${r.map((q) => (q.phase === 'won' ? 'W' : `L${q.lostWave}`)).join(',')}]`);
    out.S2 = early;
  }
  let s3: Result[] = [], s4: Result[] = [];
  if (RUNS.includes('S3') || RUNS.includes('S4') || RUNS.includes('S5') || RUNS.includes('S10')) { s3 = await all(S3); campaignLine('S3', s3); }
  if (RUNS.includes('S4')) {
    s4 = await all(S4); campaignLine('S4 (4. Turm)', s4);
    const sw = (r: Result[], ws: number[]) => mean(r.map((q) => ws.reduce((a, w) => a + (q.waveStats[w - 1]?.buildingDmg ?? 0), 0)));
    const hd = (r: Result[], w: number) => mean(r.map((q) => q.waveStats[w - 1]?.heartDmg ?? 0));
    const ee = (r: Result[], w: number) => mean(r.map((q) => q.waveStats[w - 1]?.energyEnd ?? 0));
    console.log(`S4 Abwägung: Gebäudeschaden W1+W5 Hagel Ø${f(sw(s3, [1, 5]))} / Turm Ø${f(sw(s4, [1, 5]))} (${f(100 * (1 - sw(s3, [1, 5]) / sw(s4, [1, 5])))} % weniger)`
      + ` | Herzschaden W4 ${f(hd(s3, 4))}/${f(hd(s4, 4))} W6 ${f(hd(s3, 6))}/${f(hd(s4, 6))} | E Ende W4 ${f(ee(s3, 4))}/${f(ee(s4, 4))} W6 ${f(ee(s3, 6))}/${f(ee(s4, 6))}`);
  }
  if (RUNS.includes('S5')) {
    const r = await all(S5); campaignLine('S5 (ohne Erzeuger-Kniffe)', r);
    const thr = (q: Result[]) => mean(q.flatMap((x) => x.waveStats.slice(3, 6).map((w) => w.throttle.defense)));
    const w56 = r.filter((q) => q.waveStats.slice(4, 6).some((w) => w.throttle.defense > 0)).length;
    console.log(`S5: Abwehr-Drossel W4–6 Ø${f(thr(r), 1)} s vs. S3 Ø${f(thr(s3), 1)} s (× ${f(thr(r) / Math.max(1e-9, thr(s3)), 1)}); Drosselung in W5/W6 in ${w56}/${r.length}`);
  }
  if (RUNS.includes('S6')) {
    const per = TUNING.enemies.bomber.bombsPerPass;
    for (const sock of [2, 7] as const) {
      const a = await all((s) => S6(s, sock)), b = await all((s) => S6(s, null));
      const passes = mean(a.map((q) => q.bombsDropped / per));
      console.log(`S6 Sockel ${sock}: Bomben ab Ø${f(mean(a.map((q) => q.hail.bombsDowned)), 1)} von ${f(mean(a.map((q) => q.bombsDropped)), 1)} → je Überflug Ø${f(mean(a.map((q) => q.hail.bombsDowned)) / passes, 2)}`
        + ` | Herzschaden mit Ø${f(mean(a.map((q) => q.heartDmg)))} ohne Ø${f(mean(b.map((q) => q.heartDmg)))} (${f(100 * (mean(a.map((q) => q.heartDmg)) / mean(b.map((q) => q.heartDmg)) - 1))} %) | Salven Ø${f(mean(a.map((q) => q.hail.bursts)))}`);
    }
  }
  if (RUNS.includes('S7')) {
    const a = await all((s) => S7(s, true)), b = await all((s) => S7(s, false));
    console.log(`S7: Herzschaden Kuppel+Hagel Ø${f(mean(a.map((q) => q.heartDmg)))} / nur Kuppel Ø${f(mean(b.map((q) => q.heartDmg)))} (${f(100 * mean(a.map((q) => q.heartDmg)) / mean(b.map((q) => q.heartDmg)))} %)`
      + ` | Energie Ø${f(mean(a.map((q) => q.energyUsed)))} / Ø${f(mean(b.map((q) => q.energyUsed)))} (+${f(100 * (mean(a.map((q) => q.energyUsed)) / mean(b.map((q) => q.energyUsed)) - 1))} %)`);
  }
  if (RUNS.includes('S8')) {
    const a = await all((s) => S8(s, false)), b = await all((s) => S8(s, true));
    const sa = perWave(a, (w) => 100 * w.slowShare), sb = perWave(b, (w) => 100 * w.slowShare);
    console.log(`S8: Zeitlupe-Anteil je Welle a) ${fw(sa, 1)} % (max ${f(Math.max(...sa), 1)}) · b) ${fw(sb, 1)} % (max ${f(Math.max(...sb), 1)}) · Δ Ø${f(mean(sb) - mean(sa), 1)} Pp | a) ${won(a)}/${a.length} b) ${won(b)}/${b.length}`);
  }
  if (RUNS.includes('S9')) {
    const variants = ['combat.hail.damage=12', 'combat.hail.damage=16', 'combat.hail.reload=1.4', 'combat.hail.reload=1.8', 'combat.hail.energyPerBurst=3', 'combat.hail.energyPerBurst=5'];
    const H = TUNING.combat.hail, keep = { damage: H.damage, reload: H.reload, energyPerBurst: H.energyPerBurst };
    for (const v of variants) {
      applyOverrides(v);
      const a = await all(S3), b = await all(S4);
      Object.assign(H, keep);
      const sw = (r: Result[]) => mean(r.map((q) => (q.waveStats[0]?.buildingDmg ?? 0) + (q.waveStats[4]?.buildingDmg ?? 0)));
      console.log(`S9 ${v}: S3 ${won(a)}/${a.length} Herz Ø${f(100 * mean(a.map((q) => q.heartEnd)) / TUNING.heart.hp)} % Drossel Ø${f(mean(a.flatMap((q) => q.waveStats.map((w) => w.throttle.defense))), 1)} s | S4 ${won(b)}/${b.length} | Gebäudeschaden W1+W5 ${f(sw(a))}/${f(sw(b))} (${f(100 * (1 - sw(a) / sw(b)))} % weniger)`);
    }
  }
  if (RUNS.includes('S10')) {
    const late = s3.filter((q) => q.kniffLog.some((k) => k.learnCalm < 6 && (k.doneCalm < 0 || k.doneCalm > k.learnCalm + 1))).length;
    const share = mean(s3.map((q) => q.kniffSpent / Math.max(1, q.calmIncome)));
    console.log(`S10: alle Kniffe spätestens in der übernächsten Ruhe in ${s3.length - late}/${s3.length} | heartRepairDeferred Σ${s3.reduce((a, q) => a + q.heartRepairDeferred, 0)} | Kniff-Kosten Ø${f(100 * share)} % der Ruhe-Einnahme`
      + ` | Log Seed ${SEEDS[0]}: ${s3[0]?.kniffLog.map((k) => `${k.id}${k.level}@${k.learnCalm}→${k.doneCalm}`).join(' ')}`);
  }
  console.log(JSON.stringify(out));
}, 3_600_000);
