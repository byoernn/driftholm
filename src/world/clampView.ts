import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import type { CombatSim } from '../systems/combat';
import { PartList } from './buildingModels';
import { artHooks } from '../art/hooks';

/**
 * M9 8.2/12.4: Darstellung der Krampen – fliegend (Gegner-Pool), festgekrallt (Krallungen am Dach) und fallend (gelöst). Je ein
 * InstancedMesh für Körper und Leuchtteile (Kern + Zangen-Nähte, Farbe je Instanz) und eines für die Funkenkette einer festgekrallten
 * Krampe (3 Funken je Krallung, glutorange flackernd, Dach → Sockel). Einfacher Stil: PartList; neuer Stil (`?art=neu`):
 * Bausatz aus art/clampArt.ts mit dem Gegner-Material. Keine Allokation je Bild.
 */
const LIFT = TUNING.render.ember.clampLegs.lift;
const SLATE = '#3b4a5c', SLATE_L = '#5e6f86', W = '#ffffff';

function clampGeo() {
  const p = new PartList();
  p.add(new THREE.CylinderGeometry(0.38, 0.42, 0.2, 6), SLATE_L, [0, 0.48, 0]);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6, c = Math.cos(a), s = Math.sin(a);
    p.rod([c * 0.25, 0.45, s * 0.25], [c * 0.78, 0.15, s * 0.78], 0.1, SLATE, 4);
    p.rod([c * 0.78, 0.15, s * 0.78], [c * 0.72, -0.35, s * 0.72], 0.09, SLATE, 4);
    p.rod([c * 0.72, -0.35, s * 0.72], [c * 0.4, -0.62, s * 0.4], 0.07, SLATE, 4);
    const b = a + Math.PI / 3;
    p.rod([Math.cos(b) * 0.22, -0.1, Math.sin(b) * 0.22], [Math.cos(b) * 0.6, -0.78, Math.sin(b) * 0.6], 0.05, SLATE_L, 3);
  }
  return p.merge();
}
/** Korrekturrunde 4c: Gelenkbeine einer festgekrallten Krampe (Hüfte am Kern, Knie hoch und außen, Kralle auf dem Dach bei y = −lift) */
function clampLegsGeo() {
  const L = TUNING.render.ember.clampLegs, p = new PartList();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4, c = Math.cos(a), s = Math.sin(a);
    const hip: [number, number, number] = [c * 0.3, -0.05, s * 0.3], knee: [number, number, number] = [c * L.knee * 1.3, 0.3, s * L.knee * 1.3];
    const foot: [number, number, number] = [c * L.reach, -L.lift, s * L.reach];
    p.rod(hip, knee, 0.08, SLATE, 4);
    p.add(new THREE.IcosahedronGeometry(0.09, 0), SLATE_L, knee);
    p.rod(knee, foot, 0.065, SLATE, 4);
    p.rod(foot, [c * (L.reach + 0.12), -L.lift - 0.08, s * (L.reach + 0.12)], 0.04, SLATE_L, 3);
  }
  return p.merge();
}
function clampGlowGeo() {
  const p = new PartList();
  p.add(new THREE.IcosahedronGeometry(0.34, 0), W, [0, 0, 0]);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6, c = Math.cos(a), s = Math.sin(a);
    p.rod([c * 0.82, 0.12, s * 0.82], [c * 0.77, -0.3, s * 0.77], 0.035, W, 3);
  }
  return p.merge();
}

export class ClampView {
  readonly group = new THREE.Group();
  readonly body: THREE.InstancedMesh;
  private glow: THREE.InstancedMesh;
  private sparks: THREE.InstancedMesh;
  private legs: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  /** Lead 4a: schiefergrauer Körper mit Glut-/Türkis-Kern – Flug türkis, festgekrallt zwischen Türkis und Glut flackernd */
  private readonly cGlow = new THREE.Color('#2fcfbd');
  private readonly cCold = new THREE.Color('#ff8a3c');
  private readonly cHit = new THREE.Color('#ffffff');
  private readonly cTmp = new THREE.Color();
  /** Barrierefreiheit (Blitze dämpfen): Flackern der Krallungen gedämpft */
  calmFlicker = false;
  /** Debug: gezeichnete Krampen (fliegend, festgekrallt, fallend) */
  readonly drawn = { fly: 0, attached: 0, fall: 0 };

