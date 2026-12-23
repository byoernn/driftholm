import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { BaseSim } from '../../src/systems/base';
import { Voyage, departBlock, driveSpeed, estimateLeg, legBetween, legOpen, planKindsValid, planStats, planValid, voyagePlan, legUnlocked } from '../../src/systems/voyage';

/** M5 Etappe 1: Reise-Modul (Spezifikation M5-reisen.md 4, 5.2, 10, 11). */
const H = TUNING.physics.fixedStep;
const D = TUNING.travel.drive, K = TUNING.travel.dock;

/** Sim mit vollem Speicher und gesperrter Erzeugung (nur Grundstrom), Fahrt bis zur Ankunft; liefert Zeiten je Abschnitt */
function sail(sim: BaseSim, maxS = 600) {
  const v = sim.voyage;
  const t = { undocking: 0, sailing: 0, event: 0, docking: 0 };
  for (let i = 0; i < maxS / H && v.trip; i++) {
    const st = v.trip.status;
    sim.beginStep(H); sim.endStep(H);
    t[st] += H;
  }
  return t;
}

describe('M5 Reise (Etappe 1)', () => {
  it('R1: frischer Stand an A, Plan regelgerecht (5.2), erreichbar B und C', () => {
    const v = new Voyage();
    expect(v.node).toBe('A');
    expect(v.visited).toEqual(['A']);
    expect(planValid(v.plan)).toBe(true);
    // M7: Sturmgut ('cargo') gibt es nur auf dem Sturmblatt
    for (const [id, e] of Object.entries(v.plan)) {
      // M9: Steigfund ('updraft') nur auf dem Glutblatt
      const sh = TUNING.travel.legs.find((l) => l.id === id)!.sheet;
      expect(sh === 'storm' ? ['trader', 'ambush', 'calm', 'cargo'] : sh === 'ember' ? ['wreck', 'trader', 'ambush', 'calm', 'updraft'] : ['wreck', 'trader', 'ambush', 'calm']).toContain(e!.kind);
      expect(e!.at).toBeGreaterThanOrEqual(TUNING.travel.plan.eventAtMin);
      expect(e!.at).toBeLessThanOrEqual(TUNING.travel.plan.eventAtMax);
    }
    expect(v.reachable().sort()).toEqual(['B', 'C']);
  });

  it('Plan deterministisch (gleicher Seed → gleicher Plan) für Seeds 1–1000, regelgerecht', () => {
    for (let s = 1; s <= 1000; s++) {
      const a = voyagePlan(s);
      expect(planValid(a)).toBe(true);
      expect(voyagePlan(s)).toEqual(a);
    }
    expect(voyagePlan(1)).not.toEqual(voyagePlan(2));
  });

  it('Teilstücke: D–E (Passage, Mission 3) ab Etappe 3 offen, E–F erst nach Sieg M3 (M7 legUnlocked); Netz wie Tabelle 5.1', () => {
    expect(legOpen(legBetween('D', 'E')!)).toBe(true);
    expect(legUnlocked(legBetween('E', 'F')!, ['m1', 'm2'])).toBe(false);
    expect(legUnlocked(legBetween('E', 'F')!, ['m1', 'm2', 'm3'])).toBe(true);
    for (const id of ['A-B', 'A-C', 'B-C', 'B-D', 'C-D']) expect(legOpen(TUNING.travel.legs.find((l) => l.id === id)!)).toBe(true);
    expect(legBetween('A', 'D')).toBeNull();
    expect(legBetween('B', 'A')!.id).toBe('A-B');
  });

  it('Antrieb: Versorgung → Geschwindigkeit, Grundfahrt 4 m/s bei Versorgung 0', () => {
    expect(driveSpeed('cruise', 1)).toBe(8);
    expect(driveSpeed('cruise', 0)).toBe(4);
    expect(driveSpeed('cruise', 0.5)).toBe(6);
    expect(driveSpeed('full', 1)).toBe(12);
    expect(driveSpeed('drift', 1)).toBe(4);
  });

  it('R3: Schätzung A→B 640 m, 80 s, 80 E; Speicher 0 → Abdeckung und Grundfahrt-Zeit, nie gesperrt', () => {
    const full = estimateLeg(640, 'cruise', 500, 0);
    expect(full).toMatchObject({ length: 640, time: 80, cost: 80, coverage: 1, drift: false });
    const part = estimateLeg(640, 'cruise', 40, 0);
    expect(part.drift).toBe(true);
    expect(part.coverage).toBeCloseTo(320 / 640, 6);
    expect(part.time).toBeCloseTo(40 + 320 / 4, 6);
    const empty = estimateLeg(640, 'cruise', 0, 0.5);
    expect(empty.coverage).toBe(0);
    expect(empty.time).toBeCloseTo(640 / 6, 6);
    // Einnahme trägt den Antrieb ganz → keine Grundfahrt
    expect(estimateLeg(640, 'cruise', 0, 2).drift).toBe(false);
  });

  it('Ablegen gesperrt: Mission läuft / nicht auf der Heimatinsel / unterwegs', () => {
    expect(departBlock({ phase: 'calm', onHome: true, trip: false })).toBe('Erst die Mission abschließen');
    expect(departBlock({ phase: 'attack', onHome: true, trip: false })).toBe('Erst die Mission abschließen');
    expect(departBlock({ phase: 'won', onHome: false, trip: false })).toBe('Erst auf die eigene Insel zurück');
    expect(departBlock({ phase: 'won', onHome: true, trip: true })).toBe('Unterwegs');
    expect(departBlock({ phase: 'won', onHome: true, trip: false })).toBe('');
  });

  it('R8: A–B voll versorgt: Fahrt 640 m in 80 s, 1,0 E/s im Kreis Wartung, 80 E; Ab-/Anlegen je 8 s; Ankunft markiert B', () => {
    const sim = new BaseSim();
    sim.mission.phase = 'won';
    sim.setEnergy(sim.capacity);
    const v = sim.voyage;
    expect(v.depart('B', 'calm')).toBe(true);
    expect(v.events.map((e) => e.kind)).toEqual(['undock']);
    let users = 0, demand = 0;
    const t = { undocking: 0, sailing: 0, event: 0, docking: 0 };
    for (let i = 0; i < 200 / H && v.trip; i++) {
      const st = v.trip.status;
      sim.beginStep(H); sim.endStep(H);
      t[st] += H;
      if (st === 'sailing' && v.trip?.status === 'sailing' && v.trip.ramp >= 1) { users = Math.max(users, sim.circles[2].users ? 1 : 0); demand = v.trip.demand; }
      sim.setEnergy(sim.capacity);
    }
    expect(t.undocking).toBeCloseTo(K.undockTime, 1);
    expect(t.docking).toBeCloseTo(K.dockTime, 1);
    // Rampe 6 s aus dem Ablegen: Fahrt beginnt mit voller Geschwindigkeit nach accelTime – Ablegen dauert länger als die Rampe
    expect(t.sailing).toBeGreaterThan(78);
    expect(t.sailing).toBeLessThan(82);
    expect(demand).toBeCloseTo(1.0, 2);
    expect(users).toBeGreaterThanOrEqual(1);
    expect(v.node).toBe('B');
    expect(v.visited).toEqual(['A', 'B']);
    expect(v.legsDone).toEqual(['A-B']);
    expect(v.events.map((e) => e.kind)).toEqual(['undock', 'sailing', 'docking', 'arrived']);
  });

  it('R8: gezogene Energie 80 ± 3 E (voller Speicher, ohne Nachfüllen)', () => {
    const sim = new BaseSim();
    sim.mission.phase = 'won';
    sim.setEnergy(sim.capacity);
    sim.voyage.depart('B', 'calm');
    let drawn = 0;
    for (let i = 0; i < 200 / H && sim.voyage.trip; i++) { sim.beginStep(H); sim.endStep(H); if (sim.voyage.trip) drawn = sim.voyage.trip.drawn; }
    expect(drawn).toBeGreaterThan(77);
    expect(drawn).toBeLessThan(83);
  });

  it('R9: Speicher 0, nur Grundstrom – nie langsamer als 4 m/s − 1 %, kommt an', () => {
    const sim = new BaseSim();
    for (let i = 0; i < sim.sockets.length; i++) sim.demolish(i, { instant: true });
    sim.mission.phase = 'won';
    sim.setEnergy(0);
    sim.voyage.depart('C', 'calm');
    let minV = Infinity;
    for (let i = 0; i < 400 / H && sim.voyage.trip; i++) {
      sim.beginStep(H); sim.endStep(H);
      const tr = sim.voyage.trip;
      if (tr && tr.status === 'sailing' && tr.ramp >= 1) minV = Math.min(minV, tr.speed);
    }
    expect(sim.voyage.trip).toBeNull();
    expect(sim.voyage.node).toBe('C');
    expect(minV).toBeGreaterThanOrEqual(D.drift.speed * 0.99);
  });

  it('R13/R16: Rückfahrt B→A ohne Ereignis, Kosten wie hin', () => {
    const sim = new BaseSim();
    sim.mission.phase = 'won';
    sim.setEnergy(sim.capacity);
    sim.voyage.depart('B', 'calm');
    expect(sim.voyage.trip!.event).toMatchObject({ kind: 'calm', at: sim.voyage.plan['A-B']!.at });
    sail(sim);
    sim.setEnergy(sim.capacity);
    sim.voyage.depart('A');
    expect(sim.voyage.trip!.event).toBeNull();
    expect(sim.voyage.estimateTo('B', 500, 0)).toBeNull();
    let drawn = 0;
    for (let i = 0; i < 200 / H && sim.voyage.trip; i++) { sim.beginStep(H); sim.endStep(H); if (sim.voyage.trip) drawn = sim.voyage.trip.drawn; }
    expect(drawn).toBeGreaterThan(77);
    expect(drawn).toBeLessThan(83);
  });

  it('Lage der Ankerinseln: remaining fällt ab der Fahrt stetig und endet bei 0', () => {
    const sim = new BaseSim();
    sim.mission.phase = 'won';
    sim.setEnergy(sim.capacity);
    const v = sim.voyage;
    v.depart('B', 'calm');
    let lastRem = Infinity;
    let mono = true;
    for (let i = 0; i < 200 / H && v.trip; i++) {
      sim.beginStep(H); sim.endStep(H);
      if (!v.trip) break;
      if (v.trip.status === 'undocking') continue;
      const r = v.remaining();
      if (r > lastRem + 1e-9) mono = false;
      lastRem = r;
    }
    expect(mono).toBe(true);
    expect(lastRem).toBeLessThan(0.05);
  });

  it('advance (Debug) springt nicht über das Ende; Antrieb zieht nicht beim Ab-/Anlegen', () => {
    const sim = new BaseSim();
    sim.mission.phase = 'won';
    const v = sim.voyage;
    v.depart('B', 'calm');
    expect(v.driveActive).toBe(false);
    v.advance(10000);
    expect(v.trip!.status).toBe('sailing');
    expect(v.trip!.dist).toBeLessThan(640);
    expect(v.driveActive).toBe(true);
  });

  it('Zeitskala: 3× gleiche Strecke wie 1× (feste Schritte)', () => {
    // Die Fahrt hängt nur an Simulationsschritten – Zeitlupe/Schnell ändern nur, wie viele Schritte je Echtzeit-Bild laufen
    const run = () => { const s = new BaseSim(); s.mission.phase = 'won'; s.setEnergy(s.capacity); s.voyage.depart('B', 'calm'); for (let i = 0; i < 1800; i++) { s.beginStep(H); s.endStep(H); } return s.voyage.trip!.dist; };
    expect(run()).toBe(run());
  });
});

