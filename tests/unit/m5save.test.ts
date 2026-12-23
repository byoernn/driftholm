import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { BaseSim } from '../../src/systems/base';
import { applySave, migrateV4, serialize } from '../../src/systems/save';
import { voyagePlan } from '../../src/systems/voyage';

/** M5 11: Speicherstand Version 5 – Reise, Laden mitten in der Fahrt, Migration v4, Härtung (Etappe 1). */
const H = TUNING.physics.fixedStep;
const steps = (sim: BaseSim, n: number) => { for (let i = 0; i < n; i++) { sim.beginStep(H); sim.endStep(H); } };
const wonSim = () => { const s = new BaseSim(); s.mission.phase = 'won'; s.mission.wavesDone = 5; s.setEnergy(s.capacity); return s; };
const roundTrip = (sim: BaseSim) => { const raw = JSON.parse(JSON.stringify(serialize(sim, 0))); const f = new BaseSim(); expect(applySave(f, raw)).toBe(true); return f; };
/** Stand im Format von Version 4 (ohne Reise) */
const v4 = (sim: BaseSim, over: Record<string, unknown> = {}) => {
  const raw = JSON.parse(JSON.stringify(serialize(sim, 0))) as Record<string, unknown>;
  delete raw.voyage;
  return { ...raw, version: 4, ...over } as Record<string, unknown>;
};

