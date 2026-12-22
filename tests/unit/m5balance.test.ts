import { describe, expect, it } from 'vitest';
import type { LegId } from '../../src/config/tuning';
import { TUNING } from '../../src/config/tuning';
import { BaseSim } from '../../src/systems/base';
import { planStats, planValid, voyagePlan } from '../../src/systems/voyage';
import { M1_END_ISLAND, runScenario, runTrip } from '../sim/harness';
import { M1 } from '../sim/m31scenarios';
import { S3, STANDARD } from '../sim/m4scenarios';

/**
 * M5 Balance-Regressionen (Spezifikation M5-reisen.md 13.2): Etappe 1 V1 (Auszug), V2, V3; Etappe 2 V4 (Auszug), V7a, V14;
 * Etappe 3 V4 (Herzverlust, neuer Hinterhalt), V8 (Auszug), V13. Messung:
 * `npm run balance -- tests/sim/m5.test.ts`.
 */
const LEGS: LegId[] = ['A-B', 'A-C', 'B-C', 'B-D', 'C-D'];
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

describe('M5 Balance (Etappe 1)', { timeout: 60_000 }, () => {
  it('V1 (Auszug): Mission 1 bitgleich – die Reise ändert M1 nicht (Werte wie M3.1/M4)', async () => {
    const r = await Promise.all([1, 2, 3].map((s) => runScenario(M1(s))));
    expect(r.map((q) => [q.lostWave, q.heartDmg, q.kills, q.energyEnd])).toEqual([[5, 800, 47, 3], [5, 800, 43, 1], [5, 800, 47, 0]]);
  });
  it('V2: M1-Ende-Insel, Speicher 50 %, „Fahrt“ – Kosten ≤ 35 % der Einnahme, Ankunft ≤ 1,1 × nominal, Speicher nie leer', () => {
    for (const leg of LEGS) for (const seed of [1, 5, 10]) {
      const q = runTrip({ leg, seed, storedShare: 0.5 });
      expect(q.arrived).toBe(true);
      expect(q.drawn / q.income).toBeLessThanOrEqual(0.35);
      expect(q.time / q.nominal).toBeLessThanOrEqual(1.1);
      expect(q.minStored).toBeGreaterThan(0);
    }
  });
  it('V3: Speicher 0, nur Grundstrom – Ankunft ≤ 2,2 × nominal in 10/10 je Teilstück, nie unter Grundfahrt', () => {
    for (const leg of LEGS) for (const seed of SEEDS) {
      const q = runTrip({ leg, seed, storedShare: 0, noProducers: true, reverse: seed % 2 === 0 });
      expect(q.arrived).toBe(true);
      expect(q.time / q.nominal).toBeLessThanOrEqual(2.2);
      expect(q.minSpeed).toBeGreaterThanOrEqual(4 * 0.99);
    }
  });
});

describe('M5 Balance (Etappe 2)', { timeout: 120_000 }, () => {
  it('V4 (Auszug, Seeds 1–3): Hinterhalt gegen die M1-Ende-Insel, aktiver Bot, Speicher 60 % – Sieg, Dauer ≤ 90 s, Speicher ≥ 25 %', async () => {
    const b = new BaseSim();
    for (let i = 0; i < b.sockets.length; i++) b.demolish(i, { instant: true });
    for (const q of M1_END_ISLAND) b.build(q.socket, q.type, q.variant, { instant: true, free: true });
    const cap = b.capacity;
    const r = await Promise.all([1, 2, 3].map((seed) => runScenario({ wave: 1, seed, ambush: true, calmRules: true, remove: [0, 1, 2, 3, 4, 5, 6, 7], builds: M1_END_ISLAND, manned: 0, priorityRule: 'active', energy: cap * 0.6 })));
    for (const q of r) {
      expect(q.ambush!.outcome).toBe('won');
      expect(q.ambush!.time).toBeLessThanOrEqual(90);
      expect(q.energyEnd).toBeGreaterThanOrEqual(cap * 0.25);
      expect(q.heartEnd).toBeGreaterThanOrEqual(TUNING.heart.hp * TUNING.travel.ambush.plunderAt);
    }
  });
  it('V7a (Seeds 1–3): Sturmkante ohne Reisebeute unverändert (M4 S3 gewonnen, Herz wie M4)', async () => {
    const r = await Promise.all([1, 2, 3].map((s) => runScenario(S3(s))));
    for (const q of r) expect(q.lostWave).toBe(0);
  });
  it('V14: Fahrplan Seeds 1–1000 – Regeln 100 %, jede Art ≥ 1×, Rückfall ≤ 1 %', () => {
    let fb = 0;
    for (let s = 1; s <= 1000; s++) {
      const p = voyagePlan(s);
      expect(planValid(p)).toBe(true);
      if (planStats.fallback) fb++;
      const kinds = new Set(Object.values(p).map((e) => e!.kind));
      for (const k of ['wreck', 'trader', 'ambush'] as const) expect(kinds.has(k)).toBe(true);
    }
    expect(fb).toBeLessThanOrEqual(10);
  });
});


