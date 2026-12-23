import * as THREE from 'three/webgpu';
import { TUNING, type CarrierPart } from '../config/tuning';
import type { Carrier } from '../systems/carrier';
import { artHooks } from '../art/hooks';
import { cargoChuteGeo, carrierCoreGeo, carrierHatchGeo, carrierHullGeo, carrierPodGeo, carrierSailGeo, carrierSeamGeo } from './carrierModel';

/**
 * M7 8.2/8.3 – Darstellung des Sturmträgers (Bewegung, Zustände, Lesbarkeit). Mesh-Aufbau in carrierModel.ts. Draw Calls: Rumpf,
 * Leuchtnähte, Gondeln (2 Instanzen), Segel (2), Lukenklappen (2), Kernglas = 6; dazu Schwachstellen-Ringe, Teppich-Bodenkreise und
 * Fracht-/Beuteschirme (je ein InstancedMesh, nur sichtbar, wenn gebraucht). Keine Allokation je Bild.
 */
const V = () => TUNING.feedback.carrier;
const PODS: readonly CarrierPart[] = ['podL', 'podR'];
const MARKS: readonly CarrierPart[] = ['podL', 'podR', 'hatch', 'core'];

/**
 * Blitzruf-Leuchten 0..1 (glow = verbleibende Ankündigung in s, 0 = aus): weich ein-/ausgeblendet, Sinus-Flackern; mit „Blitze
 * dämpfen“ langsamer, mit kleinerem Hub und niedrigerer Spitze. Rein, ohne Allokation.
 */
export function callFlicker(glow: number, realT: number, dim: boolean): number {
  if (glow <= 0) return 0;
  const F = V().flicker;
  const env = Math.max(0, Math.min(1, (TUNING.enemies.carrier.callGlow - glow) / F.fade, glow / F.fade));
  const hz = dim ? F.hzDim : F.hz, amp = dim ? F.ampDim : F.amp, peak = dim ? F.peakDim : F.peak;
  const wave = 0.5 + 0.5 * Math.sin(realT * Math.PI * 2 * hz);
  return env * peak * (1 - amp + amp * wave);
}

interface Chute { life: number; x: number; y: number; z: number; vx: number; vz: number; spin: number }

export class CarrierView {
  readonly group = new THREE.Group();
  /** Bewegter Rumpf (Rumpf, Gondeln, Segel, Luke, Kernglas) */
  private body = new THREE.Group();
  private hull: THREE.Mesh;
  private pods: THREE.InstancedMesh;
  private sails: THREE.InstancedMesh;
  private flaps: THREE.InstancedMesh;
  private core: THREE.Mesh;
  private seams: THREE.Mesh;
  private seamMat: THREE.MeshBasicMaterial;
  private coreMat: THREE.MeshBasicMaterial;
  private marks: THREE.InstancedMesh;
  private rings: THREE.InstancedMesh;
  private chutes: THREE.InstancedMesh;
  private chutePool: Chute[] = [];
  private ringLife = new Float32Array(TUNING.enemies.carrier.carpetBombs);
  private ringPos = new Float32Array(TUNING.enemies.carrier.carpetBombs * 3);
  private glow = 0;
  private hatchOpen = 0;
  private tilt = 0;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  private c = new THREE.Color();
  private cSail = new THREE.Color('#3ad6c8');
  private cSailHot = new THREE.Color('#bffcff');
  private cHit = new THREE.Color('#ffffff');
  private cMark = new THREE.Color('#ffd166');
  private cMarkDim = new THREE.Color('#8a7a52');
  private cSeam = new THREE.Color('#5ff0e0');
  private cSeamHot = new THREE.Color('#e8fffc');
  private cSeamP3 = new THREE.Color('#ffb48a');
  private cCoreHit = new THREE.Color('#ffffff');
  private cCoreHot = new THREE.Color('#e8fbff');
  private cCoreDim = new THREE.Color('#6fa9c4');
  private tmp = { x: 0, y: 0, z: 0 };
  /** Lage der Teile für Bildschirm-Marker (main.ts) */
  readonly hatchWorld = new THREE.Vector3();
  /** Anzahl sichtbarer Schwachstellen-Ringe (Debug) */
  marksShown = 0;

