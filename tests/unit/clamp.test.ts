import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { BaseSim } from '../../src/systems/base';
import { CombatSim, clampDpsMul, type CombatEvent, type CombatWorld } from '../../src/systems/combat';
import { applySave, serialize } from '../../src/systems/save';
import { clampPhase } from '../../src/systems/clamp';

/**
 * M9 Stufe 4a (docs/specs/M9-glutriff.md 8.2; Tests `clamp`): Krampe – Zielreihenfolge, Krallen, Blockade (Erzeugung, Kuppel,
 * Ladung), Schaden je Sekunde, Lösen, Kuppel-Abgleiten, Höchstzahl, Abschuss im Flug, Gebäude weg ⇒ fällt ab.
 */
const H = TUNING.physics.fixedStep;
const K = TUNING.enemies.clamp;
const flat = (): CombatWorld => ({ groundAt: (x, z) => (Math.hypot(x, z) <= 30 ? 0 : null), heartBase: 0, socketBase: () => 0 });
const setup = () => {
  const sim = new BaseSim();
  sim.setEnergy(200);
  const combat = new CombatSim(sim, flat());
  sim.mission.phase = 'attack';
  return { sim, combat };
};
const run = (sim: BaseSim, combat: CombatSim, sec: number, each?: () => boolean | void) => {
  for (let i = 0; i < Math.round(sec / H); i++) { sim.beginStep(H); combat.step(H); sim.endStep(H); if (each?.()) return true; }
  return false;
};
const events = (combat: CombatSim, kind: CombatEvent['kind']) => combat.events.filter((e) => e.kind === kind);

describe('M9 Krampe: Werte (8.2)', () => {
  it('HP 50, 10 m/s, Trauben zu 3 (3 m), Treffer 1,0, 3 HP/s (Anstieg ab 25 s, +0,6/s bis 8×, +25 % je weitere), höchstens 8, Lösen 0,8 s / 2,6 m, Bonus 0,25 s', () => {
    expect(K.hp).toBe(50); expect(K.speed).toBe(10); expect(K.cluster).toBe(3); expect(K.spacing).toBe(3);
    expect(K.hitRadius).toBe(1.0); expect(K.dps).toBe(3); expect(K.maxAttached).toBe(8);
    expect(K.rampDelay).toBe(25); expect(K.rampPerSec).toBe(0.6); expect(K.rampMax).toBe(8); expect(K.stackMul).toBe(0.25);
    expect(K.repelBoost).toBe(0.6); expect(K.hopMax).toBe(1);
    expect(K.freeHold).toBe(0.8); expect(K.freeRange).toBe(2.6);
    expect(K.targetOrder).toEqual(['vent', 'mannedTurret', 'pylon', 'generator', 'turret', 'windmill']);
    expect(K.spread).toBe(1.5);
    expect(TUNING.time.reserve.killBonus.clamp).toBe(0.25);
  });
});

describe('M9 Krampe: Zielwahl (8.2)', () => {
  it('Schlot vor bemanntem Turm vor Pylon vor Generator vor Turm vor Windrad; Trauben verteilen sich; nie Herzstein', () => {
    const { sim, combat } = setup();
    // Sockel 0/1: Türme (vorgebaut)
    expect(combat.pickClampTarget({ x: 0, z: 0 })).toBeGreaterThanOrEqual(0);
    sim.build(7, 'windmill', 'crystal', { instant: true, free: true });
    expect([0, 1]).toContain(combat.pickClampTarget({ x: 0, z: 0 }));
    sim.build(4, 'generator', 'crystal', { instant: true, free: true });
    expect(combat.pickClampTarget({ x: 0, z: 0 })).toBe(4);
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    expect(combat.pickClampTarget({ x: 0, z: 0 })).toBe(3);
    combat.manned = 1;
    expect(combat.pickClampTarget({ x: 11, z: -9 })).toBe(1);
    sim.build(6, 'vent', 'crystal', { instant: true, free: true });
    expect(combat.pickClampTarget({ x: 0, z: 0 })).toBe(6);
    // Verteilung: eine Krampe fliegt den Schlot an ⇒ die nächste wählt den bemannten Turm (Rang 1 < 0 + 1,5)
    combat.spawn('clamp', 80, 20, 0, { wave: 1, target: 6 });
    expect(combat.pickClampTarget({ x: 0, z: 0 })).toBe(1);
    // ohne Gebäude: kein Ziel (kein Herzstein) – die Krampe kreist
    const s2 = new BaseSim();
    const c2 = new CombatSim(s2, flat());
    for (const s of s2.sockets) { s.state = 'empty'; s.type = null; s.variant = null; }
    s2.mission.phase = 'attack';
    expect(c2.pickClampTarget({ x: 0, z: 0 })).toBe(-1);
    const id = c2.spawn('clamp', 50, 20, 0, { wave: 1 });
    run(s2, c2, 3);
    expect(clampPhase(c2.get(id)!)).toBe('hover');
    expect(c2.latchCount()).toBe(0);
  });
});

