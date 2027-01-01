import * as THREE from 'three/webgpu';
import { fbm as fbm2, makeNoise2D, rng } from '../core/math';
import type { IslandData } from '../world/island';
import { buildTerrain, flatForms, terrainCollider, terrainRes, terrainSpec } from './terrain';
import { bundleGet, bundlePut, cachedGeos, geoKey } from './geoCache';
import { ART, ART_RUNTIME, ART_STATS, tris } from './config';
import { Kit, chamferBox, taperTube, type MatKey } from './kit';
import { artMaterial, artMaterials, glutRockMaterial, glutTerrainMaterial, streamMaterial } from './materials';
import { hash2, mixn, smooth } from './noise';
import { usesPainted } from './textures';


/**
 * M8 Inselstück im neuen Stil (Runde 2): Bruchstück einer Landschaft. Umriss mit Abbrüchen und Buchten, Oberseite mit Relief
 * (terrain.ts), an der Bruchkante eine senkrechte Wand mit sichtbarer Schichtfolge, darunter ein gebrochener Gesteinskörper mit
 * Lappen, Stufen, Höhlungen und mehreren Spitzen. Collider (Oberseite für die Figur, Fels für den Gleiter) werden aus denselben
 * Formen gebaut; `heightAt`/`edge`/`rimReach` der Insel zeigen auf die neue Form.
 */

const TAU = Math.PI * 2;

/** Tönung je Lage (multipliziert die neutrale Felstextur): warmbraun, hellgrau, ocker-Sandstein, dunkelgrau, rotbraun, Kalk, graubeige */
const BAND = [[0.62, 0.4, 0.27], [0.86, 0.83, 0.76], [0.95, 0.76, 0.46], [0.5, 0.5, 0.5], [0.66, 0.37, 0.26], [1.0, 0.94, 0.8], [0.74, 0.66, 0.55]];
/** Helligkeit je Lage (zusätzlich zur Farbe): helle Sandstein-/Kalkbänder neben dunklen Lagen */
const BAND_L = [0.88, 1.2, 1.15, 0.74, 0.9, 1.32, 1.02];
/**
 * Runde 15 – Glutfels: vulkanische Lagenfolge statt Sedimentgestein (gleiche Lagenhöhen, nur andere Töne): dunkle Lavaströme,
 * rote Schlacke, grauer Tuff, violettbraune Lage, glasig-schwarzer Basalt, ockerfarbene Asche, Rostlage
 */
