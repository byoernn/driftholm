import { it } from 'vitest';
import { applyOverrides, runScenario, type Result, type Scenario } from './harness';
import { KNAPP, M1, M3, M4, M5, M6, M7, M8, STANCES, stance } from './m31scenarios';
import { TUNING } from '../../src/config/tuning';

/**
 * M3.1 Messplan M1–M9 (Spezifikation M3-1-energie.md 6.3): `npm run balance -- tests/sim/m31.test.ts`.
 * Kein Abnahmetest – misst und protokolliert; Regressionen stehen in tests/unit/m3balance.test.ts.
 * Umgebungsvariablen: SEEDS="1,2,3", RUNS="M1,M3", OV="build.buildings.pylon.drain=2" (Tuning-Überschreibung).
 */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
applyOverrides(env.OV);
const SEEDS = (env.SEEDS ?? '1,2,3,4,5,6,7,8,9,10').split(',').map(Number);
const RUNS = (env.RUNS ?? 'M1,M3,M4,M5,M6,M7,M8,K,E,M9').split(',');

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const f = (n: number, d = 0) => (Number.isFinite(n) ? n.toFixed(d) : '-');
const all = (g: (s: number) => Scenario) => Promise.all(SEEDS.map((s) => runScenario(g(s))));
/**
 * Vorwarnzeit je Kreis über alle Seeds und Wellen: min / Ø, Anzahl gemessener Drosselungen, davon ohne Vorwarnung – für Stufe 2
 * (Ticken) und Stufe 1 (still); Fehlalarm-Zeit je Welle (Vorwarnung ohne Drosselung bis 20 s danach) und Anteil ohne Folge
 */
const lead = (r: Result[], k: 'defense' | 'shield' | 'maintenance') => {
  const lt = (l: number[]) => (l.length ? `min ${f(Math.min(...l), 1)}s Ø${f(mean(l), 1)}s (${l.length}×, ohne ${l.filter((x) => x <= 0).length})` : '-');
  const waves = r.reduce((x, q) => x + q.combats, 0);
  const s = (q: Result) => q.circles[k];
  const sum = (g: (q: Result) => number) => r.reduce((x, q) => x + g(q), 0);
  const fa = (t: (q: Result) => number, n: (q: Result) => number, ep: (q: Result) => number) =>
    `Fehlalarm Ø${f(sum(t) / waves, 1)}s/Welle (${sum(n)}/${sum(ep)} ohne Folge)`;
  const sw = sum((q) => s(q).switchThr) ? ` [nach Vorrang-Wechsel ≤5 s: ${sum((q) => s(q).switchThr)}×, ab Wechsel gewarnt ${sum((q) => s(q).switchWarned)}]` : '';
  const nb = k === 'defense' ? ` [mit Notbetrieb als Folge Ø${f(sum((q) => s(q).falseWarnNb) / waves, 1)}s, ${sum((q) => s(q).falseWarnNbN)}×]` : '';
  return `S2 ${lt(r.flatMap((q) => s(q).leads))}${sw} · ${fa((q) => s(q).falseWarn, (q) => s(q).falseWarnN, (q) => s(q).warnEp)}${nb} · Ø${f(sum((q) => s(q).warnTime) / waves, 1)}s/Welle` +
    `\n      S1 ${lt(r.flatMap((q) => s(q).preLeads))} · ${fa((q) => s(q).falsePre, (q) => s(q).falsePreN, (q) => s(q).preEp)} · Ø${f(sum((q) => s(q).preTime) / waves, 1)}s/Welle`;
};
const line = (name: string, r: Result[]) => {
  const c = (k: 'defense' | 'shield' | 'maintenance') => {
    const w = r.map((q) => q.circles[k].firstWarn).filter((x) => x >= 0), t = r.map((q) => q.circles[k].firstThrottle).filter((x) => x >= 0);
    return `${k[0].toUpperCase()}: warn ${w.length}×Ø${f(mean(w))}s thr ${t.length}×Ø${f(mean(t))}s dur Ø${f(mean(r.map((q) => q.circles[k].throttled)))}s sup Ø${f(100 * mean(r.map((q) => q.circles[k].supplyAvg)))}%/min${f(100 * Math.min(...r.map((q) => q.circles[k].supplyMin)))}% Vorwarnzeit ${lead(r, k)}`;
  };
  console.log(`${name}: ${r.map((q) => q.phase).join(',')} | heartDmg Ø${f(mean(r.map((q) => q.heartDmg)))} [${r.map((q) => q.heartDmg).join(',')}] heartEnd Ø${f(mean(r.map((q) => q.heartEnd)))} (Bomben Ø${f(mean(r.map((q) => q.heartBy.bomb)))} Bolzen Ø${f(mean(r.map((q) => q.heartBy.bolt)))} gedämpft Ø${f(mean(r.map((q) => q.heartBy.absorbed)))}) | bldDmg Ø${f(mean(r.map((q) => q.buildingDmg)))} turretsLost Ø${f(mean(r.map((q) => q.turretsLost)), 1)} | minE Ø${f(mean(r.map((q) => q.minEnergy)))} Eend Ø${f(mean(r.map((q) => q.energyEnd)))} | shieldSup Ø${f(100 * mean(r.map((q) => q.shieldSupplyAvg)))}% switches Ø${f(mean(r.map((q) => q.switches)))} Schild-Zeit Ø${f(mean(r.map((q) => q.shieldTime)))}s | Schüsse auto Ø${f(mean(r.map((q) => q.shots.auto)))} (Notbetrieb Ø${f(mean(r.map((q) => q.shots.autoFree)))}) T Ø${f(mean(r.map((q) => q.time)))}s\n   ${c('defense')}\n   ${c('shield')}\n   ${c('maintenance')}`);
  if (r[0].waves.length > 1) console.log(`   Wellen: ${r.map((q) => q.waves.map((w) => `${w.wave}:${w.phase[0]}${w.heartDmg}`).join(' ')).join(' | ')}`);
};

