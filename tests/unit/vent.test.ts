import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { BaseSim } from '../../src/systems/base';
import { CombatSim, type CombatWorld } from '../../src/systems/combat';
import { applySave, serialize } from '../../src/systems/save';
import { buildingStats, ventFullOutput } from '../../src/systems/types';
import { usesHold } from '../../src/systems/interact';
import { isVentMission, m6WindMean, missionWaves } from '../../src/systems/mission';

/**
 * M9 Stufe 2 (docs/specs/M9-glutriff.md 6, 4.3, 15; A9, A10, A13): Steigschlot – Werte, Klappe (1,5 s, zu ⇒ keine Säule/Glocke,
 * × 0,5), außerhalb 0,3 E/s ohne Säule, höchstens 2, Speichern; Glocke (Bomben-Fall × 0,45), Steigstoß (Zeitplan, Kick), Mission 6.
 */
const H = TUNING.physics.fixedStep;
const V = TUNING.build.buildings.vent, P = TUNING.ember.pulse, G = TUNING.build.glut;
const steps = (sim: BaseSim, n: number) => { for (let i = 0; i < n; i++) { sim.beginStep(H); sim.endStep(H); } };
const flat = (): CombatWorld => ({ groundAt: (x, z) => (Math.hypot(x, z) <= 30 ? 0 : null), heartBase: 0, socketBase: () => 0 });
const atJ = () => {
  const sim = new BaseSim();
  sim.missionsWon.push('m1', 'm2', 'm3', 'm4', 'm5');
  sim.voyage.node = 'J'; sim.voyage.visited.push('B', 'D', 'E', 'G', 'H', 'I', 'J');
  sim.setEnergy(50);
  return sim;
};
const SOCK = 6;

describe('M9 Steigschlot: Werte (6.2, A13)', () => {
  it('Kristall/Glut: Kosten, Bauzeit, HP, Erzeugung offen/zu, Säule, Glocke', () => {
    const c = buildingStats('vent', 'crystal'), g = buildingStats('vent', 'glut');
    expect(c.cost).toBe(40); expect(c.buildTime).toBe(9); expect(c.hp).toBe(220); expect(g.hp).toBe(330);
    expect(c.output).toBeCloseTo(1.6, 9); expect(g.output).toBeCloseTo(2.2, 9);
    expect(ventFullOutput('glut')).toBeCloseTo(2.2, 9);
    expect(c.output * V.closedMul).toBeCloseTo(0.8, 9); expect(g.output * V.closedMul).toBeCloseTo(1.1, 9);
    expect(V.column.core * G.pylonRadiusMul).toBeCloseTo(10.4, 9); expect(V.column.outer * G.pylonRadiusMul).toBeCloseTo(20.8, 9);
    expect(V.bell).toBe(17); expect(Math.round(V.bell * G.pylonRadiusMul)).toBe(22);
    expect(V.maxCount).toBe(2);
    expect(V.buildable).toBe(true);
  });

  it('höchstens 2 Steigschlote', () => {
    const sim = atJ();
    expect(sim.build(4, 'vent', 'crystal', { instant: true, free: true })).toBe(true);
    expect(sim.build(5, 'vent', 'glut', { instant: true, free: true })).toBe(true);
    expect(sim.build(6, 'vent', 'crystal', { instant: true, free: true })).toBe(false);
    expect(sim.buildRefusal(6, 'vent', 'crystal', { free: true })).toBe('maxCount');
  });
});