describe('M9 Krampe: Krallen und Blockade (8.2)', () => {
  it('fliegt in Trauben an, krallt sich aufs Dach des Generators und legt die Erzeugung still; 3 HP/s Schaden in Stücken', () => {
    const { sim, combat } = setup();
    sim.build(4, 'generator', 'crystal', { instant: true, free: true });
    const inc0 = sim.productionRate();
    const ids = [0, 1, 2].map((i) => combat.spawn('clamp', 120, 25, (i - 1) * K.spacing, { wave: 1, lateral: (i - 1) * K.spacing, target: 4 }));
    expect(ids.every((q) => q >= 0)).toBe(true);
    const landed = run(sim, combat, 40, () => combat.latchCount() >= 1);
    expect(landed).toBe(true);
    // aus dem Gegner-Pool genommen, ohne Abschuss/Entkommen
    expect(events(combat, 'kill').length).toBe(0);
    expect(events(combat, 'escaped').length).toBe(0);
    expect(events(combat, 'clampLand').length).toBeGreaterThan(0);
    expect(sim.sockets[4].clamps).toBeGreaterThan(0);
    expect(sim.productionRate()).toBeLessThan(inc0 - 1e-6);
    run(sim, combat, 10, () => combat.latchCount() >= 3);
    const n = combat.latchedAt(4);
    const hp0 = sim.sockets[4].hp;
    run(sim, combat, 2);
    // n × 3 HP/s × Stapel-Faktor (vor dem Anstieg; Kuppel fehlt hier – voller Schaden), in Stücken je tick s
    const m = clampDpsMul(0, n);
    expect(hp0 - sim.sockets[4].hp).toBeGreaterThan(n * K.dps * m * 2 * 0.7);
    expect(hp0 - sim.sockets[4].hp).toBeLessThanOrEqual(n * K.dps * m * 2 + 1e-6 + n * K.dps * m * K.tick);
  });

  it('Pylon mit Krampe: Kuppel aus (nicht versorgt) – Blitzfänger mit Krampe fängt und lädt nicht', () => {
    const { sim, combat } = setup();
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    run(sim, combat, 1);
    expect(sim.sockets[3].powered).toBe(true);
    expect(combat.coveringPylon(0, 0)).toBe(3);
    combat.spawn('clamp', sim.sockets[3].x + 3, 10, sim.sockets[3].z, { wave: 1, target: 3 });
    run(sim, combat, 20, () => combat.latchCount() > 0);
    expect(combat.latchedAt(3)).toBe(1);
    run(sim, combat, 0.2);
    expect(sim.sockets[3].powered).toBe(false);
    expect(combat.coveringPylon(0, 0)).toBe(-1);
  });

  it('Lösen: Krampe fällt (ohne Abschuss/Beute), Gebäude frei, Zähler; Gebäude zerstört ⇒ abgefallen', () => {
    const { sim, combat } = setup();
    sim.build(4, 'generator', 'crystal', { instant: true, free: true });
    combat.spawn('clamp', sim.sockets[4].x + 2, 6, sim.sockets[4].z, { wave: 1, target: 4 });
    run(sim, combat, 20, () => combat.latchCount() > 0);
    expect(sim.sockets[4].clamps).toBe(1);
    const stored = sim.stored;
    combat.events.length = 0;
    expect(combat.freeClamp(4)).toBe(true);
    expect(sim.sockets[4].clamps).toBe(0);
    expect(combat.clampStats.freed).toBe(1);
    expect(events(combat, 'kill').length).toBe(0);
    expect(events(combat, 'clampFreed').length).toBe(1);
    expect(combat.clampFalls.some((f) => f.alive)).toBe(true);
    expect(sim.stored).toBeCloseTo(stored, 6);
    expect(combat.freeClamp(4)).toBe(false);
    // Gebäude zerstört (Bombe) ⇒ die Krampe fällt ab
    combat.spawn('clamp', sim.sockets[4].x + 2, 6, sim.sockets[4].z, { wave: 1, target: 4 });
    run(sim, combat, 20, () => combat.latchCount() > 0);
    combat.events.length = 0;
    sim.hitSocket(4, 10000);
    run(sim, combat, 0.6);
    expect(combat.latchCount()).toBe(0);
    expect(events(combat, 'clampFreed').some((e) => e.kind === 'clampFreed' && e.by === 'gone')).toBe(true);
  });

  it('Korrekturrunde 4c: Abriss lässt Krampen fallen (kein Sprung zum nächsten Ziel)', () => {
    const { sim, combat } = setup();
    sim.build(4, 'generator', 'crystal', { instant: true, free: true });
    for (let i = 0; i < 2; i++) combat.spawn('clamp', sim.sockets[4].x + 2, 6 + i, sim.sockets[4].z, { wave: 1, target: 4 });
    run(sim, combat, 20, () => combat.latchCount() >= 2);
    combat.events.length = 0;
    expect(sim.demolish(4)).toBeTruthy();
    run(sim, combat, 0.5);
    expect(combat.latchCount()).toBe(0);
    expect(sim.sockets[4].clamps).toBe(0);
    expect(events(combat, 'clampFreed').every((e) => e.kind === 'clampFreed' && e.by === 'gone')).toBe(true);
    expect(combat.clampStats.hops).toBe(0);
    expect(combat.enemies.some((e) => e.alive && e.type === 'clamp')).toBe(false);
  });

  it('Korrekturrunde 4c: sitzen gelassen steigt der Schaden – die Krampe zerstört ihr Gebäude und springt zum nächsten', () => {
    expect(clampDpsMul(0, 1)).toBe(1);
    expect(clampDpsMul(K.rampDelay, 1)).toBe(1);
    expect(clampDpsMul(K.rampDelay + 5, 1)).toBeCloseTo(1 + 5 * K.rampPerSec, 9);
    expect(clampDpsMul(1000, 1)).toBe(K.rampMax);
    expect(clampDpsMul(0, 3)).toBeCloseTo(1 + 2 * K.stackMul, 9);
    const { sim, combat } = setup();
    sim.build(4, 'generator', 'crystal', { instant: true, free: true });
    combat.spawn('clamp', sim.sockets[4].x + 2, 6, sim.sockets[4].z, { wave: 1, target: 4 });
    run(sim, combat, 20, () => combat.latchCount() > 0);
    combat.events.length = 0;
    const gone = run(sim, combat, 120, () => sim.sockets[4].state !== 'ready');
    expect(gone).toBe(true);
    run(sim, combat, 0.1);
    expect(events(combat, 'clampFreed').some((e) => e.kind === 'clampFreed' && e.by === 'hop')).toBe(true);
    expect(combat.clampStats.hops).toBe(1);
    // fliegt als Gegner weiter (zählt nicht neu als erschienen), krallt sich ans nächste Gebäude
    expect(combat.enemies.some((e) => e.alive && e.type === 'clamp')).toBe(true);
    expect(run(sim, combat, 30, () => combat.latchCount() > 0)).toBe(true);
    expect(combat.latchedAt(4)).toBe(0);
  });

  it('Korrekturrunde 4c (Review 3): Speichern mit Krampen – Anzahl je Gebäude bleibt, Haltepunkte neu verteilt (kein Neulade-Trick)', () => {
    const { sim, combat } = setup();
    sim.build(4, 'generator', 'crystal', { instant: true, free: true });
    for (let i = 0; i < 2; i++) combat.spawn('clamp', sim.sockets[4].x + 2, 6 + i, sim.sockets[4].z, { wave: 1, target: 4 });
    run(sim, combat, 20, () => combat.latchCount() >= 2);
    sim.mission.phase = 'calm';
    const raw = JSON.parse(JSON.stringify(serialize(sim, 0)));
    expect(raw.sockets[4].clamps).toBe(2);
    const f = new BaseSim();
    expect(applySave(f, raw)).toBe(true);
    expect(f.sockets[4].clamps).toBe(2);
    const c2 = new CombatSim(f, flat());
    f.mission.phase = 'attack';
    const inc = f.productionRate();
    run(f, c2, 0.1);
    expect(c2.latchedAt(4)).toBe(2);
    expect(f.productionRate()).toBeLessThanOrEqual(inc + 1e-9);
    // Deckel: mehr als maxAttached bzw. auf leerem Platz ⇒ gekappt bzw. verworfen
    raw.sockets[4].clamps = 99;
    const g = new BaseSim();
    expect(applySave(g, raw)).toBe(true);
    expect(g.sockets[4].clamps).toBe(K.maxAttached);
  });

  it('Höchstzahl: höchstens 8 festgekrallt, weitere kreisen über dem Ziel', () => {
    const { sim, combat } = setup();
    sim.build(4, 'generator', 'crystal', { instant: true, free: true });
    for (let i = 0; i < K.maxAttached + 3; i++) combat.spawn('clamp', sim.sockets[4].x + Math.cos(i) * 5, 8, sim.sockets[4].z + Math.sin(i) * 5, { wave: 1, target: 4 });
    // Gebäude-HP hoch, damit der gestapelte Schaden es im Test nicht zerstört
    sim.sockets[4].hp = 1e6;
    expect(run(sim, combat, 10, () => combat.latchCount() >= K.maxAttached)).toBe(true);
    run(sim, combat, 1);
    expect(combat.latchCount()).toBe(K.maxAttached);
    const fly = combat.enemies.filter((e) => e.alive && e.type === 'clamp');
    expect(fly.length).toBe(3);
    expect(fly.every((e) => clampPhase(e) === 'hover')).toBe(true);
    // nach dem Lösen rückt eine nach
    combat.freeClamp(4);
    run(sim, combat, 5);
    expect(combat.latchCount()).toBe(K.maxAttached);
  });

  it('Korrekturrunde 4c (QA L6): Krampen zählen nicht als „entkommen“ (Abdrehen am Wellenende, Abflug)', () => {
    const { combat } = setup();
    combat.spawn('clamp', 60, 20, 0, { wave: 1 });
    combat.spawn('swarmer', 80, 20, 0, { wave: 1 });
    expect(combat.allLeave()).toBe(1);
  });

  it('Abschuss im Flug: Abschuss-Ereignis (Bonus 0,25 s im Spiel), keine Krallung', () => {
    const { sim, combat } = setup();
    sim.build(4, 'generator', 'crystal', { instant: true, free: true });
    const id = combat.spawn('clamp', 100, 20, 0, { wave: 1 });
    run(sim, combat, 1);
    expect(combat.damageEnemy(id, 1000, 'manned')).toBe(true);
    expect(events(combat, 'kill').some((e) => e.kind === 'kill' && e.type === 'clamp')).toBe(true);
    expect(combat.clampStats.kills).toBe(1);
  });
});

