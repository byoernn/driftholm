import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { BaseSim } from '../../src/systems/base';
import { CombatSim, type CombatWorld } from '../../src/systems/combat';
import { chainDamage, chainTargets, FlashLimiter, newStrikeTarget, pickWeighted, redirectToRod } from '../../src/systems/storm';
import { buildingStats, rodMaxCharges, rodRadius } from '../../src/systems/types';
import { mulberry32 } from '../../src/systems/voyage';

/**
 * M7 Stufe 2 – Blitze und Blitzfänger (docs/specs/M7-sturmguertel.md 4.3, 5; A12–A16, A18, V17): Zielwahl nach Höhe, Umlenken zum
 * nächsten Mast, nie Herzstein/Figur, Schaden × Härte mit Kuppel, Ladungen nach Vorrang (Kettenblitz, Funkenkuppel, Energie),
 * switchDelay, Zeitplan nur im Kampf (Stufe ≥ 2) bzw. in Zellen, Lichtsicherheit.
 */
const H = TUNING.physics.fixedStep;
const ISLAND = 30;
const flatWorld = (): CombatWorld => ({ groundAt: (x, z) => (Math.hypot(x, z) <= ISLAND ? 0 : null), heartBase: 0, socketBase: () => 0 });
const setup = (phase: 'attack' | 'calm' = 'attack') => {
  const sim = new BaseSim();
  const combat = new CombatSim(sim, flatWorld());
  sim.mission.phase = phase;
  sim.setEnergy(50);
  return { sim, combat };
};
const R = TUNING.combat.rod, S = TUNING.storm.strike;