describe('M9 Steigschlot: Erzeugung und Klappe (6.2, 6.3, A13)', () => {
  it('im Glutriff offen 1,6 E/s mit Säule und Glocke; Klappe zu in 1,5 s ⇒ × 0,5, keine Säule, keine Glocke', () => {
    const sim = atJ();
    sim.build(SOCK, 'vent', 'crystal', { instant: true, free: true });
    // nach dem Bau baut sich die Säule in toggleTime auf (Klappe öffnet)
    steps(sim, 2);
    const s = sim.sockets[SOCK];
    expect(s.open).toBe(true); expect(s.flap).toBeLessThan(0.1);
    steps(sim, Math.round(V.toggleTime / H));
    expect(s.flap).toBe(1);
    expect(sim.ventOutput(s)).toBeCloseTo(1.6, 9);
    const col = sim.ember.columns.slice(0, sim.ember.count).find((c) => c.kind === 'vent' && c.on)!;
    expect(col).toBeDefined();
    expect(col.x).toBeCloseTo(s.x, 6); expect(col.core).toBe(V.column.core); expect(col.outer).toBe(V.column.outer);
    expect(col.bottom).toBe(V.column.bottom); expect(col.top).toBe(V.column.top);
    expect(sim.ember.bells.some((b) => b.on && b.r === V.bell)).toBe(true);
    // Herzstein liegt in der Glocke (Sockel 14 m von der Mitte): Bomben über dem Herzstein fallen × 0,45
    expect(sim.ember.bombGravMul(0, 20, 0)).toBeCloseTo(TUNING.ember.thermal.bombGravMul, 9);
    expect(sim.toggleVent(SOCK)).toBe(true);
    expect(sim.ventToggles).toBe(1);
    expect(sim.events.some((e) => e.kind === 'ventFlap' && !e.open)).toBe(true);
    steps(sim, Math.round(V.toggleTime * 0.5 / H));
    expect(s.flap).toBeGreaterThan(0.4); expect(s.flap).toBeLessThan(0.6);
    expect(sim.ventOutput(s)).toBeGreaterThan(0.8); expect(sim.ventOutput(s)).toBeLessThan(1.6);
    steps(sim, Math.round(V.toggleTime * 0.5 / H) + 2);
    expect(s.flap).toBe(0);
    expect(sim.ventOutput(s)).toBeCloseTo(0.8, 9);
    expect(sim.ember.columns.slice(0, sim.ember.count).some((c) => c.kind === 'vent' && c.on)).toBe(false);
    expect(sim.ember.bells.some((b) => b.on)).toBe(false);
    expect(sim.ember.bombGravMul(s.x, 20, s.z)).toBe(1);
    // wieder auf
    sim.toggleVent(SOCK, true);
    steps(sim, Math.round(V.toggleTime / H) + 2);
    expect(s.flap).toBe(1);
    expect(sim.ember.bells.some((b) => b.on)).toBe(true);
  });

  it('außerhalb des Glutriffs 0,3 E/s (Glut × 1,375), keine Säule; Produktion zählt als Einnahme', () => {
    const sim = new BaseSim();
    sim.build(SOCK, 'vent', 'crystal', { instant: true, free: true });
    sim.build(4, 'vent', 'glut', { instant: true, free: true });
    steps(sim, 2);
    expect(sim.ventOutput(sim.sockets[SOCK])).toBeCloseTo(0.3, 9);
    expect(sim.ventOutput(sim.sockets[4])).toBeCloseTo(0.3 * 1.375, 9);
    expect(sim.ember.count === 0 || sim.ember.columns.slice(0, sim.ember.count).every((c) => !c.on)).toBe(true);
    const base = TUNING.energy.baseIncome;
    expect(sim.productionRate()).toBeCloseTo(base + 0.3 + 0.3 * 1.375, 9);
  });

  it('Bedienung: Steigschlot nutzt Tippen/Halten (wie Pylon)', () => {
    const sim = atJ();
    sim.build(SOCK, 'vent', 'crystal', { instant: true, free: true });
    expect(usesHold(sim.sockets[SOCK])).toBe(true);
    expect(sim.toggleVent(3)).toBe(false);
  });
});

describe('M9 Steigschlot: Speichern (15.2, 15.4, A28)', () => {
  it('Klappe zu bleibt zu; fehlend ⇒ offen; dritter Schlot ⇒ Relikt in Truhe bzw. abgelegt', () => {
    const sim = atJ();
    sim.build(SOCK, 'vent', 'crystal', { instant: true, free: true });
    sim.build(4, 'vent', 'glut', { instant: true, free: true });
    sim.toggleVent(SOCK, false);
    steps(sim, 120);
    const d = JSON.parse(JSON.stringify(serialize(sim, 1))) as { sockets: Record<string, unknown>[] };
    const f = new BaseSim();
    expect(applySave(f, d)).toBe(true);
    expect(f.sockets[SOCK].open).toBe(false); expect(f.sockets[SOCK].flap).toBe(0);
    expect(f.sockets[4].open).toBe(true); expect(f.sockets[4].flap).toBe(1);
    // ohne Klappe ⇒ offen
    const so = d.sockets.find((q) => q.id === SOCK)!;
    delete so.open;
    const f2 = new BaseSim();
    expect(applySave(f2, d)).toBe(true);
    expect(f2.sockets[SOCK].open).toBe(true);
    // dritter Schlot (manipuliert) ⇒ nur zwei stehen
    const s7 = d.sockets.find((q) => q.id === 7)!;
    Object.assign(s7, { ...so, id: 7 });
    const f3 = new BaseSim();
    expect(applySave(f3, d)).toBe(true);
    expect(f3.sockets.filter((q) => q.type === 'vent').length).toBe(2);
  });
});

