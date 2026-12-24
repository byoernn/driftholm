import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import type { Variant } from '../systems/types';
import type { ModelGeo } from '../world/buildingModels';
import { Kit, chamferBox, lathe, rodBetween, type V3 } from './kit';
import { toAtlas } from './atlas';
import { ART_RUNTIME, ART_STATS, tris } from './config';
import { ACCENT, beam, fieldstone } from './buildingArt';

/**
 * M9 9.1 / 12.3 Schwingenhalle im neuen Stil (eigener Entwurf): umgedrehter Bootsrumpf aus gebogenen Kanthölzern auf Feldstein-
 * Schwellen, Segeltuch mit Flicken über Rücken und Flanken, offene Stirnseite (+x) mit Messing-Gleitschiene, Flaschenzug am Kiel,
 * Werkbank mit Ersatzflügel; Glimmlicht in der Variantenfarbe. Gleiche Schnittstelle wie das einfache Modell (vier Baustufen).
 */
const atl = (k: Kit) => toAtlas(k.finish({ ground: 0, aoScale: 1 }));
const st = (g: THREE.BufferGeometry | null) => ({ matte: g, metal: null });

export function hangarArt(v: Variant, base: ModelGeo): ModelGeo {
  const H = TUNING.build.buildings.hangar.collider.height;
  const len = 3.2, half = len / 2, w = 1.25, top = H - 0.7;
  const lo = ART_RUNTIME.touch;
  const arc = (x: number, i: number): V3 => { const a = Math.PI - (i / 6) * Math.PI; return [x, 0.3 + Math.sin(a) * top, Math.cos(a) * w]; };
  // Stufe 0: Feldstein-Schwellen, Bohlenboden
  const k0 = new Kit(401);
  for (const z of [-w, w]) for (let i = 0; i < 4; i++) fieldstone(k0, -half + 0.1 + i * (len / 3.2), 0.14, z, 0.8, 0.3, 0.42, 0.05 * i);
  for (let i = 0; i < 7; i++) k0.add(chamferBox(len / 7 - 0.04, 0.07, w * 2, 0.01), 'wood', { pos: [-half + (i + 0.5) * (len / 7), 0.32, 0], tint: i % 2 ? '#d8c4ac' : '#fff2e0' });
  // Stufe 1: fünf Spanten (je sechs Kanthölzer) und Kiel
  const k1 = new Kit(402);
  for (let r = 0; r < 5; r++) {
    const x = -half + (r / 4) * len;
    for (let i = 0; i < 6; i++) beam(k1, arc(x, i), arc(x, i + 1), 0.1, 0.09, 'wood', { tint: r % 2 ? '#b49c86' : '#d8c4ac' });
  }
  beam(k1, [-half - 0.25, 0.3 + top, 0], [half + 0.35, 0.3 + top, 0], 0.14, 0.14, 'wood', { tint: '#b49c86' });
  // Stufe 2: Segeltuch (Halbschale) über den hinteren drei Feldern, Flicken; Gleitschiene aus Messing vor dem Tor
  const k2 = new Kit(403);
  // Korrekturrunde 4c: Segeltuch in Bahnen über das Dach (θ 0..π), Fugen dazwischen, Bahnen leicht versetzt und getönt; Saumleisten
  {
    // Bahnen als geschlossene Tafeln je Bogenstück (von außen und innen sichtbar), auf den Spanten aufliegend
    const n = 4, L = len * 0.82, gap = 0.08, bl = L / n - gap, seg = lo ? 5 : 8;
    const arcR = (x: number, j: number, r: number): V3 => { const a = Math.PI - (j / seg) * Math.PI; return [x, 0.3 + Math.sin(a) * top * r, Math.cos(a) * w * r]; };
    for (let i = 0; i < n; i++) {
      const cx = -0.25 - L / 2 + (i + 0.5) * (L / n), r = i % 2 ? 1.1 : 1.07;
      for (let j = 0; j < seg; j++) beam(k2, arcR(cx, j, r), arcR(cx, j + 1, r), bl, 0.035, 'canvas', { tint: i % 2 ? '#efe2c8' : '#fff6e6', vary: 0.06 }, true);
      for (const sd of [-1, 1]) k2.add(chamferBox(bl, 0.06, 0.06, 0.01), 'rope', { pos: [cx, 0.36, sd * w * r], tint: '#c9b08a' });
    }
  }
  k2.add(chamferBox(0.5, 0.42, 0.03, 0.005), 'canvas', { pos: [-0.6, 1.25, w * 0.86], rot: [0.5, 0, 0], tint: '#c27a5a' });
  k2.add(chamferBox(0.38, 0.3, 0.03, 0.005), 'canvas', { pos: [0.45, 0.95, -w * 0.92], rot: [-0.35, 0, 0], tint: '#b88a5a' });
  for (const z of [-0.35, 0.35]) k2.add(chamferBox(1.7, 0.05, 0.07, 0.01), 'brass', { pos: [half + 0.55, 0.38, z] });
  k2.add(chamferBox(0.08, 0.12, 0.9, 0.01), 'brass', { pos: [half + 1.38, 0.4, 0] });
  // Stufe 3: Flaschenzug, Tau, Werkbank mit Ersatzflügel, Glimmlicht
  const k3 = new Kit(404);
  k3.add(lathe([[0.04, -0.05], [0.15, -0.04], [0.15, 0.04], [0.04, 0.05]], 10), 'brass', { pos: [half - 0.1, top + 0.1, 0], rot: [Math.PI / 2, 0, 0], uv: 'cyl' });
  rodBetween(k3, [half - 0.1, top - 0.05, 0.12], [half - 0.1, 0.95, 0.12], 0.016, 'rope', { occlude: false }, 3);
  k3.add(chamferBox(0.9, 0.08, 0.45, 0.02), 'wood', { pos: [-0.7, 0.88, -0.55], tint: '#fff2e0' });
  for (const x of [-1.05, -0.35]) k3.add(chamferBox(0.08, 0.55, 0.4, 0.02), 'wood', { pos: [x, 0.58, -0.55], tint: '#b49c86' });
  k3.add(chamferBox(1.3, 0.03, 0.36, 0.005), 'canvas', { pos: [-0.6, 0.98, -0.5], rot: [0, 0.1, 0.12] });
  k3.add(new THREE.OctahedronGeometry(0.12, 0), 'glow', { pos: [half + 0.05, top + 0.1, 0.42], tint: ACCENT[v], vary: 0, occlude: false });
  const g: ModelGeo = { stages: [st(atl(k0)), st(atl(k1)), st(atl(k2)), st(atl(k3))], ghost: base.ghost, ghostEdges: base.ghostEdges };
  let n = 0;
  for (const s of g.stages) if (s.matte) n += tris(s.matte);
  ART_STATS.schwingenhalle = n;
  return g;
}
