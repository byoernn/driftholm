import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { TUNING } from '../../src/config/tuning';
import { BaseSim } from '../../src/systems/base';
import { CombatSim } from '../../src/systems/combat';
import { applySave, serialize, snapshot } from '../../src/systems/save';
import { createTurretState, fireTurret } from '../../src/turret/turretLogic';
import { newAutoRuns, newAutoShot, stepAutoTurret, type AutoTurretCtx } from '../../src/turret/autoTurret';

/**
 * M3.1 Nachbesserung 2 (Lead L4, QA-Findings F1–F3; Spezifikation M3-1-energie.md 6.4.4). Reine Logik.
 */
const H = TUNING.physics.fixedStep;
const PR = TUNING.energy.priority;

function setup() {
  const sim = new BaseSim();
  sim.mission.phase = 'attack';
  sim.windOverride = 0;
  const combat = new CombatSim(sim, { groundAt: (x, z) => (Math.hypot(x, z) <= 30 ? 0 : null), heartBase: 0, socketBase: () => 0 });
  return { sim, combat };
}
const ranks = (sim: BaseSim) => Object.fromEntries(sim.circles.map((k) => [k.circle, k.rank]));

describe('L4: Kreise ohne Verbraucher zählen bei der Rangvergabe nicht', () => {
  it('Schild vor ohne Kuppel bei 16 E: Abwehr rückt auf Rang 1 (Schwelle 0) und zahlt; mit eingeschalteter Kuppel wieder Rang 2', () => {
    const { sim } = setup();
    // Kapazität 200 (Generator) → Schwelle Rang 2 = 30 E (Lead-Playtest: Abwehr gedrosselt bei 16 E)
    sim.build(7, 'generator', 'crystal', { instant: true, free: true });
    sim.setEnergy(16);
    sim.setPriority('shield');
    sim.step(H);
    const sh = sim.circle('shield'), d = sim.circle('defense'), m = sim.circle('maintenance');
    expect([d.users, sh.users, m.users]).toEqual([true, false, false]);
    expect(ranks(sim)).toEqual({ defense: 1, shield: 2, maintenance: 3 });
    expect(sim.floorOf('defense')).toBe(0);
    expect(sim.canPayShot()).toBe(true);
    // Kuppel gebaut und eingeschaltet: der Vorrang gilt wieder (Abwehr an der 15-%-Schwelle)
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    sim.step(H);
    expect(sh.users).toBe(true);
    expect(ranks(sim)).toEqual({ defense: 2, shield: 1, maintenance: 3 });
    expect(sim.floorOf('defense')).toBeCloseTo(PR.floors[1] * sim.capacity);
    expect(sim.canPayShot()).toBe(false);
    // Kuppel ausgeschaltet: wieder ohne Verbraucher
    sim.events = [];
    sim.togglePylon(3);
    sim.step(H); sim.step(H);
    expect(sh.users).toBe(false);
    expect(sim.canPayShot()).toBe(true);
    // die gerade ausgeschaltete Kuppel meldet keine Drosselung (kein Nachklingen des geglätteten Bedarfs)
    for (let i = 0; i < 60; i++) sim.step(H);
    expect(sim.events.some((e) => e.kind === 'circleThrottled' && e.circle === 'shield')).toBe(false);
    expect(sh.active).toBe(false);
  });
  it('Wartung vor ohne Auftrag: Abwehr Rang 1, Schild Rang 2; laufende Reparatur → Wartung wieder Rang 1', () => {
    const { sim } = setup();
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    sim.setPriority('maintenance');
    sim.step(H);
    expect(ranks(sim)).toEqual({ defense: 1, shield: 2, maintenance: 3 });
    expect(sim.floorOf('shield')).toBeCloseTo(PR.floors[1] * sim.capacity);
    sim.damage(0, 50);
    sim.repair(0);
    sim.step(H);
    expect(sim.circle('maintenance').users).toBe(true);
    expect(ranks(sim)).toEqual({ defense: 2, shield: 3, maintenance: 1 });
    // wartender automatischer Auftrag zählt ebenfalls als Verbraucher
    const s2 = new BaseSim();
    s2.mission.phase = 'attack';
    s2.autoMaintenance = true;
    s2.damage(1, 50);
    s2.step(H); s2.step(H);
    expect(s2.circle('maintenance').held).toBe(1);
    expect(s2.circle('maintenance').users).toBe(true);
  });
  it('Abwehr ohne Türme: Schild (Kuppel) rückt bei Abwehr vor auf Rang 1', () => {
    const { sim } = setup();
    sim.demolish(0, { instant: true }); sim.demolish(1, { instant: true });
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    sim.step(H);
    expect(sim.circle('defense').users).toBe(false);
    expect(ranks(sim)).toEqual({ defense: 2, shield: 1, maintenance: 3 });
    expect(sim.floorOf('shield')).toBe(0);
  });
});

