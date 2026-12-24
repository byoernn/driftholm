import * as THREE from 'three/webgpu';
import { rng } from '../core/math';
import { TUNING } from '../config/tuning';
import { ART_RUNTIME } from './config';
import { mixn, smooth } from './noise';

/**
 * M8 Runde 15 – Basaltnadel im neuen Stil: kein glatter Sechskant-Stapel, sondern ein Bündel echter Basaltsäulen.
 * - Hauptsäule: unregelmäßiges Sechseck, nach oben verjüngt, quer geklüftet (Säulentrommeln 1,2–2,6 m mit Fugen und leicht
 *   versetzten Trommeln); begehbarer, flacher Kopf genau bei `height` mit Radius ≈ needleTop (wie der Collider).
 * - Nebensäulen: 4–7 schlankere Säulen dicht an der Hauptsäule, verschieden hoch, Köpfe schräg abgebrochen.
 * - Am Fuß abgestürzte Säulentrommeln (Schutt).
 * - Farbe je Säule leicht verschieden (kühles Grau bis Rostbraun), Köpfe aschebestäubt, Fugen dunkel; Glut nur in den Fugen des
 *   unteren Drittels (Attribut `glow`) – gerade, waagrechte Glutfugen statt Konturlinien.
 * Spielwerte und Collider bleiben unverändert (Zylinder needleTop aus den Spielwerten); die Darstellung bleibt im Rahmen needleBase.
 */

interface Buf { p: number[]; n: number[]; uv: number[]; c: number[]; g: number[] }
const v3 = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();

/** Dreieck mit Flächennormale (flache Facetten) */
function tri(b: Buf, P: number[][], C: number[][], G: number[], U: number[][]) {
  e1.set(P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]);
  e2.set(P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]);
  v3.crossVectors(e1, e2).normalize();
  for (let i = 0; i < 3; i++) {
    b.p.push(P[i][0], P[i][1], P[i][2]); b.n.push(v3.x, v3.y, v3.z);
    b.c.push(C[i][0], C[i][1], C[i][2]); b.g.push(G[i]); b.uv.push(U[i][0], U[i][1]);
  }
}

// Runde 16: kühler (Blaugrau statt Braungrau) – im warmen Abendlicht des Glutriffs wirkten die Nadeln sonst braun
const BASALT = [[0.33, 0.34, 0.38], [0.36, 0.36, 0.39], [0.3, 0.31, 0.36], [0.38, 0.37, 0.39], [0.34, 0.35, 0.4]];
const ASH = [0.62, 0.58, 0.53];

/**
 * Eine Säule: Sechseck (Radien/Winkel gestört), Ringe von unten nach oben; an jeder Fuge eine schmale Kerbe.
 * `tilt` (x/z-Steigung je m) neigt den Kopf (abgebrochene Nebensäulen); `flatTop` = begehbarer Kopf auf genau `y1`.
 */
