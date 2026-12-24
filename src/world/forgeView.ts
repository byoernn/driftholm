import * as THREE from 'three/webgpu';
import { TUNING, type ForgePart } from '../config/tuning';
import type { Forge } from '../systems/forge';
import { BELLOWS } from '../systems/forge';
import { artHooks } from '../art/hooks';
import { cargoChuteGeo } from './carrierModel';
import { forgeBellowsGeo, forgeBodyGeo, forgeCoreGeo, forgeGlowGeo, forgeMembraneGeo } from './forgeModel';

/**
 * M9 10/12.4 – Darstellung der Glutesse (Lage, Atem, Aufstieg, Erkalten, Schlackenmale, Beuteschirme). Mesh-Aufbau in forgeModel.ts
 * (Stil „Einfach“) bzw. art/forgeArt.ts (`?art=neu`, gleiche Drehpunkte). Draw Calls: Körper, Leuchtteile, Bälge, Membranen, Herd = 5;
 * dazu Schwachstellen-Ringe, Schlackenmale und Beuteschirme (je ein InstancedMesh, nur wenn gebraucht) – höchstens 8. Keine Allokation
 * je Bild.
 */
const V = () => TUNING.feedback.forge;
const MAX_MARKS = 16;

interface Chute { life: number; x: number; y: number; z: number; vx: number; vz: number; spin: number }

/** Puls des Schlackenmals 0..1 (höchstens pulseHz Aufhellungen/s, mit „Blitze dämpfen“ pulseHzDim; V24) – rein */
export function slagPulse(t: number, dim: boolean): number {
  const hz = dim ? V().pulseHzDim : V().pulseHz;
  return 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * hz);
}

export class ForgeView {
  readonly group = new THREE.Group();
  private body = new THREE.Group();
  private hull: THREE.Mesh;
  private glow: THREE.Mesh;
  private glowMat: THREE.MeshBasicMaterial | THREE.MeshBasicNodeMaterial;
  private bellows: THREE.InstancedMesh;
  private membranes: THREE.InstancedMesh;
  private core: THREE.Mesh;
  private coreMat: THREE.MeshBasicMaterial | THREE.MeshBasicNodeMaterial;
  private marks: THREE.InstancedMesh;
  private slag: THREE.InstancedMesh;
  private chutes: THREE.InstancedMesh;
  private chutePool: Chute[] = [];
  /** Schlackenmale: Verzögerung bis sichtbar (s), Restdauer (s), Lage */
  private slagDelay = new Float32Array(MAX_MARKS);
  private slagLife = new Float32Array(MAX_MARKS);
  private slagPos = new Float32Array(MAX_MARKS * 3);
  private cool = 0;
  private puff = 1;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  private c = new THREE.Color();
  private cGlow = new THREE.Color('#ff7a2e');
  private cGlowHot = new THREE.Color('#ffd08a');
  private cGlowCold = new THREE.Color('#3a3f48');
  /** Membran: im Glühen glutrot/orange (geschlossen, Panzer), im Atmen türkis (offen, verwundbar) – klar unterscheidbar */
  private cMem = new THREE.Color('#c23a12');
  private cMemWarn = new THREE.Color('#ff8a3c');
  private cMemOpen = new THREE.Color('#5ff0e4');
  private cHit = new THREE.Color('#ffffff');
  private cMark = new THREE.Color('#ffd166');
  private cCore = new THREE.Color('#7fd8e8');
  private cCoreHot = new THREE.Color('#e8fbff');
  private cSlag = new THREE.Color('#ff5a1f');
  private cSlagHi = new THREE.Color('#ffe08a');
  private tmp = { x: 0, y: 0, z: 0 };
  /** sichtbare Schlackenmale (Debug) */
  slagShown = 0;
  marksShown = 0;

