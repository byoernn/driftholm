import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { BaseSim } from '../../src/systems/base';
import { Belt } from '../../src/systems/belt';
import { applySave, migrateV1, serialize } from '../../src/systems/save';

const MAX_STACK = Math.max(...TUNING.belt.stackSteps);
const base = (over: Record<string, unknown>) => ({ ...serialize(new BaseSim(), 0), ...over });

describe('Speicherstand-Härtung (R1/F1, R2)', () => {
  it('F1: riesiger Stapel wird gekappt, Überlauf und dropped begrenzt', () => {
    const sim = new BaseSim();
    const t0 = performance.now();
    expect(applySave(sim, base({ belt: [{ key: 'windmill:crystal', n: 200000 }, null, null, null, null] }))).toBe(true);
    expect(performance.now() - t0).toBeLessThan(500);
    expect(sim.belt.slots[0]).toEqual({ key: 'windmill:crystal', n: TUNING.belt.stackStart });
    expect(sim.dropped.length).toBe(MAX_STACK - TUNING.belt.stackStart);
    expect(sim.dropped.length).toBeLessThanOrEqual(TUNING.save.maxDropped);
  });

  it('F1: viele Stapel/abgelegte Relikte → insgesamt höchstens save.maxDropped', () => {
    const sim = new BaseSim();
    const belt = Array.from({ length: 100000 }, () => ({ key: 'turret:glut', n: 1e9 }));
    const dropped = Array.from({ length: 50000 }, () => ({ key: 'pylon:crystal', x: 1, y: 1, z: 1 }));
    expect(applySave(sim, base({ belt, dropped, beltSlots: 1e6, beltStack: Infinity }))).toBe(true);
    expect(sim.dropped.length).toBe(TUNING.save.maxDropped);
    expect(sim.belt.slotCount).toBe(TUNING.belt.slotsStart);
    expect(sim.belt.stackLimit).toBe(TUNING.belt.stackStart);
    expect(sim.belt.slots[0]!.n).toBeLessThanOrEqual(MAX_STACK);
  });

  it('F1: Migration v1 kappt Stapel und begrenzt abgelegte Relikte', () => {
    const m = migrateV1({ version: 1, time: 0, energy: 50, inventory: { 'windmill:crystal': 1e7, 'turret:glut': 5e6 }, collected: [], sockets: [] }, () => 0)!;
    const dropped = m.dropped as unknown[];
    expect(dropped.length).toBe(TUNING.save.maxDropped);
    const sim = new BaseSim();
    expect(applySave(sim, m)).toBe(true);
    expect(sim.dropped.length).toBeLessThanOrEqual(TUNING.save.maxDropped);
  });

  it('R2: Stapellimit nur aus stackSteps, Platzzahl ≤ slotsMax, Auswahl ganzzahlig', () => {
    const b = new Belt();
    for (const bad of [4, 99, -1, 2.5, '9', null, NaN, Infinity, {}]) {
      b.load([], 0, 5, bad);
      expect(b.stackLimit).toBe(TUNING.belt.stackStart);
    }
    for (const ok of TUNING.belt.stackSteps) { b.load([], 0, 5, ok); expect(b.stackLimit).toBe(ok); }
    for (const bad of [9, 0, 3.5, '6', Infinity]) { b.load([], 0, bad); expect(b.slotCount).toBe(TUNING.belt.slotsStart); }
    b.load([], 0, TUNING.belt.slotsMax);
    expect(b.slotCount).toBe(TUNING.belt.slotsMax);
    b.load([], 1.5, 5); expect(b.selected).toBe(0);
    // Debug/Fortschritt setCapacity: nie über die größte Stufe
    expect(b.setCapacity(5, 1e9)).toEqual([]);
    expect(b.stackLimit).toBe(MAX_STACK);
  });

  // M4 12: Reserve-Kapazität/-Aufladen sind aus den Kniffen abgeleitet – ein gespeichertes timeReserve (v3-Feld) wird in v4 ignoriert,
  // Kniff-Stufen sind auf levels begrenzt (Ersatz für die bisherige R2-Prüfung)
  it('R2/M4: Zeitreserve nur aus Kniffen, absurde Stufen begrenzt, timeReserve im v4-Stand ignoriert', () => {
    const R = TUNING.time.reserve;
    const sim = new BaseSim();
    applySave(sim, base({ timeReserve: { max: 1e12, regenPerSec: 1e9 } }));
    expect(sim.reserveMax).toBe(R.max);
    expect(sim.reserveRegen).toBe(R.regenPerSec);
    const s2 = new BaseSim();
    expect(applySave(s2, base({ progress: { learned: { reserve: 1e9, regen: 1e9 }, done: { reserve: 1e9, regen: 1e9 }, job: null, found: [] } }))).toBe(true);
    expect(s2.reserveMax).toBe(R.max + 2 * TUNING.progress.kniffe.reserve.perLevel);
    expect(s2.reserveRegen).toBeCloseTo(R.regenPerSec + TUNING.progress.kniffe.regen.perLevel, 9);
    for (const pr of ['x', 42, [1, 2], { learned: 'x', done: null }, { learned: { reserve: NaN }, done: { reserve: -3 } }]) {
      const s3 = new BaseSim();
      expect(applySave(s3, base({ progress: pr }))).toBe(true);
      expect(s3.reserveMax).toBe(R.max);
    }
  });

  it('R2: crystalReturns: Restzeit geklemmt, ungültige Sockel verworfen', () => {
    const T = TUNING.build.crystalReturnTime;
    const sim = new BaseSim();
    applySave(sim, base({ crystalReturns: [
      { key: 'windmill:crystal', remaining: 1e9, socket: 2 },
      { key: 'windmill:crystal', remaining: -5, socket: 3 },
      { key: 'windmill:crystal', remaining: 5, socket: 99 },
      { key: 'windmill:crystal', remaining: 5, socket: 1.5 },
      { key: 'windmill:crystal', remaining: 5, socket: '2' },
      { key: 'windmill:crystal', remaining: 5 },
      { key: 'nonsense', remaining: 5, socket: 2 },
      null, 7, 'x',
    ] }));
    expect(sim.crystalReturns).toEqual([
      { key: 'windmill:crystal', remaining: T, socket: 2 },
      { key: 'windmill:crystal', remaining: 0, socket: 3 },
    ]);
  });
});
