import * as THREE from 'three/webgpu';
import { fbm as fbm2, makeNoise2D, rng } from '../core/math';
import { ISLAND_RIM_Y, type IslandData } from '../world/island';
import { ART, ART_STATS, tris } from './config';
import { Kit, chamferBox, taperTube, type MatKey } from './kit';
import { artMaterial, artMaterials } from './materials';
import { hash2, mixn, smooth } from './noise';

const hashN = (a: number, b: number, seed: number) => hash2(a, b, seed);

/**
 * M8 Inselstück im neuen Stil: dichte Grasdecke mit Überhang, Erdkante mit Wurzelfäden, darunter ein Felskegel aus
 * überhängenden Schichtstufen mit senkrechten Rissen und Moos auf den Absätzen. Die Form folgt exakt dem Collider-Gerüst
 * der bisherigen Insel (data.rockVertices) – Spielverhalten unverändert, nur die Darstellung ist neu.
 */

/** Gerüst der Unterseite aus den Collider-Daten: Randring + Schichten, je 48 Punkte */
const SEG0 = 48;

interface Under { skel: Float32Array; layers: number; depth: number }
const UNDER = new WeakMap<IslandData, Under>();

export function artIsland(data: IslandData, seed: number) {
  // Ferninseln des Himmels (createSky: Seeds ab 1000) bekommen die halbe Auflösung (Fern-LOD)
  const far = seed >= 1000;
  const A = far ? { ...ART.island, rings: 10, segs: 48, underSub: 1, underLayerSub: 2 } : ART.island;
  const noise = makeNoise2D(seed + 101);
  const mesh = data.group.children[0] as THREE.Mesh;

  // ---------- Oberseite ----------
  const R = A.rings, S = A.segs;
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  const tG = ART.tile.grass;
  const push = (x: number, y: number, z: number, c: number[]) => { pos.push(x, y, z); uv.push(x / tG, z / tG); col.push(c[0], c[1], c[2]); };
  const tintAt = (x: number, z: number, rim: number) => {
    const n = fbm2(noise, x * 0.05 + 3, z * 0.05 - 7, 3);
    const k = 0.9 + n * 0.25;
    // trockener/üppiger, zur Kante hin erdiger und dunkler
    return [k * mixn(1, 0.92, rim), k * mixn(1.02, 0.86, rim), k * mixn(0.95, 0.75, rim)];
  };
  push(0, data.heightAt(0, 0), 0, tintAt(0, 0, 0));
  for (let i = 1; i <= R + 1; i++) {
    for (let j = 0; j < S; j++) {
      const a = (j / S) * Math.PI * 2;
      const e = data.edge(a);
      if (i === R + 1) {
        // Grasüberhang über die Kante (nur Darstellung)
        const x = Math.cos(a) * (e + 0.32), z = Math.sin(a) * (e + 0.32);
        push(x, ISLAND_RIM_Y - 0.1, z, tintAt(x, z, 1));
        continue;
      }
      const rr = (i / R) * e;
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      const y = i === R ? ISLAND_RIM_Y : data.heightAt(x, z);
      push(x, y, z, tintAt(x, z, smooth(0.86, 1, i / R)));
    }
  }
  const ring = (i: number) => 1 + (i - 1) * S;
  for (let j = 0; j < S; j++) idx.push(0, ring(1) + ((j + 1) % S), ring(1) + j);
  for (let i = 1; i <= R; i++) for (let j = 0; j < S; j++) {
    const a = ring(i) + j, b = ring(i) + ((j + 1) % S), c = ring(i + 1) + j, d = ring(i + 1) + ((j + 1) % S);
    idx.push(a, b, c, b, d, c);
  }
  const top = new THREE.BufferGeometry();
  top.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  top.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  top.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  top.setIndex(idx);
  top.computeVertexNormals();
  mesh.geometry.dispose();
  mesh.geometry = top;
  mesh.material = artMaterial('grass');

  // ---------- Erdkante + Felskegel ----------
  const skel = data.rockVertices;
  const layers = skel.length / 3 / SEG0 - 1;
  const depth = -Math.min(...Array.from({ length: SEG0 }, (_, j) => skel[(layers * SEG0 + j) * 3 + 1]));
  UNDER.set(data, { skel, layers, depth });
  const sub = A.underSub, lsub = A.underLayerSub;
  const cols = SEG0 * sub;
  const sk = (L: number, j: number, k: number) => skel[(L * SEG0 + (((j % SEG0) + SEG0) % SEG0)) * 3 + k];
  /** Punkt des Collider-Gerüsts bei Schichtindex f (0 = Rand) und Spalte c (Feinraster), bilinear */
  const at = (f: number, c: number, out: number[]) => {
    const L = Math.min(layers - 1, Math.floor(f)), t = f - L;
    const j = Math.floor(c / sub), s = c / sub - j;
    for (let k = 0; k < 3; k++) {
      const a = mixn(sk(L, j, k), sk(L, j + 1, k), s), b = mixn(sk(L + 1, j, k), sk(L + 1, j + 1, k), s);
      out[k] = mixn(a, b, t);
    }
  };
  const up: number[] = [], uuv: number[] = [], ucol: number[] = [], uidx: number[] = [];
  const nU = Math.max(2, Math.round((Math.PI * 2 * data.radius * 0.7) / ART.tile.rock));
  const tR = ART.tile.rock, tS = ART.tile.soil;
  // Zeilen: 3 Erdzeilen (Überhang → zurückweichend), dann Felszeilen bis zur Spitze
  const f0 = Math.min(0.6, 0.9 / Math.max(1, depth / layers));
  const rowsF: number[] = [];
  for (let k = 0; k <= layers * lsub; k++) { const f = f0 + (layers - f0) * (k / (layers * lsub)); rowsF.push(f); }
  const tmp = [0, 0, 0];
  const soilRows: [number, number][] = [[0.32, ISLAND_RIM_Y - 0.1], [0.26, -0.3], [0.1, -0.62]];
  const rowCount = soilRows.length + rowsF.length;
  for (let r = 0; r < rowCount; r++) {
    for (let c = 0; c <= cols; c++) {
      const a = (c / cols) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      let x: number, y: number, z: number, shade = 1;
      let u: number, v: number;
      if (r < soilRows.length) {
        const e = data.edge(a) + soilRows[r][0] + (noise(c * 0.7, r) - 0.5) * 0.1;
        x = ca * e; z = sa * e; y = soilRows[r][1];
        u = (a / (Math.PI * 2)) * Math.round((Math.PI * 2 * data.radius) / tS); v = y / tS;
        shade = 0.9 - r * 0.08;
      } else {
        const f = rowsF[r - soilRows.length];
        at(f, c % cols, tmp);
        x = tmp[0]; y = tmp[1]; z = tmp[2];
        const rad = Math.hypot(x, z);
        const t = smooth(0, 1, -y / depth);
        // Schichtstufen: oben steht jede Lage vor, nach unten weicht sie zurück (Absatz mit Moos, Unterschnitt im Schatten)
        // Felsblöcke: Umfang in Blöcke (~3 m) geteilt; jeder Block versetzt die Schichtstufen und steht etwas vor/zurück
        const bc = (a * data.radius) / 3.1;
        const L0 = Math.floor(-y / A.strataH);
        const bi = Math.floor(bc + (L0 % 2) * 0.5);
        const bh = hashN(bi, L0, seed), bh2 = hashN(bi, 7, seed);
        const s = -y / A.strataH + (bh2 - 0.5) * 0.7 + (fbm2(noise, a * 1.5, 1.3, 2) - 0.5) * 0.5;
        const fr = s - Math.floor(s);
        const ledge = A.ledge * (smooth(0, 0.06, fr) * Math.pow(1 - fr, 1.2) - 0.3);
        const fb = bc + (L0 % 2) * 0.5 - bi;
        const joint = smooth(0.1, 0.0, Math.min(fb, 1 - fb)) * 0.3;
        const block = (bh - 0.5) * 0.5;
        // tiefe senkrechte Risse (selten, scharf)
        const cr = Math.abs(fbm2(noise, a * 5, y * 0.04 + 40, 3) * 2 - 1);
        const crev = A.crevice * smooth(0.12, 0.0, cr);
        const det = (fbm2(noise, a * 8, y * 0.3, 2) - 0.5) * 0.18;
        const ledgeAll = ledge + block - joint;
        const k = Math.min(1, rad / (data.radius * 0.5));
        const disp = (ledgeAll - crev + det) * k * (1 - t * 0.5);
        const nr = Math.max(0.03, rad + disp);
        if (rad > 1e-4) { x *= nr / rad; z *= nr / rad; }
        u = (a / (Math.PI * 2)) * nU; v = y / tR;
        shade = (0.74 + 0.26 * smooth(-0.3, 0.4, disp / Math.max(0.2, A.ledge))) * (0.92 + bh * 0.16) * mixn(1.08, 0.78, t) * (1 - 0.18 * smooth(0.6, 1, fr));
      }
      up.push(x, y, z); uuv.push(u, v);
      const w = 0.94 + noise(c * 0.37, r * 0.53) * 0.12;
      ucol.push(shade * w, shade * w * 0.98, shade * w * 0.95);
    }
  }
  const W = cols + 1;
  const soilIdx: number[] = [];
  for (let r = 0; r < rowCount - 1; r++) for (let c = 0; c < cols; c++) {
    const a = r * W + c, b = a + 1, cc = a + W, d = cc + 1;
    (r < soilRows.length - 1 ? soilIdx : uidx).push(a, b, cc, b, d, cc);
  }
  const under = new THREE.BufferGeometry();
  under.setAttribute('position', new THREE.Float32BufferAttribute(up, 3));
  under.setAttribute('uv', new THREE.Float32BufferAttribute(uuv, 2));
  under.setAttribute('color', new THREE.Float32BufferAttribute(ucol, 3));
  under.setIndex([...soilIdx, ...uidx]);
  under.computeVertexNormals();
  under.addGroup(0, soilIdx.length, 0);
  under.addGroup(soilIdx.length, uidx.length, 1);
  const underMesh = new THREE.Mesh(under, [artMaterial('soil'), artMaterial('rock')]);
  underMesh.receiveShadow = true;
  underMesh.castShadow = false;
  underMesh.name = 'art:under';
  mesh.add(underMesh);
  ART_STATS[`insel ${seed} oben`] = tris(top);
  ART_STATS[`insel ${seed} unten`] = tris(under);
}