  constructor(scene: THREE.Scene, lo = false) {
    const art = artHooks.forge?.(lo);
    const std = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.75, metalness: 0.15, emissive: new THREE.Color('#2a1a14'), emissiveIntensity: 1 });
    const body = (art?.material as THREE.Material | undefined) ?? std;
    this.hull = new THREE.Mesh(art?.body ?? forgeBodyGeo(lo), body);
    this.hull.castShadow = true;
    this.glowMat = (art?.glowMaterial as THREE.MeshBasicNodeMaterial | undefined) ?? new THREE.MeshBasicMaterial({ color: '#ff7a2e', toneMapped: false });
    this.glow = new THREE.Mesh(art?.glow ?? forgeGlowGeo(lo), this.glowMat);
    const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number) => {
      const im = new THREE.InstancedMesh(geo, mat, n);
      im.frustumCulled = false;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      return im;
    };
    this.bellows = inst(art?.bellows ?? forgeBellowsGeo(), body, 4);
    this.membranes = inst(art?.membrane ?? forgeMembraneGeo(), (art?.membraneMaterial as THREE.Material | undefined) ?? new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), 4);
    for (let i = 0; i < 4; i++) this.membranes.setColorAt(i, this.cMem);
    this.coreMat = (art?.coreMaterial as THREE.MeshBasicNodeMaterial | undefined) ?? new THREE.MeshBasicMaterial({ color: '#7fd8e8', transparent: true, opacity: 0.9, toneMapped: false });
    this.core = new THREE.Mesh(art?.core ?? forgeCoreGeo(), this.coreMat);
    this.core.position.set(0, TUNING.enemies.forge.parts.core.up, 0);
    this.body.add(this.hull, this.glow, this.bellows, this.membranes, this.core);
    this.group.add(this.body);
    const ringGeo = new THREE.RingGeometry(0.82, 1, 24);
    this.marks = inst(ringGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide }), 5);
    this.marks.renderOrder = 7;
    for (let i = 0; i < 5; i++) this.marks.setColorAt(i, this.cMark);
    // Schlackenmal: Signalfarbe, nie texturiert (12.1) – zwei Ringe in einem Mesh (außen fest, innen zieht sich zusammen)
    const g: THREE.BufferGeometry = (art?.slagRing as THREE.BufferGeometry | undefined) ?? new THREE.RingGeometry(0.72, 1, 28).rotateX(-Math.PI / 2);
    this.slag = inst(g, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide }), MAX_MARKS * 2);
    this.slag.renderOrder = 5;
    this.chutes = inst(art?.chute ?? cargoChuteGeo(), (art?.chuteMaterial as THREE.Material | undefined) ?? new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8, side: THREE.DoubleSide }), V().chutes);
    for (let i = 0; i < V().chutes; i++) this.chutePool.push({ life: 0, x: 0, y: 0, z: 0, vx: 0, vz: 0, spin: 0 });
    this.group.add(this.marks, this.slag, this.chutes);
    this.marks.count = 0; this.slag.count = 0; this.chutes.count = 0;
    this.group.visible = false;
    scene.add(this.group);
  }

  /** Schlackenmal am Einschlagpunkt: erscheint nach delay s, bleibt warn s (pulsierend, innerer Ring zieht sich zusammen) */
  slagMark(x: number, y: number, z: number, delay: number) {
    let k = 0, best = Infinity;
    for (let i = 0; i < MAX_MARKS; i++) { const l = this.slagDelay[i] + this.slagLife[i]; if (l < best) { best = l; k = i; } }
    this.slagDelay[k] = delay; this.slagLife[k] = TUNING.enemies.forge.slag.warn;
    this.slagPos[k * 3] = x; this.slagPos[k * 3 + 1] = y + 0.15; this.slagPos[k * 3 + 2] = z;
  }

  /** Erkalten: Beuteschirme lösen sich aus der Schale und schweben zur Insel */
  dropChutes(x: number, y: number, z: number, rnd: () => number) {
    const n = this.chutePool.length;
    for (let i = 0; i < n; i++) {
      const c = this.chutePool[i], a = (i / n) * Math.PI * 2 + rnd() * 0.6;
      c.life = V().chuteTime;
      c.x = x + Math.cos(a) * 6; c.y = y + 2; c.z = z + Math.sin(a) * 6;
      const tx = Math.cos(a) * (8 + rnd() * 12), tz = Math.sin(a) * (8 + rnd() * 12);
      c.vx = (tx - c.x) / V().chuteTime; c.vz = (tz - c.z) / V().chuteTime; c.spin = rnd() * 6;
    }
  }

  clear() {
    this.slagLife.fill(0); this.slagDelay.fill(0);
    for (const c of this.chutePool) c.life = 0;
    this.cool = 0;
    this.group.visible = false;
  }

  /** je Bild: simDt für Male/Schirme/Erkalten, realT für Puls; cam für Billboards; dim = „Blitze dämpfen“ */
  sync(f: Forge, simDt: number, realT: number, cam: THREE.Camera, heartTop: number, dim = false) {
    const on = f.active;
    let anyFx = false;
    this.body.visible = on;
    if (on) {
      const C = TUNING.enemies.forge;
      this.body.position.set(f.x, f.top, f.z);
      // leichtes Schwanken im Aufstieg, ruhig im Grund
      const sway = f.state === 'rising' ? 0.04 : 0.008;
      this.e.set(Math.sin(realT * 0.5) * sway, 0, Math.cos(realT * 0.37) * sway, 'XYZ');
      this.body.quaternion.setFromEuler(this.e);
      // Erkalten: Glut erlischt über coolFade s
      this.cool = f.state === 'cool' ? Math.min(1, this.cool + simDt / V().coolFade) : 0;
      // Atem: Glühen füllt (Rand heller), Vorwarnung bläht die Bälge leicht, Atmen bläht sie voll und öffnet die Membran
      const breathe = f.phase === 2 && f.breath === 'breathe', warn = f.phase === 2 && f.breath === 'warn';
      const want = breathe ? 1 + V().breathAmp * (0.6 + 0.4 * Math.sin(realT * 1.3)) : warn ? 1 + V().warnAmp : 1;
      this.puff += (want - this.puff) * Math.min(1, simDt * 3);
      const fill = f.phase === 2 ? f.breathFill : 1;
      this.c.copy(this.cGlow).lerp(this.cGlowHot, f.phase === 3 ? 0.6 : fill * 0.7);
      this.glowMat.color.copy(this.c).lerp(this.cGlowCold, this.cool);
      let n = 0;
      for (const p of BELLOWS) {
        if (f.down[p]) continue;
        const o = C.parts[p], a = o.deg * Math.PI / 180;
        this.e.set(0, -a, 0);
        this.q.setFromEuler(this.e);
        this.m.compose(this.p.set(Math.cos(a) * o.ring, o.up, Math.sin(a) * o.ring), this.q, this.s.set(this.puff, this.puff, this.puff));
        this.bellows.setMatrixAt(n, this.m);
        this.membranes.setMatrixAt(n, this.m);
        const e = f.part(p);
        if (e && e.flash > TUNING.enemies.hitFlash - TUNING.feedback.fx.hitFlash) this.c.copy(this.cHit);
        else if (breathe) this.c.copy(this.cMemOpen).multiplyScalar(0.85 + 0.15 * Math.sin(realT * 4));
        else this.c.copy(this.cMem).lerp(this.cMemWarn, warn ? 0.5 + 0.5 * Math.sin(realT * 6) : 0);
        this.membranes.setColorAt(n, this.c);
        n++;
      }
      this.bellows.count = this.membranes.count = n;
      this.bellows.instanceMatrix.needsUpdate = this.membranes.instanceMatrix.needsUpdate = true;
      if (this.membranes.instanceColor) this.membranes.instanceColor.needsUpdate = true;
      // Kaltherd: kalt-türkis, in Phase 3 hell pulsierend, Treffer weiß, erkaltet grau
      const ce = f.part('core');
      this.coreMat.color.copy(ce && ce.flash > TUNING.enemies.hitFlash - TUNING.feedback.fx.hitFlash ? this.cHit : f.phase === 3 ? this.cCoreHot : this.cCore);
      if (this.cool > 0) this.coreMat.color.lerp(this.cGlowCold, this.cool);
      this.coreMat.opacity = f.phase === 3 && this.cool === 0 ? 0.8 + 0.2 * Math.sin(realT * 4) : 0.85;
      this.core.visible = !f.down.core || this.cool < 1;
      // Herd: am Schalengrund, im Aufstieg in die Mündung gehoben (wie forge.partPos)
      this.core.position.y = C.parts.core.up + (C.coreOpenUp - C.parts.core.up) * f.coreLift;
    }
    // Schwachstellen-Ringe: offene Bälge (nur im Atmen) und Herd (Phase 3)
    let m = 0;
    if (on && f.alive) {
      for (const p of ALL) {
        const e = f.part(p);
        if (!e) continue;
        const d = Math.hypot(e.x - cam.position.x, e.y - cam.position.y, e.z - cam.position.z);
        const R = TUNING.enemies.forge.parts[p].r * V().markScale + d * V().markGrow;
        const pulse = 1 + 0.08 * Math.sin(realT * 4 + m);
        this.m.compose(this.p.set(e.x, e.y, e.z), cam.quaternion, this.s.set(R * pulse, R * pulse, R * pulse));
        this.marks.setMatrixAt(m++, this.m);
      }
    }
    this.marks.count = m;
    this.marksShown = m;
    if (m) this.marks.instanceMatrix.needsUpdate = true;
    // Schlackenmale
    let r = 0;
    const W = TUNING.enemies.forge.slag;
    for (let i = 0; i < MAX_MARKS; i++) {
      if (this.slagLife[i] <= 0) continue;
      if (this.slagDelay[i] > 0) { this.slagDelay[i] -= simDt; anyFx = true; continue; }
      this.slagLife[i] -= simDt;
      if (this.slagLife[i] <= 0) continue;
      const k = slagPulse(realT, dim), R = W.splash;
      this.q.identity();
      this.m.compose(this.p.set(this.slagPos[i * 3], Math.max(this.slagPos[i * 3 + 1], heartTop - 60), this.slagPos[i * 3 + 2]), this.q, this.s.set(R, 1, R));
      this.slag.setMatrixAt(r, this.m);
      this.slag.setColorAt(r++, this.c.copy(this.cSlag).lerp(this.cSlagHi, k));
      const ri = R * Math.max(0.15, this.slagLife[i] / W.warn);
      this.m.compose(this.p, this.q, this.s.set(ri, 1, ri));
      this.slag.setMatrixAt(r, this.m);
      this.slag.setColorAt(r++, this.cSlagHi);
    }
    this.slag.count = r;
    this.slagShown = r / 2;
    if (r) { this.slag.instanceMatrix.needsUpdate = true; if (this.slag.instanceColor) this.slag.instanceColor.needsUpdate = true; anyFx = true; }
    // Beuteschirme
    let k = 0;
    for (const ch of this.chutePool) {
      if (ch.life <= 0) continue;
      ch.life -= simDt;
      if (ch.life <= 0) continue;
      ch.x += ch.vx * simDt; ch.z += ch.vz * simDt;
      // erst aufsteigen (aus der Schale), dann sinken
      ch.y = ch.life > V().chuteTime * 0.6 ? ch.y + 4 * simDt : Math.max(heartTop, ch.y - 3 * simDt);
      ch.spin += simDt * 0.6;
      this.e.set(Math.sin(ch.spin * 2) * 0.12, ch.spin, 0);
      this.q.setFromEuler(this.e);
      const sc = Math.min(1, ch.life / 1.0) * 1.6;
      this.m.compose(this.p.set(ch.x, ch.y, ch.z), this.q, this.s.set(sc, sc, sc));
      this.chutes.setMatrixAt(k++, this.m);
    }
    this.chutes.count = k;
    if (k) { this.chutes.instanceMatrix.needsUpdate = true; anyFx = true; }
    this.group.visible = on || anyFx;
    void this.tmp;
  }

  /** Draw Calls der Esse in diesem Bild (Debug/A32: ≤ 8) */
  get drawCalls(): number {
    if (!this.group.visible) return 0;
    return (this.body.visible ? 2 + (this.bellows.count ? 2 : 0) + (this.core.visible ? 1 : 0) : 0) + (this.marks.count ? 1 : 0) + (this.slag.count ? 1 : 0) + (this.chutes.count ? 1 : 0);
  }
}

const ALL: readonly ForgePart[] = ['bN', 'bE', 'bS', 'bW', 'core'];
