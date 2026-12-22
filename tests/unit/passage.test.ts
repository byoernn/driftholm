import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { BaseSim } from '../../src/systems/base';
import { CombatSim } from '../../src/systems/combat';
import { gateGrowth, gateNextGrowth, gateSize, Mission, passageGateWave, passageWarnAt, type MissionEvent } from '../../src/systems/mission';
import { applySave, serialize, snapshot } from '../../src/systems/save';
import type { VoyageEvent } from '../../src/systems/voyage';

/** M5 Etappe 3: Mission 3 „Schleierpass“ – Passage D→E (9.1–9.6), Tor, Hebel, Speicher v5 mit Passage. */
const H = TUNING.physics.fixedStep, M3 = TUNING.missions.m3;
const setup = () => {
  const sim = new BaseSim();
  sim.setEnergy(sim.capacity);
  const combat = new CombatSim(sim, { groundAt: (x, z) => (Math.hypot(x, z) <= 30 ? 0 : null), heartBase: 0, socketBase: () => 0 });
  const mission = new Mission(sim, combat);
  sim.missionsWon.push('m1', 'm2');
  sim.voyage.node = 'D'; sim.voyage.visited = ['A', 'D']; sim.voyage.driveUnlocked = true;
  mission.begin('m3');
  expect(sim.voyage.depart('E', undefined, true)).toBe(true);
  return { sim, combat, mission, ev: [] as MissionEvent[], vev: [] as VoyageEvent[] };
};
type S = ReturnType<typeof setup>;
/** Schritt wie im Spiel; Gegner werden sofort besiegt, wenn kill = true (Wellen enden schnell) */
const step = (s: S, sec: number, o: { kill?: boolean; until?: () => boolean } = {}) => {
  for (let i = 0; i < sec / H; i++) {
    s.sim.beginStep(H); s.combat.step(H); s.mission.step(H); s.sim.endStep(H);
    s.ev.push(...s.mission.events); s.mission.events = [];
    for (const e of s.combat.events) if (e.kind === 'kill') s.mission.countKill(e.wave);
    s.combat.events = [];
    s.vev.push(...s.sim.voyage.events); s.sim.voyage.events.length = 0;
    if (o.kill) s.combat.killAll();
    if (o.until?.()) return true;
  }
  return false;
};

