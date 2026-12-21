import { describe, expect, it } from 'vitest';
import { TUNING, type EnergyCircle } from '../../src/config/tuning';
import { BaseSim, type SimEvent } from '../../src/systems/base';
import { CombatSim } from '../../src/systems/combat';
import { applySave, snapshot } from '../../src/systems/save';
import { menuRows } from '../../src/systems/buildingMenu';
import * as THREE from 'three/webgpu';
import { createTurretState, fireTurret } from '../../src/turret/turretLogic';
import { newAutoRuns, newAutoShot, stepAutoTurret, type AutoTurretCtx } from '../../src/turret/autoTurret';

/**
 * M3.1 – Energie im Kampf (Spezifikation docs/specs/M3-1-energie.md): Kreise, Vorrang, Schwellen, Einnahme-Teilung,
 * Teilversorgung der Kuppel, Ruhebetrieb, Auto-Wartung, Halten im Kampf, Gleiter-Nachbau, Vorwarnung, Speicherstand.
 * Reine Logik (BaseSim/CombatSim) – dieselben Module wie Spiel und Harness.
 */
const H = TUNING.physics.fixedStep;
const PR = TUNING.energy.priority;
const SHOT = TUNING.build.buildings.turret.energyPerShot;
const AUTO_INT = TUNING.turret.fireInterval * TUNING.combat.autoTurret.intervalMul;

/** Kampf-Sim; gen = Generator auf Sockel 6 (Kapazität 200, +1,2 E/s) */
function setup(opts: { gen?: boolean; phase?: 'attack' | 'calm' } = {}) {
  const sim = new BaseSim();
  if (opts.gen) sim.build(6, 'generator', 'crystal', { instant: true, free: true });
  sim.mission.phase = opts.phase ?? 'attack';
  const combat = new CombatSim(sim, { groundAt: (x, z) => (Math.hypot(x, z) <= 30 ? 0 : null), heartBase: 0, socketBase: () => 0 });
  return { sim, combat };
}

/** Automatik-Türme nachgebildet: wollen dauernd feuern; Freigabe nur, wenn Abwehr zahlen darf (wie autoTurret.ts) */
class Shooters {
  cd: number[];
  shots = 0;
  constructor(n: number) { this.cd = new Array(n).fill(0); }
  step(sim: BaseSim) {
    for (let i = 0; i < this.cd.length; i++) {
      this.cd[i] = Math.max(0, this.cd[i] - H);
      if (this.cd[i] > 0) continue;
      if (sim.canPayShot()) { sim.payShot(); this.cd[i] = AUTO_INT; this.shots++; }
      else sim.requestShot(H, AUTO_INT);
    }
  }
}

/** n Schritte im Spielablauf: beginStep → Türme → endStep */
function run(sim: BaseSim, seconds: number, shooters?: Shooters, each?: () => void) {
  const n = Math.round(seconds / H);
  for (let i = 0; i < n; i++) {
    sim.beginStep(H);
    shooters?.step(sim);
    each?.();
    sim.endStep(H);
  }
}

/** Mittel der Zuteilung (bezahlt) je Kreis über eine Zeit */
function meanGot(sim: BaseSim, seconds: number, shooters?: Shooters, each?: () => void): Record<EnergyCircle, number> {
  const sum = { defense: 0, shield: 0, maintenance: 0 };
  const n = Math.round(seconds / H);
  for (let i = 0; i < n; i++) {
    sim.beginStep(H);
    shooters?.step(sim);
    each?.();
    sim.endStep(H);
    for (const k of sim.circles) sum[k.circle] += k.paid;
  }
  return { defense: sum.defense / seconds, shield: sum.shield / seconds, maintenance: sum.maintenance / seconds };
}

/** Bau (Generator 45 E / 10 s; bei wenig Energie viel länger) hält Wartungsbedarf aufrecht */
function longBuild(sim: BaseSim, socket = 2) {
  sim.build(socket, 'generator', 'crystal', { free: false }) || (sim.addRelic('generator:crystal', 1), sim.build(socket, 'generator', 'crystal'));
}

