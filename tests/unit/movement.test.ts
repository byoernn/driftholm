import { describe, it, expect } from 'vitest';
import { createMoveState, resetMoveState, stepMovement, type MoveInput, type MoveState } from '../../src/player/movement';
import { TUNING } from '../../src/config/tuning';

const DT = 1 / 60;
const P = TUNING.player, J = TUNING.jetpack;
const none: MoveInput = { dirX: 0, dirZ: 0, sprint: false, jumpPressed: false, jumpHeld: false };
const fwd: MoveInput = { ...none, dirZ: -1 };

/** Minimale Simulation: flacher Boden bei y=0, grounded aus dem letzten Schritt (wie Rapier). */
class Sim {
  s: MoveState = createMoveState();
  y = 0; grounded = true; t = 0;
  step(inp: MoveInput, groundOverride?: boolean) {
    const g = groundOverride ?? this.grounded;
    const r = stepMovement(this.s, inp, DT, g);
    this.y += r.dy;
    if (groundOverride === undefined) {
      if (this.y <= 0) { this.y = 0; this.grounded = true; } else this.grounded = false;
    }
    this.t += DT;
    return r;
  }
  run(inp: MoveInput, frames: number) { for (let i = 0; i < frames; i++) this.step(inp); }
  get speed() { return Math.hypot(this.s.vx, this.s.vz); }
}

function settle(sim: Sim) { sim.run(none, 60); }