function column(b: Buf, r: () => number, o: { x: number; z: number; r0: number; r1: number; y0: number; y1: number; tiltX?: number; tiltZ?: number; glowK: number; flatTop: boolean; H: number; capBottom?: boolean }) {
  const S = 6;
  const rot = r() * Math.PI;
  const ang: number[] = [], rad: number[] = [];
  for (let k = 0; k < S; k++) { ang.push(rot + (k / S) * Math.PI * 2 + (r() - 0.5) * 0.22); rad.push(0.9 + r() * 0.2); }
  const base = BASALT[Math.floor(r() * BASALT.length)], cv = 0.9 + r() * 0.2;
  // Trommeln: Fugenhöhen
  const joints: number[] = [];
  for (let y = o.y0 + 0.8 + r() * 1.2; y < o.y1 - 0.9; y += 1.2 + r() * 1.4) joints.push(y);
  // Ringe: (y, Radiusfaktor, Versatz x/z, Fugenglut)
  const rings: { y: number; k: number; ox: number; oz: number; glow: number; dark: number }[] = [];
  let ox = 0, oz = 0;
  rings.push({ y: o.y0, k: 1, ox, oz, glow: 0, dark: 0.75 });
  for (const j of joints) {
    const lift = (j - o.y0) / Math.max(1, o.H);
    const gk = o.glowK * smooth(0.6, 0.05, lift) * (r() < 0.65 ? 0.6 + r() * 0.4 : 0.08);
    const c = 0.07;
    rings.push({ y: j - c, k: 1, ox, oz, glow: gk * 0.15, dark: 0.9 });
    ox += (r() - 0.5) * 0.12; oz += (r() - 0.5) * 0.12;
    rings.push({ y: j, k: 0.9, ox: (ox + rings[rings.length - 1].ox) / 2, oz: (oz + rings[rings.length - 1].oz) / 2, glow: gk, dark: 0.45 });
    rings.push({ y: j + c, k: 0.985, ox, oz, glow: gk * 0.15, dark: 0.9 });
  }
  rings.push({ y: o.y1, k: o.flatTop ? 1 : 0.97, ox, oz, glow: 0, dark: 1 });
  const tx = o.tiltX ?? 0, tz = o.tiltZ ?? 0;
  const pt = (ri: number, k: number) => {
    const R = rings[ri], f = (R.y - o.y0) / Math.max(0.01, o.y1 - o.y0);
    const rr = mixn(o.r0, o.r1, f) * R.k * rad[k % S];
    const x = o.x + R.ox + Math.cos(ang[k % S]) * rr, z = o.z + R.oz + Math.sin(ang[k % S]) * rr;
    const y = ri === rings.length - 1 && !o.flatTop ? R.y + (x - o.x) * tx + (z - o.z) * tz : R.y;
    return [x, y, z];
  };
  const col = (ri: number, k: number) => {
    const R = rings[ri], hy = (R.y - o.y0) / Math.max(1, o.H);
    // Farbe: Grundton je Säule, Flächen leicht verschieden (Bruchflächen), unten wärmer (Glutlicht/Oxid), oben etwas heller
    const face = 0.9 + ((k * 7 + Math.floor(R.y)) % 5) * 0.05;
    const warm = smooth(0.35, 0, hy) * 0.07;
    const l = cv * face * R.dark * mixn(0.92, 1.08, hy);
    return [base[0] * l + warm, base[1] * l + warm * 0.4, base[2] * l];
  };
  const per = (2 * Math.PI * mixn(o.r0, o.r1, 0.5)) / S;
  for (let ri = 0; ri < rings.length - 1; ri++) for (let k = 0; k < S; k++) {
    const a = pt(ri, k), bb = pt(ri, k + 1), c = pt(ri + 1, k), d = pt(ri + 1, k + 1);
    const ca = col(ri, k), cb = col(ri, k + 1), cc = col(ri + 1, k), cd = col(ri + 1, k + 1);
    const ga = rings[ri].glow, gc = rings[ri + 1].glow;
    const u0 = k * per * 0.45, u1 = (k + 1) * per * 0.45;
    tri(b, [a, c, bb], [ca, cc, cb], [ga, gc, ga], [[u0, a[1] * 0.45], [u0, c[1] * 0.45], [u1, bb[1] * 0.45]]);
    tri(b, [bb, c, d], [cb, cc, cd], [ga, gc, gc], [[u1, bb[1] * 0.45], [u0, c[1] * 0.45], [u1, d[1] * 0.45]]);
  }
  // Kopf: begehbar flach mit Fase, sonst schräg gebrochen; aschebestäubt
  const top = rings.length - 1;
  let cx = 0, cy = 0, cz = 0;
  const P: number[][] = [];
  for (let k = 0; k < S; k++) { const p = pt(top, k); P.push(p); cx += p[0]; cy += p[1]; cz += p[2]; }
  cx /= S; cy /= S; cz /= S;
  const ash = (w: number) => [mixn(base[0], ASH[0], w) * cv, mixn(base[1], ASH[1], w) * cv, mixn(base[2], ASH[2], w) * cv];
  if (o.flatTop) {
    // Fase: innerer Ring 8 cm tiefer eingerückt? – nein: Kopf bleibt auf y1 (Stand), Fase nach außen-unten
    const inner = P.map((p) => [cx + (p[0] - cx) * 0.9, o.y1, cz + (p[2] - cz) * 0.9]);
    for (let k = 0; k < S; k++) {
      const k2 = (k + 1) % S;
      const a = [P[k][0], o.y1 - 0.12, P[k][2]], bb = [P[k2][0], o.y1 - 0.12, P[k2][2]];
      tri(b, [a, inner[k], bb], [ash(0.3), ash(0.7), ash(0.3)], [0, 0, 0], [[a[0] * 0.45, a[2] * 0.45], [inner[k][0] * 0.45, inner[k][2] * 0.45], [bb[0] * 0.45, bb[2] * 0.45]]);
      tri(b, [bb, inner[k], inner[k2]], [ash(0.3), ash(0.7), ash(0.7)], [0, 0, 0], [[bb[0] * 0.45, bb[2] * 0.45], [inner[k][0] * 0.45, inner[k][2] * 0.45], [inner[k2][0] * 0.45, inner[k2][2] * 0.45]]);
      tri(b, [inner[k], [cx, o.y1, cz], inner[k2]], [ash(0.7), ash(0.85), ash(0.7)], [0, 0, 0], [[inner[k][0] * 0.45, inner[k][2] * 0.45], [cx * 0.45, cz * 0.45], [inner[k2][0] * 0.45, inner[k2][2] * 0.45]]);
    }
  } else {
    for (let k = 0; k < S; k++) {
      const k2 = (k + 1) % S;
      tri(b, [P[k], [cx, cy, cz], P[k2]], [ash(0.35), ash(0.6), ash(0.35)], [0, 0, 0], [[P[k][0] * 0.45, P[k][2] * 0.45], [cx * 0.45, cz * 0.45], [P[k2][0] * 0.45, P[k2][2] * 0.45]]);
    }
  }
  if (o.capBottom) {
    const B: number[][] = [];
    let bx = 0, bz = 0;
    for (let k = 0; k < S; k++) { const p = pt(0, k); B.push(p); bx += p[0] / S; bz += p[2] / S; }
    const cc = col(0, 0);
    for (let k = 0; k < S; k++) {
      const k2 = (k + 1) % S;
      tri(b, [B[k2], [bx, o.y0, bz], B[k]], [cc, cc, cc], [0, 0, 0], [[B[k2][0] * 0.45, B[k2][2] * 0.45], [bx * 0.45, bz * 0.45], [B[k][0] * 0.45, B[k][2] * 0.45]]);
    }
  }
}

