import * as THREE from 'three/webgpu';
import { Kit, bevelCyl, chamferBox, lathe, rodBetween } from './kit';
import { atlasMaterial, toAtlas } from './atlas';
import { fieldstone } from './buildingArt';
import { ART_RUNTIME, ART_STATS, tris } from './config';

/** Touch-Sparstufe: weniger Segmente */
const sg = (n: number) => (ART_RUNTIME.touch ? Math.max(4, Math.round(n * 0.6)) : n);

/**
 * M8 Runde 5 – Steuerpult am Herz und Werkbock. Eigene Form, weil das Pult wie ein Schiffs-Kartentisch auf einem
 * Feldstein-Fuß steht (geschnitzter Pfosten mit Messingbändern, schräger Kartenrahmen, Kompass-Kuppel, Seitenrad) und der Mast
 * dahinter mit Rah, Wanten und geflickten Segeln das Thema „die Insel ist ein Schiff“ trägt. Ein Material (Atlas), wenige Teile:
 * Pult (statisch), Rad (dreht), zwei Segel.
 */
const T = { wood: '#c8925c', dark: '#9a6a40', parchment: '#f2e2bc', ink: '#8a6a4a', brass: '#ffe6b8', canvas: '#efe2c8', patch: '#d8c09a', iron: '#c0c4ca' };

function finish(k: Kit, name: string, ground: number | null = 0) {
  const g = toAtlas(k.finish({ ground }));
  g.computeBoundingSphere();
  ART_STATS[name] = tris(g);
  return g;
}

function bulged(w: number, h: number, depth: number) {
  const g = new THREE.PlaneGeometry(w, h, 4, 3);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / (w / 2), y = p.getY(i) / (h / 2);
    p.setZ(i, depth * (1 - x * x) * (1 - 0.35 * y * y));
  }
  g.computeVertexNormals();
  return g;
}

export function helmArt(mh: number) {
  const mat = atlasMaterial();
  const k = new Kit(61);
  // Fuß: zwei Feldsteine, Pfosten mit Messingbändern
  fieldstone(k, 0, 0.1, 0, 0.6, 0.26, 0.5, 0.2);
  fieldstone(k, -0.4, 0.08, 0.05, 0.5, 0.2, 0.42, -0.5);
  k.add(lathe([[0, 0.2], [0.15, 0.2], [0.13, 0.32], [0.1, 0.4], [0.1, 0.9], [0.13, 0.98], [0.11, 1.02], [0, 1.02]], sg(8)), 'wood', { tint: T.wood, uv: 'cyl', grain: 1 });
  for (const y of [0.38, 0.88]) k.add(lathe([[0.105, y - 0.025], [0.125, y - 0.025], [0.125, y + 0.025], [0.105, y + 0.025]], sg(8)), 'brass', { tint: T.brass });
  // Kartentisch: schräger Rahmen mit Leisten, Karte, Kompass-Kuppel
  const tm = new THREE.Matrix4().compose(new THREE.Vector3(0, 1.08, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.35, 0, 0)), new THREE.Vector3(1, 1, 1));
  k.add(chamferBox(0.9, 0.06, 0.6, 0.02), 'wood', { m: tm, tint: T.dark });
  for (const s of [-1, 1]) {
    k.add(chamferBox(0.06, 0.05, 0.6, 0.015), 'wood', { pos: [s * 0.45, 0.04, 0], m: tm, tint: T.wood });
    k.add(chamferBox(0.96, 0.05, 0.06, 0.015), 'wood', { pos: [0, 0.04, s * 0.3], m: tm, tint: T.wood });
  }
  k.add(chamferBox(0.68, 0.012, 0.44, 0.004), 'canvas', { pos: [-0.04, 0.036, 0], m: tm, tint: T.parchment, vary: 0.02 });
  k.add(chamferBox(0.3, 0.014, 0.02, 0.004), 'canvas', { pos: [-0.1, 0.04, 0.05], rot: [0, 0.6, 0], m: tm, tint: T.ink });
  k.add(bevelCyl(0.07, 0.05, 0.01, 10), 'brass', { pos: [0.33, 0.06, -0.16], m: tm, tint: T.brass });
  k.add(new THREE.SphereGeometry(0.06, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2), 'plain', { pos: [0.33, 0.085, -0.16], m: tm, tint: '#3a4a50' });
  // Radlager am Pfosten
  k.add(bevelCyl(0.06, 0.16, 0.015, 8), 'iron', { pos: [0.16, 0.75, 0], rot: [0, 0, Math.PI / 2], tint: T.iron });
  // Mast mit Rah und Toppstange, Wanten zu den Steinen
  k.add(lathe([[0, 0], [0.075, 0], [0.06, mh * 0.5], [0.045, mh], [0, mh + 0.02]], sg(7)), 'wood', { pos: [-0.35, 0, 0], tint: T.wood, uv: 'cyl', grain: 1 });
  k.add(bevelCyl(0.035, 1.5, 0.01, 6), 'wood', { pos: [-0.3, mh * 0.62, 0], rot: [Math.PI / 2, 0, 0], tint: T.dark });
  k.add(bevelCyl(0.028, 1.0, 0.01, 6), 'wood', { pos: [-0.3, mh * 0.93, 0], rot: [Math.PI / 2, 0, 0], tint: T.dark });
  k.add(bevelCyl(0.065, 0.06, 0.01, 7), 'brass', { pos: [-0.35, mh * 0.62, 0], tint: T.brass });
  for (const s of [-1, 1]) {
    rodBetween(k, [-0.35, mh * 0.9, 0], [-0.55, 0.1, s * 0.55], 0.012, 'rope', {}, 3);
    rodBetween(k, [-0.3, mh * 0.62, s * 0.74], [-0.38, 0.2, s * 0.3], 0.01, 'rope', {}, 3);
  }
  const root = new THREE.Group();
  const pult = new THREE.Mesh(finish(k, 'steuerpult'), mat);
  pult.castShadow = pult.receiveShadow = true;
  root.add(pult);
  // Rad: Messingkranz, sechs Holzspeichen, Griffe, Nabe (dreht um die lokale z-Achse)
  const w = new Kit(62);
  const lo = ART_RUNTIME.touch;
  w.add(new THREE.TorusGeometry(0.34, 0.035, sg(5), sg(18)), 'brass', { tint: T.brass });
  for (let i = 0; i < 3; i++) w.add(chamferBox(0.86, 0.04, 0.04, 0.01), 'wood', { rot: [0, 0, i * Math.PI / 3], tint: T.wood });
  for (let i = 0; i < (lo ? 0 : 6); i++) {
    const a = i * Math.PI / 3;
    w.add(lathe([[0, 0], [0.032, 0.01], [0.028, 0.08], [0.036, 0.11], [0, 0.13]], sg(6)), 'wood', { pos: [Math.cos(a) * 0.37, Math.sin(a) * 0.37, 0], rot: [0, 0, a - Math.PI / 2], tint: T.dark });
  }
  w.add(bevelCyl(0.08, 0.1, 0.02, 8), 'brass', { rot: [Math.PI / 2, 0, 0], tint: T.brass });
  const wheel = new THREE.Group();
  const wm = new THREE.Mesh(finish(w, 'steuerrad', null), mat);
  wm.castShadow = true;
  wheel.add(wm);
  wheel.position.set(0.26, 0.75, 0);
  wheel.rotation.y = Math.PI / 2;
  root.add(wheel);
  // Segel (doppelseitig, gebaucht, mit Flicken und Saum)
  const smat = atlasMaterial({ side: THREE.DoubleSide });
  const sail = (wd: number, ht: number, y: number, seed: number) => {
    const s = new Kit(seed);
    s.add(bulged(wd, ht, 0.12), 'canvas', { tint: T.canvas, uv: 'box', vary: 0.03 });
    s.add(bulged(wd * 0.3, ht * 0.28, 0.12), 'canvas', { pos: [wd * 0.18, -ht * 0.15, 0.012], tint: T.patch, uv: 'box' });
    s.add(chamferBox(wd, 0.035, 0.03, 0.008), 'rope', { pos: [0, -ht / 2, 0.0] });
    const m = new THREE.Mesh(finish(s, 'zugsegel', null), smat);
    m.position.set(-0.27, y, 0);
    m.rotation.y = Math.PI / 2;
    m.castShadow = true;
    m.visible = false;
    root.add(m);
    return m;
  };
  const sails = [sail(1.35, mh * 0.36, mh * 0.43, 63), sail(0.9, mh * 0.26, mh * 0.79, 64)];
  return { root, wheel, sails };
}

