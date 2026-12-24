import { describe, expect, it } from 'vitest';
import { TUNING, type LegId } from '../../src/config/tuning';
import { BaseSim } from '../../src/systems/base';
import { applySave, migrateV6, serialize } from '../../src/systems/save';
import { cloudPlan, emberKindsValid, emberPlan, planStats, planValid, sheetUnlocked, stormPlan, voyagePlan } from '../../src/systems/voyage';
import { SEAL_NODE } from '../../src/systems/seals';
import { updraftTopTime } from '../../src/systems/travelEvents';

/**
 * M9 15 Speicherstand Version 7 (Stufe 1: Gerüst, Migration v6, Härtung der Plan-Teile, Kapitel 2) und V19/A4 (Glut-Plan,
 * Seeds 1–1000, Wolkenmeer- und Sturm-Plan bitgleich zum v6-Plan).
 */
const H = TUNING.physics.fixedStep;
const steps = (sim: BaseSim, n: number) => { for (let i = 0; i < n; i++) { sim.beginStep(H); sim.endStep(H); } };
const CLOUD: LegId[] = ['A-B', 'A-C', 'B-C', 'B-D', 'C-D'];
const STORM: LegId[] = ['E-F', 'F-G', 'E-G', 'G-H'];
const EMBER: LegId[] = ['H-I', 'I-J', 'J-K', 'I-K', 'K-L', 'L-M', 'K-M', 'M-N'];
const ALL5 = ['m1', 'm2', 'm3', 'm4', 'm5'];
const json = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const fnv = (h: number, j: string) => { for (let i = 0; i < j.length; i++) { h ^= j.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; };
const wonSim = (won: string[]) => {
  const s = new BaseSim();
  s.missionsWon.push(...won);
  s.mission.id = won[won.length - 1] ?? 'm1';
  s.mission.phase = 'won'; s.mission.wavesDone = 5; s.setEnergy(s.capacity);
  return s;
};
/** Stand im Format von Version 6: ohne chapter2, ohne updraftSeen, Plan ohne Glut-Teilstücke */
const toV6 = (d: Record<string, unknown>): Record<string, unknown> => {
  const raw = json(d);
  raw.version = 6;
  const c = raw.campaign as Record<string, unknown> | undefined;
  if (c) delete c.chapter2;
  const vy = raw.voyage as Record<string, unknown>;
  if (vy) {
    delete vy.updraftSeen;
    const plan = vy.plan as Record<string, unknown>;
    for (const id of EMBER) delete plan[id];
  }
  for (const k of ['checkpoint', 'missionStart']) if (raw[k]) raw[k] = toV6(raw[k] as Record<string, unknown>);
  return raw;
};
const load = (raw: unknown) => { const f = new BaseSim(); const ok = applySave(f, raw); return { ok, f }; };

describe('M9 V19/A4: Glut-Plan', () => {
  it('Seeds 1–1000: Regeln 3.3 in 100 %, Rückfall ≤ 1 %, Wolkenmeer- und Sturm-Teil bitgleich zum v6-Plan (FNV über alle Seeds)', () => {
    let fallback = 0, hOld = 0x811c9dc5, hStorm = 0x811c9dc5;
    for (let s = 1; s <= 1000; s++) {
      const p = voyagePlan(s);
      if (planStats.emberFallback) fallback++;
      expect(planValid(p), `Seed ${s}`).toBe(true);
      const kinds = Object.fromEntries(EMBER.filter((id) => p[id]).map((id) => [id, p[id]!.kind]));
      expect(emberKindsValid(kinds), `Seed ${s}`).toBe(true);
      for (const id of [...CLOUD, ...STORM]) if (p[id]) expect(p[id]!.kind).not.toBe('updraft');
      for (const id of EMBER) if (p[id]) expect(p[id]!.kind).not.toBe('cargo');
      expect(Object.fromEntries(EMBER.filter((id) => p[id]).map((id) => [id, p[id]]))).toEqual(emberPlan(s));
      // v6-Plan: gleiche Schlüsselreihenfolge und Werte (Hashes aus dem Stand vor M9, 412a5fa)
      const old = Object.fromEntries(Object.entries(p).filter(([id]) => !EMBER.includes(id as LegId)));
      hOld = fnv(hOld, JSON.stringify(old));
      hStorm = fnv(hStorm, JSON.stringify(stormPlan(s)));
      expect(Object.fromEntries(CLOUD.map((id) => [id, p[id]]))).toEqual(cloudPlan(s));
    }
    expect(hOld.toString(16)).toBe('d62c65bf');
    expect(hStorm.toString(16)).toBe('c5a40006');
    console.log(`[M9 V19] Rückfall ${fallback}/1000`);
    expect(fallback / 1000).toBeLessThanOrEqual(0.01);
  });
  it('jeder Weg I→L hat ≥ 1 Steigfund, ≤ 1 Hinterhalt je Teilstück, mindestens ein Händler', () => {
    for (let s = 1; s <= 300; s++) {
      const p = emberPlan(s);
      for (const path of TUNING.travel.plan.ember.paths) expect(path.some((id) => p[id as LegId]?.kind === 'updraft')).toBe(true);
      expect(Object.values(p).some((e) => e!.kind === 'trader')).toBe(true);
    }
  });
});

describe('M9 Speicher v7', () => {
  it('Version 7; rund: Glut-Plan, updraftSeen, Kapitel 2, Wegpunkt auf Blatt 3', () => {
    expect(TUNING.save.version).toBe(7);
    const sim = wonSim(ALL5);
    sim.voyage.setSeed(4242);
    sim.voyage.node = 'H'; sim.voyage.visited.push('B', 'D', 'E', 'F', 'G', 'H');
    expect(sim.voyage.depart('I', 'calm')).toBe(true);
    steps(sim, 120 * 60);
    expect(sim.voyage.node).toBe('I');
    sim.voyage.updraftSeen = 1;
    const c2 = sim.campaign.chapter2;
    c2.unlocked = true; c2.titleSeen = true; c2.pulseSeen = true; c2.stats.kills = 4;
    const d = json(serialize(sim, 0));
    expect(d.version).toBe(7);
    const { ok, f } = load(d);
    expect(ok).toBe(true);
    expect(f.voyage.node).toBe('I');
    expect(f.voyage.plan).toEqual(voyagePlan(4242));
    expect(f.voyage.updraftSeen).toBe(1);
    expect(f.campaign.chapter2).toEqual({ unlocked: true, done: false, doneAt: 0, epilogSeen: false, titleSeen: true, pulseSeen: true, notice: false, stats: { kills: 4, soarers: 0, clampsFreed: 0, playTime: 0, forgeTime: 0 } });
    steps(f, 1);
    expect(f.ember.level).toBe(1);
  });

  it('Steigfund-Ereignis rund: Steigzeit, Haken und Fund bleiben', () => {
    const sim = wonSim(ALL5);
    sim.voyage.setSeed(5);
    sim.voyage.node = 'H'; sim.voyage.visited.push('B', 'D', 'E', 'F', 'G', 'H');
    expect(sim.voyage.depart('I', 'updraft')).toBe(true);
    let n = 0;
    while (sim.voyage.trip?.event?.phase !== 'active' && n++ < 200 * 60) steps(sim, 1);
    steps(sim, 10 * 60);
    const ev = sim.voyage.trip!.event!;
    expect(ev.kind).toBe('updraft');
    expect(ev.t).toBeCloseTo(10, 1);
    ev.hooked.push('u0');
    const { ok, f } = load(json(serialize(sim, 0)));
    expect(ok).toBe(true);
    const e2 = f.voyage.trip!.event!;
    expect(e2.kind).toBe('updraft');
    expect(e2.t).toBeCloseTo(ev.t, 6);
    expect(e2.hooked).toEqual(['u0']);
    expect(e2.first).toBe(ev.first);
  });

  it('A30 Migration v6 an H nach M5: Blatt 3 frei, Hinweis einmal, Wolkenmeer/Sturm-Plan unverändert, Glut-Plan aus dem Seed', () => {
    const sim = wonSim(ALL5);
    sim.voyage.setSeed(777);
    sim.voyage.node = 'H'; sim.voyage.visited.push('B', 'D', 'E', 'F', 'G', 'H'); sim.voyage.legsDone.push('A-B', 'B-D', 'D-E', 'E-F', 'F-G', 'G-H');
    sim.campaign.done = true; sim.campaign.doneAt = 9; sim.campaign.epilogSeen = true;
    sim.belt.slots[0] = { key: 'windmill:crystal', n: 2 };
    sim.collected.add('E1');
    const v6 = toV6(serialize(sim, 0) as unknown as Record<string, unknown>);
    const m = migrateV6(v6);
    expect(m.version).toBe(7);
    const plan = (m.voyage as Record<string, unknown>).plan as Record<string, unknown>;
    for (const id of CLOUD) expect(plan[id]).toEqual(cloudPlan(777)[id]);
    for (const id of STORM) expect(plan[id]).toEqual(stormPlan(777)[id]);
    const { ok, f } = load(v6);
    expect(ok).toBe(true);
    expect(f.voyage.node).toBe('H');
    expect(f.voyage.visited).toEqual(['A', 'B', 'D', 'E', 'F', 'G', 'H']);
    expect(f.voyage.plan).toEqual(voyagePlan(777));
    expect(f.voyage.updraftSeen).toBe(0);
    expect(f.belt.slots[0]).toEqual({ key: 'windmill:crystal', n: 2 });
    expect(f.collected.has('E1')).toBe(true);
    expect(f.campaign.done).toBe(true);
    expect(f.campaign.chapter2.unlocked).toBe(true);
    expect(f.campaign.chapter2.notice).toBe(true);
    expect(f.campaign.chapter2.pulseSeen).toBe(false);
    expect(sheetUnlocked('ember', f.missionsWon)).toBe(true);
    expect(f.voyage.reachable()).toContain('I');
  });

  it('A30 Migration v6 an G (M4 gewonnen): Blatt 3 gesperrt, kein Hinweis, I nicht erreichbar', () => {
    const sim = wonSim(['m1', 'm2', 'm3', 'm4']);
    sim.voyage.setSeed(31);
    sim.voyage.node = 'G'; sim.voyage.visited.push('B', 'D', 'E', 'F', 'G');
    const v6 = toV6(serialize(sim, 0) as unknown as Record<string, unknown>);
    const { ok, f } = load(v6);
    expect(ok).toBe(true);
    expect(f.campaign.chapter2.unlocked).toBe(false);
    expect(f.campaign.chapter2.notice).toBe(false);
    expect(sheetUnlocked('ember', f.missionsWon)).toBe(false);
    expect(f.voyage.plan).toEqual(voyagePlan(31));
  });

  it('A30 Migration v6 laufende M5 mit Checkpoint/missionStart: rekursiv, Hinweis nur im Hauptstand', () => {
    const sim = wonSim(['m1', 'm2', 'm3', 'm4']);
    sim.voyage.setSeed(64);
    sim.voyage.node = 'H'; sim.voyage.visited.push('B', 'D', 'E', 'F', 'G', 'H');
    sim.mission.id = 'm5'; sim.mission.phase = 'calm';
    const cp = json(serialize(sim, 0)) as unknown as Record<string, unknown>;
    sim.checkpoint = cp; sim.missionStart = cp;
    const v6 = toV6(serialize(sim, 0) as unknown as Record<string, unknown>);
    expect((v6.checkpoint as Record<string, unknown>).version).toBe(6);
    const m = migrateV6(v6);
    expect((m.checkpoint as Record<string, unknown>).version).toBe(7);
    expect((m.missionStart as Record<string, unknown>).version).toBe(7);
    const { ok, f } = load(v6);
    expect(ok).toBe(true);
    expect(f.voyage.plan).toEqual(voyagePlan(64));
    expect(f.campaign.chapter2.unlocked).toBe(false);
    expect(f.campaign.chapter2.notice).toBe(false);
  });

  it('15.4: in v6 unbekannte Arten (Steigschlot, Schwingenhalle) werden verworfen', () => {
    const sim = wonSim(ALL5);
    sim.voyage.node = 'H'; sim.voyage.visited.push('B', 'D', 'E', 'F', 'G', 'H');
    const v6 = toV6(serialize(sim, 0) as unknown as Record<string, unknown>) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    v6.belt[1] = { key: 'vent:glut', n: 1 };
    v6.belt[2] = { key: 'hangar:crystal', n: 1 };
    v6.dropped = [{ key: 'vent:crystal', x: 0, y: 1, z: 0, age: 0, left: true }];
    const { ok, f } = load(v6);
    expect(ok).toBe(true);
    expect(f.belt.slots.some((q) => q && (q.key.startsWith('vent') || q.key.startsWith('hangar')))).toBe(false);
    expect(f.dropped.length).toBe(0);
  });

  it('R2 Härtung allgemein: Mission mN nur mit Vorgänger (missions.order) in missionsWon, sonst Rückfall; Checkpoint ungültig', () => {
    const order = TUNING.missions.order;
    for (let k = 1; k < order.length; k++) {
      // Vorgänger fehlt (alle davor gewonnen außer order[k-1]) ⇒ Rückfall auf „Vorgänger gewonnen“ (Ruhe, kein Kampf)
      const s = wonSim(order.slice(0, k - 1) as string[]);
      s.mission.id = order[k]; s.mission.phase = 'calm'; s.mission.wavesDone = 0;
      const raw = json(serialize(s, 0)) as unknown as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
      const { ok, f } = load(raw);
      expect(ok, order[k]).toBe(true);
      expect(f.mission.id, order[k]).toBe(order[k - 1]);
      expect(f.mission.phase).toBe('won');
      steps(f, 2);
      // als Checkpoint: ungültig ⇒ Checkpoint verworfen (Hauptstand lädt)
      const good = wonSim(order.slice(0, k) as string[]);
      good.mission.id = order[k]; good.mission.phase = 'calm';
      // QA L4: Mission 9 läuft nur am Siegelriff
      if (order[k] === 'm9') good.voyage.node = SEAL_NODE;
      const g = json(serialize(good, 0)) as unknown as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
      g.checkpoint = json(raw);
      const r2 = load(g);
      expect(r2.ok).toBe(true);
      expect(r2.f.mission.id).toBe(order[k]);
      // Vorgänger gewonnen ⇒ bleibt
      const ok2 = load(json(serialize(good, 0)));
      expect(ok2.f.mission.id).toBe(order[k]);
    }
    // m7 im Angriff ohne m6 ⇒ „m6 gewonnen“, kein Kampf
    const s = wonSim(['m1', 'm2', 'm3', 'm4', 'm5']);
    s.mission.id = 'm7'; s.mission.phase = 'attack';
    const { f } = load(json(serialize(s, 0)));
    expect(f.mission.id).toBe('m6');
    expect(f.mission.phase).toBe('won');
  });

  it('A30/15.4 Härtung: 15 manipulierte Stände laden ohne Fehler und gültig', () => {
    const base = wonSim(ALL5);
    base.voyage.setSeed(99);
    base.campaign.done = true;
    base.campaign.chapter2.unlocked = true;
    base.voyage.node = 'I'; base.voyage.visited.push('B', 'D', 'E', 'F', 'G', 'H', 'I');
    const good = json(serialize(base, 0)) as unknown as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    type M = (d: Record<string, any>) => void; // eslint-disable-line @typescript-eslint/no-explicit-any
    const cases: [string, M, (f: BaseSim) => void][] = [
      ['Glut-Teil fehlt', (d) => { delete d.voyage.plan['H-I']; }, (f) => expect(f.voyage.plan).toEqual(voyagePlan(99))],
      ['Glut-Teil verletzt Regeln (kein Steigfund)', (d) => { for (const id of EMBER) if (d.voyage.plan[id]) d.voyage.plan[id].kind = 'calm'; }, (f) => expect(f.voyage.plan).toEqual(voyagePlan(99))],
      ['Steigfund im Sturmgürtel', (d) => { d.voyage.plan['E-F'].kind = 'updraft'; }, (f) => { expect(f.voyage.plan['E-F']).toEqual(stormPlan(99)['E-F']); expect(f.voyage.plan['H-I']).toEqual(emberPlan(99)['H-I']); }],
      ['Sturmgut im Glutriff', (d) => { d.voyage.plan['H-I'].kind = 'cargo'; }, (f) => expect(f.voyage.plan['H-I']).toEqual(emberPlan(99)['H-I'])],
      ['eventAt außerhalb', (d) => { d.voyage.plan['I-J'].at = -3; }, (f) => expect(f.voyage.plan['I-J']).toEqual(emberPlan(99)['I-J'])],
      ['Wegpunkt I ohne Sieg M5', (d) => { d.missionsWon = ['m1', 'm2', 'm3', 'm4']; d.campaign.done = false; }, (f) => { expect(f.voyage.node).not.toBe('I'); expect(f.voyage.visited).not.toContain('I'); }],
      ['Wegpunkt N (nicht erreichbar)', (d) => { d.voyage.node = 'N'; }, (f) => { expect(f.voyage.node).toBe('I'); expect(f.voyage.visited).not.toContain('N'); }],
      ['updraftSeen negativ', (d) => { d.voyage.updraftSeen = -5; }, (f) => expect(f.voyage.updraftSeen).toBe(0)],
      ['updraftSeen riesig', (d) => { d.voyage.updraftSeen = 1e9; }, (f) => expect(f.voyage.updraftSeen).toBeLessThanOrEqual(TUNING.travel.legs.length)],
      ['Kapitel 2 frei ohne M5', (d) => { d.missionsWon = ['m1', 'm2', 'm3']; d.campaign.done = false; d.voyage.node = 'E'; }, (f) => expect(f.campaign.chapter2.unlocked).toBe(false)],
      ['Kapitel 2 fertig ohne M10', (d) => { d.campaign.chapter2.done = true; d.campaign.chapter2.epilogSeen = true; }, (f) => { expect(f.campaign.chapter2.done).toBe(false); expect(f.campaign.chapter2.epilogSeen).toBe(false); }],
      ['Kapitel 2 Unsinn', (d) => { d.campaign.chapter2 = { stats: { kills: -3, soarers: 'x' }, titleSeen: 'ja' }; }, (f) => { expect(f.campaign.chapter2.stats).toEqual({ kills: 0, soarers: 0, clampsFreed: 0, playTime: 0, forgeTime: 0 }); expect(f.campaign.chapter2.titleSeen).toBe(false); expect(f.campaign.chapter2.unlocked).toBe(true); }],
      ['Fahrt L–M (gesperrt)', (d) => { d.voyage.node = 'L'; d.voyage.trip = { leg: 'L-M', dist: 100, drawn: 0, status: 'sailing' }; }, (f) => expect(f.voyage.trip).toBeNull()],
      ['Fahrt H–I ohne Sieg M5', (d) => { d.missionsWon = ['m1', 'm2', 'm3', 'm4']; d.campaign.done = false; d.voyage.node = 'H'; d.voyage.trip = { leg: 'H-I', dist: 100, drawn: 0, status: 'sailing' }; }, (f) => expect(f.voyage.trip).toBeNull()],
      ['Steigfund-Ereignis mit Unsinn', (d) => { d.voyage.node = 'H'; d.voyage.trip = { leg: 'H-I', dist: 300, drawn: 0, status: 'sailing', event: { kind: 'updraft', phase: 'active', t: 1e9, at: 0.3, seed: 4, taken: ['zz'], hooked: [7], gone: null } }; }, (f) => { const e = f.voyage.trip?.event; if (e) { expect(e.t).toBeLessThanOrEqual(updraftTopTime() + 1e-6); expect(e.taken).toEqual([]); expect(e.hooked).toEqual([]); } }],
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

describe('Korrekturrunde 4c: Härtung des Speicherstands (QA L2–L4, Review 5)', () => {
  const at9 = (won: string[]) => {
    const s = wonSim(won);
    s.mission.id = 'm9'; s.mission.phase = 'won'; s.mission.wavesDone = 4;
    s.voyage.node = SEAL_NODE;
    return s;
  };
  it('L2: Mission 9 „gewonnen“ ohne m9 in missionsWon ⇒ Ruhe vor der letzten Welle (kein Sieg)', () => {
    const raw = json(serialize(at9(['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8']), 0)) as unknown as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    const f = new BaseSim();
    expect(applySave(f, raw)).toBe(true);
    expect(f.mission.id).toBe('m9');
    expect(f.mission.phase).toBe('calm');
    expect(f.mission.wavesDone).toBeLessThan(TUNING.missions.m9.list.length);
    expect(f.missionsWon).not.toContain('m9');
  });
  it('L3: unbekannte Variante bei Schlot/Halle ⇒ Kristall (Stand bleibt gültig)', () => {
    const s = wonSim(ALL5);
    s.build(6, 'vent', 'crystal', { instant: true, free: true });
    s.build(7, 'hangar', 'glut', { instant: true, free: true });
    const raw = json(serialize(s, 0)) as unknown as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    raw.sockets[6].variant = 'nebel'; raw.sockets[7].variant = 42;
    const f = new BaseSim();
    expect(applySave(f, raw)).toBe(true);
    expect([f.sockets[6].type, f.sockets[6].variant]).toEqual(['vent', 'crystal']);
    expect([f.sockets[7].type, f.sockets[7].variant]).toEqual(['hangar', 'crystal']);
  });
  it('L4: Mission 9 an einem anderen Wegpunkt ⇒ Rückfall auf „Mission 8 gewonnen“; im Checkpoint ungültig', () => {
    const s = at9(['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8']);
    s.mission.phase = 'calm'; s.mission.wavesDone = 0;
    s.voyage.node = 'K';
    const raw = json(serialize(s, 0)) as unknown as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    const f = new BaseSim();
    expect(applySave(f, raw)).toBe(true);
    expect(f.mission.id).toBe('m8');
    expect(f.mission.phase).toBe('won');
  });
  it('Review 5: gewonnene Missionen nur als lückenlose Folge (nach einer Lücke verworfen)', () => {
    const s = wonSim(['m1', 'm2', 'm4', 'm5']);
    s.mission.id = 'm2';
    const f = new BaseSim();
    expect(applySave(f, json(serialize(s, 0)))).toBe(true);
    expect(f.missionsWon).toEqual(['m1', 'm2']);
  });
  it('QA L4: Verkaufszähler des festen Händlers bleibt am selben Wegpunkt (Neuladen setzt ihn nicht zurück)', () => {
    const s = wonSim(ALL5);
    s.voyage.station = { node: s.voyage.node, sold: 4, bought: true, part: false };
    const f = new BaseSim();
    expect(applySave(f, json(serialize(s, 0)))).toBe(true);
    expect(f.voyage.station).toEqual({ node: s.voyage.node, sold: 4, bought: true, part: false });
    // anderer Wegpunkt ⇒ verworfen
    const raw = json(serialize(s, 0)) as unknown as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    raw.voyage.station.node = 'Q';
    const g = new BaseSim();
    expect(applySave(g, raw)).toBe(true);
    expect(g.voyage.station.node).toBe('');
  });
});
