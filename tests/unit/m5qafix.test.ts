import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { BaseSim, commonestRelic } from '../../src/systems/base';
import { CombatSim } from '../../src/systems/combat';
import { Mission, type MissionEvent } from '../../src/systems/mission';
import { plunderText, sellPay, traderRows, type TraderCtx } from '../../src/systems/travelEvents';
import { KNIFF_IDS } from '../../src/systems/progress';
import type { KniffId } from '../../src/config/tuning';

/** M5 QA-Nachbesserung (docs/qa/M5.md F1–F10, Spezifikation 26) – Regressionen der reinen Logik. */
const H = TUNING.physics.fixedStep, A = TUNING.travel.ambush, HP = TUNING.heart.hp, M3 = TUNING.missions.m3;
const setup = () => {
  const sim = new BaseSim();
  const combat = new CombatSim(sim, { groundAt: (x, z) => (Math.hypot(x, z) <= 30 ? 0 : null), heartBase: 0, socketBase: () => 0 });
  const mission = new Mission(sim, combat);
  sim.mission.phase = 'won';
  sim.mission.wavesDone = mission.wavesTotal;
  sim.missionsWon.push('m1');
  sim.belt.slots.fill(null); // ohne Start-Relikt: die Tests legen Gürtel und Truhe selbst fest
  return { sim, combat, mission };
};
type S = ReturnType<typeof setup>;
const step = (s: S, sec: number, each?: () => void) => {
  const ev: MissionEvent[] = [];
  const cev: string[] = [];
  for (let i = 0; i < sec / H; i++) {
    s.sim.beginStep(H); s.combat.step(H); s.mission.step(H); s.sim.endStep(H);
    ev.push(...s.mission.events); s.mission.events = [];
    for (const e of s.combat.events) cev.push(e.kind);
    s.combat.events = [];
    each?.();
  }
  return { ev, cev };
};
/** Hinterhalt bis in den Angriff; Speicher bei Angriffsbeginn = mission.plunderBase */
const toAttack = (s: S, energy: number) => {
  s.sim.setEnergy(energy);
  s.mission.startSide(90, 'pylon:glut');
  step(s, A.warningTime + 1);
  expect(s.sim.mission.phase).toBe('attack');
};

describe('QA F1: nach der Plünderung bleibt das Herz ≥ plunderAt', () => {
  it('Bomben und Bolzen der Räuber in der Luft verpuffen (Ereignis fizzle), Räuber drehen ab, Herz bleibt bis zu ihrem Abflug ≥ 20 %', () => {
    const s = setup();
    toAttack(s, 200);
    // Bomben genau über dem Herzstein, Bolzen im Anflug
    for (let i = 0; i < 4; i++) s.combat.dropBombAt(0.2 * i, 25, 0, 0, 0, A.wave);
    const enemies = s.combat.enemies.filter((e) => e.alive).length;
    expect(enemies).toBeGreaterThan(0);
    s.combat.applyDamage({ kind: 'heart' }, HP * 2);
    expect(s.sim.heartHp).toBeCloseTo(HP * A.plunderAt, 6);
    const { ev, cev } = step(s, H);
    expect(ev.find((e) => e.kind === 'sideEnd')).toMatchObject({ outcome: 'plundered' });
    expect(cev.filter((k) => k === 'fizzle').length).toBeGreaterThanOrEqual(4);
    expect(s.combat.projectiles(A.wave)).toBe(0);
    expect(s.combat.enemies.filter((e) => e.alive && e.wave === A.wave).every((e) => e.state === 'leave')).toBe(true);
    // weiterer Schaden (z. B. ein Treffer im selben Bild) kann das Herz nicht unter die Schwelle drücken, solange Räuber da sind
    s.combat.applyDamage({ kind: 'heart' }, HP);
    expect(s.sim.heartHp).toBeGreaterThanOrEqual(HP * A.plunderAt - 1e-6);
    let min = Infinity;
    step(s, 30, () => { min = Math.min(min, s.sim.heartHp); });
    expect(min).toBeGreaterThanOrEqual(HP * A.plunderAt - 1e-6);
  });
  it('die Untergrenze endet, wenn die Räuber fort sind (danach gilt wieder minHpOutsideWave)', () => {
    const s = setup();
    toAttack(s, 200);
    s.combat.applyDamage({ kind: 'heart' }, HP * 2);
    step(s, H);
    expect(s.combat.heartFloor).toBeCloseTo(HP * A.plunderAt, 6);
    for (const e of s.combat.enemies) e.alive = false;
    step(s, H);
    expect(s.combat.heartFloor).toBe(0);
  });
});

