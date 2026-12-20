import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import { aimTurret, createTurretState, dirFromAngles, stepTurret, turretExitPoint, turretReach, type TurretState } from './turretLogic';

/** Geschützturm: Steinsockel, drehbarer Kopf aus Holz und Messing, Doppellauf. */
export class Turret {
  readonly group = new THREE.Group();
  readonly state: TurretState;
  private yawNode = new THREE.Group();
  private pitchNode = new THREE.Group();
  private barrels: THREE.Mesh[] = [];
  private barrelIdx = 0;
  private recoil = [0, 0];
  readonly pivot = new THREE.Vector3();

  constructor(position: THREE.Vector3, facingYaw: number) {
    this.state = createTurretState(facingYaw);
    const flat = (c: string, metal = 0) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: metal ? 0.45 : 0.9, metalness: metal });
    const stone = flat('#a8988a');
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.55, 1.1, 8), stone);
    base.position.y = 0.55;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.12, 6, 16), flat('#c9a24a', 0.7));
    ring.rotation.x = Math.PI / 2; ring.position.y = 1.12;
    this.group.add(base, ring);

    this.yawNode.position.y = 1.2;
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.7, 10), flat('#7b5434'));
    housing.position.y = 0.35;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.15, 0.6), flat('#5a3a24'));
    seat.position.set(0, 0.75, 0.55);
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.9, 10, 1, true, -0.9, 1.8), flat('#b08d4a', 0.6));
    shield.material.side = THREE.DoubleSide;
    shield.position.y = 0.95;
    this.yawNode.add(housing, seat, shield);

    this.pitchNode.position.y = 1.0;
    const breech = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.45, 0.8), flat('#6a4a30'));
    this.pitchNode.add(breech);
    for (const x of [-0.22, 0.22]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 1.8, 8), flat('#8f8a80', 0.8));
      b.rotation.x = Math.PI / 2;
      b.position.set(x, 0.05, -1.1);
      const tip = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.04, 6, 10), flat('#c9a24a', 0.7));
      tip.position.set(0, 0.9, 0); tip.rotation.x = Math.PI / 2;
      b.add(tip);
      this.barrels.push(b);
      this.pitchNode.add(b);
    }
    this.yawNode.add(this.pitchNode);
    this.group.add(this.yawNode);
    this.group.position.copy(position);
    this.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.sync();
  }

  /** Weltposition des Drehpunkts (für Kamera). */
  getPivot(out = this.pivot) {
    out.copy(this.group.position);
    out.y += TUNING.turret.pivotHeight;
    return out;
  }

  aim(dYaw: number, dPitch: number) { aimTurret(this.state, dYaw, dPitch); }

  /** Liefert Mündungsposition + Richtung, wenn geschossen wurde. */
  step(dt: number, wantFire: boolean): { origin: THREE.Vector3; dir: THREE.Vector3 } | null {
    const fired = stepTurret(this.state, dt, wantFire);
    for (let i = 0; i < this.recoil.length; i++) this.recoil[i] = Math.max(0, this.recoil[i] - dt * TUNING.turret.recoilReturn);
    if (!fired) return null;
    const b = this.barrels[this.barrelIdx];
    this.recoil[this.barrelIdx] = 1;
    this.barrelIdx = (this.barrelIdx + 1) % this.barrels.length;
    this.sync();
    const origin = new THREE.Vector3(0, 0, -0.95).applyMatrix4(b.matrixWorld);
    const [x, y, z] = dirFromAngles(this.state.yaw, this.state.pitch);
    return { origin, dir: new THREE.Vector3(x, y, z) };
  }

  sync() {
    this.yawNode.rotation.y = this.state.yaw;
    this.pitchNode.rotation.x = this.state.pitch;
    this.barrels.forEach((b, i) => { b.position.z = -1.1 + this.recoil[i] * TUNING.turret.recoilDistance; });
    this.group.updateMatrixWorld(true);
  }

  /** Wo der Spieler beim Aussteigen landet (Kapselmitte hinter dem Turm, über dem Gelände). */
  exitPoint(heightAt: (x: number, z: number) => number) {
    return turretExitPoint(this.group.position.x, this.group.position.z, this.state.yaw, heightAt);
  }

  /** Abstand der Füße zum Sockelrand, wenn in Reichweite, sonst -1. */
  reach(feet: THREE.Vector3) {
    const p = this.group.position;
    return turretReach(feet.x, feet.y, feet.z, p.x, p.y, p.z);
  }

  get heatRatio() { return this.state.heat; }
  get isOverheated() { return this.state.overheated; }
}