describe('M5 Mission 3 – Passage', () => {
  it('Beginn mit dem Ablegen: Passage-Fahrt, Wellen nach Fahrzeit (Vorwarnung at − warningTime), Fahrthebel wirkt', () => {
    const s = setup();
    const tr = s.sim.voyage.trip!;
    expect(tr.passage).toBe(true);
    expect(tr.event).toBeNull();
    expect(s.sim.mission.id).toBe('m3');
    expect(s.sim.mission.phase).toBe('calm');
    expect(s.sim.mission.passage).toEqual({ time: 0, lastEnd: -1, skipped: [] });
    const warnAt = passageWarnAt(0, -1);
    expect(warnAt).toBeCloseTo(M3.list[0].at! - M3.warningTime);
    step(s, warnAt - 0.5);
    expect(s.sim.mission.phase).toBe('calm');
    step(s, 1);
    expect(s.sim.mission.phase).toBe('warning');
    expect(s.ev.some((e) => e.kind === 'warning' && e.wave === 1)).toBe(true);
    // Hebel: Treiben braucht keinen Antrieb, Volle Fahrt das 2,5-Fache × passWindMul
    s.sim.voyage.drive = 'drift';
    step(s, 8);
    expect(s.sim.voyage.trip!.demand).toBeCloseTo(0);
    expect(s.sim.voyage.trip!.speed).toBeCloseTo(TUNING.travel.drive.drift.speed, 1);
  });

  it('Abstand zwischen Wellen ≥ minGap; Tor bei gateAt: Insel hält genau dort, ausstehende Wellen entfallen, Torwelle beginnt', () => {
    expect(passageWarnAt(1, 500)).toBeGreaterThanOrEqual(500 + M3.minGap - 1e-9);
    const s = setup();
    s.sim.voyage.drive = 'full';
    s.sim.setEnergy(s.sim.capacity);
    const reached = step(s, 900, { kill: true, until: () => s.sim.voyage.trip?.gate === 1 });
    expect(reached).toBe(true);
    // eine beim Tor laufende Welle wird zu Ende gekämpft, dann beginnt die Torwelle
    expect(step(s, 200, { kill: true, until: () => s.ev.some((e) => e.kind === 'gate') })).toBe(true);
    step(s, M3.gateBrake + 1, { kill: false });
    const tr = s.sim.voyage.trip!;
    expect(tr.status).toBe('event');
    expect(tr.dist).toBeCloseTo(M3.gateAt, 3);
    expect(tr.speed).toBe(0);
    const g = s.ev.find((e) => e.kind === 'gate');
    expect(g).toBeTruthy();
    expect(s.vev.some((e) => e.kind === 'gate')).toBe(true);
    // Torwelle läuft (Vorwarnung oder Angriff), ist die letzte Welle
    expect(['warning', 'attack']).toContain(s.sim.mission.phase);
    expect(s.sim.mission.wavesDone).toBe(M3.list.length);
    if (g && g.kind === 'gate') expect(s.sim.mission.passage!.skipped).toEqual(g.skipped);
  });

  it('Nach der Torwelle: Tor frei, Restweg, Ankunft an E = Sieg (missionsWon m3), Reise am Ziel', () => {
    const s = setup();
    s.sim.voyage.drive = 'full';
    step(s, 1200, { kill: true, until: () => s.sim.mission.phase === 'won' });
    expect(s.sim.mission.phase).toBe('won');
    expect(s.sim.missionsWon).toContain('m3');
    expect(s.sim.voyage.trip).toBeNull();
    expect(s.sim.voyage.node).toBe('E');
    expect(s.vev.some((e) => e.kind === 'gatePassed')).toBe(true);
    expect(s.ev.some((e) => e.kind === 'won')).toBe(true);
  });

  it('V13: nach der Torwelle ohne Energie – Grundfahrt trägt die letzten Meter, Ankunft = Sieg (keine Sackgasse)', () => {
    const s = setup();
    s.sim.voyage.drive = 'full';
    expect(step(s, 900, { kill: true, until: () => s.sim.voyage.trip?.gate === 2 })).toBe(true);
    s.sim.setEnergy(0);
    const won = step(s, 120, { until: () => { s.sim.setEnergy(0); return s.sim.mission.phase === 'won'; } });
    expect(won).toBe(true);
    expect(s.sim.voyage.node).toBe('E');
  });

  it('Niederlage: Insel hält an (halted), keine Fahrt mehr', () => {
    const s = setup();
    step(s, M3.list[0].at! + 2);
    s.sim.heartHp = 0;
    step(s, 0.5);
    expect(s.sim.mission.phase).toBe('lost');
    const d = s.sim.voyage.trip!.dist;
    step(s, 5);
    expect(s.sim.voyage.trip!.dist).toBeCloseTo(d, 1);
    expect(s.sim.voyage.trip!.speed).toBe(0);
  });

  it('Speicher v5: Passage mitten in der Ruhe rund (Fahrzeit, Strecke, Wellen), Tor-Halt bleibt Tor-Halt', () => {
    const s = setup();
    step(s, 20);
    const raw = JSON.parse(JSON.stringify(serialize(s.sim, 0)));
    const f = new BaseSim();
    expect(applySave(f, raw)).toBe(true);
    expect(f.mission.id).toBe('m3');
    expect(f.mission.passage!.time).toBeCloseTo(s.sim.mission.passage!.time, 3);
    expect(f.voyage.trip!.passage).toBe(true);
    expect(f.voyage.trip!.gate).toBe(0);
    expect(f.voyage.trip!.dist).toBeCloseTo(s.sim.voyage.trip!.dist, 1);
    expect(f.voyage.driveUnlocked).toBe(true);
    // Tor-Halt
    s.sim.voyage.drive = 'full';
    step(s, 900, { kill: true, until: () => s.sim.voyage.trip?.gate === 1 && s.sim.voyage.trip.speed === 0 });
    const raw2 = JSON.parse(JSON.stringify(serialize(s.sim, 0)));
    const g = new BaseSim();
    expect(applySave(g, raw2)).toBe(true);
    expect(g.voyage.trip!.gate).toBe(1);
    expect(g.voyage.trip!.status).toBe('event');
    expect(g.voyage.trip!.dist).toBeCloseTo(M3.gateAt, 3);
  });

  it('Review R5: Hebel-Stufe im Kampf wird wie der Vorrang in den Checkpoint nachgetragen („Welle wiederholen“ behält sie)', () => {
    const s = setup();
    s.sim.setDrive('cruise');
    step(s, passageWarnAt(0, -1) + 0.5);
    expect(s.sim.mission.phase).toBe('warning');
    s.sim.checkpoint = snapshot(s.sim, 0) as unknown as Record<string, unknown>;
    s.sim.setDrive('full');
    expect(s.sim.voyage.drive).toBe('full');
    const f = new BaseSim();
    expect(applySave(f, JSON.parse(JSON.stringify(s.sim.checkpoint)), true)).toBe(true);
    expect(f.voyage.drive).toBe('full');
  });

  it('Härtung: kaputte Passage-Daten werden verworfen bzw. begrenzt', () => {
    const s = setup();
    step(s, 5);
    const raw = JSON.parse(JSON.stringify(serialize(s.sim, 0)));
    raw.mission.passage = { time: -5, lastEnd: 'x', skipped: [99, 2, 'a'] };
    const f = new BaseSim();
    expect(applySave(f, raw)).toBe(true);
    const p = f.mission.passage!;
    expect(p.time).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(p.lastEnd)).toBe(true);
    for (const k of p.skipped) expect(Number.isInteger(k) && k >= 1 && k < M3.list.length + 1).toBe(true);
  });
});