describe('M7 Blitze: Zielwahl (4.3)', () => {
  it('pickWeighted: gewichtet nach Höhe, 0 = nie, alles 0 ⇒ −1', () => {
    const h = [6.5, 0, 2.6, 9];
    const n = [0, 0, 0, 0];
    const r = mulberry32(5);
    for (let i = 0; i < 20000; i++) n[pickWeighted(h, r())]++;
    const sum = 6.5 + 2.6 + 9;
    expect(n[1]).toBe(0);
    expect(n[0] / 20000).toBeCloseTo(6.5 / sum, 1);
    expect(n[3] / 20000).toBeCloseTo(9 / sum, 1);
    expect(pickWeighted([0, 0], 0.5)).toBe(-1);
  });
  it('redirectToRod: im Fangradius der nächste Mast, außerhalb keiner', () => {
    const rods = [{ x: 0, z: 14, r: 18 }, { x: 0, z: -14, r: 18 }, { x: 14, z: 0, r: 0 }];
    expect(redirectToRod(10, 10, rods)).toBe(0);
    expect(redirectToRod(10, -10, rods)).toBe(1);
    expect(redirectToRod(5, 0, rods)).toBe(0); // gleich weit ⇒ erster
    expect(redirectToRod(60, 0, rods)).toBe(-1);
    // M7 Stufe 3 (V5): gemessen bis zur Gebäudekante – Mitte 18,8 m entfernt, Radius 1 ⇒ ragt hinein
    expect(redirectToRod(0, 32.8, [{ x: 0, z: 14, r: 18 }])).toBe(-1);
    expect(redirectToRod(0, 32.8, [{ x: 0, z: 14, r: 18 }], 1)).toBe(0);
    expect(rodRadius('crystal')).toBe(TUNING.build.buildings.lightningRod.radius);
    expect(rodRadius('glut')).toBeCloseTo(TUNING.build.buildings.lightningRod.radius * TUNING.build.glut.pylonRadiusMul, 6);
    expect([rodMaxCharges('crystal'), rodMaxCharges('glut')]).toEqual([1, 2]);
    expect(buildingStats('lightningRod', 'glut').hp).toBe(300);
  });
  it('nie Herzstein, nie Figur: Bodenpunkte ≥ 4 m von Figur, Herz und Sockeln; Gebäude nach Höhe', () => {
    const { sim, combat } = setup();
    // Sockel 0 und 1 tragen die vorgebauten Türme (2,6 m)
    sim.build(2, 'windmill', 'crystal', { instant: true, free: true });
    combat.player = { x: 8, y: 0, z: 0 };
    const t = newStrikeTarget(), r = mulberry32(9);
    const hits = new Map<string, number>();
    for (let i = 0; i < 3000; i++) {
      expect(combat.pickStrike(t, false, r)).toBe(true);
      const k = t.kind === 'ground' ? 'ground' : String(t.socket);
      hits.set(k, (hits.get(k) ?? 0) + 1);
      if (t.kind === 'ground') {
        expect(Math.hypot(t.x, t.z)).toBeGreaterThanOrEqual(TUNING.heart.radius + S.groundClear - 1e-9);
        expect(Math.hypot(t.x - 8, t.z)).toBeGreaterThanOrEqual(S.groundClear);
        for (const s of sim.sockets) expect(Math.hypot(t.x - s.x, t.z - s.z)).toBeGreaterThanOrEqual(TUNING.build.socketRadius + S.groundClear - 1e-9);
      } else expect([0, 1, 2]).toContain(t.socket);
    }
    expect((hits.get('ground') ?? 0) / 3000).toBeCloseTo(S.groundShare, 1);
    // Windrad 6,5 : Turm 2,6
    const turret = (hits.get('0')! + hits.get('1')!) / 2;
    expect(hits.get('2')! / turret).toBeGreaterThan(2);
    expect(hits.get('2')! / turret).toBeLessThan(3.1);
  });
  it('groundOnly (erste Zell-Einschläge) trifft nur Boden; ohne Gebäude fällt ein Gebäude-Blitz auf Boden', () => {
    const { combat } = setup();
    const t = newStrikeTarget(), r = mulberry32(3);
    for (let i = 0; i < 200; i++) { combat.pickStrike(t, true, r); expect(t.kind).toBe('ground'); }
    const b = setup();
    b.sim.demolish(0, { instant: true }); b.sim.demolish(1, { instant: true });
    for (let i = 0; i < 200; i++) { b.combat.pickStrike(t, false, r); expect(t.kind).toBe('ground'); }
  });
  it('Umlenken: Gebäude im Fangradius ⇒ Blitzmal am Mast; der Mast nimmt keinen Schaden, +1 Ladung, voll ⇒ +10 E', () => {
    const { sim, combat } = setup('calm');
    sim.build(2, 'windmill', 'crystal', { instant: true, free: true });
    sim.build(3, 'lightningRod', 'crystal', { instant: true, free: true });
    const t = newStrikeTarget(), r = mulberry32(11);
    let rod = 0;
    for (let i = 0; i < 400; i++) {
      combat.pickStrike(t, false, r);
      // Turm auf 0 (11/−9) liegt außerhalb der 19 m (+ Gebäudekante) um Sockel 3 (5,9/12,7); Turm 1 (−12/6, 19,1 m) ragt hinein
      if (t.kind === 'building') expect(t.socket).toBe(0);
      if (t.kind === 'rod') { rod++; expect(t.socket).toBe(3); expect([1, 2, 3]).toContain(t.from); }
    }
    expect(rod).toBeGreaterThan(150);
    t.kind = 'rod'; t.socket = 3; t.from = 2; t.x = sim.sockets[3].x; t.z = sim.sockets[3].z; t.y = 0.3;
    const hp = sim.sockets[3].hp;
    sim.rodHold = 1; // Ladung bleibt im Mast (Verteilung erst nach switchDelay)
    combat.strikeImpact(t, 1);
    expect(sim.sockets[3].charges).toBe(1);
    expect(sim.sockets[3].hp).toBe(hp);
    const e0 = sim.stored;
    combat.strikeImpact(t, 1);
    expect(sim.sockets[3].charges).toBe(1);
    expect(sim.stored - e0).toBeCloseTo(R.overflowE, 6);
  });
});

