import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';

/**
 * M7 4.3/4.5/5 – Gewitter-Darstellung (nur Bild, ohne Einfluss auf die Simulation): Blitzmal (kalt-weißer Zickzack-Ring, nebelfrei,
 * Pool 3), Vorleuchten aus der Wolkendecke, Blitzstrahl und Kettenblitz-Bögen (ein InstancedMesh aus Segmenten, Pool), Brandflecken
 * (Pool storm.strike.scorchPool). Keine Allokation je Bild; Effektdichte kürzt die Zahl der Segmente.
 */
const S = () => TUNING.storm.strike;

interface Mark { mesh: THREE.Mesh; glow: THREE.Mesh; t: number; on: boolean; x: number; y: number; z: number }
interface Arc { life: number; time: number; first: number; count: number }
interface Scorch { mesh: THREE.Mesh; t: number }

/** Zickzack-Ring (eigene Form): Band zwischen r0 und r1, Außenkante springt n-mal */
function zigzagRing(n: number, r0: number, r1: number): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2;
    const ro = i % 2 === 0 ? r1 : r1 * 0.82;
    pos.push(Math.cos(a) * r0, 0, Math.sin(a) * r0, Math.cos(a) * ro, 0, Math.sin(a) * ro);
  }
  for (let i = 0; i < n * 2; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export class StormView {
  readonly group = new THREE.Group();
  private marks: Mark[] = [];
  private segs: THREE.InstancedMesh;
  private arcs: Arc[] = [];
  private segMax = 96;
  private segNext = 0;
  /** je Segment: Bogen-Index (Abklingen) und Grundhelligkeit */
  private segArc: Int16Array;
  private scorches: Scorch[] = [];
  private scorchNext = 0;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private v = new THREE.Vector3();
  private v2 = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);
  private sc = new THREE.Vector3();
  private col = new THREE.Color();
  private pts = new Float32Array(3 * 16);
  /** Effektdichte (0,25 … 1; Einstellungen) */
  fx = 1;
  /** Debug: Blitzmale sichtbar, Segmente in Benutzung */
  get marksShown() { let n = 0; for (const k of this.marks) if (k.on) n++; return n; }
  get boltsShown() { let n = 0; for (const a of this.arcs) if (a.life > 0) n++; return n; }

  constructor(scene: THREE.Scene) {
    const ring = zigzagRing(9, 0.75, 1);
    const markMat = () => new THREE.MeshBasicMaterial({ color: '#e8f6ff', transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
    const glowGeo = new THREE.CylinderGeometry(0.5, 1.4, 1, 10, 1, true);
    glowGeo.translate(0, 0.5, 0);
    for (let i = 0; i < 3; i++) {
      const mesh = new THREE.Mesh(ring, markMat());
      mesh.visible = false; mesh.renderOrder = 7;
      const glow = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({ color: '#cfe6ff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }));
      glow.visible = false; glow.renderOrder = 7;
      this.group.add(mesh, glow);
      this.marks.push({ mesh, glow, t: 0, on: false, x: 0, y: 0, z: 0 });
    }
    // Segmente: Einheits-Prisma entlang y (0..1), Breite über die Skalierung; Helligkeit über die Instanzfarbe (additiv)
    const seg = new THREE.CylinderGeometry(1, 1, 1, 4, 1, true);
    seg.translate(0, 0.5, 0);
    this.segs = new THREE.InstancedMesh(seg, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }), this.segMax);
    this.segs.frustumCulled = false;
    this.segs.count = this.segMax;
    this.segs.renderOrder = 8;
    this.segArc = new Int16Array(this.segMax).fill(-1);
    for (let i = 0; i < this.segMax; i++) { this.segs.setMatrixAt(i, this.m.makeScale(0, 0, 0)); this.segs.setColorAt(i, this.col.setRGB(0, 0, 0)); }
    for (let i = 0; i < 12; i++) this.arcs.push({ life: 0, time: 1, first: 0, count: 0 });
    const scorchGeo = new THREE.CircleGeometry(1, 12);
    scorchGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < S().scorchPool; i++) {
      const mesh = new THREE.Mesh(scorchGeo, new THREE.MeshBasicMaterial({ color: '#1d1a1c', transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      mesh.visible = false;
      this.group.add(mesh);
      this.scorches.push({ mesh, t: -1 });
    }
    this.group.add(this.segs);
    scene.add(this.group);
  }

  /** Blitzmal beginnt am Endziel (x, y = Boden/Sockel-Oberkante, z) */
  warn(x: number, y: number, z: number) {
    const k = this.marks.find((q) => !q.on) ?? this.marks[0];
    k.on = true; k.t = 0; k.x = x; k.y = y; k.z = z;
    k.mesh.position.set(x, y + 0.12, z);
    k.glow.position.set(x, y, z);
    k.mesh.visible = true; k.glow.visible = true;
  }

  /** Blitzmal am Ort beenden (Einschlag) */
  private endMark(x: number, z: number) {
    for (const k of this.marks) if (k.on && Math.abs(k.x - x) < 0.01 && Math.abs(k.z - z) < 0.01) { k.on = false; k.mesh.visible = false; k.glow.visible = false; }
  }

  /** Einschlag: Strahl von oben bis zur Spitze (top), Brandfleck auf Boden-Treffern */
  strike(x: number, y: number, z: number, top: number, ground: boolean, rnd: () => number) {
    this.endMark(x, z);
    const H = S().glowHeight, n = Math.max(4, Math.round(10 * Math.max(0.5, this.fx)));
    const p = this.pts;
    for (let i = 0; i <= n; i++) {
      const u = i / n, j = i === 0 || i === n ? 0 : (1 - u * 0.6) * 2.2;
      p[i * 3] = x + (rnd() * 2 - 1) * j; p[i * 3 + 1] = top + H * (1 - u); p[i * 3 + 2] = z + (rnd() * 2 - 1) * j;
    }
    this.polyline(n + 1, 0.16, S().boltTime + 0.05, 1);
    // Seitenast
    if (this.fx > 0.4) {
      const k = Math.floor(n * 0.35);
      p[0] = p[k * 3]; p[1] = p[k * 3 + 1]; p[2] = p[k * 3 + 2];
      for (let i = 1; i <= 3; i++) { p[i * 3] = p[(i - 1) * 3] + (rnd() * 2 - 1) * 3; p[i * 3 + 1] = p[(i - 1) * 3 + 1] - 4 - rnd() * 3; p[i * 3 + 2] = p[(i - 1) * 3 + 2] + (rnd() * 2 - 1) * 3; }
      this.polyline(4, 0.08, S().boltTime, 0.7);
    }
    if (ground) {
      const sc = this.scorches[this.scorchNext];
      this.scorchNext = (this.scorchNext + 1) % this.scorches.length;
      sc.t = S().scorchTime;
      sc.mesh.position.set(x, y + 0.04, z);
      sc.mesh.scale.setScalar(1.2 + rnd() * 0.4);
      sc.mesh.visible = true;
    }
  }

  /** Kettenblitz-Bogen über die Punkte (x, y, z …): je Sprung arcSegments Zickzack-Stücke */
  chain(pts: readonly number[], rnd: () => number) {
    const C = TUNING.combat.rod.chain;
    const hops = pts.length / 3 - 1;
    for (let h = 0; h < hops; h++) {
      const ax = pts[h * 3], ay = pts[h * 3 + 1], az = pts[h * 3 + 2], bx = pts[h * 3 + 3], by = pts[h * 3 + 4], bz = pts[h * 3 + 5];
      const n = Math.max(3, Math.round(C.arcSegments * Math.max(0.5, this.fx)));
      const p = this.pts;
      for (let i = 0; i <= n; i++) {
        const u = i / n, j = i === 0 || i === n ? 0 : C.jitter;
        p[i * 3] = ax + (bx - ax) * u + (rnd() * 2 - 1) * j;
        p[i * 3 + 1] = ay + (by - ay) * u + (rnd() * 2 - 1) * j + Math.sin(u * Math.PI) * 1.5;
        p[i * 3 + 2] = az + (bz - az) * u + (rnd() * 2 - 1) * j;
      }
      this.polyline(n + 1, 0.09, C.arcTime + h * 0.05, 1 - h * 0.15);
    }
  }

  /** Linienzug aus this.pts (n Punkte) als Segmente in einen freien Bogen */
  private polyline(n: number, width: number, time: number, bright: number) {
    let ai = -1;
    for (let i = 0; i < this.arcs.length; i++) if (this.arcs[i].life <= 0) { ai = i; break; }
    if (ai < 0) return;
    const arc = this.arcs[ai];
    arc.life = time; arc.time = time; arc.first = this.segNext; arc.count = 0;
    const p = this.pts;
    for (let i = 0; i < n - 1; i++) {
      const s = this.segNext;
      this.segNext = (this.segNext + 1) % this.segMax;
      // ein überschriebenes Segment eines älteren Bogens zählt dort nicht mehr
      this.segArc[s] = ai;
      this.v.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
      this.v2.set(p[i * 3 + 3] - p[i * 3], p[i * 3 + 4] - p[i * 3 + 1], p[i * 3 + 5] - p[i * 3 + 2]);
      const len = this.v2.length();
      this.q.setFromUnitVectors(this.up, this.v2.multiplyScalar(1 / Math.max(1e-6, len)));
      this.sc.set(width, len, width);
      this.m.compose(this.v, this.q, this.sc);
      this.segs.setMatrixAt(s, this.m);
      this.segs.setColorAt(s, this.col.setRGB(0.85 * bright, 0.93 * bright, 1.2 * bright));
      arc.count++;
    }
    this.segs.instanceMatrix.needsUpdate = true;
    if (this.segs.instanceColor) this.segs.instanceColor.needsUpdate = true;
  }

  /** je Bild: Blitzmale pulsieren (Echtzeit-Puls, Simulationszeit-Fortschritt), Bögen verblassen, Brandflecken vergehen */
  update(simDt: number, realT: number, dimFlashes: boolean) {
    const W = S().warn, R = S().markRadius;
    for (const k of this.marks) {
      if (!k.on) continue;
      k.t += simDt;
      const u = Math.min(1, k.t / W);
      // zieht sich zusammen und blinkt schneller – sitzt immer am Endziel
      const pulse = 0.5 + 0.5 * Math.sin(realT * (6 + 14 * u) * Math.PI);
      k.mesh.scale.setScalar(R * (1.6 - 0.6 * u) * (1 + 0.06 * pulse));
      k.mesh.rotation.y = realT * 1.5;
      (k.mesh.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.4 * pulse;
      k.glow.scale.set(1 + u, S().glowHeight, 1 + u);
      (k.glow.material as THREE.MeshBasicMaterial).opacity = (dimFlashes ? 0.05 : 0.1) * u * (0.7 + 0.3 * pulse);
      if (k.t > W + 0.5) { k.on = false; k.mesh.visible = false; k.glow.visible = false; }
    }
    let dirty = false;
    for (let ai = 0; ai < this.arcs.length; ai++) {
      const a = this.arcs[ai];
      if (a.life <= 0) continue;
      a.life -= simDt;
      const f = Math.max(0, a.life / a.time);
      for (let k = 0; k < a.count; k++) {
        const s = (a.first + k) % this.segMax;
        if (this.segArc[s] !== ai) continue;
        if (a.life <= 0) { this.segs.setMatrixAt(s, this.m.makeScale(0, 0, 0)); this.segArc[s] = -1; }
        else {
          // Flackern: zwei Helligkeitsstufen (kein Vollbild-Aufhellen)
          const fl = f * (0.75 + 0.25 * Math.sin(realT * 90 + k));
          this.segs.setColorAt(s, this.col.setRGB(0.85 * fl, 0.93 * fl, 1.2 * fl));
        }
      }
      dirty = true;
    }
    if (dirty) { this.segs.instanceMatrix.needsUpdate = true; if (this.segs.instanceColor) this.segs.instanceColor.needsUpdate = true; }
    for (const sc of this.scorches) {
      if (sc.t < 0) continue;
      sc.t -= simDt;
      if (sc.t <= 0) { sc.t = -1; sc.mesh.visible = false; continue; }
      (sc.mesh.material as THREE.MeshBasicMaterial).opacity = 0.55 * Math.min(1, sc.t / (S().scorchTime * 0.5));
    }
  }

  /** alles aus (Laden, Missionswechsel) */
  clear() {
    for (const k of this.marks) { k.on = false; k.mesh.visible = false; k.glow.visible = false; }
    for (const a of this.arcs) a.life = 0;
    for (let i = 0; i < this.segMax; i++) { this.segs.setMatrixAt(i, this.m.makeScale(0, 0, 0)); this.segArc[i] = -1; }
    this.segs.instanceMatrix.needsUpdate = true;
    for (const sc of this.scorches) { sc.t = -1; sc.mesh.visible = false; }
  }
}
