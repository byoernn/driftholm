import * as THREE from 'three/webgpu';
import { fbm as fbm2, makeNoise2D, rng } from '../core/math';
import type { IslandData } from '../world/island';
import { buildTerrain, terrainCollider, terrainRes, terrainSpec } from './terrain';
import { ART, ART_STATS, tris } from './config';
import { Kit, chamferBox, taperTube, type MatKey } from './kit';
import { artMaterial, artMaterials } from './materials';
import { hash2, mixn, smooth } from './noise';


/**
 * M8 Inselstück im neuen Stil (Runde 2): Bruchstück einer Landschaft. Umriss mit Abbrüchen und Buchten, Oberseite mit Relief
 * (terrain.ts), an der Bruchkante eine senkrechte Wand mit sichtbarer Schichtfolge, darunter ein gebrochener Gesteinskörper mit
 * Lappen, Stufen, Höhlungen und mehreren Spitzen. Collider (Oberseite für die Figur, Fels für den Gleiter) werden aus denselben
 * Formen gebaut; `heightAt`/`edge`/`rimReach` der Insel zeigen auf die neue Form.
 */

const TAU = Math.PI * 2;

/** Tönung je Lage (multipliziert die neutrale Felstextur): warmbraun, grau-ocker, ocker, dunkelgrau, rotbraun, graubeige */
const BAND = [[0.66, 0.4, 0.26], [0.68, 0.66, 0.6], [0.8, 0.6, 0.34], [0.58, 0.58, 0.57], [0.6, 0.34, 0.25], [0.6, 0.56, 0.49]];
/** Gemeinsame Schichtfolge aller Inseln (lokale Höhe): Dicke und Farbe je Lage – Nachbarn zeigen dieselben Lagen */
const STRATA = (() => {
  const r = rng(4242);
  const out: { top: number; th: number; c: number }[] = [];
  let y = 3, last = -1;
  while (y > -160) {
    const th = 0.8 + r() * 2.1;
    let c = Math.floor(r() * BAND.length);
    if (c === last) c = (c + 1 + Math.floor(r() * (BAND.length - 1))) % BAND.length;
    out.push({ top: y, th, c }); last = c; y -= th;
  }
  return out;
})();
function stratum(y: number) {
  let lo = 0, hi = STRATA.length - 1;
  if (y >= STRATA[0].top) return { i: 0, fr: 0 };
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (STRATA[m].top >= y) lo = m; else hi = m - 1; }
  const L = STRATA[lo];
  return { i: lo, fr: Math.min(1, (L.top - y) / L.th) };
}

interface Body { profile: (a: number, d: number) => number }
const UNDER = new WeakMap<IslandData, Body>();

