import { it } from 'vitest';
import { runScenario, type Result, type Scenario } from './harness';
import { KNAPP, M3 } from './m31scenarios';

/**
 * M7 Messplan Stufe 1 (docs/specs/M7-sturmguertel.md 15.2): V2 Trefferquote in Böen, V3 Bomben in Böen –
 * `npm run balance -- tests/sim/m7.test.ts`. V1 (Regression M1–M6 bitgleich) = m31/m4/m5 unverändert (Ausgabe vorher/nachher
 * verglichen); V14 = tests/unit/m7save.test.ts. Kein Abnahmetest – misst und protokolliert.
 * Mission 4 gibt es erst in Stufe 3: Ersatz für „M4/W3“ ist die M3-Insel (Festung) in Welle 3 bzw. 5 (Bomber).
 */
const CI = !!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI;
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const SEEDS = (env.SEEDS ?? '1,2,3,4,5,6,7,8,9,10').split(',').map(Number);
const f = (n: number, d = 1) => n.toFixed(d);
const sum = (rs: Result[], g: (r: Result) => number) => rs.reduce((a, r) => a + g(r), 0);
const rate = (rs: Result[], who: 'auto' | 'manned') => {
  const hits = sum(rs, (r) => r.hits[who].swarmer + r.hits[who].bomber), shots = sum(rs, (r) => r.shots[who]);
  return { hits, shots, rate: shots > 0 ? hits / shots : 0 };
};
const runAll = (mk: (seed: number) => Scenario) => Promise.all(SEEDS.map((s) => runScenario(mk(s))));

it('M7 V2: Trefferquote in Böen (Dauerböe Stärke 2) gegen ohne – Automatik und bemannter Bot mit/ohne Vorhalten', async (ctx) => {
  if (CI) ctx.skip();
  const base = (seed: number): Scenario => ({ ...M3(seed), wave: 3 });
  const calm = await runAll(base);
  const gust = await runAll((s) => ({ ...base(s), gustAlways: 2 }));
  const gustAim = await runAll((s) => ({ ...base(s), gustAlways: 2, aimGust: true }));
  const a0 = rate(calm, 'auto'), a1 = rate(gust, 'auto'), m0 = rate(calm, 'manned'), m1 = rate(gust, 'manned'), m2 = rate(gustAim, 'manned'), a2 = rate(gustAim, 'auto');
  const dA = a1.rate / a0.rate - 1, dM = m2.rate / m0.rate - 1, dMn = m1.rate / m0.rate - 1;
  console.log([
    '[M7 V2] Szenario | Automatik Treffer/Schüsse (Quote) | bemannt Treffer/Schüsse (Quote) | Herzschaden Ø',
    `ohne Böe | ${a0.hits}/${a0.shots} (${f(a0.rate * 100)} %) | ${m0.hits}/${m0.shots} (${f(m0.rate * 100)} %) | ${f(sum(calm, (r) => r.heartDmg) / SEEDS.length, 0)}`,
    `Dauerböe 2 | ${a1.hits}/${a1.shots} (${f(a1.rate * 100)} %) | ${m1.hits}/${m1.shots} (${f(m1.rate * 100)} %) | ${f(sum(gust, (r) => r.heartDmg) / SEEDS.length, 0)}`,
    `Dauerböe 2, Bot hält vor | ${a2.hits}/${a2.shots} (${f(a2.rate * 100)} %) | ${m2.hits}/${m2.shots} (${f(m2.rate * 100)} %) | ${f(sum(gustAim, (r) => r.heartDmg) / SEEDS.length, 0)}`,
    `[M7 V2] Automatik ${f(dA * 100)} % (Ziel −20 … −40 %) ${dA <= -0.2 && dA >= -0.4 ? '✓' : '✗'} · bemannt mit Vorhalten ${f(dM * 100)} % (Ziel ≥ −10 %) ${dM >= -0.1 ? '✓' : '✗'} · bemannt ohne Vorhalten ${f(dMn * 100)} %`,
  ].join('\n'));
});

it('M7 V3: Bomben in Böen – Herz-Treffer je Bombe, Lee/Luv-Streutreffer an Gebäuden (Welle 5, knappe Insel – Bomben kommen durch)', async (ctx) => {
  if (CI) ctx.skip();
  const base = (seed: number): Scenario => ({ ...KNAPP(seed), heartHp: 5000 });
  const calm = await runAll(base);
  const gust = await runAll((s) => ({ ...base(s), gustAlways: 2 }));
  const sched = await runAll((s) => ({ ...base(s), storm: 2 }));
  const row = (rs: Result[]) => {
    const bombs = sum(rs, (r) => r.bombsDropped), heart = sum(rs, (r) => r.storm.heartBombHits), lee = sum(rs, (r) => r.storm.leeHits), luv = sum(rs, (r) => r.storm.luvHits);
    return { bombs, heart, perBomb: bombs > 0 ? heart / bombs : 0, lee, luv };
  };
  const c = row(calm), g = row(gust), z = row(sched);
  const ratio = c.perBomb > 0 ? g.perBomb / c.perBomb : 1;
  const leeLuv = g.luv > 0 ? g.lee / g.luv : Infinity;
  const leeLuv0 = c.luv > 0 ? c.lee / c.luv : Infinity;
  console.log([
    '[M7 V3] Szenario | Bomben | Herz-Treffer (je Bombe) | Gebäude-Bombentreffer Lee / Luv',
    `ohne Böe | ${c.bombs} | ${c.heart} (${f(c.perBomb, 3)}) | ${c.lee} / ${c.luv} (× ${f(leeLuv0, 2)})`,
    `Dauerböe 2 | ${g.bombs} | ${g.heart} (${f(g.perBomb, 3)}) | ${g.lee} / ${g.luv} (× ${f(leeLuv, 2)})`,
    `Stufe 2 (Böen-Zeitplan) | ${z.bombs} | ${z.heart} (${f(z.perBomb, 3)}) | ${z.lee} / ${z.luv}`,
    `[M7 V3] Herz je Bombe ${f(ratio * 100)} % des Werts ohne Böe (Ziel ≥ 60 %) ${ratio >= 0.6 ? '✓' : '✗'} · Lee/Luv ${g.lee + g.luv + z.lee + z.luv === 0 ? 'nicht messbar (keine Bombe trifft ein Gebäude)' : `× ${f(leeLuv, 2)} (Ziel ≥ 1,5) ${leeLuv >= 1.5 ? '✓' : '✗'}`}`,
  ].join('\n'));
});
