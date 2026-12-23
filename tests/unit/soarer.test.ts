import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { BaseSim } from '../../src/systems/base';
import { CombatSim, enemyHitRadius, type CombatWorld } from '../../src/systems/combat';
import { Mission, coreWaves, missionWaves } from '../../src/systems/mission';
import { applySave, serialize } from '../../src/systems/save';
import { pickColumn, soarerPhase } from '../../src/systems/soarer';

/**
 * M9 Stufe 3 (docs/specs/M9-glutriff.md 7.2, 7.3, 15.1; A15, A20): Aschesegler – Gleitflug zur Säule, Kreisen und Steigen, Kipphöhe,
 * Sturz mit Glutpfeil (nur Gebäude), Taumeln im Steigstoß, Aufgeben ohne Säule; Glutkerne (Raub, Abschuss ⇒ Schirm, Nachwachsen,
 * Bergen, Schlusswelle) und Speicherstand.
 */
const H = TUNING.physics.fixedStep;
const Q = TUNING.enemies.soarer;
const flat = (): CombatWorld => ({ groundAt: (x, z) => (Math.hypot(x, z) <= 30 ? 0 : null), heartBase: 0, socketBase: () => 0 });
const atNode = (node: 'J' | 'L') => {
  const sim = new BaseSim();
  sim.missionsWon.push('m1', 'm2', 'm3', 'm4', 'm5', ...(node === 'L' ? ['m6' as const] : []));
  sim.voyage.node = node; sim.voyage.visited.push('B', 'D', 'E', 'G', 'H', 'I', 'J', ...(node === 'L' ? ['K' as const, 'L' as const] : []));
  sim.setEnergy(50);
  return sim;
};
const SOCK = 6;
const run = (sim: BaseSim, combat: CombatSim, sec: number, each?: () => boolean | void) => {
  for (let i = 0; i < Math.round(sec / H); i++) { sim.beginStep(H); combat.step(H); sim.endStep(H); if (each?.()) return true; }
  return false;
};

describe('M9 Aschesegler: Werte (7.2)', () => {
  it('HP 45, Gleiten 13 m/s, Sinken 2,5, Kreis 10 m/7 m/s, Kipphöhe +40 ± 6, Sturz 32 m/s, Pfeil 40 in 10 m Höhe, Splitter 2,5 m', () => {
    expect(Q.hp).toBe(45); expect(Q.glide).toBe(13); expect(Q.sink).toBe(2.5);
    expect(Q.circleR).toBe(10); expect(Q.circleSpeed).toBe(7);
    expect(Q.tipAbove).toBe(40); expect(Q.tipJitter).toBe(6);
    expect(Q.dive).toBe(32); expect(Q.dropAt).toBe(10); expect(Q.dartDamage).toBe(40); expect(Q.dartSplash).toBe(2.5);
    expect(Q.seekRange).toBe(150); expect(Q.giveUp).toBe(25);
    expect(TUNING.time.reserve.killBonus.soarer).toBe(0.5);
  });
});

