import { TUNING } from '../config/tuning';
import { clamp, damp, DEG } from '../core/math';

/** Reine Turmlogik: Drehung mit Maximalrate + Trägheit, Hitze, Feuerrate. */
export interface TurretState {
  /** Yaw und aimYaw sind ungewrappt (fortlaufend) – der Turm folgt der Mausrichtung, nie "dem kürzeren Weg". */
  yaw: number; pitch: number;
  aimYaw: number; aimPitch: number;
  yawVel: number; pitchVel: number;
  heat: number; overheated: boolean;
  /** Restzeit bis zum nächsten Schuss; Überschuss wird mitgenommen, damit die Feuerrate nicht auf Physikschritte gerundet wird */
  cooldown: number;
  /** Zeit seit dem letzten Schuss (Abkühlung erst nach coolDelay) */
  timeSinceShot: number;
}

export function createTurretState(yaw = 0): TurretState {
  return {
    yaw, pitch: 0.1, aimYaw: yaw, aimPitch: 0.1, yawVel: 0, pitchVel: 0,
    heat: 0, overheated: false, cooldown: 0, timeSinceShot: Infinity,
  };
}

export function aimTurret(s: TurretState, dYaw: number, dPitch: number) {
  const T = TUNING.turret;
  s.aimYaw -= dYaw;
  s.aimPitch = clamp(s.aimPitch - dPitch, T.minPitchDeg * DEG, T.maxPitchDeg * DEG);
}

/**
 * Dreht das Geschütz Richtung Ziel (Trägheit + Maximalrate). Läuft in Echtzeit (Spezifikation 6.4:
 * Turm-Ausrichtung wird nicht mit dem Zeitfaktor skaliert).
 */
export function rotateTurret(s: TurretState, dt: number) {
  const T = TUNING.turret;
  const maxYaw = T.maxYawSpeedDeg * DEG, maxPitch = T.maxPitchSpeedDeg * DEG;
  const minP = T.minPitchDeg * DEG, maxP = T.maxPitchDeg * DEG;
  const k = damp(1 / T.inertia, dt);
  // gewünschte Drehrate: proportional zum (ungewrappten) Fehler, gedeckelt; erste Ordnung Trägheit
  const dy = s.aimYaw - s.yaw;
  const dp = s.aimPitch - s.pitch;
  const wantYawVel = clamp(dy * T.aimGain, -maxYaw, maxYaw);
  const wantPitchVel = clamp(dp * T.aimGain, -maxPitch, maxPitch);
  s.yawVel += (wantYawVel - s.yawVel) * k;
  s.pitchVel += (wantPitchVel - s.pitchVel) * k;
  s.yaw += s.yawVel * dt;
  s.pitch += s.pitchVel * dt;
  if (s.pitch < minP || s.pitch > maxP) { s.pitch = clamp(s.pitch, minP, maxP); s.pitchVel = 0; }
}

export interface FireOptions {
  /** Schussabstand × Faktor (Notbetrieb ohne Energie: 3) */
  intervalMul?: number;
  /** Hitze pro Schuss × Faktor (Glut-Turm: 0,7) */
  heatMul?: number;
}

/** Hitze, Abkühlung, Feuerrate (Simulationszeit). Gibt true zurück, wenn in diesem Schritt geschossen wird. */
export function fireTurret(s: TurretState, dt: number, wantFire: boolean, opts: FireOptions = {}): boolean {
  const T = TUNING.turret;
  // Hitze: Abkühlung erst nach coolDelay ohne Schuss
  s.timeSinceShot += dt;
  if (s.timeSinceShot >= T.coolDelay) s.heat = Math.max(0, s.heat - T.coolPerSec * dt);
  if (s.overheated && s.heat <= T.overheatRecover) s.overheated = false;
  s.cooldown -= dt;
  if (wantFire && !s.overheated && s.cooldown <= 0) {
    s.cooldown += T.fireInterval * (opts.intervalMul ?? 1);
    if (s.cooldown < 0) s.cooldown = 0;
    s.timeSinceShot = 0;
    s.heat += T.heatPerShot * (opts.heatMul ?? 1);
    if (s.heat >= 1 - 1e-9) { s.heat = 1; s.overheated = true; }
    return true;
  }
  // ohne Feuern keinen "Vorrat" an Schüssen ansammeln
  if (s.cooldown < 0) s.cooldown = 0;
  return false;
}

/** Drehen + Feuern in einem Schritt (gleiches dt). */
export function stepTurret(s: TurretState, dt: number, wantFire: boolean, opts: FireOptions = {}): boolean {
  rotateTurret(s, dt);
  return fireTurret(s, dt, wantFire, opts);
}

/** Richtungsvektor aus Yaw/Pitch (Yaw 0 = Blick nach -Z). */
export function dirFromAngles(yaw: number, pitch: number): [number, number, number] {
  const cp = Math.cos(pitch);
  return [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
}

/**
 * Abstand der Spielfigur zum Sockelrand, wenn sie den Turm besetzen darf, sonst -1.
 * Horizontal ≤ interactRange vom Sockel-Bezugsradius, vertikal (Füße ↔ Sockelfuß) ≤ interactMaxHeight.
 */
export function turretReach(feetX: number, feetY: number, feetZ: number, baseX: number, baseY: number, baseZ: number): number {
  const T = TUNING.turret;
  const d = Math.max(0, Math.hypot(feetX - baseX, feetZ - baseZ) - T.baseRadius);
  if (d > T.interactRange) return -1;
  if (Math.abs(feetY - baseY) > T.interactMaxHeight) return -1;
  return d;
}

/** Ausstiegspunkt (Kapselmitte) hinter dem Turm, auf dem Gelände plus Kapselhöhe und Luft. */
export function turretExitPoint(baseX: number, baseZ: number, yaw: number, heightAt: (x: number, z: number) => number): { x: number; y: number; z: number } {
  const T = TUNING.turret, P = TUNING.player;
  const [dx, , dz] = dirFromAngles(yaw, 0);
  const x = baseX - dx * T.exitDistance, z = baseZ - dz * T.exitDistance;
  return { x, y: heightAt(x, z) + P.halfHeight + P.radius + T.exitClearance, z };
}