const GBAND = [[0.62, 0.6, 0.62], [0.95, 0.52, 0.38], [0.9, 0.86, 0.8], [0.72, 0.58, 0.62], [0.45, 0.45, 0.5], [1.0, 0.82, 0.58], [0.92, 0.6, 0.42]];
const GBAND_L = [0.62, 0.8, 1.15, 0.78, 0.5, 1.12, 0.86];
/** Gemeinsame Schichtfolge aller Inseln (lokale Höhe): Dicke und Farbe je Lage – Nachbarn zeigen dieselben Lagen */
const STRATA = (() => {
  const r = rng(4242);
  const out: { top: number; th: number; c: number }[] = [];
  let y = 3, last = -1;
  while (y > -160) {
    const th = 0.6 + r() * 2.3;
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

/** Fingerabdruck eines Zahlenfelds (Bitmuster, FNV-1a) – für Cache-Schlüssel */
function fingerprint(a: Float32Array): number {
  const u = new Uint32Array(a.buffer, a.byteOffset, a.length);
  let h = 0x811c9dc5;
  for (let i = 0; i < u.length; i++) { h ^= u[i]; h = Math.imul(h, 16777619); }
  return h >>> 0;
}

interface Body { profile: (a: number, d: number) => number; rimY: (a: number) => number }
const UNDER = new WeakMap<IslandData, Body>();

export function artIsland(data: IslandData, seed: number, opts?: { glut?: boolean }) {
  const far = seed >= 1000;
  // M9 12.2: Glutfels – Asche oben, Basalt mit Glutadern unten; ohne Felsblöcke und Trümmer-Graskappen
  const glut = !!opts?.glut;
  const PB = glut ? GBAND : BAND, PL = glut ? GBAND_L : BAND_L;
  const A = ART.island;
  const noise = makeNoise2D(seed + 101);
  const mesh = data.group.children[0] as THREE.Mesh;
  const oldDepth = -Math.min(...Array.from({ length: data.rockVertices.length / 3 }, (_, i) => data.rockVertices[i * 3 + 1]));

  // ---------- Form: Umriss + Relief, Collider der Oberseite ----------
  // Runde 15 (Startzeit): Ergebnis je Insel im Geometrie-Cache – Gelände-Tabellen, Netze, Collider, Trümmer. Schlüssel: Generator-
  // Eingaben (Seed, Größe, Schutzzonen/Abbrüche aus den Spielwerten, Fingerabdruck der alten Form, Netzauflösung, Touch-Stufe); die
  // Code-Fassung steckt im Cache selbst. Spiel-Seiteneffekte (Collider, Felsblock-Sperrflächen, Unterseiten-Profil) entstehen auch
  // beim Treffer, nur aus den gespeicherten Feldern.
  const spec = terrainSpec(seed, data.radius);
  const res = terrainRes(seed, data.radius);
  const key = geoKey('insel', seed, data.radius, glut, ART_RUNTIME.touch, res.rings, res.segs, JSON.stringify(spec), fingerprint(data.colliderVertices), fingerprint(data.rockVertices), data.colliderIndices.length);
  const hit = bundleGet(key);
  const HD = hit?.data;
  const T = buildTerrain(seed, data.radius, data.edge, data.heightAt, res, spec, HD ? { E: HD.E as Float32Array, H: HD.H as Float32Array, center: HD.misc[0], forms: HD.forms as Float32Array } : undefined);
  data.edge = T.edge;
  data.heightAt = T.heightAt;
  data.rimReach = (a0: number, halfWidth: number) => {
    const ux = Math.cos(a0), uz = Math.sin(a0);
    let best = 0;
    for (let j = 0; j < 360; j++) {
      const a = (j / 360) * TAU, e = T.edge(a), px = Math.cos(a) * e, pz = Math.sin(a) * e;
      if (px * ux + pz * uz > 0 && Math.abs(-px * uz + pz * ux) <= halfWidth + 0.5) best = Math.max(best, px * ux + pz * uz);
    }
    return best;
  };

  let top: THREE.BufferGeometry;
  if (hit) top = hit.geos.top;
  else {
    const col = terrainCollider(T);
    data.colliderVertices = col.vertices;
    data.colliderIndices = col.indices;
    // ---------- Oberseite (gleiche Punkte wie der Collider) + Grasüberhang ----------
    const R = T.rings, S = T.segs;
    const pos: number[] = [], uv: number[] = [], colr: number[] = [], rocky: number[] = [];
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
      const rk = T.rockAt(x, z); rocky.push(rk);
      const c = tint(x, z, smooth(0.9, 1, d), y); // freiliegender Fels zeigt dieselbe Schichtfolge wie die Bruchwände (enger gestaucht, damit auf 3 m mehrere Lagen sichtbar sind)
      const sb = STRATA[stratum(y * 2.2 - 6 + (noise(x * 0.2, z * 0.2) - 0.5) * 0.8).i].c, Bc = PB[sb], Lb = PL[sb] * 0.85;
      colr.push(mixn(c[0], Bc[0] * Lb, rk), mixn(c[1], Bc[1] * Lb, rk), mixn(c[2], Bc[2] * Lb, rk));
    }
    const lip = pos.length / 3;
    for (let j = 0; j < S; j++) {
      const a = (j / S) * TAU, e = T.edge(a) + 0.12, x = Math.cos(a) * e, z = Math.sin(a) * e;
      pos.push(x, T.rimY(a) - 0.07, z); uv.push(x / tG, z / tG); rocky.push(0);
      const c = tint(x, z, 1, 0); colr.push(c[0] * 0.9, c[1] * 0.9, c[2] * 0.9);
    }
    const idx = Array.from(col.indices);
    const rimS = 1 + (R - 1) * S;
    for (let j = 0; j < S; j++) {
      const a = rimS + j, b = rimS + ((j + 1) % S), c = lip + j, d = lip + ((j + 1) % S);
      idx.push(a, b, c, b, d, c);
    }
    top = new THREE.BufferGeometry();
    top.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    top.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    top.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
    top.setAttribute('rocky', new THREE.Float32BufferAttribute(rocky, 1));
    top.setIndex(idx);
    top.computeVertexNormals();
  }
  mesh.geometry.dispose();
  mesh.geometry = top;
  mesh.material = glut ? glutTerrainMaterial() : artMaterial('terrain');

  // ---------- Gesteinskörper ----------
  const size = Math.min(1, Math.max(0.35, data.radius / 30));
  const rrD = rng(seed + 556);
  // Runde 6: Ferninseln mal flache Schollen, mal tiefe Brocken (nicht alle gleiche Kreisel)
  const D = far ? oldDepth * (0.45 + rrD() * 0.6) : oldDepth;
  const ringN = (n: (x: number, y: number) => number, a: number, k: number, o: number) => n(Math.cos(a) * k + o, Math.sin(a) * k + o);
  const rr = rng(seed + 555);
  const tipA = rr() * TAU, tipOff = data.radius * (0.12 + rr() * 0.2);
  const tipX = Math.cos(tipA) * tipOff, tipZ = Math.sin(tipA) * tipOff;
  const lobeK = 0.4 + rrD() * 0.8;
  const lobe = far ? (a: number) => 0.25 + lobeK * ringN(noise, a, 1.6, 21) : (a: number) => 0.5 + 1.5 * ringN(noise, a, 1.6, 21);
  const noiseC = makeNoise2D(seed + 211);
  /** tiefe Einschnitte, die nach unten wachsen (teilen den Körper in Lappen) und zwei Stufen mit Absatz */
  const cut = (a: number) => 0.62 * smooth(0.42, 0.72, ringN(noiseC, a, 2.4, 61)) + 0.25 * smooth(0.55, 0.8, ringN(noiseC, a, 6, 13));
  const stepU = (a: number) => [0.28 + 0.1 * ringN(noiseC, a, 1.3, 5), 0.58 + 0.1 * ringN(noiseC, a, 1.3, 9)];
  const radU = (a: number, u: number) => {
    const [s1, s2] = stepU(a);
    return Math.pow(1 - u, lobe(a)) * (1 - Math.pow(u, 0.7) * cut(a)) * mixn(1, 0.84, smooth(s1 - 0.03, s1 + 0.03, u)) * mixn(1, 0.86, smooth(s2 - 0.03, s2 + 0.03, u));
  };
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
    const r = e * 0.953 * radU(a, u);
    const k = Math.pow(u, 1.6);
    out[0] = ca * r + tipX * k; out[1] = mixn(y1, -D, u); out[2] = sa * r + tipZ * k;
  };
  UNDER.set(data, {
    profile: (a, d) => {
      const e = T.edge(a);
      const y1 = yTop(a) - cliffH(a);
      const q = Math.min(1, d / (e * 0.953));
      let lo = 0, hi = 1;
      for (let it = 0; it < 18; it++) { const m = (lo + hi) / 2; if (radU(a, m) > q) lo = m; else hi = m; }
      return mixn(y1, -D, lo);
    },
    rimY: T.rimY,
  });

  // Runde 6: schräge Schichten (je Insel eigene Neigung; Ferninseln stärker – gekippte Bruchstücke)
  const tiltA = rr() * TAU, tiltK = far ? 0.12 + rr() * 0.16 : seed === 3 ? 0.05 : 0.06 + rr() * 0.08;
  const tiltX = Math.cos(tiltA) * tiltK, tiltZ = Math.sin(tiltA) * tiltK;
  /** Verschiebung der Felsoberfläche (Schichtstufen, Blöcke, Risse, Höhlungen) und Farbe */
  const tmp = [0, 0, 0];
  /** Glut je Felspunkt (nur Glutfels; von rockVert gesetzt) */
  let glowV = 0;
  const rockVert = (x: number, y: number, z: number, cx: number, cz: number, scale: number, out: number[], cout: number[]) => {
    const dx = x - cx, dz = z - cz, rad = Math.hypot(dx, dz);
    const a = Math.atan2(dz, dx);
    const st = stratum(y + dx * tiltX + dz * tiltZ + (ringN(noise, a, 4, 3) - 0.5) * 0.6);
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
    const ci = STRATA[L0].c, B = PB[ci];
    const shade = (0.78 + 0.22 * smooth(-0.3, 0.4, disp / Math.max(0.2, A.ledge))) * (0.92 + bh * 0.16) * (1 - 0.16 * smooth(0.6, 1, fr)) * (1 - 0.34 * hol);
    const depthK = mixn(1.06, 0.9, smooth(0, D, -y));
    const drip = smooth(0.66, 0.82, noise(a * Math.max(8, rad * 1.1), 3.7)) * smooth(0.05, 0.5, fr) * 0.32;
    const w = (0.94 + noise(a * 7, y * 0.3) * 0.12) * shade * depthK * PL[ci] * (1 - drip);
    cout[0] = B[0] * w; cout[1] = B[1] * w; cout[2] = B[2] * w;
    // Moos auf den Absätzen (obere Kante jeder Lage, nach oben nahe der Kante dichter), Flechten als helle Flecken
    const mossK = smooth(0.25, 0.02, fr) * smooth(0.15, 0.6, ledge / Math.max(0.1, A.ledge) + 0.4) * smooth(0.38, 0.62, noise(a * 3 + 50, y * 0.2)) * mixn(0.5, 1, smooth(-12, 0, y));
    const lich = smooth(0.74, 0.86, noise(a * 9 + 20, y * 0.45)) * 0.55;
    if (glut) {
      // Glutfels: Asche statt Moos auf den Absätzen, keine Flechten; Glut in Rissen und Lagerfugen, nach unten stärker (Hitze von unten)
      const ashK = mossK * 0.85;
      cout[0] = mixn(cout[0], 0.6, ashK); cout[1] = mixn(cout[1], 0.57, ashK); cout[2] = mixn(cout[2], 0.52, ashK);
      glowV = Math.min(1, (crev / Math.max(0.1, A.crevice)) * 1.3 + joint * 1.6 + smooth(0.85, 1, fr) * 0.5) * mixn(0.2, 1, smooth(-1, -D * 0.55, y));
      return;
    }
    cout[0] = mixn(mixn(cout[0], 0.78, lich), 0.36, mossK); cout[1] = mixn(mixn(cout[1], 0.8, lich), 0.5, mossK); cout[2] = mixn(mixn(cout[2], 0.6, lich), 0.2, mossK);
  };

  let underG: THREE.BufferGeometry;
  let gap: number[] | null = null;
  if (hit) {
    underG = hit.geos.under;
    mesh.geometry = top;
    if (far) data.group.rotation.set(HD!.misc[1], 0, HD!.misc[2]);
    data.rockVertices = HD!.rv as Float32Array;
    data.rockIndices = HD!.ri as Uint32Array;
    if (!Number.isNaN(HD!.misc[3])) { GAP_CHECK.angle = HD!.misc[3]; GAP_CHECK.planeR = HD!.misc[4]; GAP_CHECK.colliderExcess = HD!.misc[5]; }
  } else {
    const up: number[] = [], uuv: number[] = [], ucol: number[] = [], uidx: number[] = [], uglow: number[] = [];
    const tR = ART.tile.rock;
    const cols = far ? 48 : Math.round(Math.min(192, Math.max(64, data.radius * 6.4)) / 8) * 8;
    const nU = Math.max(2, Math.round((TAU * data.radius * 0.7) / tR));
    const soilRows: [number, number][] = [[0.12, -0.07], [0.07, -0.22], [0.0, -0.38]];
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
    // Runde 7: spielbare Ankerinseln – rein sichtbare Bruchflächen im Wandband unter dem Rand (Erdkante bleibt stehen → Überhang)
    const anchor = !far;
    const facets: { a0: number; w: number; R0: number; uMax?: number }[] = [];
    if (anchor) {
      // Runde 8: Heimat – Abbruchwand dort, wo das abgesprengte Stück fehlt (gleiche Richtung wie in addDebris)
      const gapA = homeGapAngle(seed, spec.facing);
      if (gapA !== null) facets.push({ a0: gapA, w: 0.5, R0: T.edge(gapA) * 0.8, uMax: 0.85 });
      const rf = rng(seed + 4242), nF = data.radius > 14 ? 3 : 2;
      for (let i = 0; i < nF; i++) {
        const a0 = (i / nF) * TAU + rf() * 1.2, w = 0.22 + rf() * 0.2;
        facets.push({ a0, w, R0: T.edge(a0) * (0.86 - rf() * 0.05) });
      }
    }
    const facetClamp = (p: number[], u: number, onlyGap = false) => {
      if (!facets.length || u > 0.85) return;
      const a = Math.atan2(p[2], p[0]), rad = Math.hypot(p[0], p[2]);
      for (const f of facets) {
        if (onlyGap && f.uMax === undefined) continue;
        const um = f.uMax ?? 0.5;
        if (u > um) continue;
        let da = a - f.a0; da = Math.atan2(Math.sin(da), Math.cos(da));
        if (Math.abs(da) > f.w) continue;
        const fade = smooth(f.w, f.w * 0.75, Math.abs(da)) * smooth(um, um * 0.6, u);
        const target = Math.max(f.uMax !== undefined ? 0 : rad - Math.max(1.8, data.radius * 0.09), Math.min(rad, f.R0 / Math.cos(da)));
        const nr = mixn(rad, target, fade);
        p[0] *= nr / rad; p[2] *= nr / rad;
      }
    };
    // Erdkante unter dem Grasüberhang und darunter Bruchwand + Körper in EINEM Gitter (gemeinsame Normalen, keine Naht)
    const nS = soilRows.length;
    grid(nS + rows.length, (r, c, a) => {
      if (r < nS) {
        const e = T.edge(a), ry = T.rimY(a);
        const rr2 = e + soilRows[r][0] + (noise(c * 0.7, r) - 0.5) * 0.1;
        const x = Math.cos(a) * rr2, z = Math.sin(a) * rr2, y = ry + soilRows[r][1];
        up.push(x, y, z);
        uuv.push((a / TAU) * nU, y / tR);
        const w = (0.94 + noise(c * 0.37, r * 0.53) * 0.12) * (1.5 - r * 0.1) * 0.62;
        ucol.push(w * 1.08, w * 0.86, w * 0.66);
        return;
      }
      const u = rows[r - nS];
      bodyAt(a, u, tmp);
      const cxz = u > 0 ? Math.pow(u, 1.6) : 0;
      rockVert(tmp[0], tmp[1], tmp[2], tipX * cxz, tipZ * cxz, u > 0.97 ? 0 : 1, tmp, cc);
      const e = T.edge(a), rad = Math.hypot(tmp[0], tmp[2]);
      if (rad > e - 0.06) { tmp[0] *= (e - 0.06) / rad; tmp[2] *= (e - 0.06) / rad; }
      facetClamp(tmp, u);
      up.push(tmp[0], tmp[1], tmp[2]);
      uuv.push((a / TAU) * nU, tmp[1] / tR);
      ucol.push(cc[0], cc[1], cc[2]);
      if (glut) { while (uglow.length < up.length / 3 - 1) uglow.push(0); uglow.push(glowV); }
    }, uidx);
    // Nebenspitzen: hängende Felszapfen unter dem Körper
    const nSpikes = far ? 2 + (seed % 2) : data.radius > 20 ? 4 : data.radius > 9 ? 2 : 1;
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
        if (glut) { while (uglow.length < up.length / 3 - 1) uglow.push(0); uglow.push(glowV); }
      }
      const Ws = sc + 1;
      for (let r = 0; r < sr; r++) for (let c = 0; c < sc; c++) {
        const a = base + r * Ws + c, bb = a + 1, c2 = a + Ws, dd = c2 + 1;
        uidx.push(a, bb, c2, bb, dd, c2);
      }
    }
    if (anchor) addAnchorBreaks(up, uuv, ucol, uidx, seed, data.radius, T.edge, T.rimY, facets, size);
    const under = new THREE.BufferGeometry();
    under.setAttribute('position', new THREE.Float32BufferAttribute(up, 3));
    under.setAttribute('uv', new THREE.Float32BufferAttribute(uuv, 2));
    under.setAttribute('color', new THREE.Float32BufferAttribute(ucol, 3));
    if (glut) { while (uglow.length < up.length / 3) uglow.push(0); under.setAttribute('glow', new THREE.Float32BufferAttribute(uglow, 1)); }
    under.setIndex(uidx);
    under.computeVertexNormals();
    underG = under;
    if (far) {
      // Runde 6: Ferninsel als abgebrochenes Stück – Bruchfläche, ggf. abgesprengtes Gegenstück, abgerissene Wurzeln, Schräglage
      const f = fractureFar(top, under, seed, data.radius, T.rimY, size);
      mesh.geometry = f.top; underG = f.under;
      data.group.rotation.set(f.tilt[0], 0, f.tilt[1]);
    }
    // ---------- Fels-Collider für den Gleiter: grober Körper (innerhalb der Darstellung) + Zapfen ----------
    const rv: number[] = [], ri: number[] = [];
    const CC = 48, rowsC = [-1, -0.5, 0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1];
    for (const u of rowsC) for (let c = 0; c < CC; c++) {
      const a = (c / CC) * TAU;
      if (u === -1) { const e = T.edge(a); rv.push(Math.cos(a) * e, T.rimY(a), Math.sin(a) * e); continue; }
      bodyAt(a, u, tmp); tmp[0] *= 0.95; tmp[2] *= 0.95;
      // Runde 9: an der Abbruchwand der Heimat folgt der Gleiter-Collider der sichtbaren Wand (Rand und Wege bleiben)
      facetClamp(tmp, u, true);
      rv.push(tmp[0], tmp[1], tmp[2]);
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
    // Runde 9: Prüfwert für die Abbruchwand – wie weit ragt der Gleiter-Collider unter dem Rand über die sichtbare Wandebene hinaus?
    const gf = facets.find((f) => f.uMax !== undefined);
    if (gf) {
      let worst = -Infinity;
      for (let i = 0; i < rv.length; i += 3) {
        const a = Math.atan2(rv[i + 2], rv[i]);
        let da = a - gf.a0; da = Math.atan2(Math.sin(da), Math.cos(da));
        if (Math.abs(da) > gf.w * 0.7 || rv[i + 1] > T.rimY(a) - 1.2) continue;
        worst = Math.max(worst, Math.hypot(rv[i], rv[i + 2]) - gf.R0 / Math.cos(da));
      }
      GAP_CHECK.angle = gf.a0; GAP_CHECK.planeR = gf.R0; GAP_CHECK.colliderExcess = worst;
      gap = [gf.a0, gf.R0, worst];
    }

  }
  const underMesh = new THREE.Mesh(underG, glut ? glutRockMaterial() : artMaterial('rock'));
  underMesh.receiveShadow = true;
  underMesh.castShadow = false;
  underMesh.name = 'art:under';
  mesh.add(underMesh);


  // ---------- Rinnsal: eine Quelle tritt an der höchsten Bruchkante der Heimatinsel aus und fällt frei ----------
  if (seed === 3) addStream(data, T, spec, bodyAt);

  let debris: { rock: THREE.BufferGeometry; grass: THREE.BufferGeometry | null } | null = null;
  if (hit) {
    data.colliderVertices = HD!.cv as Float32Array;
    data.colliderIndices = HD!.ci as Uint32Array;
    const av = HD!.avoid, list: { x: number; z: number; r: number }[] = [];
    for (let i = 0; i + 2 < av.length; i += 3) list.push({ x: av[i], z: av[i + 1], r: av[i + 2] });
    if (list.length) { BOULDERS.set(data, list); ART_STATS[`insel ${seed} blöcke`] = list.length; }
    if (hit.geos.debris) debris = { rock: hit.geos.debris, grass: hit.geos.debrisGrass ?? null };
  } else {
    // ---------- Felsblöcke an den Felsrücken (mit Collider: grobe Hülle im Trimesh der Oberseite) ----------
    if (!far && !glut) addBoulders(data, seed, T);
    // ---------- Trümmer: schwebende Brocken an den Abbrüchen und unter dem Rand ----------
    if (!far && !glut) debris = addDebris(data, seed, spec.facing, T.rimY, UNDER.get(data)!.profile);
    const av = (BOULDERS.get(data) ?? []).flatMap((b) => [b.x, b.z, b.r]);
    const geos: Record<string, THREE.BufferGeometry> = { top: mesh.geometry, under: underG };
    if (debris) { geos.debris = debris.rock; if (debris.grass) geos.debrisGrass = debris.grass; }
    bundlePut(key, {
      geos,
      data: {
        E: T.E, H: T.H, forms: flatForms(T),
        misc: new Float64Array([T.center, data.group.rotation.x, data.group.rotation.z, gap ? gap[0] : NaN, gap ? gap[1] : NaN, gap ? gap[2] : NaN]),
        cv: data.colliderVertices, ci: data.colliderIndices, rv: data.rockVertices, ri: data.rockIndices, avoid: new Float32Array(av),
      },
    });
  }
  if (debris) attachDebris(data, seed, debris);

  ART_STATS[`insel ${seed} oben`] = tris(mesh.geometry);
  ART_STATS[`insel ${seed} unten`] = tris(underG);
}

