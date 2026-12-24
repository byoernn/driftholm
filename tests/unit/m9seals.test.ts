import { describe, expect, it } from 'vitest';
import { TUNING, type MissionId } from '../../src/config/tuning';
import { BaseSim } from '../../src/systems/base';
import { CombatSim, type CombatWorld } from '../../src/systems/combat';
import { Mission, missionWaves, type MissionEvent } from '../../src/systems/mission';
import { applySave, serialize } from '../../src/systems/save';
import { ringCross, sealSpot, sealWave, SEAL_IDS } from '../../src/systems/seals';

/**
 * M9 Stufe 4b (docs/specs/M9-glutriff.md 9.2, A22; Tests T8-Logik): Mission 9 „Kalte Siegel“ – Siegel nur beim Durchflug von unten
 * nach oben, Wächter im Ring sperrt, Nord nur im Steigstoß erreichbar, Wellen schwächer je Siegel, Wiederholwelle, Schlusswelle, Sieg,
 * Belohnung Halle/Schlot, Speicherstand (Härtung). Zielhilfe des Gleiter-MG auf Segler und Krampen.
 */
const H = TUNING.physics.fixedStep;
const M9 = TUNING.missions.m9;
const WON8: MissionId[] = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8'];
const flat = (): CombatWorld => ({ groundAt: (x, z) => (Math.hypot(x, z) <= 30 ? 0 : null), heartBase: 0, socketBase: () => 0 });
const setup = () => {
  const sim = new BaseSim();
  sim.missionsWon.push(...WON8);
  sim.campaign.chapter2.unlocked = true;
  sim.voyage.node = 'M';
  sim.voyage.visited.push('B', 'D', 'E', 'G', 'H', 'I', 'J', 'K', 'L', 'M');
  sim.setEnergy(sim.capacity);
  const combat = new CombatSim(sim, flat());
  const mission = new Mission(sim, combat);
  sim.mission.id = 'm9';
  mission.begin('m9');
  return { sim, combat, mission };
};
const step = (sim: BaseSim, combat: CombatSim, mission: Mission, ev: MissionEvent[]) => {
  sim.beginStep(H); combat.step(H); mission.step(H); sim.endStep(H);
  ev.push(...mission.events); mission.events.length = 0;
  combat.events.length = 0; sim.events.length = 0;
};
const p = { x: 0, y: 0, z: 0 };

describe('M9 Mission 9: Werte (9.2)', () => {
  it('drei Siegel (Ost 70 m/80°/+10, Süd 95 m/200°/−40, Nord 110 m/330°/+55 nur im Stoß), Ring 6 m, Ruhe 90/50 s (M10), 4 Wellen + Schluss', () => {
    expect(M9.seals.map((s) => [s.id, s.dist, s.deg, s.h, s.pulseOnly])).toEqual([['east', 70, 80, 10, false], ['south', 95, 200, -40, false], ['north', 110, 330, 55, true]]);
    expect(M9.ringR).toBe(6);
    expect([M9.calmFirst, M9.calmBetween, M9.finalDelay]).toEqual([90, 50, 12]);
    expect(missionWaves('m9').length).toBe(4);
    expect(M9.sealEase).toEqual({ swarmers: 2, hp: 0.05 });
    expect(TUNING.missions.order).toContain('m9');
    expect(TUNING.travel.nodes.find((n) => n.id === 'M')!.mission).toBe('m9');
    expect(M9.list.map((w) => w.groups.reduce((a, g) => a + (g.guards ?? 0), 0))).toEqual([2, 2, 2, 3]);
  });
});