describe('M7 Blitze: Einschlag (4.3 Schritt 4)', () => {
  it('Gebäude 60 × Härte, Kuppel dämpft wie jeder Schaden; Boden: kein Schaden; Figur < 2,5 m geschubst', () => {
    const { sim, combat } = setup();
    sim.build(3, 'windmill', 'crystal', { instant: true, free: true });
    const t = newStrikeTarget();
    t.kind = 'building'; t.socket = 3; t.from = 3; t.x = sim.sockets[3].x; t.z = sim.sockets[3].z;
    const hp = sim.sockets[3].hp;
    combat.strikeImpact(t, 1.3);
    expect(hp - sim.sockets[3].hp).toBeCloseTo(S.damage * 1.3, 6);
    // Kuppel über Sockel 4 (Pylon auf dem Kraftlinien-Sockel 3)
    const { sim: s2, combat: c2 } = setup();
    s2.build(4, 'windmill', 'crystal', { instant: true, free: true });
    s2.build(3, 'pylon', 'crystal', { instant: true, free: true });
    const hp2 = s2.sockets[4].hp;
    t.socket = 4; t.from = 4; t.x = s2.sockets[4].x; t.z = s2.sockets[4].z;
    c2.strikeImpact(t, 1);
    expect(hp2 - s2.sockets[4].hp).toBeLessThan(S.damage - 1);
    // Boden + Schubs
    const { combat: c3 } = setup();
    c3.player = { x: 10, y: 0, z: 1 };
    const g = newStrikeTarget();
    g.kind = 'ground'; g.x = 10; g.z = 0;
    c3.strikeImpact(g, 1);
    const ev = c3.events.find((e) => e.kind === 'strike')!;
    expect(ev.kind === 'strike' && ev.nudge && ev.damage === 0 && ev.nz > 0.99).toBe(true);
    expect(c3.strikeStats.ground).toBe(1);
  });
});

