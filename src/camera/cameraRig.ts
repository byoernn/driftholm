import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import { clamp, damp, DEG, easeInOutCubic } from '../core/math';

export interface CamPose { pos: THREE.Vector3; quat: THREE.Quaternion; fov: number }

/**
 * Kamera mit weichen Modus-Übergängen: Beim Wechsel wird die aktuelle Pose eingefroren
 * und über `transitionTime` mit Ease-in-out zur neuen Zielpose überblendet.
 */
export class CameraRig {
  yaw = 0;
  pitch = -0.15;
  private from: CamPose | null = null;
  private t = 1;
  private shake = 0;
  private kick = 0;
  private smoothPos = new THREE.Vector3();
  private hasSmooth = false;
  private tmpM = new THREE.Matrix4();

  constructor(readonly camera: THREE.PerspectiveCamera) {}

  look(dx: number, dy: number) {
    const C = TUNING.camera;
    this.yaw -= dx;
    this.pitch = clamp(this.pitch - dy, C.minPitchDeg * DEG, C.maxPitchDeg * DEG);
  }

  startTransition() {
    this.from = { pos: this.camera.position.clone(), quat: this.camera.quaternion.clone(), fov: this.camera.fov };
    this.t = 0;
    this.hasSmooth = false;
  }

  get transitioning() { return this.t < 1; }

  addShake(amount: number) { this.shake = Math.min(1, this.shake + amount); }
  addKick(rad: number) { this.kick += rad; }

  /** Third-Person-Pose hinter der Schulter; `blocked` kürzt den Abstand bei Hindernissen. */
  footPose(target: THREE.Vector3, castDistance: (origin: THREE.Vector3, dir: THREE.Vector3, max: number) => number, dt: number): CamPose {
    const C = TUNING.camera;
    const pivot = target.clone().add(new THREE.Vector3(0, C.height, 0));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    pivot.addScaledVector(right, C.shoulder);
    const back = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), -Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    const dist = Math.min(C.distance, castDistance(pivot, back, C.distance + 0.3) - 0.3);
    const want = pivot.clone().addScaledVector(back, Math.max(0.6, dist));
    if (!this.hasSmooth) { this.smoothPos.copy(want); this.hasSmooth = true; }
    else this.smoothPos.lerp(want, damp(C.followSharpness, dt));
    // Kollisionsverkürzung sofort übernehmen, damit die Kamera nie in Felsen hängt
    if (pivot.distanceTo(this.smoothPos) > pivot.distanceTo(want) + 0.05) this.smoothPos.copy(want);
    const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    return { pos: this.smoothPos.clone(), quat, fov: C.fovFoot };
  }

  /** Pose hinter/über einem Geschützkopf, Blick entlang der Zielrichtung. */
  turretPose(pivot: THREE.Vector3, aimYaw: number, aimPitch: number, zoom: boolean): CamPose {
    const C = TUNING.camera;
    const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(aimPitch, aimYaw, 0, 'YXZ'));
    const offset = new THREE.Vector3(0, zoom ? 1.2 : 2.0, zoom ? 2.6 : 6.0).applyQuaternion(quat);
    this.hasSmooth = false;
    return { pos: pivot.clone().add(offset), quat, fov: zoom ? C.fovTurretZoom : C.fovTurret };
  }

  apply(target: CamPose, dt: number) {
    const cam = this.camera;
    if (this.t < 1 && this.from) {
      this.t = Math.min(1, this.t + dt / TUNING.camera.transitionTime);
      const e = easeInOutCubic(this.t);
      cam.position.lerpVectors(this.from.pos, target.pos, e);
      cam.quaternion.slerpQuaternions(this.from.quat, target.quat, e);
      cam.fov = this.from.fov + (target.fov - this.from.fov) * e;
    } else {
      cam.position.copy(target.pos);
      cam.quaternion.copy(target.quat);
      cam.fov += (target.fov - cam.fov) * damp(10, dt);
    }
    // Rückstoß-Kick und Screen Shake (abklingend)
    this.kick *= Math.exp(-dt * 14);
    this.shake *= Math.exp(-dt * 6);
    const s = this.shake * this.shake;
    if (this.kick > 1e-4 || s > 1e-4) {
      this.tmpM.makeRotationFromEuler(new THREE.Euler(this.kick + (Math.random() - 0.5) * s * 0.03, (Math.random() - 0.5) * s * 0.03, 0));
      cam.quaternion.multiply(new THREE.Quaternion().setFromRotationMatrix(this.tmpM));
    }
    cam.updateProjectionMatrix();
  }
}
