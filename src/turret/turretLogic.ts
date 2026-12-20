import { TUNING } from '../config/tuning';
import { angleDelta, clamp, damp, DEG } from '../core/math';

/** Reine Turmlogik: Drehung mit Maximalrate + Trägheit, Hitze, Feuerrate. */
export interface TurretState {
  yaw: number; pitch: number;
  aimYaw: number; aimPitch: number;
  yawVel: number; pitchVel: number;
  heat: number; overheated: boolean;
  cooldown: number;
}

export function createTurretState(yaw = 0): TurretState {
  return { yaw, pitch: 0.1, aimYaw: yaw, aimPitch: 0.1, yawVel: 0, pitchVel: 0, heat: 0, overheated: false, cooldown: 0 };
}

export function aimTurret(s: TurretState, dYaw: number, dPitch: number) {
  const T = TUNING.turret;
  s.aimYaw -= dYaw;
  s.aimPitch = clamp(s.aimPitch - dPitch, T.minPitchDeg * DEG, T.maxPitchDeg * DEG);
}

/** Dreht das Geschütz Richtung Ziel; gibt true zurück, wenn in diesem Schritt geschossen wird. */
export function stepTurret(s: TurretState, dt: number, wantFire: boolean): boolean {
  const T = TUNING.turret;
  const maxYaw = T.maxYawSpeedDeg * DEG, maxPitch = T.maxPitchSpeedDeg * DEG;
  const k = damp(1 / T.inertia, dt);
  // gewünschte Drehrate: proportional zum Fehler, gedeckelt
  const dy = angleDelta(s.yaw, s.aimYaw);
  const dp = s.aimPitch - s.pitch;
  const wantYawVel = clamp(dy * 12, -maxYaw, maxYaw);
  const wantPitchVel = clamp(dp * 12, -maxPitch, maxPitch);
  s.yawVel += (wantYawVel - s.yawVel) * k;
  s.pitchVel += (wantPitchVel - s.pitchVel) * k;
  s.yaw += s.yawVel * dt;
  s.pitch += s.pitchVel * dt;

  // Hitze
  s.heat = Math.max(0, s.heat - T.coolPerSec * dt);
  if (s.overheated && s.heat <= T.overheatRecover) s.overheated = false;
  s.cooldown = Math.max(0, s.cooldown - dt);
  if (wantFire && !s.overheated && s.cooldown <= 0) {
    s.cooldown = T.fireInterval;
    s.heat += T.heatPerShot;
    if (s.heat >= 1) { s.heat = 1; s.overheated = true; }
    return true;
  }
  return false;
}

/** Richtungsvektor aus Yaw/Pitch (Yaw 0 = Blick nach -Z). */
export function dirFromAngles(yaw: number, pitch: number): [number, number, number] {
  const cp = Math.cos(pitch);
  return [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
}