/** Höhe der Unterseite unter dem Punkt im Abstand d (Richtung a) – für Wurzeln; grob aus dem Gerüst */
function underY(data: IslandData, a: number, d: number): number {
  const U = UNDER.get(data);
  if (!U) return -data.radius * 0.35 * (1 - d / data.radius);
  const j = Math.round((a / (Math.PI * 2)) * SEG0);
  for (let L = 1; L <= U.layers; L++) {
    const k = ((L * SEG0 + (((j % SEG0) + SEG0) % SEG0)) * 3);
    const r = Math.hypot(U.skel[k], U.skel[k + 2]);
    if (r <= d) return U.skel[k + 1];
  }
  return -U.depth;
}

// ---------- Bewuchs ----------

const LEAF_TINTS = ['#9ad85a', '#b8e06a', '#84c862', '#f2bf52'];
let shared: { trunks: THREE.BufferGeometry[]; crowns: Map<string, THREE.BufferGeometry>; rocks: { geometry: THREE.BufferGeometry; keys: MatKey[] }[]; tuft: THREE.BufferGeometry; tuftMat: THREE.Material } | null = null;

function treeShape(k: number) {
  const r = rng(500 + k * 17);
  const n = makeNoise2D(900 + k);
  // Stamm: S-Schwung, Wurzelanläufe, zwei Äste in die Krone
  const kit = new Kit(70 + k);
  const bend = (r() - 0.5) * 0.5;
  const path: THREE.Vector3[] = [], radii: number[] = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    path.push(new THREE.Vector3(Math.sin(t * Math.PI) * bend * 0.4, -0.25 + t * 2.4, Math.sin(t * Math.PI * 1.3) * bend * 0.25));
    radii.push(mixn(0.2, 0.07, Math.pow(t, 0.7)) * (i === 0 ? 1.25 : 1));
  }
  kit.add(taperTube(path, radii, 9), 'bark', { uv: 'keep', tint: '#d8cbbb' });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + r();
    const p = [new THREE.Vector3(0, 0.25, 0), new THREE.Vector3(Math.cos(a) * 0.35, 0.02, Math.sin(a) * 0.35), new THREE.Vector3(Math.cos(a) * 0.62, -0.18, Math.sin(a) * 0.62)];
    kit.add(taperTube(p, [0.13, 0.08, 0.03], 6), 'bark', { uv: 'keep', tint: '#cdbfae' });
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + r() * 1.5;
    const y0 = 1.1 + r() * 0.5;
    const p = [new THREE.Vector3(path[5].x, y0, path[5].z), new THREE.Vector3(Math.cos(a) * 0.45, y0 + 0.5, Math.sin(a) * 0.45), new THREE.Vector3(Math.cos(a) * 0.8, y0 + 1.05, Math.sin(a) * 0.8)];
    kit.add(taperTube(p, [0.09, 0.06, 0.025], 6), 'bark', { uv: 'keep', tint: '#d8cbbb' });
  }
  const trunk = kit.finish({ ground: 0 }).geometry;
  // Kronen-Blobs (lokal um den Kronenmittelpunkt)
  const blobs: [number, number, number, number][] = [[0, 0, 0, 1.05]];
  const m = 6 + Math.floor(r() * 3);
  for (let i = 0; i < m; i++) {
    const a = (i / m) * Math.PI * 2 + r() * 0.6;
    const d = 0.55 + r() * 0.4, y = (r() - 0.35) * 0.9;
    blobs.push([Math.cos(a) * d, y, Math.sin(a) * d, 0.48 + r() * 0.3]);
  }
  blobs.push([(r() - 0.5) * 0.3, 0.75, (r() - 0.5) * 0.3, 0.62]);
  const blobGeo = (seed: number, detail: number) => {
    const g = new THREE.IcosahedronGeometry(1, detail);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const s = 1 + (n(x * 2.1 + seed, z * 2.1 + y * 1.7) - 0.5) * 0.38;
      p.setXYZ(i, x * s, y * s * 0.85, z * s);
    }
    g.computeVertexNormals();
    return g;
  };
  return { trunk, blobs, blobGeo };
}