describe('M5 Speicher v5', () => {
  it('Version 5; Reise rund: Wegpunkt, besucht, befahren, Seed und Plan unverändert (R14 Teil)', () => {
    expect(TUNING.save.version).toBe(7); // M9: Version 7
    const sim = wonSim();
    sim.voyage.setSeed(12345);
    sim.voyage.depart('B', 'calm');
    steps(sim, 120 * 60);
    expect(sim.voyage.node).toBe('B');
    const f = roundTrip(sim);
    expect(f.voyage.node).toBe('B');
    expect(f.voyage.visited).toEqual(['A', 'B']);
    expect(f.voyage.legsDone).toEqual(['A-B']);
    expect(f.voyage.seed).toBe(12345);
    expect(f.voyage.plan).toEqual(voyagePlan(12345));
    expect(f.voyage.trip).toBeNull();
  });

  it('R43: Laden mitten in der Fahrt (sailing): Strecke ± 0,1 m, gezogen ± 0,1 E, beschleunigt aus dem Stand, kommt an', () => {
    const sim = wonSim();
    sim.voyage.depart('B', 'calm');
    steps(sim, 40 * 60);
    const tr = sim.voyage.trip!;
    expect(tr.status).toBe('sailing');
    const f = roundTrip(sim);
    const t2 = f.voyage.trip!;
    expect(t2.status).toBe('sailing');
    expect(Math.abs(t2.dist - tr.dist)).toBeLessThan(0.1);
    expect(Math.abs(t2.drawn - tr.drawn)).toBeLessThan(0.1);
    expect(t2.ramp).toBe(0);
    expect(t2.speed).toBe(0);
    f.mission.phase = 'won';
    steps(f, 120 * 60);
    expect(f.voyage.trip).toBeNull();
    expect(f.voyage.node).toBe('B');
  });

  it('R43: Ablegen wird als Fahrt am Anfang geladen, Anlegen als Ankunft im nächsten Schritt', () => {
    const a = wonSim();
    a.voyage.depart('C', 'calm');
    steps(a, 60);
    expect(a.voyage.trip!.status).toBe('undocking');
    const fa = roundTrip(a);
    expect(fa.voyage.trip).toMatchObject({ status: 'sailing', dist: 0, from: 'A', to: 'C' });

    const b = wonSim();
    b.voyage.depart('C', 'calm');
    b.voyage.advance(10000);
    for (let i = 0; i < 60 * 60 && b.voyage.trip!.status !== 'docking'; i++) steps(b, 1);
    expect(b.voyage.trip!.status).toBe('docking');
    const fb = roundTrip(b);
    expect(fb.voyage.trip!.status).toBe('docking');
    steps(fb, 1);
    expect(fb.voyage.trip).toBeNull();
    expect(fb.voyage.node).toBe('C');
  });

  it('R44: Migration v4 – m1 → A; m2 (läuft) → D mit besucht A, D, Mooszahn-Relikte bleiben offen; checkpoint/missionStart migriert', () => {
    const m1 = new BaseSim();
    const f1 = new BaseSim();
    expect(applySave(f1, v4(m1))).toBe(true);
    expect(f1.voyage.node).toBe('A');
    expect(f1.voyage.visited).toEqual(['A']);
    expect(f1.voyage.trip).toBeNull();

    const m2 = new BaseSim();
    m2.mission.id = 'm2';
    m2.mission.phase = 'calm';
    const inner = v4(m2);
    const raw = v4(m2, { missionStart: inner, missionsWon: ['m1'] });
    const mig = migrateV4(raw, 777);
    expect((mig.voyage as { node: string }).node).toBe('D');
    expect((mig.missionStart as { version: number; voyage: { node: string; seed: number } }).voyage).toMatchObject({ node: 'D', seed: 777 });
    const f2 = new BaseSim();
    expect(applySave(f2, raw)).toBe(true);
    expect(f2.voyage.node).toBe('D');
    expect(f2.voyage.visited).toEqual(['A', 'D']);
    expect(f2.voyage.legsDone).toEqual([]);
    expect(f2.collected.has('N1')).toBe(false);
    expect(f2.missionStart).not.toBeNull();
    expect((f2.missionStart as { version: number }).version).toBe(7); // M9: v5 → v6 → v7 im selben Zug
  });

  it('R44: Migration behält Bauten, Gürtel, Kniffe', () => {
    const s = new BaseSim();
    s.build(4, 'generator', 'crystal', { instant: true, free: true });
    s.belt.add('windmill:glut');
    s.progress.learn('reserve', 1); s.progress.complete('reserve', 1);
    const f = new BaseSim();
    expect(applySave(f, v4(s))).toBe(true);
    expect(f.sockets[4].type).toBe('generator');
    expect(f.belt.slots.some((b) => b?.key === 'windmill:glut')).toBe(true);
    expect(f.progress.done.reserve).toBe(1);
  });

  it('R45: Härtung – fremde Knoten, dist 99999, Plan regelwidrig, Fahrt in laufender Mission verworfen, kein Fehler', () => {
    const sim = wonSim();
    const raw = JSON.parse(JSON.stringify(serialize(sim, 0)));
    raw.voyage = {
      seed: 5, plan: { 'A-B': { kind: 'pirates', at: 7, seed: 1 } }, node: 'Q', visited: ['Q', 'F', 'B', 'B'], legsDone: ['X-Y', 'A-B'],
      wrecksSeen: 1e9, drive: 'warp', driveUnlocked: 'ja', trip: { leg: 'A-B', dir: 1, dist: 99999, drawn: -5, status: 'sailing', event: { kind: 'kraken' } },
    };
    const f = new BaseSim();
    expect(applySave(f, raw)).toBe(true);
    expect(f.voyage.node).toBe('A');
    expect(f.voyage.visited).toEqual(['A', 'B']);
    expect(f.voyage.legsDone).toEqual(['A-B']);
    expect(f.voyage.plan).toEqual(voyagePlan(5));
    expect(f.voyage.drive).toBe('cruise');
    expect(f.voyage.wrecksSeen).toBeLessThanOrEqual(TUNING.travel.legs.length);
    expect(f.voyage.trip).toMatchObject({ leg: 'A-B', dist: 640, drawn: 0, event: { kind: 'calm' } });

    // Teilstück hängt nicht am Knoten → verworfen
    raw.voyage = { ...raw.voyage, node: 'C', visited: ['A', 'C'], trip: { leg: 'B-D', dist: 10, status: 'sailing' } };
    const g = new BaseSim();
    expect(applySave(g, raw)).toBe(true);
    expect(g.voyage.node).toBe('C');
    expect(g.voyage.trip).toBeNull();

    // Passage D–E ohne Passage-Daten vor dem Sieg in Mission 3 → verworfen (Etappe 3)
    raw.voyage = { ...raw.voyage, node: 'D', visited: ['A', 'D'], trip: { leg: 'D-E', dist: 10, status: 'sailing' } };
    const h = new BaseSim();
    expect(applySave(h, raw)).toBe(true);
    expect(h.voyage.trip).toBeNull();

    // Unsinn statt Reise → frischer Stand an A
    raw.voyage = 'kaputt';
    const k = new BaseSim();
    expect(applySave(k, raw)).toBe(true);
    expect(k.voyage.node).toBe('A');
  });
});

