import * as THREE from 'three/webgpu';
import { ART, ART_RUNTIME } from './config';
import { mixn, smooth } from './noise';

/**
 * M8 Baukasten: gefaste Formen, Drechselprofile, verjüngte Röhren. Teile werden je Material gesammelt, bekommen Box-/Zylinder-UVs
 * in Metern (Holzmaserung folgt der Längsachse), eine Tönung je Teil, helle Abnutzung an Kanten und eine Vertex-Verdeckung aus
 * Nachbarteilen und Boden. Ergebnis: eine Geometrie mit Gruppen je Material (ein Zeichenaufruf je Material).
 */

export type MatKey = 'grass' | 'wood' | 'stone' | 'brass' | 'iron' | 'canvas' | 'rope' | 'bark' | 'leaves' | 'soil' | 'rock' | 'stoneRough' | 'glow' | 'terrain' | 'plain' | 'stoneBlock';
export type V3 = [number, number, number];
type UvMode = 'box' | 'cyl' | 'keep';

export interface PartOpts {
  pos?: V3; rot?: V3; scale?: V3;
  /** zusätzliche Matrix (nach pos/rot/scale) */
  m?: THREE.Matrix4;
  /** Farbtönung (multipliziert die Textur), Standard weiß */
  tint?: string;
  /** zufällige Helligkeitsstreuung ± (Standard 0,08) */
  vary?: number;
  uv?: UvMode;
  /** Längsachse der Maserung im Teil (Standard: längste Ausdehnung) */
  grain?: 0 | 1 | 2;
  /** wirft Verdeckung auf andere Teile (Standard ja) */
  occlude?: boolean;
  /** Kantenabnutzung 0..1 (Standard je Material) */
  wear?: number;
}

interface Bucket { pos: number[]; nrm: number[]; uv: number[]; col: number[]; part: number[]; edge: number[] }
interface Sphere { x: number; y: number; z: number; r: number; part: number }

const WEAR: Record<MatKey, number> = { grass: 0, wood: 1, stone: 0.8, brass: 0.6, iron: 0.5, canvas: 0.2, rope: 0, bark: 0.2, leaves: 0, soil: 0, rock: 0.4, stoneRough: 0.8, glow: 0, terrain: 0, plain: 0.3, stoneBlock: 0.8 };
const TILE: Record<MatKey, number> = { ...ART.tile, stoneRough: 1.2, glow: 1, terrain: ART.tile.grass, plain: 1 };

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const _n3 = new THREE.Matrix3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _c = new THREE.Color();