function crownGeo(shape: ReturnType<typeof treeShape>, tint: string): THREE.BufferGeometry {
  const kit = new Kit(3);
  shape.blobs.forEach(([x, y, z, s], i) => kit.add(shape.blobGeo(i * 3.1, i === 0 ? 2 : 1), 'leaves', { pos: [x, y, z], scale: [s, s, s], tint, vary: 0.1 }));
  const { geometry } = kit.finish({ ground: null, aoScale: 0.9 });
  // Licht von oben: Kronenoberseite heller und wärmer, Unterseite kühl-dunkel
  geometry.computeBoundingBox();
  const bb = geometry.boundingBox!;
  const P = geometry.attributes.position, Cc = geometry.attributes.color;
  for (let i = 0; i < P.count; i++) {
    const t = (P.getY(i) - bb.min.y) / (bb.max.y - bb.min.y);
    const k = mixn(0.68, 1.12, Math.pow(t, 0.8));
    Cc.setXYZ(i, Cc.getX(i) * k * mixn(0.9, 1.05, t), Cc.getY(i) * k, Cc.getZ(i) * k * mixn(1.05, 0.9, t));
  }
  return geometry;
}

function rockGeo(k: number) {
  const n = makeNoise2D(300 + k);
  const g = new THREE.IcosahedronGeometry(0.62, 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const s = 1 + (n(x * 3 + k, z * 3 + y * 2) - 0.5) * 0.5;
    p.setXYZ(i, x * s, Math.max(-0.2, y * s * 0.8), z * s);
  }
  g.computeVertexNormals();
  const kit = new Kit(k);
  kit.add(g, 'rock', { uv: 'box', vary: 0.1 });
  return kit.finish({ ground: -0.15 });
}