describe('M9 warme Glocke (6.2, A9, V4)', () => {
  /** Bombe aus 28 m über dem Inselgrund bei (x, z) – gemessene Fallzeit bis zum Boden und Vorhersage des Bombenkreises */
  const fall = (vent: boolean, x: number, z: number) => {
    const sim = atJ();
    if (vent) sim.build(SOCK, 'vent', 'crystal', { instant: true, free: true });
    const combat = new CombatSim(sim, flat());
    steps(sim, Math.round(V.toggleTime / H) + 2);
    combat.events = [];
    combat.dropBombAt(x, 28, z);
    const pred = (combat.events.find((e) => e.kind === 'bombDropped') as { fallTime: number }).fallTime;
    const b = combat.bombs.find((q) => q.alive)!;
    let t = 0;
    while (b.alive && t < 10) { sim.beginStep(H); combat.step(H); sim.endStep(H); t += H; }
    return { t, pred };
  };
  it('Bombe aus 28 m in der Glocke: Fallzeit 2,28 ± 0,05 s (ohne 1,53 s); der Bombenkreis zeigt sie', () => {
    // neben dem Herzstein (Herz-Collider nicht im Weg), innerhalb der Glocke des Schlots auf Sockel 6
    const S = TUNING.build.sockets[SOCK];
    const x = S.x * 0.35, z = S.z * 0.35;
    const a = fall(true, x, z), b = fall(false, x, z);
    console.log(`[M9 V4/A9] Fallzeit aus 28 m: Glocke ${a.t.toFixed(2)} s (Kreis ${a.pred.toFixed(2)} s), ohne ${b.t.toFixed(2)} s (Kreis ${b.pred.toFixed(2)} s)`);
    expect(Math.abs(a.t - 2.28)).toBeLessThanOrEqual(0.05);
    expect(Math.abs(b.t - 1.53)).toBeLessThanOrEqual(0.05);
    expect(Math.abs(a.pred - a.t)).toBeLessThanOrEqual(0.05);
    expect(Math.abs(b.pred - b.t)).toBeLessThanOrEqual(0.05);
  });
});