  constructor(scene: THREE.Scene) {
    // kaltes Schieferblech; leichtes Eigenlicht, damit der Rumpf auch von unten (Gegenlicht) lesbar bleibt
    const std = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.6, metalness: 0.2, emissive: new THREE.Color('#2a3644'), emissiveIntensity: 1 });
    // M8 Runde 9 (?art=neu): Teile aus dem Gegner-Bausatz (gleiche Drehpunkte, gleiche Zeichenaufrufe)
    const art = artHooks.carrier?.();
    const body = (art?.material as THREE.Material | undefined) ?? std;
    this.hull = new THREE.Mesh(art?.hull ?? carrierHullGeo(), body);
    this.seamMat = new THREE.MeshBasicMaterial({ color: '#5ff0e0', toneMapped: false });
    this.seams = new THREE.Mesh(art?.seams ?? carrierSeamGeo(), this.seamMat);
    this.hull.castShadow = true;
    const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number) => {
      const im = new THREE.InstancedMesh(geo, mat, n);
      im.frustumCulled = false;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      return im;
    };
    this.pods = inst(art?.pod ?? carrierPodGeo(), body, 2);
    this.sails = inst(art?.sail ?? carrierSailGeo(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }), 2);
    this.flaps = inst(art?.hatch ?? carrierHatchGeo(), body, 2);
    for (let i = 0; i < 2; i++) this.sails.setColorAt(i, this.cSail);
    this.coreMat = new THREE.MeshBasicMaterial({ color: '#9fe8ff', transparent: true, opacity: 0.85, toneMapped: false });
    this.core = new THREE.Mesh(art?.core ?? carrierCoreGeo(), this.coreMat);
    const C = TUNING.enemies.carrier.parts.core;
    this.core.position.set(C.fwd + 0.4, C.up, 0);
    this.body.add(this.hull, this.seams, this.pods, this.sails, this.flaps, this.core);
    this.group.add(this.body);
    // Schwachstellen: flache Ringe, immer zur Kamera (Billboard), nebelfrei
    const ringGeo = new THREE.RingGeometry(0.82, 1, 24);
    this.marks = inst(ringGeo, new THREE.MeshBasicMaterial({ vertexColors: false, color: '#ffffff', transparent: true, opacity: 0.85, depthTest: false, fog: false, toneMapped: false, side: THREE.DoubleSide }), 4);
    this.marks.renderOrder = 7;
    for (let i = 0; i < 4; i++) this.marks.setColorAt(i, this.cMark);
    // Teppich-Bodenkreise (Linie 1,5 s vorher)
    const g = new THREE.RingGeometry(0.75, 1, 28);
    g.rotateX(-Math.PI / 2);
    this.rings = inst(g, new THREE.MeshBasicMaterial({ color: '#ff8a4c', transparent: true, opacity: 0.8, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide }), TUNING.enemies.carrier.carpetBombs);
    this.rings.renderOrder = 5;
    this.chutes = inst(art?.chute ?? cargoChuteGeo(), (art?.chuteMaterial as THREE.Material | undefined) ?? new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8, side: THREE.DoubleSide }), V().chutes);
    for (let i = 0; i < V().chutes; i++) this.chutePool.push({ life: 0, x: 0, y: 0, z: 0, vx: 0, vz: 0, spin: 0 });
    this.group.add(this.marks, this.rings, this.chutes);
    this.marks.count = 0; this.rings.count = 0; this.chutes.count = 0;
    this.group.visible = false;
    scene.add(this.group);
  }

  /** Teppich-Linie anzeigen (Bodenkreise an den Einschlagpunkten) */
  carpetWarn(pts: Float32Array, n: number) {
    const life = TUNING.enemies.carrier.carpetWarn + V().carpetRingExtra;
    for (let i = 0; i < n && i < this.ringLife.length; i++) {
      this.ringLife[i] = life + i * TUNING.enemies.carrier.carpetSpacing;
      this.ringPos[i * 3] = pts[i * 3]; this.ringPos[i * 3 + 1] = pts[i * 3 + 1] + 0.15; this.ringPos[i * 3 + 2] = pts[i * 3 + 2];
    }
  }

  /** Segel leuchten auf (Blitzruf kündigt sich an) */
  callGlow() { this.glow = TUNING.enemies.carrier.callGlow; }

  /** Absturz: Fracht-/Beuteschirme lösen sich und schweben zur Insel */
  dropChutes(x: number, y: number, z: number, rnd: () => number) {
    const n = this.chutePool.length;
    for (let i = 0; i < n; i++) {
      const c = this.chutePool[i], a = (i / n) * Math.PI * 2 + rnd() * 0.6;
      c.life = V().chuteTime;
      c.x = x + Math.cos(a) * 4; c.y = y - 2; c.z = z + Math.sin(a) * 4;
      // zur Insel hin treiben (Ziel ≈ 10–20 m um den Herzstein)
      const tx = Math.cos(a) * (10 + rnd() * 10), tz = Math.sin(a) * (10 + rnd() * 10);
      c.vx = (tx - c.x) / V().chuteTime; c.vz = (tz - c.z) / V().chuteTime; c.spin = rnd() * 6;
    }
  }

  /** Alles verbergen (Neustart, Laden) */
  clear() {
    this.ringLife.fill(0);
    for (const c of this.chutePool) c.life = 0;
    this.group.visible = false;
  }

  /** je Bild; simDt für Bewegung der Schirme, realDt für Leuchten; cam für Billboards */
  sync(c: Carrier, simDt: number, realDt: number, realT: number, cam: THREE.Camera, heartTop: number, dimFlashes = false) {
    const on = c.active;
    let anyFx = false;
    this.body.visible = on;
    if (on) {
      // Rumpf: Kurs, leichte Querneigung in Kurven, Absturz kippt die Nase nach unten
      this.tilt = c.state === 'crash' ? Math.min(0.6, this.tilt + realDt * 0.25) : 0;
      this.body.position.set(c.x, c.y, c.z);
      this.e.set(Math.sin(realT * 0.6) * 0.03, -c.yaw, -this.tilt - Math.sin(realT * 0.4) * 0.02, 'YZX');
      this.body.quaternion.setFromEuler(this.e);
      const P = TUNING.enemies.carrier.parts;
      // Gondeln und Segel (zerstört: verborgen – die Trümmer zeigt der Abschuss-Effekt)
      this.glow = Math.max(0, this.glow - realDt);
      // Blitzruf: weiches Flackern (Segel und Nähte gleich), „Blitze dämpfen“ senkt Frequenz und Hub
      const k = callFlicker(this.glow, realT, dimFlashes);
      let n = 0;
      for (const p of PODS) {
        if (c.down[p]) continue;
        const o = P[p];
        this.e.set(0, 0, 0);
        this.q.setFromEuler(this.e);
        this.m.compose(this.p.set(o.fwd, o.up, o.side), this.q, this.s.set(1, 1, 1));
        this.pods.setMatrixAt(n, this.m);
        this.sails.setMatrixAt(n, this.m);
        const e = c.part(p);
        if (e && e.flash > TUNING.enemies.hitFlash - TUNING.feedback.fx.hitFlash) this.c.copy(this.cHit);
        else this.c.copy(this.cSail).lerp(this.cSailHot, k);
        this.sails.setColorAt(n, this.c);
        n++;
      }
      this.pods.count = this.sails.count = n;
      this.pods.instanceMatrix.needsUpdate = this.sails.instanceMatrix.needsUpdate = true;
      if (this.sails.instanceColor) this.sails.instanceColor.needsUpdate = true;
      // Luke: Klappen öffnen nach unten
      const want = c.hatchIsOpen ? 1 : 0;
      this.hatchOpen += Math.sign(want - this.hatchOpen) * Math.min(Math.abs(want - this.hatchOpen), realDt * 2.5);
      const h = P.hatch;
      for (let i = 0; i < 2; i++) {
        const s = i === 0 ? 1 : -1;
        this.e.set(s * this.hatchOpen * 1.2, i === 0 ? 0 : Math.PI, 0);
        this.q.setFromEuler(this.e);
        this.m.compose(this.p.set(h.fwd, h.up + 0.4, -s * 1.6), this.q, this.s.set(1, 1, 1));
        this.flaps.setMatrixAt(i, this.m);
      }
      this.flaps.count = 2;
      this.flaps.instanceMatrix.needsUpdate = true;
      // Kernglas: Hülle aktiv ⇒ gedämpft, offen ⇒ hell pulsierend
      const ce = c.part('core');
      const hot = c.podsUp === 0;
      this.coreMat.color.copy(ce && ce.flash > TUNING.enemies.hitFlash - TUNING.feedback.fx.hitFlash ? this.cCoreHit : hot ? this.cCoreHot : this.cCoreDim);
      this.coreMat.opacity = hot ? 0.8 + 0.2 * Math.sin(realT * 5) : 0.7;
      this.core.visible = !c.down.core;
      // Leuchtnähte: Phase 3 rötlich-hell, Blitzruf flackert mit den Segeln
      if (c.phase === 3) this.seamMat.color.copy(this.cSeamP3);
      else this.seamMat.color.copy(this.cSeam).lerp(this.cSeamHot, k);
      c.partPos('hatch', this.tmp);
      this.hatchWorld.set(this.tmp.x, this.tmp.y, this.tmp.z);
    }
    // Schwachstellen-Ringe (Billboard, Größe mit Abstand), nur solange er kämpft
    let m = 0;
    if (on && c.alive) {
      for (const p of MARKS) {
        const e = c.part(p);
        if (!e) continue;
        const d = Math.hypot(e.x - cam.position.x, e.y - cam.position.y, e.z - cam.position.z);
        const R = TUNING.enemies.carrier.parts[p].r * V().markScale + d * V().markGrow;
        const pulse = 1 + 0.08 * Math.sin(realT * 4 + m);
        this.m.compose(this.p.set(e.x, e.y, e.z), cam.quaternion, this.s.set(R * pulse, R * pulse, R * pulse));
        this.marks.setMatrixAt(m, this.m);
        this.marks.setColorAt(m, p === 'core' && c.podsUp > 0 ? this.cMarkDim : this.cMark);
        m++;
      }
    }
    this.marks.count = m;
    this.marksShown = m;
    if (m) { this.marks.instanceMatrix.needsUpdate = true; if (this.marks.instanceColor) this.marks.instanceColor.needsUpdate = true; }
    // Teppich-Bodenkreise
    let r = 0;
    for (let i = 0; i < this.ringLife.length; i++) {
      if (this.ringLife[i] <= 0) continue;
      this.ringLife[i] -= simDt;
      if (this.ringLife[i] <= 0) continue;
      const R = TUNING.enemies.bomb.falloffRadius * (0.85 + 0.15 * Math.sin(realT * 9 + i));
      this.e.set(0, 0, 0); this.q.setFromEuler(this.e);
      this.m.compose(this.p.set(this.ringPos[i * 3], Math.max(this.ringPos[i * 3 + 1], heartTop - 50), this.ringPos[i * 3 + 2]), this.q, this.s.set(R, 1, R));
      this.rings.setMatrixAt(r++, this.m);
    }
    this.rings.count = r;
    if (r) { this.rings.instanceMatrix.needsUpdate = true; anyFx = true; }
    // Fracht-/Beuteschirme
    let k = 0;
    for (const ch of this.chutePool) {
      if (ch.life <= 0) continue;
      ch.life -= simDt;
      if (ch.life <= 0) continue;
      ch.x += ch.vx * simDt; ch.z += ch.vz * simDt;
      ch.y = Math.max(heartTop, ch.y - V().chuteSink * simDt);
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
  }

  /** Draw Calls des Sturmträgers in diesem Bild (Debug/V18) */
  get drawCalls(): number {
    if (!this.group.visible) return 0;
    return (this.body.visible ? 4 + (this.pods.count ? 2 : 0) : 0) + (this.marks.count ? 1 : 0) + (this.rings.count ? 1 : 0) + (this.chutes.count ? 1 : 0);
  }
}