function tuftGeo() {
  // Grasbüschel: 7 gebogene, spitz zulaufende Halme, Farbe dunkel (Fuß) → hell (Spitze)
  const pos: number[] = [], col: number[] = [], nrm: number[] = [];
  const r = rng(44);
  for (let i = 0; i < 6; i++) {
    const a = r() * Math.PI * 2, lean = 0.08 + r() * 0.18, h = 0.16 + r() * 0.2, w = 0.022;
    const dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx;
    const ox = (r() - 0.5) * 0.22, oz = (r() - 0.5) * 0.22;
    const pts = [0, 0.5, 1].map((t) => [ox + dx * lean * t * t, h * t, oz + dz * lean * t * t]);
    const quad = (p0: number[], p1: number[], w0: number, w1: number, c0: number, c1: number) => {
      const v = [[p0[0] - px * w0, p0[1], p0[2] - pz * w0], [p0[0] + px * w0, p0[1], p0[2] + pz * w0], [p1[0] + px * w1, p1[1], p1[2] + pz * w1], [p1[0] - px * w1, p1[1], p1[2] - pz * w1]];
      const cs = [c0, c0, c1, c1];
      for (const t of [0, 1, 2, 0, 2, 3]) { pos.push(...v[t]); const c = cs[t]; col.push(0.33 * c, 0.48 * c, 0.17 * c); nrm.push(dx * 0.4, 0.9, dz * 0.4); }
    };
    quad(pts[0], pts[1], w, w * 0.7, 0.6, 1.0);
    quad(pts[1], pts[2], w * 0.7, 0.002, 1.0, 1.35);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

function getShared() {
  if (shared) return shared;
  const shapes = [0, 1, 2].map(treeShape);
  const crowns = new Map<string, THREE.BufferGeometry>();
  shapes.forEach((s, k) => LEAF_TINTS.forEach((t, c) => crowns.set(`${k}:${c}`, crownGeo(s, t))));
  shared = {
    trunks: shapes.map((s) => s.trunk), crowns,
    rocks: [0, 1, 2].map(rockGeo),
    tuft: tuftGeo(),
    tuftMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }),
  };
  return shared;
}

