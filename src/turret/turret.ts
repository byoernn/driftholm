import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import { artHooks } from '../art/hooks';
import { aimTurret, createTurretState, dirFromAngles, fireTurret, rotateTurret, turretExitPoint, turretReach, type FireOptions, type TurretState } from './turretLogic';

/** Geschützturm: Steintrommel auf der Sockelscheibe, drehbarer Kopf aus Holz und Messing, Doppellauf. */
export class Turret {
  readonly group = new THREE.Group();
  readonly state: TurretState;
  private yawNode = new THREE.Group();
  private pitchNode = new THREE.Group();
  private barrels: THREE.Mesh[] = [];
  private barrelIdx = 0;
  private recoil = [0, 0];
  readonly pivot = new THREE.Vector3();
  /** Teile je Baustufe (Spezifikation 8.1: Gerüst wächst in 4 Stufen) */
  private stageParts: THREE.Object3D[][] = [[], [], [], []];

  /** position = Sockel-Unterkante; die Steintrommel steht auf der Sockelscheibe (socketHeight). */
  constructor(position: THREE.Vector3, facingYaw: number, glut = false) {
    this.state = createTurretState(facingYaw);
    const m = turretMats(glut);
    const top = TUNING.build.socketHeight;
    const base = new THREE.Mesh(geos().base, m.stone);
    base.position.y = top + (1.1 - top) / 2;
    const ring = new THREE.Mesh(geos().ring, m.brass);
    ring.rotation.x = Math.PI / 2; ring.position.y = 1.12;
    const accent = new THREE.Mesh(geos().accent, m.accent);
    accent.rotation.x = Math.PI / 2; accent.position.y = 0.75;
    this.group.add(base, ring, accent);
    this.stageParts[0].push(base, ring, accent);

    this.yawNode.position.y = 1.2;
    const housing = new THREE.Mesh(geos().housing, m.wood);
    housing.position.y = 0.35;
    const seat = new THREE.Mesh(geos().seat, m.woodDark);
    seat.position.set(0, 0.75, 0.55);
    const shield = new THREE.Mesh(geos().shield, m.shield);
    shield.position.y = 0.95;
    this.yawNode.add(housing, seat, shield);
    this.stageParts[1].push(housing, seat);
    this.stageParts[2].push(shield);

    this.pitchNode.position.y = 1.0;
    const breech = new THREE.Mesh(geos().breech, m.breech);
    this.pitchNode.add(breech);
    this.stageParts[2].push(breech);
    for (const x of [-0.22, 0.22]) {
      const b = new THREE.Mesh(geos().barrel, m.barrel);
      b.rotation.x = Math.PI / 2;
      b.position.set(x, 0.05, -1.1);
      const tip = new THREE.Mesh(geos().tip, m.brass);
      tip.position.set(0, 0.9, 0); tip.rotation.x = Math.PI / 2;
      b.add(tip);
      this.barrels.push(b);
      this.pitchNode.add(b);
      this.stageParts[3].push(b);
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

  /** Ausrichtung in Echtzeit (nicht mit dem Zeitfaktor skaliert), in Schritten ≤ 1/60 s. */
  rotate(realDt: number) {
    let rest = realDt;
    const h = TUNING.physics.fixedStep;
    while (rest > 1e-9) { const d = Math.min(h, rest); rotateTurret(this.state, d); rest -= d; }
  }

  /** Feuern/Hitze im Simulationsschritt. Liefert Mündungsposition + Richtung (wiederverwendet!), wenn geschossen wurde. */
  step(dt: number, wantFire: boolean, opts: FireOptions = {}): { origin: THREE.Vector3; dir: THREE.Vector3 } | null {
    const fired = fireTurret(this.state, dt, wantFire, opts);
    for (let i = 0; i < this.recoil.length; i++) this.recoil[i] = Math.max(0, this.recoil[i] - dt * TUNING.turret.recoilReturn);
    if (!fired) return null;
    const b = this.barrels[this.barrelIdx];
    this.recoil[this.barrelIdx] = 1;
    this.barrelIdx = (this.barrelIdx + 1) % this.barrels.length;
    this.sync();
    this.shot.origin.set(0, 0, -0.95).applyMatrix4(b.matrixWorld);
    const [x, y, z] = dirFromAngles(this.state.yaw, this.state.pitch);
    this.shot.dir.set(x, y, z);
    return this.shot;
  }
  private shot = { origin: new THREE.Vector3(), dir: new THREE.Vector3() };

  /** Baustufen sichtbar machen: count = Anzahl sichtbarer Stufen (0..4). */
  setStages(count: number) {
    this.stageParts.forEach((parts, k) => { for (const p of parts) p.visible = k < count; });
  }

  /** Teile einer Stufe (für Überschwingen beim Erscheinen). */
  stage(k: number): readonly THREE.Object3D[] { return this.stageParts[k]; }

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

// Geteilte Geometrien/Materialien aller Türme (Smartphone: keine Duplikate je Instanz)
let turretGeos: ReturnType<typeof makeGeos> | null = null;
function makeGeos() {
  return {
    base: new THREE.CylinderGeometry(1.2, 1.38, 1.1 - TUNING.build.socketHeight, 8),
    ring: new THREE.TorusGeometry(1.05, 0.12, 6, 16),
    accent: new THREE.TorusGeometry(1.31, 0.05, 4, 20),
    housing: new THREE.CylinderGeometry(0.85, 0.95, 0.7, 10),
    seat: new THREE.BoxGeometry(0.6, 0.15, 0.6),
    shield: new THREE.CylinderGeometry(0.95, 0.95, 0.9, 10, 1, true, -0.9, 1.8),
    breech: new THREE.BoxGeometry(0.8, 0.45, 0.8),
    barrel: new THREE.CylinderGeometry(0.09, 0.12, 1.8, 8),
    tip: new THREE.TorusGeometry(0.11, 0.04, 6, 10),
  };
}
/** M8 ?art=neu: neue Teile über artHooks (gleiche Knoten und Drehpunkte) */
const geos = () => (turretGeos ??= (artHooks.turretGeos?.() as ReturnType<typeof makeGeos> | undefined) ?? makeGeos());

const matCache = new Map<boolean, ReturnType<typeof makeMats>>();
function makeMats(glut: boolean) {
  const flat = (c: string, metal = 0) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: metal ? 0.45 : 0.9, metalness: metal });
  const shield = flat('#b08d4a', 0.6);
  shield.side = THREE.DoubleSide;
  return {
    stone: flat('#a8988a'), brass: flat('#c9a24a', 0.7), wood: flat('#7b5434'), woodDark: flat('#5a3a24'),
    shield, breech: flat('#6a4a30'), barrel: flat('#8f8a80', 0.8),
    accent: glut
      ? new THREE.MeshStandardMaterial({ color: '#ff8a3c', emissive: '#ff5a1c', emissiveIntensity: 0.9, flatShading: true })
      : new THREE.MeshStandardMaterial({ color: '#7fc3f0', emissive: '#3f8fd0', emissiveIntensity: 0.5, flatShading: true }),
  };
}
function turretMats(glut: boolean): ReturnType<typeof makeMats> {
  if (artHooks.turretMats) return artHooks.turretMats(glut) as ReturnType<typeof makeMats>;
  let m = matCache.get(glut);
  if (!m) { m = makeMats(glut); matCache.set(glut, m); }
  return m;
}
