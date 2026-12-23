import { cachedGeo, geoKey } from './geoCache';
import * as THREE from 'three/webgpu';
import { Kit, chamferBox, lathe } from './kit';
import { atlasMaterial, toAtlas } from './atlas';
import { beam, fieldstone, band } from './buildingArt';
import { ART_RUNTIME, ART_STATS, tris } from './config';

/**
 * M8 Runde 9 – Sturmlaterne (Laternenfels) im neuen Stil: feste Teile in einer Atlas-Geometrie. Gemauerter Sechseck-Sockel aus
 * Feldsteinen mit Bohlendeck, sechs Kanthölzer mit Kopfbändern und wechselnden Schrägstreben, eisenbeschlagene Holzkränze
 * zwischen den Glaskammern, Kupferhaube mit Grat-Leisten, Laternenspitze mit Fahnenring. Die Glaskammern (Leuchten,
 * Füllstand) bleiben in LanternView. Gleiche Maße wie das alte Gerüst (Radius 1,4, Höhe H).
 */
export function lanternFrameArt(H: number, n: number, bottom: number, top: number) {
  // Runde 13: Geometrie-Cache (IndexedDB)
  const geometry = cachedGeo(geoKey('lantern', H, n, bottom, top, ART_RUNTIME.touch), () => lanternBuild(n, bottom, top));
  ART_STATS['sturmlaterne'] = tris(geometry);
  return { geometry, material: atlasMaterial() as unknown as THREE.Material };
}

function lanternBuild(n: number, bottom: number, top: number) {
  const k = new Kit(611), lo = ART_RUNTIME.touch;
  const T = { dark: '#b49c86', mid: '#d8c4ac', light: '#fff2e0', copper: '#9fd8c0' };
  // Sockel: Sechseck aus Bruchstein, darauf Bohlendeck
  k.add(lathe([[0, 0], [2.3, 0], [2.15, 0.5], [1.95, 0.6], [0, 0.6]], 6, Math.PI / 6), 'stone', { uv: 'cyl', tint: '#ece2d4' });
  for (let i = 0; i < (lo ? 8 : 12); i++) {
    const a = (i / (lo ? 8 : 12)) * Math.PI * 2 + 0.2;
    fieldstone(k, Math.cos(a) * 2.2, 0.2, Math.sin(a) * 2.2, 0.7, 0.4, 0.45, -a + Math.PI / 2);
  }
  for (let i = 0; i < 7; i++) k.add(chamferBox(3.6, 0.07, 0.48, 0.01), 'wood', { pos: [0, 0.63, -1.45 + i * 0.48], tint: i % 2 ? T.mid : T.light, grain: 0 });
  // Pfosten, Kopfbänder, Schrägstreben
  const R = 1.4;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6, b = a + Math.PI / 3;
    const ax = Math.cos(a) * R, az = Math.sin(a) * R, bx = Math.cos(b) * R, bz = Math.sin(b) * R;
    beam(k, [ax, bottom, az], [ax, top + 0.15, az], 0.22, 0.22, 'wood', { tint: T.mid });
    const y0 = i % 2 ? bottom + 0.2 : (bottom + top) / 2, y1 = y0 + (top - bottom) / 2 - 0.2;
    beam(k, [ax * 1.06, y0, az * 1.06], [bx * 1.06, y1, bz * 1.06], 0.11, 0.09, 'wood', { tint: T.dark });
    beam(k, [ax, top - 0.6, az], [ax * 0.55, top + 0.05, az * 0.55], 0.1, 0.1, 'wood', { tint: T.dark });
  }
  // Holzkränze mit Eisenband zwischen den Kammern
  const ch = (top - bottom) / n;
  for (let i = 0; i <= n; i++) {
    const r = 1.15 - 0.35 * (Math.min(i, n - 1) / Math.max(1, n - 1)) + 0.1;
    const y = bottom + ch * i + 0.02;
    k.add(lathe([[r, y - 0.08], [r + 0.06, y - 0.05], [r + 0.06, y + 0.05], [r, y + 0.08]], 6, Math.PI / 6), 'wood', { uv: 'cyl', tint: T.dark });
    k.add(band(r + 0.06, 0.05, 0.02, 6), 'iron', { pos: [0, y, 0], uv: 'cyl' });
  }
  // Kupferhaube (sechsseitig, Grat-Leisten), Spitze mit Ring
  k.add(lathe([[1.4, top + 0.05], [1.32, top + 0.2], [0.75, top + 0.75], [0.18, top + 1.15], [0, top + 1.2]], 6, Math.PI / 6), 'brass', { uv: 'cyl', tint: T.copper });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    beam(k, [Math.cos(a) * 1.36, top + 0.1, Math.sin(a) * 1.36], [Math.cos(a) * 0.15, top + 1.15, Math.sin(a) * 0.15], 0.07, 0.07, 'brass', { tint: '#d8c090' });
  }
  k.add(lathe([[0.06, top + 1.1], [0.05, top + 1.9], [0, top + 2.0]], 5), 'iron', { uv: 'cyl' });
  k.add(band(0.14, 0.05, 0.03, 8), 'brass', { pos: [0, top + 1.55, 0], uv: 'cyl' });
  const geometry = toAtlas(k.finish({ ground: 0 }));
  geometry.computeBoundingSphere();
  return geometry;
}
