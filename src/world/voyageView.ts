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

/** Fahrtwind-Linien (4.3): eine InstancedMesh aus schmalen Streifen um die Heimatinsel, nur bei v > minSpeed. */
export class TravelStreaks {
  private mesh: THREE.InstancedMesh;
  private mat: THREE.MeshBasicMaterial;
  private p: Float32Array;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private readonly v = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private n: number;
  private alpha = 0;

  constructor(scene: THREE.Scene, touch: boolean) {
    const S = TUNING.travel.visual.streaks;
    this.n = touch ? S.countTouch : S.count;
    const geo = new THREE.PlaneGeometry(1, 0.06);
    this.mat = new THREE.MeshBasicMaterial({ color: '#fffaf0', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.mesh = new THREE.InstancedMesh(geo, this.mat, this.n);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.p = new Float32Array(this.n * 3);
    let seed = 7;
    const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < this.n; i++) {
      this.p[i * 3] = (r() - 0.5) * S.area * 2;
      this.p[i * 3 + 1] = S.height[0] + r() * (S.height[1] - S.height[0]);
      this.p[i * 3 + 2] = (r() - 0.5) * S.area * 2;
    }
    scene.add(this.mesh);
  }

  /** Windlinien sichtbar (Debug-API) */
  get visible(): boolean { return this.mesh.visible; }

  /** speed m/s, heading Grad (Kurs; Linien ziehen entgegen), dt Simulationszeit */
  update(speed: number, headingDeg: number, dt: number, realDt: number) {
    const S = TUNING.travel.visual.streaks;
    const want = speed > S.minSpeed ? Math.min(1, (speed - S.minSpeed) / 4 + 0.4) : 0;
    this.alpha += (want - this.alpha) * Math.min(1, realDt * 2);
    if (this.alpha < 0.01) { if (this.mesh.visible) this.mesh.visible = false; return; }
    this.mesh.visible = true;
    this.mat.opacity = 0.35 * this.alpha;
    const h = headingDeg * DEG, dx = -Math.cos(h), dz = -Math.sin(h);
    const A = S.area;
    this.q.setFromAxisAngle(this.up, -h);
    for (let i = 0; i < this.n; i++) {
      let x = this.p[i * 3] + dx * speed * 3 * dt, z = this.p[i * 3 + 2] + dz * speed * 3 * dt;
      if (x < -A) x += 2 * A; else if (x > A) x -= 2 * A;
      if (z < -A) z += 2 * A; else if (z > A) z -= 2 * A;
      this.p[i * 3] = x; this.p[i * 3 + 2] = z;
      this.v.set(x, this.p[i * 3 + 1], z);
      this.s.set(S.length, 1, 1);
      this.m.compose(this.v, this.q, this.s);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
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