describe('M3.1 Vorrang und Schwellen (E1)', () => {
  it('E1: Standard Abwehr vor; Schwellen 0 / 30 / 70 E bei Kapazität 200; Schild vor bzw. Wartung vor', () => {
    const { sim } = setup({ gen: true });
    // alle drei Kreise mit Verbrauchern (Nachbesserung 2, L4): Türme (vorgebaut), eingeschaltete Kuppel, laufende Reparatur
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    sim.damage(0, 50); sim.repair(0);
    sim.step(H);
    expect(sim.circles.map((k) => k.users)).toEqual([true, true, true]);
    expect(sim.priority).toBe('defense');
    expect(sim.capacity).toBe(200);
    const fl = () => Object.fromEntries(sim.circles.map((k) => [k.circle, sim.floorOf(k.circle)]));
    expect(fl()).toEqual({ defense: 0, shield: 30, maintenance: 70 });
    sim.setPriority('shield');
    expect(fl()).toEqual({ defense: 30, shield: 0, maintenance: 70 });
    sim.setPriority('maintenance');
    expect(fl()).toEqual({ defense: 30, shield: 70, maintenance: 0 });
    // weiterschalten: Wartung → Abwehr → Schild
    expect(sim.cyclePriority()).toBe('defense');
    expect(sim.cyclePriority()).toBe('shield');
    expect(sim.cyclePriority()).toBe('maintenance');
  });
  it('in Ruhe gelten keine Schwellen (M2-Verhalten)', () => {
    const { sim } = setup({ gen: true, phase: 'calm' });
    for (const c of ['defense', 'shield', 'maintenance'] as const) expect(sim.floorOf(c)).toBe(0);
  });
});