describe('M9 Mission 9: Siegel (9.2, A22)', () => {
  it('Durchflug von unten nach oben schließt, von oben nach unten oder neben dem Ring nicht', () => {
    sealSpot(0, p);
    expect(ringCross(0, p.x, p.y - 2, p.z, p.x + 0.5, p.y + 1, p.z, 3)).toBe('pass');
    expect(ringCross(0, p.x, p.y + 2, p.z, p.x, p.y - 1, p.z, -3)).toBe('wrong');
    expect(ringCross(0, p.x + 7, p.y - 1, p.z, p.x + 7, p.y + 1, p.z, 3)).toBe('');
    expect(ringCross(0, p.x, p.y - 1, p.z, p.x, p.y - 0.5, p.z, 3)).toBe('');
    // Korrekturrunde 4c (Review 6): Mindest-Steigwinkel – flach durch den Ring zählt nicht (wie falsch herum), steil schon
    const M = TUNING.missions.m9, DEGR = Math.PI / 180;
    expect(M.minClimbDeg).toBe(15);
    const flatH = 0.2 / Math.tan((M.minClimbDeg - 3) * DEGR), steepH = 0.2 / Math.tan((M.minClimbDeg + 3) * DEGR);
    expect(ringCross(0, p.x - flatH / 2, p.y - 0.1, p.z, p.x + flatH / 2, p.y + 0.1, p.z, 3)).toBe('wrong');
    expect(ringCross(0, p.x - steepH / 2, p.y - 0.1, p.z, p.x + steepH / 2, p.y + 0.1, p.z, 3)).toBe('pass');
    // großer Schritt (Ruckler, 3× Zeit): Kreuzungspunkt wird auf der Ringebene interpoliert – Start und Ziel weit außerhalb des Rings
    expect(ringCross(0, p.x - 8, p.y - 12, p.z, p.x + 8, p.y + 12, p.z, 20)).toBe('pass');
    expect(ringCross(0, p.x - 2, p.y - 12, p.z, p.x + 30, p.y + 12, p.z, 20)).toBe('');
    const { sim, combat, mission } = setup();
    const ev: MissionEvent[] = [];
    sealSpot(1, p);
    expect(mission.gliderPass(p.x, p.y + 1, p.z, p.x, p.y - 1, p.z, -2)).toBe(-1);
    expect(mission.gliderPass(p.x, p.y - 1, p.z, p.x, p.y + 1, p.z, 2)).toBe(1);
    step(sim, combat, mission, ev);
    expect(sim.mission.seals!.south).toBe(true);
    expect(mission.events.length + ev.length).toBeGreaterThan(0);
  });
  it('Wächter im Ring sperrt den Durchflug; er kreist im Ring; Siegel zu ⇒ Wächter drehen ab', () => {
    const { sim, combat, mission } = setup();
    const ev: MissionEvent[] = [];
    sealSpot(0, p);
    const id = combat.spawn('soarer', p.x + 15, p.y - 20, p.z, { wave: 0, guard: 0 });
    for (let i = 0; i < Math.round(25 / H); i++) step(sim, combat, mission, ev);
    const g = combat.get(id)!;
    expect(Math.hypot(g.x - p.x, g.z - p.z)).toBeLessThan(M9.ringR);
    expect(Math.abs(g.y - p.y)).toBeLessThan(3);
    expect(mission.guardInRing(0)).toBe(true);
    expect(mission.gliderPass(p.x, p.y - 1, p.z, p.x, p.y + 1, p.z, 2)).toBe(-1);
    expect(mission.events.some((e) => e.kind === 'sealBlocked')).toBe(true);
    expect(mission.closeSeal(0)).toBe(true);
    expect(combat.get(id)!.guard).toBe(-1);
    expect(combat.get(id)!.state).toBe('leave');
  });
  it('Nordsäule trägt nur im Steigstoß bis zum Ring', () => {
    const { sim, combat, mission } = setup();
    const ev: MissionEvent[] = [];
    sim.mission.phase = 'attack';
    for (let i = 0; i < 3; i++) step(sim, combat, mission, ev);
    sealSpot(2, p);
    const col = sim.ember.columns.find((c) => c.id === 'M:seal-north')!;
    expect(col).toBeTruthy();
    expect(col.on).toBe(true);
    col.pulse = 'idle';
    expect(sim.ember.gliderLift(p.x, p.y, p.z)).toBe(0);
    expect(sim.ember.gliderLift(p.x, p.y - 20, p.z)).toBeGreaterThan(0);
    col.pulse = 'blow';
    expect(sim.ember.gliderLift(p.x, p.y, p.z)).toBeGreaterThan(0);
    // Ost und Süd tragen ohne Stoß bis über den Ring
    sealSpot(1, p);
    const s = sim.ember.columns.find((c) => c.id === 'M:seal-south')!;
    s.pulse = 'idle';
    expect(sim.ember.gliderLift(p.x, p.y + 2, p.z)).toBeGreaterThan(0);
  });
});

