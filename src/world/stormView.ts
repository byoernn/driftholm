import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import { artHooks } from '../art/hooks';

/**
 * M7 4.3/4.5/5 – Gewitter-Darstellung (nur Bild, ohne Einfluss auf die Simulation): Blitzmal (kalt-weißer Zickzack-Ring, nebelfrei,
 * Pool 3), Vorleuchten aus der Wolkendecke, Blitzstrahl und Kettenblitz-Bögen (ein InstancedMesh aus Segmenten, Pool), Brandflecken
 * (Pool storm.strike.scorchPool). Keine Allokation je Bild; Effektdichte kürzt die Zahl der Segmente.
 */
const S = () => TUNING.storm.strike;

interface Mark { mesh: THREE.Mesh; edge: THREE.Mesh; glow: THREE.Mesh; shade: THREE.Mesh; t: number; on: boolean; x: number; y: number; z: number; /** Warnzeit (s) */ w: number }
interface Ring { mesh: THREE.Mesh; t: number }
interface Arc { life: number; time: number; first: number; count: number }
interface Scorch { mesh: THREE.Mesh; t: number }
/** Stufe 3 Funkenflug: Glutstück auf dem Bogen von (x, y, z) nach (tx, ty, tz) */
interface Ember { mesh: THREE.Mesh; t: number; time: number; x: number; y: number; z: number; tx: number; ty: number; tz: number }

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
  /** Stufe 3: dunkle Kontrastkante hinter jedem Segment (normale Mischung) */
  private edges: THREE.InstancedMesh;
  private rings: Ring[] = [];
  /** Stufe 3: Abdunkeln vor dem Einschlag 0..1 (Spiel → Himmel) */
  gloom = 0;
  private arcs: Arc[] = [];
  private segMax = 96;
  private segNext = 0;
  /** je Segment: Bogen-Index (Abklingen) und Grundhelligkeit */
  private segArc: Int16Array;
  private scorches: Scorch[] = [];
  private scorchNext = 0;
  private embers: Ember[] = [];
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
    // M7 8.2: 4 Blitzmale (Blitzruf des Sturmträgers = 3 zugleich, dazu ein gewöhnlicher Blitz)
    for (let i = 0; i < 4; i++) {
      const mesh = new THREE.Mesh(ring, markMat());
      mesh.visible = false; mesh.renderOrder = 7;
      // dunkle Unterlage (Kontrast vor hellem Boden/Himmel)
      const edge = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: '#141a26', transparent: true, opacity: S().read.markEdge, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      edge.visible = false; edge.renderOrder = 6;
      const glow = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({ color: '#cfe6ff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }));
      glow.visible = false; glow.renderOrder = 7;
      // dunkler Schaft um das Vorleuchten: hebt die Säule auch vor hellem Himmel ab
      const shade = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({ color: '#18202e', transparent: true, opacity: 0, depthWrite: false, side: THREE.BackSide, fog: false }));
      shade.visible = false; shade.renderOrder = 6;
      this.group.add(mesh, edge, glow, shade);
      this.marks.push({ mesh, edge, glow, shade, t: 0, on: false, x: 0, y: 0, z: 0, w: 0 });
    }
    // Segmente: Einheits-Prisma entlang y (0..1), Breite über die Skalierung; Helligkeit über die Instanzfarbe (additiv)
    const seg = new THREE.CylinderGeometry(1, 1, 1, 4, 1, true);
    seg.translate(0, 0.5, 0);
    this.segs = new THREE.InstancedMesh(seg, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }), this.segMax);
    this.segs.frustumCulled = false;
    this.segs.count = this.segMax;
    this.segs.renderOrder = 8;
    this.edges = new THREE.InstancedMesh(seg, new THREE.MeshBasicMaterial({ color: '#10141f', transparent: true, opacity: S().read.edgeOpacity, depthWrite: false, fog: false }), this.segMax);
    this.edges.frustumCulled = false;
    this.edges.count = this.segMax;
    this.edges.renderOrder = 7;
    this.segArc = new Int16Array(this.segMax).fill(-1);
    for (let i = 0; i < this.segMax; i++) { this.segs.setMatrixAt(i, this.m.makeScale(0, 0, 0)); this.segs.setColorAt(i, this.col.setRGB(0, 0, 0)); this.edges.setMatrixAt(i, this.m); }
    // Leuchtring am Boden (Einschlag)
    const ringGeo = new THREE.RingGeometry(0.82, 1, 24);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const mesh = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#bfe4ff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }));
      mesh.visible = false; mesh.renderOrder = 7;
      this.group.add(mesh);
      this.rings.push({ mesh, t: -1 });
    }
    for (let i = 0; i < 12; i++) this.arcs.push({ life: 0, time: 1, first: 0, count: 0 });
    const scorchGeo = new THREE.CircleGeometry(1, 12);
    scorchGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < S().scorchPool; i++) {
      const mesh = new THREE.Mesh(scorchGeo, new THREE.MeshBasicMaterial({ color: '#1d1a1c', transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      mesh.visible = false;
      this.group.add(mesh);
      this.scorches.push({ mesh, t: -1 });
    }
    // Funkenflug: Glutstücke (eigene Form: kleiner Doppelkegel, warm, nebelfrei)
    // Runde 17 (?art=neu): Glutstück als weicher Lichtstern (additiv, auslaufend) statt Doppelkegel
    const fxa = artHooks.fx?.();
    const emberGeo: THREE.BufferGeometry = fxa ? fxa.sparkStar(0.6) : new THREE.OctahedronGeometry(0.28, 0);
    const emberMat = fxa ? fxa.tracerMaterial('#ffb066') : new THREE.MeshBasicMaterial({ color: '#ffb066', fog: false, toneMapped: false });
    for (let i = 0; i < TUNING.storm.gust.embers.pool; i++) {
      const mesh = new THREE.Mesh(emberGeo, emberMat);
      mesh.visible = false;
      this.group.add(mesh);
      this.embers.push({ mesh, t: -1, time: 1, x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0 });
    }
    this.group.add(this.edges, this.segs);
    scene.add(this.group);
  }

  /** Blitzmal beginnt am Endziel (x, y = Boden/Sockel-Oberkante, z) */
  warn(x: number, y: number, z: number, w: number = S().warn) {
    const k = this.marks.find((q) => !q.on) ?? this.marks[0];
    k.on = true; k.t = 0; k.x = x; k.y = y; k.z = z; k.w = w;
    k.mesh.position.set(x, y + 0.12, z);
    k.edge.position.set(x, y + 0.08, z);
    k.glow.position.set(x, y, z);
    k.shade.position.set(x, y, z);
    k.mesh.visible = true; k.edge.visible = true; k.glow.visible = true; k.shade.visible = true;
  }

  /** Blitzmal am Ort beenden (Einschlag) */
  private endMark(x: number, z: number) {
    for (const k of this.marks) if (k.on && Math.abs(k.x - x) < 0.01 && Math.abs(k.z - z) < 0.01) { k.on = false; k.mesh.visible = false; k.edge.visible = false; k.glow.visible = false; k.shade.visible = false; }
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
    {
      const rg = this.rings.find((q) => q.t < 0) ?? this.rings[0];
      rg.t = 0; rg.mesh.position.set(x, (ground ? y : top) + 0.15, z); rg.mesh.visible = true;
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
  chain(pts: readonly number[], rnd: () => number, time: number = TUNING.combat.rod.chain.arcTime) {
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
      this.polyline(n + 1, 0.09, time + h * 0.05, 1 - h * 0.15);
    }
  }

  /** Funkenflug (Stufe 3): Glutstück fliegt in time s auf einem flachen Bogen nach Lee */
  ember(x: number, y: number, z: number, tx: number, ty: number, tz: number, time: number) {
    const e = this.embers.find((q) => q.t < 0);
    if (!e) return;
    e.t = 0; e.time = Math.max(0.05, time); e.x = x; e.y = y; e.z = z; e.tx = tx; e.ty = ty; e.tz = tz;
    e.mesh.visible = true;
    e.mesh.position.set(x, y, z);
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
      this.sc.set(width * S().read.edgeWidth, len, width * S().read.edgeWidth);
      this.m.compose(this.v, this.q, this.sc);
      this.edges.setMatrixAt(s, this.m);
      arc.count++;
    }
    this.segs.instanceMatrix.needsUpdate = true;
    this.edges.instanceMatrix.needsUpdate = true;
    if (this.segs.instanceColor) this.segs.instanceColor.needsUpdate = true;
  }

  /** je Bild: Blitzmale pulsieren (Echtzeit-Puls, Simulationszeit-Fortschritt), Bögen verblassen, Brandflecken vergehen */
  update(simDt: number, realT: number, dimFlashes: boolean) {
    const R = S().markRadius, RD = S().read;
    let gl = 0;
    for (const k of this.marks) {
      if (!k.on) continue;
      const W = k.w;
      // Abdunkeln in den letzten gloomLead s vor dem Einschlag
      gl = Math.max(gl, Math.min(1, Math.max(0, (k.t - (W - RD.gloomLead)) / RD.gloomLead)));
      k.t += simDt;
      const u = Math.min(1, k.t / W);
      // zieht sich zusammen und blinkt schneller – sitzt immer am Endziel
      const pulse = 0.5 + 0.5 * Math.sin(realT * (6 + 14 * u) * Math.PI);
      k.mesh.scale.setScalar(R * (1.6 - 0.6 * u) * (1 + 0.06 * pulse));
      k.mesh.rotation.y = realT * 1.5;
      k.edge.scale.setScalar(R * (1.6 - 0.6 * u) * 1.18);
      k.edge.rotation.y = k.mesh.rotation.y;
      (k.mesh.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.4 * pulse;
      k.glow.scale.set(1 + u, S().glowHeight, 1 + u);
      (k.glow.material as THREE.MeshBasicMaterial).opacity = (dimFlashes ? 0.05 : 0.1) * u * (0.7 + 0.3 * pulse);
      k.shade.scale.set((1 + u) * 1.9, S().glowHeight, (1 + u) * 1.9);
      (k.shade.material as THREE.MeshBasicMaterial).opacity = RD.edgeOpacity * 0.45 * u;
      if (k.t > W + 0.5) { k.on = false; k.mesh.visible = false; k.edge.visible = false; k.glow.visible = false; k.shade.visible = false; }
    }
    // nach dem Einschlag rasch zurück (kein Pumpen)
    this.gloom = gl > this.gloom ? gl : Math.max(gl, this.gloom - simDt * 6);
    for (const rg of this.rings) {
      if (rg.t < 0) continue;
      rg.t += simDt;
      const u = rg.t / RD.ringTime;
      if (u >= 1) { rg.t = -1; rg.mesh.visible = false; continue; }
      rg.mesh.scale.setScalar(RD.ringRadius * (0.35 + 0.65 * Math.sqrt(u)));
      (rg.mesh.material as THREE.MeshBasicMaterial).opacity = (dimFlashes ? 0.45 : 0.9) * (1 - u);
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
        if (a.life <= 0) { this.segs.setMatrixAt(s, this.m.makeScale(0, 0, 0)); this.edges.setMatrixAt(s, this.m); this.segArc[s] = -1; }
        else {
          // Flackern: zwei Helligkeitsstufen (kein Vollbild-Aufhellen)
          const fl = f * (0.75 + 0.25 * Math.sin(realT * 90 + k));
          this.segs.setColorAt(s, this.col.setRGB(0.85 * fl, 0.93 * fl, 1.2 * fl));
        }
      }
      dirty = true;
    }
    if (dirty) { this.segs.instanceMatrix.needsUpdate = true; this.edges.instanceMatrix.needsUpdate = true; if (this.segs.instanceColor) this.segs.instanceColor.needsUpdate = true; }
    for (const e of this.embers) {
      if (e.t < 0) continue;
      e.t += simDt;
      if (e.t >= e.time) { e.t = -1; e.mesh.visible = false; continue; }
      const u = e.t / e.time;
      e.mesh.position.set(e.x + (e.tx - e.x) * u, e.y + (e.ty - e.y) * u + Math.sin(u * Math.PI) * 2.5, e.z + (e.tz - e.z) * u);
      e.mesh.rotation.set(realT * 9, realT * 7, 0);
      e.mesh.scale.setScalar(1 - 0.4 * u);
    }
    for (const sc of this.scorches) {
      if (sc.t < 0) continue;
      sc.t -= simDt;
      if (sc.t <= 0) { sc.t = -1; sc.mesh.visible = false; continue; }
      (sc.mesh.material as THREE.MeshBasicMaterial).opacity = 0.55 * Math.min(1, sc.t / (S().scorchTime * 0.5));
    }
  }

  /** alles aus (Laden, Missionswechsel) */
  clear() {
    for (const k of this.marks) { k.on = false; k.mesh.visible = false; k.edge.visible = false; k.glow.visible = false; k.shade.visible = false; }
    for (const a of this.arcs) a.life = 0;
    for (let i = 0; i < this.segMax; i++) { this.segs.setMatrixAt(i, this.m.makeScale(0, 0, 0)); this.edges.setMatrixAt(i, this.m); this.segArc[i] = -1; }
    this.segs.instanceMatrix.needsUpdate = true;
    this.edges.instanceMatrix.needsUpdate = true;
    for (const rg of this.rings) { rg.t = -1; rg.mesh.visible = false; }
    this.gloom = 0;
    for (const sc of this.scorches) { sc.t = -1; sc.mesh.visible = false; }
    for (const e of this.embers) { e.t = -1; e.mesh.visible = false; }
  }
}