describe('M3.1 Verteilung (E3–E9)', () => {
  it('E3: reichlich Speicher (> 70 E) → jeder Kreis bekommt seinen vollen Bedarf', () => {
    const { sim } = setup({ gen: true });
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    longBuild(sim);
    sim.setEnergy(190);
    const sh = new Shooters(2);
    run(sim, 1, sh);
    const s0 = sim.stored;
    let produced = 0;
    const got = meanGot(sim, 3, sh, () => { /* */ });
    produced = sim.income * 3;
    // Abzug = Summe der Bedarfe: Schild 1 E/s, Bau 45 E / 10 s, 2 Automaten
    expect(got.shield).toBeCloseTo(1, 2);
    expect(got.maintenance).toBeCloseTo(45 / 10, 2);
    expect(got.defense).toBeGreaterThan(2 * SHOT / AUTO_INT - 0.15);
    expect(s0 - sim.stored).toBeCloseTo((got.defense + got.shield + got.maintenance) * 3 - produced, 0);
  });
  it('E4: Speicher 50 E (< 70), Bilanz negativ → Bau zieht nicht aus dem Speicher, läuft aber mit dem Wartungsanteil', () => {
    const { sim } = setup({ gen: true });
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    sim.setEnergy(50);
    const sh = new Shooters(2);
    run(sim, 1, sh);
    longBuild(sim);
    run(sim, 1, sh);
    const p0 = sim.sockets[2].progress;
    const got = meanGot(sim, 4, sh);
    expect(sim.netSmoothed).toBeLessThan(0);
    expect(sim.sockets[2].progress).toBeGreaterThan(p0);
    // Wartung lebt nur von ihrem Einnahme-Anteil (≤ 1/6 der Einnahme 1,7 E/s)
    expect(got.maintenance).toBeGreaterThan(0.05);
    expect(got.maintenance).toBeLessThanOrEqual(sim.income / 6 + 0.02);
  });
  it('E5: 0 E, nur Grundstrom, Bedarf in allen Kreisen, Abwehr vor → 0,25 / 0,167 / 0,083 E/s', () => {
    const { sim } = setup();
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    longBuild(sim);
    sim.setEnergy(0);
    const sh = new Shooters(2);
    run(sim, 8, sh);
    const got = meanGot(sim, 10, sh);
    expect(Math.abs(got.defense - 0.25)).toBeLessThan(0.01);
    expect(Math.abs(got.shield - 0.5 * 2 / 6)).toBeLessThan(0.01);
    expect(Math.abs(got.maintenance - 0.5 / 6)).toBeLessThan(0.01);
  });
  it('E6: Wasserstand – Wartung ohne Bedarf → Abwehr 0,30, Schild 0,20 E/s', () => {
    const { sim } = setup();
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    sim.setEnergy(0);
    const sh = new Shooters(2);
    run(sim, 8, sh);
    const got = meanGot(sim, 10, sh);
    expect(Math.abs(got.defense - 0.3)).toBeLessThan(0.01);
    expect(Math.abs(got.shield - 0.2)).toBeLessThan(0.01);
    expect(got.maintenance).toBe(0);
  });
  it('E7: Kuppel bei leerem Speicher bleibt an; supply = got/Bedarf; nach 15 s: 100 HP unter der Kuppel bei supply 0,5 → −70 HP', () => {
    const { sim, combat } = setup();
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    sim.setEnergy(0);
    const evs: SimEvent[] = [];
    for (let i = 0; i < Math.round(15 / H); i++) { sim.step(H); evs.push(...sim.events); sim.events = []; }
    const p = sim.sockets[3];
    expect(p.on).toBe(true);
    expect(evs.some((e) => (e.kind as string) === 'pylonAutoOff')).toBe(false);
    const sh = sim.circle('shield');
    expect(Math.abs(p.supply - sh.got / sh.demand)).toBeLessThan(0.05);
    expect(p.supply).toBeCloseTo(0.5, 1);
    const hp0 = sim.heartHp;
    combat.applyDamage({ kind: 'heart' }, 100);
    expect(hp0 - sim.heartHp).toBeGreaterThan(68);
    expect(hp0 - sim.heartHp).toBeLessThan(72);
  });
  it('kein Aussetzer bei 0 E: Kuppel teilversorgt ab dem ersten Moment; Dämpfung vorgestreckt und aus dem Schild-Anteil getilgt', () => {
    const mk = () => {
      const { sim, combat } = setup();
      sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
      longBuild(sim);
      sim.setEnergy(0);
      return { sim, combat };
    };
    const { sim, combat } = mk(), twin = mk().sim;
    // ab dem ersten Schritt: Versorgung fällt nur geglättet auf den Einnahme-Anteil, nie auf 0 (kein Aussetzer)
    let minSup = 1;
    for (let i = 0; i < Math.round(6 / H); i++) { sim.step(H); twin.step(H); minSup = Math.min(minSup, sim.sockets[3].supply); }
    const P = TUNING.build.buildings.pylon;
    // Schild-Anteil der Einnahme: Gewicht 2 von 3 (Schild Rang 2, Wartung Rang 3) → 0,333 E/s bei 1 E/s Bedarf
    const share = TUNING.energy.baseIncome * PR.weights[1] / (PR.weights[1] + PR.weights[2]);
    expect(minSup).toBeGreaterThan(share / P.drain - 0.05);
    combat.applyDamage({ kind: 'heart' }, 100);
    const sh = sim.circle('shield');
    const debt = -sh.credit;
    expect(debt).toBeGreaterThan(0);
    expect(debt).toBeLessThanOrEqual(PR.creditCap);
    let n = 0, weaker = false;
    while (sh.credit < 0 && n < 60 / H) {
      sim.step(H); twin.step(H); n++;
      expect(sim.stored).toBeGreaterThanOrEqual(0);
      if (sim.sockets[3].supply < twin.sockets[3].supply - 0.05) weaker = true;
    }
    // Tilgung aus dem Schild-Anteil: Dauer ≈ Schuld / Anteil; währenddessen ist die Kuppel schwächer als ohne Schuld
    expect(n * H).toBeGreaterThan(0.8 * debt / share);
    expect(n * H).toBeLessThan(1.2 * debt / share + 0.2);
    expect(weaker).toBe(true);
    for (let i = 0; i < Math.round(5 / H); i++) { sim.step(H); twin.step(H); }
    expect(Math.abs(sim.sockets[3].supply - twin.sockets[3].supply)).toBeLessThan(0.02);
  });
  it('E8: keine Sackgasse – Kuppel an, Speicher 0, nur Grundstrom, Windrad wird fertig (≤ 20 E / 0,083 E/s + 5 %)', () => {
    const { sim } = setup();
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    sim.setEnergy(0);
    sim.addRelic('windmill:crystal', 1);
    expect(sim.build(2, 'windmill', 'crystal')).toBe(true);
    let t = 0;
    while (sim.sockets[2].state !== 'ready' && t < 400) { sim.step(H); t += H; }
    expect(sim.sockets[2].state).toBe('ready');
    expect(t).toBeLessThanOrEqual((20 / (0.5 / 6)) * 1.05);
  });
  it('E9: Automatik bei 0 E, Abwehr vor, Grundstrom allein: alle Kreise mit Bedarf → 1,0 Schuss/s; ohne Schild/Wartung 2,0', () => {
    for (const all of [true, false]) {
      const { sim } = setup();
      if (all) { sim.build(3, 'pylon', 'crystal', { instant: true, free: true }); longBuild(sim); }
      sim.setEnergy(0);
      const sh = new Shooters(2);
      run(sim, 8, sh);
      const n0 = sh.shots;
      run(sim, 20, sh);
      const rate = (sh.shots - n0) / 20;
      if (all) expect(Math.abs(rate - 1)).toBeLessThan(0.1);
      else expect(Math.abs(rate - 2)).toBeLessThan(0.1);
    }
  });
  it('E10 (Logik): Schild vor, Speicher 20 E (< 30) → Abwehr darf nicht zahlen (Notbetrieb), Grund „Schild“; Abwehr vor → zahlt', () => {
    const { sim } = setup({ gen: true });
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    sim.setEnergy(20);
    sim.setPriority('shield');
    sim.step(H);
    expect(sim.canPayShot()).toBe(false);
    expect(sim.starveReason()).toBe('shield');
    sim.setPriority('defense');
    expect(sim.canPayShot()).toBe(true);
    expect(sim.starveReason()).toBe(null);
  });
});