/**
 * Runde 6 – Ferninsel als Bruchstück einer Landschaft: eine fast senkrechte, leicht gezackte Bruchebene schneidet die Insel. Der
 * Hauptteil endet an der Ebene (glatte Bruchwand mit durchlaufenden Schichten). Bei jeder zweiten Insel schwebt das abgesprengte
 * Gegenstück daneben – gleiche Bruchkante, um einige Meter versetzt, gekippt und abgesenkt (die Teile passen erkennbar zusammen).
 * Aus der Bruchwand hängen abgerissene Wurzeln. Alles in den vorhandenen Geometrien (keine zusätzlichen Draw-Calls).
 */
function fractureFar(top: THREE.BufferGeometry, under: THREE.BufferGeometry, seed: number, radius: number, rimY: (a: number) => number, size: number) {
  const r = rng(seed + 909);
  const na = r() * TAU, nx = Math.cos(na), nz = Math.sin(na);
  const jn = makeNoise2D(seed + 31);
  const jag = (x: number, y: number, z: number) => (jn((-x * nz + z * nx) * 0.25, y * 0.25) - 0.5) * 1.6 * size;
  const piece = ((seed - 1000) / 17) % 2 === 0 && !ART_RUNTIME.touch;
  // mit Gegenstück: Schnitt nah der Mitte (großes Stück), sonst weiter außen (abgebrochene Kante)
  const d0 = radius * (piece ? 0.02 + r() * 0.2 : 0.2 + r() * 0.3);
  const gap = radius * (0.42 + r() * 0.2), drop = -radius * (0.18 + r() * 0.2);
  const rot = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(-nz, 0, nx), 0.18 + r() * 0.25)
    .premultiply(new THREE.Matrix4().makeRotationY((r() - 0.5) * 0.4));
  const pivot = new THREE.Vector3(nx * d0, -radius * 0.3, nz * d0);
  const v = new THREE.Vector3();
  const cut = (g0: THREE.BufferGeometry, extra?: (pos: number[], col: number[], uv: number[]) => void) => {
    const g = g0.toNonIndexed();
    const P = g.getAttribute('position');
    const names = Object.keys(g.attributes).filter((k) => k !== 'normal');
    const out: Record<string, number[]> = {};
    for (const k of names) out[k] = [];
    const n = P.count;
    // Runde 11 (Startzeit): Schnittabstand je Ecke einmal (Rauschen war bis zu viermal je Ecke ausgewertet), Attribute einmal holen
    const SD = new Float32Array(n);
    for (let i = 0; i < n; i++) SD[i] = P.getX(i) * nx + P.getZ(i) * nz - d0 - jag(P.getX(i), P.getY(i), P.getZ(i));
    const sdAt = (i: number) => SD[i];
    const attrs = names.map((nm) => [nm, g.getAttribute(nm), out[nm]] as const);
    /** Dreieck ausgeben: mode 1 = Hauptteil (Gegenseite projiziert), −1 = Gegenstück, 0 = Bruchfläche des Gegenstücks (umgekehrt) */
    const emit = (t: number, mode: 1 | -1 | 0) => {
      const order = mode === 0 ? [0, 2, 1] : [0, 1, 2];
      for (const k of order) {
        const i = t * 3 + k;
        for (const [nm, A, o] of attrs) {
          if (nm !== 'position') { for (let c = 0; c < A.itemSize; c++) o.push(A.array[i * A.itemSize + c] as number); continue; }
          let x = A.getX(i), y = A.getY(i), z = A.getZ(i);
          const sd = sdAt(i);
          if ((mode === 1 && sd > 0) || (mode === -1 && sd < 0) || mode === 0) { x -= nx * sd; z -= nz * sd; }
          if (mode !== 1) {
            v.set(x, y, z).sub(pivot).applyMatrix4(rot).add(pivot);
            x = v.x + nx * gap; y = v.y + drop; z = v.z + nz * gap;
          }
          out.position.push(x, y, z);
        }
      }
    };
    for (let t = 0; t < n / 3; t++) {
      let cnt = 0;
      for (let k = 0; k < 3; k++) if (sdAt(t * 3 + k) > 0) cnt++;
      emit(t, 1);
      if (piece && cnt > 0) emit(t, -1);
      if (piece && cnt === 3) emit(t, 0);
    }
    extra?.(out.position, out.color, out.uv);
    const ng = new THREE.BufferGeometry();
    for (const nm of names) ng.setAttribute(nm, new THREE.Float32BufferAttribute(out[nm], g.getAttribute(nm).itemSize));
    ng.computeVertexNormals();
    g.dispose(); g0.dispose();
    return ng;
  };
  const roots = (pos: number[], col: number[], uv: number[]) => {
    // abgerissene Wurzeln aus der Bruchwand des Hauptteils, dazu Moosbärte (auf Distanz lesbar: dick und hell)
    const tx = -nz, tz = nx;
    for (let i = 0; i < 8; i++) {
      const along = (r() - 0.5) * radius * 1.2;
      const bx = nx * (d0 + 0.1) + tx * along, bz = nz * (d0 + 0.1) + tz * along;
      const by = rimY(Math.atan2(bz, bx)) - 0.5 - r() * 2.5 * size;
      const k = Math.max(0.8, size);
      strand(pos, col, uv, [bx, by, bz], [nx, nz], (6 + r() * 9) * k, (0.45 + r() * 0.3) * k, [0.86, 0.64, 0.42], r);
      if (i % 2 === 0) strand(pos, col, uv, [bx + tx * 0.5, by - 0.2, bz + tz * 0.5], [nx, nz], (4 + r() * 5) * k, 0.4 * k, [0.72, 0.92, 0.42], r);
    }
    // weitere Wurzeln und Moosbärte rundum unter dem Rand (aus jeder Blickrichtung sichtbar)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + r() * 0.8, ca = Math.cos(a), sa = Math.sin(a);
      if (ca * nx + sa * nz > 0.5) continue; // nicht im abgetrennten Teil
      const R = radius * (0.62 + r() * 0.12), k = Math.max(0.8, size);
      strand(pos, col, uv, [ca * R, rimY(a) - 1.0 - r() * 1.5 * size, sa * R], [ca, sa], (5 + r() * 7) * k, (0.4 + r() * 0.25) * k, i % 2 ? [0.86, 0.64, 0.42] : [0.72, 0.92, 0.42], r);
    }
  };
  return { top: cut(top), under: cut(under, roots), tilt: [(r() - 0.5) * 0.2, (r() - 0.5) * 0.2] as [number, number] };
}