/** Abgestürzte Säulentrommel: kurzes Sechseckprisma, gekippt, halb im Boden */
function drum(b: Buf, r: () => number, x: number, z: number, rad: number, len: number) {
  const tmp: Buf = { p: [], n: [], uv: [], c: [], g: [] };
  column(tmp, r, { x: 0, z: 0, r0: rad, r1: rad * 0.97, y0: -len / 2, y1: len / 2, glowK: 0, flatTop: false, H: len, capBottom: true });
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.PI / 2 + (r() - 0.5) * 0.6, r() * Math.PI * 2, (r() - 0.5) * 0.4, 'YXZ'));
  m.setPosition(x, rad * 0.55, z);
  const nm = new THREE.Matrix3().getNormalMatrix(m);
  for (let i = 0; i < tmp.p.length; i += 3) {
    v3.set(tmp.p[i], tmp.p[i + 1], tmp.p[i + 2]).applyMatrix4(m); b.p.push(v3.x, v3.y, v3.z);
    v3.set(tmp.n[i], tmp.n[i + 1], tmp.n[i + 2]).applyMatrix3(nm).normalize(); b.n.push(v3.x, v3.y, v3.z);
    b.c.push(tmp.c[i] * 0.9, tmp.c[i + 1] * 0.9, tmp.c[i + 2] * 0.9);
  }
  for (let i = 0; i < tmp.uv.length; i++) b.uv.push(tmp.uv[i]);
  for (let i = 0; i < tmp.g.length; i++) b.g.push(0);
}

const cache = new Map<string, THREE.BufferGeometry>();
/** Basaltnadel: Fuß bei y = 0 (Säulen reichen 2 m in den Boden), begehbarer Kopf bei y = height */
export function basaltNeedle(height: number): THREE.BufferGeometry {
  const key = `${height.toFixed(2)}:${ART_RUNTIME.touch}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const V = TUNING.ember.view, rt = V.needleTop, rb = V.needleBase;
  const r = rng(Math.round(height * 1000) + 71);
  const b: Buf = { p: [], n: [], uv: [], c: [], g: [] };
  // Hauptsäule (Kopf exakt Radius ≈ rt; Fuß etwas breiter, aber innerhalb von rb)
  column(b, r, { x: 0, z: 0, r0: Math.min(rb * 0.82, rt * 1.18), r1: rt * 1.02, y0: -2, y1: height, glowK: 1, flatTop: true, H: height + 2 });
  // Nebensäulen rundum, dicht anliegend
  const nSide = ART_RUNTIME.touch ? 4 : 5 + Math.floor(r() * 3);
  const a0 = r() * Math.PI * 2;
  for (let i = 0; i < nSide; i++) {
    const a = a0 + (i / nSide) * Math.PI * 2 + (r() - 0.5) * 0.5;
    const sr = 0.55 + r() * 0.5;
    const d = rt * 1.05 + sr * 0.55;
    const h = height * (0.15 + Math.pow(r(), 1.4) * 0.62);
    column(b, r, { x: Math.cos(a) * d, z: Math.sin(a) * d, r0: sr * 1.08, r1: sr, y0: -2, y1: h, tiltX: (r() - 0.5) * 0.9, tiltZ: (r() - 0.5) * 0.9, glowK: 0.8, flatTop: false, H: h + 2 });
  }
  // Schutt am Fuß
  const nDrum = ART_RUNTIME.touch ? 2 : 4;
  for (let i = 0; i < nDrum; i++) {
    const a = r() * Math.PI * 2, d = rb + 0.6 + r() * 1.8, rad = 0.35 + r() * 0.35;
    drum(b, r, Math.cos(a) * d, Math.sin(a) * d, rad, 0.6 + r() * 0.9);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
  g.setAttribute('glow', new THREE.Float32BufferAttribute(b.g, 1));
  g.computeBoundingSphere();
  cache.set(key, g);
  return g;
}
