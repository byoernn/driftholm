import * as THREE from 'three/webgpu';
import type RAPIER_NS from '@dimforge/rapier3d-compat';
import { TUNING, type NodeId } from '../config/tuning';
import type { Voyage } from '../systems/voyage';
import { legDef } from '../systems/voyage';
import type { IslandData } from './island';
import { edgeGap } from '../systems/geometry';

const DEG = Math.PI / 180;

/** Collider einer Ankerinsel mit seiner Lage relativ zur Inselmitte (gesetzt wird immer `lokal + Lage`, wie beim Aufbau). */
interface AnchorCollider { c: RAPIER_NS.Collider; lx: number; ly: number; lz: number }

/** Eine Ankerinsel (4.5): vorab gebaut, versteckt statt entsorgt (kein Ruckeln beim Anlegen). */
export interface Anchor {
  id: NodeId;
  data: IslandData;
  /** Endlage am Ankerplatz */
  readonly dock: THREE.Vector3;
  /** aktuelle Lage */
  readonly pos: THREE.Vector3;
  present: boolean;
  collidersOn: boolean;
  colliders: AnchorCollider[];
  edgeGap: number;
}

/** Punkt (Relikt-/Fundort) auf einer Ankerinsel: lokale Lage + ursprüngliche Weltlage am Ankerplatz (bitgleich). */
interface AnchoredPoint { p: { x: number; y: number; z: number; hidden?: boolean }; anchor: Anchor; lx: number; ly: number; lz: number; x0: number; y0: number; z0: number }

/** Richtung (Polarwinkel, Grad) in den Bereich ± approachMaxDeg um den Ankerplatz klemmen – Ankerinseln kreuzen nie die Heimatinsel. */
export function clampDir(deg: number): number {
  const K = TUNING.travel.dock;
  let d = deg - K.angleDeg;
  d = ((d + 540) % 360) - 180;
  return K.angleDeg + Math.max(-K.approachMaxDeg, Math.min(K.approachMaxDeg, d));
}

/** Kurs des laufenden Teilstücks (Grad; Gegenrichtung bei Fahrt b→a) */
export function tripHeading(v: Voyage): number {
  const tr = v.trip;
  if (!tr) return 0;
  const h = legDef(tr.leg).heading;
  return tr.dir === 1 ? h : h + 180;
}

/**
 * Ankerplatz (4.5): genau eine Ankerinsel am Platz, während des Übergangs die alte und die neue. Collider sind elternlose statische
 * Collider, die per setTranslation mitwandern und ab `colliderDrop` Kantenabstand abgeschaltet werden.
 */
export class AnchorPlace {
  readonly anchors = new Map<NodeId, Anchor>();
  /** dieselben Ankerinseln als Liste (Schleifen je Schritt ohne Iterator-Objekte) */
  private readonly list: Anchor[] = [];
  private points: AnchoredPoint[] = [];
  /** Verschiebung dieses Schritts der Ankerinsel, auf der die Figur steht (für das Mitnehmen) */
  private readonly prev = new THREE.Vector3();
  /** true, wenn sich in diesem Schritt eine Ankerinsel bewegt hat (Kronen neu zentrieren) */
  moved = false;
  private readonly tv = { x: 0, y: 0, z: 0 };

  constructor(private homeEdge: (a: number) => number) {}

  add(id: NodeId, data: IslandData, dock: THREE.Vector3, edgeGap: number): Anchor {
    const a: Anchor = { id, data, dock: dock.clone(), pos: dock.clone(), present: true, collidersOn: true, colliders: [], edgeGap };
    this.anchors.set(id, a);
    this.list.push(a);
    return a;
  }

  /** Collider registrieren (lokal = Lage relativ zur Inselmitte am Ankerplatz). */
  collider(a: Anchor, c: RAPIER_NS.Collider, lx: number, ly: number, lz: number) { a.colliders.push({ c, lx, ly, lz }); }

  /** Relikt-/Fundort an eine Ankerinsel hängen (Weltlage zum Bauzeitpunkt = am Ankerplatz). */
  attach(a: Anchor, p: { x: number; y: number; z: number; hidden?: boolean }) {
    this.points.push({ p, anchor: a, lx: p.x - a.dock.x, ly: p.y - a.dock.y, lz: p.z - a.dock.z, x0: p.x, y0: p.y, z0: p.z });
  }