/** Runde 9: Abbruchwand der Heimat – Lage und Überstand des Gleiter-Colliders über die sichtbare Wand (m; ≤ 0 = innerhalb) */
export const GAP_CHECK = { angle: 0, planeR: 0, colliderExcess: NaN };

/** Runde 8: Richtung, in der der Heimat ein großes Stück fehlt (nicht zur Nachbarinsel hin); andere Inseln: null */
function homeGapAngle(seed: number, facing: number[]): number | null {
  if (seed !== 3) return null;
  const r = rng(seed + 5151);
  for (let t = 0; t < 20; t++) {
    const a = r() * TAU;
    if (!facing.some((f) => Math.abs(((a - f + Math.PI * 3) % TAU) - Math.PI) < 1.0)) return a;
  }
  return null;
}

/**
 * Runde 7 – hängender Strang (Wurzel, Moosbart): 4-kantig, 5 Abschnitte, hängt von base nach unten und leicht nach außen (out),
 * schwingt seitlich. Nicht-indiziert in pos/col/uv; Rückgabe = Anzahl Ecken.
 */
function strand(pos: number[], col: number[], uv: number[], base: number[], out: [number, number], len: number, rad: number, c: number[], r: () => number) {
  const sides = ART_RUNTIME.touch ? 3 : 4, segs = ART_RUNTIME.touch ? 3 : 5, ox = out[0], oz = out[1], tx = -oz, tz = ox;
  const sway = (r() - 0.5) * 0.5 * len, curl = 0.12 + r() * 0.12;
  // Knicke je Ring (wurzelartig statt gerader Zapfen)
  const kink: number[] = [];
  for (let i = 0; i <= segs; i++) kink.push(i === 0 ? 0 : (r() - 0.5) * rad * 3, i === 0 ? 0 : (r() - 0.5) * rad * 3);
  const ring = (u: number) => {
    const ki = Math.round(u * segs) * 2;
    const px = base[0] + ox * (curl * len * Math.sin(u * 1.4) + kink[ki]) + tx * (sway * u * u + kink[ki + 1]);
    const pz = base[2] + oz * (curl * len * Math.sin(u * 1.4) + kink[ki]) + tz * (sway * u * u + kink[ki + 1]);
    const py = base[1] - u * len, rr = rad * (1 - u * 0.75);
    const pts: number[][] = [];
    for (let k = 0; k < sides; k++) { const a = (k / sides) * TAU; pts.push([px + (Math.cos(a) * tx + Math.sin(a) * ox) * rr, py, pz + (Math.cos(a) * tz + Math.sin(a) * oz) * rr]); }
    return pts;
  };
  let n = 0;
  for (let sg = 0; sg < segs; sg++) {
    const A = ring(sg / segs), B = ring((sg + 1) / segs);
    const sh = 0.9 + 0.2 * (sg / segs);
    for (let k = 0; k < sides; k++) {
      const k2 = (k + 1) % sides;
      for (const p of [A[k], B[k], A[k2], A[k2], B[k], B[k2]]) { pos.push(p[0], p[1], p[2]); col.push(c[0] * sh, c[1] * sh, c[2] * sh); uv.push(k * 0.5, p[1] * 0.3); n++; }
    }
  }
  return n;
}