/** einfacher deterministischer Zufall je Baukasten */
function mulberry(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export class Kit {
  private buckets = new Map<MatKey, Bucket>();
  private spheres: Sphere[] = [];
  private part = 0;
  readonly rnd: () => number;
  constructor(seed = 1) { this.rnd = mulberry(seed); }

  add(geo: THREE.BufferGeometry, mat: MatKey, o: PartOpts = {}): this {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (!g.attributes.normal) g.computeVertexNormals();
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    g.computeBoundingBox();
    const bb = g.boundingBox!;
    const ext = [bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z];
    const grain = o.grain ?? (ext[0] >= ext[1] && ext[0] >= ext[2] ? 0 : ext[1] >= ext[2] ? 1 : 2);
    _e.set(...(o.rot ?? [0, 0, 0]));
    _q.setFromEuler(_e);
    _m.compose(_p.set(...(o.pos ?? [0, 0, 0])), _q, _s.set(...(o.scale ?? [1, 1, 1])));
    if (o.m) _m.premultiply(o.m);
    _n3.getNormalMatrix(_m);
    const mode = o.uv ?? 'box';
    const tile = TILE[mat];
    const du = this.rnd() * 7, dv = this.rnd() * 7;
    const vary = o.vary ?? 0.08;
    const k = 1 + (this.rnd() * 2 - 1) * vary;
    _c.set(o.tint ?? '#ffffff');
    const tr = _c.r * k, tg = _c.g * k, tb = _c.b * k;
    let b = this.buckets.get(mat);
    if (!b) { b = { pos: [], nrm: [], uv: [], col: [], part: [], edge: [] }; this.buckets.set(mat, b); }
    const id = ++this.part;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      const nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i);
      let u = 0, v = 0;
      if (mode === 'keep' && U) { u = U.getX(i); v = U.getY(i); }
      else if (mode === 'cyl' && Math.abs(ny) < 0.75) { u = Math.atan2(x, z) * Math.max(0.05, Math.hypot(x, z)); v = y; }
      else {
        const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
        // Fläche senkrecht zur dominanten Normalenachse; v entlang der Maserung, wenn sie in der Fläche liegt
        const c = [x, y, z];
        const dom = ax >= ay && ax >= az ? 0 : ay >= az ? 1 : 2;
        const a1 = (dom + 1) % 3, a2 = (dom + 2) % 3;
        if (a1 === grain) { v = c[a1]; u = c[a2]; } else { v = c[a2]; u = c[a1]; }
      }
      b.uv.push(u / tile + du, v / tile + dv);
      _v.set(x, y, z).applyMatrix4(_m);
      b.pos.push(_v.x, _v.y, _v.z);
      _w.set(nx, ny, nz).applyMatrix3(_n3).normalize();
      b.nrm.push(_w.x, _w.y, _w.z);
      b.col.push(tr, tg, tb);
      b.part.push(id);
      // Kante: Normale nicht achsparallel (Fasen, Rundungen) → abgegriffen hell
      b.edge.push((1 - Math.max(Math.abs(nx), Math.abs(ny), Math.abs(nz))) * (o.wear ?? WEAR[mat]));
    }
    if (o.occlude !== false) {
      // Verdecker: Kugeln entlang der längsten Achse
      const order = [0, 1, 2].sort((p, q) => ext[q] - ext[p]);
      const long = ext[order[0]], r = Math.max(0.02, (ext[order[1]] + ext[order[2]]) / 4);
      const n = Math.max(1, Math.min(8, Math.round(long / (2 * r))));
      const sc = Math.max(...(o.scale ?? [1, 1, 1]).map(Math.abs));
      for (let j = 0; j < n; j++) {
        const t = n === 1 ? 0.5 : j / (n - 1);
        const c = [(bb.min.x + bb.max.x) / 2, (bb.min.y + bb.max.y) / 2, (bb.min.z + bb.max.z) / 2];
        c[order[0]] = mixn([bb.min.x, bb.min.y, bb.min.z][order[0]] + r, [bb.max.x, bb.max.y, bb.max.z][order[0]] - r, t);
        _v.set(c[0], c[1], c[2]).applyMatrix4(_m);
        this.spheres.push({ x: _v.x, y: _v.y, z: _v.z, r: r * sc * (n === 1 ? Math.min(1.6, long / (2 * r)) : 1), part: id });
      }
    }
    if (g !== geo) g.dispose();
    geo.dispose();
    return this;
  }

  /** zusätzlicher Verdecker (z. B. ein Nachbarteil, das in einer anderen Geometrie liegt) */
  occluder(x: number, y: number, z: number, r: number): this { this.spheres.push({ x, y, z, r, part: -1 }); return this; }

  get empty() { return this.buckets.size === 0; }

  /**
   * Zusammenführen: Verdeckung, Kantenabnutzung, Bodenschmutz. ground = Bodenhöhe (lokal) für Kontaktschatten, null = keiner.
   * Rückgabe: Geometrie mit Gruppen und die Materialschlüssel je Gruppe.
   */
  finish(o: { ground?: number | null; aoScale?: number } = {}): { geometry: THREE.BufferGeometry; keys: MatKey[] } {
    const ground = o.ground === undefined ? 0 : o.ground;
    let total = 0;
    for (const b of this.buckets.values()) total += b.pos.length / 3;
    const pos = new Float32Array(total * 3), nrm = new Float32Array(total * 3), uv = new Float32Array(total * 2), col = new Float32Array(total * 3);
    const geo = new THREE.BufferGeometry();
    const keys: MatKey[] = [];
    const S = this.spheres, A = ART.ao, str = A.strength * (o.aoScale ?? 1);
    let off = 0;
    for (const [key, b] of this.buckets) {
      const n = b.pos.length / 3;
      pos.set(b.pos, off * 3); nrm.set(b.nrm, off * 3); uv.set(b.uv, off * 2);
      for (let i = 0; i < n; i++) {
        const px = b.pos[i * 3], py = b.pos[i * 3 + 1], pz = b.pos[i * 3 + 2];
        const nx = b.nrm[i * 3], ny = b.nrm[i * 3 + 1], nz = b.nrm[i * 3 + 2];
        let occ = 0;
        const me = b.part[i];
        for (let s = 0; s < S.length; s++) {
          const q = S[s];
          if (q.part === me) continue;
          const dx = q.x - px, dy = q.y - py, dz = q.z - pz;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > q.r * q.r * 36) continue;
          const d = Math.sqrt(d2) + 1e-4;
          const cos = (dx * nx + dy * ny + dz * nz) / d;
          if (cos <= 0) continue;
          occ += cos * Math.min(1, (q.r * q.r) / d2);
        }
        let ao = Math.max(A.min, 1 - occ * str);
        ao *= 0.82 + 0.18 * (ny * 0.5 + 0.5);
        let dirt = 0;
        if (ground !== null) {
          const h = py - ground;
          ao *= mixn(A.ground, 1, smooth(0, 0.9, h));
          dirt = smooth(0.5, 0, h) * 0.45;
        }
        const wear = 1 + b.edge[i] * ART.edgeWear * 3;
        const j = (off + i) * 3;
        col[j] = (b.col[i * 3] * wear * ao) * (1 - dirt) + 0.32 * dirt * ao;
        col[j + 1] = (b.col[i * 3 + 1] * wear * ao) * (1 - dirt) + 0.25 * dirt * ao;
        col[j + 2] = (b.col[i * 3 + 2] * wear * ao) * (1 - dirt) + 0.17 * dirt * ao;
      }
      geo.addGroup(off, n, keys.length);
      keys.push(key);
      off += n;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    this.buckets.clear(); this.spheres = []; this.part = 0;
    return { geometry: geo, keys };
  }
}