describe('QA F2: Plünder-Beute aus dem Speicher bei Angriffsbeginn, Rest als Relikt', () => {
  it('voller Speicher: 40 % des Speichers bei Angriffsbeginn, kein Relikt', () => {
    const s = setup();
    toAttack(s, 200);
    const base = s.mission.plunderBase;
    s.sim.belt.add('windmill:crystal', 1);
    s.combat.applyDamage({ kind: 'heart' }, HP * 2);
    const end = step(s, H).ev.find((e) => e.kind === 'sideEnd') as Extract<MissionEvent, { kind: 'sideEnd' }>;
    expect(end.plunderE).toBeCloseTo(base * A.plunderShare, 3);
    expect(end.plunderRelic).toBeNull();
    expect(s.sim.belt.count('windmill:crystal')).toBe(1);
  });
  it('Speicher reicht nicht: Rest durch ein Relikt – erst aus der Truhe, die häufigste Art', () => {
    const s = setup();
    toAttack(s, 200);
    const base = s.mission.plunderBase;
    s.sim.setEnergy(10);
    s.sim.belt.add('windmill:crystal', 2);
    s.sim.vault.add('generator:glut', 1);
    s.sim.vault.add('pylon:crystal', 3);
    s.combat.applyDamage({ kind: 'heart' }, HP * 2);
    const end = step(s, H).ev.find((e) => e.kind === 'sideEnd') as Extract<MissionEvent, { kind: 'sideEnd' }>;
    expect(base * A.plunderShare).toBeGreaterThan(20);
    expect(end.plunderE).toBeGreaterThan(9);
    expect(end.plunderE).toBeLessThan(11);
    expect(end.plunderRelic).toBe('pylon:crystal');
    expect(s.sim.vault.count('pylon:crystal')).toBe(2);
    expect(s.sim.belt.count('windmill:crystal')).toBe(2);
    expect(plunderText(end.plunderE, end.plunderRelic)).toBe(`Die Räuber plündern ${Math.round(end.plunderE)} E und 1 Kristall-Schildpylon`);
  });
  it('Truhe leer: Relikt aus dem Gürtel; nichts da: Toast ohne „0 E“', () => {
    const s = setup();
    toAttack(s, 200);
    s.sim.setEnergy(0);
    s.sim.belt.add('turret:glut', 1);
    s.sim.belt.add('windmill:crystal', 2);
    s.combat.applyDamage({ kind: 'heart' }, HP * 2);
    const end = step(s, H).ev.find((e) => e.kind === 'sideEnd') as Extract<MissionEvent, { kind: 'sideEnd' }>;
    expect(end.plunderRelic).toBe('windmill:crystal');
    expect(plunderText(end.plunderE, end.plunderRelic)).toBe('Die Räuber plündern 1 Kristall-Windrad und drehen ab');
    const s2 = setup();
    toAttack(s2, 200);
    s2.sim.setEnergy(0);
    s2.combat.applyDamage({ kind: 'heart' }, HP * 2);
    const end2 = step(s2, H).ev.find((e) => e.kind === 'sideEnd') as Extract<MissionEvent, { kind: 'sideEnd' }>;
    expect(end2.plunderRelic).toBeNull();
    expect(plunderText(end2.plunderE, end2.plunderRelic)).toBe('Die Räuber finden nichts und drehen ab');
  });
  it('plunderText und commonestRelic', () => {
    expect(plunderText(56.4, null)).toBe('Die Räuber plündern 56 E und drehen ab');
    expect(plunderText(0.3, null)).not.toMatch(/\b0 E/);
    expect(commonestRelic([{ key: 'turret:glut', n: 2 }, { key: 'turret:crystal', n: 2 }, null])).toBe('turret:crystal');
    expect(commonestRelic([{ key: 'turret:glut', n: 3 }, { key: 'turret:crystal', n: 2 }])).toBe('turret:glut');
    expect(commonestRelic([null, null])).toBeNull();
  });
});