describe('player/movement', () => {
  it('A1: Laufgeschwindigkeit nach 0,5 s W = walkSpeed (M10: 3,6 m/s) ± 0,1', () => {
    const sim = new Sim(); settle(sim);
    sim.run(fwd, 30);
    expect(Math.abs(sim.speed - P.walkSpeed)).toBeLessThanOrEqual(0.1);
  });

  it('A2: Sprintgeschwindigkeit = sprintSpeed (M10: 5,6 m/s) ± 0,1', () => {
    const sim = new Sim(); settle(sim);
    sim.run({ ...fwd, sprint: true }, 30);
    expect(Math.abs(sim.speed - P.sprintSpeed)).toBeLessThanOrEqual(0.1);
  });

  it('A3: Beschleunigung 0 → Laufgeschwindigkeit ≤ 0,15 s (auch Sprint)', () => {
    for (const sprint of [false, true]) {
      const sim = new Sim(); settle(sim);
      const target = sprint ? P.sprintSpeed : P.walkSpeed;
      let frames = 0;
      while (sim.speed < target - 1e-6 && frames < 100) { sim.step({ ...fwd, sprint }); frames++; }
      expect(frames * DT).toBeLessThanOrEqual(0.15 + 1e-9);
    }
  });

  it('A4: Abbremsen nach Loslassen ≤ 0,12 s bis 0 (Laufen und Sprint)', () => {
    for (const sprint of [false, true]) {
      const sim = new Sim(); settle(sim);
      sim.run({ ...fwd, sprint }, 40);
      let frames = 0;
      while (sim.speed > 1e-6 && frames < 100) { sim.step(none); frames++; }
      expect(frames * DT).toBeLessThanOrEqual(0.12 + 1e-9);
    }
  });

  it('A5: Sprunghöhe beim Tippen = jumpHeight (M10: 1,25 m) ± 0,15', () => {
    const sim = new Sim(); settle(sim);
    sim.step({ ...none, jumpPressed: true, jumpHeld: true });
    sim.step(none);
    let maxY = sim.y;
    for (let i = 0; i < 120; i++) { sim.step(none); maxY = Math.max(maxY, sim.y); }
    expect(Math.abs(maxY - P.jumpHeight)).toBeLessThanOrEqual(0.15);
    expect(sim.grounded).toBe(true);
  });

  it('A5: kurzes Halten (< holdThreshold) löst noch kein Jetpack aus', () => {
    const sim = new Sim(); settle(sim);
    sim.step({ ...none, jumpPressed: true, jumpHeld: true });
    const holdFrames = Math.floor(J.holdThreshold / DT) - 2;
    for (let i = 0; i < holdFrames; i++) { sim.step({ ...none, jumpHeld: true }); expect(sim.s.jetpackActive).toBe(false); }
  });

  it('A6: Coyote Time – Sprung bis 0,1 s nach Verlassen der Kante möglich', () => {
    for (let k = 1; k <= 6; k++) {
      const sim = new Sim(); settle(sim);
      for (let i = 0; i < k - 1; i++) sim.step(none, false);
      const r = sim.step({ ...none, jumpPressed: true, jumpHeld: true }, false);
      expect(r.jumped, `Frame ${k} (${(k * DT).toFixed(3)} s) nach Kante`).toBe(true);
    }
  });

  it('A6: Kein Sprung mehr deutlich nach Coyote Time (0,15 s)', () => {
    const sim = new Sim(); settle(sim);
    for (let i = 0; i < 8; i++) sim.step(none, false);
    const r = sim.step({ ...none, jumpPressed: true, jumpHeld: true }, false);
    expect(r.jumped).toBe(false);
  });

  it('A6: Kein Doppelsprung innerhalb der Coyote Time', () => {
    const sim = new Sim(); settle(sim);
    const r1 = sim.step({ ...none, jumpPressed: true, jumpHeld: true });
    sim.step(none);
    const r2 = sim.step({ ...none, jumpPressed: true, jumpHeld: true });
    expect(r1.jumped).toBe(true);
    expect(r2.jumped).toBe(false);
  });

  it('A7: Jetpack hebt, Treibstoff sinkt, leer → fällt', () => {
    const sim = new Sim(); settle(sim);
    sim.step({ ...none, jumpPressed: true, jumpHeld: true });
    let activeSeen = false, fuelPrev = sim.s.fuel, maxVy = -Infinity, peakY = 0;
    let frames = 0;
    while (sim.s.fuel > 0 && frames < 600) {
      sim.step({ ...none, jumpHeld: true });
      frames++;
      if (sim.s.jetpackActive) { activeSeen = true; expect(sim.s.fuel).toBeLessThanOrEqual(fuelPrev); maxVy = Math.max(maxVy, sim.s.vy); }
      fuelPrev = sim.s.fuel; peakY = Math.max(peakY, sim.y);
    }
    expect(activeSeen).toBe(true);
    expect(sim.s.fuel).toBe(0);
    // Höhe muss deutlich über reiner Sprunghöhe liegen (Jetpack hebt)
    expect(peakY).toBeGreaterThan(P.jumpHeight + 1);
    expect(maxVy).toBeGreaterThan(0);
    expect(maxVy).toBeLessThanOrEqual(J.maxRiseSpeed + 1e-9);
    // Brenndauer ≈ fuelMax / burnPerSec
    const burnSecs = frames * DT;
    expect(burnSecs).toBeGreaterThan(J.fuelMax / J.burnPerSec);
    expect(burnSecs).toBeLessThan(J.fuelMax / J.burnPerSec + J.holdThreshold + 0.1);
    // leer: weiter halten → fällt
    for (let i = 0; i < 30; i++) sim.step({ ...none, jumpHeld: true });
    expect(sim.s.jetpackActive).toBe(false);
    expect(sim.s.vy).toBeLessThan(0);
  });

  it('A7: erneutes Drücken in der Luft nach einem Sprung zündet das Jetpack sofort', () => {
    const sim = new Sim(); settle(sim);
    sim.step({ ...none, jumpPressed: true, jumpHeld: true });
    sim.run(none, 12);
    sim.step({ ...none, jumpPressed: true, jumpHeld: true });
    expect(sim.s.jetpackActive).toBe(true);
  });

  it('A8: Treibstoff lädt am Boden nach regenDelay wieder auf, nicht in der Luft', () => {
    const sim = new Sim(); settle(sim);
    sim.s.fuel = 0;
    sim.s.timeSinceJetpack = 0;
    // in der Luft: keine Regeneration
    for (let i = 0; i < 30; i++) sim.step(none, false);
    expect(sim.s.fuel).toBe(0);
    // am Boden: erst nach regenDelay
    const sim2 = new Sim(); settle(sim2);
    sim2.s.fuel = 0; sim2.s.timeSinceJetpack = 0;
    sim2.run(none, Math.floor(J.regenDelay / DT) - 1);
    expect(sim2.s.fuel).toBe(0);
    sim2.run(none, 60);
    expect(sim2.s.fuel).toBeGreaterThan(0);
    sim2.run(none, Math.ceil(J.fuelMax / J.regenPerSec / DT) + 10);
    expect(sim2.s.fuel).toBe(J.fuelMax);
  });

  it('A16: Diagonal laufen ist nicht schneller als geradeaus (normierte Eingabe)', () => {
    const d = Math.SQRT1_2;
    for (const sprint of [false, true]) {
      const a = new Sim(); settle(a); a.run({ ...fwd, sprint }, 60);
      const b = new Sim(); settle(b);
      let maxDiag = 0;
      for (let i = 0; i < 60; i++) { b.step({ ...none, dirX: d, dirZ: -d, sprint }); maxDiag = Math.max(maxDiag, b.speed); }
      expect(maxDiag).toBeLessThanOrEqual(a.speed + 1e-9);
    }
  });

  it('A16: Richtungswechsel geradeaus → diagonal überschreitet nie die Zielgeschwindigkeit', () => {
    const sim = new Sim(); settle(sim);
    sim.run(fwd, 30);
    const d = Math.SQRT1_2;
    for (let i = 0; i < 30; i++) { sim.step({ ...none, dirX: d, dirZ: -d }); expect(sim.speed).toBeLessThanOrEqual(P.walkSpeed + 1e-9); }
  });

  it('Hinweis: stepMovement normiert selbst nicht – (1,1) wäre √2× schneller (Normierung liegt in input.poll)', () => {
    const sim = new Sim(); settle(sim);
    sim.run({ ...none, dirX: 1, dirZ: -1 }, 60);
    expect(sim.speed).toBeCloseTo(P.walkSpeed * Math.SQRT2, 5);
  });

  it('Bewegung skaliert mit dt (Verschiebung = v·dt)', () => {
    const s = createMoveState();
    s.vx = 3;
    const r = stepMovement(s, { ...none, dirX: 3 / P.walkSpeed }, 1 / 30, true);
    expect(r.dx).toBeCloseTo(3 / 30, 9);
  });
  it('R2: Druck in der Luft nach Coyote Time (von Kante gelaufen) zündet das Jetpack sofort', () => {
    const sim = new Sim(); settle(sim);
    const frames = Math.ceil(P.coyoteTime / DT) + 2;
    for (let i = 0; i < frames; i++) sim.step(none, false);
    const r = sim.step({ ...none, jumpPressed: true, jumpHeld: true }, false);
    expect(r.jumped).toBe(false);
    expect(sim.s.jetpackActive).toBe(true);
  });

  it('R2: Halten nach Sprung zündet erst, wenn die in der Luft gezählte Haltezeit ≥ holdThreshold', () => {
    const sim = new Sim(); settle(sim);
    sim.step({ ...none, jumpPressed: true, jumpHeld: true });
    let frames = 0;
    while (!sim.s.jetpackActive && frames < 60) { sim.step({ ...none, jumpHeld: true }); frames++; }
    expect(sim.s.jetpackActive).toBe(true);
    // Absprung-Frame zählt mit: (frames + 1) · dt ≥ holdThreshold
    expect((frames + 1) * DT).toBeGreaterThanOrEqual(J.holdThreshold - 1e-9);
    expect(frames * DT).toBeLessThan(J.holdThreshold);
    expect(sim.s.jetLatched).toBe(true);
  });

  it('R2: Von der Kante laufen mit gehaltener Taste zündet nicht sofort (Haltezeit am Boden zählt nicht)', () => {
    const sim = new Sim(); settle(sim);
    // Taste lange am Boden gehalten (kein Sprung, z. B. nach Aussteigen) – dann Kante
    for (let i = 0; i < 60; i++) sim.step({ ...none, jumpHeld: true }, true);
    expect(sim.s.jumpHeldTime).toBe(0);
    sim.step({ ...none, jumpHeld: true }, false);
    expect(sim.s.jetpackActive).toBe(false);
    const need = Math.ceil(J.holdThreshold / DT - 1e-9);
    for (let i = 1; i < need - 1; i++) { sim.step({ ...none, jumpHeld: true }, false); expect(sim.s.jetpackActive).toBe(false); }
    for (let i = 0; i < 3; i++) sim.step({ ...none, jumpHeld: true }, false);
    expect(sim.s.jetpackActive).toBe(true);
  });

  it('R2: Loslassen löst die Einrastung; Landen ebenfalls', () => {
    const sim = new Sim(); settle(sim);
    sim.step({ ...none, jumpPressed: true, jumpHeld: true });
    sim.run({ ...none, jumpHeld: true }, 20);
    expect(sim.s.jetLatched).toBe(true);
    sim.step(none, false);
    expect(sim.s.jetLatched).toBe(false);
    expect(sim.s.jetpackActive).toBe(false);
    // erneut halten (ohne Druck) → erst nach holdThreshold wieder
    sim.step({ ...none, jumpHeld: true }, false);
    expect(sim.s.jetpackActive).toBe(false);
    sim.s.jetLatched = true;
    sim.step({ ...none, jumpHeld: true }, true);
    expect(sim.s.jetLatched).toBe(false);
    expect(sim.s.jetpackActive).toBe(false);
  });

  it('R12: Am Boden kleine Abwärtsgeschwindigkeit (groundStick), beim Sprung nicht', () => {
    const sim = new Sim(); settle(sim);
    expect(sim.s.vy).toBeCloseTo(-P.groundStick, 9);
    sim.run(fwd, 10);
    expect(sim.s.vy).toBeCloseTo(-P.groundStick, 9);
    sim.step({ ...fwd, jumpPressed: true, jumpHeld: true });
    expect(sim.s.vy).toBeGreaterThan(0);
  });

  it('R11: resetMoveState – Jetpack aus, keine Geschwindigkeit, Treibstoff voll', () => {
    const sim = new Sim(); settle(sim);
    sim.step({ ...none, jumpPressed: true, jumpHeld: true });
    sim.run({ ...fwd, jumpHeld: true }, 40);
    expect(sim.s.jetpackActive).toBe(true);
    const ref = sim.s;
    resetMoveState(sim.s);
    expect(sim.s).toBe(ref);
    expect(sim.s).toEqual(createMoveState());
    expect(sim.s.jetpackActive).toBe(false);
    expect(sim.s.fuel).toBe(J.fuelMax);
  });
});