/** Werkbock für Werkbank-Aufträge: dicke Bohle auf gespreizten Böcken, Schraubstock, Bauplan mit Gewicht, Werkzeug */
export function benchArt() {
  const k = new Kit(71);
  k.add(chamferBox(1.45, 0.11, 0.52, 0.025), 'wood', { pos: [0, 0.86, 0], tint: T.wood, grain: 0 });
  for (const sx of [-0.55, 0.55]) {
    for (const sz of [-1, 1]) rodBetween(k, [sx, 0.82, sz * 0.08], [sx + Math.sign(sx) * 0.05, 0, sz * 0.3], 0.04, 'wood', { tint: T.dark }, 5);
    k.add(chamferBox(0.08, 0.08, 0.5, 0.015), 'wood', { pos: [sx, 0.3, 0], tint: T.dark });
  }
  k.add(chamferBox(0.22, 0.2, 0.26, 0.02), 'iron', { pos: [0.5, 1.01, 0], tint: T.iron });
  k.add(chamferBox(0.06, 0.18, 0.26, 0.015), 'iron', { pos: [0.34, 1.0, 0], tint: T.iron });
  rodBetween(k, [0.45, 0.96, 0], [0.8, 0.96, 0], 0.02, 'iron', { tint: T.iron }, 5);
  rodBetween(k, [0.8, 0.88, 0], [0.8, 1.04, 0], 0.015, 'wood', { tint: T.dark }, 5);
  k.add(chamferBox(0.52, 0.01, 0.37, 0.003), 'canvas', { pos: [-0.25, 0.92, 0.02], rot: [0, 0.2, 0], tint: T.parchment, vary: 0.02 });
  k.add(bevelCyl(0.04, 0.38, 0.01, 7), 'canvas', { pos: [-0.52, 0.95, 0.02], rot: [Math.PI / 2, 0, 0], tint: T.parchment });
  fieldstone(k, -0.1, 0.96, -0.08, 0.1, 0.07, 0.08, 0.3);
  rodBetween(k, [0.05, 0.93, 0.17], [0.3, 0.93, 0.2], 0.014, 'wood', { tint: T.wood }, 5);
  k.add(chamferBox(0.05, 0.05, 0.12, 0.01), 'iron', { pos: [0.3, 0.94, 0.2], rot: [0, 0.12, 0], tint: T.iron });
  const m = new THREE.Mesh(finish(k, 'werkbock'), atlasMaterial());
  m.castShadow = true;
  const g = new THREE.Group();
  g.add(m);
  return g;
}