describe('M3.1 Ruhebetrieb, Auto-Wartung, Halten (E11–E14)', () => {
  it('E11: Ruhe → Kuppel zieht 0 E/s, nicht scharf; Vorwarnung → nach 2,0 s volle Dämpfung und 1 E/s', () => {
    const { sim, combat } = setup({ phase: 'calm' });
    sim.calmRules = true;
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    sim.setEnergy(80);
    run(sim, 1);
    expect(sim.drain).toBe(0);
    expect(sim.absorbEff(sim.sockets[3])).toBe(0);
    expect(combat.coveringPylon(0, 0)).toBe(-1);
    sim.mission.phase = 'warning';
    let t = 0;
    while (sim.absorbEff(sim.sockets[3]) < TUNING.build.buildings.pylon.absorb - 1e-9 && t < 5) { sim.step(H); t += H; }
    expect(Math.abs(t - TUNING.build.buildings.pylon.spinUp)).toBeLessThan(0.1);
    run(sim, 0.5);
    expect(sim.drain).toBeCloseTo(1, 6);
  });
  it('E12: Auto-Wartung in Ruhe repariert Türme ohne Eingabe; Herzstein nie automatisch; Ereignis „Wartung läuft“', () => {
    const { sim } = setup();
    sim.autoMaintenance = true;
    sim.setEnergy(100);
    sim.damage(0, 100);
    sim.heartHp = 600;
    run(sim, 0.5);
    expect(sim.sockets[0].repairing).toBe(true);
    expect(sim.sockets[0].held).toBe(true);
    sim.mission.phase = 'calm';
    sim.events = [];
    run(sim, 0.1);
    expect(sim.events.find((e) => e.kind === 'maintenanceStart')).toMatchObject({ buildings: 1, glider: false });
    run(sim, 30);
    expect(sim.sockets[0].hp).toBe(TUNING.build.buildings.turret.hp);
    expect(sim.heartRepairing).toBe(false);
    expect(sim.heartHp).toBe(600);
  });
  it('E13: im Kampf beschädigter Turm → automatischer Auftrag wartet (held +1); Menü „Reparieren“ → läuft sofort; Wartung vor → auch automatische', () => {
    const { sim } = setup();
    sim.autoMaintenance = true;
    sim.setEnergy(100);
    sim.damage(0, 100);
    sim.damage(1, 100);
    run(sim, 0.2);
    expect(sim.circle('maintenance').held).toBe(2);
    const hp0 = sim.sockets[0].hp, hp1 = sim.sockets[1].hp;
    run(sim, 1);
    expect(sim.sockets[0].hp).toBe(hp0);
    // Menüzeile ist frei und startet ausdrücklich
    const row = menuRows(sim.sockets[0], sim).find((r) => r.id === 'repair')!;
    expect(row.enabled).toBe(true);
    expect(sim.repair(0)).toBe(true);
    run(sim, 1);
    expect(sim.sockets[0].hp).toBeGreaterThan(hp0);
    expect(sim.sockets[1].hp).toBe(hp1);
    expect(sim.circle('maintenance').held).toBe(1);
    sim.setPriority('maintenance');
    run(sim, 1);
    expect(sim.sockets[1].hp).toBeGreaterThan(hp1);
    expect(sim.circle('maintenance').held).toBe(0);
  });
  it('E14: Gleiter im Kampf zerstört → held, 0 E bis Wellenende; danach Nachbau 20,0 s, −30 E; Auftrag am Steg startet sofort', () => {
    const { sim } = setup({ gen: true });
    sim.setEnergy(150);
    sim.windOverride = 0;
    sim.glider = { state: 'rebuilding', hp: 0, rebuildLeft: TUNING.glider.rebuildTime };
    run(sim, 5);
    expect(sim.glider.held).toBe(true);
    expect(sim.circle('maintenance').paid).toBe(0);
    expect(sim.glider.rebuildLeft).toBe(TUNING.glider.rebuildTime);
    // Wellenende → Nachbau läuft automatisch
    sim.mission.phase = 'calm';
    sim.setEnergy(150);
    const inc = sim.productionRate();
    let n = 0;
    const e0 = sim.stored;
    while (sim.glider.state === 'rebuilding' && n < 3000) { sim.step(H); n++; }
    expect(Math.abs(n - TUNING.glider.rebuildTime / H)).toBeLessThanOrEqual(1);
    expect(e0 + n * H * inc - sim.stored).toBeCloseTo(30, 1);
    // im Kampf: ausdrücklicher Auftrag (Halten am Steg) startet sofort
    sim.mission.phase = 'attack';
    sim.glider = { state: 'rebuilding', hp: 0, rebuildLeft: TUNING.glider.rebuildTime };
    run(sim, 0.2);
    expect(sim.glider.held).toBe(true);
    expect(sim.orderGlider()).toBe(true);
    run(sim, 1);
    expect(sim.glider.held).toBe(false);
    expect(sim.glider.rebuildLeft).toBeLessThan(TUNING.glider.rebuildTime - 0.9);
  });
  it('beschädigter Gleiter am Steg: im Kampf wartend, bei „Wartung vor“ sofort', () => {
    const { sim } = setup();
    sim.setEnergy(80);
    sim.glider.hp = 50;
    run(sim, 1);
    expect(sim.glider.held).toBe(true);
    expect(sim.glider.hp).toBe(50);
    sim.setPriority('maintenance');
    run(sim, 1);
    expect(sim.glider.hp).toBeGreaterThan(50);
  });
});