// ---------- Formen ----------

/** Quader mit Fase b an allen Kanten (44 Dreiecke, harte Normalen, die Fase fängt Licht). Mittelpunkt im Ursprung. */
export function chamferBox(w: number, h: number, d: number, b = 0.03): THREE.BufferGeometry {
  // Touch-Sparstufe (Runde 4): feine Fasen (≤ 2 cm) sind auf dem Handy nicht zu sehen – schlichter Quader (12 statt 44 Dreiecke)
  if (ART_RUNTIME.touch && b <= 0.02) { const g = new THREE.BoxGeometry(w, h, d); g.deleteAttribute('uv'); return g; }
  const H = [w / 2, h / 2, d / 2];
  b = Math.min(b, H[0] * 0.45, H[1] * 0.45, H[2] * 0.45);
  const pos: number[] = [], nrm: number[] = [];
  // Eckpunkt der Hauptfläche a an der Ecke s
  const V = (a: number, s: number[]) => [0, 1, 2].map((k) => (k === a ? s[k] * H[k] : s[k] * (H[k] - b)));
  const face = (pts: number[][], n: number[]) => {
    const l = Math.hypot(n[0], n[1], n[2]);
    const nn = [n[0] / l, n[1] / l, n[2] / l];
    const tri = (a: number[], b2: number[], c: number[]) => {
      const ux = b2[0] - a[0], uy = b2[1] - a[1], uz = b2[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      const flip = cx * nn[0] + cy * nn[1] + cz * nn[2] < 0;
      const t = flip ? [a, c, b2] : [a, b2, c];
      for (const p of t) { pos.push(p[0], p[1], p[2]); nrm.push(nn[0], nn[1], nn[2]); }
    };
    tri(pts[0], pts[1], pts[2]);
    if (pts.length === 4) tri(pts[0], pts[2], pts[3]);
  };
  for (let a = 0; a < 3; a++) for (const sa of [-1, 1]) {
    const o1 = (a + 1) % 3, o2 = (a + 2) % 3;
    const c = (s1: number, s2: number) => { const s = [0, 0, 0]; s[a] = sa; s[o1] = s1; s[o2] = s2; return V(a, s); };
    const n = [0, 0, 0]; n[a] = sa;
    face([c(-1, -1), c(1, -1), c(1, 1), c(-1, 1)], n);
  }
  for (let a = 0; a < 3; a++) for (let cA = a + 1; cA < 3; cA++) for (const sa of [-1, 1]) for (const sc of [-1, 1]) {
    const e = 3 - a - cA;
    const s = (se: number) => { const q = [0, 0, 0]; q[a] = sa; q[cA] = sc; q[e] = se; return q; };
    const n = [0, 0, 0]; n[a] = sa; n[cA] = sc;
    face([V(a, s(-1)), V(a, s(1)), V(cA, s(1)), V(cA, s(-1))], n);
  }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const s = [sx, sy, sz];
    face([V(0, s), V(1, s), V(2, s)], s);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  return g;
}

/** Drechselprofil um die y-Achse aus (r, y)-Paaren; Fasen entstehen durch nahe Profilpunkte. */
export function lathe(profile: [number, number][], segs = 16, phiStart = 0, phiLength = Math.PI * 2): THREE.BufferGeometry {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(0.0001, r), y)), segs, phiStart, phiLength);
}