describe('M5 Reise (Etappe 2): Fahrplan, Beidrehen, Weiterfahren, Zugsegel', () => {
  const P = TUNING.travel.plan;
  it('5.2: Pläne der Seeds 1–1000 halten die Regeln (≤ 1 Hinterhalt und ≥ 1 Wrack je Weg, jede Art ≥ 1×), Zeitpunkte wie Etappe 1', () => {
    for (let s = 1; s <= 1000; s++) {
      const p = voyagePlan(s);
      expect(planValid(p)).toBe(true);
      const kinds = Object.fromEntries(Object.entries(p).map(([k, e]) => [k, e!.kind]));
      expect(planKindsValid(kinds)).toBe(true);
      for (const path of P.paths) {
        expect(path.filter((l) => kinds[l] === 'ambush').length).toBeLessThanOrEqual(P.maxAmbushPerPath);
        expect(path.filter((l) => kinds[l] === 'wreck').length).toBeGreaterThanOrEqual(P.minWreckPerPath);
      }
      for (const k of ['wreck', 'trader', 'ambush']) expect(Object.values(kinds)).toContain(k);
      for (const [leg, e] of Object.entries(p)) expect(TUNING.travel.legs.find((l) => l.id === leg)!.pool![e!.kind as 'wreck']).toBeGreaterThan(0);
    }
  });
  it('Rückfall-Plan ist regelgerecht; Regelverstoß wird erkannt', () => {
    expect(planKindsValid(P.fallback)).toBe(true);
    expect(planKindsValid({ ...P.fallback, 'A-B': 'ambush', 'B-D': 'ambush' })).toBe(false);
    expect(planKindsValid({ ...P.fallback, 'A-C': 'trader', 'C-D': 'trader' })).toBe(false);
    let fb = 0;
    for (let s = 1; s <= 1000; s++) { voyagePlan(s); if (planStats.fallback) fb++; }
    expect(fb).toBeLessThanOrEqual(10);
  });
  it('R14/R15: Erstbefahrung → Ereignis aus dem Plan; Beidrehen bei at·Länge, Bremsen heaveTime, angelegt nach dockTime; Rückfahrt ohne Ereignis', () => {
    const sim = new BaseSim();
    sim.mission.phase = 'won';
    const v = sim.voyage;
    v.setSeed(1);
    expect(v.depart('B')).toBe(true);
    expect(v.trip!.event).toMatchObject({ kind: v.plan['A-B']!.kind, at: v.plan['A-B']!.at, phase: 'pending' });
    let heaveAt = -1, activeAt = -1, t = 0;
    for (let i = 0; i < 300 / H && v.trip && activeAt < 0; i++) {
      sim.setEnergy(sim.capacity);
      sim.beginStep(H); sim.endStep(H); t += H;
      for (const e of v.events) if (e.kind === 'heave') heaveAt = t;
      if (v.trip?.event?.phase === 'active' && activeAt < 0) activeAt = t;
      v.events.length = 0;
    }
    expect(heaveAt).toBeGreaterThan(0);
    expect(v.held).toBe(true);
    expect(v.trip!.status).toBe('event');
    expect(v.trip!.speed).toBe(0);
    // Bremsen (heaveTime) und Anlegen des Besuchers (dockTime) laufen gleichzeitig
    expect(activeAt - heaveAt).toBeCloseTo(Math.max(P.heaveTime, TUNING.travel.dock.dockTime), 0);
    expect(Math.abs(v.trip!.dist / v.trip!.length - v.plan['A-B']!.at)).toBeLessThan(0.1);
    expect(v.continueBlock()).toBe('');
    expect(v.continueTrip()).toBe(true);
    expect(v.trip!.status).toBe('sailing');
    expect(v.trip!.event!.phase).toBe('done');
    for (let i = 0; i < 300 / H && v.trip; i++) { sim.setEnergy(sim.capacity); sim.beginStep(H); sim.endStep(H); }
    expect(v.node).toBe('B');
    expect(v.wrecksSeen).toBe(v.plan['A-B']!.kind === 'wreck' ? 1 : 0);
    v.depart('A');
    expect(v.trip!.event).toBeNull();
  });
  it('Hinterhalt: kein Weiterfahren während des Kampfs; nach dem Ende Weiterfahrt nach resumeDelay von selbst', () => {
    const sim = new BaseSim();
    sim.mission.phase = 'won';
    const v = sim.voyage;
    v.depart('B', 'ambush');
    v.advance(10000);
    for (let i = 0; i < 120 / H && v.trip!.status !== 'event'; i++) { sim.beginStep(H); sim.endStep(H); }
    expect(v.events.some((e) => e.kind === 'heave')).toBe(true);
    for (let i = 0; i < 20 / H; i++) { sim.beginStep(H); sim.endStep(H); }
    expect(v.continueBlock()).toBe('Hinterhalt läuft');
    expect(v.continueTrip()).toBe(false);
    v.ambushEnded('won');
    expect(v.trip!.event!.outcome).toBe('won');
    for (let i = 0; i < (TUNING.travel.ambush.resumeDelay + 0.5) / H; i++) { sim.beginStep(H); sim.endStep(H); }
    expect(v.trip!.status).toBe('sailing');
  });
  it('R16: Ruhestrecke (calm) dreht nicht bei; forceEvent nur unterwegs', () => {
    const sim = new BaseSim();
    sim.mission.phase = 'won';
    const v = sim.voyage;
    expect(v.forceEvent('wreck')).toBe(false);
    v.depart('B', 'calm');
    for (let i = 0; i < 200 / H && v.trip; i++) { sim.setEnergy(sim.capacity); sim.beginStep(H); sim.endStep(H); expect(v.trip?.status ?? 'x').not.toBe('event'); }
    expect(v.node).toBe('B');
    v.depart('A');
    v.advance(100);
    expect(v.forceEvent('trader')).toBe(true);
    expect(v.trip!.status).toBe('event');
  });
  it('R21/5.4: Zugsegel senkt den Antriebs-Bedarf um 20 % je Stufe (rateMul aus dem Fortschritt)', () => {
    const sim = new BaseSim();
    sim.mission.phase = 'won';
    sim.voyage.depart('B', 'calm');
    sim.beginStep(H); sim.endStep(H);
    expect(sim.voyage.rateMul).toBe(1);
    sim.progress.learn('sail', 1); sim.progress.complete('sail', 1);
    sim.beginStep(H); sim.endStep(H);
    expect(sim.voyage.rateMul).toBeCloseTo(1 - TUNING.progress.kniffe.sail.rateCut, 9);
    expect(sim.voyage.rate).toBeCloseTo(TUNING.travel.drive.cruise.rate * 0.8, 9);
  });
});