  /** Ankerinsel, über der (x, z) liegt (nur anwesende), sonst null */
  at(x: number, z: number): Anchor | null {
    for (let i = 0; i < this.list.length; i++) {
      const a = this.list[i];
      if (!a.present) continue;
      const lx = x - a.pos.x, lz = z - a.pos.z;
      if (Math.hypot(lx, lz) <= a.data.edge(Math.atan2(lz, lx))) return a;
    }
    return null;
  }

  /** Boden der Ankerinsel an (x, z) oder null */
  groundAt(x: number, z: number): number | null {
    const a = this.at(x, z);
    return a ? a.data.heightAt(x - a.pos.x, z - a.pos.z) + a.pos.y : null;
  }

  /**
   * Lagen aus dem Reisezustand setzen (fester Schritt, nach voyage.step und vor world.step). player: Figur-Lage (Füße);
   * Rückgabe: Verschiebung der Ankerinsel unter der Figur (sonst 0) in `out`.
   */
  update(v: Voyage, player: { x: number; y: number; z: number } | null, out: THREE.Vector3) {
    out.set(0, 0, 0);
    this.moved = false;
    const K = TUNING.travel.dock;
    const tr = v.trip;
    const under = player ? this.at(player.x, player.z) : null;
    let underOk = false;
    if (under && player) {
      const g = under.data.heightAt(player.x - under.pos.x, player.z - under.pos.z) + under.pos.y;
      underOk = player.y > g - 1 && player.y < g + 3;
    }
    if (under) this.prev.copy(under.pos);
    const hOut = tr ? clampDir(tripHeading(v) + 180) * DEG : 0;
    const hIn = tr ? clampDir(tripHeading(v)) * DEG : 0;
    for (let i = 0; i < this.list.length; i++) {
      const a = this.list[i];
      let off = -1, dir = 0;
      if (!tr) { if (a.id === v.node) off = 0; }
      else if (a.id === tr.from && tr.away < K.spawnDistance) { off = tr.away; dir = hOut; }
      else if (a.id === tr.to) { const r = v.remaining(); if (r < K.spawnDistance) { off = r; dir = hIn; } }
      const present = off >= 0;
      if (present !== a.present) { a.present = present; a.data.group.visible = present; this.moved = true; }
      if (!present) { if (a.collidersOn) this.setColliders(a, false); continue; }
      const x = a.dock.x + Math.cos(dir) * off, z = a.dock.z + Math.sin(dir) * off;
      if (x !== a.pos.x || z !== a.pos.z) {
        a.pos.set(x, a.dock.y, z);
        a.data.group.position.copy(a.pos);
        this.moved = true;
        for (let k = 0; k < a.colliders.length; k++) {
          const c = a.colliders[k];
          this.tv.x = c.lx + a.pos.x; this.tv.y = c.ly + a.pos.y; this.tv.z = c.lz + a.pos.z;
          c.c.setTranslation(this.tv);
        }
      }
      // Collider nur nahe am Ankerplatz (echter Kantenabstand, auch bei schräger Ab-/Anfahrt)
      const on = off === 0 || edgeGap(a.pos.x, a.pos.z, this.homeEdge, a.data.edge) < K.colliderDrop;
      if (on !== a.collidersOn) this.setColliders(a, on);
    }
    if (under && underOk && under.present) out.subVectors(under.pos, this.prev);
    for (let i = 0; i < this.points.length; i++) {
      const q = this.points[i];
      const a = q.anchor;
      q.p.hidden = !a.present;
      if (a.pos.x === a.dock.x && a.pos.z === a.dock.z) { q.p.x = q.x0; q.p.y = q.y0; q.p.z = q.z0; }
      else { q.p.x = a.pos.x + q.lx; q.p.y = a.pos.y + q.ly; q.p.z = a.pos.z + q.lz; }
    }
  }

  private setColliders(a: Anchor, on: boolean) {
    a.collidersOn = on;
    for (let i = 0; i < a.colliders.length; i++) a.colliders[i].c.setEnabled(on);
  }
}

