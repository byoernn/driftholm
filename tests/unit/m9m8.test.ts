import { describe, expect, it } from 'vitest';
import { TUNING, type MissionId } from '../../src/config/tuning';
import { BaseSim } from '../../src/systems/base';
import { CombatSim, type CombatWorld } from '../../src/systems/combat';
import { Mission, missionWaves, type MissionEvent } from '../../src/systems/mission';
import { applySave, serialize } from '../../src/systems/save';
import { legDef, passageCfg, tripHeading } from '../../src/systems/voyage';
import { sellPrice, traderRows } from '../../src/systems/travelEvents';

/**
 * M9 Stufe 4a (docs/specs/M9-glutriff.md 8.3, 5.3, 15): Mission 8 „Aschestrom“ – Passage L–M mit Wellen an Streckenmarken, ohne Halt am
 * Tor (ab gateAt entfallen nicht begonnene Wellen), Richtungen relativ zum Kurs, Krampen-Trauben, Sieg mit der Ankunft (Belohnung,
 * Steigschlot-Relikt), Speicherstand (Passage, Härtung: m8 nur nach dem Sieg in m7), fester Händler an K (Glut-Ankauf).
 */
const H = TUNING.physics.fixedStep;
const M8 = TUNING.missions.m8;
const WON7: MissionId[] = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7'];
const flat = (): CombatWorld => ({ groundAt: (x, z) => (Math.hypot(x, z) <= 30 ? 0 : null), heartBase: 0, socketBase: () => 0 });
const setup = () => {
  const sim = new BaseSim();
  sim.missionsWon.push(...WON7);
  sim.campaign.chapter2.unlocked = true;
  sim.voyage.node = 'L';
  sim.voyage.visited.push('B', 'D', 'E', 'G', 'H', 'I', 'J', 'K', 'L');
  sim.voyage.driveUnlocked = true;
  const combat = new CombatSim(sim, flat());
  const mission = new Mission(sim, combat);
  sim.mission.id = 'm8';
  mission.begin('m8');
  expect(sim.voyage.depart('M', undefined, true)).toBe(true);
  return { sim, combat, mission };
};
const step = (sim: BaseSim, combat: CombatSim, mission: Mission, ev: MissionEvent[]) => {
  sim.beginStep(H); combat.step(H); mission.step(H); sim.endStep(H);
  ev.push(...mission.events); mission.events.length = 0;
  combat.events.length = 0; sim.events.length = 0;
};

describe('M9 Mission 8: Werte (8.3)', () => {
  it('900 m, Tor bei 780 m, Fahrkosten wie M5, 5 Wellen an den Marken 40/200/380/560/700, Härte 2,0–2,15 (Messreihe V11)', () => {
    expect(legDef('L-M').length).toBe(M8.length);
    expect(legDef('L-M').mission).toBe('m8');
    expect(passageCfg('m8')).toEqual({ gateAt: 780, passWindMul: 1, stop: false });
    expect(M8.list.map((w) => w.at)).toEqual([40, 200, 380, 560, 700]);
    expect(M8.list.map((w) => w.hpMul)).toEqual([2.0, 2.0, 2.05, 2.1, 2.15]);
    expect(M8.list.map((w) => w.groups.reduce((n, g) => n + (g.clusters ?? 0), 0))).toEqual([1, 2, 2, 3, 2]);
    expect(missionWaves('m8')).toBe(M8.list);
    expect(TUNING.missions.order).toContain('m8');
    expect(M8.victoryTitle).toBe('Aus der Asche');
  });
});