export function artIsland(data: IslandData, seed: number) {
  const far = seed >= 1000;
  const A = ART.island;
  const noise = makeNoise2D(seed + 101);
  const mesh = data.group.children[0] as THREE.Mesh;
  const oldDepth = -Math.min(...Array.from({ length: data.rockVertices.length / 3 }, (_, i) => data.rockVertices[i * 3 + 1]));

  // ---------- Form: Umriss + Relief, Collider der Oberseite ----------
  const T = buildTerrain(seed, data.radius, data.edge, data.heightAt, terrainRes(seed, data.radius));
  const spec = terrainSpec(seed, data.radius);
  data.edge = T.edge;
  data.heightAt = T.heightAt;
  const col = terrainCollider(T);
  data.colliderVertices = col.vertices;
  data.colliderIndices = col.indices;
  data.rimReach = (a0: number, halfWidth: number) => {
    const ux = Math.cos(a0), uz = Math.sin(a0);
    let best = 0;
    for (let j = 0; j < 360; j++) {
      const a = (j / 360) * TAU, e = T.edge(a), px = Math.cos(a) * e, pz = Math.sin(a) * e;
      if (px * ux + pz * uz > 0 && Math.abs(-px * uz + pz * ux) <= halfWidth + 0.5) best = Math.max(best, px * ux + pz * uz);
    }
    return best;
  };

  // ---------- Oberseite (gleiche Punkte wie der Collider) + Grasüberhang ----------
  const R = T.rings, S = T.segs;
  const pos: number[] = [], uv: number[] = [], colr: number[] = [];
  const tG = ART.tile.grass;
  const tint = (x: number, z: number, rim: number, h: number) => {
    const n = fbm2(noise, x * 0.05 + 3, z * 0.05 - 7, 3);
    const k = (0.9 + n * 0.25) * (0.94 + Math.min(0.12, Math.max(-0.1, (h - 0.6) * 0.05)));
    return [k * mixn(1, 0.92, rim), k * mixn(1.02, 0.86, rim), k * mixn(0.95, 0.75, rim)];
  };
  const V = col.vertices;
  for (let i = 0; i < V.length; i += 3) {
    const x = V[i], y = V[i + 1], z = V[i + 2];
    const d = Math.hypot(x, z) / T.edge(Math.atan2(z, x));
    pos.push(x, y, z); uv.push(x / tG, z / tG);
    const c = tint(x, z, smooth(0.9, 1, d), y); colr.push(c[0], c[1], c[2]);
  }
  const lip = pos.length / 3;
  for (let j = 0; j < S; j++) {
    const a = (j / S) * TAU, e = T.edge(a) + 0.32, x = Math.cos(a) * e, z = Math.sin(a) * e;
    pos.push(x, T.rimY(a) - 0.1, z); uv.push(x / tG, z / tG);
    const c = tint(x, z, 1, 0); colr.push(c[0] * 0.9, c[1] * 0.9, c[2] * 0.9);
  }
  const idx = Array.from(col.indices);
  const rimS = 1 + (R - 1) * S;
  for (let j = 0; j < S; j++) {
    const a = rimS + j, b = rimS + ((j + 1) % S), c = lip + j, d = lip + ((j + 1) % S);
    idx.push(a, b, c, b, d, c);
  }
  const top = new THREE.BufferGeometry();
  top.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  top.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  top.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  top.setIndex(idx);
  top.computeVertexNormals();
  mesh.geometry.dispose();
  mesh.geometry = top;
  mesh.material = artMaterial('terrain');

  // ---------- Gesteinskörper ----------
  const size = Math.min(1, Math.max(0.35, data.radius / 30));
  const D = oldDepth;
  const ringN = (n: (x: number, y: number) => number, a: number, k: number, o: number) => n(Math.cos(a) * k + o, Math.sin(a) * k + o);
  const rr = rng(seed + 555);
  const tipA = rr() * TAU, tipOff = data.radius * (0.12 + rr() * 0.2);
  const tipX = Math.cos(tipA) * tipOff, tipZ = Math.sin(tipA) * tipOff;
  const lobe = (a: number) => 0.5 + 1.5 * ringN(noise, a, 1.6, 21);
  const cliffH = (a: number) => (2.2 + 3.4 * ringN(noise, a, 3.1, 37)) * size + 0.6;
  const yTop = (a: number) => T.rimY(a) - 0.5;
  /** Körperpunkt ohne Verschiebung: Bruchwand (u < 0) bzw. Körper (u 0..1) */
  const bodyAt = (a: number, u: number, out: number[]) => {
    const e = T.edge(a), ca = Math.cos(a), sa = Math.sin(a);
    const y0 = yTop(a), y1 = y0 - cliffH(a);
    if (u < 0) { // Bruchwand: u -1..0
      const w = u + 1, r = e * (0.988 - 0.035 * w);
      out[0] = ca * r; out[1] = mixn(y0, y1, w); out[2] = sa * r; return;
    }
    const r = e * 0.953 * Math.pow(1 - u, lobe(a));
    const k = Math.pow(u, 1.6);
    out[0] = ca * r + tipX * k; out[1] = mixn(y1, -D, u); out[2] = sa * r + tipZ * k;
  };
  UNDER.set(data, {
    profile: (a, d) => {
      const e = T.edge(a);
      const y1 = yTop(a) - cliffH(a);
      const q = Math.min(1, d / (e * 0.953));
      const u = 1 - Math.pow(q, 1 / lobe(a));
      return mixn(y1, -D, u);
    },
  });

  /** Verschiebung der Felsoberfläche (Schichtstufen, Blöcke, Risse, Höhlungen) und Farbe */
  const tmp = [0, 0, 0];
  const rockVert = (x: number, y: number, z: number, cx: number, cz: number, scale: number, out: number[], cout: number[]) => {
    const dx = x - cx, dz = z - cz, rad = Math.hypot(dx, dz);
    const a = Math.atan2(dz, dx);
    const st = stratum(y + (ringN(noise, a, 4, 3) - 0.5) * 0.6);
    const L0 = st.i;
    const bc = (a * Math.max(rad, 1)) / 2.2;
    const bi = Math.floor(bc + (L0 % 2) * 0.5);
    const bh = hash2(bi, L0, seed), bh2 = hash2(bi, 7, seed);
    const fr = Math.min(1, Math.max(0, st.fr + (bh2 - 0.5) * 0.25));
    const ledge = A.ledge * (0.25 + 1.5 * hash2(L0, 3, 77)) * (smooth(0, 0.07, fr) * Math.pow(1 - fr, 1.2) - 0.3);
    const fb = bc + (L0 % 2) * 0.5 - bi;
    const joint = smooth(0.12, 0.0, Math.min(fb, 1 - fb)) * 0.45;
    const block = (bh - 0.5) * 0.8;
    const cr = Math.abs(fbm2(noise, a * 5, y * 0.04 + 40, 3) * 2 - 1);
    const crev = A.crevice * smooth(0.12, 0.0, cr);
    const hol = smooth(0.6, 0.78, fbm2(noise, a * 2.2 + 9, y * 0.09, 3));
    const det = (fbm2(noise, a * 8, y * 0.3, 2) - 0.5) * 0.2 + (fbm2(noise, a * 2.2 + 50, y * 0.07, 2) - 0.5) * 2.4 * size;
    const k = Math.min(1, rad / 2.5) * scale;
    const disp = (ledge + block - joint - crev - hol * 1.3 * size + det) * k;
    const nr = Math.max(0.03, rad + disp);
    out[0] = cx + (rad > 1e-4 ? dx * nr / rad : 0); out[1] = y; out[2] = cz + (rad > 1e-4 ? dz * nr / rad : 0);
    const B = BAND[STRATA[L0].c];
    const shade = (0.76 + 0.24 * smooth(-0.3, 0.4, disp / Math.max(0.2, A.ledge))) * (0.92 + bh * 0.16) * (1 - 0.2 * smooth(0.6, 1, fr)) * (1 - 0.38 * hol);
    const depthK = mixn(1.06, 0.8, smooth(0, D, -y));
    const w = (0.94 + noise(a * 7, y * 0.3) * 0.12) * shade * depthK;
    cout[0] = B[0] * w; cout[1] = B[1] * w; cout[2] = B[2] * w;
  };

  const up: number[] = [], uuv: number[] = [], ucol: number[] = [], uidx: number[] = [], soilIdx: number[] = [];
  const tR = ART.tile.rock, tS = ART.tile.soil;
  const cols = far ? 48 : Math.round(Math.min(192, Math.max(64, data.radius * 6.4)) / 8) * 8;
  const nU = Math.max(2, Math.round((TAU * data.radius * 0.7) / tR));
  const soilRows: [number, number][] = [[0.32, -0.1], [0.22, -0.3], [0.06, -0.52]];
  const cliffRows = far ? 2 : 6, bodyRows = far ? 7 : Math.round(10 + 14 * size);
  const rows: number[] = [];
  for (let k = 0; k <= cliffRows; k++) rows.push(-1 + k / cliffRows);
  for (let k = 1; k <= bodyRows; k++) rows.push(Math.pow(k / bodyRows, 0.9) * 0.999);
  const cc = [0, 0, 0];
  const W = cols + 1;
  const grid = (rowsN: number, fill: (r: number, c: number, a: number) => void, into: number[]) => {
    const base = up.length / 3;
    for (let r = 0; r < rowsN; r++) for (let c = 0; c <= cols; c++) fill(r, c, (c / cols) * TAU);
    for (let r = 0; r < rowsN - 1; r++) for (let c = 0; c < cols; c++) {
      const a = base + r * W + c, b = a + 1, c2 = a + W, d = c2 + 1;
      into.push(a, b, c2, b, d, c2);
    }
  };
  // Erdkante unter dem Grasüberhang
  grid(soilRows.length + 1, (r, c, a) => {
    const e = T.edge(a), ry = T.rimY(a);
    let x: number, y: number, z: number, shade: number;
    if (r < soilRows.length) {
      const rr2 = e + soilRows[r][0] + (noise(c * 0.7, r) - 0.5) * 0.1;
      x = Math.cos(a) * rr2; z = Math.sin(a) * rr2; y = ry + soilRows[r][1]; shade = 1.05 - r * 0.06;
    } else { bodyAt(a, -1, tmp); x = tmp[0]; y = tmp[1]; z = tmp[2]; shade = 0.6; }
    up.push(x, y, z);
    uuv.push((a / TAU) * Math.round((TAU * data.radius) / tS), y / tS);
    const w = 0.94 + noise(c * 0.37, r * 0.53) * 0.12;
    ucol.push(shade * w, shade * w * 0.97, shade * w * 0.93);
  }, soilIdx);
  // Bruchwand + Körper
  grid(rows.length, (r, c, a) => {
    bodyAt(a, rows[r], tmp);
    const cxz = rows[r] > 0 ? Math.pow(rows[r], 1.6) : 0;
    rockVert(tmp[0], tmp[1], tmp[2], tipX * cxz, tipZ * cxz, rows[r] > 0.97 ? 0 : 1, tmp, cc);
    const e = T.edge(a), rad = Math.hypot(tmp[0], tmp[2]);
    if (rad > e - 0.06) { tmp[0] *= (e - 0.06) / rad; tmp[2] *= (e - 0.06) / rad; }
    up.push(tmp[0], tmp[1], tmp[2]);
    uuv.push((a / TAU) * nU, tmp[1] / tR);
    ucol.push(cc[0], cc[1], cc[2]);
  }, uidx);
  // Nebenspitzen: hängende Felszapfen unter dem Körper
  const nSpikes = far ? 1 : data.radius > 20 ? 4 : data.radius > 9 ? 2 : 1;
  const spikeColl: { x: number; y: number; z: number; rb: number; len: number }[] = [];
  for (let s2 = 0; s2 < nSpikes; s2++) {
    const b = rr() * TAU, fracR = 0.3 + rr() * 0.32;
    const e = T.edge(b), d = fracR * e;
    const sx = Math.cos(b) * d, sz = Math.sin(b) * d;
    const rb0 = Math.max(0.8, data.radius * 0.14);
    const sy = UNDER.get(data)!.profile(b, Math.min(e * 0.9, d + rb0 * 1.2)) + 1.2;
    const rb = Math.max(0.8, data.radius * (0.1 + rr() * 0.08));
    const len = D * (0.28 + rr() * 0.3);
    const lx = (rr() - 0.5) * 0.25 * len, lz = (rr() - 0.5) * 0.25 * len;
    spikeColl.push({ x: sx, y: sy, z: sz, rb, len });
    const sc = far ? 6 : 12, sr = far ? 4 : 9;
    const base = up.length / 3;
    for (let r = 0; r <= sr; r++) for (let c = 0; c <= sc; c++) {
      const u = r / sr, a = (c / sc) * TAU;
      const rad = rb * Math.pow(1 - u, 0.85) * (0.85 + 0.3 * noise(c * 0.9 + s2 * 5, r * 0.7));
      const cx = sx + lx * u * u, cz = sz + lz * u * u, y = sy - len * u;
      rockVert(cx + Math.cos(a) * rad, y, cz + Math.sin(a) * rad, cx, cz, u > 0.95 ? 0 : 0.7, tmp, cc);
      up.push(tmp[0], tmp[1], tmp[2]);
      uuv.push((c / sc) * Math.max(1, Math.round((TAU * rb) / tR)), tmp[1] / tR);
      ucol.push(cc[0], cc[1], cc[2]);
    }
    const Ws = sc + 1;
    for (let r = 0; r < sr; r++) for (let c = 0; c < sc; c++) {
      const a = base + r * Ws + c, bb = a + 1, c2 = a + Ws, dd = c2 + 1;
      uidx.push(a, bb, c2, bb, dd, c2);
    }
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

  // ---------- Fels-Collider für den Gleiter: grober Körper (innerhalb der Darstellung) + Zapfen ----------
  const rv: number[] = [], ri: number[] = [];
  const CC = 48, rowsC = [-1, -0.5, 0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1];
  for (const u of rowsC) for (let c = 0; c < CC; c++) {
    const a = (c / CC) * TAU;
    if (u === -1) { const e = T.edge(a); rv.push(Math.cos(a) * e, T.rimY(a), Math.sin(a) * e); continue; }
    bodyAt(a, u, tmp); rv.push(tmp[0] * 0.95, tmp[1], tmp[2] * 0.95);
  }
  for (let r = 0; r < rowsC.length - 1; r++) for (let c = 0; c < CC; c++) {
    const a = r * CC + c, b = r * CC + ((c + 1) % CC), c2 = a + CC, d = b + CC;
    ri.push(a, c2, b, b, c2, d);
  }
  for (const s2 of spikeColl) {
    const base = rv.length / 3;
    for (const u of [0, 0.5]) for (let c = 0; c < 6; c++) {
      const a = (c / 6) * TAU, rad = s2.rb * 0.8 * (1 - u);
      rv.push(s2.x + Math.cos(a) * rad, s2.y - s2.len * u, s2.z + Math.sin(a) * rad);
    }
    rv.push(s2.x, s2.y - s2.len * 0.95, s2.z);
    for (let c = 0; c < 6; c++) {
      const a = base + c, b = base + ((c + 1) % 6), c2 = a + 6, d = b + 6, tip = base + 12;
      ri.push(a, c2, b, b, c2, d, c2, tip, d);
    }
  }
  data.rockVertices = new Float32Array(rv);
  data.rockIndices = new Uint32Array(ri);

  // ---------- Trümmer: schwebende Brocken an den Abbrüchen und unter dem Rand ----------
  if (!far) addDebris(data, seed, spec.facing, far);

  ART_STATS[`insel ${seed} oben`] = tris(top);
  ART_STATS[`insel ${seed} unten`] = tris(under);
}

let debrisGeo: { geometry: THREE.BufferGeometry; keys: MatKey[] }[] | null = null;
/** Zwei Brocken-Formen: Erdscholle mit Grasdeckel, nackter Felssplitter */
function getDebrisGeo() {
  if (debrisGeo) return debrisGeo;
  const make = (k: number, grass: boolean) => {
    const n = makeNoise2D(800 + k);
    const kit = new Kit(k);
    const body = new THREE.ConeGeometry(1, 1.6, 7, 3);
    const p = body.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const s = 0.75 + n(x * 2.3 + y, z * 2.3 - y) * 0.5;
      p.setXYZ(i, x * s, y + (n(x * 3, z * 3) - 0.5) * 0.3, z * s);
    }
    body.rotateX(Math.PI);
    body.computeVertexNormals();
    kit.add(body, 'rock', { uv: 'box', vary: 0.12, pos: [0, -0.8, 0] });
    if (grass) {
      const cap = new THREE.CylinderGeometry(1.0, 0.95, 0.24, 12, 1);
      const cp = cap.attributes.position;
      for (let i = 0; i < cp.count; i++) {
        const x = cp.getX(i), y = cp.getY(i), z = cp.getZ(i), a = Math.atan2(z, x);
        const s = 0.85 + n(Math.cos(a) * 2 + 7, Math.sin(a) * 2 + 7) * 0.3;
        cp.setXYZ(i, x * s, y + (y > 0 ? 0.08 * (1 - Math.hypot(x, z)) : 0), z * s);
      }
      cap.computeVertexNormals();
      kit.add(cap, 'grass', { uv: 'box', pos: [0, 0.02, 0], tint: '#e8ffd0' });
    }
    return kit.finish({ ground: null });
  };
  debrisGeo = [make(1, true), make(2, false)];
  return debrisGeo;
}

