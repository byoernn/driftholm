import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { DEG } from '../../src/core/math';
import { BaseSim } from '../../src/systems/base';
import { bombDamage, CombatSim, distToCylinder, leadPoint, segmentCylinder, segmentSphere, type CombatWorld } from '../../src/systems/combat';
import { predictImpact } from '../../src/systems/enemies';
import { Mission, applyReward } from '../../src/systems/mission';
import { buildingStats } from '../../src/systems/types';

const H = 1 / 60;
const ISLAND = 30;
const flatWorld = (): CombatWorld => ({
  groundAt: (x, z) => (Math.hypot(x, z) <= ISLAND ? 0 : null),
  heartBase: 0,
  socketBase: () => 0,
});
const setup = () => {
  const sim = new BaseSim();
  const combat = new CombatSim(sim, flatWorld());
  return { sim, combat };
};
const run = (combat: CombatSim, seconds: number, each?: () => void) => {
  for (let i = 0; i < Math.round(seconds / H); i++) { combat.step(H); each?.(); }
};

describe('M3 Geometrie und Schadensregeln', () => {
  it('Bombenschaden C12: 50 bis 1,5 m, 15 bei 4,0 m, 0 bei 4,2 m', () => {
    expect(bombDamage(0)).toBe(50);
    expect(bombDamage(1.5)).toBe(50);
    expect(bombDamage(4.0)).toBeCloseTo(15, 6);
    expect(bombDamage(4.2)).toBe(0);
  });
  it('Abstand zum Zylinder, Segment-Treffer', () => {
    const c = { x: 0, y: 0, z: 0, r: 1.4, h: 3.2 };
    expect(distToCylinder(0, 1, 0, c)).toBe(0);
    expect(distToCylinder(3.4, 1, 0, c)).toBeCloseTo(2, 6);
    expect(distToCylinder(0, 6.2, 0, c)).toBeCloseTo(3, 6);
    expect(segmentCylinder(-5, 1, 0, 5, 1, 0, c)).toBe(true);
    expect(segmentCylinder(-5, 5, 0, 5, 5, 0, c)).toBe(false);
    expect(segmentSphere(-5, 0, 0, 5, 0, 0, 0, 1, 0, 1.4)).toBeCloseTo(0.5, 6);
    expect(segmentSphere(-5, 0, 0, 5, 0, 0, 0, 2, 0, 1.4)).toBe(-1);
  });
  it('Vorhalt: Abfangpunkt eines bewegten Ziels', () => {
    const o = { x: 0, y: 0, z: 0, t: 0 };
    leadPoint(0, 0, 0, 0, 0, -70, 16, 0, 0, 140, o);
    expect(o.x).toBeGreaterThan(7.5);
    expect(o.x).toBeLessThan(8.5);
  });
  it('Fallzeit aus 28 m: 1,53 ± 0,05 s', () => {
    expect(predictImpact(0, 28, 0, 6, 0, 0, { x: 0, z: 0, t: 0 }).t).toBeCloseTo(1.53, 1);
  });
});