describe('M3.1 Vorwarnung und Drosselung (E15, E16)', () => {
  /** konstante Bilanz −2 E/s ohne Einnahme: Wind 0, Grundstrom über Verbrauch kompensiert */
  function drainSim(prio: EnergyCircle = 'defense') {
    const { sim } = setup({ gen: true });
    sim.windOverride = 0;
    sim.setPriority(prio);
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    return sim;
  }
  it('E15: Bilanz −2 E/s, Speicher 100 → Wartungs-Vorwarnung bei 90 E, Drosselung bei 70 E, je einmal; Erholung erst über 74 E', () => {
    const sim = drainSim();
    // Einnahme 1,7 E/s (Grundstrom + Generator, Wind 0); Kuppel 1 E/s + Wartungs-Verbraucher 2,7 E/s → Bilanz −2 E/s
    let maint = 2.7;
    sim.setEnergy(110);
    const evs: SimEvent[] = [];
    let warnAt = -1, thrAt = -1;
    const stepAll = () => {
      sim.beginStep(H);
      sim.draw('maintenance', maint * H);
      sim.endStep(H);
      for (const e of sim.events) evs.push(e);
      sim.events = [];
      const m = sim.circle('maintenance');
      if (warnAt < 0 && m.warn) warnAt = sim.stored;
      if (thrAt < 0 && m.throttled) thrAt = sim.stored;
    };
    for (let i = 0; i < Math.round(30 / H); i++) stepAll();
    expect(Math.abs(warnAt - 90)).toBeLessThan(1);
    expect(Math.abs(thrAt - 70)).toBeLessThan(0.5);
    expect(evs.filter((e) => e.kind === 'circleWarn' && e.circle === 'maintenance').length).toBe(1);
    expect(evs.filter((e) => e.kind === 'circleThrottled' && e.circle === 'maintenance').length).toBe(1);
    // gedrosselt: Speicher bleibt an der Schwelle, Wartung lebt vom Einnahme-Anteil
    expect(Math.abs(sim.stored - 70)).toBeLessThan(1);
    // Hysterese: Verbraucher weg, Speicher steigt – bei 73 E noch gedrosselt, über 74 E erholt
    maint = 0;
    sim.setEnergy(73); stepAll();
    expect(sim.circle('maintenance').throttled).toBe(true);
    sim.setEnergy(74.5); stepAll();
    expect(sim.circle('maintenance').throttled).toBe(false);
    expect(evs.filter((e) => e.kind === 'circleRecovered' && e.circle === 'maintenance').length).toBe(1);
  });
  it('E16: Rang-1-Vorwarnung erscheint ≥ 9 s bevor der Speicher leer ist (konstante Bilanz)', () => {
    const { sim } = setup();
    sim.windOverride = 0;
    sim.setPriority('shield');
    // zwei Kuppeln 2 E/s, Grundstrom 0,5 E/s → Bilanz −1,5 E/s
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    sim.build(6, 'pylon', 'crystal', { instant: true, free: true });
    sim.setEnergy(30);
    let warnT = -1, emptyT = -1, t = 0, eta = -1;
    while (t < 40 && emptyT < 0) {
      sim.step(H); t += H;
      const k = sim.circle('shield');
      if (warnT < 0 && k.warn) { warnT = t; eta = k.eta ?? -1; }
      if (sim.freeStored < 0.01) emptyT = t;
    }
    expect(warnT).toBeGreaterThan(0);
    expect(eta).toBeLessThanOrEqual(PR.warnEta + 0.01);
    expect(emptyT - warnT).toBeGreaterThanOrEqual(9);
  });
});

