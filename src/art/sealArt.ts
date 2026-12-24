import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import { sealRuin } from '../world/sealView';
import { Kit, chamferBox } from './kit';
import { atlasMaterial, toAtlas } from './atlas';
import { fieldstone } from './buildingArt';
import { ART_STATS, tris } from './config';

/**
 * Korrekturrunde 4c – Siegelring im neuen Stil (eigener Entwurf): behauene Steinsegmente mit abgeschrägten Kanten und Fugen (gleiche
 * Anordnung wie der einfache Stil, sealRuin), Moos- und Aschebelag, Siegelfelsen aus Bruchstein, ein ganzer und ein abgebrochener
 * Pfeiler. Atlas-Texturen (Stein, Fels); die Glut in den Fugen bleibt eigene Leuchtgeometrie (SealView). Ring waagrecht um 0.
 */
let mat: THREE.Material | null = null;
const geos: THREE.BufferGeometry[] = [];

function stone(i: number): THREE.BufferGeometry {
  if (geos[i]) return geos[i];
  const S = TUNING.render.ember.seal, R = TUNING.missions.m9.ringR, rm = R + S.d / 2;
  const { stones, broken } = sealRuin(i);
  const k = new Kit(610 + i);
  for (const s of stones) {
    const len = s.chip ? s.len * 0.7 : s.len;
    const x = Math.cos(s.a) * rm, z = Math.sin(s.a) * rm, ry = -s.a + Math.PI / 2;
    k.add(chamferBox(len, S.h, S.d, 0.12), 'stone', { pos: [x, s.y, z], rot: [s.roll, ry, s.tilt], tint: '#d8d0d4', vary: 0.12 });
    if (s.chip) k.add(chamferBox(s.len * 0.25, S.h * 0.55, S.d * 0.8, 0.08), 'stoneRough', { pos: [Math.cos(s.a + 0.12) * rm, s.y - S.h * 0.2, Math.sin(s.a + 0.12) * rm], rot: [0.2, ry, -0.3] });
    if (s.top) k.add(chamferBox(len * 0.55, 0.07, S.d * 0.62, 0.03), s.top === 'moss' ? 'leaves' : 'rock', { pos: [x, s.y + S.h / 2 + 0.03, z], rot: [0, ry + 0.2, 0], tint: s.top === 'moss' ? '#8fa05a' : '#b8b2ac', occlude: false });
  }
  // Siegelfelsen aus Bruchstein
  const rk = new THREE.DodecahedronGeometry(1, 1);
  k.add(rk, 'rock', { pos: [0, -10, 0], rot: [0.3, i, 0.2], scale: [5.5, 3.2, 4.6], tint: '#a08a84' });
  for (let q = 0; q < 5; q++) fieldstone(k, Math.cos(q * 1.3 + i) * 3.2, -7.2, Math.sin(q * 1.3 + i) * 2.6, 0.9, 0.5, 0.7, q);
  for (const sd of [-1, 1]) {
    const isBroken = (sd > 0 ? 1 : 0) === broken;
    const h = isBroken ? 4.2 : 8.6, px = sd * (rm + 0.4);
    k.add(new THREE.CylinderGeometry(0.55, 0.85, h, 8), 'stone', { pos: [px, -8.4 + h / 2, 0], rot: [0, 0, sd * 0.06], uv: 'cyl', tint: '#cfc6ca' });
    if (isBroken) {
      k.add(new THREE.CylinderGeometry(0.5, 0.55, 0.7, 7), 'stoneRough', { pos: [px + 0.1, -8.4 + h + 0.2, 0.1], rot: [0.4, 0, sd * 0.5] });
      k.add(new THREE.CylinderGeometry(0.5, 0.55, 2.4, 8), 'stone', { pos: [sd * (rm - 1.6), -7.4, 1.4], rot: [Math.PI / 2 - 0.15, 0.6, 0], uv: 'cyl', tint: '#c4bbbe' });
    } else k.add(chamferBox(1.3, 0.35, 1.3, 0.06), 'stone', { pos: [px, -8.4 + h + 0.12, 0], tint: '#e0d8dc' });
  }
  const g = toAtlas(k.finish({ ground: null }));
  g.computeBoundingSphere();
  geos[i] = g;
  ART_STATS[`siegelring ${i}`] = tris(g);
  return g;
}

export function sealArt() {
  return { stone, material: (mat ??= atlasMaterial()) };
}
