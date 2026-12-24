import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import { sealRuin } from '../world/sealView';
import { Kit, chamferBox } from './kit';
import { atlasMaterial, toAtlas } from './atlas';
import { fieldstone } from './buildingArt';
import { ART_RUNTIME, ART_STATS, tris } from './config';

/**
 * Korrekturrunde 4c – Siegelring im neuen Stil (eigener Entwurf): behauene Steinsegmente mit abgeschrägten Kanten und Fugen (gleiche
 * Anordnung wie der einfache Stil, sealRuin), Moos- und Aschebelag, Siegelfelsen aus Bruchstein, ein ganzer und ein abgebrochener
 * Pfeiler. Atlas-Texturen (Stein, Fels); die Glut in den Fugen bleibt eigene Leuchtgeometrie (SealView). Ring waagrecht um 0.
 */
let mat: THREE.Material | null = null;
const geos: THREE.BufferGeometry[] = [];

/**
 * Runde 16: behauener, verwitterter Block statt glattem Fasenquader. Unterteilter Quader, Kanten gerundet (Superellipse), Flächen
 * leicht bauchig und mit Dellen, eine Ecke abgeschlagen; bleibt innerhalb der Hülle len × h × d (Fugen und Glut unverändert).
 */
function hewnBlock(len: number, h: number, d: number, seed: number, lo: boolean): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(len, h, d, lo ? 5 : 8, lo ? 2 : 3, lo ? 2 : 3);
  g.deleteAttribute('uv');
  const P = g.getAttribute('position') as THREE.BufferAttribute;
  let r = (seed * 2654435761) >>> 0;
  const rnd = () => { r = (Math.imul(r ^ (r >>> 13), 0x5bd1e995) + 0x6d2b79f5) >>> 0; return (r >>> 8) / 16777216; };
  const dent = Array.from({ length: 4 }, () => [(rnd() - 0.5) * len, (rnd() - 0.5) * h, (rnd() - 0.5) * d, 0.18 + rnd() * 0.3]);
  const chip = [rnd() < 0.5 ? -1 : 1, 1, rnd() < 0.5 ? -1 : 1];
  const hx = len / 2, hy = h / 2, hz = d / 2;
  const w = (x: number, y: number, z: number) => Math.sin(x * 3.1 + seed) * Math.sin(z * 2.7 + y * 1.9) * 0.5 + Math.sin(x * 7.3 + z * 5.1 + seed * 2) * 0.25;
  for (let i = 0; i < P.count; i++) {
    let x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const ux = x / hx, uy = y / hy, uz = z / hz;
    // Kanten runden: je näher an zwei Außenflächen, desto weiter nach innen
    const ex = Math.abs(ux) ** 6, ey = Math.abs(uy) ** 6, ez = Math.abs(uz) ** 6;
    const edge = Math.min(1, ex * ey + ey * ez + ex * ez);
    const k = 1 - edge * 0.14;
    x *= 1 - edge * 0.05; y *= k; z *= k;
    // Verwitterung: Wellen und Dellen (nach innen), Oberseite stärker
    let inset = (w(x, y, z) * 0.5 + 0.5) * 0.06 * (uy > 0.9 ? 1.4 : 1);
    for (const [cx, cy, cz, rr] of dent) { const dd = Math.hypot(x - cx, y - cy, z - cz); if (dd < rr) inset += (1 - dd / rr) ** 2 * 0.09; }
    // abgeschlagene Ecke
    const cd = Math.hypot((ux - chip[0]) * hx, (uy - chip[1]) * hy, (uz - chip[2]) * hz);
    if (cd < 0.45) inset += (0.45 - cd) * 0.5;
    const ax = Math.abs(ux) > 0.98 ? Math.sign(ux) : 0, ay = Math.abs(uy) > 0.98 ? Math.sign(uy) : 0, az = Math.abs(uz) > 0.98 ? Math.sign(uz) : 0;
    const nl = Math.hypot(ax, ay, az) || 1;
    P.setXYZ(i, x - (ax / nl) * inset, y - (ay / nl) * inset, z - (az / nl) * inset);
  }
  const out = g.toNonIndexed();
  g.dispose();
  out.computeVertexNormals();
  return out;
}

