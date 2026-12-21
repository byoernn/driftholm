import { it } from 'vitest';
import { applyOverrides, runScenario, type Result, type Scenario } from './harness';
import { S2, S3, S3_ABWEHR, S3_ALT, S3_SCHILD, S4, S4B, S5, S6, S7, S8 } from './m4scenarios';
import { TUNING } from '../../src/config/tuning';

/**
 * M4 Messplan S2–S10 (Spezifikation M4-ausbau.md 11.2): `npm run balance -- tests/sim/m4.test.ts`. S1 ist tests/sim/m31.test.ts
 * (bitgleich zu M3.1). Kein Abnahmetest – misst und protokolliert; Regressionen stehen in tests/unit/m4balance.test.ts.
 * Umgebungsvariablen: SEEDS="1,2,3", RUNS="S2,S3", OV="combat.hail.damage=12" (Tuning-Überschreibung).
 */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
applyOverrides(env.OV);
const SEEDS = (env.SEEDS ?? '1,2,3,4,5,6,7,8,9,10').split(',').map(Number);
const RUNS = (env.RUNS ?? 'S2,S3,S3x,S4,S5,S6,S7,S8,S9,S10').split(',');

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const f = (n: number, d = 0) => (Number.isFinite(n) ? n.toFixed(d) : '-');
const all = (g: (s: number) => Scenario) => Promise.all(SEEDS.map((s) => runScenario(g(s))));
const won = (r: Result[]) => r.filter((q) => q.phase === 'won').length;
/** Mittel über Seeds je Welle */
const perWave = (r: Result[], g: (w: Result['waveStats'][number]) => number, n = 6) =>
  Array.from({ length: n }, (_, i) => mean(r.map((q) => q.waveStats[i]).filter(Boolean).map(g)));
const fw = (a: number[], d = 0) => a.map((x) => f(x, d)).join('/');

/** Läufe mit Drosselung (Abwehr oder Schild, > 0,5 s) in mindestens einer der Wellen 4–6 */
const throttledW46 = (r: Result[]) => r.filter((q) => q.waveStats.slice(3, 6).some((w) => w.throttle.defense + w.throttle.shield > 0.5)).length;
/** Gebäude- + Herzschaden einer Welle (Mittel) */
const dmg = (r: Result[], w: number) => mean(r.map((q) => (q.waveStats[w - 1]?.buildingDmg ?? 0) + (q.waveStats[w - 1]?.heartDmg ?? 0)));
/**
 * S4-Abwägung (Nachmessung): Hagel-Variante in den Bomber-Wellen W4+W6 um bomb % weniger Gebäude- + Herzschaden (Ziel ≥ 15);
 * gegen Schwärmer (S4b isoliert) hat die Turm-Variante swarm % weniger Gebäudeschaden (Ziel > 0)
 */