describe('M9 Mission 8: Ablauf (8.3)', () => {
  it('Welle 1 warnt erst an der Marke 40 m; Krampen-Traube kommt von vorn (relativ zum Kurs)', () => {
    const { sim, combat, mission } = setup();
    const ev: MissionEvent[] = [];
    let warnAt = -1;
    for (let i = 0; i < 60 / H && warnAt < 0; i++) {
      step(sim, combat, mission, ev);
      if (ev.some((e) => e.kind === 'warning')) warnAt = sim.voyage.trip!.dist;
    }
    expect(warnAt).toBeGreaterThanOrEqual(40);
    expect(warnAt).toBeLessThan(40 + 10);
    expect(sim.mission.phase).toBe('warning');
    // Angriff: Spawn-Liste der Welle 1 – Krampen 10 s nach den Schwärmern aus Richtung Kurs (dir 0)
    const sp = mission.buildSpawns(mission.def(0)!);
    const clamps = sp.filter((p) => p.type === 'clamp');
    expect(clamps.length).toBe(TUNING.enemies.clamp.cluster);
    expect(clamps.every((p) => p.t === 10)).toBe(true);
    const a = tripHeading(sim.voyage) * Math.PI / 180;
    const cx = clamps.reduce((s, p) => s + p.x, 0) / clamps.length, cz = clamps.reduce((s, p) => s + p.z, 0) / clamps.length;
    expect(Math.abs(Math.atan2(cz, cx) - Math.atan2(Math.sin(a), Math.cos(a)))).toBeLessThan(0.05);
  });

  it('ab dem Tor (780 m) entfallen nicht begonnene Wellen; Ankunft an M = Sieg mit +60 E und Steigschlot-Relikt', () => {
    const { sim, combat, mission } = setup();
    const ev: MissionEvent[] = [];
    for (let i = 0; i < 2 / H; i++) step(sim, combat, mission, ev);
    expect(sim.mission.phase).toBe('calm');
    // Strecke vorrücken bis kurz hinter das Tor (Ruhe, keine Welle begonnen)
    sim.voyage.trip!.dist = 785;
    for (let i = 0; i < 3; i++) step(sim, combat, mission, ev);
    const gate = ev.find((e) => e.kind === 'gate');
    expect(gate && gate.kind === 'gate' ? gate.skipped : null).toEqual([1, 2, 3, 4, 5]);
    expect(sim.mission.passage!.skipped).toEqual([1, 2, 3, 4, 5]);
    expect(sim.mission.phase).toBe('calm');
    expect(sim.ownsType('vent')).toBe(false);
    for (let i = 0; i < 60 / H && sim.mission.phase !== 'won'; i++) step(sim, combat, mission, ev);
    expect(sim.mission.phase).toBe('won');
    expect(sim.voyage.node).toBe('M');
    expect(sim.missionsWon).toContain('m8');
    expect(sim.dropped.some((d) => d.key === M8.ventRelic && d.reward)).toBe(true);
  });

  it('Ankunft mitten in einer Welle beendet sie (Sieg); festgekrallte Krampen fallen ab', () => {
    const { sim, combat, mission } = setup();
    sim.build(4, 'generator', 'crystal', { instant: true, free: true });
    const ev: MissionEvent[] = [];
    sim.voyage.trip!.dist = 700;
    for (let i = 0; i < 30 / H && sim.mission.phase !== 'attack'; i++) step(sim, combat, mission, ev);
    expect(sim.mission.phase).toBe('attack');
    expect(sim.mission.wavesDone).toBe(0);
    // Krampe direkt aufs Dach
    combat.spawn('clamp', sim.sockets[4].x + 2, 6, sim.sockets[4].z, { wave: 1, target: 4 });
    for (let i = 0; i < 10 / H && combat.latchCount() === 0; i++) step(sim, combat, mission, ev);
    expect(combat.latchCount()).toBe(1);
    sim.voyage.trip!.dist = 899;
    for (let i = 0; i < 30 / H && sim.mission.phase !== 'won'; i++) step(sim, combat, mission, ev);
    expect(sim.mission.phase).toBe('won');
    expect(combat.latchCount()).toBe(0);
    expect(sim.sockets[4].clamps).toBe(0);
  });
});

describe('M9 Mission 8: Speicherstand (15.4)', () => {
  it('Passage bleibt beim Laden erhalten (Strecke, Tor, Fahrzeit); m8 ohne Sieg in m7 ⇒ Rückfall auf m7 gewonnen', () => {
    const { sim, combat, mission } = setup();
    const ev: MissionEvent[] = [];
    for (let i = 0; i < 10 / H; i++) step(sim, combat, mission, ev);
    const raw = JSON.parse(JSON.stringify(serialize(sim, 0)));
    const f = new BaseSim();
    expect(applySave(f, raw)).toBe(true);
    expect(f.mission.id).toBe('m8');
    expect(f.voyage.trip?.leg).toBe('L-M');
    expect(f.voyage.trip?.passage).toBe(true);
    expect(f.voyage.trip!.dist).toBeCloseTo(sim.voyage.trip!.dist, 3);
    expect(f.mission.passage!.time).toBeCloseTo(sim.mission.passage!.time, 3);
    // Härtung: ohne m7 im Stand gilt m8 nicht
    const bad = JSON.parse(JSON.stringify(serialize(sim, 0)));
    bad.missionsWon = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6'];
    const g = new BaseSim();
    expect(applySave(g, bad)).toBe(true);
    expect(g.mission.id).toBe('m7');
    expect(g.mission.phase).toBe('won');
  });
});

describe('M9 5.3: fester Händler an K', () => {
  it('Glimmhang trägt den Händler; Glut-Ankauf zu station.sellGlut, höchstens station.sellMax je Besuch, kein „Leb wohl“', () => {
    const K = TUNING.travel.nodes.find((n) => n.id === 'K')!;
    expect(K.station).toBe(true);
    const S = TUNING.travel.trader.station;
    expect(sellPrice('generator:glut', true)).toBe(S.sellGlut);
    expect(sellPrice('generator:crystal', true)).toBe(TUNING.travel.trader.sellCrystal);
    const ctx = {
      stored: 10, capacity: 400, relics: [{ key: 'generator:glut', n: 2 }], canStore: () => true, sold: 0, bought: false, part: false,
      buyKey: 'vent:glut', learned: { beltSlot: 0, reserve: 0, stack: 0, sail: 0, regen: 0, hammer: 0, dome: 0, lens: 0 } as never, done: { beltSlot: 0, reserve: 0, stack: 0, sail: 0, regen: 0, hammer: 0, dome: 0, lens: 0 } as never,
      giving: null, page: 0, station: true,
    };
    const rows = traderRows(ctx);
    expect(rows.some((r) => r.kind === 'continue')).toBe(false);
    const sell = rows.find((r) => r.kind === 'sell')!;
    expect(sell.sub).toContain(`+${S.sellGlut} E`);
    const full = traderRows({ ...ctx, sold: S.sellMax });
    expect(full.find((r) => r.kind === 'sell')!.enabled).toBe(false);
    // Händler der Fahrt unverändert
    expect(traderRows({ ...ctx, station: false }).some((r) => r.kind === 'continue')).toBe(true);
  });
});
