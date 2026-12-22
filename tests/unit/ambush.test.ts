import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { BaseSim } from '../../src/systems/base';
import { CombatSim } from '../../src/systems/combat';
import { Mission, type MissionEvent } from '../../src/systems/mission';
import { ambushSetup } from '../../src/systems/travelEvents';

/** M5 Etappe 2: Hinterhalt als Nebenwelle (8.1–8.3). */
const H = TUNING.physics.fixedStep, A = TUNING.travel.ambush;
const setup = () => {
  const sim = new BaseSim();
  const combat = new CombatSim(sim, { groundAt: (x, z) => (Math.hypot(x, z) <= 30 ? 0 : null), heartBase: 0, socketBase: () => 0 });
  const mission = new Mission(sim, combat);
  sim.mission.phase = 'won';
  sim.mission.wavesDone = mission.wavesTotal;
  sim.missionsWon.push('m1');
  return { sim, combat, mission };
};
const step = (s: ReturnType<typeof setup>, sec: number, each?: () => void) => {
  const ev: MissionEvent[] = [];
  for (let i = 0; i < sec / H; i++) {
    s.sim.beginStep(H); s.combat.step(H); s.mission.step(H); s.sim.endStep(H);
    ev.push(...s.mission.events); s.mission.events = [];
    for (const e of s.combat.events) if (e.kind === 'kill') s.mission.countKill(e.wave);
    s.combat.events = [];
    each?.();
  }
  return ev;
};

describe('M5 Hinterhalt (8)', () => {
  it('R28: Vorwarnung 10 s, Angriff mit allen Gruppen (Etappe 3: 14 S + 7 B) in gedrehten Richtungen, Missionsdaten bleiben', () => {
    const s = setup();
    const a = ambushSetup(42);
    expect(A.dirOffsets).toContain(a.dirOffset);
    expect(A.rewardPool).toContain(a.reward);
    s.mission.paused = true; // Testmodus: Nebenwelle läuft trotzdem
    s.mission.startSide(a.dirOffset, a.reward);
    expect(s.sim.mission.phase).toBe('warning');
    expect(s.mission.events[0]).toMatchObject({ kind: 'sideWarning', dirs: A.groups.map((g) => (g.dir + a.dirOffset) % 360) });
    s.mission.events = [];
    expect(s.sim.mission.side).toMatchObject({ kind: 'ambush', prev: 'won' });
    const ev = step(s, A.warningTime + 0.1);
    expect(ev.map((e) => e.kind)).toContain('sideAttack');
    expect(s.sim.mission.phase).toBe('attack');
    expect(s.mission.wave).toBe(A.wave);
    step(s, 16);
    const en = s.combat.enemies.filter((e) => e.alive);
    expect(en.filter((e) => e.type === 'swarmer').length).toBe(A.groups.reduce((n, g) => n + g.swarmers, 0));
    expect(en.filter((e) => e.type === 'bomber').length).toBe(A.groups.reduce((n, g) => n + g.bombers, 0));
    expect(s.sim.mission.wavesDone).toBe(s.mission.wavesTotal);
    expect(s.sim.missionsWon).toEqual(['m1']);
  });
  it('R29: Sieg – Belohnung +30 E und Glut-Relikt, Phase zurück nach won, Kills zählen nicht in die Statistik', () => {
    const s = setup();
    s.sim.setEnergy(0);
    const kills0 = s.sim.mission.stats.kills;
    s.mission.startSide(0, 'turret:glut');
    step(s, A.warningTime + 16);
    const ev = step(s, 5, () => s.combat.killAll());
    const end = ev.find((e) => e.kind === 'sideEnd');
    expect(end).toMatchObject({ kind: 'sideEnd', outcome: 'won' });
    expect(s.sim.mission.phase).toBe('won');
    expect(s.sim.mission.side).toBeNull();
    expect(s.sim.mission.stats.kills).toBe(kills0);
    expect(s.sim.dropped.some((d) => d.key === 'turret:glut')).toBe(true);
    expect(s.sim.stored).toBeGreaterThanOrEqual(30 - 1e-6);
  });
  it('R30: Herz nie unter plunderAt; Plünderung nimmt plunderShare des Speichers, Räuber drehen ab, keine Niederlage', () => {
    const s = setup();
    s.mission.startSide(90, 'pylon:glut');
    step(s, A.warningTime + 1);
    // QA F2: Beute bezieht sich auf den Speicher bei Angriffsbeginn
    const st0 = s.mission.plunderBase;
    s.combat.applyDamage({ kind: 'heart' }, TUNING.heart.hp * 2);
    expect(s.sim.heartHp).toBeCloseTo(TUNING.heart.hp * A.plunderAt, 6);
    const ev = step(s, H);
    const end = ev.find((e) => e.kind === 'sideEnd');
    expect(end).toMatchObject({ outcome: 'plundered' });
    expect((end as { plunderE: number }).plunderE).toBeCloseTo(st0 * A.plunderShare, 0);
    expect(s.sim.mission.phase).toBe('won');
    expect(ev.some((e) => e.kind === 'lost')).toBe(false);
    expect(s.sim.dropped.some((d) => d.key === 'pylon:glut')).toBe(false);
  });
  it('Timeout nach attackTimeout: Räuber drehen ab, keine Belohnung', () => {
    const s = setup();
    s.mission.startSide(0, 'turret:glut');
    step(s, A.warningTime + 0.1);
    // Review R8: Gegner festhalten (Bomber behalten ihre Bomben, drehen nie ab), Herz geschützt – Ende nur durch Timeout
    const ev = step(s, A.attackTimeout + 1, () => {
      s.sim.heartHp = TUNING.heart.hp;
      for (const e of s.combat.enemies) if (e.alive && e.type === 'bomber') e.bombsLeft = TUNING.enemies.bomber.bombsTotal;
    });
    const end = ev.find((e) => e.kind === 'sideEnd');
    expect(end).toMatchObject({ kind: 'sideEnd', outcome: 'timeout', rewards: [] });
    expect(s.sim.mission.side).toBeNull();
    expect(s.sim.dropped.some((d) => d.reward)).toBe(false);
    expect(s.combat.enemies.filter((e) => e.alive && !e.countedOut).length).toBe(0);
  });
  it('Hinterhalt in einer Ruhe (prev calm) kehrt nach calm zurück, Ruhezeit neu', () => {
    const s = setup();
    s.sim.mission.phase = 'calm';
    s.mission.startSide(0, 'turret:glut');
    step(s, A.warningTime + 16);
    step(s, 5, () => s.combat.killAll());
    expect(s.sim.mission.phase).toBe('calm');
    expect(s.sim.mission.timer).toBeGreaterThan(0);
  });
});