describe('M9 Mission 9: Wellen und Sieg (9.2, A22)', () => {
  it('je Siegel −2 Schwärmer je Gruppe und −0,05 Härte; nach W4 kehrt W4 wieder (+0,05); alle Siegel ⇒ Schlusswelle ⇒ Sieg', () => {
    const { sim, combat, mission } = setup();
    const ev: MissionEvent[] = [];
    const w0 = sealWave(0, sim.mission.seals);
    expect(w0.groups[0].swarmers).toBe(M9.list[0].groups[0].swarmers);
    mission.closeSeal(0);
    const w1 = sealWave(0, sim.mission.seals);
    expect(w1.groups[0].swarmers).toBe(M9.list[0].groups[0].swarmers - 2);
    expect(w1.hpMul).toBeCloseTo(M9.list[0].hpMul! - 0.05, 9);
    // Wellen bis über W4 hinaus (Wiederholung) – ohne Gegner-KI läuft jede Welle in den Timeout
    combat.aiEnabled = false;
    let guard = 0;
    while (sim.mission.seals!.repeats < 1 && guard++ < 200000) step(sim, combat, mission, ev);
    expect(sim.mission.seals!.repeats).toBe(1);
    expect(sim.mission.wavesDone).toBe(M9.list.length - 1);
    expect(mission.def(3)!.hpMul).toBeCloseTo(M9.list[3].hpMul! + 0.05 - 0.05, 9);
    expect(ev.filter((e) => e.kind === 'waveEnd').map((e) => (e as { wave: number }).wave)).toEqual([1, 2, 3, 4]);
    // W2-Belohnung: Halle (keine im Besitz)
    const w2 = ev.find((e) => e.kind === 'waveEnd' && e.wave === 2) as { rewards: readonly { kind: string; key?: string }[] };
    expect(w2.rewards.some((r) => r.key === 'hangar:crystal')).toBe(true);
    // in der Ruhe: restliche Siegel ⇒ Schlusswelle nach finalDelay
    expect(sim.mission.phase).toBe('calm');
    mission.closeSeal(1); mission.closeSeal(2);
    expect(ev.concat(mission.events).some((e) => e.kind === 'sealsAll')).toBe(true);
    expect(sim.mission.timer).toBeLessThanOrEqual(M9.finalDelay + 1e-9);
    guard = 0;
    while (sim.mission.phase !== 'won' && guard++ < 100000) step(sim, combat, mission, ev);
    expect(sim.mission.phase).toBe('won');
    expect(sim.missionsWon).toContain('m9');
  });
  it('W2 gibt einen Glut-Schlot, wenn schon eine Halle im Besitz ist', () => {
    const { sim, combat, mission } = setup();
    const ev: MissionEvent[] = [];
    sim.build(5, 'hangar', 'crystal', { instant: true, free: true });
    combat.aiEnabled = false;
    mission.startWave(2, { skipWarning: true });
    let guard = 0;
    while (!ev.some((e) => e.kind === 'waveEnd') && guard++ < 100000) step(sim, combat, mission, ev);
    const w2 = ev.find((e) => e.kind === 'waveEnd') as { rewards: readonly { kind: string; key?: string }[] };
    expect(w2.rewards.some((r) => r.key === 'vent:glut')).toBe(true);
    expect(w2.rewards.some((r) => r.key === 'hangar:crystal')).toBe(false);
  });
  it('Wächter: W1 plant 2 Wächter an offenen Ringen (höchstens guardMax je Ring), sie zählen zu keiner Welle', () => {
    const { sim, combat, mission } = setup();
    mission.closeSeal(0);
    const sp = mission.buildSpawns(mission.def(0)!);
    const g = sp.filter((q) => q.guard !== undefined);
    expect(g.length).toBe(2);
    expect(g.every((q) => q.guard !== 0)).toBe(true);
    mission.startWave(1, { skipWarning: true });
    const ev: MissionEvent[] = [];
    for (let i = 0; i < Math.round(10 / H); i++) step(sim, combat, mission, ev);
    expect(combat.guardsAt(1) + combat.guardsAt(2)).toBe(2);
    for (const e of combat.enemies) if (e.alive && e.guard >= 0) expect(e.wave).toBe(0);
  });
});

describe('M9 Mission 9: Speicherstand (15.1, 15.4)', () => {
  it('Siegel rund; Härtung: unbekannte Schlüssel weg, Wiederholungen begrenzt, finalDue bei drei Siegeln', () => {
    const { sim, mission } = setup();
    mission.closeSeal(0); mission.closeSeal(2);
    sim.mission.seals!.repeats = 2;
    const raw = JSON.parse(JSON.stringify(serialize(sim, 0)));
    const f = new BaseSim();
    expect(applySave(f, raw)).toBe(true);
    expect(f.mission.id).toBe('m9');
    expect(f.mission.seals).toEqual({ east: true, south: false, north: true, repeats: 2, finalDue: false, final: false });
    const bad = JSON.parse(JSON.stringify(raw));
    Object.assign(bad.mission.seals, { south: true, west: true, repeats: 1e9, final: true });
    const g = new BaseSim();
    expect(applySave(g, bad)).toBe(true);
    expect(g.mission.seals).toEqual({ east: true, south: true, north: true, repeats: 99, finalDue: true, final: false });
    expect(SEAL_IDS).toEqual(['east', 'south', 'north']);
  });
});

describe('M9 Gleiter-MG: Zielhilfe (14.1)', () => {
  it('lenkt im Kegel auf Segler und fliegende Krampen (Pad/Touch 4°, Maus 1,5°)', () => {
    const { combat } = setup();
    const W = TUNING.glider.gun;
    expect(W.aimAssistDeg).toBe(4); expect(W.aimAssistDegMouse).toBe(1.5);
    combat.aiEnabled = false;
    for (const type of ['soarer', 'clamp'] as const) {
      for (const e of combat.enemies) e.alive = false;
      combat.spawn(type, 60, 20, 2, { wave: 1 });
      const e = combat.enemies.find((q) => q.alive)!;
      e.vx = e.vy = e.vz = 0;
      const dir = { x: 1, y: 0, z: 0 };
      // Ziel liegt ≈ 1,9° neben der Schussrichtung (seitlich 2 m auf 60 m), auf Höhe des Laufs
      expect(combat.aimAssist(0, 20, 0, dir, W.aimAssistDeg, W.speed)).toBe(true);
      expect(dir.z).toBeGreaterThan(0.02);
      const d2 = { x: 1, y: 0, z: 0 };
      expect(combat.aimAssist(0, 20, 0, d2, W.aimAssistDegMouse, W.speed)).toBe(false);
    }
  });
});