describe('M3.1 Speicherstand (E20)', () => {
  it('Vorrang und glider.held gespeichert; ungültig → Abwehr; Laden in Ruhe hebt held auf; Checkpoint behält Stellung', () => {
    const { sim } = setup();
    sim.setPriority('maintenance');
    sim.glider = { state: 'rebuilding', hp: 0, rebuildLeft: 12, held: true };
    sim.damage(0, 50);
    sim.repair(0, { auto: true });
    sim.mission.phase = 'calm';
    const snap = snapshot(sim, 1) as unknown as Record<string, unknown>;
    expect(snap.priority).toBe('maintenance');
    expect((snap.glider as { held: boolean }).held).toBe(true);
    const b = new BaseSim();
    expect(applySave(b, snap)).toBe(true);
    expect(b.priority).toBe('maintenance');
    expect(b.glider.held).toBe(false);
    expect(b.sockets[0].repairing && b.sockets[0].repairAuto).toBe(true);
    const c = new BaseSim();
    expect(applySave(c, { ...snap, priority: 'quatsch' })).toBe(true);
    expect(c.priority).toBe('defense');
    const d = new BaseSim();
    const { priority: _p, ...noPrio } = snap;
    void _p;
    expect(applySave(d, noPrio)).toBe(true);
    expect(d.priority).toBe('defense');
    // Checkpoint (Vorwarnung): Stellung und Warten bleiben
    sim.mission.phase = 'warning';
    const cp = snapshot(sim, 2);
    const e = new BaseSim();
    expect(applySave(e, cp, true)).toBe(true);
    expect(e.priority).toBe('maintenance');
    expect(e.glider.held).toBe(true);
  });
});