describe('M9 Krampe: Kuppel-Abgleiten (8.2, Vorrang Schild)', () => {
  it('überladene Kuppel über dem Ziel ⇒ gleitet ab und sucht ein Ziel außerhalb; normale Kuppel dämpft nur', () => {
    const { sim, combat } = setup();
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    sim.build(4, 'generator', 'crystal', { instant: true, free: true });
    sim.build(7, 'windmill', 'crystal', { instant: true, free: true });
    expect(combat.coveringPylon(sim.sockets[4].x, sim.sockets[4].z)).toBe(3);
    expect(combat.coveringPylon(sim.sockets[7].x, sim.sockets[7].z)).toBe(-1);
    // ohne Überladung: Ziel Pylon (Rang vor Generator, unter der Kuppel)
    expect(combat.pickClampTarget({ x: 0, z: 30 })).toBe(3);
    sim.setPriority('shield');
    run(sim, combat, 3);
    expect(sim.boostEff).toBeGreaterThanOrEqual(K.repelBoost);
    expect(combat.repels(4)).toBe(3);
    // außerhalb der Kuppel: die Türme 0/1 (Rang vor dem Windrad)
    const out = combat.pickClampTarget({ x: 0, z: 30 });
    expect([0, 1]).toContain(out);
    expect(combat.coveringPylon(sim.sockets[out].x, sim.sockets[out].z)).toBe(-1);
    // eine Krampe, die schon auf den Generator zufliegt, gleitet ab
    const id = combat.spawn('clamp', sim.sockets[4].x, 20, sim.sockets[4].z + 40, { wave: 1, target: 4 });
    run(sim, combat, 30, () => combat.latchCount() > 0);
    expect(combat.clampStats.repelled).toBeGreaterThanOrEqual(1);
    expect(events(combat, 'clampRepelled').length).toBeGreaterThanOrEqual(1);
    expect(combat.latchedAt(4)).toBe(0);
    expect(combat.latchedAt(0) + combat.latchedAt(1)).toBe(1);
    expect(combat.get(id)).toBeNull();
  });
});
