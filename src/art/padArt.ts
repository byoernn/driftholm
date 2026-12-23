import * as THREE from 'three/webgpu';
import { float, fract, hash, floor, mix, smoothstep, time, uv, vec3 } from 'three/tsl';
import { Kit, bevelCyl, chamferBox, lathe, rodBetween } from './kit';
import { atlasMaterial, toAtlas } from './atlas';
import { band, beam, fieldstone } from './buildingArt';
import { ART_STATS, tris } from './config';

/**
 * M8 Runde 4 – Startsteg „Bohlensteg auf Kragbalken“ (eigener Entwurf). Eigene Form, weil der Steg aus der Inselkante wächst:
 * Widerlager aus Feldsteinen, ungleich breite Bohlen auf zwei Kragbalken, schräge Streben mit Eisenschuhen gegen den Fels,
 * Messing-Startschiene, Drehteller, Fangbügel, Poller mit Tau, Mast mit Laternenarm und Werkzeugkiste. Lokal: +X nach außen.
 */
export function padArt(L: number, Wd: number, dock: number, mast: [number, number, number]) {
  const k = new Kit(401);
  const n = 13;
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * (L / n);
    const w = Wd + ((i * 5) % 3 - 1) * 0.06;
    k.add(chamferBox(L / n - 0.045, 0.08, w, 0.015), 'wood', { pos: [x, 0.21 + ((i * 7) % 3) * 0.006, ((i * 3) % 3 - 1) * 0.025], rot: [0, ((i * 11) % 5 - 2) * 0.012, 0], grain: 2, tint: i % 3 === 0 ? '#d4bea4' : i % 3 === 1 ? '#f2e2cc' : '#e4ceb2' });
  }
  for (const s of [-1, 1]) k.add(chamferBox(L + 0.6, 0.2, 0.16, 0.035), 'wood', { pos: [L / 2 - 0.3, 0.06, s * (Wd / 2 - 0.12)], grain: 0, tint: '#b8a08a' });
  for (const x of [0.4, L * 0.5, L - 0.3]) k.add(chamferBox(0.18, 0.16, Wd + 0.34, 0.03), 'wood', { pos: [x, -0.1, 0], grain: 2, tint: '#a89078' });
  // Streben gegen den Fels mit Eisenschuhen
  for (const x of [L * 0.45, L * 0.85]) for (const s of [-1, 1]) {
    beam(k, [x - 2.6, -2.8, s * 0.38], [x, -0.02, s * (Wd / 2 - 0.12)], 0.14, 0.14, 'wood', { tint: '#b09880' });
    k.add(chamferBox(0.26, 0.1, 0.22, 0.02), 'iron', { pos: [x - 2.55, -2.78, s * 0.38], rot: [0, 0, 0.8] });
    k.add(chamferBox(0.2, 0.06, 0.2, 0.01), 'iron', { pos: [x - 0.05, -0.04, s * (Wd / 2 - 0.12)], rot: [0, 0, 0.8] });
  }
  for (const s of [-1, 1]) rodBetween(k, [L - 0.2, 0.02, s * 0.56], [L * 0.45 - 2.5, -2.7, s * 0.38], 0.02, 'rope', { occlude: false }, 4);
  // Widerlager: Feldsteine unter dem inselseitigen Ende
  for (let i = 0; i < 4; i++) fieldstone(k, -0.35 + (i % 2) * 0.2, -0.15 - Math.floor(i / 2) * 0.35, (i - 1.5) * 0.42, 0.55, 0.38, 0.48, (i * 0.7) % 1);
  // Startschiene (Messing) mit Nieten
  k.add(chamferBox(L - 0.2, 0.05, 0.14, 0.015), 'brass', { pos: [L / 2, 0.275, 0], grain: 0 });
  for (let i = 0; i < 9; i++) k.add(lathe([[0.03, 0], [0.024, 0.015], [0, 0.022]], 5), 'iron', { pos: [0.4 + i * (L - 0.8) / 8, 0.3, 0], occlude: false });
  // Drehteller am Liegeplatz
  k.add(lathe([[0, 0], [0.54, 0], [0.57, 0.03], [0.52, 0.055], [0, 0.055]], 20), 'brass', { pos: [dock, 0.25, 0], uv: 'cyl' });
  k.add(band(0.57, 0.05, 0.025, 20), 'iron', { pos: [dock, 0.27, 0], uv: 'cyl', occlude: false });
  // Fangbügel
  for (const s of [-1, 1]) rodBetween(k, [L - 0.1, 0.25, s * 0.48], [L + 0.05, 0.85, s * 0.3], 0.04, 'iron', {}, 6);
  rodBetween(k, [L + 0.05, 0.85, -0.32], [L + 0.05, 0.85, 0.32], 0.045, 'brass', {}, 6);
  // Poller mit Tau
  for (const s of [-1, 1]) {
    const z = s * (Wd / 2 + 0.28);
    k.add(lathe([[0, 0], [0.16, 0], [0.15, 0.7], [0.19, 0.78], [0.17, 0.86], [0, 0.88]], 8), 'wood', { pos: [0.15, 0.0, z], uv: 'cyl', tint: '#a89078' });
    for (const y of [0.45, 0.56]) k.add(band(0.155, 0.09, 0.04, 8), 'rope', { pos: [0.15, y, z], uv: 'cyl', occlude: false });
  }
  // Mast mit Laternenarm, Werkzeugkiste
  const [mx, mz, mh] = mast;
  k.add(lathe([[0, 0], [0.09, 0], [0.065, mh], [0, mh + 0.02]], 7), 'wood', { pos: [mx, 0.2, mz], uv: 'cyl', tint: '#b8a08a' });
  k.add(band(0.075, 0.08, 0.02, 7), 'iron', { pos: [mx, 0.2 + mh * 0.5, mz], occlude: false });
  rodBetween(k, [mx, 0.2 + mh - 0.15, mz], [mx + 0.45, 0.2 + mh - 0.05, mz], 0.025, 'iron', {}, 5);
  rodBetween(k, [mx, 0.2 + mh - 0.55, mz], [mx + 0.3, 0.2 + mh - 0.1, mz], 0.018, 'iron', { occlude: false }, 4);
  k.add(chamferBox(0.72, 0.42, 0.44, 0.03), 'wood', { pos: [0.75, 0.46, -(Wd / 2 + 0.4)], rot: [0, 0.15, 0], tint: '#d8c2a8' });
  for (const x of [-0.24, 0.24]) k.add(chamferBox(0.05, 0.44, 0.46, 0.008), 'iron', { pos: [0.75 + x * Math.cos(0.15), 0.47, -(Wd / 2 + 0.4) - x * Math.sin(0.15)], rot: [0, 0.15, 0] });
  k.add(chamferBox(0.74, 0.05, 0.46, 0.01), 'brass', { pos: [0.75, 0.69, -(Wd / 2 + 0.4)], rot: [0, 0.15, 0] });
  k.add(lathe([[0.12, -0.05], [0.2, -0.05], [0.2, 0.05], [0.12, 0.05]], 10), 'rope', { pos: [1.4, 0.3, Wd / 2 - 0.25], uv: 'cyl', occlude: false });
  const geometry = toAtlas(k.finish({ ground: null }));
  // Windsack: Tuchringe (Segeltuch-Zelle), Messingring am Mast
  const ks = new Kit(402);
  for (let i = 0; i < 4; i++) {
    const r1 = 0.17 - i * 0.03, r2 = 0.14 - i * 0.03;
    const g = new THREE.CylinderGeometry(r2, r1, 0.3, 8, 1, true);
    g.rotateZ(Math.PI / 2);
    ks.add(g, 'canvas', { pos: [0.2 + i * 0.3, 0, 0], tint: i % 2 ? '#c06040' : '#f4ead8', occlude: false });
  }
  ks.add(bevelCyl(0.18, 0.04, 0.01, 10), 'brass', { pos: [0.05, 0, 0], rot: [0, 0, Math.PI / 2] });
  const sock = toAtlas(ks.finish({ ground: null }));
  ART_STATS['steg'] = tris(geometry) + tris(sock);
  return { geometry, material: atlasMaterial(), sock };
}