describe('M3 Kuppel (C29–C31)', () => {
  it('versorgte Kuppel über dem Herz: −40 HP, −3 E; ohne Kuppel −100', () => {
    const { sim, combat } = setup();
    expect(combat.applyDamage({ kind: 'heart' }, 100).applied).toBe(100);
    expect(sim.heartHp).toBe(700);
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    sim.setEnergy(50);
    const r = combat.applyDamage({ kind: 'heart' }, 100);
    expect(r.applied).toBeCloseTo(40, 9);
    expect(sim.heartHp).toBeCloseTo(660, 9);
    expect(sim.stored).toBeCloseTo(47, 9);
  });
  it('M3.1 (E7): leerer Speicher → Pylon bleibt an, nur der bezahlbare Teil wird gedämpft', () => {
    const { sim, combat } = setup();
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    sim.setEnergy(0.5);
    // 0,5 E zahlen 10 HP Dämpfung
    expect(combat.applyDamage({ kind: 'heart' }, 100).applied).toBeCloseTo(90, 6);
    expect(sim.sockets[3].on).toBe(true);
    expect(sim.events.some((e) => (e.kind as string) === 'pylonAutoOff')).toBe(false);
    expect(combat.applyDamage({ kind: 'heart' }, 10).applied).toBe(10);
  });
  it('zwei Kuppeln stapeln nicht; Kosten beim näheren Pylon', () => {
    const { sim, combat } = setup();
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    sim.build(6, 'pylon', 'glut', { instant: true, free: true });
    sim.setEnergy(80);
    expect(combat.coveringPylon(sim.sockets[3].x, sim.sockets[3].z)).toBe(3);
    expect(combat.applyDamage({ kind: 'heart' }, 100).applied).toBeCloseTo(40, 9);
  });
  it('C31: Kosten beim näheren Pylon (angedockter Gleiter unter beiden Kuppeln, Pylon 3 näher)', () => {
    const { sim, combat } = setup();
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    sim.build(6, 'pylon', 'glut', { instant: true, free: true });
    sim.setEnergy(80);
    combat.glider = { airborne: false, present: true, x: 1, y: 2, z: 3, vx: 0, vy: 0, vz: 0 };
    const d3 = Math.hypot(1 - sim.sockets[3].x, 3 - sim.sockets[3].z), d6 = Math.hypot(1 - sim.sockets[6].x, 3 - sim.sockets[6].z);
    expect(d6).toBeLessThanOrEqual(buildingStats('pylon', 'glut').domeRadius);
    expect(d3).toBeLessThan(d6);
    expect(combat.coveringPylon(1, 3)).toBe(3);
    // gedämpft einmal (nicht doppelt), Kosten einmal
    expect(combat.applyDamage({ kind: 'glider' }, 100).applied).toBeCloseTo(40, 9);
    expect(sim.stored).toBeCloseTo(80 - 60 * TUNING.build.buildings.pylon.absorbCost, 9);
    expect(combat.events.find((e) => e.kind === 'damage')).toMatchObject({ pylon: 3 });
    // Speicher reicht nicht (M3.1): nur der bezahlbare Teil wird gedämpft, beide Pylone bleiben an
    sim.setEnergy(0.5);
    expect(combat.applyDamage({ kind: 'glider' }, 50).applied).toBeCloseTo(40, 6);
    expect(sim.sockets[3].on).toBe(true);
    expect(sim.sockets[6].on).toBe(true);
    expect(combat.coveringPylon(1, 3)).toBe(3);
  });
  it('domePass: Bolzen tritt in eine versorgte Kuppel ein → genau ein Ereignis auf der Hülle; ausgeschaltet keins', () => {
    const { sim, combat } = setup();
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    sim.setEnergy(50);
    const s3 = sim.sockets[3];
    const e = combat.enemies[0];
    combat.spawn('swarmer', s3.x + 40, 4, s3.z);
    const fire = () => (combat as unknown as { fireBolt(e: unknown, x: number, y: number, z: number): void }).fireBolt(e, s3.x - 40, 4, s3.z);
    e.x = s3.x + 30; e.y = 4; e.z = s3.z; e.facingYaw = Math.PI; e.facingPitch = 0;
    combat.aiEnabled = false;
    fire();
    for (let i = 0; i < 40; i++) combat.step(H);
    const ev = combat.events.filter((q) => q.kind === 'domePass');
    expect(ev.length).toBe(1);
    const p = ev[0] as { pylon: number; x: number; y: number; z: number };
    expect(p.pylon).toBe(3);
    const R = buildingStats('pylon', 'crystal').domeRadius, Ry = R * TUNING.build.buildings.pylon.domeHeight;
    expect(((p.x - s3.x) / R) ** 2 + (p.y / Ry) ** 2 + ((p.z - s3.z) / R) ** 2).toBeCloseTo(1, 6);
    combat.events = [];
    sim.togglePylon(3);
    for (const b of combat.bolts) b.alive = false;
    fire();
    for (let i = 0; i < 40; i++) combat.step(H);
    expect(combat.events.some((q) => q.kind === 'domePass')).toBe(false);
  });
  it('Nachbesserung: fliegender Gleiter wird von der Kuppel nicht gedämpft, angedockter schon', () => {
    const { sim, combat } = setup();
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    sim.setEnergy(80);
    const g = { airborne: true, present: true, x: 5, y: 8, z: 10, vx: 0, vy: 0, vz: 0 };
    combat.glider = g;
    expect(combat.applyDamage({ kind: 'glider' }, 100)).toEqual({ applied: 100, absorbed: 0 });
    expect(sim.stored).toBe(80);
    g.airborne = false;
    expect(combat.applyDamage({ kind: 'glider' }, 100).applied).toBeCloseTo(40, 9);
  });
  it('Radien: Kristall 15, Glut 19,5 (Tuning und buildingStats)', () => {
    expect(TUNING.build.buildings.pylon.radius).toBe(15);
    expect(buildingStats('pylon', 'crystal').domeRadius).toBe(15);
    expect(buildingStats('pylon', 'glut').domeRadius).toBeCloseTo(19.5, 9);
  });
});