describe('M5 Balance (Etappe 3)', { timeout: 180_000 }, () => {
  it('V4 (Seeds 1–3, Leitentscheidung): Hinterhalt aus der schwächsten Richtung – Sieg, Herzverlust 5–20 %, keine Plünderung', async () => {
    const b = new BaseSim();
    for (let i = 0; i < b.sockets.length; i++) b.demolish(i, { instant: true });
    for (const q of M1_END_ISLAND) b.build(q.socket, q.type, q.variant, { instant: true, free: true });
    const cap = b.capacity;
    const r = await Promise.all([1, 2, 3].map((seed) => runScenario({ wave: 1, seed, ambush: true, calmRules: true, remove: [0, 1, 2, 3, 4, 5, 6, 7], builds: M1_END_ISLAND, manned: 0, priorityRule: 'active', energy: cap * 0.6 })));
    for (const q of r) {
      expect(q.ambush!.outcome).toBe('won');
      expect(q.heartDmg / TUNING.heart.hp).toBeGreaterThanOrEqual(0.05);
      expect(q.heartDmg / TUNING.heart.hp).toBeLessThanOrEqual(0.2);
    }
  });
  const M3 = (seed: number, driveRule: 'rhythm' | 'fixed:full' | 'fixed:cruise' | 'fixed:drift', extra: Record<string, unknown> = {}) => runScenario({
    wave: 1, seed, passage: true, driveRule, builds: STANDARD, manned: 0, priorityRule: 'active', rebuildInCalm: true, kniffPolicy: 'afterHeart',
    kniffe: { beltSlot: 3, stack: 2, reserve: 2, regen: 1, windmill: 1, generator: 1, sail: 1 }, energy: 1e6, calmRules: true, ...extra,
  });
  it('V8 (Auszug, Seeds 1–3): Mission 3 Rhythmus auf der M3-Insel – Sieg, Herz nach der Torwelle 45–75 %', async () => {
    const r = await Promise.all([1, 2, 3].map((seed) => M3(seed, 'rhythm')));
    for (const q of r) {
      expect(q.passage!.won).toBe(true);
      expect(q.passage!.heartGate / TUNING.heart.hp).toBeGreaterThanOrEqual(0.45);
      expect(q.passage!.heartGate / TUNING.heart.hp).toBeLessThanOrEqual(0.75);
      // 25: Rundendauer – Rhythmus kommt in 200–320 s an
      expect(q.passage!.arriveTime).toBeGreaterThanOrEqual(200);
      expect(q.passage!.arriveTime).toBeLessThanOrEqual(320);
    }
  });
  it('V9 (Auszug, Seeds 1–3, Leitentscheidung 25): Rhythmus ≥ 10 Pp Herz nach Tor über Fahrt und Treiben; Treiben kommt in ≤ 420 s an', async () => {
    const heart = (q: Awaited<ReturnType<typeof M3>>) => (q.passage!.won ? q.passage!.heartGate / TUNING.heart.hp : 0);
    const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    const [rh, cr, dr] = await Promise.all((['rhythm', 'fixed:cruise', 'fixed:drift'] as const).map((rule) => Promise.all([1, 2, 3].map((seed) => M3(seed, rule)))));
    expect(mean(rh.map(heart))).toBeGreaterThanOrEqual(mean(cr.map(heart)) + 0.1);
    expect(mean(rh.map(heart))).toBeGreaterThanOrEqual(mean(dr.map(heart)) + 0.1);
    for (const q of dr) { expect(q.passage!.won).toBe(true); expect(q.passage!.arriveTime).toBeLessThanOrEqual(420); }
  });
  it('V13 (Seeds 1–2): Speicher 0 und keine Erzeuger ab der Torwelle – keine Sackgasse (Sieg oder Niederlage, nie hängend)', async () => {
    const r = await Promise.all([1, 2].map((seed) => M3(seed, 'fixed:full', { starveAtGate: true })));
    for (const q of r) expect(q.passage!.won || q.lostWave > 0).toBe(true);
  });
  it('V13 (13.6, Seeds 1–2): Herz gehalten, ohne Speicher und Erzeuger – Torwelle endet, Grundfahrt trägt bis zur Ankunft', async () => {
    const r = await Promise.all([1, 2].map((seed) => M3(seed, 'rhythm', { starveAtGate: true, holdHeart: true })));
    for (const q of r) { expect(q.passage!.won).toBe(true); expect(q.passage!.arriveTime).toBeGreaterThan(0); }
  });
});