describe('F1: angezeigte Countdown-Zahl springt nicht', () => {
  it('Dauerverbrauch: Zahl nur aus gemessener Prognose, fällt höchstens 1 s je s, steigt nie; Sprung > warnShowJump → Textform bis Ende', () => {
    const { sim } = setup();
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    sim.build(6, 'pylon', 'crystal', { instant: true, free: true });
    sim.setPriority('shield');
    sim.setEnergy(25);
    const k = sim.circle('shield');
    let prev: number | null = null, seen = 0;
    let extra = 0;
    for (let i = 0; i < Math.round(12 / H) && !k.throttled; i++) {
      sim.beginStep(H);
      // schwankender Zusatzverbrauch über den Kreis Schild – die gemessene Prognose wackelt, die Zahl nicht
      extra = (i % 90) < 45 ? 0.8 : 0;
      sim.draw('shield', extra * H);
      sim.endStep(H);
      if (k.warn && k.shown !== null) {
        seen++;
        expect(k.etaMeasured).not.toBeNull();
        if (prev !== null) {
          expect(k.shown).toBeLessThanOrEqual(prev + 1e-9);
          expect(prev - k.shown).toBeLessThanOrEqual(H + 1e-9);
        }
        prev = k.shown;
      } else prev = null;
    }
    expect(seen).toBeGreaterThan(60);
    // Verbrauch fällt weg (Kuppeln aus): Prognose steigt um mehr als warnShowJump → Textform, bleibt es bis zum Ende der Stufe 2
    // nach der Drosselung oben ist Stufe 2 bis zum Wellenende still (F2) – ein Vorrang-Wechsel macht wieder scharf
    sim.setPriority('defense'); sim.setPriority('shield');
    sim.setEnergy(15);
    for (let i = 0; i < 60; i++) sim.step(H);
    expect(k.warn).toBe(true);
    expect(k.shown).not.toBeNull();
    // Beute hebt den Speicher (Prognose springt um mehr als warnShowJump nach oben) → Textform statt zurückspringender Zahl
    const before = k.shown!;
    sim.setEnergy(sim.stored + 25);
    sim.step(H);
    expect(k.etaMeasured! - before).toBeGreaterThan(PR.warnShowJump);
    expect(k.shownLock).toBe(true);
    expect(k.shown).toBeNull();
    // bleibt Textform, solange diese Stufe-2-Phase läuft (auch wenn die Prognose wieder fällt)
    for (let i = 0; i < 120; i++) { sim.step(H); if (k.warn) expect(k.shown).toBeNull(); }
  });
  it('Stufe 2 nur aus dem Anflug-/Salven-Zweig (vor dem ersten Schuss): keine Zahl (Textform)', () => {
    const { sim, combat } = setup();
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    sim.setEnergy(60);
    for (let i = 0; i < 3; i++) combat.spawn('bomber', -10 + 10 * i, 20, -140, { target: 'heart' });
    const n = 4;
    const runs = newAutoRuns(n);
    const turrets = runs.map(() => {
      const state = createTurretState(0);
      const o = new THREE.Vector3(), d = new THREE.Vector3();
      return {
        state,
        getPivot: (out: THREE.Vector3) => out.set(0, 2, 0),
        step: (dt: number, want: boolean, opts?: { intervalMul?: number; heatMul?: number }) => (fireTurret(state, dt, want, opts) ? { origin: o.set(0, 2, 0), dir: d.set(0, 1, 0) } : null),
      };
    });
    const ctx: AutoTurretCtx = { combat, sim, los: () => true, rnd: () => 0.5, pivot: new THREE.Vector3() };
    const out = newAutoShot();
    const k = sim.circle('defense');
    let warnSeen = false, t = 0;
    while (t < 30 && sim.shotDemand <= 0) {
      sim.beginStep(H);
      for (let i = 0; i < n; i++) stepAutoTurret(runs[i], turrets[i] as never, 'crystal', true, H, ctx, out);
      combat.step(H);
      sim.endStep(H);
      t += H;
      if (k.warn && sim.shotDemand <= 0) { warnSeen = true; expect(k.shown).toBeNull(); expect(k.eta).not.toBeNull(); }
    }
    expect(warnSeen).toBe(true);
  });
});

describe('F3: Vorrang ist eine Spielerentscheidung – Checkpoint übernimmt die zuletzt gewählte Stellung', () => {
  it('Wechsel in der Vorwarnung → Checkpoint, Speicherstand und „Welle wiederholen“ tragen die neue Stellung', () => {
    const sim = new BaseSim();
    sim.setPriority('shield');
    sim.mission.phase = 'warning';
    sim.checkpoint = snapshot(sim, 1) as unknown as Record<string, unknown>;
    sim.setPriority('maintenance');
    expect(sim.checkpoint.priority).toBe('maintenance');
    // Neuladen: der Speicherstand lädt den Checkpoint
    const loaded = new BaseSim();
    expect(applySave(loaded, JSON.parse(JSON.stringify(serialize(sim, 2))))).toBe(true);
    expect(loaded.priority).toBe('maintenance');
    // „Welle wiederholen“: Checkpoint direkt
    const cp = sim.checkpoint;
    sim.setPriority('defense');
    expect(applySave(sim, cp, true)).toBe(true);
    expect(sim.priority).toBe('defense');
  });
});