describe('M9 Aschesegler: Flug (7.2, A15)', () => {
  it('gleitet zur Säule, kreist, steigt bis zur Kipphöhe, stürzt auf den Steigschlot und wirft den Glutpfeil (Gebäude nimmt Schaden)', () => {
    const sim = atNode('J');
    sim.build(SOCK, 'vent', 'crystal', { instant: true, free: true });
    const combat = new CombatSim(sim, flat());
    run(sim, combat, 2);
    sim.mission.phase = 'attack';
    // neben einer Riffsäule, unter der Inselkante
    const col = sim.ember.columns.slice(0, sim.ember.count).find((c) => c.kind === 'riff' && c.on)!;
    expect(col).toBeDefined();
    const id = combat.spawn('soarer', col.x + 25, -40, col.z, { wave: 1 });
    const e = combat.enemies.find((q) => q.id === id)!;
    expect(e.tipY).toBeGreaterThanOrEqual(TUNING.heart.height + Q.tipAbove - Q.tipJitter);
    expect(e.tipY).toBeLessThanOrEqual(TUNING.heart.height + Q.tipAbove + Q.tipJitter);
    const seen = new Set<string>();
    const hp0 = sim.sockets[SOCK].hp;
    let maxY = -Infinity;
    const hit = run(sim, combat, 120, () => {
      if (!e.alive) return true;
      seen.add(soarerPhase(e));
      maxY = Math.max(maxY, e.y);
      return combat.events.some((q) => q.kind === 'dartImpact');
    });
    expect(hit).toBe(true);
    expect(seen.has('glide')).toBe(true);
    expect(seen.has('circle')).toBe(true);
    expect(seen.has('dive')).toBe(true);
    expect(maxY).toBeGreaterThanOrEqual(e.tipY - 0.5);
    expect(combat.soarerStats.darts).toBe(1);
    // Steigschlot ist das Ziel (Vorrang) – der Pfeil trifft ihn
    expect(e.target).toBe(SOCK);
    run(sim, combat, 0.2);
    expect(sim.sockets[SOCK].hp).toBeLessThan(hp0);
    expect(hp0 - sim.sockets[SOCK].hp).toBeCloseTo(Q.dartDamage * TUNING.mission.difficulty.enemyDamage, 3);
  });

  it('ohne erreichbare Säule (Glutstufe 0) dreht er nach giveUp s ab', () => {
    const sim = new BaseSim();
    const combat = new CombatSim(sim, flat());
    sim.mission.phase = 'attack';
    const id = combat.spawn('soarer', 60, 20, 0, { wave: 1 });
    const e = combat.enemies.find((q) => q.id === id)!;
    expect(pickColumn(e, (combat as unknown as { soarerCtx: Parameters<typeof pickColumn>[1] }).soarerCtx)).toBe(-1);
    run(sim, combat, Q.giveUp - 1);
    expect(e.state).toBe('approach');
    run(sim, combat, 2);
    expect(e.state === 'leave' || !e.alive).toBe(true);
  });

  it('Steigstoß im Kern ⇒ Taumeln (kein Steigen, Trefferkugel × 1,3)', () => {
    const sim = atNode('J');
    const combat = new CombatSim(sim, flat());
    run(sim, combat, 1);
    sim.mission.phase = 'attack';
    const ci = sim.ember.columns.findIndex((c, i) => i < sim.ember.count && c.kind === 'riff' && c.on);
    const col = sim.ember.columns[ci];
    const id = combat.spawn('soarer', col.x + Q.circleR, 0, col.z, { wave: 1 });
    const e = combat.enemies.find((q) => q.id === id)!;
    e.state = 'circle'; e.col = ci; e.tipY = 500;
    sim.ember.forcePulse(col.id);
    const tumbled = run(sim, combat, TUNING.ember.pulse.warn + TUNING.ember.pulse.duration + 0.5, () => e.tumble > 0);
    expect(tumbled).toBe(true);
    expect(enemyHitRadius(e)).toBeCloseTo(Q.hitRadius * TUNING.ember.pulse.tumbleHitMul, 9);
    // kein Steigen: die Steigrate sinkt auf −sink zu (Gleiter-Trägheit τ)
    run(sim, combat, 1.5);
    expect(e.vy).toBeLessThan(0);
  });
});

