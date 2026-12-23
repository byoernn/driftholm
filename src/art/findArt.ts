import * as THREE from 'three/webgpu';
import { Kit, chamferBox } from './kit';
import { atlasMaterial, toAtlas } from './atlas';
import { makeNoise2D } from '../core/math';

/**
 * M8 Runde 6 – Fundort-Steine (Felsnase K1, Kerbwand, Moosfels K2) im neuen Stil: gleiche Formen wie bisher (Collider und Wege
 * bleiben), aber Fels aus dem Atlas mit Moos auf allen nach oben zeigenden Flächen; der Moosfels wird zum zerklüfteten Block mit
 * Moospolster und Steinen am Fuß. Ein Material (Atlas).
 */
const TINT = { rock: '#c9b8a2', wall: '#bba78f', moss: '#a3ad78' };
const noise = makeNoise2D(4711);

/** vorhandene Geometrie in Atlas-Fels übersetzen (Form unverändert) */
export function findRock(geo: THREE.BufferGeometry, kind: 'ledge' | 'cap' | 'wall'): { geometry: THREE.BufferGeometry; material: THREE.Material } {
  const k = new Kit(kind === 'wall' ? 31 : 32);
  k.add(geo, 'rock', { tint: kind === 'cap' ? TINT.moss : kind === 'wall' ? TINT.wall : TINT.rock, vary: 0.05, uv: 'box' });
  const g = toAtlas(k.finish({ ground: null, aoScale: 0.6 }));
  g.computeBoundingSphere();
  return { geometry: g, material: atlasMaterial() };
}

/** Moosfels: zerklüfteter Block (Größe size, Fuß bei 0), Moospolster obenauf, drei Steine am Fuß */
export function findMossRock(size: number): { geometry: THREE.BufferGeometry; material: THREE.Material } {
  const k = new Kit(33);
  const g = new THREE.IcosahedronGeometry(size, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const s = 1 + (noise(x * 1.3 + 2, z * 1.3 + y) - 0.5) * 0.35;
    // Bruchfläche: eine Seite schräg abgeschnitten, Unterseite flach
    const cut = Math.min(0, -(x * 0.6 + z * 0.4) + size * 0.55);
    p.setXYZ(i, x * s + cut * 0.6, Math.max(-size * 0.6, y * s), z * s + cut * 0.4);
  }
  g.computeVertexNormals();
  k.add(g, 'rock', { scale: [1.2, 0.9, 1], pos: [0, size * 0.55, 0], tint: TINT.rock, uv: 'box' });
  const cap = new THREE.SphereGeometry(size * 0.72, 9, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  const cp = cap.attributes.position;
  for (let i = 0; i < cp.count; i++) cp.setY(i, cp.getY(i) * (0.35 + noise(cp.getX(i) * 2, cp.getZ(i) * 2) * 0.25));
  k.add(cap, 'rock', { pos: [-0.1 * size, size * 1.0, 0], rot: [0.08, 0.4, -0.05], tint: TINT.moss, uv: 'box' });
  for (let i = 0; i < 3; i++) {
    const a = 1.1 + i * 2.1, r = size * (1.25 + 0.15 * i), s = size * (0.18 + 0.06 * i);
    k.add(chamferBox(s * 1.4, s, s * 1.1, s * 0.3), 'rock', { pos: [Math.cos(a) * r, s * 0.35, Math.sin(a) * r], rot: [0.2, a, 0.1], tint: TINT.rock });
  }
  const out = toAtlas(k.finish({ ground: 0, aoScale: 0.8 }));
  out.computeBoundingSphere();
  return { geometry: out, material: atlasMaterial() };
}
