import { describe, expect, it } from 'vitest';
import { TUNING, type LegId } from '../../src/config/tuning';
import { BaseSim } from '../../src/systems/base';
import { applySave, migrateV5, serialize } from '../../src/systems/save';
import { cloudPlan, planStats, planValid, sheetUnlocked, stormKindsValid, stormPlan, voyagePlan } from '../../src/systems/voyage';

/**
 * M7 13 Speicherstand Version 6 (Stufe 1: Gerüst, Migration v5, Härtung der Plan-Teile und Blätter) und V14/A7 (Sturm-Plan, Seeds
 * 1–1000, Wolkenmeer bitgleich zum v5-Plan).
 */
const H = TUNING.physics.fixedStep;
const steps = (sim: BaseSim, n: number) => { for (let i = 0; i < n; i++) { sim.beginStep(H); sim.endStep(H); } };
const CLOUD: LegId[] = ['A-B', 'A-C', 'B-C', 'B-D', 'C-D'];
const STORM: LegId[] = ['E-F', 'F-G', 'E-G'];
const json = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const wonSim = (won: string[]) => {
  const s = new BaseSim();
  s.missionsWon.push(...won);
  s.mission.id = won[won.length - 1] ?? 'm1';
  s.mission.phase = 'won'; s.mission.wavesDone = 5; s.setEnergy(s.capacity);
  return s;
};
/** Stand im Format von Version 5: ohne Kampagne, ohne cargoSeen, Plan nur Wolkenmeer */
const toV5 = (d: Record<string, unknown>): Record<string, unknown> => {
  const raw = json(d);
  raw.version = 5;
  delete raw.campaign;
  const vy = raw.voyage as Record<string, unknown>;
  if (vy) {
    delete vy.cargoSeen;
    const plan = vy.plan as Record<string, unknown>;
    for (const id of [...STORM, 'G-H']) delete plan[id];
  }
  for (const k of ['checkpoint', 'missionStart']) if (raw[k]) raw[k] = toV5(raw[k] as Record<string, unknown>);
  return raw;
};
const load = (raw: unknown) => { const f = new BaseSim(); const ok = applySave(f, raw); return { ok, f }; };