/** M7 4.2/4.4: Sturm-Anteil der Windlinien – vom Spiel je Bild gesetzt (ein Objekt, keine Allokation) */
export interface StreakStorm {
  /** Regen-Streifen (Anzahl, 0 = aus) und Richtung, AUS der es weht (Grad) */
  rain: number; fromDeg: number;
  /** Schlierenwand: Fortschritt 0..1 über die Vorwarnung (< 0 = aus) und Schubrichtung (Einheitsvektor xz, nach Lee) */
  wall: number; ux: number; uz: number;
}

/**
 * Fahrtwind-Linien (4.3): eine InstancedMesh aus schmalen Streifen um die Heimatinsel, nur bei v > minSpeed. M7: derselbe Pool trägt
 * die Regen-Streifen (schräg, nach storm.rain) und die Schlierenwand der Böen-Vorwarnung (storm.gust.streakWall Linien) – +0 Draw Calls.
 * Helligkeit je Instanz über die Instanzfarbe (additiv: Farbe = Deckkraft).
 */
export class TravelStreaks {
  private mesh: THREE.InstancedMesh;
  private mat: THREE.MeshBasicMaterial;
  private p: Float32Array;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly qRain = new THREE.Quaternion();
  private readonly qWall = new THREE.Quaternion();
  private readonly qTilt = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private readonly v = new THREE.Vector3();
  private readonly c = new THREE.Color();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly fwd = new THREE.Vector3(0, 0, 1);
  private n: number;
  /** Instanzen: Fahrtwind [0, n), Regen [n, n + nRain), Wand [n + nRain, n + nRain + nWall) */
  private nRain: number;
  private nWall: number;
  private alpha = 0;
  private rainAlpha = 0;
  private rainFrom = NaN;
  /** M6 Bewegung reduzieren: Windlinien schwächer (Faktor auf die Deckkraft) */
  opacityMul = 1;
  /** M6 Effektdichte: Anteil der gezeichneten Windlinien */
  density = 1;
  /** Debug: zuletzt gezeichnete Regen-/Wand-Linien */
  rainShown = 0;
  wallShown = 0;