  constructor(scene: THREE.Scene, material: THREE.Material | null) {
    const n = TUNING.combat.maxEnemies + TUNING.enemies.clamp.maxAttached + TUNING.render.ember.clampFall;
    const art = artHooks.clamp?.();
    const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, cnt: number) => {
      const im = new THREE.InstancedMesh(geo, mat, cnt);
      im.count = 0; im.frustumCulled = false;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(im);
      return im;
    };
    const std = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.5, metalness: 0.45 });
    this.body = mk(art?.body ?? clampGeo(), art && material ? material : std, n);
    this.body.castShadow = true;
    this.legs = mk(art?.legs ?? clampLegsGeo(), art && material ? material : std, TUNING.enemies.clamp.maxAttached);
    this.legs.castShadow = true;
    this.glow = mk(art?.glow ?? clampGlowGeo(), new THREE.MeshBasicMaterial({ vertexColors: true }), n);
    for (let i = 0; i < n; i++) this.glow.setColorAt(i, this.cGlow);
    const sm = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    // Runde 17 (?art=neu): Funken als kleiner Lichtstern (gekreuzte, auslaufende Bänder) statt Oktaeder
    const fxa = artHooks.fx?.();
    if (fxa) { sm.vertexColors = true; sm.side = THREE.DoubleSide; }
    this.sparks = mk(fxa ? fxa.sparkStar(0.22) : new THREE.OctahedronGeometry(0.09, 0), sm, TUNING.enemies.clamp.maxAttached * 3);
    for (let i = 0; i < this.sparks.instanceMatrix.count; i++) this.sparks.setColorAt(i, this.cCold);
    scene.add(this.group);
  }

  private place(im: THREE.InstancedMesh, i: number, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, sc = 1) {
    this.e.set(roll, -yaw, pitch, 'YZX');
    this.q.setFromEuler(this.e);
    this.m.compose(this.p.set(x, y, z), this.q, this.s.set(sc, sc, sc));
    im.setMatrixAt(i, this.m);
  }

  /** Abgleich: c = Kampf, sockets = Lage der Sockel, base(id) = Unterkante, t = Zeit (s, für Flackern/Pendeln) */
  sync(c: CombatSim, sockets: readonly { x: number; z: number }[], base: (id: number) => number, t: number) {
    const hitOn = TUNING.enemies.hitFlash - 0.08;
    let n = 0;
    for (const e of c.enemies) {
      if (!e.alive || e.type !== 'clamp') continue;
      // Flug: langsames Kreiseln um die Hochachse, leichtes Nicken mit dem Pendeln
      const spin = e.age * 1.6 + e.id;
      this.place(this.body, n, e.x, e.y, e.z, spin, Math.sin(e.weavePhase) * 0.15, e.facingPitch * 0.5);
      this.place(this.glow, n, e.x, e.y, e.z, spin, Math.sin(e.weavePhase) * 0.15, e.facingPitch * 0.5);
      this.glow.setColorAt(n, e.flash > hitOn ? this.cHit : this.cGlow);
      n++;
    }
    this.drawn.fly = n;
    let k = 0, a = 0;
    for (const l of c.latches) {
      if (!l.alive) continue;
      const s = sockets[l.socket];
      if (!s) continue;
      const x = s.x + l.ox, z = s.z + l.oz, y = l.y + LIFT;
      // festgekrallt (Korrekturrunde 4c): Körper aufrecht auf vier Gelenkbeinen über dem Dach, Krallen im Dach; Kern flackert
      this.place(this.body, n, x, y, z, l.yaw, 0, 0.08, 0.85);
      this.place(this.glow, n, x, y, z, l.yaw, 0, 0.08, 0.85);
      this.place(this.legs, a, x, y, z, l.yaw + Math.PI / 4, 0, 0);
      const f = this.calmFlicker ? 0.75 + 0.1 * Math.sin(t * 2 + l.id) : 0.55 + 0.45 * Math.abs(Math.sin(t * 9.3 + l.id * 1.7) * Math.sin(t * 4.1 + l.id));
      this.glow.setColorAt(n, this.cTmp.copy(this.cGlow).lerp(this.cCold, f).multiplyScalar(0.6 + 0.4 * f));
      n++; a++;
      // Funkenkette: 3 Funken wandern vom Dach den Gebäudemantel hinab zum Sockel
      const y0 = base(l.socket);
      for (let i = 0; i < 3; i++) {
        const u = ((t * 0.9 + i / 3 + l.id * 0.37) % 1);
        const r = 1.05;
        this.m.makeTranslation(s.x + l.ox * r, y + (y0 - y) * u, s.z + l.oz * r);
        this.sparks.setMatrixAt(k, this.m);
        const b = this.calmFlicker ? 0.5 : 0.6 + 0.4 * Math.sin(t * 17 + i * 2.1 + l.id);
        this.sparks.setColorAt(k, this.cTmp.copy(this.cCold).multiplyScalar(b * (1 - u * 0.6)));
        k++;
      }
    }
    this.drawn.attached = a;
    let fl = 0;
    for (const f of c.clampFalls) {
      if (!f.alive) continue;
      this.place(this.body, n, f.x, f.y, f.z, f.yaw, f.t * 2.3, f.t * 3.1);
      this.place(this.glow, n, f.x, f.y, f.z, f.yaw, f.t * 2.3, f.t * 3.1);
      this.glow.setColorAt(n, this.cTmp.copy(this.cGlow).multiplyScalar(Math.max(0.2, 1 - f.t / TUNING.enemies.clamp.fallTime)));
      n++; fl++;
    }
    this.drawn.fall = fl;
    this.body.count = this.glow.count = n;
    this.sparks.count = k;
    this.legs.count = a;
    this.legs.instanceMatrix.needsUpdate = true;
    this.body.instanceMatrix.needsUpdate = this.glow.instanceMatrix.needsUpdate = this.sparks.instanceMatrix.needsUpdate = true;
    if (this.glow.instanceColor) this.glow.instanceColor.needsUpdate = true;
    if (this.sparks.instanceColor) this.sparks.instanceColor.needsUpdate = true;
  }
}