/** Zylinder mit gefasten Kanten (Mitte im Ursprung, Achse y). */
export function bevelCyl(r: number, h: number, b = 0.03, segs = 16, r2 = r): THREE.BufferGeometry {
  const hh = h / 2;
  return lathe([[0, -hh], [r2 - b, -hh], [r2, -hh + b], [r, hh - b], [r - b, hh], [0, hh]], segs);
}

/** Verjüngte Röhre entlang eines Pfads (Radien je Punkt). UV: u rundum (m), v entlang (m). */
export function taperTube(path: THREE.Vector3[], radii: number[], sides = 6, capEnd = true): THREE.BufferGeometry {
  const pos: number[] = [], nrm: number[] = [], uv: number[] = [], idx: number[] = [];
  const n = path.length;
  const T = new THREE.Vector3(), Nn = new THREE.Vector3(), B = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let along = 0;
  let prevN: THREE.Vector3 | null = null;
  for (let i = 0; i < n; i++) {
    const a = path[Math.max(0, i - 1)], c = path[Math.min(n - 1, i + 1)];
    T.subVectors(c, a).normalize();
    if (!prevN) { Nn.crossVectors(T, Math.abs(T.y) > 0.9 ? _w.set(1, 0, 0) : up).normalize(); prevN = Nn.clone(); }
    else { Nn.copy(prevN).sub(_v.copy(T).multiplyScalar(prevN.dot(T))).normalize(); prevN.copy(Nn); }
    B.crossVectors(T, Nn).normalize();
    if (i > 0) along += path[i].distanceTo(path[i - 1]);
    const r = radii[i];
    for (let k = 0; k <= sides; k++) {
      const t = (k / sides) * Math.PI * 2;
      const cx = Math.cos(t), sy = Math.sin(t);
      const nx = Nn.x * cx + B.x * sy, ny = Nn.y * cx + B.y * sy, nz = Nn.z * cx + B.z * sy;
      pos.push(path[i].x + nx * r, path[i].y + ny * r, path[i].z + nz * r);
      nrm.push(nx, ny, nz);
      uv.push((k / sides) * Math.PI * 2 * Math.max(r, 0.05), along);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) {
    const a = i * (sides + 1) + k, b = a + sides + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  if (capEnd) {
    const c = pos.length / 3;
    const last = path[n - 1];
    pos.push(last.x, last.y, last.z); nrm.push(T.x, T.y, T.z); uv.push(0, along);
    for (let k = 0; k < sides; k++) { const a = (n - 1) * (sides + 1) + k; idx.push(a, a + 1, c); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** gerade Stange a→b (gefaster Zylinder) */
export function rodBetween(kit: Kit, a: V3, b: V3, r: number, mat: MatKey, o: PartOpts = {}, segs = 8) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz);
  const g = bevelCyl(r, len, Math.min(r * 0.3, 0.02), segs);
  g.translate(0, len / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / len, dy / len, dz / len));
  g.applyQuaternion(q);
  g.translate(a[0], a[1], a[2]);
  return kit.add(g, mat, { uv: 'box', grain: Math.abs(dy) >= Math.abs(dx) && Math.abs(dy) >= Math.abs(dz) ? 1 : Math.abs(dx) >= Math.abs(dz) ? 0 : 2, ...o });
}