const tradeOff = (a: Result[], b: Result[], ha: Result[], tu: Result[]) => {
  const bomb = 100 * (1 - (dmg(a, 4) + dmg(a, 6)) / Math.max(1e-9, dmg(b, 4) + dmg(b, 6)));
  const bd = (r: Result[]) => mean(r.map((q) => q.buildingDmg));
  const swarm = 100 * (1 - bd(tu) / Math.max(1e-9, bd(ha)));
  return { bomb, swarm, ok: bomb >= 15 && swarm > 0 };
};
const swarmPair = async () => [await all((q) => S4B(q, 'hailTower')), await all((q) => S4B(q, 'turret'))] as const;
const campaignLine = (name: string, r: Result[]) => {
  console.log(`${name}: ${won(r)}/${r.length} gewonnen [${r.map((q) => (q.phase === 'won' ? 'W' : `L${q.lostWave}`)).join(',')}] | Herz Ende Ø${f(mean(r.map((q) => q.heartEnd)))} (${f(100 * mean(r.map((q) => q.heartEnd)) / TUNING.heart.hp)} %)`
    + ` [${r.map((q) => f(100 * q.heartEnd / TUNING.heart.hp)).join(',')}]`
    + ` | Abwehr-Drossel je Welle Ø ${fw(perWave(r, (w) => w.throttle.defense), 1)} s | Schild-Drossel Ø ${fw(perWave(r, (w) => w.throttle.shield), 1)} s`
    + ` | Drosselung W4–6 in ${throttledW46(r)}/${r.length} | Einnahme je Welle Ø ${fw(perWave(r, (w) => w.income), 2)} E/s | Wiederaufbau Ø${f(mean(r.map((q) => q.rebuilt)), 1)} | Gebäudeschaden je Welle Ø ${fw(perWave(r, (w) => w.buildingDmg))}`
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
  if (RUNS.includes('S3x')) {
    campaignLine('S3 fest Abwehr', await all(S3_ABWEHR));
    campaignLine('S3 fest Schild', await all(S3_SCHILD));
    campaignLine('S3 alt (bomber60, ohne Wiederaufbau)', await all(S3_ALT));
  }
  if (RUNS.includes('S4')) {
    s4 = await all(S4); campaignLine('S4 (4. Turm)', s4);
    const [ha, tu] = await swarmPair();
    const t = tradeOff(s3, s4, ha, tu);
    const ee = (r: Result[], w: number) => mean(r.map((q) => q.waveStats[w - 1]?.energyEnd ?? 0));
    console.log(`S4 Abwägung: Gebäude+Herz je Welle Hagel/Turm ${[1, 2, 3, 4, 5, 6].map((w) => `W${w} ${f(dmg(s3, w))}/${f(dmg(s4, w))}`).join(' ')}`
      + ` | Bomber-Wellen W4+W6: Hagel ${f(t.bomb)} % weniger | E Ende W6 ${f(ee(s3, 6))}/${f(ee(s4, 6))} | Abwägung ${t.ok ? 'trägt' : 'trägt nicht'}`);
    const bd = (r: Result[]) => mean(r.map((q) => q.buildingDmg));
    console.log(`S4b Schwärmer isoliert (M2 W1, Türme 0/1 + Sockel 7): Gebäudeschaden Hagel Ø${f(bd(ha))} / Turm Ø${f(bd(tu))} (Turm ${f(t.swarm)} % weniger) | Zeit Ø${f(mean(ha.map((q) => q.time)))}/${f(mean(tu.map((q) => q.time)))} s`);
  }
  if (RUNS.includes('S5')) {
    const r = await all(S5); campaignLine('S5 (ohne Erzeuger-Kniffe)', r);
    const thr = (q: Result[]) => mean(q.flatMap((x) => x.waveStats.slice(3, 6).map((w) => w.throttle.defense)));
    const w56 = r.filter((q) => q.waveStats.slice(4, 6).some((w) => w.throttle.defense > 0)).length;
    const inc = (q: Result[]) => mean(q.flatMap((x) => x.waveStats.slice(3, 6).map((w) => w.income)));
    console.log(`S5: Abwehr-Drossel W4–6 Ø${f(thr(r), 1)} s vs. S3 Ø${f(thr(s3), 1)} s (× ${f(thr(r) / Math.max(1e-9, thr(s3)), 1)}); Drosselung in W5/W6 in ${w56}/${r.length}`
      + ` | Einnahme W4–6 S3 Ø${f(inc(s3), 2)} / S5 Ø${f(inc(r), 2)} E/s (Erzeuger-Kniffe +${f(100 * (inc(s3) / inc(r) - 1))} %)`);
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
    const variants = ['combat.hail.damage=10', 'combat.hail.damage=14', 'combat.hail.reload=1.25', 'combat.hail.reload=1.55', 'combat.hail.energyPerBurst=4', 'combat.hail.energyPerBurst=6'];
    const H = TUNING.combat.hail, keep = { damage: H.damage, reload: H.reload, energyPerBurst: H.energyPerBurst };
    for (const v of variants) {
      applyOverrides(v);
      const a = await all(S3), b = await all(S4);
      const [ha, tu] = await swarmPair();
      Object.assign(H, keep);
      const t = tradeOff(a, b, ha, tu);
      console.log(`S9 ${v}: S3 ${won(a)}/${a.length} Herz Ø${f(100 * mean(a.map((q) => q.heartEnd)) / TUNING.heart.hp)} % Drossel Ø${f(mean(a.flatMap((q) => q.waveStats.map((w) => w.throttle.defense))), 1)} s | S4 ${won(b)}/${b.length} | W4+W6 Hagel ${f(t.bomb)} % weniger, Schwärmer isoliert Turm ${f(t.swarm)} % weniger → ${t.ok ? 'trägt' : 'trägt nicht'}`);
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