describe('M9 Steigstoß (4.3, A10)', () => {
  it('nur im Kampf (Stufe ≥ 2): Vorwarnung 2 s, Stoß 2 s, Pausen 16–24 s; höchstens maxVisible gleichzeitig', () => {
    const sim = atJ();
    steps(sim, 60 * 30);
    expect(sim.ember.level).toBe(1);
    expect(sim.ember.pulses).toBe(0);
    sim.mission.phase = 'attack';
    let maxBusy = 0, warnT = 0, blowT = 0;
    const firstBlow = new Map<string, number>();
    for (let i = 0; i < 60 * 120; i++) {
      steps(sim, 1);
      let busy = 0;
      for (let k = 0; k < sim.ember.count; k++) {
        const c = sim.ember.columns[k];
        if (c.pulse !== 'idle') busy++;
        if (c.pulse === 'warn') warnT += H;
        if (c.pulse === 'blow') { blowT += H; if (!firstBlow.has(c.id)) firstBlow.set(c.id, i); }
        expect(c.kind === 'updraft' && c.pulse !== 'idle').toBe(false);
      }
      maxBusy = Math.max(maxBusy, busy);
    }
    const n = sim.ember.pulses;
    expect(n).toBeGreaterThan(3);
    expect(maxBusy).toBeLessThanOrEqual(P.maxVisible);
    expect(warnT / n).toBeGreaterThan(P.warn - 0.2); expect(warnT / n).toBeLessThan(P.warn + 0.2);
    expect(blowT / n).toBeGreaterThan(P.duration - 0.3); expect(blowT / n).toBeLessThan(P.duration + 0.1);
  });

  it('Steigschlot-Säule stößt erst ab Stufe 3 (Schlusswelle)', () => {
    const sim = atJ();
    sim.build(SOCK, 'vent', 'crystal', { instant: true, free: true });
    sim.mission.phase = 'attack';
    for (let i = 0; i < 60 * 90; i++) {
      steps(sim, 1);
      const c = sim.ember.columns.slice(0, sim.ember.count).find((q) => q.kind === 'vent')!;
      expect(c.pulse).toBe('idle');
    }
  });

  it('Zeitplan deterministisch (Seed, Welle): zwei Läufe gleich', () => {
    const run = () => {
      const sim = atJ(); sim.mission.phase = 'attack';
      const out: number[] = [];
      for (let i = 0; i < 60 * 60; i++) { steps(sim, 1); for (let k = 0; k < sim.ember.count; k++) if (sim.ember.columns[k].kick) out.push(i * 100 + k); }
      return out;
    };
    expect(run()).toEqual(run());
  });

  it('Stoß verstärkt den Auftrieb (× mul nach Rampe) und wirft Bomben in der Säule +bombKick m/s zurück', () => {
    const sim = atJ();
    const combat = new CombatSim(sim, flat());
    sim.mission.phase = 'attack';
    steps(sim, 2);
    const id = sim.ember.forcePulse();
    expect(id).not.toBe('');
    const c = sim.ember.columns.slice(0, sim.ember.count).find((q) => q.id === id)!;
    const y = (c.bottom + c.top) / 2;
    // Bombe mitten in der Säule kurz vor dem Stoß
    let i = 0;
    while (c.pulse === 'warn' && i++ < 600) {
      if (c.pt >= P.warn - 3 * H && !combat.bombs.some((b) => b.alive)) combat.dropBombAt(c.x, y, c.z);
      sim.beginStep(H); combat.step(H); sim.endStep(H);
    }
    expect(c.pulse).toBe('blow');
    const b = combat.bombs.find((q) => q.alive)!;
    const vy0 = b.vy;
    sim.beginStep(H); combat.step(H); sim.endStep(H);
    expect(combat.bombKicks).toBe(1);
    expect(b.vy - vy0).toBeGreaterThan(P.bombKick - 1);
    // Auftrieb im Kern: nach rampIn × mul
    for (let k = 0; k < Math.ceil(P.rampIn / H) + 2; k++) steps(sim, 1);
    expect(sim.ember.frac(c.x, y, c.z, true) / sim.ember.frac(c.x, y, c.z)).toBeCloseTo(P.mul, 6);
    // Gleiter: verstärkt unterhalb boundsMaxY − ceilingDamp, darüber gedämpft (ohne Stoß-Faktor)
    const yHi = TUNING.glider.boundsMaxY - P.ceilingDamp + 2, yLo = Math.min(y, TUNING.glider.boundsMaxY - P.ceilingDamp - 10);
    const ce = sim.ember;
    expect(ce.gliderLift(c.x, yLo, c.z)).toBeGreaterThan(ce.frac(c.x, yLo, c.z) * TUNING.ember.thermal.glider.lift * 1.5);
    expect(ce.gliderLift(c.x, yHi, c.z)).toBeLessThanOrEqual(ce.frac(c.x, yHi, c.z) * TUNING.ember.thermal.glider.lift + 1e-9);
  });
});

describe('M9 Mission 6 „Schlotfeuer“ (6.4)', () => {
  it('Wellen W1–W4, Flaute je Welle, J ist Missionsort', () => {
    expect(isVentMission('m6')).toBe(true);
    expect(TUNING.missions.order).toContain('m6');
    expect(missionWaves('m6').length).toBe(4);
    expect(TUNING.travel.nodes.find((n) => n.id === 'J')!.mission).toBe('m6');
    expect(m6WindMean(0)).toBeCloseTo(0.45, 9);
    expect(m6WindMean(3)).toBeCloseTo(0.3, 9);
    expect(m6WindMean(9)).toBeCloseTo(0.3, 9);
  });
});