describe('M7 V14/A7: Sturm-Plan', () => {
  it('Seeds 1–1000: Regeln 3.4 in 100 %, Rückfall ≤ 1 %, Wolkenmeer-Teil bitgleich zum v5-Plan (FNV über alle Seeds)', () => {
    let fallback = 0, h = 0x811c9dc5;
    for (let s = 1; s <= 1000; s++) {
      const p = voyagePlan(s);
      if (planStats.stormFallback) fallback++;
      expect(planValid(p), `Seed ${s}`).toBe(true);
      const kinds = Object.fromEntries(STORM.map((id) => [id, p[id]!.kind]));
      expect(stormKindsValid(kinds), `Seed ${s}`).toBe(true);
      for (const id of CLOUD) expect(p[id]!.kind).not.toBe('cargo');
      // Wolkenmeer-Teil: gleiche Schlüsselreihenfolge und Werte wie M5 (Hash aus dem Stand vor M7, 93285e5)
      const j = JSON.stringify(cloudPlan(s));
      for (let i = 0; i < j.length; i++) { h ^= j.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
      expect(Object.fromEntries(CLOUD.map((id) => [id, p[id]]))).toEqual(cloudPlan(s));
    }
    expect(h.toString(16)).toBe('75855158');
    expect(fallback / 1000).toBeLessThanOrEqual(0.01);
    console.log(`[M7 V14] Rückfall ${fallback}/1000`);
  });
});

describe('M7 Speicher v6', () => {
  it('Version 6; rund: Plan beider Blätter, cargoSeen, Kampagne, Wegpunkt auf Blatt 2', () => {
    expect(TUNING.save.version).toBe(7); // M9: Version 7 (v6-Inhalt unverändert)
    const sim = wonSim(['m1', 'm2', 'm3']);
    sim.voyage.setSeed(4242);
    sim.voyage.node = 'E'; sim.voyage.visited.push('B', 'D', 'E');
    expect(sim.voyage.depart('F', 'calm')).toBe(true);
    steps(sim, 200 * 60);
    expect(sim.voyage.node).toBe('F');
    sim.voyage.cargoSeen = 2;
    sim.campaign.stats.kills = 17;
    const d = json(serialize(sim, 0));
    expect(d.version).toBe(7);
    const { ok, f } = load(d);
    expect(ok).toBe(true);
    expect(f.voyage.node).toBe('F');
    expect(f.voyage.plan).toEqual(voyagePlan(4242));
    expect(f.voyage.cargoSeen).toBe(2);
    expect(f.campaign).toMatchObject({ done: false, doneAt: 0, epilogSeen: false, stats: { kills: 17, relics: 0 } });
    expect(sheetUnlocked('storm', f.missionsWon)).toBe(true);
    // Sturmstufe ist abgeleitet (nicht gespeichert): an F wieder 1
    steps(f, 1);
    expect(f.storm.level).toBe(1);
  });

  it('A27 Migration v5 an E nach M3: Blatt 2 frei, Wolkenmeer-Plan unverändert, Sturm-Plan aus dem Seed, nichts verloren', () => {
    const sim = wonSim(['m1', 'm2', 'm3']);
    sim.voyage.setSeed(777);
    sim.voyage.node = 'E'; sim.voyage.visited.push('B', 'D', 'E'); sim.voyage.legsDone.push('A-B', 'B-D', 'D-E');
    sim.belt.slots[0] = { key: 'windmill:crystal', n: 2 };
    const v5 = toV5(serialize(sim, 0) as unknown as Record<string, unknown>);
    const m = migrateV5(v5);
    expect(m.version).toBe(6);
    const plan = (m.voyage as Record<string, unknown>).plan as Record<string, unknown>;
    for (const id of CLOUD) expect(plan[id]).toEqual(cloudPlan(777)[id]);
    for (const id of STORM) expect(plan[id]).toEqual(stormPlan(777)[id]);
    const { ok, f } = load(v5);
    expect(ok).toBe(true);
    expect(f.voyage.node).toBe('E');
    expect(f.voyage.visited).toEqual(['A', 'B', 'D', 'E']);
    expect(f.voyage.legsDone).toEqual(['A-B', 'B-D', 'D-E']);
    expect(f.voyage.plan).toEqual(voyagePlan(777));
    expect(f.voyage.cargoSeen).toBe(0);
    expect(f.belt.slots[0]).toEqual({ key: 'windmill:crystal', n: 2 });
    expect(f.missionsWon).toEqual(['m1', 'm2', 'm3']);
    expect(f.voyage.reachable().sort()).toEqual(['D', 'F', 'G']);
  });

  it('A27 Migration v5 an D (M2 gewonnen): Blatt 2 gesperrt, F nicht erreichbar; laufende Mission mit Checkpoint rekursiv', () => {
    const sim = wonSim(['m1', 'm2']);
    sim.voyage.setSeed(31);
    sim.voyage.node = 'D'; sim.voyage.visited.push('B', 'D');
    sim.mission.id = 'm3';
    const cp = json(serialize(sim, 0)) as unknown as Record<string, unknown>;
    sim.checkpoint = cp;
    sim.missionStart = cp;
    const v5 = toV5(serialize(sim, 0) as unknown as Record<string, unknown>);
    expect((v5.checkpoint as Record<string, unknown>).version).toBe(5);
    const m = migrateV5(v5);
    expect((m.checkpoint as Record<string, unknown>).version).toBe(6);
    expect((m.missionStart as Record<string, unknown>).version).toBe(6);
    const { ok, f } = load(v5);
    expect(ok).toBe(true);
    expect(sheetUnlocked('storm', f.missionsWon)).toBe(false);
    expect(f.voyage.reachable()).not.toContain('F');
    expect(f.voyage.plan).toEqual(voyagePlan(31));
  });

  it('A27/13.4 Härtung: 15 manipulierte Stände laden ohne Fehler und gültig', () => {
    const base = wonSim(['m1', 'm2', 'm3']);
    base.voyage.setSeed(99);
    base.voyage.node = 'F'; base.voyage.visited.push('B', 'D', 'E', 'F');
    const good = json(serialize(base, 0)) as unknown as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    type M = (d: Record<string, any>) => void; // eslint-disable-line @typescript-eslint/no-explicit-any
    const cases: [string, M, (f: BaseSim) => void][] = [
      ['Sturm-Teil fehlt', (d) => { delete d.voyage.plan['E-F']; }, (f) => expect(f.voyage.plan).toEqual(voyagePlan(99))],
      ['Sturm-Teil verletzt Regeln (kein Sturmgut)', (d) => { for (const id of STORM) d.voyage.plan[id].kind = 'calm'; }, (f) => expect(f.voyage.plan).toEqual(voyagePlan(99))],
      ['Sturmgut im Wolkenmeer', (d) => { d.voyage.plan['A-B'].kind = 'cargo'; }, (f) => { expect(f.voyage.plan['A-B']).toEqual(cloudPlan(99)['A-B']); expect(f.voyage.plan['E-F']).toEqual(stormPlan(99)['E-F']); }],
      ['unbekannte Art', (d) => { d.voyage.plan['F-G'].kind = 'dragon'; }, (f) => expect(planValid(f.voyage.plan)).toBe(true)],
      ['eventAt außerhalb', (d) => { d.voyage.plan['E-G'].at = 7; }, (f) => expect(f.voyage.plan['E-G']).toEqual(stormPlan(99)['E-G'])],
      ['Plan kein Objekt', (d) => { d.voyage.plan = 'x'; }, (f) => expect(f.voyage.plan).toEqual(voyagePlan(99))],
      ['Wegpunkt F ohne Sieg M3', (d) => { d.missionsWon = ['m1', 'm2']; }, (f) => { expect(f.voyage.node).toBe('E'); expect(f.voyage.visited).not.toContain('F'); }],
      ['Wegpunkt H (gesperrtes Teilstück, Blatt frei)', (d) => { d.voyage.node = 'H'; }, (f) => expect(['F', 'H', 'E', 'A']).toContain(f.voyage.node)],
      ['unbekannter Wegpunkt', (d) => { d.voyage.node = 'Q'; }, (f) => expect(f.voyage.node).toBe('A')],
      ['cargoSeen negativ', (d) => { d.voyage.cargoSeen = -5; }, (f) => expect(f.voyage.cargoSeen).toBe(0)],
      ['cargoSeen riesig', (d) => { d.voyage.cargoSeen = 1e9; }, (f) => expect(f.voyage.cargoSeen).toBeLessThanOrEqual(TUNING.travel.legs.length)],
      ['Kampagne fertig ohne M5', (d) => { d.campaign = { done: true, doneAt: 5, stats: { kills: 3, relics: 1 } }; }, (f) => expect(f.campaign.done).toBe(false)],
      ['Kampagne Unsinn', (d) => { d.campaign = { stats: { kills: -3, relics: 'x' } }; }, (f) => expect(f.campaign.stats).toEqual({ kills: 0, relics: 0 })],
      ['Fahrt G–H ohne Sieg M4', (d) => { d.voyage.node = 'G'; d.voyage.trip = { leg: 'G-H', dist: 100, drawn: 0, status: 'sailing' }; }, (f) => expect(f.voyage.trip).toBeNull()],
      ['Fahrt E–F ohne Sieg M3', (d) => { d.missionsWon = ['m1', 'm2']; d.voyage.node = 'E'; d.voyage.trip = { leg: 'E-F', dist: 100, drawn: 0, status: 'sailing' }; }, (f) => expect(f.voyage.trip).toBeNull()],
    ];
    expect(cases.length).toBe(15);
    for (const [name, mod, check] of cases) {
      const d = json(good);
      mod(d);
      const { ok, f } = load(d);
      expect(ok, name).toBe(true);
      check(f);
      expect(planValid(f.voyage.plan), name).toBe(true);
      steps(f, 2);
    }
  });
});

describe('QA M7: Epilog im Kampagnenstand (epilogSeen)', () => {
  const loadInto = (d: unknown) => { const f = new BaseSim(); return { ok: applySave(f, d as never), f }; };
  it('gesehen bleibt gesehen; fehlt das Feld (älterer v6-Stand) bei done ⇒ nachholen; ohne done nie gesehen', () => {
    const sim = wonSim(['m1', 'm2', 'm3', 'm4', 'm5']);
    sim.campaign.done = true; sim.campaign.doneAt = 123; sim.campaign.epilogSeen = true;
    const d = json(serialize(sim, 0)) as unknown as Record<string, unknown>;
    let r = loadInto(d);
    expect(r.ok).toBe(true);
    expect(r.f.campaign.epilogSeen).toBe(true);
    // älterer v6-Stand ohne epilogSeen
    const old = json(d); delete (old.campaign as Record<string, unknown>).epilogSeen;
    r = loadInto(old);
    expect(r.ok).toBe(true);
    expect(r.f.campaign.done).toBe(true);
    expect(r.f.campaign.epilogSeen).toBe(false);
    // Unsinn: gesehen ohne abgeschlossene Kampagne
    const bad = json(d); (bad.campaign as Record<string, unknown>).done = false;
    r = loadInto(bad);
    expect(r.f.campaign.epilogSeen).toBe(false);
  });
});