describe('M3 Gegner', () => {
  it('C7: Anfluggeschwindigkeit horizontal 16 bzw. 6 m/s', () => {
    const { combat } = setup();
    const a = combat.spawn('swarmer', 220, 30, 0);
    const b = combat.spawn('bomber', 0, 30, 220);
    run(combat, 2);
    const s = combat.get(a)!, bo = combat.get(b)!;
    expect(Math.hypot(s.vx, s.vz)).toBeCloseTo(16, 6);
    expect(Math.hypot(bo.vx, bo.vz)).toBeCloseTo(6, 6);
    expect(s.state).toBe('approach');
  });
  it('C8: Zielwahl Turm → Gebäude → Herzstein, Wechsel nach Zerstörung', () => {
    const { sim, combat } = setup();
    const id = combat.spawn('swarmer', 200, 30, -150);
    expect(combat.get(id)!.target).toBe(0);
    sim.build(2, 'windmill', 'crystal', { instant: true, free: true });
    sim.damage(0, 1e4); sim.damage(1, 1e4);
    combat.step(H);
    expect(combat.get(id)!.target).toBe(2);
    sim.damage(2, 1e4);
    combat.step(H);
    expect(combat.get(id)!.target).toBe('heart');
  });
  it('C9: kreisender Schwärmer bleibt 14–22 m vom Ziel und ≥ 3 m über Gelände (Seeds 1–10)', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const { sim, combat } = setup();
      combat.rng.seed(seed);
      for (const s of sim.sockets) s.state = 'empty', s.type = null;
      const id = combat.spawn('swarmer', 100, 25, 40, { target: 'heart' });
      let t = 0, circleT = -1;
      let minR = Infinity, maxR = 0, minClear = Infinity;
      run(combat, 40, () => {
        t += H;
        const e = combat.get(id)!;
        if (e.state === 'circle' && circleT < 0) circleT = t;
        if (circleT >= 0 && t > circleT + 6) {
          const r = Math.hypot(e.x, e.z);
          minR = Math.min(minR, r); maxR = Math.max(maxR, r);
          minClear = Math.min(minClear, e.y - 0);
        }
      });
      expect(minR, `seed ${seed}`).toBeGreaterThanOrEqual(14);
      expect(maxR, `seed ${seed}`).toBeLessThanOrEqual(22);
      expect(minClear).toBeGreaterThanOrEqual(3);
    }
  });
  it('C10: Bolzen alle 1,5 s, 6 Schaden am Ziel', () => {
    const { sim, combat } = setup();
    for (const s of sim.sockets) s.state = 'empty', s.type = null;
    const id = combat.spawn('swarmer', 60, 12, 0, { target: 'heart' });
    const times: number[] = [];
    let t = 0;
    run(combat, 30, () => {
      t += H;
      for (const e of combat.events) if (e.kind === 'boltFired') times.push(t);
      combat.events = [];
    });
    expect(combat.get(id)).not.toBeNull();
    expect(times.length).toBeGreaterThan(8);
    const gaps = times.slice(1).map((x, i) => x - times[i]);
    const steady = gaps.slice(2);
    for (const g of steady) expect(g).toBeCloseTo(1.5, 1);
    expect(TUNING.heart.hp - sim.heartHp).toBeGreaterThan(0);
    expect((TUNING.heart.hp - sim.heartHp) % 6).toBeCloseTo(0, 6);
  });
  it('C11: Bomber ohne Abwehr – 1. Überflug −146 ± 15, gesamt −292 ± 30, dann Abflug und entkommen', () => {
    const { sim, combat } = setup();
    const id = combat.spawn('bomber', 0, 30, 220);
    let firstPass = -1, escaped = false;
    run(combat, 140, () => {
      const e = combat.get(id);
      if (e && e.bombsLeft === 3 && firstPass < 0 && combat.bombCount === 0) firstPass = TUNING.heart.hp - sim.heartHp;
      for (const ev of combat.events) if (ev.kind === 'escaped') escaped = true;
      combat.events = [];
    });
    expect(firstPass).toBeGreaterThanOrEqual(131);
    expect(firstPass).toBeLessThanOrEqual(161);
    const total = TUNING.heart.hp - sim.heartHp;
    expect(total).toBeGreaterThanOrEqual(262);
    expect(total).toBeLessThanOrEqual(322);
    expect(escaped).toBe(true);
    expect(combat.get(id)).toBeNull();
  });
  it('C14: Beute +2 / +10 E, gedeckelt', () => {
    const { sim, combat } = setup();
    sim.setEnergy(10);
    combat.killEnemy(combat.spawn('swarmer', 100, 30, 0));
    expect(sim.stored).toBeCloseTo(12, 9);
    combat.killEnemy(combat.spawn('bomber', 100, 30, 0));
    expect(sim.stored).toBeCloseTo(22, 9);
    sim.setEnergy(99);
    combat.killEnemy(combat.spawn('bomber', 100, 30, 0));
    expect(sim.stored).toBe(100);
  });
  it('C58: höchstens maxEnemies Gegner', () => {
    const { combat } = setup();
    let ok = 0;
    for (let i = 0; i < 40; i++) if (combat.spawn('swarmer', 100 + i, 30, 0) >= 0) ok++;
    expect(ok).toBe(TUNING.combat.maxEnemies);
  });
  it('Spielergeschoss trifft Gegner (Schaden 10) und bemannte Schüsse zerstören Bomben, Automaten nicht', () => {
    const { combat } = setup();
    combat.aiEnabled = false;
    const id = combat.spawn('bomber', 0, 20, -60);
    combat.fireShot(0, 20, 0, 0, 0, -1, { source: 'auto', gravity: 0 });
    run(combat, 1);
    expect(combat.get(id)!.hp).toBe(TUNING.enemies.bomber.hp - 10);
    combat.killAll();
    const b = combat.bombs[0];
    Object.assign(b, { alive: true, x: 0, y: 30, z: -30, vx: 0, vy: 0, vz: 0, damage: 40 });
    combat.fireShot(0, 30, 0, 0, 0, -1, { source: 'auto', gravity: 0 });
    combat.step(H); combat.step(H);
    expect(b.alive).toBe(true);
    b.y = 30; b.vy = 0;
    combat.fireShot(0, 30, 0, 0, 0, -1, { source: 'manned', gravity: 0 });
    for (let i = 0; i < 20 && b.alive; i++) { b.vy = 0; combat.step(H); }
    expect(b.alive).toBe(false);
  });
});

