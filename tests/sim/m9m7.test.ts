import { it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { applyOverrides, runScenario, type Result, type Scenario } from './harness';
import { M7 } from './m7scenarios';

/**
 * M9 Messplan Stufe 3 (docs/specs/M9-glutriff.md 17.2): Mission 7 „Hohe Kerne“ – V8 (Bergungs-Bot mixed, M7-Insel), V9 (Klappe offen /
 * zu / smart), V10 (Automatik-Trefferquote gegen Segler je Phase: Kreisen, Sturz, Taumeln). `npm run balance -- tests/sim/m9m7.test.ts`.
 * Aktiver Bot an Turm 0, Vorrang-Regel active, Zeitlupe-Bot; unterwegs (Bergung) ist der Turm unbemannt. Lange Läufe – auf CI
 * übersprungen.
 */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
applyOverrides(env.OV);
const CI = !!env.CI;
const SEEDS = (env.SEEDS ?? '1,2,3,4,5,6,7,8,9,10').split(',').map(Number);
const HP = TUNING.heart.hp;
const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const f = (n: number, d = 0) => n.toFixed(d);
const pct = (n: number) => `${f(n * 100, 1)} %`;
type Ph = keyof NonNullable<Result['m7']>['shots'];
const sum = (rs: Result[]) => {
  const w = rs.filter((r) => r.m7?.won);
  const rate = (p: Ph) => { const s = rs.reduce((a, r) => a + r.m7!.shots[p], 0), h = rs.reduce((a, r) => a + r.m7!.hits[p], 0); return { s, h, q: s ? h / s : 0 }; };
  return {
    n: rs.length, won: w.length, heart: mean(rs.map((r) => (r.m7?.won ? r.heartEnd / HP : 0))), heartWon: mean(w.map((r) => r.heartEnd / HP)),
    time: mean(w.map((r) => r.m7!.time)), slow: Math.max(0, ...rs.map((r) => r.m7!.slowMax)), lost: rs.filter((r) => !r.m7?.won).map((r) => r.lostWave),
    stolen: mean(rs.map((r) => r.m7!.stolen)), dropped: mean(rs.map((r) => r.m7!.dropped)), coresLost: mean(rs.map((r) => r.m7!.lost)), trips: mean(rs.map((r) => r.m7!.trips)),
    soarers: mean(rs.map((r) => r.m7!.soarers)), darts: mean(rs.map((r) => r.m7!.darts)), dartHits: mean(rs.map((r) => r.m7!.dartHits)), tumbles: mean(rs.map((r) => r.m7!.tumbles)),
    ventCircle: mean(rs.map((r) => r.m7!.ventCircle)), circleT: mean(rs.map((r) => r.m7!.circleT)), toggles: mean(rs.map((r) => r.vent!.toggles)), ventE: mean(rs.map((r) => r.vent!.energy)),
    waves: mean(rs.map((r) => r.waveStats.length)),
    circle: rate('circle'), dive: rate('dive'), tumble: rate('tumble'),
  };
};
type S = ReturnType<typeof sum>;
const line = (name: string, q: S) =>
  `${name}: Sieg ${q.won}/${q.n}${q.lost.length ? ` (verloren in W${q.lost.join(',')})` : ''}, Herz Ende Ø ${pct(q.heart)} (Siege ${pct(q.heartWon)}), Dauer Ø ${f(q.time / 60, 2)} min, Wellen Ø ${f(q.waves, 1)}, ` +
  `Kerne geraubt Ø ${f(q.stolen, 1)} (Schirm ${f(q.dropped, 1)}, verloren ${f(q.coresLost, 1)}), Gänge Ø ${f(q.trips, 1)}, Segler Ø ${f(q.soarers, 1)}, Glutpfeile Ø ${f(q.darts, 1)} (Treffer ${f(q.dartHits, 1)}), ` +
  `Taumeln Ø ${f(q.tumbles, 1)}, Kreisen in Schlotsäule Ø ${f(q.ventCircle)} s von ${f(q.circleT)} s, Klappe ${f(q.toggles, 1)}×, Schlot-Energie Ø ${f(q.ventE)} E, Zeitlupe max ${pct(q.slow)}`;
const runAll = (mk: (seed: number) => Scenario) => Promise.all(SEEDS.map((s) => runScenario(mk(s))));

it('M9 V8/V9/V10: Mission 7 „Hohe Kerne“ – Bergung mixed, Klappe offen/zu/smart, Segler-Trefferquote', async (ctx) => {
  if (CI) ctx.skip();
  const open = sum(await runAll((s) => M7(s, 'mixed')));
  const closed = sum(await runAll((s) => M7(s, 'mixed', { ventRule: 'closed' })));
  const smart = sum(await runAll((s) => M7(s, 'mixed', { ventRule: 'smart' })));
  const fig = sum(await runAll((s) => M7(s, 'figure')));
  const gl = sum(await runAll((s) => M7(s, 'glider')));
  const n = SEEDS.length;
  const v8 = open.won === n && open.heart >= 0.45 && open.heart <= 0.7 && open.time >= 420 && open.time <= 600 && open.stolen >= 0.5 && open.stolen <= 2;
  const hs = [open.heart, closed.heart, smart.heart];
  const span = (Math.max(...hs) - Math.min(...hs)) * 100;
  const v9 = Math.min(open.won, closed.won, smart.won) >= Math.ceil(0.8 * n) && span <= 12;
  const all = [open, closed, smart, fig, gl];
  const tot = (k: 'circle' | 'dive' | 'tumble') => { const s = all.reduce((a, q) => a + q[k].s, 0), h = all.reduce((a, q) => a + q[k].h, 0); return { s, h, q: s ? h / s : 0 }; };
  const c = tot('circle'), d = tot('dive'), t = tot('tumble');
  const v10 = c.q >= 2 * d.q && (t.s < 20 || t.q >= c.q);
  console.log([
    '[M9 M7] Insel: Ergebnis',
    line('mixed, Klappe offen', open), line('mixed, Klappe zu', closed), line('mixed, Klappe smart', smart), line('figure', fig), line('glider', gl),
    `[M9 V8] mixed: Sieg ${open.won}/${n} (10/10), Herz Ø ${pct(open.heart)} (45–70 %), Dauer Ø ${f(open.time / 60, 2)} min (7–10), geraubt Ø ${f(open.stolen, 1)} (0,5–2) ${v8 ? '✓' : '✗'}`,
    `[M9 V9] Siege offen/zu/smart ${open.won}/${closed.won}/${smart.won} (je ≥ ${Math.ceil(0.8 * n)}), Herz ${pct(open.heart)}/${pct(closed.heart)}/${pct(smart.heart)} – Spanne ${f(span, 1)} Pp (≤ 12) ${v9 ? '✓' : '✗'}`,
    `[M9 V10] Automatik gegen Segler: Kreisen ${pct(c.q)} (${c.h}/${c.s}), Sturz ${pct(d.q)} (${d.h}/${d.s}), Taumeln ${pct(t.q)} (${t.h}/${t.s}) – Kreisen ≥ 2 × Sturz, Taumeln ≥ Kreisen ${v10 ? '✓' : '✗'}`,
  ].join('\n'));
});