let wfMat: THREE.Material | null = null;
/** Wasserfall: helle Streifen fallen nach unten, unten löst sich das Band in Gischt auf, Ränder blenden aus */
function waterfallMaterial() {
  if (wfMat) return wfMat;
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true });
  const u = uv();
  // feine, gegeneinander versetzte Fäden (24 Spalten), lang gezogen; oben dichter, unten zerstäubt
  const col = hash(floor(u.x.mul(24)));
  const fall = fract(u.y.mul(2.2).add(time.mul(float(0.55).add(col.mul(0.35)))).add(col.mul(3.1)));
  const streak = smoothstep(float(0.55), float(0.98), fall).mul(float(0.55).add(col.mul(0.45)));
  m.colorNode = mix(vec3(0.62, 0.78, 0.86), vec3(0.97, 0.99, 1), streak.add(smoothstep(float(0.3), float(0), u.y).mul(0.5)).min(1));
  const edge = smoothstep(float(0), float(0.22), u.x).mul(smoothstep(float(1), float(0.78), u.x));
  m.opacityNode = float(0.22).add(streak.mul(0.4)).add(smoothstep(float(0.8), float(1), u.y).mul(0.25)).mul(edge).mul(smoothstep(float(0), float(0.35), u.y));
  m.name = 'art:waterfall';
  wfMat = m;
  return m;
}

