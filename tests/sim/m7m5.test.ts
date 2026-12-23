import { it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { runScenario, type Result, type Scenario } from './harness';
import { M5 } from './m7scenarios';

/**
 * M7 Messplan Stufe 4 (docs/specs/M7-sturmguertel.md 15.2): Mission 5 „Auge des Sturms“ – V10, V11, V12, V15, V18 (Tick).
 * `npm run balance -- tests/sim/m7m5.test.ts`. Misst und protokolliert (Regression V10: tests/unit/m7balance). Insel: „M4-Insel +
 * Belohnungen aus M4“ (M5_ISLAND), aktiver Bot an Turm 0 mit Vorhalten in Böen, Vorrang-Regel active; passive = nur Automatik ohne
 * Vorrang-Wechsel. Lange Läufe – auf CI übersprungen.
 */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const CI = !!env.CI;
const SEEDS = (env.SEEDS ?? '1,2,3,4,5,6,7,8,9,10').split(',').map(Number);
const HP = TUNING.heart.hp;
const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const f = (n: number, d = 0) => n.toFixed(d);
const pct = (n: number) => `${f(n * 100, 1)} %`;
const summarize = (rs: Result[]) => {
  const w = rs.filter((r) => r.carrier?.won);
  return {
    n: rs.length, won: w.length, heart: mean(rs.map((r) => (r.carrier?.won ? r.heartEnd / HP : 0))), heartWon: mean(w.map((r) => r.heartEnd / HP)),
    p23: mean(w.map((r) => r.carrier!.p23)), p3: mean(w.map((r) => r.carrier!.p3)), p1: mean(rs.map((r) => r.carrier!.p1)),
    carpets: mean(rs.map((r) => r.carrier!.carpets)), giveUps: mean(rs.map((r) => r.carrier!.carpetGiveUps)), calls: mean(rs.map((r) => r.carrier!.calls)), hatches: mean(rs.map((r) => r.carrier!.hatches)),
    slow: Math.max(0, ...rs.flatMap((r) => [r.carrier!.slowP1, r.carrier!.slowP23])),
    first: rs.map((r) => r.carrier!.partsOrder[0] ?? '–'),
  };
};
const line = (name: string, q: ReturnType<typeof summarize>) =>
  `${name}: Sieg ${q.won}/${q.n}, Herz Ende Ø ${pct(q.heart)} (Siege ${pct(q.heartWon)}), Phase 1 Ø ${f(q.p1)} s, Phase 2+3 Ø ${f(q.p23 / 60, 2)} min (Phase 3 ${f(q.p3)} s), Teppiche Ø ${f(q.carpets, 1)} (abgebrochen Ø ${f(q.giveUps, 1)}), Blitzrufe Ø ${f(q.calls, 1)}, Luken Ø ${f(q.hatches, 1)}, erstes Teil ${q.first.join(',')}`;
const runAll = (mk: (seed: number) => Scenario) => Promise.all(SEEDS.map((s) => runScenario(mk(s))));

it('M7 V10/V11/V12/V15: Mission 5 „Auge des Sturms“ – podsFirst, hatchFirst, coreFirst, passive', async (ctx) => {
  if (CI) ctx.skip();
  const x = { reserveModel: true, slowGreedy: true };
  const pf = summarize(await runAll((s) => M5(s, 'podsFirst', x)));
  const hf = summarize(await runAll((s) => M5(s, 'hatchFirst', x)));
  const cf = summarize(await runAll((s) => M5(s, 'coreFirst', x)));
  const pa = summarize(await runAll((s) => M5(s, 'passive', x)));
  const n = SEEDS.length;
  const best = Math.max(pf.heart, hf.heart, cf.heart);
  const v10 = pf.won === n && pf.heart >= 0.35 && pf.heart <= 0.7 && pf.p23 >= 240 && pf.p23 <= 420;
  const v11 = hf.won >= 8 && cf.won >= 8 && best - Math.min(pf.heart, hf.heart, cf.heart) <= 0.15;
  const v12 = Math.max(pf.slow, hf.slow, cf.slow) <= 0.15;
  // Lead-Entscheidung (Korrekturrunde): V15 0–4/10 – der Endgegner darf fordern, Bossgefühl V10/V11 hat Vorrang
  const v15 = pa.won >= 0 && pa.won <= 4;
  console.log([
    '[M7 M5] Ziel-Regel: Ergebnis',
    line('podsFirst', pf), line('hatchFirst', hf), line('coreFirst', cf), line('passive (nur Automatik)', pa),
    `[M7 V10] podsFirst: Sieg ${pf.won}/${n} (10/10), Herz Ø ${pct(pf.heart)} (35–70 %), Phase 2+3 Ø ${f(pf.p23 / 60, 2)} min (4–7) ${v10 ? '✓' : '✗'}`,
    `[M7 V11] hatchFirst ${hf.won}/${n}, coreFirst ${cf.won}/${n} (je ≥ 8); Herz-Spanne ${f((best - Math.min(pf.heart, hf.heart, cf.heart)) * 100, 1)} Pp (≤ 15) ${v11 ? '✓' : '✗'}`,
    `[M7 V12] Zeitlupe-Anteil je Phase max ${pct(Math.max(pf.slow, hf.slow, cf.slow))} (≤ 15 %) ${v12 ? '✓' : '✗'}`,
    `[M7 V15] passive: Sieg ${pa.won}/${n} (0–4) ${v15 ? '✓' : '✗'}`,
  ].join('\n'));
});

it('M7 V18 (Simulation): Tick Ø mit Sturmträger + 20 Gegnern, Stufe 3', async (ctx) => {
  if (CI) ctx.skip();
  // Rechenzeit je fester Schritt (Kampf + Sturmträger + Mission) im Kopflos-Lauf; die Browser-Messung (Draw Calls, FPS) macht T9
  let ticks = 0, ms = 0;
  const t0 = performance.now();
  const r = await runScenario(M5(1, 'coreFirst', { probe: () => { ticks++; } }));
  ms = performance.now() - t0;
  console.log(`[M7 V18 sim] ${ticks} Schritte in ${f(ms)} ms ⇒ Ø ${f(ms / Math.max(1, ticks), 3)} ms je Schritt (Harness inkl. Türme/Bot, Ziel Spiel ≤ 1,5 ms) · Sieg ${r.carrier?.won}`);
});