describe('M5 Etappe 3: Hinterhalt aus der schwächsten Richtung, Härte nach Streckenfortschritt (Leitentscheidung V4/V5)', () => {
  const sockets = (list: { a: number; type: string | null; variant?: string }[]) =>
    list.map((q) => ({ x: Math.cos(q.a * Math.PI / 180) * 10, z: Math.sin(q.a * Math.PI / 180) * 10, state: q.type ? 'ready' : 'empty', type: q.type, variant: q.variant ?? 'crystal', hp: 100 }));
  it('Hauptgruppe kommt von der Seite ohne Türme; Gleichstand → Heck', () => {
    const ctx = { sockets: sockets([{ a: 0, type: 'turret' }, { a: 90, type: 'turret' }, { a: 180, type: 'turret' }, { a: 270, type: null }]), headingDeg: 0, legsDone: 0 };
    const a = ambushSetup(7, ctx);
    expect((a.dirOffset + A.groups[0].dir) % 360).toBe(270);
    // ohne Verteidigung: alles gleich schwach → näher am Heck (Kurs 0° → Heck 180°)
    const b = ambushSetup(7, { sockets: [], headingDeg: 0, legsDone: 0 });
    expect((b.dirOffset + A.groups[0].dir) % 360).toBe(180);
    // Seed bestimmt weiter das Relikt (gleich wie ohne Kontext)
    expect(a.reward).toBe(ambushSetup(7).reward);
  });
  it('Härte: hpMul + hpPerLeg je befahrenem Teilstück, gedeckelt; Nebenwelle übernimmt sie und der Checkpoint hält sie', () => {
    const ctx = { sockets: [], headingDeg: 0, legsDone: 0 };
    expect(ambushSetup(1, ctx).hpMul).toBeCloseTo(A.hpMul);
    expect(ambushSetup(1, { ...ctx, legsDone: 2 }).hpMul).toBeCloseTo(A.hpMul + 2 * A.hpPerLeg);
    expect(ambushSetup(1, { ...ctx, legsDone: 99 }).hpMul).toBeCloseTo(A.hpMul + A.hpLegs * A.hpPerLeg);
    const s = setup();
    const hp = A.hpMul + A.hpPerLeg;
    s.mission.startSide(0, 'turret:glut', hp);
    expect(s.mission.waveDef()!.hpMul).toBeCloseTo(hp);
    expect(s.sim.mission.side!.hpMul).toBeCloseTo(hp);
  });
  it('Review R1: die Räuber des Hinterhalts haben wirklich die Härte nach Streckenfortschritt (maxHp)', () => {
    const s = setup();
    const hp = A.hpMul + A.hpLegs * A.hpPerLeg;
    s.mission.startSide(0, 'turret:glut', hp);
    step(s, A.warningTime + 0.5);
    const sw = s.combat.enemies.find((e) => e.alive && e.type === 'swarmer')!;
    expect(sw.maxHp).toBeCloseTo(TUNING.enemies.swarmer.hp * TUNING.mission.difficulty.enemyHp * hp, 6);
    step(s, 16);
    const b = s.combat.enemies.find((e) => e.alive && e.type === 'bomber')!;
    expect(b.maxHp).toBeCloseTo(TUNING.enemies.bomber.hp * TUNING.mission.difficulty.enemyHp * hp, 6);
  });
  it('Review R2: Herzstein schon ≤ Schwelle beim Beidrehen – keine Plünderung ohne Kampf; erst nach Schaden im Angriff', () => {
    const s = setup();
    s.sim.heartHp = TUNING.heart.hp * 0.15;
    s.sim.setEnergy(s.sim.capacity);
    s.mission.startSide(0, 'turret:glut');
    const ev = step(s, A.warningTime + 1);
    expect(ev.some((e) => e.kind === 'sideEnd')).toBe(false);
    expect(s.sim.mission.phase).toBe('attack');
    expect(s.sim.stored).toBeGreaterThan(s.sim.capacity * (1 - A.plunderShare) + 1);
    s.combat.applyDamage({ kind: 'heart' }, 1);
    const ev2 = step(s, H);
    expect(ev2.find((e) => e.kind === 'sideEnd')).toMatchObject({ outcome: 'plundered' });
  });
});