/** Runde 16: Moos-/Aschepolster als Gruppe flacher, unregelmäßiger Buckel, die über die Kante hängen (statt einer flachen Platte) */
function cushion(k: Kit, x: number, y: number, z: number, ry: number, len: number, d: number, moss: boolean) {
  const r = k.rnd, n = moss ? 4 + Math.floor(r() * 3) : 3;
  const ca = Math.cos(ry), sa = Math.sin(ry);
  for (let q = 0; q < n; q++) {
    const lx = (r() - 0.5) * len * 0.75, lz = (r() - 0.35) * d * 0.7;
    const ov = Math.abs(lz) > d * 0.3 ? 1 : 0;
    const sx = 0.22 + r() * 0.3, sz = 0.18 + r() * 0.22, sy = moss ? 0.07 + r() * 0.06 : 0.04 + r() * 0.03;
    const px = x + lx * ca + lz * sa, pz = z - lx * sa + lz * ca;
    k.add(new THREE.IcosahedronGeometry(1, 1), moss ? 'grass' : 'rock', {
      pos: [px, y - ov * 0.06 + sy * 0.3, pz], rot: [ov * (lz > 0 ? 0.5 : -0.5) + (r() - 0.5) * 0.2, ry + r() * 2, (r() - 0.5) * 0.2], scale: [sx, sy, sz],
      tint: moss ? (r() < 0.5 ? '#8fa65a' : '#71894a') : '#c4beb6', vary: 0.1, occlude: false,
    });
  }
}

function stone(i: number): THREE.BufferGeometry {
  if (geos[i]) return geos[i];
  const S = TUNING.render.ember.seal, R = TUNING.missions.m9.ringR, rm = R + S.d / 2;
  const { stones, broken } = sealRuin(i);
  const k = new Kit(610 + i);
  const lo = ART_RUNTIME.touch;
  stones.forEach((s, si) => {
    const len = s.chip ? s.len * 0.7 : s.len;
    const x = Math.cos(s.a) * rm, z = Math.sin(s.a) * rm, ry = -s.a + Math.PI / 2;
    // Runde 16: behauener Block aus Fels-Textur (vorher Mauerwerk-Textur auf glatten Quadern – wirkte wie Ziegelsteine);
    // Maße je Block leicht verschieden, Ton zwischen kühlem Grau und warmem Ocker
    const kk = k.rnd, jl = len * (0.93 + kk() * 0.07), jh = S.h * (0.9 + kk() * 0.1), jd = S.d * (0.9 + kk() * 0.1);
    const tint = ['#d6d0d4', '#cfc4bc', '#c8c6cc', '#dacabb'][Math.floor(kk() * 4)];
    k.add(hewnBlock(jl, jh, jd, i * 31 + si, lo), 'stoneRough', { pos: [x, s.y - (S.h - jh) / 2, z], rot: [s.roll, ry, s.tilt], tint, vary: 0.1, uv: 'box' });
    if (s.chip) k.add(hewnBlock(s.len * 0.25, S.h * 0.55, S.d * 0.8, i * 31 + si + 500, lo), 'stoneRough', { pos: [Math.cos(s.a + 0.12) * rm, s.y - S.h * 0.2, Math.sin(s.a + 0.12) * rm], rot: [0.2, ry, -0.3], uv: 'box' });
    if (s.top) cushion(k, x, s.y + jh / 2 - (S.h - jh) / 2, z, ry, len, S.d, s.top === 'moss');
  });
  // Siegelfelsen aus Bruchstein
  const rk = new THREE.DodecahedronGeometry(1, 1);
  k.add(rk, 'rock', { pos: [0, -10, 0], rot: [0.3, i, 0.2], scale: [5.5, 3.2, 4.6], tint: '#a08a84' });
  for (let q = 0; q < 5; q++) fieldstone(k, Math.cos(q * 1.3 + i) * 3.2, -7.2, Math.sin(q * 1.3 + i) * 2.6, 0.9, 0.5, 0.7, q);
  for (const sd of [-1, 1]) {
    const isBroken = (sd > 0 ? 1 : 0) === broken;
    const h = isBroken ? 4.2 : 8.6, px = sd * (rm + 0.4);
    k.add(new THREE.CylinderGeometry(0.55, 0.85, h, 8), 'stoneRough', { pos: [px, -8.4 + h / 2, 0], rot: [0, 0, sd * 0.06], uv: 'cyl', tint: '#d4ccc8' });
    if (isBroken) {
      k.add(new THREE.CylinderGeometry(0.5, 0.55, 0.7, 7), 'stoneRough', { pos: [px + 0.1, -8.4 + h + 0.2, 0.1], rot: [0.4, 0, sd * 0.5] });
      k.add(new THREE.CylinderGeometry(0.5, 0.55, 2.4, 8), 'stone', { pos: [sd * (rm - 1.6), -7.4, 1.4], rot: [Math.PI / 2 - 0.15, 0.6, 0], uv: 'cyl', tint: '#c4bbbe' });
    } else k.add(hewnBlock(1.3, 0.35, 1.3, i * 31 + 900 + sd, lo), 'stoneRough', { pos: [px, -8.4 + h + 0.12, 0], tint: '#e0d8dc', uv: 'box' });
  }
  const g = toAtlas(k.finish({ ground: null }));
  g.computeBoundingSphere();
  geos[i] = g;
  ART_STATS[`siegelring ${i}`] = tris(g);
  return g;
}

export function sealArt() {
  return { stone, material: (mat ??= atlasMaterial({ moss: 0.25 })) };
}