describe('M9 Mission 7 „Hohe Kerne“ (7.3, A20)', () => {
  const m7 = () => {
    const sim = atNode('L');
    sim.mission.id = 'm7';
    const combat = new CombatSim(sim, flat());
    const mission = new Mission(sim, combat);
    mission.reset();
    return { sim, combat, mission };
  };
  it('Wellenliste: W1–W3, Wiederholungen bis maxWaves, Schlusswelle', () => {
    const W = coreWaves();
    expect(W.length).toBe(TUNING.missions.m7.maxWaves + 1);
    expect(W[0].hpMul).toBe(1.6 * (TUNING.missions.m7.list[0].hpMul! / 1.6));
    expect(W[W.length - 1]).toBe(TUNING.missions.m7.final);
    expect(missionWaves('m7')).toBe(W);
    expect(W[3].hpMul!).toBeCloseTo(W[2].hpMul! + TUNING.missions.m7.repeatHpStep, 9);
  });

  it('Segler raubt den Kern, Abschuss ⇒ Kern sinkt am Schirm; Figur birgt ⇒ +40 E; 3 Kerne ⇒ Schlusswelle; Sieg', () => {
    const { sim, combat, mission } = m7();
    run(sim, combat, 0.1, () => { mission.step(H); });
    const C = mission.cores;
    // V8: zu Beginn glüht nur der erste Kern, die übrigen schlummern bis nach ihrer Welle
    expect(C.list.map((c) => c.st)).toEqual(TUNING.missions.m7.cores.map((c) => (c.ripe > 0 ? 'regrow' : 'needle')));
    mission.setCores(0);
    expect(C.list.every((c) => c.st === 'needle')).toBe(true);
    // Raub über die Schnittstelle (wie der Sturz eines Seglers)
    const id = combat.spawn('soarer', C.list[0].x, C.list[0].y + 5, C.list[0].z, { wave: 1 });
    const e = combat.enemies.find((q) => q.id === id)!;
    expect(C.atColumn('L:c1')).toBe(0);
    expect(C.grab(0, id)).toBe(true);
    e.state = 'carry'; e.core = 0; e.st = 0;
    expect(C.available(0)).toBe(false);
    combat.damageEnemy(id, 9999, 'debug');
    expect(e.alive).toBe(false);
    expect(C.list[0].st).toBe('falling');
    // Figur birgt den fallenden Kern
    sim.setEnergy(0);
    const e0 = sim.stored;
    expect(mission.takeCore(0, 'figure')).toBe(true);
    expect(sim.stored).toBeCloseTo(e0 + TUNING.missions.m7.coreEnergy, 6);
    expect(sim.mission.cores!.got).toEqual(['c1']);
    // + 1 s Reservekapazität je Kern, nur in Mission 7
    const rm = sim.reserveMax;
    expect(mission.takeCore(1, 'hook')).toBe(true);
    expect(mission.deliverCores()).toBe(1);
    expect(sim.reserveMax).toBeCloseTo(rm + TUNING.missions.m7.coreReserveCap, 9);
    expect(mission.takeCore(2, 'figure')).toBe(true);
    expect(sim.mission.cores!.finalDue).toBe(true);
    // in der Ruhe: Schlusswelle nach finalDelay s
    expect(sim.mission.phase).toBe('calm');
    expect(sim.mission.timer).toBeLessThanOrEqual(TUNING.missions.m7.finalDelay);
  });

  it('entkommener Segler mit Kern ⇒ Kern verloren, wächst in 90 s nach', () => {
    const { sim, combat, mission } = m7();
    mission.setCores(0);
    run(sim, combat, 0.1, () => { mission.step(H); });
    const C = mission.cores;
    const id = combat.spawn('soarer', C.list[3].x, C.list[3].y, C.list[3].z, { wave: 1 });
    const e = combat.enemies.find((q) => q.id === id)!;
    C.grab(3, id); e.state = 'carry'; e.core = 3; e.st = 0;
    run(sim, combat, Q.coreCarry + 0.2, () => { mission.step(H); });
    expect(e.alive).toBe(false);
    expect(C.list[3].st).toBe('regrow');
    expect(sim.mission.cores!.regrow.c4).toBeGreaterThan(TUNING.missions.m7.regrow - 1);
    run(sim, combat, TUNING.missions.m7.regrow + 0.5, () => { mission.step(H); });
    expect(C.list[3].st).toBe('needle');
  });

  it('R1 Zeitlimit während des Tragens (allLeave): entkommt ⇒ Kern verloren (nicht ewig „carried“), folgt bis dahin dem Segler', () => {
    const { sim, combat, mission } = m7();
    mission.setCores(0);
    run(sim, combat, 0.1, () => { mission.step(H); });
    const C = mission.cores;
    const id = combat.spawn('soarer', C.list[3].x, C.list[3].y, C.list[3].z, { wave: 1 });
    const e = combat.enemies.find((q) => q.id === id)!;
    C.grab(3, id); e.state = 'carry'; e.core = 3; e.st = 0;
    // zweiter Segler im Sturz auf einen Kern auf der Nadel: gibt ihn beim Abdrehen auf
    const id2 = combat.spawn('soarer', C.list[1].x + 30, C.list[1].y + 20, C.list[1].z, { wave: 1 });
    const e2 = combat.enemies.find((q) => q.id === id2)!;
    e2.state = 'dive'; e2.core = 1; e2.st = 0;
    expect(combat.allLeave()).toBeGreaterThanOrEqual(2);
    expect(e.state).toBe('leave');
    expect(e.core).toBe(3);
    expect(e2.core).toBe(-1);
    run(sim, combat, 0.5, () => { mission.step(H); });
    expect(C.list[3].st).toBe('carried');
    expect(Math.hypot(C.list[3].x - e.x, C.list[3].z - e.z)).toBeLessThan(0.01);
    expect(soarerPhase(e)).toBe('leave');
    const done = run(sim, combat, 120, () => { mission.step(H); return !e.alive; });
    expect(done).toBe(true);
    expect(C.list[3].st).toBe('regrow');
    expect(C.list[1].st).toBe('needle');
  });

  it('R1 Zeitlimit während des Tragens (allLeave): abgeschossen ⇒ Kern sinkt am Schirm', () => {
    const { sim, combat, mission } = m7();
    mission.setCores(0);
    run(sim, combat, 0.1, () => { mission.step(H); });
    const C = mission.cores;
    const id = combat.spawn('soarer', C.list[2].x, C.list[2].y, C.list[2].z, { wave: 1 });
    const e = combat.enemies.find((q) => q.id === id)!;
    C.grab(2, id); e.state = 'carry'; e.core = 2; e.st = 0;
    combat.allLeave();
    run(sim, combat, 0.5, () => { mission.step(H); });
    combat.damageEnemy(id, 9999, 'debug');
    expect(e.alive).toBe(false);
    expect(C.list[2].st).toBe('falling');
    expect(mission.takeCore(2, 'figure')).toBe(true);
  });

  it('Speicherstand: got/regrow bleiben; Kern unterwegs gilt als „wächst nach“; Härtung', () => {
    const { sim, combat, mission } = m7();
    mission.setCores(0);
    run(sim, combat, 0.1, () => { mission.step(H); });
    mission.takeCore(1, 'figure');
    mission.takeCore(0, 'hook');
    run(sim, combat, 0.1, () => { mission.step(H); });
    const raw = JSON.parse(JSON.stringify(serialize(sim, 0)));
    expect(raw.mission.cores.got).toEqual(['c2']);
    expect(raw.mission.cores.regrow.c1).toBe(TUNING.missions.m7.regrow);
    const sim2 = atNode('L');
    expect(applySave(sim2, raw)).toBe(true);
    expect(sim2.mission.cores!.got).toEqual(['c2']);
    // Härtung: fremde IDs, Doppel, zu viele, regrow außerhalb
    raw.mission.cores = { got: ['c1', 'c1', 'x', 'c2', 'c3', 'c4'], regrow: { c4: 999, c1: 5 }, final: true };
    const sim3 = atNode('L');
    expect(applySave(sim3, raw)).toBe(true);
    expect(sim3.mission.cores!.got).toEqual(['c1', 'c2', 'c3']);
    // c4 reift erst später (ripe > 0): ein Wert über regrow bedeutet „schlummert“
    expect(sim3.mission.cores!.regrow).toEqual({ c4: TUNING.missions.m7.dormant });
    expect(sim3.mission.cores!.final).toBe(false);
    expect(sim3.mission.cores!.finalDue).toBe(true);
    // c1 reift von Beginn an: zu großer Wert wird auf regrow begrenzt
    raw.mission.cores = { got: [], regrow: { c1: 999, c2: 1e9 } };
    const sim4 = atNode('L');
    expect(applySave(sim4, raw)).toBe(true);
    expect(sim4.mission.cores!.regrow).toEqual({ c1: TUNING.missions.m7.regrow, c2: TUNING.missions.m7.dormant });
  });

  it('V8: schlummernde Kerne reifen in der Ruhe nach ihrer Welle (ripeDelay s), geplante Segler steigen zu ihnen; Speicherstand', () => {
    const M = TUNING.missions.m7;
    const { sim, combat, mission } = m7();
    run(sim, combat, 0.1, () => { mission.step(H); });
    const C = mission.cores;
    const k = M.cores.findIndex((c) => c.ripe === 1);
    expect(C.list[k].st).toBe('regrow');
    // Speicherstand mitten in der ersten Ruhe: der schlummernde Kern bleibt schlummernd
    const raw = JSON.parse(JSON.stringify(serialize(sim, 0)));
    expect(raw.mission.cores.regrow[M.cores[k].id]).toBe(M.dormant);
    const sim2 = atNode('L');
    expect(applySave(sim2, raw)).toBe(true);
    expect(sim2.mission.cores!.regrow[M.cores[k].id]).toBe(M.dormant);
    // lange warten: ohne Wellenende reift er nicht
    run(sim, combat, M.regrow + 5, () => { if (sim.mission.phase === 'calm') sim.mission.timer = 999; mission.step(H); });
    expect(C.list[k].st).toBe('regrow');
    // Welle 1 vorbei (Debug-Weg wie im Spiel: Ruhe, Wellenzahl 1) ⇒ ripen ⇒ nach ripeDelay s auf der Nadel, Segler steigen auf
    sim.mission.wavesDone = 1;
    expect(C.ripen(1)).toBe(1);
    expect(C.list[k].t).toBeCloseTo(M.ripeDelay, 9);
    const soar0 = combat.enemies.filter((e) => e.alive && e.type === 'soarer').length;
    run(sim, combat, M.ripeDelay + 0.2, () => { sim.mission.timer = 999; mission.step(H); });
    expect(C.list[k].st).toBe('needle');
    expect(combat.enemies.filter((e) => e.alive && e.type === 'soarer').length).toBe(soar0 + M.ripeSoarers);
    // spätere Kerne schlummern weiter
    for (let i = 0; i < M.cores.length; i++) if (M.cores[i].ripe > 1) expect(C.list[i].st).toBe('regrow');
  });
});