/**
 * Runde 7 – Ankerinseln: abgeplatzte Schollen direkt unter dem begehbaren Rand (kippen nach außen, Moos auf der Oberseite) und
 * abgerissene Wurzeln an den Bruchflächen. Nur Darstellung (in der Unterseiten-Geometrie, kein Collider, kein Draw-Call).
 */
function addAnchorBreaks(up: number[], uuv: number[], ucol: number[], uidx: number[], seed: number, radius: number, edge: (a: number) => number, rimY: (a: number) => number,
  facets: { a0: number; w: number; R0: number }[], size: number) {
  const r = rng(seed + 777);
  const pushTri = (pos: number[], col: number[], uv: number[]) => {
    const base = up.length / 3;
    for (let i = 0; i < pos.length / 3; i++) { up.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); ucol.push(col[i * 3], col[i * 3 + 1], col[i * 3 + 2]); uuv.push(uv[i * 2], uv[i * 2 + 1]); uidx.push(base + i); }
  };
  const K = Math.max(0.8, radius / 18);
  // Wurzeln an den Bruchflächen (und einzelne am übrigen Rand)
  const pos: number[] = [], col: number[] = [], uv: number[] = [];
  for (const f of facets) for (let i = 0; i < 4; i++) {
    const a = f.a0 + (r() - 0.5) * f.w * 1.6, ca = Math.cos(a), sa = Math.sin(a);
    const R = Math.min(edge(a) - 0.3, f.R0 / Math.cos(a - f.a0));
    strand(pos, col, uv, [ca * R, rimY(a) - 0.5 - r() * 0.8, sa * R], [ca, sa], (3 + r() * 5) * K, (0.16 + r() * 0.14) * K, i % 3 === 2 ? [0.72, 0.9, 0.42] : [0.95, 0.74, 0.5], r);
  }
  pushTri(pos, col, uv);
}

/**
 * Trümmer (Runde 3): wenige, größere Bruchstücke wie kleine Inseln – Graskappe, Erdband, geschichteter Fels, der nach unten spitz
 * ausläuft, teils mit Würzelchen. Größen gestaffelt, an der Bruchkante zur Nachbarinsel dichter. Alle Brocken einer Insel in einer
 * Geometrie (2 Zeichnungen: Gras, Fels); Wippen und Drehen im Vertex-Shader über das Attribut `bob` (Drehpunkt, Phase, Hub) –
 * keine Matrix-Updates, keine Allokationen pro Bild.
 */