/** Wasserfall der Stillen Bucht im neuen Stil: Lippe aus Felsbrocken, Band mit fallenden Streifen, Gischt als weiche Wolke */
export function waterfallArt(WF: { width: number; drop: number }, a: number, e: number, top: number): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  const band = new THREE.Mesh(new THREE.PlaneGeometry(WF.width, WF.drop, 6, 16), waterfallMaterial());
  const bp = band.geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < bp.count; i++) {
    const t = (WF.drop / 2 - bp.getY(i)) / WF.drop;
    const x = bp.getX(i);
    // nach außen fallender Bogen, unten breiter, leicht gewellt
    bp.setZ(i, 2.5 * t * t + 0.4 + Math.sin(x * 2.1 + t * 7) * 0.12 * t);
    bp.setX(i, x * (1 + t * 0.5));
  }
  band.geometry.computeVertexNormals();
  band.position.set(Math.cos(a) * e, top - WF.drop / 2 + 0.3, Math.sin(a) * e);
  band.rotation.y = Math.PI / 2 - a;
  band.renderOrder = 3;
  out.push(band);
  // Lippe: Felsbrocken beidseits der Abbruchkante
  const k = new Kit(411);
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {
    const d = s * (WF.width / 2 + 0.25 + i * 0.5);
    fieldstone(k, d, 0.1 - i * 0.25, 0.2 + i * 0.15, 0.8 - i * 0.2, 0.55, 0.7, i * 0.6, 'stoneRough', '#d8d0c4');
  }
  const lip = new THREE.Mesh(toAtlas(k.finish({ ground: null })), atlasMaterial());
  lip.position.set(Math.cos(a) * (e - 0.6), top, Math.sin(a) * (e - 0.6));
  lip.rotation.y = Math.PI / 2 - a;
  lip.castShadow = true;
  out.push(lip);
  // Gischt: drei weiche, flache Bälle
  const mm = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.22, depthWrite: false });
  const sg = new THREE.SphereGeometry(WF.width, 10, 6);
  for (let i = 0; i < 3; i++) {
    const mist = new THREE.Mesh(sg, mm);
    const sc = 1.1 + i * 0.35;
    mist.scale.set(sc * 1.2, sc * 0.45, sc * 1.2);
    const rr = e + 2.9 + i * 0.6;
    mist.position.set(Math.cos(a) * rr, top - WF.drop + 0.8 - i * 0.9, Math.sin(a) * rr);
    out.push(mist);
  }
  return out;
}