/**
 * Ersatz für decorateIsland mit identischer Zufallsfolge: gleiche Plätze, Größen und Drehungen (Collider unverändert),
 * dazu Wurzeln an der Unterseite und Grasbüschel (beides ohne Collider, als Kinder des Insel-Meshes).
 */
export function artDecorate(data: IslandData, seed: number, avoid: { x: number; z: number; r: number }[], opts: { count?: number; roots?: number; crowns?: THREE.Mesh[] } = {}): { x: number; z: number }[] {
  const r = rng(seed);
  const D = getShared();
  const free = (x: number, z: number) => avoid.every((a) => Math.hypot(x - a.x, z - a.z) > a.r);
  const placedAt: { x: number; z: number }[] = [];
  const barkMat = artMaterial('bark'), leafMat = artMaterial('leaves');
  let placed = 0, tries = 0;
  const count = opts.count ?? 22;
  while (placed < count && tries++ < 400) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * data.radius * 0.72;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (!free(x, z)) continue;
    const y = data.heightAt(x, z);
    if (r() < 0.7) {
      const tree = new THREE.Group();
      const s = 0.6 + r() * 0.6;
      const ci = Math.floor(r() * LEAF_TINTS.length);
      const crownRot = r() * 6;
      const shape = Math.floor(Math.abs(Math.sin(x * 12.9898 + z * 78.233)) * 43758.5453) % 3;
      const trunk = new THREE.Mesh(D.trunks[shape], barkMat);
      const crown = new THREE.Mesh(D.crowns.get(`${shape}:${ci}`)!, leafMat);
      crown.position.y = 2.45; crown.rotation.y = crownRot;
      tree.add(trunk, crown);
      opts.crowns?.push(crown);
      tree.scale.setScalar(s); tree.position.set(x, y - 0.05, z); tree.rotation.y = r() * 6;
      trunk.castShadow = crown.castShadow = true; trunk.receiveShadow = crown.receiveShadow = true;
      data.group.add(tree);
    } else {
      const k = Math.floor(Math.abs(Math.sin(x * 4.1 + z * 7.3)) * 1000) % 3;
      const rk = D.rocks[k];
      const rock = new THREE.Mesh(rk.geometry, artMaterials(rk.keys));
      rock.scale.set(0.6 + r(), 0.4 + r() * 0.6, 0.6 + r());
      rock.position.set(x, y, z); rock.rotation.set(r() * 0.3, r() * 6, r() * 0.3);
      rock.castShadow = true; rock.receiveShadow = true;
      data.group.add(rock);
    }
    placed++;
    placedAt.push({ x, z });
  }

  const host = data.group.children[0];
  // Wurzeln: hängen aus dem Fels, gebogen, mit Seitenwurzeln
  const kit = new Kit(seed + 3);
  const nRoots = Math.round((opts.roots ?? 26) * 1.3);
  for (let i = 0; i < nRoots; i++) {
    const a = r() * Math.PI * 2, d = data.radius * (0.3 + r() * 0.55);
    const len = 2 + r() * 6;
    const y0 = underY(data, a, d) + 0.4;
    const ox = Math.cos(a), oz = Math.sin(a);
    const path: THREE.Vector3[] = [], radii: number[] = [];
    const sw = (r() - 0.5) * 1.2, r0 = 0.14 + r() * 0.12;
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      path.push(new THREE.Vector3(ox * (d + t * 0.6) + Math.sin(t * 3 + i) * sw * t, y0 - t * len, oz * (d + t * 0.6) + Math.cos(t * 2.5 + i) * sw * t));
      radii.push(mixn(r0, 0.012, Math.pow(t, 0.8)));
    }
    kit.add(taperTube(path, radii, 5), 'wood', { uv: 'keep', tint: '#b89878', occlude: false, wear: 0 });
    if (r() < 0.6) {
      const p = path[2];
      const side = [p.clone(), p.clone().add(new THREE.Vector3((r() - 0.5) * 0.8, -len * 0.25, (r() - 0.5) * 0.8)), p.clone().add(new THREE.Vector3((r() - 0.5) * 1.2, -len * 0.45, (r() - 0.5) * 1.2))];
      kit.add(taperTube(side, [radii[2] * 0.6, radii[2] * 0.35, 0.01], 4), 'wood', { uv: 'keep', tint: '#b89878', occlude: false, wear: 0 });
    }
  }
  if (!kit.empty) {
    const roots = kit.finish({ ground: null });
    const rm = new THREE.Mesh(roots.geometry, artMaterials(roots.keys));
    rm.name = 'art:roots';
    ART_STATS[`insel ${seed} wurzeln`] = tris(roots.geometry);
    host.add(rm);
  }

  // Grasbüschel (eine Instanz-Zeichnung) – Fläche + dichter Saum an der Kante
  const area = Math.PI * data.radius * data.radius * 0.8;
  const nT = Math.round((area / 100) * ART.island.tuftsPer100 + Math.PI * 2 * data.radius * ART.island.fringePerM);
  const tufts = new THREE.InstancedMesh(D.tuft, D.tuftMat, nT);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
  const rr = rng(seed + 77);
  let k = 0;
  for (let i = 0; i < nT * 3 && k < nT; i++) {
    const a = rr() * Math.PI * 2;
    const rim = i % 2 === 0;
    const edge = data.edge(a);
    const d = rim ? edge - 0.15 - rr() * 1.2 : Math.sqrt(rr()) * edge * 0.92;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (!free(x, z)) continue;
    const y = d > edge - 0.05 ? ISLAND_RIM_Y : data.heightAt(x, z);
    const s = rim ? 0.9 + rr() * 0.8 : 0.6 + rr() * 0.7;
    m.compose(p.set(x, y - 0.03, z), q.setFromEuler(e.set(0, rr() * 6, 0)), sc.set(s, s * (0.8 + rr() * 0.5), s));
    tufts.setMatrixAt(k++, m);
  }
  tufts.count = k;
  ART_STATS[`insel ${seed} gras`] = tris(D.tuft) * k;
  ART_STATS['baum (stamm+krone)'] = tris(D.trunks[0]) + tris(D.crowns.get('0:0')!);
  ART_STATS['fels'] = tris(D.rocks[0].geometry);
  tufts.receiveShadow = true;
  tufts.name = 'art:tufts';
  host.add(tufts);
  // Kantenbrocken: einzelne gefaste Steine im Erdsaum
  const kb = new Kit(seed + 9);
  for (let i = 0; i < Math.round(data.radius * 0.8); i++) {
    const a = rr() * Math.PI * 2, e2 = data.edge(a) + 0.18;
    const s = 0.25 + rr() * 0.4;
    kb.add(chamferBox(s * 1.4, s, s * 1.1, s * 0.25), 'rock', { pos: [Math.cos(a) * e2, -0.35 - rr() * 0.2, Math.sin(a) * e2], rot: [rr() * 0.5, -a, rr() * 0.4] });
  }
  if (!kb.empty) {
    const st = kb.finish({ ground: null });
    host.add(new THREE.Mesh(st.geometry, artMaterials(st.keys)));
  }
  return placedAt;
}