it('M3.1 Messplan', async () => {
  if (RUNS.includes('M1')) { const r = await all(M1); line('M1 passiv Kampagne', r); console.log(`   verloren in W5: ${r.filter((q) => q.lostWave === 5).length}/${r.length}, W1–4 überstanden: ${r.filter((q) => q.lostWave === 0 || q.lostWave === 5).length}/${r.length}`); }
  let m3: Result[] = [];
  if (RUNS.includes('M3') || RUNS.includes('M4')) {
    m3 = await all(M3); line('M3 Festung Abwehr vor', m3);
    const anyWarn = (q: Result) => Math.min(...['defense', 'shield', 'maintenance'].map((k) => q.circles[k as 'defense'].firstWarn).filter((x) => x >= 0));
    console.log(`   Abstand erste Vorwarnung → erste Abwehr-Drosselung: [${m3.map((q) => (q.circles.defense.firstThrottle >= 0 ? f(q.circles.defense.firstThrottle - anyWarn(q)) : 'nie')).join(',')}]`);
  }
  if (RUNS.includes('M4')) { const r = await all(M4); line('M4 Festung Schild ab Vorwarnung', r); console.log(`   Δ zu M3: Herz ${f(mean(r.map((q) => q.heartDmg)) - mean(m3.map((q) => q.heartDmg)))}, Gebäude ${f(mean(r.map((q) => q.buildingDmg)) - mean(m3.map((q) => q.buildingDmg)))}, Türme verloren ${f(mean(r.map((q) => q.turretsLost)) - mean(m3.map((q) => q.turretsLost)), 2)}`); }
  let m5: Result[] = [];
  if (RUNS.includes('M5') || RUNS.includes('M6')) { m5 = await all(M5); line('M5 aktiv Kampagne bomber60', m5); console.log(`   gewonnen ${m5.filter((q) => q.phase === 'won').length}/${m5.length}, Herz am Ende Ø${f(100 * mean(m5.map((q) => q.heartEnd)) / TUNING.heart.hp)}% min ${f(100 * Math.min(...m5.map((q) => q.heartEnd)) / TUNING.heart.hp)}%`); }
  if (RUNS.includes('M6')) { const r = await all(M6); line('M6 aktiv Kampagne Abwehr vor', r); console.log(`   gewonnen ${r.filter((q) => q.phase === 'won').length}/${r.length}, Herz am Ende Ø${f(100 * mean(r.map((q) => q.heartEnd)) / TUNING.heart.hp)}% (M5 − M6 = ${f(100 * (mean(m5.map((q) => q.heartEnd)) - mean(r.map((q) => q.heartEnd))) / TUNING.heart.hp)} Pp)`); }
  if (RUNS.includes('M7')) {
    const a = await all((s) => M7(s, true)), b = await all((s) => M7(s, false));
    line('M7 W4 Gleiter zerstört', a);
    console.log(`   Energie Wellenende Δ (zerstört − heil): [${a.map((q, i) => q.waves[0].energyEnd - b[i].waves[0].energyEnd).join(',')}], wartend am Ende ${a.filter((q) => q.gliderHeldAtEnd).length}/${a.length}, Nachbau startet in Ruhe nach [${a.map((q) => f(q.gliderRebuildStart, 2)).join(',')}] s`);
  }
  if (RUNS.includes('M8')) { const r = await all(M8); line('M8 ausgewogen + Herz-Reparatur t=20', r); console.log(`   Wartung gedrosselt ${r.filter((q) => q.circles.maintenance.firstThrottle >= 0).length}/${r.length}, Abwehr-Versorgung min ${f(100 * Math.min(...r.map((q) => q.circles.defense.supplyMin)))}%`); }
  if (RUNS.includes('K')) {
    // Zusatz: knappe Festung (kein Erzeuger) – Abwehr vor / Schild ab Vorwarnung / Schild nur bei Bomber ≤ 60 m
    for (const [n, rule] of [['Abwehr vor', undefined], ['Schild ab Vorwarnung', 'shieldOnWarn'], ['bomber60', 'bomber60']] as const) line(`K knapp ${n}`, await all((s) => ({ ...KNAPP(s), priorityRule: rule })));
  }
  if (RUNS.includes('E')) {
    // Entscheidung: Festung und knappe Festung, je statisch Abwehr / statisch Schild / situativ (bomber60)
    for (const [fn, g] of [['Festung', M3], ['knapp', KNAPP]] as const) {
      const hd: Record<string, number> = {};
      for (const st of STANCES) {
        const r = await all((s) => stance(g(s), st));
        hd[st] = mean(r.map((q) => q.heartDmg));
        line(`E ${fn} ${st}`, r);
      }
      const best = Math.min(hd.abwehr, hd.schild);
      console.log(`   E ${fn}: Herz Ø Abwehr ${f(hd.abwehr)} / Schild ${f(hd.schild)} / situativ ${f(hd.situativ)} → situativ ${f(100 * (1 - hd.situativ / best))} % besser als beste statische`);
    }
    // je nach Lage: reine Bomber- bzw. Schwärmer-Welle (W5 ersetzt) in der knappen Festung, statisch Abwehr vs. Schild
    const list = TUNING.waves.list as unknown as { groups: unknown[]; rewards: unknown[] }[];
    const w5 = list[4];
    for (const [n, groups] of [
      ['Bomber-Lage (3 Bomber + 4 Schwärmer)', [{ t: 0, dir: 90, swarmers: 4, bombers: 1 }, { t: 10, dir: 250, swarmers: 0, bombers: 2 }]],
      ['Schwärmer-Lage (16 Schwärmer)', [{ t: 0, dir: 90, swarmers: 8, bombers: 0 }, { t: 10, dir: 250, swarmers: 8, bombers: 0 }]],
    ] as const) {
      list[4] = { groups: groups as unknown as unknown[], rewards: w5.rewards };
      for (const [fn, g] of [['Festung', M3], ['knapp', KNAPP]] as const) {
        const out: string[] = [];
        for (const st of STANCES) {
          const r = await all((s) => stance(g(s), st));
          out.push(`${st}: Herz Ø${f(mean(r.map((q) => q.heartDmg)))} Gebäude Ø${f(mean(r.map((q) => q.buildingDmg)))} Dauer Ø${f(mean(r.map((q) => q.time)))}s Eend Ø${f(mean(r.map((q) => q.energyEnd)))}`);
        }
        console.log(`   E ${fn} ${n}: ${out.join(' | ')}`);
      }
    }
    list[4] = w5;
  }
  if (RUNS.includes('M9')) {
    const PR = TUNING.energy.priority as unknown as { floors: number[]; weights: number[] };
    const f0 = PR.floors, w0 = PR.weights;
    for (const [name, fl, w] of [['floors −0,05', [0, 0.10, 0.30], w0], ['floors +0,05', [0, 0.20, 0.40], w0], ['weights 4/2/1', f0, [4, 2, 1]]] as const) {
      PR.floors = fl as number[]; PR.weights = w as number[];
      const r1 = await all(M1), r3 = await all(M3), r5 = await all(M5);
      console.log(`M9 ${name}: M1 verloren W5 ${r1.filter((q) => q.lostWave === 5).length}/${r1.length} (W1–4 ok ${r1.filter((q) => q.lostWave === 0 || q.lostWave === 5).length}) | M3 Herz Ø${f(mean(r3.map((q) => q.heartDmg)))} Abwehr thr ${r3.filter((q) => q.circles.defense.firstThrottle >= 0).length}× | M5 gewonnen ${r5.filter((q) => q.phase === 'won').length}/${r5.length} Herz Ø${f(100 * mean(r5.map((q) => q.heartEnd)) / TUNING.heart.hp)}%`);
    }
    PR.floors = f0; PR.weights = w0;
  }
});
