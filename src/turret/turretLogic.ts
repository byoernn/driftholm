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
  /**
   * Automatik (M3 5.1): Vorsteuerung = Winkelrate des Zielpunkts (rad/s), aus zwei aufeinanderfolgenden Schritten desselben Ziels
   * geschätzt (autoTrack). Bemannt immer 0 – rotateTurret nutzt sie nur mit feedForward = true.
   */
  ffYaw: number; ffPitch: number;
  trackId: number; prevAimYaw: number; prevAimPitch: number;
}

export function createTurretState(yaw = 0): TurretState {
  return {
    yaw, pitch: 0.1, aimYaw: yaw, aimPitch: 0.1, yawVel: 0, pitchVel: 0,
    heat: 0, overheated: false, cooldown: 0, timeSinceShot: Infinity,
    ffYaw: 0, ffPitch: 0, trackId: -1, prevAimYaw: 0, prevAimPitch: 0,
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
export function rotateTurret(s: TurretState, dt: number, feedForward = false) {
  const T = TUNING.turret;
  const maxYaw = T.maxYawSpeedDeg * DEG, maxPitch = T.maxPitchSpeedDeg * DEG;
  const minP = T.minPitchDeg * DEG, maxP = T.maxPitchDeg * DEG;
  const k = damp(1 / T.inertia, dt);
  // gewünschte Drehrate: proportional zum (ungewrappten) Fehler, gedeckelt; erste Ordnung Trägheit
  const dy = s.aimYaw - s.yaw;
  const dp = s.aimPitch - s.pitch;
  const ffY = feedForward ? s.ffYaw : 0, ffP = feedForward ? s.ffPitch : 0;
  const wantYawVel = clamp(dy * T.aimGain + ffY, -maxYaw, maxYaw);
  const wantPitchVel = clamp(dp * T.aimGain + ffP, -maxPitch, maxPitch);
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

// ---------- M3: Automatikbetrieb (Spezifikation M3 5.1) ----------

/** Yaw/Pitch (Konvention wie dirFromAngles) für eine Richtung. */
export function anglesFromDir(dx: number, dy: number, dz: number): { yaw: number; pitch: number } {
  return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
}

/** Automatik setzt das Ziel des Turms: kürzester Weg vom aktuellen (ungewrappten) Yaw, Neigung im Turmbereich. */
export function setAimAngles(s: TurretState, yaw: number, pitch: number) {
  const T = TUNING.turret;
  let d = (yaw - s.yaw) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  s.aimYaw = s.yaw + d;
  s.aimPitch = clamp(pitch, T.minPitchDeg * DEG, T.maxPitchDeg * DEG);
}

/**
 * Automatik: Zielwinkel setzen (wie setAimAngles) und die Winkelrate des Zielpunkts als Vorsteuerung schätzen. Ein Turm ohne
 * Vorsteuerung läuft einem Schwärmer, der ihn in 18 m umkreist (≈ 50°/s), um ω/aimGain ≈ 8° hinterher und käme nie unter die
 * Feuerfreigabe – er könnte sich nicht selbst verteidigen. id = Gegner-ID (−1 = kein Ziel: Vorsteuerung aus); bei Zielwechsel
 * beginnt die Schätzung neu (kein Sprung).
 */
export function autoTrack(s: TurretState, h: number, id: number, yaw = 0, pitch = 0) {
  if (id < 0) { s.trackId = -1; s.ffYaw = 0; s.ffPitch = 0; return; }
  setAimAngles(s, yaw, pitch);
  const T = TUNING.turret, k = TUNING.combat.autoTurret.feedForward;
  const maxYaw = T.maxYawSpeedDeg * DEG, maxPitch = T.maxPitchSpeedDeg * DEG;
  s.ffYaw = 0; s.ffPitch = 0;
  if (s.trackId === id && h > 0) {
    let dy = (s.aimYaw - s.prevAimYaw) % (Math.PI * 2);
    if (dy > Math.PI) dy -= Math.PI * 2;
    if (dy < -Math.PI) dy += Math.PI * 2;
    const ry = dy / h, rp = (s.aimPitch - s.prevAimPitch) / h;
    // unplausibler Sprung (veralteter Vorwert, z. B. nach bemanntem Betrieb): diesen Schritt ohne Vorsteuerung
    if (Math.abs(ry) <= 2 * maxYaw && Math.abs(rp) <= 2 * maxPitch) {
      s.ffYaw = clamp(ry * k, -maxYaw, maxYaw);
      s.ffPitch = clamp(rp * k, -maxPitch, maxPitch);
    }
  }
  s.trackId = id; s.prevAimYaw = s.aimYaw; s.prevAimPitch = s.aimPitch;
}

/** Winkel (rad) zwischen der aktuellen Rohrrichtung und der Richtung (dx, dy, dz). */
export function aimError(s: TurretState, dx: number, dy: number, dz: number): number {
  const [x, y, z] = dirFromAngles(s.yaw, s.pitch);
  const d = Math.hypot(dx, dy, dz) || 1;
  return Math.acos(clamp((x * dx + y * dy + z * dz) / d, -1, 1));
}

export interface AutoCandidate { alive: boolean; id: number; type: 'swarmer' | 'bomber' | 'carrier' | 'soarer' | 'clamp' | 'forge'; x: number; y: number; z: number }

/**
 * Zielwahl der Automatik: Gegner in Reichweite (Drehpunkt → Gegner), Neigung im Turmbereich; Vorrang für Bomber, sobald einer
 * ≤ bomberPriorityRange (horizontal) vom Herzstein (hx, hz) ist; sonst der nächste. Höchstens ein Sichtstrahl (los) je Wahl.
 * Gibt die Gegner-ID oder −1 zurück.
 */
export function autoTarget(px: number, py: number, pz: number, list: readonly AutoCandidate[], hx: number, hz: number, los: (x: number, y: number, z: number) => boolean): number {
  const A = TUNING.combat.autoTurret, T = TUNING.turret;
  const minP = T.minPitchDeg * DEG, maxP = T.maxPitchDeg * DEG;
  let best: AutoCandidate | null = null, bestD = Infinity, bestPrio = false;
  for (const e of list) {
    if (!e.alive) continue;
    const dx = e.x - px, dy = e.y - py, dz = e.z - pz;
    const d = Math.hypot(dx, dy, dz);
    if (d > A.range) continue;
    const p = Math.atan2(dy, Math.hypot(dx, dz));
    if (p < minP || p > maxP) continue;
    const prio = e.type === 'bomber' && Math.hypot(e.x - hx, e.z - hz) <= A.bomberPriorityRange;
    if ((prio && !bestPrio) || (prio === bestPrio && d < bestD)) { best = e; bestD = d; bestPrio = prio; }
  }
  if (!best) return -1;
  return los(best.x, best.y, best.z) ? best.id : -1;
}

/**
 * M3.1 Nachbesserung (Vorwarnung): geschätzte Zeit (s), bis der erste lebende Gegner die Reichweite der Automatik erreicht –
 * Abstand jenseits der Reichweite durch Geschwindigkeit (mindestens warnMinApproachSpeed). Infinity = kein Gegner.
 */
export function approachTime(px: number, py: number, pz: number, list: readonly (AutoCandidate & { vx: number; vy: number; vz: number })[]): number {
  const R = TUNING.combat.autoTurret.range, vMin = TUNING.energy.priority.warnMinApproachSpeed;
  let best = Infinity;
  for (const e of list) {
    if (!e.alive) continue;
    const d = Math.hypot(e.x - px, e.y - py, e.z - pz) - R;
    const t = d <= 0 ? 0 : d / Math.max(vMin, Math.hypot(e.vx, e.vy, e.vz));
    if (t < best) best = t;
  }
  return best;
}

/** Richtung (normiert, wird überschrieben) gleichverteilt im Kegel maxDeg streuen; rnd liefert [0, 1). */
export function spreadDir(dir: { x: number; y: number; z: number }, maxDeg: number, rnd: () => number) {
  const cosMax = Math.cos(maxDeg * DEG);
  const ct = 1 - rnd() * (1 - cosMax), st = Math.sqrt(Math.max(0, 1 - ct * ct));
  const ph = rnd() * Math.PI * 2;
  // orthonormale Basis um dir
  const ax = Math.abs(dir.y) < 0.9 ? 0 : 1, ay = Math.abs(dir.y) < 0.9 ? 1 : 0;
  let ux = ay * dir.z - 0 * dir.y, uy = 0 * dir.x - ax * dir.z, uz = ax * dir.y - ay * dir.x;
  const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
  const vx = dir.y * uz - dir.z * uy, vy = dir.z * ux - dir.x * uz, vz = dir.x * uy - dir.y * ux;
  const c = Math.cos(ph) * st, s = Math.sin(ph) * st;
  dir.x = dir.x * ct + ux * c + vx * s;
  dir.y = dir.y * ct + uy * c + vy * s;
  dir.z = dir.z * ct + uz * c + vz * s;
}
