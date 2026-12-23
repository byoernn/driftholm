import * as THREE from 'three/webgpu';
import { Kit, bevelCyl, chamferBox, lathe, rodBetween, taperTube, type V3 } from './kit';
import { atlasMaterial, toAtlas } from './atlas';
import { cachedGeos, geoKey } from './geoCache';
import { mixn } from './noise';
import { ART_RUNTIME, ART_STATS, tris } from './config';

/**
 * M8 Gleiter „Bogenschwinge“ (eigener Entwurf): gewölbte Segeltuchflügel, die sich zwischen gebogenen Holzlatten bauschen,
 * mit gebogter Hinterkante; Holmen aus Esche mit Messingmuffen, Königsmast mit Tauverspannung, genietete Messinggondel mit
 * Motorhaube und Kühlrippen, geschwungene Kufen, geschnitzter Dreiblatt-Propeller. Gleiche Grundmaße wie bisher
 * (Spannweite 6 m, Nase −2,3, Heck +0,75), lokal: vorne −z, rechts +x, oben +y.
 */

const NOSE: V3 = [0, 0.18, -2.3], TAIL: V3 = [0, 0.12, 0.8];
const tipOf = (s: number): V3 => [s * 3, 0.44, 1.2];
const lerp3 = (a: V3, b: V3, t: number): V3 => [mixn(a[0], b[0], t), mixn(a[1], b[1], t), mixn(a[2], b[2], t)];
/** Flügelpunkt: span 0..1 (Wurzel → Spitze), chord 0..1 (Vorder- → Hinterkante), mit Wölbung und Bausch zwischen den Latten */
function wing(side: number, span: number, chord: number, ribs: number): V3 {
  const le = lerp3(NOSE, tipOf(side), span);
  const te = lerp3(TAIL, [side * 2.95, 0.46, 1.42], Math.pow(span, 0.9));
  // gebogte Hinterkante: zwischen den Latten nach vorn gezogen
  const f = (span * ribs) % 1;
  const scallop = Math.sin(Math.PI * f) * 0.2 * chord * chord * (1 - span * 0.5);
  const p = lerp3(le, te, chord);
  p[2] -= scallop;
  // Wölbung längs der Sehne, Bausch zwischen den Latten nach oben (Fahrtwind)
  p[1] += Math.sin(Math.PI * chord) * 0.13 * (1 - span * 0.6) + Math.sin(Math.PI * f) * 0.05 * Math.sin(Math.PI * chord);
  return p;
}

export function gliderArt() {
  // Runde 13: Geometrie-Cache (IndexedDB); Tuch teilt das doppelseitige Atlas-Material mit dem Steuerstand
  const g = cachedGeos(geoKey('glider', ART_RUNTIME.touch), ['canvas', 'frame', 'prop'] as const, gliderBuild);
  ART_STATS['gleiter'] = tris(g.canvas) + tris(g.frame) + tris(g.prop);
  const A = atlasMaterial(), A2 = atlasMaterial({ side: THREE.DoubleSide });
  return { canvas: { geometry: g.canvas, material: A2 }, frame: { geometry: g.frame, material: A }, prop: { geometry: g.prop, material: A } };
}