describe('M7 Blitze: Zeitplan (4.3, A12)', () => {
  const stormRun = (sim: BaseSim, combat: CombatSim, sec: number) => { for (let i = 0, n = Math.round(sec / H); i < n; i++) { sim.beginStep(H); combat.step(H); sim.endStep(H); } };
  it('nur im Kampf (Stufe ≥ 2) und erst mit dem Blitzfänger-Relikt; Blitzmal 2 s vor dem Einschlag, Abstand strikeEvery Stufe 2 (Stufe 3: 12–18 s)', () => {
    const { sim, combat } = setup('calm');
    sim.voyage.node = 'F';
    sim.build(2, 'windmill', 'crystal', { instant: true, free: true });
    stormRun(sim, combat, 60);
    expect(sim.storm.strikeWarns).toBe(0); // Ruhe: Stufe 1
    sim.mission.phase = 'attack';
    stormRun(sim, combat, 60);
    expect(sim.storm.strikeWarns).toBe(0); // ohne E1: keine Blitze
    sim.collected.add('E1');
    const warnAt: number[] = [], hitAt: number[] = [];
    let t = 0;
    for (let i = 0; i < Math.round(120 / H); i++) {
      sim.beginStep(H); combat.step(H); sim.endStep(H); t += H;
      if (sim.storm.strikeWarnedNow) warnAt.push(t);
      if (sim.storm.struckNow) hitAt.push(t);
    }
    expect(warnAt.length).toBeGreaterThanOrEqual(6);
    expect(warnAt.length).toBeLessThanOrEqual(14);
    for (let i = 0; i < hitAt.length; i++) expect(hitAt[i] - warnAt[i]).toBeCloseTo(S.warn, 1);
    for (let i = 1; i < warnAt.length; i++) {
      const ev = TUNING.storm.levels[2].strikeEvery!;
      expect(warnAt[i] - warnAt[i - 1]).toBeGreaterThanOrEqual(ev[0] - 0.05);
      expect(warnAt[i] - warnAt[i - 1]).toBeLessThanOrEqual(ev[1] + 0.05);
    }
  });
  it('Wolkenmeer: nie Blitze, auch im Kampf', () => {
    const { sim, combat } = setup();
    sim.collected.add('E1');
    stormRun(sim, combat, 90);
    expect(sim.storm.strikeWarns).toBe(0);
  });
  it('Gewitterzelle auf E–F: nur im Abschnitt 55–80 %, die ersten 2 auf Boden, Schaden × 0,5', () => {
    const { sim, combat } = setup('calm');
    sim.mission.phase = 'won';
    sim.collected.add('E1');
    sim.voyage.node = 'E'; sim.voyage.visited = ['A', 'D', 'E'];
    sim.voyage.won = () => ['m1', 'm2', 'm3'];
    sim.build(2, 'windmill', 'crystal', { instant: true, free: true });
    expect(sim.voyage.depart('F', 'calm')).toBe(true);
    const tr = sim.voyage.trip!;
    tr.status = 'sailing'; tr.ramp = 1;
    tr.dist = 0.3 * tr.length;
    let at = 0.3 * tr.length;
    const step = () => { tr.dist = at; sim.beginStep(H); combat.step(H); sim.endStep(H); };
    for (let i = 0; i < 60 / H; i++) step();
    expect(sim.storm.strikeWarns).toBe(0);
    at = 0.6 * tr.length;
    const kinds: string[] = [];
    for (let i = 0; i < 200 / H; i++) { step(); if (sim.storm.struckNow) kinds.push(sim.storm.last.kind); }
    expect(kinds.length).toBeGreaterThanOrEqual(8);
    expect(kinds.slice(0, 2)).toEqual(['ground', 'ground']);
    expect(sim.storm.damageMul).toBe(0.5);
  });
});