function addDebris(data: IslandData, seed: number, facing: number[], far: boolean) {
  const r = rng(seed + 919);
  const host = data.group.children[0];
  const G = getDebrisGeo();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
  const sizeK = Math.min(1, Math.max(0.4, data.radius / 24));
  for (let g = 0; g < 2; g++) {
    const n = far ? 2 : Math.round((g === 0 ? 7 : 6) * sizeK) + facing.length * (g === 0 ? 6 : 5);
    const im = new THREE.InstancedMesh(G[g].geometry, artMaterials(G[g].keys), n);
    for (let i = 0; i < n; i++) {
      const toFacing = i < facing.length * (g === 0 ? 6 : 5);
      const a = toFacing ? facing[i % facing.length] + (r() - 0.5) * 0.9 : r() * TAU;
      const ed = data.edge(a);
      const out = toFacing ? 1.5 + r() * 7 : 3 + r() * 6;
      const y = toFacing ? -1 - r() * 8 : -1.5 - r() * Math.min(10, data.radius * 0.4);
      const s = (g === 0 ? 0.6 + r() * 1.3 : 0.35 + r() * 0.7) * (toFacing ? 1 : 0.8);
      m.compose(p.set(Math.cos(a) * (ed + out), y, Math.sin(a) * (ed + out)), q.setFromEuler(e.set((r() - 0.5) * 0.5, r() * 6, (r() - 0.5) * 0.5)), sc.set(s, s * (0.8 + r() * 0.4), s));
      im.setMatrixAt(i, m);
    }
    im.name = 'art:debris';
    host.add(im);
  }
}