function gliderBuild() {
  const ribs = 4;
  // ---------- Segel ----------
  const sail = new Kit(31);
  const sailGeo = (side: number) => {
    const NS = 24, NC = 8;
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let i = 0; i <= NS; i++) for (let j = 0; j <= NC; j++) {
      const p = wing(side, i / NS, j / NC, ribs);
      pos.push(...p); uv.push(p[0], p[2]);
    }
    for (let i = 0; i < NS; i++) for (let j = 0; j < NC; j++) {
      const a = i * (NC + 1) + j, b = a + NC + 1;
      if (side > 0) idx.push(a, a + 1, b, a + 1, b + 1, b); else idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  for (const s of [-1, 1]) {
    sail.add(sailGeo(s), 'canvas', { uv: 'keep', tint: '#fbf3e4', vary: 0.02, occlude: false });
    // Flicken (rotbraun) auf dem linken Flügel, Ausbesserung rechts
    const pc = wing(s, s < 0 ? 0.42 : 0.66, 0.45, ribs);
    const patch = chamferBox(s < 0 ? 0.7 : 0.4, 0.012, s < 0 ? 0.55 : 0.32, 0.004);
    sail.add(patch, 'canvas', { pos: [pc[0], pc[1] + 0.012, pc[2]], rot: [0, s < 0 ? 0.25 : -0.4, s * -0.08], tint: s < 0 ? '#a55a3c' : '#d9c39a', occlude: false });
    // Winglet: hochgebogenes Ende, Tuch in Holzrahmen
    const t = tipOf(s);
    const wl = new THREE.BufferGeometry();
    const wp = [t[0], t[1], t[2] - 0.35, s * 3.08, 1.0, 1.42, t[0] - s * 0.05, t[1] + 0.02, t[2] + 0.3];
    wl.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3));
    wl.setAttribute('uv', new THREE.Float32BufferAttribute([wp[0], wp[1], wp[3], wp[4], wp[6], wp[7]], 2));
    wl.computeVertexNormals();
    sail.add(wl, 'canvas', { uv: 'keep', tint: '#a55a3c', occlude: false });
  }
  // Seitenflosse
  const fin = new THREE.BufferGeometry();
  const fp = [0, 0.14, 0.1, 0, 1.0, 1.0, 0, 0.12, 1.0, 0, 0.14, 0.1, 0, 0.12, 1.0, 0, 1.0, 1.0];
  fin.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
  fin.setAttribute('uv', new THREE.Float32BufferAttribute([0.1, 0.14, 1.0, 1.0, 1.0, 0.12, 0.1, 0.14, 1.0, 0.12, 1.0, 1.0], 2));
  fin.computeVertexNormals();
  sail.add(fin, 'canvas', { uv: 'keep', tint: '#efe2c8', occlude: false });
  const canvas = sail.finish({ ground: null });

  // ---------- Rahmen ----------
  const k = new Kit(32);
  const spar = (pts: V3[], r0: number, r1: number) => {
    const v = pts.map((p) => new THREE.Vector3(...p));
    k.add(taperTube(v, v.map((_, i) => mixn(r0, r1, i / (v.length - 1))), 7, false), 'wood', { uv: 'keep', tint: '#f0dcc0' });
  };
  // Kiel und Vorderkanten (Esche), Latten auf dem Segel
  spar([[0, 0.16, -2.35], [0, 0.2, -1], [0, 0.17, 0.3], [0, 0.12, 0.95]], 0.055, 0.04);
  for (const s of [-1, 1]) {
    const le: V3[] = [];
    for (let i = 0; i <= 8; i++) { const p = wing(s, i / 8, 0, ribs); le.push([p[0], p[1] + 0.01, p[2] - 0.02]); }
    spar(le, 0.05, 0.03);
    for (let r = 1; r <= ribs; r++) {
      const span = r / ribs - (r === ribs ? 0.02 : 0);
      const rib: V3[] = [];
      for (let j = 0; j <= 6; j++) { const p = wing(s, span, j / 6, ribs); rib.push([p[0], p[1] + 0.018, p[2]]); }
      spar(rib, 0.024, 0.014);
    }
    // Winglet-Rahmen
    const t = tipOf(s);
    spar([[t[0], t[1], t[2] - 0.35], [s * 3.06, 0.75, 1.15], [s * 3.08, 1.0, 1.42]], 0.025, 0.018);
    // Messingmuffen an den Knoten
    for (const span of [0.25, 0.5, 0.75]) { const p = wing(s, span, 0, ribs); k.add(bevelCyl(0.065, 0.1, 0.015, 10), 'brass', { pos: [p[0], p[1], p[2]], rot: [Math.PI / 2, -Math.atan2(3, 3.5) * s, 0], occlude: false }); }
    // Streben Gondel → Flügel (Eisen), Spannseile vom Königsmast
    rodBetween(k, [s * 0.22, -0.12, -0.55], [s * 1.25, 0.28, -0.3], 0.022, 'iron');
    rodBetween(k, [s * 0.22, -0.12, 0.45], [s * 1.15, 0.26, 0.55], 0.022, 'iron');
    rodBetween(k, [0, 0.95, -0.1], [s * 2.6, 0.46, 0.75], 0.007, 'rope', { occlude: false }, 4);
    rodBetween(k, [0, 0.95, -0.1], [s * 1.5, 0.35, -0.35], 0.007, 'rope', { occlude: false }, 4);
    // Kufen: geschwungen, vorn hochgezogen, Messingbeschläge
    const runner: V3[] = [[s * 0.34, -0.5, -1.25], [s * 0.34, -0.64, -0.95], [s * 0.34, -0.68, -0.3], [s * 0.34, -0.68, 0.6], [s * 0.34, -0.64, 1.0]];
    spar(runner, 0.04, 0.035);
    rodBetween(k, [s * 0.34, -0.66, -0.6], [s * 0.2, -0.3, -0.55], 0.02, 'brass');
    rodBetween(k, [s * 0.34, -0.66, 0.55], [s * 0.2, -0.3, 0.5], 0.02, 'brass');
    // MG-Läufe mit Kühlmantel
    k.add(lathe([[0, -0.5], [0.045, -0.5], [0.045, 0.32], [0.035, 0.36], [0.035, 0.45], [0.02, 0.45]], 8), 'iron', { rot: [-Math.PI / 2, 0, 0], pos: [s * 0.42, -0.24, -1.05] });
    k.add(lathe([[0.06, -0.15], [0.075, -0.12], [0.075, 0.12], [0.06, 0.15]], 10), 'brass', { rot: [-Math.PI / 2, 0, 0], pos: [s * 0.42, -0.24, -0.85], uv: 'cyl' });
  }
  // Königsmast
  rodBetween(k, [0, 0.18, -0.1], [0, 0.98, -0.1], 0.03, 'wood');
  k.add(bevelCyl(0.04, 0.06, 0.01, 8), 'brass', { pos: [0, 0.98, -0.1] });
  // Gondel: genieteter Messingtropfen mit Eisenbändern, Sitzwulst, Motorhaube mit Rippen
  const pod = lathe([[0, -1.0], [0.16, -0.92], [0.3, -0.7], [0.36, -0.35], [0.36, 0.2], [0.3, 0.55], [0.22, 0.8], [0, 0.82]], 16);
  k.add(pod, 'brass', { rot: [Math.PI / 2, 0, 0], pos: [0, -0.25, -0.05], uv: 'cyl', tint: '#f6e8c8' });
  for (const z of [-0.6, -0.15, 0.3]) k.add(lathe([[0.355, -0.025], [0.375, -0.015], [0.375, 0.015], [0.355, 0.025]], 18), 'iron', { rot: [Math.PI / 2, 0, 0], pos: [0, -0.25, z], uv: 'cyl', occlude: false });
  k.add(new THREE.TorusGeometry(0.26, 0.05, 6, 14, Math.PI), 'canvas', { pos: [0, 0.02, -0.25], rot: [0, 0, 0], tint: '#7a4a32' });
  k.add(lathe([[0, -0.3], [0.2, -0.3], [0.26, -0.2], [0.26, 0.15], [0.18, 0.25], [0, 0.25]], 14), 'iron', { rot: [Math.PI / 2, 0, 0], pos: [0, -0.25, 1.0], uv: 'cyl' });
  for (let i = 0; i < 4; i++) k.add(lathe([[0.26, -0.015], [0.31, -0.01], [0.31, 0.01], [0.26, 0.015]], 14), 'iron', { rot: [Math.PI / 2, 0, 0], pos: [0, -0.25, 0.85 + i * 0.08], uv: 'cyl', occlude: false });
  const frame = k.finish({ ground: null });

  // ---------- Propeller: drei geschnitzte, verdrehte Holzblätter, Messingnabe ----------
  const pk = new Kit(33);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const g = chamferBox(0.13, 0.6, 0.04, 0.012);
    const P = g.attributes.position;
    for (let v = 0; v < P.count; v++) {
      const y = P.getY(v) + 0.3, t = y / 0.6;
      const w = mixn(0.75, 1.15, Math.sin(Math.PI * Math.min(1, t * 1.3)));
      const tw = 0.6 - t * 0.45;
      const x = P.getX(v) * w, z = P.getZ(v);
      P.setXYZ(v, x * Math.cos(tw) - z * Math.sin(tw), P.getY(v), x * Math.sin(tw) + z * Math.cos(tw));
    }
    g.computeVertexNormals();
    pk.add(g, 'wood', { pos: [Math.sin(a) * 0.36, Math.cos(a) * 0.36, 0], rot: [0, 0, -a], grain: 1, tint: '#e8c9a0' });
  }
  pk.add(lathe([[0, -0.06], [0.09, -0.06], [0.1, 0.0], [0.06, 0.12], [0, 0.17]], 12), 'brass', { rot: [Math.PI / 2, 0, 0] });
  const prop = pk.finish({ ground: null });

  // Runde 13: Atlas statt je Werkstoff ein Material (12 Texturen und 9 Zeichenaufrufe weniger)
  return { canvas: toAtlas(canvas), frame: toAtlas(frame), prop: toAtlas(prop) };
}
