import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { BaseSim } from '../../src/systems/base';
import { applySave, serialize } from '../../src/systems/save';
import { buildingStats, maxCount } from '../../src/systems/types';

/**
 * M9 Stufe 4b (docs/specs/M9-glutriff.md 9.1, A14; Tests `hangar`): Schwingenhalle – Werte, Höchstzahl 1, Nachbau 15 E / 6 s (Glut
 * 10 / 4), Flicken 12 (20) HP/s am Steg, Glut + 30 Gleiter-HP, blockiert (Krampe) bzw. ohne Halle wie bisher; Speicher-Härtung.
 */
const H = TUNING.physics.fixedStep;
const HG = TUNING.build.buildings.hangar, GL = TUNING.glider;
const run = (sim: BaseSim, sec: number) => { for (let i = 0; i < Math.round(sec / H); i++) { sim.beginStep(H); sim.endStep(H); } };
const setup = (variant: 'crystal' | 'glut' | null) => {
  const sim = new BaseSim();
  sim.mission.phase = 'calm';
  sim.setEnergy(sim.capacity);
  if (variant) expect(sim.build(5, 'hangar', variant, { instant: true, free: true })).toBe(true);
  return sim;
};

describe('M9 Schwingenhalle: Werte (9.1)', () => {
  it('45 E / 10 s / 260 HP (Glut 390), höchstens 1, Collider r 1,6 / h 3,2, alle Sockel', () => {
    expect(HG.cost).toBe(45); expect(HG.buildTime).toBe(10); expect(HG.hp).toBe(260);
    expect(buildingStats('hangar', 'glut').hp).toBeCloseTo(390, 6);
    expect(buildingStats('hangar', 'crystal').output).toBe(0);
    expect(maxCount('hangar')).toBe(1);
    expect(HG.collider).toEqual({ radius: 1.6, height: 3.2 });
    expect(HG.onlySockets).toBeNull();
    const sim = setup('crystal');
    expect(sim.canBuild(6, 'hangar', 'crystal')).toBe(false);
  });
  it('Nachbau/Flicken/Höchst-HP: ohne Halle glider-Werte, Kristall 15 E / 6 s / 12 HP/s, Glut 10 E / 4 s / 20 HP/s / +30 HP', () => {
    const a = setup(null).gliderShop();
    expect([a.rebuildCost, a.rebuildTime, a.patchRate, a.maxHp]).toEqual([GL.rebuildCost, GL.rebuildTime, GL.dockRepairHpPerSec, GL.hp]);
    const c = setup('crystal').gliderShop();
    expect([c.rebuildCost, c.rebuildTime, c.patchRate, c.patchCostPerHp, c.maxHp]).toEqual([15, 6, 12, 0.1, 120]);
    const g = setup('glut').gliderShop();
    expect([g.rebuildCost, g.rebuildTime, g.patchRate, g.maxHp]).toEqual([10, 4, 20, 150]);
  });
});

describe('M9 Schwingenhalle: Wirkung (9.1, A14)', () => {
  it('Nachbau mit Kristall-Halle in 6 s (statt 20 s), kostet ≈ 15 E', () => {
    const sim = setup('crystal');
    sim.glider = { state: 'rebuilding', hp: 0, rebuildLeft: GL.rebuildTime, held: false };
    const e0 = sim.stored;
    run(sim, 5.9);
    expect(sim.glider.state).toBe('rebuilding');
    run(sim, 0.3);
    expect(sim.glider.state).toBe('docked');
    expect(sim.glider.hp).toBe(120);
    // Kosten (Speicher-Abfluss plus Einnahme der 6,2 s) ≈ 15 E
    expect(e0 - sim.stored + sim.productionRate() * 6.2).toBeGreaterThan(13);
    expect(e0 - sim.stored + sim.productionRate() * 6.2).toBeLessThan(17);
  });
  it('ohne Halle unverändert 20 s', () => {
    const sim = setup(null);
    sim.glider = { state: 'rebuilding', hp: 0, rebuildLeft: GL.rebuildTime, held: false };
    run(sim, 19.5);
    expect(sim.glider.state).toBe('rebuilding');
    run(sim, 0.7);
    expect(sim.glider.state).toBe('docked');
  });
  it('Glut-Halle: Gleiter 150 HP; Flicken am Steg 20 HP/s; Krampe auf der Halle ⇒ Grundwerte für Nachbau/Flicken, HP bleiben', () => {
    const sim = setup('glut');
    sim.gliderAtPad = true;
    sim.glider = { state: 'docked', hp: 50, rebuildLeft: 0, held: false };
    run(sim, 2);
    expect(sim.glider.hp).toBeGreaterThan(50 + 20 * 2 - 2);
    run(sim, 6);
    expect(sim.glider.hp).toBe(150);
    // Review 1: Krampe auf der Halle ⇒ Nachbau/Flicken mit Grundwerten, Gleiter-HP bleiben (nicht dauerhaft gekürzt)
    sim.sockets[5].clamps = 1;
    expect(sim.gliderShop().maxHp).toBe(150);
    expect(sim.gliderShop().rebuildTime).toBe(GL.rebuildTime);
    expect(sim.gliderShop().patchRate).toBe(GL.dockRepairHpPerSec);
    run(sim, 1);
    expect(sim.glider.hp).toBe(150);
  });
  it('Speicher: Halle rund, zweite Halle wird zum Relikt; Glut-Halle erlaubt 150 Gleiter-HP', () => {
    const sim = setup('glut');
    sim.glider = { state: 'docked', hp: 150, rebuildLeft: 0, held: false };
    const raw = JSON.parse(JSON.stringify(serialize(sim, 0)));
    const f = new BaseSim();
    expect(applySave(f, raw)).toBe(true);
    expect(f.sockets[5].type).toBe('hangar');
    expect(f.glider.hp).toBe(150);
    const two = JSON.parse(JSON.stringify(raw));
    const s6 = two.sockets.find((q: { id: number }) => q.id === 6);
    Object.assign(s6, { state: 'ready', type: 'hangar', variant: 'crystal', hp: 260 });
    const g = new BaseSim();
    expect(applySave(g, two)).toBe(true);
    expect(g.sockets.filter((q) => q.type === 'hangar').length).toBe(1);
  });
});
