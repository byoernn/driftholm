import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import { clamp, damp, DEG, easeInOutCubic } from '../core/math';

export interface CamPose { pos: THREE.Vector3; quat: THREE.Quaternion; fov: number }

/**
 * M10: vertikales FOV (Grad) für ein Seitenverhältnis. Querformat: Basis unverändert. Hochformat (aspect < 1): so groß, dass das
 * waagrechte Sichtfeld mindestens minHFovDeg erreicht, höchstens maxVFovDeg (nie unter der Basis). Rein, ohne Allokation.
 */
export function portraitFov(baseDeg: number, aspect: number): number {
  const P = TUNING.camera.portrait;
  if (!(aspect > 0) || aspect >= 1) return baseDeg;
  const need = 2 * Math.atan(Math.tan((P.minHFovDeg * DEG) / 2) / aspect) / DEG;
  return Math.max(baseDeg, Math.min(need, P.maxVFovDeg));
}
/** M10: Kameraabstand zu Fuß für ein Seitenverhältnis (Hochformat × portrait.distanceMul). */
export function footDistance(aspect: number): number {
  const C = TUNING.camera;
  return aspect > 0 && aspect < 1 ? C.distance * C.portrait.distanceMul : C.distance;
}

const newPose = (): CamPose => ({ pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: 0 });

/**
 * Kamera mit weichen Modus-Übergängen: Beim Wechsel wird die aktuelle Pose eingefroren
 * und über `transitionTime` mit Ease-in-out zur neuen Zielpose überblendet.
 * Posen und Hilfsobjekte werden wiederverwendet (keine Allokation pro Frame).
 */
export class CameraRig {
  yaw = 0;
  pitch: number = TUNING.camera.restPitch;
  private from = newPose();
  private hasFrom = false;
  private t = 1;
  private duration: number = TUNING.camera.transitionTime;
  private shake = 0;
  private kick = 0;
  private smoothPos = new THREE.Vector3();
  private hasSmooth = false;
  private pose = newPose();
  private pivot = new THREE.Vector3();
  private right = new THREE.Vector3();
  private back = new THREE.Vector3();
  private want = new THREE.Vector3();
  private euler = new THREE.Euler(0, 0, 0, 'YXZ');
  private shakeEuler = new THREE.Euler();
  private shakeQuat = new THREE.Quaternion();
  // ---- M6 Stufe 1: Einstellungen (Kamera, Bewegung reduzieren) ----
  /** Sichtfeld zu Fuß (Grad) */
  fovFoot: number = TUNING.camera.fovFoot;
  /** Faktoren: Rückstoß-Kick, Kamerarollen im Gleiter, Boost-FOV (Bewegung reduzieren) */
  kickMul = 1;
  rollMul = 1;
  boostFovMul = 1;

  constructor(readonly camera: THREE.PerspectiveCamera) {}

  look(dx: number, dy: number) {
    const C = TUNING.camera;
    this.yaw -= dx;
    this.pitch = clamp(this.pitch - dy, C.minPitchDeg * DEG, C.maxPitchDeg * DEG);
  }

  /** Weicher Übergang zur nächsten Pose (Echtzeit). duration: Standard = Moduswechsel 0,35 s; Bauansicht 0,6 s. */
  startTransition(duration: number = TUNING.camera.transitionTime) {
    this.duration = duration;
    this.from.pos.copy(this.camera.position);
    this.from.quat.copy(this.camera.quaternion);
    this.from.fov = this.camera.fov;
    this.hasFrom = true;
    this.t = 0;
    this.hasSmooth = false;
  }

  get transitioning() { return this.t < 1; }

  addShake(amount: number) { this.shake = Math.min(1, this.shake + amount); }
  addKick(rad: number) { this.kick += rad * this.kickMul; }
  /** aktuelle Wackel-Stärke 0..1 (Debug) */
  get shakeLevel() { return this.shake; }