describe('M3.1 Nachtrag: Notbetrieb der Automatik, Überladung bei Vorrang Schild (Spezifikation 6.4)', () => {
  const A = TUNING.combat.autoTurret, P = TUNING.build.buildings.pylon;
  /** Automatik-Turm im Ursprung (Drehpunkt 2 m) gegen einen stehenden Bomber in 40 m – derselbe Schritt wie Spiel und Harness */
  function autoRig(energy: number) {
    const { sim, combat } = setup();
    sim.setEnergy(energy);
    combat.spawn('bomber', 0, 20, -40, { target: 'heart' });
    const state = createTurretState(0);
    const o = new THREE.Vector3(), d = new THREE.Vector3();
    const t = {
      state,
      getPivot: (out: THREE.Vector3) => out.set(0, 2, 0),
      step: (dt: number, want: boolean, opts?: { intervalMul?: number; heatMul?: number }) => (fireTurret(state, dt, want, opts) ? { origin: o.set(0, 2, 0), dir: d.set(0, 0, -1) } : null),
    };
    const run = newAutoRuns(1)[0];
    const ctx: AutoTurretCtx = { combat, sim, los: () => true, rnd: () => 0.5, pivot: new THREE.Vector3() };
    const out = newAutoShot();
    let paid = 0, free = 0;
    const steps = (sec: number) => {
      for (let i = 0; i < Math.round(sec / H); i++) {
        sim.beginStep(H);
        const r = stepAutoTurret(run, t as never, 'crystal', true, H, ctx, out);
        if (r.fired) { if (r.starved) free++; else paid++; }
        sim.endStep(H);
      }
    };
    return { sim, steps, get paid() { return paid; }, get free() { return free; } };
  }
  it('N1: mit Energie Vollbetrieb (Abstand 0,22 s, 1,25 E/Schuss); ohne Energie Notbetrieb (½ Rate, kostenlos) statt stumm', () => {
    const full = autoRig(200);
    full.steps(1); // Ausrichten
    const p0 = full.paid, e0 = full.sim.stored;
    full.steps(2);
    const n = full.paid - p0;
    expect(full.free).toBe(0);
    expect(n).toBeGreaterThanOrEqual(Math.floor(2 / AUTO_INT) - 1);
    expect(e0 - full.sim.stored + 2 * TUNING.energy.baseIncome).toBeCloseTo(n * A.energyPerShot, 6);
    const empty = autoRig(0);
    empty.steps(1);
    const f0 = empty.free + empty.paid;
    empty.steps(4);
    const shots = empty.free + empty.paid - f0;
    // ≈ 4 s / (0,22 s · 2) = 9 Notbetrieb-Schüsse, dazu höchstens die vom Grundstrom bezahlten
    expect(empty.free).toBeGreaterThanOrEqual(Math.floor(4 / (AUTO_INT * A.starvedIntervalMul)) - 1);
    expect(shots).toBeLessThan(4 / AUTO_INT);
    expect(empty.paid).toBeLessThanOrEqual(Math.ceil((5 * TUNING.energy.baseIncome) / A.energyPerShot));
  });
  it('N2: Vorrang Schild im Kampf überlädt die Kuppel – Dämpfung boostAbsorb, Grundlast × boostDrainMul; Rampe hoch/runter; in Ruhe nie', () => {
    const { sim } = setup({ gen: true });
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    sim.setEnergy(200);
    run(sim, 1);
    expect(sim.absorbEff(sim.sockets[3])).toBeCloseTo(P.absorb, 6);
    expect(sim.drain).toBeCloseTo(P.drain, 6);
    sim.setPriority('shield');
    run(sim, P.boostUp + 0.05);
    expect(sim.boost).toBe(1);
    expect(sim.absorbEff(sim.sockets[3])).toBeCloseTo(P.boostAbsorb, 6);
    expect(sim.drain).toBeCloseTo(P.drain * P.boostDrainMul, 6);
    // zurück auf Abwehr: Überladung klingt über boostDown aus (fallende Bomben werden noch gedämpft)
    sim.setPriority('defense');
    run(sim, P.boostDown / 2);
    expect(sim.boost).toBeCloseTo(0.5, 1);
    expect(sim.absorbEff(sim.sockets[3])).toBeGreaterThan(P.absorb);
    run(sim, P.boostDown / 2 + 0.05);
    expect(sim.boost).toBe(0);
    // Ruhe: Vorrang Schild überlädt nicht
    sim.setPriority('shield');
    sim.mission.phase = 'calm';
    run(sim, 1);
    expect(sim.boost).toBe(0);
  });
  it('N3: Kuppel-Versorgung steigt mit supplySmoothing, fällt langsamer mit supplyFall (Nachklingen)', () => {
    const { sim } = setup();
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    sim.setEnergy(0);
    run(sim, 6);
    const low = sim.sockets[3].supply;
    expect(low).toBeLessThan(0.7);
    sim.setEnergy(100);
    run(sim, PR.supplySmoothing);
    const up = sim.sockets[3].supply - low;
    sim.setEnergy(0);
    const top = sim.sockets[3].supply;
    run(sim, PR.supplySmoothing);
    const down = top - sim.sockets[3].supply;
    expect(PR.supplyFall).toBeGreaterThan(PR.supplySmoothing);
    expect(down).toBeLessThan(up);
  });
});