describe('M7 Blitzfänger: Ladungen nach Vorrang (5.3, A14–A16)', () => {
  it('Kettenblitz: 150/105/73,5/51,45; Reichweite 45 m, Sprünge ≤ 15 m', () => {
    expect([0, 1, 2, 3].map(chainDamage).map((x) => Math.round(x * 100) / 100)).toEqual([150, 105, 73.5, 51.45]);
    const en = [
      { alive: true, x: 40, y: 0, z: 0 }, { alive: true, x: 52, y: 0, z: 0 }, { alive: true, x: 64, y: 0, z: 0 },
      { alive: true, x: 76, y: 0, z: 0 }, { alive: true, x: 88, y: 0, z: 0 }, { alive: true, x: 120, y: 0, z: 0 },
    ];
    const out: number[] = [0, 0, 0, 0, 0];
    expect(chainTargets(0, 0, 0, en, out)).toBe(4);
    expect(out.slice(0, 4)).toEqual([0, 1, 2, 3]);
    expect(chainTargets(0, 0, 0, [{ alive: true, x: 46, y: 0, z: 0 }], out)).toBe(0);
  });
  it('Abwehr: Kettenblitz nur mit Gegner in Reichweite, sonst bleibt die Ladung; switchDelay 0,5 s', () => {
    const { sim, combat } = setup();
    sim.build(3, 'lightningRod', 'glut', { instant: true, free: true });
    sim.sockets[3].charges = 2;
    sim.setPriority('defense');
    for (let i = 0; i < 60; i++) { sim.beginStep(H); combat.step(H); sim.endStep(H); }
    expect(sim.sockets[3].charges).toBe(2);
    const s1 = sim.sockets[3];
    const id = combat.spawn('swarmer', s1.x + 20, 10, s1.z, {});
    const before = combat.get(id)!.hp;
    sim.beginStep(H); combat.step(H); sim.endStep(H);
    expect(sim.sockets[3].charges).toBe(1);
    expect(combat.events.some((e) => e.kind === 'chain')).toBe(true);
    expect(combat.get(id)?.hp ?? 0).toBeLessThan(before);
    // Wechsel auf Wartung: erst nach 0,5 s
    combat.killAll();
    sim.setPriority('maintenance');
    const e0 = sim.stored;
    for (let i = 0; i < Math.round(0.4 / H); i++) { sim.beginStep(H); combat.step(H); sim.endStep(H); }
    expect(sim.sockets[3].charges).toBe(1);
    for (let i = 0; i < Math.round(0.2 / H); i++) { sim.beginStep(H); combat.step(H); sim.endStep(H); }
    expect(sim.sockets[3].charges).toBe(0);
    expect(sim.stored - e0).toBeGreaterThan(R.maintenanceE - 5);
  });
  it('Schild: Funkenkuppel 8 s – Dämpfung 0,9, keine Grundlast, Ermüdung unverändert; ohne Gegner bleibt die Ladung', () => {
    const { sim, combat } = setup();
    sim.build(2, 'lightningRod', 'crystal', { instant: true, free: true });
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    sim.setPriority('shield');
    for (let i = 0; i < 60; i++) { sim.beginStep(H); combat.step(H); sim.endStep(H); }
    sim.sockets[2].charges = 1;
    for (let i = 0; i < 10; i++) { sim.beginStep(H); combat.step(H); sim.endStep(H); }
    expect(sim.sockets[2].charges).toBe(1);
    combat.spawn('swarmer', 0, 30, 60, {});
    sim.beginStep(H); combat.step(H); sim.endStep(H);
    const strain = sim.boostStrain;
    expect(sim.sockets[2].charges).toBe(0);
    expect(sim.sparkDome).toBeGreaterThan(R.shieldBurst.time - 0.1);
    expect(sim.pylonDrain()).toBe(0);
    expect(sim.absorbEff(sim.sockets[3])).toBeCloseTo(R.shieldBurst.absorb, 6);
    for (let i = 0; i < Math.round(4 / H); i++) { sim.beginStep(H); combat.step(H); sim.endStep(H); }
    expect(sim.boostStrain).toBeCloseTo(strain, 6);
    for (let i = 0; i < Math.round(4.2 / H); i++) { sim.beginStep(H); combat.step(H); sim.endStep(H); }
    expect(sim.sparkDome).toBe(0);
  });
  it('außerhalb des Kampfs: +30 E je Ladung (gedeckelt)', () => {
    const { sim, combat } = setup('calm');
    sim.build(2, 'lightningRod', 'glut', { instant: true, free: true });
    sim.sockets[2].charges = 2;
    sim.setEnergy(10);
    sim.rodHold = 0;
    sim.beginStep(H); combat.step(H); sim.endStep(H);
    expect(sim.sockets[2].charges).toBe(0);
    expect(combat.strikeStats.energy).toBeCloseTo(2 * R.maintenanceE, 3);
  });
});

describe('M7 Lichtsicherheit (4.5, V17)', () => {
  it('Review 14: FlashLimiter mit max = 0 lässt nichts durch (kein NaN-Index)', () => {
    const L = new FlashLimiter(0);
    expect(L.allow(0)).toBe(false);
    expect(L.allow(5)).toBe(false);
    expect(L.shown).toBe(0);
    expect(L.dropped).toBe(2);
  });

  it('höchstens 3 Aufhellungen in jedem 1-s-Fenster', () => {
    const L = new FlashLimiter(3);
    const shown: number[] = [];
    for (let t = 0; t < 5; t += 0.05) if (L.allow(t)) shown.push(t);
    for (let i = 3; i < shown.length; i++) expect(shown[i] - shown[i - 3]).toBeGreaterThanOrEqual(1 - 1e-9);
    expect(shown.length).toBeGreaterThanOrEqual(14);
    expect(L.dropped).toBeGreaterThan(0);
  });
});
