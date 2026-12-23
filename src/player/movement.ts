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
  /** Jetpack eingerastet: bleibt aktiv, solange Sprung gehalten wird und Treibstoff da ist */
  jetLatched: boolean;
  jumpedThisAirtime: boolean;
  /** M7 4.2: in diesem Schritt wirkende Böen-Beschleunigung (m/s², Betrag; am Boden 0) */
  gustAccel: number;
  /** M9 4.2: in diesem Schritt wirkende Thermik (Ziel-Steigrate m/s × Anteil; am Boden 0) */
  lift: number;
}

export interface MoveInput {
  /** gewünschte Richtung in Weltkoordinaten (Länge 0..1) */
  dirX: number; dirZ: number;
  sprint: boolean;
  jumpPressed: boolean;
  jumpHeld: boolean;
  /** M7 4.2: Böen-Beschleunigung (m/s², Welt xz) – wirkt nur in der Luft; fehlt = 0 */
  gustX?: number; gustZ?: number;
  /**
   * M9 4.2: Thermik-Anteil 0..1 an der Figur (Kern 1, Rand 0, oben auslaufend) – nur in der Luft. Ohne Jetpack nähert sich die
   * senkrechte Geschwindigkeit thermal.figure.lift (τ), mit dem Anteil zwischen Schwerkraft und Aufwind gemischt; mit Jetpack Ziel
   * maxRiseSpeed + lift und Verbrauch × (1 − (1 − jetBurnMul) · Anteil). Fehlt/0 = keine Wirkung (bitgleich).
   */
  liftFrac?: number;
  /** Stufenfaktor der Glut (1 / 1,1 / 1,2) */
  liftMul?: number;
}

export function createMoveState(): MoveState {
  return {
    vx: 0, vy: 0, vz: 0, grounded: false, timeSinceGrounded: 0,
    jumpBufferTimer: 0, jumpHeldTime: 0, fuel: TUNING.jetpack.fuelMax,
    timeSinceJetpack: 99, jetpackActive: false, jetLatched: false, jumpedThisAirtime: false, gustAccel: 0, lift: 0,
  };
}

/** Setzt den Zustand vollständig zurück (Tod/Respawn): keine Geschwindigkeit, Jetpack aus, Treibstoff voll. */
export function resetMoveState(s: MoveState): MoveState {
  return Object.assign(s, createMoveState());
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
  // M7 4.2: Böe schiebt die Figur nur in der Luft (Sprung, Jetpack) – die Luftkontrolle steuert dagegen; am Boden keine Wirkung
  const gx = inp.gustX ?? 0, gz = inp.gustZ ?? 0;
  if (!grounded && (gx !== 0 || gz !== 0)) { s.vx += gx * dt; s.vz += gz * dt; s.gustAccel = Math.hypot(gx, gz); }
  else s.gustAccel = 0;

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

  // Jetpack: eingerastet durch (a) Druck in der Luft nach Coyote Time oder
  // (b) in der Luft gezählte Haltezeit ≥ holdThreshold. Loslassen oder Landen löst.
  const inAir = !grounded || jumped;
  s.jumpHeldTime = inp.jumpHeld && inAir ? s.jumpHeldTime + dt : 0;
  if (!inp.jumpHeld || !inAir) s.jetLatched = false;
  else if (!jumped && (
    (inp.jumpPressed && s.timeSinceGrounded > P.coyoteTime) ||
    s.jumpHeldTime >= J.holdThreshold)) s.jetLatched = true;
  s.jetpackActive = s.jetLatched && inp.jumpHeld && s.fuel > 0;
  // M9 4.2: Thermik nur in der Luft (Sprung zählt als Luft)
  const lf = inAir && inp.liftFrac ? inp.liftFrac : 0;
  const TF = TUNING.ember.thermal.figure;
  const liftV = lf > 0 ? TF.lift * (inp.liftMul ?? 1) : 0;
  s.lift = lf * liftV;

  if (s.jetpackActive) {
    s.fuel = Math.max(0, s.fuel - (lf > 0 ? J.burnPerSec * (1 - (1 - TF.jetBurnMul) * lf) : J.burnPerSec) * dt);
    s.timeSinceJetpack = 0;
    // sanfter Schub: gegen Schwerkraft + Auftrieb, gedeckelt (im Aufwind höher: maxRiseSpeed + lift)
    s.vy = approach(s.vy, lf > 0 ? J.maxRiseSpeed + lf * liftV : J.maxRiseSpeed, (J.thrust) * dt);
  } else if (lf > 0 && !grounded) {
    s.timeSinceJetpack += dt;
    // Schwerkraft mit dem Anteil ausgeblendet, Annäherung an die Steigrate mit dem Anteil eingeblendet (Kern: genau lift, τ)
    s.vy += g * dt * (1 - lf) + (liftV - s.vy) * (1 - Math.exp(-dt / TF.tau)) * lf;
  } else {
    s.timeSinceJetpack += dt;
    if (!grounded) s.vy += g * dt;
    // am Boden leicht hineindrücken, damit der Controller Bodenkontakt und Rutschen erkennt
    else if (!jumped && s.vy <= 0) s.vy = -P.groundStick;
    if (grounded && s.timeSinceJetpack >= J.regenDelay) {
      s.fuel = Math.min(J.fuelMax, s.fuel + J.regenPerSec * dt);
    }
  }

  return { dx: s.vx * dt, dy: s.vy * dt, dz: s.vz * dt, jumped };
}