describe('M4 Nachbesserung B1: Überladung ermüdet', () => {
  const P = TUNING.build.buildings.pylon;
  it('voll bis fatigueHold, dann in fatigueFade auf fatigueFloor; Grundlast bleibt × boostDrainMul; Abwehr vor erholt mit fatigueRecover', () => {
    const { sim } = setup({ gen: true });
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    sim.setEnergy(200);
    sim.setPriority('shield');
    const pyl = sim.sockets[3];
    run(sim, P.boostUp);
    expect(sim.boost).toBeCloseTo(1, 6);
    // gewichtete Last: während der Rampe zählt sie halb – nach fatigueHold s Dauerbetrieb noch frisch
    run(sim, P.fatigueHold - P.boostUp);
    expect(sim.boostStamina).toBe(1);
    expect(sim.absorbEff(pyl)).toBeCloseTo(P.boostAbsorb, 6);
    run(sim, P.boostUp / 2 + P.fatigueFade / 2);
    const half = 1 - (1 - P.fatigueFloor) * 0.5;
    expect(sim.boostStamina).toBeCloseTo(half, 2);
    run(sim, P.fatigueFade);
    expect(sim.boostStamina).toBeCloseTo(P.fatigueFloor, 6);
    expect(sim.absorbEff(pyl)).toBeCloseTo(P.absorb + (P.boostAbsorb - P.absorb) * P.fatigueFloor, 6);
    expect(sim.pylonDrain()).toBeCloseTo(P.drain * P.boostDrainMul, 6);
    // Abwehr vor: Last sinkt mit fatigueRecover s/s – nach fatigueFade / fatigueRecover s wieder volle Kraft
    sim.setPriority('defense');
    run(sim, P.fatigueFade / P.fatigueRecover + H);
    expect(sim.boostStamina).toBe(1);
    expect(sim.boostStrain).toBeLessThanOrEqual(P.fatigueHold);
    // nicht im Kampf: keine Überladung, keine Last
    sim.setPriority('shield');
    sim.mission.phase = 'calm';
    run(sim, 30);
    expect(sim.boostStrain).toBe(0);
  });
});