  constructor(scene: THREE.Scene, touch: boolean) {
    const S = TUNING.travel.visual.streaks, R = TUNING.storm.rain;
    this.n = touch ? S.countTouch : S.count;
    this.nRain = Math.max(...(touch ? R.countTouch : R.count));
    this.nWall = TUNING.storm.gust.streakWall;
    const total = this.n + this.nRain + this.nWall;
    const geo = new THREE.PlaneGeometry(1, 0.06);
    this.mat = new THREE.MeshBasicMaterial({ color: '#fffaf0', transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.mesh = new THREE.InstancedMesh(geo, this.mat, total);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    for (let i = 0; i < total; i++) this.mesh.setColorAt(i, this.c.setScalar(0));
    this.p = new Float32Array(total * 3);
    let seed = 7;
    const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < this.n; i++) {
      this.p[i * 3] = (r() - 0.5) * S.area * 2;
      this.p[i * 3 + 1] = S.height[0] + r() * (S.height[1] - S.height[0]);
      this.p[i * 3 + 2] = (r() - 0.5) * S.area * 2;
    }
    // Regen: Lage im selben Kasten; Wand: Querlage (−0,5..0,5) und Höhe je Linie
    const W = TUNING.storm.gust;
    for (let i = this.n; i < total; i++) {
      this.p[i * 3] = (r() - 0.5) * S.area * 2;
      this.p[i * 3 + 1] = i < this.n + this.nRain ? S.height[0] + r() * (S.height[1] - S.height[0]) : W.wallHeight[0] + r() * (W.wallHeight[1] - W.wallHeight[0]);
      this.p[i * 3 + 2] = i < this.n + this.nRain ? (r() - 0.5) * S.area * 2 : r() - 0.5;
    }
    scene.add(this.mesh);
  }

  /** Windlinien sichtbar (Debug-API) */
  get visible(): boolean { return this.mesh.visible; }

  private colorsDirty = false;
  private setC(i: number, k: number) { this.mesh.setColorAt(i, this.c.setScalar(k)); this.colorsDirty = true; }

  /** speed m/s, heading Grad (Kurs; Linien ziehen entgegen), dt Simulationszeit; storm: Regen und Schlierenwand (M7) */
  update(speed: number, headingDeg: number, dt: number, realDt: number, storm?: StreakStorm) {
    const S = TUNING.travel.visual.streaks;
    const want = speed > S.minSpeed ? Math.min(1, (speed - S.minSpeed) / 4 + 0.4) : 0;
    this.alpha += (want - this.alpha) * Math.min(1, realDt * 2);
    const rainWant = storm && storm.rain > 0 ? 1 : 0;
    this.rainAlpha += (rainWant - this.rainAlpha) * Math.min(1, realDt / TUNING.storm.blendTime * 3);
    const wallOn = !!storm && storm.wall >= 0;
    const travelOn = this.alpha >= 0.01, rainOn = this.rainAlpha >= 0.01;
    if (!travelOn && !rainOn && !wallOn) { if (this.mesh.visible) this.mesh.visible = false; this.rainShown = 0; this.wallShown = 0; return; }
    this.mesh.visible = true;
    this.colorsDirty = false;
    // Fahrtwind
    const nT = Math.max(1, Math.round(this.n * this.density));
    const kT = travelOn ? 0.35 * this.alpha * this.opacityMul : 0;
    const h = headingDeg * DEG, dx = -Math.cos(h), dz = -Math.sin(h);
    const A = S.area;
    this.q.setFromAxisAngle(this.up, -h);
    for (let i = 0; i < this.n; i++) {
      if (i >= nT || !travelOn) { this.setC(i, 0); continue; }
      let x = this.p[i * 3] + dx * speed * 3 * dt, z = this.p[i * 3 + 2] + dz * speed * 3 * dt;
      if (x < -A) x += 2 * A; else if (x > A) x -= 2 * A;
      if (z < -A) z += 2 * A; else if (z > A) z -= 2 * A;
      this.p[i * 3] = x; this.p[i * 3 + 2] = z;
      this.v.set(x, this.p[i * 3 + 1], z);
      this.s.set(S.length, 1, 1);
      this.m.compose(this.v, this.q, this.s);
      this.mesh.setMatrixAt(i, this.m);
      this.setC(i, kT);
    }
    // Regen: schräg aus fromDeg, fällt mit fallSpeed (Effektdichte wirkt)
    const R = TUNING.storm.rain;
    const nR = storm ? Math.min(this.nRain, Math.round(storm.rain * this.density)) : 0;
    if (storm && storm.fromDeg !== this.rainFrom) {
      this.rainFrom = storm.fromDeg;
      // Streifen senkrecht (um z gedreht 90°), um slantDeg zur Lee-Seite geneigt, dann zur Windrichtung gedreht
      this.qTilt.setFromAxisAngle(this.fwd, Math.PI / 2 - R.slantDeg * DEG);
      this.qRain.setFromAxisAngle(this.up, -storm.fromDeg * DEG).multiply(this.qTilt);
    }
    const kR = 0.45 * this.rainAlpha * this.opacityMul;
    const H = S.height, fall = R.fallSpeed * dt, a = (storm?.fromDeg ?? 0) * DEG;
    const sx = -Math.cos(a) * Math.tan(R.slantDeg * DEG) * fall, sz = -Math.sin(a) * Math.tan(R.slantDeg * DEG) * fall;
    for (let j = 0; j < this.nRain; j++) {
      const i = this.n + j;
      if (j >= nR || !rainOn) { this.setC(i, 0); continue; }
      let x = this.p[i * 3] + sx, y = this.p[i * 3 + 1] - fall, z = this.p[i * 3 + 2] + sz;
      if (y < H[0]) y += H[1] - H[0];
      if (x < -A) x += 2 * A; else if (x > A) x -= 2 * A;
      if (z < -A) z += 2 * A; else if (z > A) z -= 2 * A;
      this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z;
      this.v.set(x, y, z);
      this.s.set(R.length, 1, 1);
      this.m.compose(this.v, this.qRain, this.s);
      this.mesh.setMatrixAt(i, this.m);
      this.setC(i, kR);
    }
    this.rainShown = rainOn ? nR : 0;
    // Schlierenwand: läuft quer über die Insel aus der Böenrichtung (Luv → Lee) während der Vorwarnung
    const G = TUNING.storm.gust;
    let shownW = 0;
    if (wallOn) this.qWall.setFromAxisAngle(this.up, -Math.atan2(storm!.uz, storm!.ux));
    for (let j = 0; j < this.nWall; j++) {
      const i = this.n + this.nRain + j;
      if (!wallOn) { this.setC(i, 0); continue; }
      const st = storm!, t = Math.max(0, Math.min(1, st.wall));
      const along = -G.wallStart + (G.wallStart - G.wallEnd) * t + (j % 3) * 2.5;
      const lat = this.p[i * 3 + 2] * G.wallSpan;
      this.v.set(st.ux * along - st.uz * lat, this.p[i * 3 + 1], st.uz * along + st.ux * lat);
      this.s.set(S.length * 1.6, 1.6, 1);
      this.m.compose(this.v, this.qWall, this.s);
      this.mesh.setMatrixAt(i, this.m);
      // ein- und ausblenden über die Vorwarnung
      this.setC(i, 0.6 * Math.min(1, t * 5, (1 - t) * 4 + 0.15) * Math.max(0.5, this.opacityMul));
      shownW++;
    }
    this.wallShown = shownW;
    this.mesh.count = this.n + this.nRain + this.nWall;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.colorsDirty && this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

/** Scheinbarer Wind (4.3): Mittel aus wind.fromDeg und Fahrtwind (aus Kursrichtung), Gewicht apparentWindMix · v/vFull. */
export function apparentWindDeg(speed: number, headingDeg: number): number {
  const W = TUNING.wind.fromDeg * DEG;
  const k = TUNING.travel.visual.apparentWindMix * Math.min(1, speed / TUNING.travel.drive.full.speed);
  if (k <= 0) return TUNING.wind.fromDeg;
  const h = headingDeg * DEG;
  const x = Math.cos(W) * (1 - k) + Math.cos(h) * k, z = Math.sin(W) * (1 - k) + Math.sin(h) * k;
  return Math.atan2(z, x) / DEG;
}

/**
 * M5 3.4/9.6: Passage-Kulisse (nur Mission 3): Felsnadeln, die aus dem Wolkenmeer **unter** der Insel ragen (Spitzen ≤ tipMax m,
 * seitlich side[0]–side[1] m – kreuzen keine Gegnerbahn), und zwei Torfelsen bei gateAt, die sich nach der Torwelle öffnen.
 * Lagen deterministisch aus dem Seed; Nadeln als eine InstancedMesh (ein Draw-Call), keine Allokationen je Bild.
 */
export class PassageScenery {
  private needles: THREE.InstancedMesh;
  private rocks: THREE.Group[] = [];
  /** Strecke (m), seitlicher Abstand (m, mit Vorzeichen), Spitzenhöhe, Höhe, Drehung je Nadel */
  private s: Float32Array; private side: Float32Array; private tip: Float32Array; private h: Float32Array; private yaw: Float32Array;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly sc = new THREE.Vector3();
  private readonly v = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private open = 0;
  readonly group = new THREE.Group();

  constructor(scene: THREE.Scene, touch: boolean) {
    const P = TUNING.travel.visual.passage;
    const n = touch ? P.needlesTouch : P.needles;
    const geo = new THREE.ConeGeometry(1, 1, 6, 3);
    geo.translate(0, -0.5, 0); // Spitze im Ursprung, Körper nach unten
    // grobe Facetten: Ringe leicht versetzt
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); const k = 1 + 0.18 * Math.sin(i * 2.3 + y * 7); pos.setX(i, pos.getX(i) * k); pos.setZ(i, pos.getZ(i) * k); }
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: P.color, flatShading: true, roughness: 0.95 });
    this.needles = new THREE.InstancedMesh(geo, mat, n);
    this.needles.frustumCulled = false;
    this.s = new Float32Array(n); this.side = new Float32Array(n); this.tip = new Float32Array(n); this.h = new Float32Array(n); this.yaw = new Float32Array(n);
    let seed = P.seed;
    const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const L = TUNING.missions.m3.length;
    for (let i = 0; i < n; i++) {
      this.s[i] = (i + r() * 0.8) / n * (L + P.span) - P.span / 2;
      this.side[i] = (r() < 0.5 ? -1 : 1) * (P.side[0] + r() * (P.side[1] - P.side[0]));
      this.tip[i] = P.tipMax - r() * P.tipSpread;
      this.h[i] = P.height[0] + r() * (P.height[1] - P.height[0]);
      this.yaw[i] = r() * Math.PI * 2;
    }
    this.group.add(this.needles);
    // Torfelsen: zwei hohe, schräge Pfeiler aus gestapelten Blöcken, warmer Schiefer mit Moosband
    const rockMat = new THREE.MeshStandardMaterial({ color: P.gateColor, flatShading: true, roughness: 0.9 });
    const moss = new THREE.MeshStandardMaterial({ color: '#6f8a4a', flatShading: true, roughness: 1 });
    for (const sgn of [-1, 1]) {
      const g = new THREE.Group();
      let y = P.gateBottom;
      for (let k = 0; y < P.gateTop; k++) {
        const hh = 9 + ((k * 37) % 5);
        const w = P.gateWidth * (1 - k * 0.07);
        const b = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), rockMat);
        // überlappende Blöcke (keine Lücken), leicht zur Durchfahrt geneigt
        b.scale.set(w, hh * 0.75, w * 0.85);
        b.position.set(-sgn * k * 0.8, y + hh * 0.5, (k % 2) * 1.2);
        b.rotation.set(0.08 * k, k * 0.7, -sgn * 0.04 * k);
        g.add(b);
        y += hh * 0.62;
      }
      const cap = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), moss);
      cap.scale.set(P.gateWidth * 0.6, 1.6, P.gateWidth * 0.5);
      cap.position.set(sgn * 5, y, 0);
      g.add(cap);
      g.userData.sgn = sgn;
      this.rocks.push(g);
      this.group.add(g);
    }
    this.group.visible = false;
    scene.add(this.group);
  }

  get visible() { return this.group.visible; }

  /** Lagen aus der Fahrt (nur Passage); dt Simulationszeit (Tor öffnet sich nach der Torwelle) */
  update(v: Voyage, dt: number) {
    const tr = v.trip;
    const on = !!tr && tr.passage;
    if (this.group.visible !== on) this.group.visible = on;
    if (!on) { this.open = 0; return; }
    const P = TUNING.travel.visual.passage;
    const h = tripHeading(v) * DEG, cx = Math.cos(h), cz = Math.sin(h);
    // seitlich = Kurs um 90° gedreht
    const sx = -cz, sz = cx;
    const n = this.s.length;
    for (let i = 0; i < n; i++) {
      const d = this.s[i] - tr!.dist;
      const far = d < -P.span || d > P.span;
      this.v.set(cx * d + sx * this.side[i], far ? -1e4 : this.tip[i], cz * d + sz * this.side[i]);
      this.q.setFromAxisAngle(this.up, this.yaw[i]);
      this.sc.set(this.h[i] * P.thickness, this.h[i], this.h[i] * P.thickness);
      this.m.compose(this.v, this.q, this.sc);
      this.needles.setMatrixAt(i, this.m);
    }
    this.needles.instanceMatrix.needsUpdate = true;
    // Torfelsen: seitlich ± gateSide bei gateAt; nach der Torwelle gleiten sie auseinander
    const target = tr!.gate === 2 ? 1 : 0;
    this.open += Math.sign(target - this.open) * Math.min(Math.abs(target - this.open), dt / P.gateOpenTime);
    const dg = TUNING.missions.m3.gateAt - tr!.dist;
    for (let i = 0; i < this.rocks.length; i++) {
      const g = this.rocks[i];
      const sgn = g.userData.sgn as number;
      const off = sgn * (P.gateSide + this.open * P.gateOpenDist);
      g.position.set(cx * dg + sx * off, 0, cz * dg + sz * off);
      g.rotation.y = -h + sgn * this.open * 0.15;
    }
  }
}