  /** Third-Person-Pose hinter der Schulter; `castDistance` kürzt den Abstand bei Hindernissen. Die Pose wird wiederverwendet. */
  footPose(target: THREE.Vector3, castDistance: (origin: THREE.Vector3, dir: THREE.Vector3, max: number) => number, dt: number): CamPose {
    const C = TUNING.camera;
    const pivot = this.pivot.copy(target);
    pivot.y += C.height;
    this.right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    pivot.addScaledVector(this.right, C.shoulder);
    const back = this.back.set(Math.sin(this.yaw) * Math.cos(this.pitch), -Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    const aspect = this.camera.aspect, maxDist = footDistance(aspect);
    const dist = Math.min(maxDist, castDistance(pivot, back, maxDist + C.collisionPadding) - C.collisionPadding);
    const want = this.want.copy(pivot).addScaledVector(back, Math.max(C.minDistance, dist));
    if (!this.hasSmooth) { this.smoothPos.copy(want); this.hasSmooth = true; }
    else this.smoothPos.lerp(want, damp(C.followSharpness, dt));
    // Kollisionsverkürzung sofort übernehmen, damit die Kamera nie in Felsen hängt
    if (pivot.distanceTo(this.smoothPos) > pivot.distanceTo(want) + 0.05) this.smoothPos.copy(want);
    this.euler.set(this.pitch, this.yaw, 0, 'YXZ');
    this.pose.quat.setFromEuler(this.euler);
    this.pose.pos.copy(this.smoothPos);
    this.pose.fov = portraitFov(this.fovFoot, aspect);
    return this.pose;
  }

  /** Pose hinter/über einem Geschützkopf, Blick entlang der Zielrichtung. Die Pose wird wiederverwendet. */
  turretPose(pivot: THREE.Vector3, aimYaw: number, aimPitch: number, zoom: boolean): CamPose {
    const C = TUNING.camera;
    this.euler.set(aimPitch, aimYaw, 0, 'YXZ');
    this.pose.quat.setFromEuler(this.euler);
    this.want.set(0, zoom ? C.turretZoomOffsetUp : C.turretOffsetUp, zoom ? C.turretZoomOffsetBack : C.turretOffsetBack).applyQuaternion(this.pose.quat);
    this.hasSmooth = false;
    this.pose.pos.copy(pivot).add(this.want);
    this.pose.fov = zoom ? C.fovTurretZoom : C.fovTurret;
    return this.pose;
  }

  /** Draufsicht der Bauansicht: Position gegeben, Blick mit Gierwinkel yaw und Neigung pitchDeg nach unten. */
  viewPose(pos: { x: number; y: number; z: number }, yaw: number, pitchDeg: number, fov: number): CamPose {
    this.euler.set(-pitchDeg * DEG, yaw, 0, 'YXZ');
    this.pose.quat.setFromEuler(this.euler);
    this.pose.pos.set(pos.x, pos.y, pos.z);
    this.pose.fov = fov;
    this.hasSmooth = false;
    return this.pose;
  }

  private gOffset = new THREE.Vector3();
  private hasGOffset = false;
  private gLook = new THREE.Vector3();
  private gMat = new THREE.Matrix4();
  private gUp = new THREE.Vector3(0, 1, 0);
  private gRoll = new THREE.Quaternion();
  private gAxis = new THREE.Vector3(0, 0, 1);

  /**
   * Gleiter-Verfolgerkamera (M3 6.2) an einer Feder: Versatz hinter/über dem Gleiter folgt mit camSharpness (Echtzeit),
   * leichtes Nachziehen mit der Geschwindigkeit, Blick camLookAhead m voraus, rollt etwas mit der Kurvenlage. FOV +boostFovDeg im Boost.
   */
  gliderPose(pos: { x: number; y: number; z: number }, fwd: { x: number; y: number; z: number }, bank: number, vel: { x: number; y: number; z: number }, boost01: number, dt: number): CamPose {
    const G = TUNING.glider;
    const want = this.want.set(-fwd.x * G.camBack - vel.x * G.camSpeedLag, -fwd.y * G.camBack + G.camUp - vel.y * G.camSpeedLag, -fwd.z * G.camBack - vel.z * G.camSpeedLag);
    if (!this.hasGOffset) { this.gOffset.copy(want); this.hasGOffset = true; }
    else this.gOffset.lerp(want, damp(G.camSharpness, dt));
    this.pose.pos.set(pos.x, pos.y, pos.z).add(this.gOffset);
    this.gLook.set(pos.x + fwd.x * G.camLookAhead, pos.y + fwd.y * G.camLookAhead, pos.z + fwd.z * G.camLookAhead);
    this.gMat.lookAt(this.pose.pos, this.gLook, this.gUp);
    this.pose.quat.setFromRotationMatrix(this.gMat);
    this.pose.quat.multiply(this.gRoll.setFromAxisAngle(this.gAxis, -bank * G.camRoll * this.rollMul));
    this.pose.fov = portraitFov(G.fov, this.camera.aspect) + G.boostFovDeg * this.boostFovMul * clamp(boost01, 0, 1);
    this.hasSmooth = false;
    return this.pose;
  }
  /** Feder des Gleiters neu ansetzen (Besteigen). */
  resetGlider() { this.hasGOffset = false; }

  /** Übergangsfortschritt 0..1. */
  get progress() { return this.t; }

  apply(target: CamPose, dt: number) {
    const C = TUNING.camera;
    const cam = this.camera;
    if (this.t < 1 && this.hasFrom) {
      this.t = Math.min(1, this.t + dt / this.duration);
      const e = easeInOutCubic(this.t);
      cam.position.lerpVectors(this.from.pos, target.pos, e);
      cam.quaternion.slerpQuaternions(this.from.quat, target.quat, e);
      cam.fov = this.from.fov + (target.fov - this.from.fov) * e;
    } else {
      cam.position.copy(target.pos);
      cam.quaternion.copy(target.quat);
      cam.fov += (target.fov - cam.fov) * damp(C.fovSharpness, dt);
    }
    // Rückstoß-Kick und Screen Shake (abklingend)
    this.kick *= Math.exp(-dt * C.kickDecay);
    this.shake *= Math.exp(-dt * C.shakeDecay);
    const s = this.shake * this.shake;
    if (this.kick > 1e-4 || s > 1e-4) {
      this.shakeEuler.set(this.kick + (Math.random() - 0.5) * s * C.shakeAngle, (Math.random() - 0.5) * s * C.shakeAngle, 0);
      cam.quaternion.multiply(this.shakeQuat.setFromEuler(this.shakeEuler));
    }
    cam.updateProjectionMatrix();
  }
}