/** Höhe der Unterseite unter dem Punkt im Abstand d (Richtung a) – für Wurzeln */
function underY(data: IslandData, a: number, d: number): number {
  const U = UNDER.get(data);
  return U ? U.profile(a, d) : -data.radius * 0.35 * (1 - d / data.radius);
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
  // Kronen-Büschel (lokal um den Kronenmittelpunkt): lockere Schale aus kleinen Blattbüscheln, innen zwei Kerne
  const blobs: [number, number, number, number][] = [];
  const m = 13 + Math.floor(r() * 4);
  for (let i = 0; i < m; i++) {
    const y = -0.55 + 1.35 * ((i + 0.5) / m) + (r() - 0.5) * 0.2;
    const ring = Math.sqrt(Math.max(0.05, 1 - Math.pow((y - 0.15) / 0.95, 2)));
    const a = i * 2.39996 + r() * 0.5;
    const d = (0.7 + r() * 0.35) * ring;
    blobs.push([Math.cos(a) * d * 1.05, y, Math.sin(a) * d * 1.05, 0.34 + r() * 0.2]);
  }
  blobs.push([0.1, 0.05, -0.1, 0.55], [-0.15, 0.45, 0.1, 0.5]);
  const blobGeo = (seed: number, detail: number) => {
    const g = new THREE.IcosahedronGeometry(1, detail);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const s = 1 + (n(x * 2.6 + seed, z * 2.6 + y * 1.9) - 0.5) * 0.6;
      p.setXYZ(i, x * s, y * s * 0.8, z * s);
    }
    g.computeVertexNormals();
    return g;
  };
  return { trunk, blobs, blobGeo };
}