describe('M3 Mission (C15–C19)', () => {
  const mk = () => { const { sim, combat } = setup(); return { sim, combat, m: new Mission(sim, combat) }; };
  it('C15: frischer Stand calm 150 s, dann warning 15 s, dann attack', () => {
    const { m } = mk();
    expect(m.phase).toBe('calm');
    expect(m.data.timer).toBe(150);
    for (let i = 0; i < 150 * 60 - 1; i++) m.step(H);
    expect(m.phase).toBe('calm');
    m.step(H);
    expect(m.phase).toBe('warning');
    expect(m.events.map((e) => e.kind)).toContain('warning');
    for (let i = 0; i < 15 * 60; i++) m.step(H);
    expect(m.phase).toBe('attack');
  });
  it('C16: Wellen erzeugen genau die Gruppen (Anzahl, Typ, Zeit, Richtung, Entfernung, Höhe)', () => {
    for (let w = 1; w <= 5; w++) {
      const { combat, m } = mk();
      combat.aiEnabled = false;
      m.startWave(w, { skipWarning: true });
      const seen: { t: number; type: string; x: number; y: number; z: number; group: number }[] = [];
      let t = 0;
      for (let i = 0; i < 40 * 60; i++) {
        m.step(H); t += H;
        for (const e of m.events) if (e.kind === 'spawn') { const en = combat.get(e.id)!; seen.push({ t, type: e.type, x: en.x, y: en.y, z: en.z, group: e.group }); }
        m.events = [];
      }
      const def = TUNING.waves.list[w - 1];
      expect(seen.filter((s) => s.type === 'swarmer').length).toBe(def.groups.reduce((a, g) => a + g.swarmers, 0));
      expect(seen.filter((s) => s.type === 'bomber').length).toBe(def.groups.reduce((a, g) => a + g.bombers, 0));
      for (const s of seen) {
        const g = def.groups[s.group];
        expect(Math.abs(s.t - g.t)).toBeLessThanOrEqual(H + 1e-9);
        const dir = ((Math.atan2(s.z, s.x) / DEG) + 360) % 360;
        const dd = Math.abs(((dir - g.dir + 540) % 360) - 180);
        expect(dd).toBeLessThanOrEqual(5);
        expect(Math.abs(Math.hypot(s.x, s.z) - 220)).toBeLessThanOrEqual(5);
        expect(s.y).toBeGreaterThanOrEqual(18);
        expect(s.y).toBeLessThanOrEqual(45);
      }
    }
  });
  it('C17: Wellenende mit Belohnung, calm 90 s', () => {
    const { sim, combat, m } = mk();
    sim.setEnergy(10);
    m.startWave(1, { skipWarning: true });
    m.step(H);
    expect(combat.count()).toBe(4);
    combat.killAll();
    const before = sim.stored;
    m.step(H);
    expect(m.phase).toBe('calm');
    expect(m.data.timer).toBe(90);
    expect(m.data.wavesDone).toBe(1);
    expect(sim.stored - before).toBeCloseTo(30, 1);
    applyReward(sim, { kind: 'relic', key: 'generator:glut' }, 2);
    const d = sim.dropped[sim.dropped.length - 1];
    expect(Math.hypot(d.x, d.z)).toBeCloseTo(TUNING.mission.rewardDistance, 6);
    // M4 8.1: Welle 1 lehrt zusätzlich den Kniff Gürtelöse; Welle 3 gibt statt „+2 s“ den Kniff Uhrfeder (Wirkung erst nach Ausbau)
    expect(sim.progress.learned.beltSlot).toBe(1);
    applyReward(sim, { kind: 'kniff', id: 'reserve' }, 3);
    expect(sim.progress.learned.reserve).toBe(1);
    expect(sim.reserveMax).toBe(6);
  });
  it('Niederlage friert die Statistik ein (Kills, Entkommene, Zeit)', () => {
    const { sim, m } = mk();
    m.startWave(1, { skipWarning: true });
    m.step(H);
    m.countKill();
    sim.heartHp = 0;
    m.checkLoss();
    expect(m.phase).toBe('lost');
    const before = { ...sim.mission.stats };
    m.countKill(); m.countEscaped(3);
    for (let i = 0; i < 120; i++) m.step(H);
    expect(sim.mission.stats).toEqual(before);
    expect(before.kills).toBe(1);
  });
  it('C18: Timeout nach 180 s, Übrige gelten als entkommen', () => {
    const { combat, m } = mk();
    combat.aiEnabled = false;
    m.startWave(1, { skipWarning: true });
    for (let i = 0; i < 180 * 60 - 2; i++) m.step(H);
    expect(m.phase).toBe('attack');
    m.step(H); m.step(H);
    expect(m.phase).toBe('calm');
    expect(m.data.stats.escaped).toBe(4);
    expect(combat.enemies.filter((e) => e.alive).every((e) => e.state === 'leave')).toBe(true);
  });
  it('C19: nach Welle 5 won', () => {
    const { combat, m } = mk();
    m.startWave(5, { skipWarning: true });
    for (let i = 0; i < 60 * 60 && m.phase === 'attack'; i++) { m.step(H); combat.killAll(); }
    expect(m.phase).toBe('won');
    expect(m.data.wavesDone).toBe(5);
  });
  it('C4: Herz 0 → lost, auch bei angehaltener Mission (im Angriff)', () => {
    const { sim, combat, m } = mk();
    m.startWave(1, { skipWarning: true });
    m.paused = true;
    sim.heartHp = 1;
    combat.applyDamage({ kind: 'heart' }, 5);
    m.step(H);
    expect(m.phase).toBe('lost');
  });
  it('Nachbesserung: in calm/won zerbricht der Herzstein nicht (Schaden bis 1 HP), Debug-force schon', () => {
    for (const phase of ['calm', 'won'] as const) {
      const { sim, combat, m } = mk();
      m.setPhase(phase);
      sim.heartHp = 10;
      expect(combat.applyDamage({ kind: 'heart' }, 50).applied).toBe(10 - TUNING.heart.minHpOutsideWave);
      expect(sim.heartHp).toBe(TUNING.heart.minHpOutsideWave);
      sim.heartHp = 0;
      m.step(H);
      expect(m.phase).toBe(phase);
      expect(m.checkLoss(true)).toBe(true);
      expect(m.phase).toBe('lost');
    }
  });
  it('Nachbesserung: letzter Bomber abgeschossen, Bombe fällt noch → Welle läuft weiter, Einschlag zählt in der Welle (Niederlage)', () => {
    const { sim, combat, m } = mk();
    m.startWave(2, { skipWarning: true });
    // Schwärmer weg, auf den Bomber warten (Gruppe 2 nach 8 s)
    let bomber = -1;
    for (let i = 0; i < 10 * 60 && bomber < 0; i++) {
      m.step(H);
      for (const e of combat.enemies) if (e.alive && e.type === 'swarmer') combat.killEnemy(e.id);
      for (const ev of m.events) if (ev.kind === 'spawn' && ev.type === 'bomber') bomber = ev.id;
      m.events = [];
    }
    expect(bomber).toBeGreaterThan(0);
    // Bomber kurz vor dem Abwurfpunkt über dem Herzstein
    const b = combat.get(bomber)!;
    const fall = Math.sqrt(2 * (b.y - 0) / TUNING.enemies.bomb.gravity);
    b.x = TUNING.enemies.bomber.speed * fall + 2; b.z = 0; b.yaw = Math.PI; b.state = 'bombRun';
    let dropped = false;
    for (let i = 0; i < 3 * 60 && !dropped; i++) { combat.step(H); m.step(H); dropped = combat.bombCount > 0; }
    expect(dropped).toBe(true);
    combat.killEnemy(bomber);
    sim.heartHp = 10;
    combat.events = [];
    m.step(H);
    // Bombe noch unterwegs: Welle nicht vorbei
    expect(m.phase).toBe('attack');
    expect(combat.projectiles(2)).toBeGreaterThan(0);
    for (let i = 0; i < 4 * 60 && m.phase === 'attack'; i++) { combat.step(H); m.step(H); }
    expect(combat.events.some((e) => e.kind === 'bombExploded' && !e.air)).toBe(true);
    expect(m.phase).toBe('lost');
    expect(m.events.find((e) => e.kind === 'lost')).toMatchObject({ wave: 2 });
    expect(m.events.some((e) => e.kind === 'waveEnd')).toBe(false);
  });
  it('Nachbesserung: ohne Herz-Treffer endet die Welle erst nach dem Einschlag der letzten Bombe', () => {
    const { combat, m } = mk();
    m.startWave(1, { skipWarning: true });
    m.step(H);
    const e = combat.enemies.find((q) => q.alive)!;
    // Bolzen eines Schwärmers dieser Welle ins Leere
    (combat as unknown as { fireBolt(e: unknown, x: number, y: number, z: number): void }).fireBolt(e, e.x + 100, e.y + 50, e.z);
    combat.killAll();
    m.step(H);
    expect(m.phase).toBe('attack');
    let n = 0;
    while (m.phase === 'attack' && n < 5 * 60) { combat.step(H); m.step(H); n++; }
    expect(m.phase).toBe('calm');
    expect(n * H).toBeLessThanOrEqual(TUNING.enemies.bolt.life + 2 * H);
  });
  it('Grenze: Gruppe wartet, wenn maxEnemies erreicht', () => {
    const { combat, m } = mk();
    combat.aiEnabled = false;
    for (let i = 0; i < TUNING.combat.maxEnemies; i++) combat.spawn('swarmer', 300, 30, i);
    m.startWave(1, { skipWarning: true });
    m.step(H);
    expect(m.pending.length).toBe(4);
    combat.killEnemy(combat.enemies[0].id);
    m.step(H);
    expect(m.pending.length).toBe(3);
  });
});