describe('M5 25 – „Verfolger holen auf“: Torwache wächst mit der Fahrzeit', () => {
  const G = M3.gateGrow;
  const base = M3.gate.groups.reduce((a, g) => a + g.swarmers + g.bombers, 0);
  it('Stufen ab from je every s, höchstens max; Grundbesetzung + Höchststufe ≤ combat.maxEnemies (nie mehr als 24 zugleich)', () => {
    expect(gateGrowth(0)).toBe(0);
    expect(gateGrowth(G.from - 0.01)).toBe(0);
    expect(gateGrowth(G.from)).toBe(1);
    expect(gateGrowth(G.from + G.every)).toBe(2);
    expect(gateGrowth(1e6)).toBe(G.max);
    expect(gateSize(0)).toBe(base);
    expect(gateSize(G.max)).toBeLessThanOrEqual(TUNING.combat.maxEnemies);
    expect(gateNextGrowth(0)).toBe(G.from);
    expect(gateNextGrowth(G.from)).toBe(G.from + G.every);
    expect(gateNextGrowth(1e6)).toBe(Infinity);
    const w = passageGateWave(G.from + 2 * G.every);
    expect(w.groups.length).toBe(M3.gate.groups.length + 1);
    const extra = w.groups[w.groups.length - 1];
    expect(extra).toMatchObject({ dir: G.dir, t: G.t, swarmers: 3 * G.swarmers, bombers: 3 * G.bombers });
    expect(w.hpMul).toBeCloseTo((M3.gate.hpMul ?? 1) + 3 * G.hpPer);
    expect(passageGateWave(0)).toBe(M3.gate);
  });

  it('Rückmeldung je Stufe vor dem Tor (gateGrow), Torwache steht am Tor fest (gateT), Räuber mit gewachsener Härte; Checkpoint trägt gateT', () => {
    const s = setup();
    s.sim.voyage.drive = 'drift';
    expect(step(s, G.from + G.every + 1, { kill: true })).toBe(false);
    const grows = s.ev.filter((e) => e.kind === 'gateGrow');
    expect(grows.map((e) => (e.kind === 'gateGrow' ? e.grown : 0))).toEqual([1, 2]);
    expect(step(s, 900, { kill: true, until: () => s.ev.some((e) => e.kind === 'gate') })).toBe(true);
    const g = s.ev.find((e) => e.kind === 'gate')!;
    const pass = s.sim.mission.passage!;
    expect(pass.gateT).toBeDefined();
    const n = gateGrowth(pass.gateT!);
    expect(g.kind === 'gate' && g.grown).toBe(n);
    expect(g.kind === 'gate' && g.size).toBe(gateSize(n));
    // nach dem Tor wächst nichts mehr; die Definition bleibt bei gateT, auch wenn die Fahrzeit weiterläuft
    const before = s.ev.filter((e) => e.kind === 'gateGrow').length;
    step(s, 30);
    expect(s.ev.filter((e) => e.kind === 'gateGrow').length).toBe(before);
    expect(s.mission.waveDef()!.groups.reduce((a, q) => a + q.swarmers + q.bombers, 0)).toBe(gateSize(n));
    // Räuber der Torwelle haben die gewachsene Härte
    expect(step(s, 60, { until: () => s.combat.enemies.some((e) => e.alive && e.type === 'bomber') })).toBe(true);
    const b = s.combat.enemies.find((e) => e.alive && e.type === 'bomber')!;
    expect(b.maxHp).toBeCloseTo(TUNING.enemies.bomber.hp * TUNING.mission.difficulty.enemyHp * ((M3.gate.hpMul ?? 1) + n * G.hpPer), 3);
    // Speicherstand: gateT rund, kaputtes gateT verworfen bzw. auf ≤ time begrenzt
    const raw = JSON.parse(JSON.stringify(serialize(s.sim, 0)));
    const f = new BaseSim();
    expect(applySave(f, raw)).toBe(true);
    raw.mission.passage.gateT = 'x';
    const f2 = new BaseSim();
    expect(applySave(f2, raw)).toBe(true);
    expect(f2.mission.passage?.gateT).toBeUndefined();
    raw.mission.passage.gateT = 1e9;
    const f3 = new BaseSim();
    expect(applySave(f3, raw)).toBe(true);
    if (f3.mission.passage) expect(f3.mission.passage.gateT).toBeLessThanOrEqual(f3.mission.passage.time);
  });

  it('Passage: drehen alle Übrigen einer Welle schon ab (Bomben abgeworfen), ist die Welle vorbei – sie zählen als entkommen', () => {
    const s = setup();
    expect(step(s, 60, { until: () => s.sim.mission.phase === 'attack' && s.mission.pending.length === 0 && s.combat.count(1, false) > 0 })).toBe(true);
    for (const e of s.combat.enemies) if (e.alive) e.state = 'leave';
    const esc = s.sim.mission.stats.escaped;
    expect(step(s, 2, { until: () => s.sim.mission.phase === 'calm' })).toBe(true);
    expect(s.sim.mission.wavesDone).toBe(1);
    expect(s.sim.mission.stats.escaped).toBeGreaterThan(esc);
  });
});