function crownGeo(shape: ReturnType<typeof treeShape>, tint: string): THREE.BufferGeometry {
  const kit = new Kit(3);
  shape.blobs.forEach(([x, y, z, s], i) => kit.add(shape.blobGeo(i * 3.1, 1), 'leaves', { pos: [x, y, z], scale: [s, s, s], tint, vary: 0.14, occlude: false }));
  const { geometry } = kit.finish({ ground: null, aoScale: 0.6 });
  // Licht wie bei einer Wolke: Normalen zur Kronenmitte hin gemittelt (weiche Rundung), oben heller/wärmer, innen dunkler
  geometry.computeBoundingBox();
  const bb = geometry.boundingBox!;
  const P = geometry.attributes.position, Cc = geometry.attributes.color, N = geometry.attributes.normal;
  const cy = (bb.min.y + bb.max.y) / 2;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const l = Math.hypot(x, y - cy, z) || 1;
    const nx = N.getX(i) * 0.35 + (x / l) * 0.65, ny = N.getY(i) * 0.35 + ((y - cy) / l) * 0.65, nz = N.getZ(i) * 0.35 + (z / l) * 0.65;
    const nl = Math.hypot(nx, ny, nz) || 1;
    N.setXYZ(i, nx / nl, ny / nl, nz / nl);
    const t = (y - bb.min.y) / (bb.max.y - bb.min.y);
    const inner = Math.min(1, l / 1.0);
    const k = mixn(0.62, 1.1, Math.pow(t, 0.8)) * mixn(0.7, 1, inner);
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
    const y = data.heightAt(x, z);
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
