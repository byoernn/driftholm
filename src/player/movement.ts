import { TUNING } from '../config/tuning';
import { approach, jumpVelocity } from '../core/math';

/** Rein logischer Bewegungszustand der Spielfigur (ohne Physik-Engine) – unit-testbar. */
export interface MoveState {
  vx: number; vy: number; vz: number;
  grounded: boolean;
  timeSinceGrounded: number;
  jumpBufferTimer: number;
  jumpHeldTime: number;
  fuel: number;
  timeSinceJetpack: number;
  jetpackActive: boolean;
  jumpedThisAirtime: boolean;
}

export interface MoveInput {
  /** gewünschte Richtung in Weltkoordinaten (Länge 0..1) */
  dirX: number; dirZ: number;
  sprint: boolean;
  jumpPressed: boolean;
  jumpHeld: boolean;
}

export function createMoveState(): MoveState {
  return {
    vx: 0, vy: 0, vz: 0, grounded: false, timeSinceGrounded: 0,
    jumpBufferTimer: 0, jumpHeldTime: 0, fuel: TUNING.jetpack.fuelMax,
    timeSinceJetpack: 99, jetpackActive: false, jumpedThisAirtime: false,
  };
}

/**
 * Berechnet die neue Geschwindigkeit. `grounded` kommt aus dem letzten Physikschritt.
 * Gibt die gewünschte Verschiebung für diesen Schritt zurück.
 */
export function stepMovement(s: MoveState, inp: MoveInput, dt: number, grounded: boolean): { dx: number; dy: number; dz: number; jumped: boolean } {
  const P = TUNING.player, J = TUNING.jetpack, g = TUNING.physics.gravity;

  // Bodenstatus
  if (grounded) {
    s.timeSinceGrounded = 0;
    s.jumpedThisAirtime = false;
    if (s.vy < 0) s.vy = 0;
  } else {
    s.timeSinceGrounded += dt;
  }
  s.grounded = grounded;

  // Horizontal: Beschleunigen/Bremsen mit getrennten Zeiten
  const maxSpeed = inp.sprint ? P.sprintSpeed : P.walkSpeed;
  const tx = inp.dirX * maxSpeed, tz = inp.dirZ * maxSpeed;
  const hasInput = inp.dirX !== 0 || inp.dirZ !== 0;
  const control = grounded ? 1 : P.airControl;
  const rate = (hasInput ? P.sprintSpeed / P.accelTime : P.sprintSpeed / P.decelTime) * control;
  // Vektoriell annähern, damit Diagonalen nicht schneller werden
  const ddx = tx - s.vx, ddz = tz - s.vz;
  const dlen = Math.hypot(ddx, ddz);
  const step = rate * dt;
  if (dlen <= step || dlen === 0) { s.vx = tx; s.vz = tz; }
  else { s.vx += (ddx / dlen) * step; s.vz += (ddz / dlen) * step; }

  // Sprung mit Puffer und Coyote Time
  if (inp.jumpPressed) s.jumpBufferTimer = P.jumpBuffer;
  else s.jumpBufferTimer = Math.max(0, s.jumpBufferTimer - dt);

  let jumped = false;
  const canJump = !s.jumpedThisAirtime && s.timeSinceGrounded <= P.coyoteTime;
  if (s.jumpBufferTimer > 0 && canJump) {
    s.vy = jumpVelocity(P.jumpHeight, g);
    s.jumpBufferTimer = 0;
    s.jumpedThisAirtime = true;
    s.timeSinceGrounded = P.coyoteTime + 1;
    jumped = true;
  }

  // Jetpack: Sprung in der Luft halten
  s.jumpHeldTime = inp.jumpHeld ? s.jumpHeldTime + dt : 0;
  const inAir = !grounded || jumped;
  const wantsJet = inp.jumpHeld && inAir && !jumped &&
    (s.jumpHeldTime >= J.holdThreshold || (inp.jumpPressed && s.jumpedThisAirtime === true && s.timeSinceGrounded > P.coyoteTime));
  s.jetpackActive = wantsJet && s.fuel > 0;

  if (s.jetpackActive) {
    s.fuel = Math.max(0, s.fuel - J.burnPerSec * dt);
    s.timeSinceJetpack = 0;
    // sanfter Schub: gegen Schwerkraft + Auftrieb, gedeckelt
    s.vy = approach(s.vy, J.maxRiseSpeed, (J.thrust) * dt);
  } else {
    s.timeSinceJetpack += dt;
    if (!grounded) s.vy += g * dt;
    if (grounded && s.timeSinceJetpack >= J.regenDelay) {
      s.fuel = Math.min(J.fuelMax, s.fuel + J.regenPerSec * dt);
    }
  }

  return { dx: s.vx * dt, dy: s.vy * dt, dz: s.vz * dt, jumped };
}