function addDebris(data: IslandData, seed: number, facing: number[], rimY: (a: number) => number, profile: (a: number, d: number) => number) {
  const r = rng(seed + 919);
  const n = makeNoise2D(seed + 931);
  const sizeK = Math.min(1, Math.max(0.4, data.radius / 26));
  type Chunk = { x: number; y: number; z: number; s: number; grass: boolean; hang?: { a: number; tilt: number; kind?: number; yaw?: number } };
  const chunks: Chunk[] = [];
  const place = (a: number, out: number, y: number, s: number, grass: boolean, hang?: Chunk['hang']) => {
    const ed = data.edge(a), d = ed + out;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (chunks.some((c) => Math.hypot(c.x - x, c.y - y, c.z - z) < (c.s + s) * (hang ? 1.05 : 1.25))) return;
    chunks.push({ x, y, z, s, grass, hang });
  };
  // Runde 8: abgerissene Randschollen – hängen mit schmalem Spalt schräg am Rand (Graskappe, Erdband, Fels; Bruchseite zur Insel),
  // machen die Abbruchkante zur Silhouette. Nur Darstellung (kein Collider), nicht vor der Bruchkante zur Nachbarinsel.
  const away = (a: number, w: number) => !facing.some((f) => Math.abs(((a - f + Math.PI * 3) % TAU) - Math.PI) < w);
  const nFloe = Math.round(2 + data.radius / 9), gap0 = homeGapAngle(seed, facing);
  for (let i = 0, t = 0; i < nFloe && t < 40; t++) {
    const a = (i / nFloe) * TAU + r() * 1.4;
    if (!away(a, 0.6) || (gap0 !== null && Math.abs(((a - gap0 + Math.PI * 3) % TAU) - Math.PI) < 0.7)) continue;
    const s = (1.3 + r() * 1.3) * Math.max(0.6, sizeK);
    const before = chunks.length;
    // Runde 9: drei Arten, damit nicht alles wie ein Sims aussieht – 0 schräges Randstück, 1 steil abgekipptes Stück, das tiefer
    // hängt (fast senkrecht, Gras zur Seite), 2 losgebrochener Klotz etwas weiter draußen, um die Hochachse verdreht
    const kind = i % 3 === 0 ? 0 : r() < 0.5 ? 1 : 2, yaw = (r() - 0.5) * 0.9;
    if (kind === 0) place(a, s * 0.8 + 0.3 + r() * 0.4, rimY(a) - 0.15 - s * 0.12 - r() * 0.35, s, r() < 0.85, { a, tilt: 0.32 + r() * 0.24, kind, yaw });
    else if (kind === 1) place(a, s * 0.7 + 0.5 + r() * 0.4, rimY(a) - 0.6 - s * 0.45 - r() * 0.6, s * 0.85, r() < 0.6, { a, tilt: 0.85 + r() * 0.35, kind, yaw });
    else place(a, s * 1.1 + 1.2 + r() * 1.5, rimY(a) - 0.8 - s * 0.6 - r() * 1.2, s * 0.75, r() < 0.5, { a: a + yaw, tilt: (r() - 0.3) * 0.5, kind, yaw });
    if (chunks.length > before) i++;
  }
  // Heimat: an einer Seite fehlt ein großes Stück – es schwebt abgesprengt vor der Bruchkante
  const gapA = homeGapAngle(seed, facing);
  if (gapA !== null) {
    const s = 4.6;
    chunks.push({ x: 0, y: 0, z: 0, s, grass: true, hang: { a: gapA, tilt: -0.14 } });
    const d = data.edge(gapA) + s * 1.1 + 3.2, c = chunks[chunks.length - 1];
    c.x = Math.cos(gapA) * d; c.z = Math.sin(gapA) * d; c.y = rimY(gapA) - 2.6;
  }
  // an der Bruchkante zur Nachbarinsel (Runde 4: ruhiger): 1–3 markante mittlere Brocken nah an der Kante, dazu wenige kleine
  for (const f of facing) {
    const big = Math.max(1, Math.min(3, Math.round((1 + r() * 2) * sizeK)));
    const tiers: [number, number, number, number][] = [[big, 1.7, 1.1, 2.5], [Math.round(3 * sizeK), 0.45, 0.35, 7]];
    for (const [cnt, s0, sv, reach] of tiers) for (let i = 0, t = 0; i < cnt && t < 30; t++) {
      const a = f + (r() - 0.5) * 0.7, s = (s0 + r() * sv) * Math.max(0.6, sizeK);
      const out = 0.6 + s * 0.8 + Math.pow(r(), 1.5) * reach;
      const y = rimY(a) - 0.6 - s * 0.4 - r() * (2 + reach * 0.6);
      const before = chunks.length;
      place(a, out, y, s, r() < 0.8);
      if (chunks.length > before) i++;
    }
  }
  // rund um die Insel: wenige kleine, eher unter dem Rand
  for (let i = 0, t = 0; i < Math.round(3 * sizeK) && t < 40; t++) {
    const a = r() * TAU;
    if (facing.some((f) => Math.abs(((a - f + Math.PI * 3) % TAU) - Math.PI) < 0.5)) continue;
    const s = (0.35 + r() * 0.6) * Math.max(0.6, sizeK);
    const before = chunks.length;
    place(a, 1.2 + r() * 4, Math.min(rimY(a) - 2, profile(a, data.edge(a) * 0.95)) - r() * 3, s, r() < 0.5);
    if (chunks.length > before) i++;
  }

  const gp: number[] = [], guv: number[] = [], gc: number[] = [], gb: number[] = [], gi: number[] = [];
  const rp: number[] = [], ruv: number[] = [], rc: number[] = [], rb: number[] = [], ri: number[] = [];
  const tG = ART.tile.grass, tR = ART.tile.rock;
  const SIDES = ART_RUNTIME.touch ? 7 : 9, K = ART_RUNTIME.touch ? 5 : 6;
  const root = new THREE.Vector3();
  chunks.forEach((c, ci) => {
    let rot = r() * TAU;
    const phase = r(), amp = c.hang ? (c.hang.kind === 2 ? 0.08 : 0.02) : 0.06 + 0.16 / (1 + c.s);
    const H = c.s * (c.hang ? 1.1 + r() * 0.7 : 0.75 + r() * 0.8), off = r() * 40;
    // leichte Schräglage: jeder Brocken kippt anders (Kippachse um den Drehpunkt); Randschollen kippen nach außen ab
    const tiltA = c.hang ? c.hang.a : r() * TAU, tilt = c.hang ? -c.hang.tilt : (r() - 0.3) * 0.35;
    const tc = Math.cos(tilt), ts = Math.sin(tilt), kx = Math.cos(tiltA), kz = Math.sin(tiltA);
    const rad: number[] = [];
    // Umriss mit einer geraden Bruchseite (bei Randschollen zur Insel gedreht)
    const brk = Math.floor(r() * SIDES);
    if (c.hang) rot = c.hang.a + Math.PI - ((brk + 0.5) / SIDES) * TAU + (c.hang.yaw ?? 0) * (c.hang.kind === 2 ? 1 : 0.35);
    for (let k = 0; k < SIDES; k++) rad.push(k === brk || k === (brk + 1) % SIDES ? (c.hang ? 0.62 : 0.78) : 0.82 + r() * 0.35);
    const tipX = (r() - 0.5) * 0.5 * c.s, tipZ = (r() - 0.5) * 0.5 * c.s;
    const ringPt = (k: number, row: number, out: number[]) => {
      const a = rot + (k / SIDES) * TAU, u = row / K;
      const step = mixn(1, 0.78, smooth(0.36, 0.42, u)) * mixn(1, 0.8, smooth(0.66, 0.72, u));
      const rr = c.s * rad[k % SIDES] * (u > 0.99 ? 0.08 : Math.pow(1 - u, 0.38)) * step * (0.82 + 0.36 * n(k * 1.7 + ci * 3, row * 0.9));
      const y = row === 0 ? 0 : row === 1 ? -0.16 * c.s : -H * Math.pow(u, 1.1);
      // lokal → gekippt (Drehung um die waagrechte Achse (−kz, kx))
      let lx = Math.cos(a) * rr + tipX * u * u, lz = Math.sin(a) * rr + tipZ * u * u;
      if (c.hang && c.s < 4 && c.hang.kind !== 2) {
        // Randscholle: entlang des Rands gestreckt, quer schmal (abgerissenes Randstück statt runder Brocken); steile Stücke kürzer
        const st = c.hang.kind === 1 ? 1.15 : 1.5;
        const ca = Math.cos(c.hang.a), sa = Math.sin(c.hang.a), ra = (lx * ca + lz * sa) * 0.65, ta = (-lx * sa + lz * ca) * st;
        lx = ra * ca - ta * sa; lz = ra * sa + ta * ca;
      }
      const along = lx * kx + lz * kz;
      const ax = along * tc - y * ts, ay = along * ts + y * tc;
      out[0] = c.x + lx + kx * (ax - along); out[1] = c.y + ay; out[2] = c.z + lz + kz * (ax - along);
    };
    const q = [0, 0, 0];
    // Fels (inkl. Erdband) – Zeilen 0..K, eigene Ecken je Zeile, Naht doppelt für die Textur
    const base = rp.length / 3;
    for (let row = 0; row <= K; row++) for (let k = 0; k <= SIDES; k++) {
      ringPt(k, row, q);
      rp.push(q[0], q[1], q[2]);
      ruv.push((k / SIDES) * Math.max(1, Math.round((TAU * c.s) / tR)) + off, q[1] / tR);
      const ly = q[1] - c.y;
      let col: number[];
      if (row <= 1) col = [0.62, 0.48, 0.36];
      else {
        const st = stratum(ly * 1.4 - off), Bc = BAND[STRATA[st.i].c], L = BAND_L[STRATA[st.i].c] * (0.85 + 0.2 * n(k, row + ci));
        col = [Bc[0] * L, Bc[1] * L, Bc[2] * L];
      }
      rc.push(col[0], col[1], col[2]);
      rb.push(c.x, c.z, phase, amp);
    }
    const W = SIDES + 1;
    for (let row = 0; row < K; row++) for (let k = 0; k < SIDES; k++) {
      const a = base + row * W + k, b = a + 1, c2 = a + W, d = c2 + 1;
      ri.push(a, b, c2, b, d, c2);
    }
    // Deckel: Gras (Fächer, Mitte leicht gewölbt) oder Fels
    const P = c.grass ? gp : rp, U = c.grass ? guv : ruv, C = c.grass ? gc : rc, Bb = c.grass ? gb : rb, I = c.grass ? gi : ri;
    const tb = P.length / 3;
    P.push(c.x, c.y + 0.08 * c.s, c.z); U.push(c.x / tG, c.z / tG);
    const top = c.grass ? [0.95, 1.0, 0.9] : [0.8, 0.76, 0.7];
    C.push(top[0], top[1], top[2]); Bb.push(c.x, c.z, phase, amp);
    for (let k = 0; k <= SIDES; k++) {
      ringPt(k, 0, q);
      const ex = (q[0] - c.x) * 1.04 + c.x, ez = (q[2] - c.z) * 1.04 + c.z;
      P.push(ex, q[1] + 0.02, ez); U.push(ex / tG, ez / tG); C.push(top[0] * 0.92, top[1] * 0.92, top[2] * 0.92); Bb.push(c.x, c.z, phase, amp);
    }
    for (let k = 0; k < SIDES; k++) I.push(tb, tb + 2 + k, tb + 1 + k);
    // Würzelchen an größeren Brocken
    if (c.grass && c.s > 0.7) {
      const nr = 1 + Math.floor(r() * 3);
      for (let j = 0; j < nr; j++) {
        const k = Math.floor(r() * SIDES);
        ringPt(k, 2, q);
        const len = c.s * (0.8 + r() * 1.4);
        const path: THREE.Vector3[] = [], radii: number[] = [];
        for (let t = 0; t <= 4; t++) {
          const f = t / 4;
          path.push(root.set(q[0] + (q[0] - c.x) * 0.1 * f + Math.sin(f * 3 + j) * 0.15 * c.s * f, q[1] - len * f, q[2] + (q[2] - c.z) * 0.1 * f).clone());
          radii.push(mixn(0.05 * c.s + 0.02, 0.006, f));
        }
        const g = taperTube(path, radii, 4, false);
        const gpos = g.attributes.position, gidx = g.index!;
        const rb0 = rp.length / 3;
        for (let v = 0; v < gpos.count; v++) {
          rp.push(gpos.getX(v), gpos.getY(v), gpos.getZ(v)); ruv.push(v * 0.1, 0); rc.push(0.34, 0.24, 0.17); rb.push(c.x, c.z, phase, amp);
        }
        for (let v = 0; v < gidx.count; v++) ri.push(rb0 + gidx.getX(v));
        g.dispose();
      }
    }
  });
  // Felsblöcke der Oberseite (stehen still: Hub 0), eigene Normalen bleiben erhalten
  const BG = BOULDER_GEO.get(data);
  const bStart = rp.length / 3;
  if (BG) {
    for (let k = 0; k < BG.pos.length / 3; k++) { rb.push(0, 0, 0, 0); ri.push(bStart + k); }
    rp.push(...BG.pos); ruv.push(...BG.uv); rc.push(...BG.col);
  }
  if (!rp.length) return null;
  const build = (P: number[], U: number[], C: number[], Bb: number[], I: number[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setAttribute('bob', new THREE.Float32BufferAttribute(Bb, 4));
    const rk = new Float32Array(P.length / 3);
    if (P === rp && BG) rk.fill(0.75, bStart);
    g.setAttribute('rocky', new THREE.Float32BufferAttribute(rk, 1));
    g.setIndex(I);
    g.computeVertexNormals();
    return g;
  };
  const rockG = build(rp, ruv, rc, rb, ri);
  if (BG) (rockG.attributes.normal.array as Float32Array).set(BG.nrm, bStart * 3);
  return { rock: rockG, grass: gi.length ? build(gp, guv, gc, gb, gi) : null };
}

/** Trümmer-Zeichnungen an die Insel hängen (frisch gebaut oder aus dem Cache) */
function attachDebris(data: IslandData, seed: number, g: { rock: THREE.BufferGeometry; grass: THREE.BufferGeometry | null }) {
  const host = data.group.children[0];
  const rockM = new THREE.Mesh(g.rock, artMaterial('rock', 'crystal', true));
  rockM.receiveShadow = true;
  rockM.name = 'art:debris';
  host.add(rockM);
  let t = tris(g.rock);
  if (g.grass) {
    const grassM = new THREE.Mesh(g.grass, artMaterial('terrain', 'crystal', true));
    grassM.name = 'art:debris';
    host.add(grassM);
    t += tris(g.grass);
  }
  ART_STATS[`insel ${seed} trümmer`] = t;
}

function addStream(data: IslandData, T: ReturnType<typeof buildTerrain>, spec: ReturnType<typeof terrainSpec>, bodyAt: (a: number, u: number, out: number[]) => void) {
  const angD = (a: number, b: number) => Math.abs(((a - b) % TAU + TAU * 1.5) % TAU - Math.PI);
  let best = -1, bestY = -Infinity;
  for (let k = 0; k < 180; k++) {
    const a = (k / 180) * TAU;
    if (spec.quietAng.some((q) => angD(a, q.a) < q.half * 2) || spec.facing.some((f) => angD(a, f) < 0.9)) continue;
    if (T.rimY(a) > bestY) { bestY = T.rimY(a); best = a; }
  }
  if (best < 0) return;
  const a = best, ca = Math.cos(a), sa = Math.sin(a), tx = -sa, tz = ca;
  const tmp = [0, 0, 0];
  bodyAt(a, -1, tmp);
  const r0 = Math.hypot(tmp[0], tmp[2]) + 0.12, y0 = tmp[1] - 0.1, drop = 16;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const N = 14;
  for (let i = 0; i <= N; i++) {
    const t = i / N, out = r0 + 0.25 * t + 1.6 * t * t, w = 0.28 + 0.45 * t, y = y0 - drop * Math.pow(t, 1.15);
    for (const side of [-1, 1]) { pos.push(ca * out + tx * w * side, y, sa * out + tz * w * side); uv.push(side * 0.5 + 0.5, t); }
    if (i < N) { const b = i * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, streamMaterial());
  m.name = 'art:stream';
  m.renderOrder = 2;
  data.group.children[0].add(m);
}

const BOULDERS = new WeakMap<IslandData, { x: number; z: number; r: number }[]>();
const BOULDER_GEO = new WeakMap<IslandData, { pos: number[]; nrm: number[]; uv: number[]; col: number[] }>();
function addBoulders(data: IslandData, seed: number, T: ReturnType<typeof buildTerrain>) {
  const r = rng(seed + 4711);
  const prot = terrainSpec(seed, data.radius).protect;
  const spots: { x: number; z: number; s: number; y: number }[] = [];
  for (const f of T.forms) {
    const n = 2 + Math.floor(r() * 3);
    for (let i = 0, t = 0; i < n && t < 20; t++) {
      const along = (r() * 2 - 1) * f.len, side = r() < 0.75 ? f.ws * (0.75 + r() * 0.5) : -f.wg * (0.2 + r() * 0.3);
      const x = f.x + f.ux * along - f.uz * side, z = f.z + f.uz * along + f.ux * side;
      const a = Math.atan2(z, x);
      if (Math.hypot(x, z) > T.edge(a) * 0.86 || prot.some((p) => Math.hypot(p.x - x, p.z - z) < p.rIn + 2.2)) continue;
      const s = 0.8 + r() * 1.1;
      if (spots.some((p) => Math.hypot(p.x - x, p.z - z) < (p.s + s) * 0.8)) continue;
      spots.push({ x, z, s, y: T.heightAt(x, z) }); i++;
    }
  }
  if (!spots.length) return;
  const D = getShared();
  const rk = D.rocks[seed % 3];
  // eingebacken in die Fels-Zeichnung der Trümmer (Hub 0 = steht still): keine eigene Zeichnung
  const G = rk.geometry, GP = G.attributes.position, GN = G.attributes.normal, GU = G.attributes.uv, GC = G.attributes.color;
  const bake = { pos: [] as number[], nrm: [] as number[], uv: [] as number[], col: [] as number[] };
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
  const cv = Array.from(data.colliderVertices), ci = Array.from(data.colliderIndices);
  const avoid: { x: number; z: number; r: number }[] = [];
  spots.forEach((b, i) => {
    const sy = b.s * (0.7 + r() * 0.5), yaw = r() * 6;
    m.compose(p.set(b.x, b.y - 0.12 * b.s, b.z), q.setFromEuler(e.set((r() - 0.5) * 0.3, yaw, (r() - 0.5) * 0.3)), sc.set(b.s * (1 + r() * 0.4), sy, b.s));
    nm.getNormalMatrix(m);
    for (let k = 0; k < GP.count; k++) {
      v.set(GP.getX(k), GP.getY(k), GP.getZ(k)).applyMatrix4(m); bake.pos.push(v.x, v.y, v.z);
      v.set(GN.getX(k), GN.getY(k), GN.getZ(k)).applyMatrix3(nm).normalize(); bake.nrm.push(v.x, v.y, v.z);
      bake.uv.push(GU.getX(k) + i * 0.37, GU.getY(k)); bake.col.push(GC.getX(k), GC.getY(k), GC.getZ(k));
    }
    // Hülle: Achteck-Doppelpyramide, etwas kleiner als die Darstellung (Fels-Kit ~0,6 m Radius, 0,5 m hoch)
    const base = cv.length / 3, rad = 0.55 * b.s, top = b.y + 0.42 * sy;
    for (let k = 0; k < 8; k++) { const a = yaw + (k / 8) * TAU; cv.push(b.x + Math.cos(a) * rad, b.y + 0.12 * sy, b.z + Math.sin(a) * rad); }
    cv.push(b.x, top, b.z, b.x, b.y - 0.4, b.z);
    for (let k = 0; k < 8; k++) { const k2 = (k + 1) % 8; ci.push(base + k, base + 8, base + k2, base + k2, base + 9, base + k); }
    avoid.push({ x: b.x, z: b.z, r: b.s * 1.1 });
  });
  data.colliderVertices = new Float32Array(cv);
  data.colliderIndices = new Uint32Array(ci);
  BOULDERS.set(data, avoid);
  BOULDER_GEO.set(data, bake);
  ART_STATS[`insel ${seed} blöcke`] = spots.length;
}

/** Höhe der Unterseite unter dem Punkt im Abstand d (Richtung a) – für Wurzeln */
function underY(data: IslandData, a: number, d: number): number {
  const U = UNDER.get(data);
  return U ? U.profile(a, d) : -data.radius * 0.35 * (1 - d / data.radius);
}

// ---------- Bewuchs ----------

/**
 * Runde 24b: Kronentöne (Astra, Eigenfarb-Richtwerte dunkles Oliv #414b35, mittleres #62694c, helleres #85815b, dazu ein Zwischenton):
 * Tönung = Zielfarbe / (mittlere Laubtextur linear 0,38/0,43/0,32 × mittlere Kronenschattierung 0,8), im Sonnenlicht um ~12 %
 * zurückgenommen (der helle Ton etwas grüner), gedämpft statt grellgrün.
 * Jede Krone bekommt einen der Töne; kein globaler Graufilter.
 */
const LEAF_TINTS_PROC = ['#6c7561', '#9ea186', '#cdc4a0', '#888d76'];
/**
 * Runde 24c: gemalte Laubkachel – die Eigenfarbe steckt in der Kachel. Die Tönung ist fast neutral (kein abdunkelnder Grundton,
 * Astra: Kronen im Fernbild sonst fast schwarz), nur leicht je Krone verschoben (grünlich, warm, kühl, etwas dunkler) als
 * Makrovariation; Helligkeit über ART.painted.cells.leaves.
 */
const LEAF_TINTS_PAINT = ['#ffffff', '#eef2ec', '#f6f6ee', '#e4e8e0']; // Runde 24d: ohne warmen (gelben) Ton
const leafTints = () => (usesPainted('leaves') ? LEAF_TINTS_PAINT : LEAF_TINTS_PROC);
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

function crownGeo(shape: ReturnType<typeof treeShape>, tint: string, phase = 0, warm = true): THREE.BufferGeometry {
  const kit = new Kit(3);
  shape.blobs.forEach(([x, y, z, s], i) => kit.add(shape.blobGeo(i * 3.1, ART_RUNTIME.touch ? 0 : 1), 'leaves', { pos: [x, y, z], scale: [s, s, s], tint, vary: 0.14, occlude: false }));
  const { geometry } = kit.finish({ ground: null, aoScale: 0.6 });
  // Runde 24c: jede Krone eine eigene UV-Phase (gegen die Wiederholung der Blattbüschel)
  const UV = geometry.attributes.uv;
  if (UV && phase) for (let i = 0; i < UV.count; i++) UV.setXY(i, UV.getX(i) + phase * 0.37, UV.getY(i) + phase * 0.61);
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
    // Runde 24d: mit gemalter Laubkachel oben kaum wärmer (das Rot-Blau-Gefälle machte die Krone gelb)
    const w = warm ? 1 : 0.3;
    Cc.setXYZ(i, Cc.getX(i) * k * mixn(1 - 0.1 * w, 1 + 0.05 * w, t), Cc.getY(i) * k, Cc.getZ(i) * k * mixn(1 + 0.05 * w, 1 - 0.1 * w, t));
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

/** Runde 24b: Grundfarbe der Grasbüschel (linear) passend zur gemalten Wiese (oliv statt saftgrün) */
const TUFT_C = [0.25, 0.27, 0.1];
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
      for (const t of [0, 1, 2, 0, 2, 3]) { pos.push(...v[t]); const c = cs[t]; col.push(TUFT_C[0] * c, TUFT_C[1] * c, TUFT_C[2] * c); nrm.push(dx * 0.4, 0.9, dz * 0.4); }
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

function getShared(): NonNullable<typeof shared> {
  if (shared) return shared;
  // Runde 15: Stämme, Kronen und Grasbüschel aus dem Geometrie-Cache (Formen hängen nur vom Code und der Touch-Stufe ab)
  const LEAF_TINTS = leafTints();
  const names = ['t0', 't1', 't2', ...[0, 1, 2].flatMap((k) => LEAF_TINTS.map((_, c) => `c${k}:${c}`)), 'tuft'] as const;
  const G = cachedGeos(geoKey('bewuchs', ART_RUNTIME.touch, LEAF_TINTS[0]), names as readonly string[], () => {
    const shapes = [0, 1, 2].map(treeShape);
    const out: Record<string, THREE.BufferGeometry> = { tuft: tuftGeo() };
    shapes.forEach((s, k) => { out[`t${k}`] = s.trunk; LEAF_TINTS.forEach((t, c) => { out[`c${k}:${c}`] = crownGeo(s, t, k * 4 + c + 1, LEAF_TINTS === LEAF_TINTS_PROC); }); });
    return out;
  });
  const crowns = new Map<string, THREE.BufferGeometry>();
  [0, 1, 2].forEach((k) => LEAF_TINTS.forEach((_, c) => crowns.set(`${k}:${c}`, G[`c${k}:${c}`])));
  return shared = {
    trunks: [G.t0, G.t1, G.t2], crowns,
    rocks: [0, 1, 2].map(rockGeo),
    tuft: G.tuft,
    tuftMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }),
  };
}

/**
 * Ersatz für decorateIsland mit identischer Zufallsfolge: gleiche Plätze, Größen und Drehungen (Collider unverändert),
 * dazu Wurzeln an der Unterseite und Grasbüschel (beides ohne Collider, als Kinder des Insel-Meshes).
 */
export function artDecorate(data: IslandData, seed: number, avoid: { x: number; z: number; r: number }[], opts: { count?: number; roots?: number; crowns?: THREE.Mesh[] } = {}): { x: number; z: number }[] {
  const r = rng(seed);
  const D = getShared();
  const avoidAll = [...avoid, ...(BOULDERS.get(data) ?? [])];
  const free = (x: number, z: number) => avoidAll.every((a) => Math.hypot(x - a.x, z - a.z) > a.r);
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
      const ci = Math.floor(r() * LEAF_TINTS_PROC.length);
      const crownRot = r() * 6;
      const shape = Math.floor(Math.abs(Math.sin(x * 12.9898 + z * 78.233)) * 43758.5453) % 3;
      const trunk = new THREE.Mesh(D.trunks[shape], barkMat);
      const crown = new THREE.Mesh(D.crowns.get(`${shape}:${ci}`)!, leafMat);
      crown.position.y = 2.45; crown.rotation.y = crownRot;
      trunk.name = 'art:trunk'; crown.name = 'art:crown';
      tree.add(trunk, crown);
      opts.crowns?.push(crown);
      tree.scale.setScalar(s); tree.position.set(x, y - 0.05, z); tree.rotation.y = r() * 6;
      // Runde 24c: Kronen empfangen keinen Schatten – die Selbstverschattung durch die eigenen Blattbüschel (Alpha-Test) legte
      // die Krone fast ganz in den Schatten (Fernbild fast schwarz); Licht und Tiefe kommen aus der Kronenschattierung (Vertex-Farben)
      trunk.castShadow = crown.castShadow = true; trunk.receiveShadow = true; crown.receiveShadow = false;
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
  // Ranken: hängen von der Bruchkante über die Wand, dunkelgrün, mit ein paar Blattknoten
  const U = UNDER.get(data);
  if (U) {
    const nV = Math.round(data.radius * (ART_RUNTIME.touch ? 0.5 : 0.9));
    for (let i = 0; i < nV; i++) {
      const a = r() * Math.PI * 2, e = data.edge(a), y0 = U.rimY(a) - 0.25;
      const len = 1.2 + r() * 4.5, ox = Math.cos(a), oz = Math.sin(a), tx = -oz, tz = ox;
      const path: THREE.Vector3[] = [], radii: number[] = [];
      const sw = (r() - 0.5) * 0.8;
      for (let k = 0; k <= 5; k++) {
        const t = k / 5, out = e + 0.12 + t * 0.35 + Math.sin(t * 4 + i) * 0.08;
        path.push(new THREE.Vector3(ox * out + tx * sw * t * t, y0 - t * len, oz * out + tz * sw * t * t));
        radii.push(mixn(0.03, 0.01, t));
      }
      kit.add(taperTube(path, radii, 3), 'grass', { uv: 'keep', tint: '#4f6a30', occlude: false, wear: 0, vary: 0.2 });
      // Blattbüschel entlang der Ranke (Laub-Material mit Alpha: lockere Blätter statt Kugeln)
      for (let k = 0; k < 5; k++) {
        if (r() < 0.55) continue;
        const p = path[k], s = (0.13 + r() * 0.13) * (1 - k * 0.1);
        kit.add(new THREE.IcosahedronGeometry(s, 0), 'leaves', { pos: [p.x + ox * s * 0.4, p.y - s * 0.3, p.z + oz * s * 0.4], scale: [1, 1.3, 1], tint: leafTints()[i % 4], occlude: false, wear: 0, vary: 0.2 });
      }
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
  const nT = Math.round(((area / 100) * ART.island.tuftsPer100 + Math.PI * 2 * data.radius * ART.island.fringePerM) * (ART_RUNTIME.touch ? ART.island.tuftTouch : 1));
  const tufts = new THREE.InstancedMesh(D.tuft, D.tuftMat, nT);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler(), tc = new THREE.Color();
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
    // Runde 16: Büschel in drei Tönen (satt, mittel, trocken) – aus der weiteren Kamera wirkten sie als gleichförmige Tupfen
    // Runde 24b: Oliv, Salbei-Oliv und Stroh wie die gemalte Wiese
    const tn = rr();
    tufts.setColorAt(k, tc.setRGB(...(tn < 0.4 ? [0.9, 1.0, 0.82] : tn < 0.75 ? [1.05, 1.02, 0.95] : [1.4, 1.2, 0.85]) as [number, number, number]));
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
    const a = rr() * Math.PI * 2, e2 = data.edge(a) + 0.08;
    const s = 0.25 + rr() * 0.4;
    const ry = UNDER.get(data)?.rimY(a) ?? 0.1;
    kb.add(chamferBox(s * 1.4, s, s * 1.1, s * 0.25), 'rock', { pos: [Math.cos(a) * e2, ry - 0.4 - rr() * 0.2, Math.sin(a) * e2], rot: [rr() * 0.5, -a, rr() * 0.4] });
  }
  if (!kb.empty) {
    const st = kb.finish({ ground: null });
    host.add(new THREE.Mesh(st.geometry, artMaterials(st.keys)));
  }
  return placedAt;
}