describe('QA F3: Ankunftsschätzung mit der Geschwindigkeit der Hebelstufe', () => {
  const passage = () => {
    const sim = new BaseSim();
    sim.setEnergy(sim.capacity);
    sim.missionsWon.push('m1', 'm2');
    sim.voyage.node = 'D'; sim.voyage.visited = ['A', 'D']; sim.voyage.driveUnlocked = true;
    expect(sim.voyage.depart('E', undefined, true)).toBe(true);
    return sim;
  };
  it('aus dem Stand am Tor (Geschwindigkeit 0): Rampe + Stufe, nie 0 als Divisor; Ankunft inkl. Anlegen', () => {
    for (const stage of ['drift', 'cruise', 'full'] as const) {
      const sim = passage();
      const v = sim.voyage, tr = v.trip!;
      v.drive = stage;
      tr.status = 'event'; tr.gate = 1; tr.dist = M3.gateAt; tr.speed = 0; tr.ramp = 0; tr.supply = 1;
      const eta = v.etaTo(tr.length, true);
      expect(Number.isFinite(eta)).toBe(true);
      // echte Fahrt: Tor frei, Rampe, Anlegen
      v.passGate();
      let t = 0;
      while (v.trip && t < 600) { v.step(H); t += H; }
      expect(v.trip).toBeNull();
      expect(Math.abs(eta - t) / t).toBeLessThan(0.15);
    }
  });
  it('Mindestgeschwindigkeit schützt vor Division durch 0 (beigedreht, gehalten)', () => {
    const sim = passage();
    const v = sim.voyage;
    const tr = v.trip!;
    tr.status = 'event'; tr.speed = 0; tr.supply = 0;
    v.drive = 'drift';
    const eta = v.etaTo(tr.length);
    expect(Number.isFinite(eta)).toBe(true);
    expect(eta).toBeLessThan(tr.length / TUNING.travel.drive.etaMinSpeed + 1e-6);
  });
});

describe('QA F8/F10: Tausch-Tafel', () => {
  const zero = () => Object.fromEntries(KNIFF_IDS.map((k) => [k, 0])) as Record<KniffId, number>;
  const ctx = (o: Partial<TraderCtx> = {}): TraderCtx => ({
    stored: 0, capacity: 100, relics: [{ key: 'turret:glut', n: 1 }], canStore: () => true,
    sold: 0, bought: false, part: false, buyKey: 'pylon:glut', learned: zero(), done: zero(), giving: null, page: 0, ...o,
  });
  const T = TUNING.travel.trader;
  it('F8: verkauft, solange Platz ist; Auszahlung bis zur Speichergrenze; bei 0 Platz grau „Speicher voll“', () => {
    expect(sellPay(T.sellGlut, 90, 100)).toBe(10);
    expect(sellPay(T.sellGlut, 0, 100)).toBe(T.sellGlut);
    expect(sellPay(T.sellGlut, 100, 100)).toBe(0);
    expect(sellPay(T.sellGlut, 99.5, 100)).toBe(0);
    expect(traderRows(ctx({ stored: 90 }))[0]).toMatchObject({ enabled: true, sub: 'verkaufen → +10 E (Speicher fast voll)' });
    expect(traderRows(ctx({ stored: 100 }))[0]).toMatchObject({ enabled: false, reason: 'Speicher voll' });
    expect(traderRows(ctx({ stored: 10 }))[0]).toMatchObject({ enabled: true, sub: `verkaufen → +${T.sellGlut} E` });
  });
  it('F10: „Leb wohl“ grau mit Grund, solange nicht weitergefahren werden kann', () => {
    const on = traderRows(ctx({ leaveBlock: 'Erst auf die eigene Insel zurück' })).find((r) => r.kind === 'continue')!;
    expect(on).toMatchObject({ enabled: false, reason: 'Erst auf die eigene Insel zurück' });
    expect(traderRows(ctx()).find((r) => r.kind === 'continue')).toMatchObject({ enabled: true, reason: '' });
  });
});

describe('QA Zusatz: Welle 5 entfällt, Glut-Schildpylon mit der letzten Welle vor dem Tor', () => {
  it('vier Wellen + Tor; Welle 4 bringt den Glut-Schildpylon', () => {
    expect(M3.list.length).toBe(4);
    expect(M3.list[M3.list.length - 1].rewards).toContainEqual({ kind: 'relic', key: 'pylon:glut' });
  });
});