describe('M5 Speicher v5 – Fahrt in laufender Mission', () => {
  it('R45: Fahrt im Stand, aber Mission 2 läuft (Ruhe) → Fahrt verworfen, Wegpunkt bleibt', () => {
    const sim = wonSim();
    sim.voyage.depart('B', 'calm');
    steps(sim, 30 * 60);
    const raw = JSON.parse(JSON.stringify(serialize(sim, 0)));
    raw.missionId = 'm2';
    raw.missionsWon = ['m1']; // R2: Mission 2 nur nach dem Sieg in Mission 1
    raw.mission = { ...raw.mission, phase: 'calm', wavesDone: 0 };
    const f = new BaseSim();
    expect(applySave(f, raw)).toBe(true);
    expect(f.mission.phase).toBe('calm');
    expect(f.voyage.trip).toBeNull();
    expect(f.voyage.node).toBe('A');
  });
});

describe('M5 Speicher v5 – Ereignis-Zustände (Etappe 2, 11.1/11.3)', () => {
  /** bis zum angelegten Ereignis fahren */
  const toEvent = (sim: BaseSim, kind: 'wreck' | 'trader' | 'ambush') => {
    sim.voyage.depart('B', kind);
    sim.voyage.advance(10000);
    for (let i = 0; i < 60 * 60 && !(sim.voyage.trip!.status === 'event' && sim.voyage.trip!.event!.phase === 'active'); i++) steps(sim, 1);
    expect(sim.voyage.trip!.event!.phase).toBe('active');
  };
  it('R43: Wrack – angelegt geladen, genommene Teile fehlen, Treibgut am Haken liegt wieder am Platz', () => {
    const sim = wonSim();
    toEvent(sim, 'wreck');
    const ev = sim.voyage.trip!.event!;
    ev.taken.push('deck0');
    ev.hooked.push('drift1');
    const f = roundTrip(sim);
    expect(f.voyage.trip!.status).toBe('event');
    expect(f.voyage.trip!.event).toMatchObject({ kind: 'wreck', phase: 'active', taken: ['deck0'], hooked: [], seed: ev.seed });
    expect(f.voyage.held).toBe(true);
  });
  it('Review R3: nach „Weiterfahren“ gespeichert, Treibgut noch am Haken – bleibt zum Abliefern stehen (nicht verloren), Härtung', () => {
    const sim = wonSim();
    toEvent(sim, 'wreck');
    const ev = sim.voyage.trip!.event!;
    ev.taken.push('deck0');
    ev.hooked.push('drift0', 'drift1');
    expect(sim.voyage.continueTrip()).toBe(true);
    expect(sim.voyage.trip!.event!.phase).toBe('done');
    const f = roundTrip(sim);
    expect(f.voyage.trip!.event).toMatchObject({ kind: 'wreck', phase: 'done', taken: ['deck0'], hooked: ['drift0', 'drift1'] });
    // Härtung: unbekannte/doppelte/schon genommene IDs fallen weg
    const raw = JSON.parse(JSON.stringify(serialize(sim, 0)));
    raw.voyage.trip.event.hooked = ['drift0', 'drift0', 'deck0', 'xyz', 7];
    const g = new BaseSim();
    expect(applySave(g, raw)).toBe(true);
    expect(g.voyage.trip!.event!.hooked).toEqual(['drift0']);
  });
  it('R43: Händler – Zähler bleiben; Härtung: sold geklemmt, unbekannte Teile/Arten verworfen', () => {
    const sim = wonSim();
    toEvent(sim, 'trader');
    const ev = sim.voyage.trip!.event!;
    ev.sold = 2; ev.bought = true;
    let f = roundTrip(sim);
    expect(f.voyage.trip!.event).toMatchObject({ kind: 'trader', phase: 'active', sold: 2, bought: true, part: false });
    const raw = JSON.parse(JSON.stringify(serialize(sim, 0)));
    raw.voyage.trip.event.sold = 50;
    f = new BaseSim();
    expect(applySave(f, raw)).toBe(true);
    expect(f.voyage.trip!.event!.sold).toBe(TUNING.travel.trader.sellMax);
    raw.voyage.trip.event = { kind: 'wreck', taken: ['deck0', 'boom', 3, 'deck0'], phase: 'active' };
    f = new BaseSim();
    expect(applySave(f, raw)).toBe(true);
    expect(f.voyage.trip!.event!.taken).toEqual(['deck0']);
    raw.voyage.trip.event = { kind: 'drache', phase: 'active' };
    f = new BaseSim();
    expect(applySave(f, raw)).toBe(true);
    expect(f.voyage.trip!.event!.kind).toBe('calm');
    expect(f.voyage.trip!.status).not.toBe('event');
  });
  it('R43/8.3: Hinterhalt im Checkpoint – Nebenwelle (side) und Ereignis aktiv, Herz ≥ 1; ohne Ergebnis bleibt die Fahrt beigedreht', () => {
    const sim = wonSim();
    toEvent(sim, 'ambush');
    sim.mission.phase = 'warning';
    sim.mission.side = { kind: 'ambush', dirOffset: 90, reward: 'turret:glut', prev: 'won' };
    sim.checkpoint = JSON.parse(JSON.stringify(serialize(sim, 0)));
    sim.mission.phase = 'attack';
    const f = roundTrip(sim);
    expect(f.mission.phase).toBe('warning');
    expect(f.mission.side).toMatchObject({ kind: 'ambush', dirOffset: 90, reward: 'turret:glut', prev: 'won' });
    expect(f.voyage.trip!.status).toBe('event');
    expect(f.voyage.trip!.event).toMatchObject({ kind: 'ambush', phase: 'active', outcome: '' });
    // ungültige Lage/Belohnung → verworfen bzw. auf erlaubte Werte
    const raw = JSON.parse(JSON.stringify(serialize(sim, 0)));
    raw.checkpoint.mission.side = { kind: 'ambush', dirOffset: 45, reward: 'rakete', prev: 'won' };
    const g = new BaseSim();
    expect(applySave(g, raw)).toBe(true);
    // Review R8: die Nebenwelle bleibt beim Härten erhalten (sonst wäre der Test leer)
    expect(g.mission.side).not.toBeNull();
    expect(g.mission.side).toBeDefined();
    expect(TUNING.travel.ambush.dirOffsets).toContain(g.mission.side!.dirOffset);
    expect(TUNING.travel.ambush.rewardPool).toContain(g.mission.side!.reward);
  });
  it('Zugsegel überlebt Speichern/Laden (learned/done) und wirkt nach dem Laden auf den Antrieb', () => {
    const sim = wonSim();
    sim.progress.learn('sail', 1); sim.progress.complete('sail', 1);
    const f = roundTrip(sim);
    expect(f.progress.done.sail).toBe(1);
    f.voyage.depart('B', 'calm');
    steps(f, 1);
    expect(f.voyage.rateMul).toBeCloseTo(0.8, 9);
  });
});
