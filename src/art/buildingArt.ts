import { cachedGeo, geoKey } from './geoCache';
import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import type { BuildingType, Variant } from '../systems/types';
import { buildingMaterials, modelGeo, type ModelGeo } from '../world/buildingModels';
import { Kit, bevelCyl, chamferBox, lathe, rodBetween, taperTube, type MatKey, type PartOpts, type V3 } from './kit';
import { atlasMaterial, toAtlas } from './atlas';
import { hangarArt } from './hangarArt';
import { ART_RUNTIME, ART_STATS, tris } from './config';
import { color, float, fract, normalView, positionViewDirection, positionWorld, pow, smoothstep, time } from 'three/tsl';

/**
 * M8 Runde 4 – Bauwerke im neuen Stil (eigene Entwürfe, Spezifikation Abschnitt 19). Gleiche Schnittstelle wie `modelGeo`
 * (vier Baustufen, gleiche Drehpunkte und Knoten), damit Bauanimation, Gerüst, Abriss und alle Animationen unverändert laufen.
 * Formregel: Stein gründet (Feldsteine, behauene Kanten), Holz trägt (Kantholz, Bohlen, Schindeln), Eisen hält (Bänder, Winkel),
 * Messing ist Mechanik, Glimmen ist der Farbakzent der Variante. Mauerwerk und Maserung trägt die Textur, die Geometrie die Silhouette.
 * Jede Baustufe ist eine Geometrie im Werkstoff-Atlas (ein Zeichenaufruf).
 */

const Yup = new THREE.Vector3(0, 1, 0);
const _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
export const ACCENT: Record<Variant, string> = { crystal: '#5fb8ff', glut: '#ff7426' };
const T = { dark: '#b49c86', mid: '#d8c4ac', light: '#fff2e0', copper: '#f0a078', soot: '#8a8078', moss: '#c8d0a8' };

/** Kantholz a→b (Breite w quer, Tiefe d), gefast; plain = ohne Fase (dünne Latten) */
export function beam(k: Kit, a: V3, b: V3, w: number, d: number, mat: MatKey, o: PartOpts = {}, plain = false) {
  _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = _d.length();
  const g = plain ? new THREE.BoxGeometry(w, len, d) : chamferBox(w, len, d, Math.min(w, d) * 0.18);
  g.translate(0, len / 2, 0);
  _q.setFromUnitVectors(Yup, _d.normalize());
  const m = new THREE.Matrix4().compose(_p.set(a[0], a[1], a[2]), _q, _one);
  if (o.m) m.premultiply(o.m);
  k.add(g, mat, { ...o, m, grain: 1 });
}

/** grob behauener Feldstein (stark gefast, leicht gekippt) */
export function fieldstone(k: Kit, x: number, y: number, z: number, w: number, h: number, d: number, rotY: number, mat: MatKey = 'stoneRough', tint = '#efe6da') {
  const r = k.rnd;
  // Runde 24b: einzeln modellierte Quader aus Werkstein bekommen den fugenlosen Einzelstein (keine Fugen der Pflasterkachel im Quader)
  k.add(chamferBox(w, h, d, Math.min(w, h, d) * 0.24), mat === 'stone' || mat === 'stoneRough' ? 'stoneBlock' : mat, { pos: [x, y, z], rot: [(r() - 0.5) * 0.16, rotY + (r() - 0.5) * 0.2, (r() - 0.5) * 0.14], tint, vary: 0.12 });
}

/** Band (Eisen/Messing) um einen Zylinder: Radius r, Höhe h, Stärke t */
export const band = (r: number, h: number, t: number, segs = 20) => lathe([[r, -h / 2], [r + t, -h / 2 + t * 0.4], [r + t, h / 2 - t * 0.4], [r, h / 2]], segs);

/** Nietkopf (liegt auf +z) */
const rivet = (s = 0.03) => lathe([[s, 0], [s * 0.8, s * 0.5], [0, s * 0.75]], 5);

const atl = (k: Kit, ground: number | null = 0, aoScale = 1) => toAtlas(k.finish({ ground, aoScale }));
const glowTint = (v: Variant) => ACCENT[v];
const glowOpts = (v: Variant, o: PartOpts = {}): PartOpts => ({ tint: glowTint(v), vary: 0, occlude: false, ...o });

function stats(name: string, g: ModelGeo) {
  let n = 0;
  const add = (x?: THREE.BufferGeometry | null) => { if (x) n += tris(x); };
  for (const s of g.stages) { add(s.matte); add(s.metal); }
  add(g.rotor); add(g.rotorCanvas); add(g.flywheel); add(g.rotor2);
  if (g.head) { add(g.head.matte); add(g.head.metal); }
  if (g.boiler) { add(g.boiler.matte); add(g.boiler.metal); }
  g.banner?.forEach(add);
  if (g.flap) { add(g.flap.matte); add(g.flap.metal); }
  ART_STATS[name] = n;
}

const EMPTY = { matte: null, metal: null };
const st = (g: THREE.BufferGeometry | null) => ({ matte: g, metal: null });

// =====================================================================================================================
// Windrad „Bockmühle“: eigene Form, weil eine schlanke Leiter-Bocksäule mit verschaltem Fuß und Gitterflügeln von weitem als
// einziges Bauwerk eine hohe, offene Silhouette mit großem Kreuz hat – lesbar als „Wind“, ohne fremde Mühlen nachzubauen.
// =====================================================================================================================
function windmill(v: Variant): ModelGeo {
  const H = TUNING.build.buildings.windmill.collider.height;
  const headY = H - 0.9;
  const deckY = headY - 0.42;
  const legA = [0.785, 2.356, 3.927, 5.498];
  const foot = (i: number, r = 1.0): V3 => [Math.cos(legA[i]) * r, 0.05, Math.sin(legA[i]) * r];
  const top = (i: number): V3 => [Math.cos(legA[i]) * 0.36, deckY, Math.sin(legA[i]) * 0.36];
  const at = (i: number, t: number): V3 => { const a = foot(i), b = top(i); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };

  // Stufe 0: Steinfüße und vier Eckständer
  const k0 = new Kit(201);
  for (let i = 0; i < 4; i++) {
    const [x, , z] = foot(i, 1.02);
    fieldstone(k0, x, 0.14, z, 0.5, 0.32, 0.46, legA[i]);
    beam(k0, foot(i), top(i), 0.17, 0.17, 'wood', { tint: T.mid });
    k0.add(chamferBox(0.22, 0.08, 0.22, 0.01), 'iron', { pos: [foot(i)[0], 0.32, foot(i)[2]], rot: [0, legA[i], 0] });
  }
  // Stufe 1: Verschalung unten (Bretter senkrecht, ungleich lang), Riegel, Andreaskreuze, Leiter
  const k1 = new Kit(202);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    for (const t of [0.3, 0.62]) beam(k1, at(i, t), at(j, t), 0.09, 0.07, 'wood', { tint: T.dark }, true);
    if (i !== 0) { beam(k1, at(i, 0.31), at(j, 0.6), 0.07, 0.05, 'wood', { tint: T.dark }, true); beam(k1, at(j, 0.31), at(i, 0.6), 0.07, 0.05, 'wood', { tint: T.dark }, true); }
  }
  // Mühlenhaus: verbretterte, nach oben verjüngte Wände bis 2,3 m (Bretter senkrecht, ungleich), Tür auf Seite 0,
  // darüber ein Schindelkragen – oben bleibt der offene Bock (die Silhouette wird unten schwer, oben leicht)
  const wallTop = 2.3, lean = Math.atan2(0.64, deckY) * 0.72;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const phi = (legA[i] + legA[j] + (j === 0 ? Math.PI * 2 : 0)) / 2;
    const yaw = Math.PI / 2 - phi;
    const n = 7;
    for (let b = 0; b < n; b++) {
      if (i === 0 && (b === 3)) continue; // Tür
      const u = (b + 0.5) / n;
      const h = wallTop - 0.25 + ((b * 7 + i * 3) % 5) * 0.05;
      const tm = (0.25 + h / 2) / deckY;
      const A = at(i, tm), Bp = at(j, tm);
      const x = A[0] + (Bp[0] - A[0]) * u, z = A[2] + (Bp[2] - A[2]) * u;
      const m = new THREE.Matrix4().makeTranslation(x + Math.cos(phi) * 0.1, 0.25 + h / 2, z + Math.sin(phi) * 0.1)
        .multiply(new THREE.Matrix4().makeRotationY(yaw)).multiply(new THREE.Matrix4().makeRotationX(-lean));
      k1.add(chamferBox(0.235, h, 0.045, 0.012), 'wood', { m, grain: 1, tint: b % 3 === 0 ? T.light : b % 3 === 1 ? T.mid : '#e8d6bc' });
    }
    // Schindelkragen: zwei Reihen schräg nach außen
    for (let r = 0; r < 2; r++) {
      const tm = (wallTop + 0.05 - r * 0.16) / deckY;
      const A = at(i, tm), Bp = at(j, tm);
      const x = (A[0] + Bp[0]) / 2, z = (A[2] + Bp[2]) / 2;
      const w = Math.hypot(Bp[0] - A[0], Bp[2] - A[2]) + 0.5 + r * 0.2;
      const m = new THREE.Matrix4().makeTranslation(x + Math.cos(phi) * (0.22 + r * 0.17), wallTop + 0.05 - r * 0.16, z + Math.sin(phi) * (0.22 + r * 0.17))
        .multiply(new THREE.Matrix4().makeRotationY(yaw)).multiply(new THREE.Matrix4().makeRotationX(0.72));
      k1.add(chamferBox(w, 0.42, 0.05, 0.012), 'wood', { m, grain: 0, tint: r ? T.soot : T.dark });
    }
  }
  // Tür (Bretter, Eisenbänder) auf Seite 0
  {
    const phi = (legA[0] + legA[1]) / 2, yaw = Math.PI / 2 - phi;
    const A = at(0, 0.95 / deckY), Bp = at(1, 0.95 / deckY);
    const x = (A[0] + Bp[0]) / 2 + Math.cos(phi) * 0.12, z = (A[2] + Bp[2]) / 2 + Math.sin(phi) * 0.12;
    const m = new THREE.Matrix4().makeTranslation(x, 0.95, z).multiply(new THREE.Matrix4().makeRotationY(yaw)).multiply(new THREE.Matrix4().makeRotationX(-lean));
    k1.add(chamferBox(0.36, 1.4, 0.05, 0.012), 'wood', { m, tint: T.soot, grain: 1 });
    for (const y of [-0.45, 0.45]) k1.add(chamferBox(0.32, 0.06, 0.02, 0.005), 'iron', { pos: [0, y, 0.035], m });
  }
  // Leiter am Ständer 2 bis zur Plattform
  {
    const a = at(2, 2.45 / deckY), b = top(2);
    const off = (p: V3, s: number): V3 => [p[0] * 1.25 + s * 0.2 * Math.sin(legA[2]), p[1], p[2] * 1.25 - s * 0.2 * Math.cos(legA[2])];
    beam(k1, off(a, -1), off(b, -1), 0.05, 0.05, 'wood', { tint: T.mid }, true);
    beam(k1, off(a, 1), off(b, 1), 0.05, 0.05, 'wood', { tint: T.mid }, true);
    for (let r = 1; r < 8; r++) {
      const t = r / 8;
      const p0 = off([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], -1);
      const p1 = off([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], 1);
      beam(k1, p0, p1, 0.035, 0.035, 'wood', { tint: T.light, occlude: false }, true);
    }
  }
  // Seilverspannung zu Pflöcken
  for (let i = 0; i < 4; i++) {
    const p = foot(i, 1.55);
    rodBetween(k1, [p[0], 0.1, p[2]], at(i, 0.55), 0.016, 'rope', { occlude: false }, 4);
    k1.add(bevelCyl(0.05, 0.3, 0.01, 6), 'wood', { pos: [p[0], 0.05, p[2]], tint: T.dark });
  }
  // Stufe 2 (lokal: Drehpunkt Kopf): Plattform mit Geländer und Drehkranz
  const k2 = new Kit(203);
  const dy = deckY - headY;
  for (let i = -2; i <= 2; i++) k2.add(chamferBox(0.24, 0.06, 1.25, 0.012), 'wood', { pos: [i * 0.25, dy, (i % 2) * 0.03], grain: 2, tint: i % 2 ? T.mid : T.light });
  for (const [x, z] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]] as const) beam(k2, [x, dy, z], [x, dy + 0.55, z], 0.06, 0.06, 'wood', { tint: T.dark }, true);
  for (const [a, b] of [[[-0.6, 0.6], [0.6, 0.6]], [[0.6, 0.6], [0.6, -0.6]], [[-0.6, -0.6], [-0.6, 0.6]]] as const) beam(k2, [a[0], dy + 0.52, a[1]], [b[0], dy + 0.52, b[1]], 0.05, 0.05, 'wood', { tint: T.mid }, true);
  k2.add(band(0.42, 0.08, 0.05, 16), 'iron', { pos: [0, dy + 0.06, 0], uv: 'cyl' });
  k2.add(lathe([[0, dy + 0.03], [0.44, dy + 0.03], [0.46, dy + 0.08], [0.38, dy + 0.12], [0, dy + 0.12]], 16), 'brass', { uv: 'cyl' });
  // Laterne am Geländer (Akzent)
  k2.add(chamferBox(0.12, 0.16, 0.12, 0.02), 'glow', glowOpts(v, { pos: [0.6, dy + 0.75, 0.6] }));
  k2.add(lathe([[0.1, 0], [0.04, 0.1], [0, 0.11]], 4), 'iron', { pos: [0.6, dy + 0.83, 0.6], rot: [0, Math.PI / 4, 0] });

  // Kopf: verbretterte Haube mit Schindeldach, Achslager vorn (−z), Sterz nach hinten
  const kh = new Kit(204);
  kh.add(chamferBox(0.95, 0.78, 1.3, 0.03), 'wood', { pos: [0, 0.02, 0.05], tint: T.mid, grain: 2 });
  for (const s of [-1, 1]) for (let r = 0; r < 3; r++) {
    const y = 0.44 + r * 0.12, w = 0.6 - r * 0.15;
    kh.add(chamferBox(w, 0.05, 1.52, 0.012), 'wood', { pos: [s * (0.26 - r * 0.08), y, 0.05], rot: [0, 0, s * -0.62], grain: 2, tint: r % 2 ? T.dark : T.soot });
  }
  kh.add(chamferBox(0.1, 0.1, 1.58, 0.02), 'wood', { pos: [0, 0.78, 0.05], tint: T.dark, grain: 2 });
  for (const z of [-0.55, 0.62]) kh.add(chamferBox(1.0, 0.06, 0.06, 0.01), 'iron', { pos: [0, -0.34, z] });
  kh.add(lathe([[0, -0.62], [0.2, -0.62], [0.24, -0.55], [0.24, -0.42], [0.3, -0.4], [0.3, -0.3], [0, -0.3]], 12), 'brass', { rot: [Math.PI / 2, 0, 0], uv: 'cyl' });
  beam(kh, [0, -0.08, 0.5], [0, 0.0, 1.72], 0.09, 0.09, 'wood', { tint: T.dark });
  beam(kh, [0, -0.3, 1.66], [0, 0.42, 1.7], 0.05, 0.05, 'wood', { tint: T.mid }, true);
  const head = { matte: atl(kh, null), metal: new THREE.BufferGeometry() };
  head.metal.setAttribute('position', new THREE.Float32BufferAttribute([], 3));

  // Flügel: vier Ruten mit Gitter (Holz), Segel aus Tuch (eigene Geometrie)
  const R = 2.45;
  const kr = new Kit(205), ks = new Kit(206);
  kr.add(lathe([[0, -0.12], [0.16, -0.12], [0.2, -0.06], [0.2, 0.06], [0.14, 0.12], [0, 0.12]], 10), 'iron', { rot: [Math.PI / 2, 0, 0], uv: 'cyl' });
  kr.add(lathe([[0.17, -0.03], [0.22, -0.02], [0.22, 0.02], [0.17, 0.03]], 12), 'glow', glowOpts(v, { rot: [Math.PI / 2, 0, 0], pos: [0, 0, -0.1] }));
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Matrix4().makeRotationZ((i / 4) * Math.PI * 2);
    beam(kr, [0, 0.1, 0], [0, R, 0], 0.11, 0.08, 'wood', { m, tint: T.mid });
    beam(kr, [0.5, 0.6, 0.02], [0.5, R - 0.05, 0.02], 0.04, 0.04, 'wood', { m, tint: T.dark }, true);
    for (let y = 0.65; y < R; y += 0.36) beam(kr, [0.04, y, 0.02], [0.52, y, 0.02], 0.035, 0.03, 'wood', { m, tint: T.light, occlude: false }, true);
    // Segel: leicht angestellt, Saum dunkler, ein Flicken
    ks.add(chamferBox(0.42, R - 0.7, 0.018, 0.006), 'canvas', { pos: [0.29, 0.6 + (R - 0.7) / 2, -0.03], rot: [0, 0.16, 0], m, tint: '#f4ead8', grain: 1 });
    ks.add(chamferBox(0.16, 0.3, 0.022, 0.004), 'canvas', { pos: [0.36, 1.2 + i * 0.22, -0.045], rot: [0, 0.16, 0], m, tint: i % 2 ? '#c27a5a' : '#b8a070', occlude: false });
  }
  const rotor = atl(kr, null), rotorCanvas = atl(ks, null);
  // Zweiter Kranz (Kniff): kleiner, vier Tuchflügel versetzt
  const k5 = new Kit(207);
  k5.add(lathe([[0, -0.08], [0.12, -0.08], [0.14, 0], [0.1, 0.08], [0, 0.08]], 8), 'brass', { rot: [Math.PI / 2, 0, 0], uv: 'cyl' });
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Matrix4().makeRotationZ((i / 4) * Math.PI * 2 + Math.PI / 4);
    beam(k5, [0, 0.08, 0], [0, 1.5, 0], 0.06, 0.05, 'wood', { m, tint: T.light });
    k5.add(chamferBox(0.28, 1.05, 0.016, 0.005), 'canvas', { pos: [-0.18, 0.95, 0.02], rot: [0, -0.2, 0], m, tint: i % 2 ? '#f0e4cc' : '#e0cfb0', grain: 1 });
    k5.add(chamferBox(0.05, 1.0, 0.02, 0.005), 'glow', glowOpts(v, { pos: [-0.33, 0.95, 0.03], rot: [0, -0.2, 0], m }));
  }
  const rotor2 = atl(k5, null);
  // Windfahne: drei Tuchstücke
  const banner: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const kb = new Kit(210 + i);
    kb.add(chamferBox(0.018, 0.36 - i * 0.08, 0.42, 0.005), 'canvas', { pos: [0, 0, 0.21], tint: i === 1 ? '#b8603e' : '#f2e6d0', grain: 2 });
    banner.push(atl(kb, null));
  }
  const ghost = modelGeo('windmill', v);
  const g: ModelGeo = {
    stages: [st(atl(k0)), st(atl(k1)), st(atl(k2, null)), EMPTY],
    head, rotor, rotorCanvas, banner, headY, rotor2,
    ghost: ghost.ghost, ghostEdges: ghost.ghostEdges,
  };
  stats('windrad', g);
  return g;
}

// =====================================================================================================================
// Generator „Glutkessel“: eigene Form, weil ein liegender, genieteter Kessel auf gemauertem Feuerkasten mit hohem Schlot und
// seitlichem Schwungrad als einziges Bauwerk waagrecht-massig wirkt (Kessel + Schlot = „hier brennt etwas“).
// =====================================================================================================================
function generator(v: Variant): ModelGeo {
  const flyY = 1.15;
  // Stufe 0: Feuerkasten aus Bruchstein, Ecksteine, Feuertür mit Bullauge
  const k0 = new Kit(221);
  k0.add(chamferBox(1.9, 0.95, 1.5, 0.06), 'stone', { pos: [0, 0.475, 0], tint: '#efe4d6' });
  k0.add(chamferBox(2.05, 0.14, 1.65, 0.04), 'stoneBlock', { pos: [0, 0.98, 0], tint: '#d8ccbc' });
  for (const [x, z] of [[-0.95, -0.75], [0.95, -0.75], [-0.95, 0.75], [0.95, 0.75]] as const) {
    for (let r = 0; r < 3; r++) fieldstone(k0, x + (r % 2 ? 0.05 : -0.04) * Math.sign(x), 0.16 + r * 0.3, z + (r % 2 ? -0.04 : 0.05) * Math.sign(z), r % 2 ? 0.34 : 0.26, 0.28, r % 2 ? 0.26 : 0.34, 0, 'stoneRough', '#f4ece0');
  }
  for (let i = 0; i < 5; i++) fieldstone(k0, -0.8 + i * 0.4 + k0.rnd() * 0.1, 0.1, 0.82 + k0.rnd() * 0.06, 0.36, 0.2, 0.22, k0.rnd() * 0.4);
  // Feuertür: Eisenrahmen, Nieten
  k0.add(chamferBox(0.66, 0.62, 0.06, 0.02), 'iron', { pos: [0, 0.5, 0.77], tint: '#b0a8a0' });
  k0.add(band(0.21, 0.06, 0.05, 14), 'brass', { pos: [0, 0.5, 0.8], rot: [Math.PI / 2, 0, 0], uv: 'cyl' });
  for (const [x, y] of [[-0.27, 0.25], [0.27, 0.25], [-0.27, 0.75], [0.27, 0.75]] as const) k0.add(rivet(0.025), 'iron', { pos: [x, y, 0.8], rot: [Math.PI / 2, 0, 0], occlude: false });
  // Stufe 1: liegender Kessel in Holzsätteln, Bänder, Nieten, Dampfdom, Manometer
  const k1 = new Kit(222);
  const by = 1.52;
  k1.add(lathe([[0, -0.95], [0.3, -0.95], [0.46, -0.9], [0.53, -0.82], [0.55, -0.7], [0.55, 0.7], [0.53, 0.82], [0.46, 0.9], [0.3, 0.95], [0, 0.95]], 16), 'brass', { rot: [0, 0, Math.PI / 2], pos: [0, by, 0], uv: 'cyl', tint: T.copper });
  for (const x of [-0.6, 0, 0.6]) {
    k1.add(band(0.55, 0.08, 0.03, 16), 'iron', { rot: [0, 0, Math.PI / 2], pos: [x, by, 0], uv: 'cyl' });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k1.add(rivet(0.022), 'brass', { pos: [x + 0.045, by + Math.sin(a) * 0.585, Math.cos(a) * 0.585], rot: [-a + Math.PI / 2, 0, 0], occlude: false }); }
  }
  for (const x of [-0.55, 0.55]) k1.add(chamferBox(0.2, 0.32, 1.1, 0.04), 'wood', { pos: [x, 1.12, 0], tint: T.dark, grain: 2 });
  k1.add(lathe([[0, 0], [0.2, 0], [0.2, 0.22], [0.15, 0.3], [0.05, 0.34], [0, 0.34]], 10), 'brass', { pos: [-0.25, by + 0.48, 0], uv: 'cyl' });
  k1.add(lathe([[0.1, -0.02], [0.1, 0.02], [0, 0.03]], 10), 'iron', { pos: [0.3, by + 0.2, 0.57], rot: [Math.PI / 2, 0, 0] });
  k1.add(lathe([[0.075, 0.0], [0, 0.005]], 10), 'canvas', { pos: [0.3, by + 0.2, 0.6], rot: [Math.PI / 2, 0, 0], tint: '#fff8e8', occlude: false });
  // Stufe 2: Schlot (Eisenrohr, Messingbänder, Funkenhut), Lagerbock des Schwungrads, Rohrleitung
  const k2 = new Kit(223);
  const cx = -0.7, cz = -0.48;
  k2.add(lathe([[0, 0.95], [0.2, 0.95], [0.17, 1.2], [0.15, 2.85], [0.2, 2.95], [0.2, 3.02], [0.14, 3.02], [0.14, 2.97]], 10), 'iron', { pos: [cx, 0, cz], uv: 'cyl', tint: '#9a9088' });
  for (const y of [1.6, 2.3]) k2.add(band(0.16, 0.06, 0.025, 10), 'brass', { pos: [cx, y, cz], uv: 'cyl' });
  k2.add(lathe([[0, 3.14], [0.28, 3.08], [0.3, 3.12], [0, 3.2]], 8), 'iron', { pos: [cx, 0, cz], tint: '#8a8078' });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; rodBetween(k2, [cx + Math.cos(a) * 0.15, 2.98, cz + Math.sin(a) * 0.15], [cx + Math.cos(a) * 0.25, 3.12, cz + Math.sin(a) * 0.25], 0.012, 'iron', { occlude: false }, 4); }
  // Lagerbock (A-Rahmen) rechts außen, Welle zur Kesselstirn
  for (const z of [-0.32, 0.32]) beam(k2, [1.12, 0.0, z * 1.6], [1.12, flyY, 0], 0.1, 0.1, 'wood', { tint: T.mid });
  k2.add(chamferBox(0.16, 0.16, 0.24, 0.03), 'iron', { pos: [1.12, flyY, 0] });
  k2.add(bevelCyl(0.05, 0.5, 0.01, 8), 'iron', { pos: [0.95, flyY, 0], rot: [0, 0, Math.PI / 2] });
  // Akzent: Glimmspalt in der Feuertür-Fuge oben
  k2.add(chamferBox(0.5, 0.035, 0.02, 0.008), 'glow', glowOpts(v, { pos: [0, 0.86, 0.81] }));
  rodBetween(k2, [-0.25, by + 0.82, 0], [-0.25, by + 1.0, 0], 0.035, 'brass', {}, 6);
  // Holzstapel neben dem Feuerkasten (Scheite, Stirnseiten hell), Schaufel angelehnt
  for (let i = 0; i < 7; i++) {
    const row = i < 4 ? 0 : i < 6 ? 1 : 2, j = i < 4 ? i : i < 6 ? i - 4 : 0;
    const x = 0.78 + (j - (row === 0 ? 1.5 : row === 1 ? 0.5 : 0)) * 0.19, y = 0.09 + row * 0.16;
    k2.add(bevelCyl(0.085, 0.62 + ((i * 3) % 3) * 0.05, 0.02, 7), 'wood', { pos: [x, y, 1.12], rot: [Math.PI / 2, 0, (i * 0.7) % 0.3], tint: i % 2 ? T.mid : T.light, grain: 1 });
  }
  beam(k2, [-0.62, 0.0, 1.05], [-0.5, 1.0, 0.86], 0.035, 0.035, 'wood', { tint: T.dark }, true);
  k2.add(chamferBox(0.2, 0.26, 0.03, 0.01), 'iron', { pos: [-0.64, 0.12, 1.08], rot: [-0.2, 0, 0.1] });
  // Schwungrad (dreht um x, Scheibe außen bei x = 1,32): Eisenkranz, Messingspeichen, Gegengewicht
  const kf = new Kit(224);
  const fx = 1.32;
  kf.add(lathe([[0.6, -0.06], [0.7, -0.07], [0.72, 0], [0.7, 0.07], [0.6, 0.06], [0.6, -0.06]], 22), 'iron', { rot: [0, 0, Math.PI / 2], pos: [fx, 0, 0], uv: 'cyl' });
  kf.add(lathe([[0, -0.1], [0.12, -0.1], [0.14, 0], [0.12, 0.1], [0, 0.1]], 10), 'brass', { rot: [0, 0, Math.PI / 2], pos: [fx, 0, 0] });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; rodBetween(kf, [fx, Math.sin(a) * 0.1, Math.cos(a) * 0.1], [fx, Math.sin(a) * 0.62, Math.cos(a) * 0.62], 0.028, 'brass', { occlude: false }, 5); }
  kf.add(chamferBox(0.1, 0.2, 0.34, 0.03), 'iron', { pos: [fx, -0.52, 0] });
  kf.add(lathe([[0.13, -0.02], [0.16, -0.01], [0.16, 0.01], [0.13, 0.02]], 10), 'glow', glowOpts(v, { rot: [0, 0, Math.PI / 2], pos: [fx + 0.1, 0, 0] }));
  const flywheel = atl(kf, null);
  // Druckkessel (Kniff): stehender, genieteter Kessel auf Steinplatte, Rohr zum Hauptkessel
  const kb = new Kit(225);
  const bx = -1.45, bz = 0.35;
  fieldstone(kb, bx, 0.1, bz, 0.62, 0.22, 0.6, 0.3, 'stone');
  kb.add(lathe([[0, 0.2], [0.34, 0.2], [0.36, 0.26], [0.36, 1.1], [0.3, 1.25], [0.16, 1.32], [0, 1.34]], 12), 'brass', { pos: [bx, 0, bz], uv: 'cyl', tint: T.copper });
  for (const y of [0.45, 0.95]) kb.add(band(0.36, 0.06, 0.025, 12), 'iron', { pos: [bx, y, bz], uv: 'cyl' });
  kb.add(lathe([[0.1, -0.02], [0.1, 0.02], [0, 0.03]], 10), 'iron', { pos: [bx, 0.8, bz + 0.37], rot: [Math.PI / 2, 0, 0] });
  rodBetween(kb, [bx, 1.3, bz], [bx + 0.15, 1.6, bz - 0.1], 0.045, 'brass', {}, 6);
  rodBetween(kb, [bx + 0.15, 1.6, bz - 0.1], [-0.75, 1.62, -0.05], 0.045, 'brass', {}, 6);
  const boiler = { matte: atl(kb), metal: emptyGeo() };
  const porthole = new THREE.CircleGeometry(0.17, 12);
  const ghost = modelGeo('generator', v);
  const g: ModelGeo = {
    stages: [st(atl(k0)), st(atl(k1)), st(atl(k2)), EMPTY],
    flywheel, flywheelY: flyY,
    porthole: { geo: porthole, pos: [0, 0.5, 0.835], rotY: 0 },
    steamFrom: [cx, 3.2, cz], boiler,
    ghost: ghost.ghost, ghostEdges: ghost.ghostEdges,
  };
  stats('generator', g);
  return g;
}

// =====================================================================================================================
// Kraftmast „Steinmann mit Klaue“: eigene Form, weil ein aufgeschichteter Feldsteinhaufen mit gebundenem Kantholz und einer
// Messingklaue, die den schwebenden Kristall hält, die schmalste, spitzeste Silhouette aller Bauwerke ergibt.
// =====================================================================================================================
function pylon(v: Variant): ModelGeo {
  const hoopY = TUNING.build.buildings.pylon.collider.height - 0.6;
  const k0 = new Kit(231);
  // Steinmann: drei Lagen Feldsteine, nach oben kleiner
  const lay: [number, number, number, number][] = [[6, 0.62, 0.16, 0.42], [5, 0.44, 0.5, 0.34], [4, 0.26, 0.8, 0.28]];
  lay.forEach(([n, r, y, s], li) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + li * 0.5;
      fieldstone(k0, Math.cos(a) * r, y, Math.sin(a) * r, s * 1.25, s, s, -a, li === 0 ? 'stoneRough' : 'stone', li === 2 ? '#fff4e6' : '#efe6da');
    }
  });
  k0.add(lathe([[0, 0], [0.45, 0], [0.36, 0.9], [0, 1.0]], 8), 'stoneRough', { tint: '#c8bcae' });
  // Stufe 1: Mast (Kantholz) mit Streben und Tau-Bunden, Eisenbänder
  const k1 = new Kit(232);
  beam(k1, [0, 0.7, 0], [0, hoopY - 0.42, 0], 0.26, 0.26, 'wood', { tint: T.mid });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    beam(k1, [Math.cos(a) * 0.62, 0.35, Math.sin(a) * 0.62], [Math.cos(a) * 0.12, 2.0, Math.sin(a) * 0.12], 0.1, 0.1, 'wood', { tint: T.dark });
  }
  for (const y of [1.15, 2.05]) k1.add(band(0.17, 0.12, 0.035, 8), 'rope', { pos: [0, y, 0], uv: 'cyl', rot: [0, 0.39, 0] });
  for (const y of [1.6, 2.6]) k1.add(band(0.19, 0.07, 0.02, 4), 'iron', { pos: [0, y, 0], rot: [0, Math.PI / 4, 0] });
  // Stufe 2: Messingklaue mit drei Fingern, Akzentring, Kragen
  const k2 = new Kit(233);
  const c0 = hoopY - 0.42;
  k2.add(lathe([[0, c0 - 0.1], [0.22, c0 - 0.1], [0.26, c0], [0.2, c0 + 0.12], [0.1, c0 + 0.16], [0, c0 + 0.16]], 10), 'brass', { uv: 'cyl' });
  k2.add(band(0.25, 0.05, 0.025, 14), 'glow', glowOpts(v, { pos: [0, c0 - 0.02, 0] }));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    const pts: [number, number][] = [[0.18, c0 + 0.08], [0.42, c0 + 0.32], [0.5, hoopY], [0.4, hoopY + 0.42], [0.2, hoopY + 0.68]];
    for (let j = 0; j < pts.length - 1; j++) {
      const [r0, y0] = pts[j], [r1, y1] = pts[j + 1];
      rodBetween(k2, [ca * r0, y0, sa * r0], [ca * r1, y1, sa * r1], 0.055 - j * 0.01, 'brass', { occlude: false }, 6);
    }
    k2.add(lathe([[0.04, 0], [0.02, 0.1], [0, 0.14]], 5), 'brass', { pos: [ca * 0.2, hoopY + 0.68, sa * 0.2], rot: [0, 0, 0] });
  }
  const crystal = lathe([[0, -0.46], [0.2, -0.16], [0.23, 0.12], [0.16, 0.36], [0, 0.56]], 6);
  const ghost = modelGeo('pylon', v);
  const g: ModelGeo = {
    stages: [st(atl(k0)), st(atl(k1)), st(atl(k2)), EMPTY],
    crystal, crystalY: hoopY,
    ghost: ghost.ghost, ghostEdges: ghost.ghostEdges,
  };
  stats('kraftmast', g);
  return g;
}

// =====================================================================================================================
// Truhenhaus „Speicher“: eigene Form, weil ein gedrungenes Fachwerkhaus auf Bruchsteinsockel mit steilem Bretterdach und
// Ladebaum als einziges Bauwerk ein Haus ist – „hier wird verwahrt“ liest sich ohne Symbol.
// =====================================================================================================================
function vault(v: Variant): ModelGeo {
  const W = 2.2, D = 1.8;
  const k0 = new Kit(241);
  // Bruchsteinsockel
  k0.add(chamferBox(W + 0.16, 0.5, D + 0.16, 0.05), 'stone', { pos: [0, 0.25, 0], tint: '#e8dccc' });
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) fieldstone(k0, x * (W / 2 + 0.05), 0.22, z * (D / 2 + 0.05), 0.42, 0.44, 0.4, 0.3 * x * z, 'stoneRough', '#f4ece0');
  for (let i = 0; i < 4; i++) fieldstone(k0, -0.9 + i * 0.6 + k0.rnd() * 0.12, 0.08, (D / 2 + 0.12) * (i % 2 ? 1 : -1), 0.38, 0.16, 0.2, 0);
  // Eckständer und Schwelle
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) beam(k0, [x * (W / 2 - 0.08), 0.5, z * (D / 2 - 0.08)], [x * (W / 2 - 0.08), 1.95, z * (D / 2 - 0.08)], 0.17, 0.17, 'wood', { tint: T.dark });
  for (const z of [-1, 1]) k0.add(chamferBox(W, 0.14, 0.17, 0.03), 'wood', { pos: [0, 0.57, z * (D / 2 - 0.08)], tint: T.dark, grain: 0 });
  // Stufe 1: Bohlenwände (waagrecht), Kopfbänder, Tür mit Beschlägen, Gitterfenster hinten
  const k1 = new Kit(242);
  const rows = 5;
  for (let r = 0; r < rows; r++) {
    const y = 0.75 + r * 0.25;
    const tint = r % 2 ? T.mid : T.light;
    for (const s of [-1, 1]) {
      // Front (+z): Tür ausgespart in der Mitte
      if (s === 1) { for (const x of [-0.68, 0.68]) k1.add(chamferBox(0.66, 0.23, 0.06, 0.012), 'wood', { pos: [x, y, s * (D / 2 - 0.06)], tint, grain: 0 }); }
      else if (r === 0 || r === 4) k1.add(chamferBox(W - 0.2, 0.23, 0.06, 0.012), 'wood', { pos: [0, y, s * (D / 2 - 0.06)], tint, grain: 0 });
      else for (const x of [-0.78, 0.78]) k1.add(chamferBox(0.46, 0.23, 0.06, 0.012), 'wood', { pos: [x, y, s * (D / 2 - 0.06)], tint, grain: 0 });
      k1.add(chamferBox(0.06, 0.23, D - 0.2, 0.012), 'wood', { pos: [s * (W / 2 - 0.06), y + (s > 0 ? 0.02 : 0), 0], tint, grain: 2 });
    }
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) beam(k1, [x * (W / 2 - 0.1), 1.55, z * (D / 2 - 0.02)], [x * (W / 2 - 0.5), 1.95, z * (D / 2 - 0.02)], 0.08, 0.08, 'wood', { tint: T.dark }, true);
  k1.add(chamferBox(0.66, 1.2, 0.07, 0.02), 'wood', { pos: [0, 1.2, D / 2 - 0.05], tint: T.dark, grain: 1 });
  for (const y of [0.85, 1.55]) k1.add(chamferBox(0.6, 0.07, 0.02, 0.006), 'iron', { pos: [0, y, D / 2 - 0.005] });
  k1.add(lathe([[0.05, -0.01], [0.06, 0], [0.05, 0.01]], 8), 'brass', { pos: [0.22, 1.2, D / 2 + 0.01], rot: [Math.PI / 2, 0, 0], occlude: false });
  for (let i = 0; i < 5; i++) k1.add(new THREE.BoxGeometry(0.04, 0.5, 0.04), 'iron', { pos: [-0.46 + i * 0.23, 1.25, -D / 2 + 0.02] });
  for (const y of [1.02, 1.48]) k1.add(new THREE.BoxGeometry(1.0, 0.04, 0.04), 'iron', { pos: [0, y, -D / 2 + 0.02] });
  k1.add(chamferBox(1.05, 0.55, 0.02, 0.004), 'wood', { pos: [0, 1.25, -D / 2 + 0.12], tint: '#5a4a40', occlude: false });
  // Stufe 2: steiles Bretterdach (überlappende Reihen), First, Windbretter
  const k2 = new Kit(243);
  const ridge = 3.0, eave = 1.9, over = 0.32;
  const run = D / 2 + over, slope = Math.atan2(ridge - eave, run), len = Math.hypot(ridge - eave, run);
  const nR = 5;
  for (const s of [-1, 1]) for (let r = 0; r < nR; r++) {
    const t = (r + 0.5) / nR;
    const y = ridge - (ridge - eave) * t, z = s * run * t;
    k2.add(chamferBox(W + 0.5 + (r % 2) * 0.06, 0.05, len / nR + 0.12, 0.012), 'wood', { pos: [((r * 37) % 5 - 2) * 0.012, y + 0.03, z], rot: [s * slope, 0, 0], grain: 0, tint: r % 2 ? T.dark : T.soot });
  }
  k2.add(chamferBox(W + 0.62, 0.12, 0.16, 0.03), 'wood', { pos: [0, ridge + 0.08, 0], tint: T.dark, grain: 0 });
  for (const x of [-1, 1]) for (const s of [-1, 1]) beam(k2, [x * (W / 2 + 0.28), ridge + 0.06, 0], [x * (W / 2 + 0.28), eave - 0.03, s * run], 0.05, 0.14, 'wood', { tint: T.mid }, true);
  // Giebeldreiecke (Bretter)
  for (const x of [-1, 1]) for (let i = 0; i < 4; i++) {
    const h = (ridge - 1.95) * (1 - i / 4);
    for (const s of [-1, 1]) if (i > 0 || s > 0) k2.add(chamferBox(0.04, h, 0.22, 0.008), 'wood', { pos: [x * (W / 2 - 0.04), 1.95 + h / 2, s * i * 0.22], tint: i % 2 ? T.mid : T.light, grain: 1 });
  }
  // Stufe 3: beschlagene Truhe vorn, Ladebaum mit Tau und Kiste, Laterne über der Tür (Akzent)
  const k3 = new Kit(244);
  k3.add(chamferBox(0.9, 0.48, 0.5, 0.03), 'wood', { pos: [0.55, 0.24, D / 2 + 0.55], rot: [0, -0.2, 0], tint: T.mid });
  k3.add(lathe([[0, -0.45], [0.2, -0.45], [0.25, -0.3], [0.25, 0.3], [0.2, 0.45], [0, 0.45]], 8, 0, Math.PI), 'wood', { pos: [0.55, 0.48, D / 2 + 0.55], rot: [0, -0.2, Math.PI / 2], tint: T.light });
  for (const x of [-0.32, 0.32]) k3.add(chamferBox(0.06, 0.74, 0.54, 0.01), 'iron', { pos: [0.55 + x * Math.cos(0.2), 0.36, D / 2 + 0.55 + x * Math.sin(0.2)], rot: [0, -0.2, 0] });
  k3.add(chamferBox(0.14, 0.16, 0.05, 0.01), 'brass', { pos: [0.55 - 0.05, 0.45, D / 2 + 0.81], rot: [0, -0.2, 0] });
  beam(k3, [-W / 2 - 0.05, 0.5, 0.5], [-W / 2 - 0.05, 2.5, 0.5], 0.14, 0.14, 'wood', { tint: T.dark });
  beam(k3, [-W / 2 - 0.05, 2.35, 0.5], [-W / 2 - 0.95, 2.45, 0.5], 0.1, 0.1, 'wood', { tint: T.mid });
  beam(k3, [-W / 2 - 0.05, 1.8, 0.5], [-W / 2 - 0.6, 2.38, 0.5], 0.06, 0.06, 'wood', { tint: T.dark }, true);
  k3.add(band(0.08, 0.05, 0.03, 8), 'iron', { pos: [-W / 2 - 0.85, 2.38, 0.5], rot: [Math.PI / 2, 0, 0] });
  rodBetween(k3, [-W / 2 - 0.85, 2.36, 0.5], [-W / 2 - 0.85, 0.95, 0.5], 0.014, 'rope', { occlude: false }, 4);
  k3.add(chamferBox(0.42, 0.34, 0.38, 0.03), 'wood', { pos: [-W / 2 - 0.85, 0.75, 0.5], rot: [0, 0.4, 0], tint: T.light });
  k3.add(chamferBox(0.13, 0.17, 0.13, 0.02), 'glow', glowOpts(v, { pos: [0, 2.0, D / 2 + 0.16] }));
  k3.add(lathe([[0.1, 0], [0.03, 0.09], [0, 0.1]], 4), 'iron', { pos: [0, 2.09, D / 2 + 0.16], rot: [0, Math.PI / 4, 0] });
  beam(k3, [0, 2.0, D / 2 - 0.02], [0, 2.0, D / 2 + 0.16], 0.03, 0.03, 'iron', {}, true);
  const glimmers: [number, number, number][] = [];
  for (let i = 0; i < 8; i++) glimmers.push([-0.36 + (i % 4) * 0.24, 1.38 - Math.floor(i / 4) * 0.26, -D / 2 + 0.08]);
  const ghost = modelGeo('vault', v);
  const g: ModelGeo = { stages: [st(atl(k0)), st(atl(k1)), st(atl(k2)), st(atl(k3))], glimmers, ghost: ghost.ghost, ghostEdges: ghost.ghostEdges };
  stats('truhenhaus', g);
  return g;
}

// =====================================================================================================================
// Hagelturm „Mörserbastei“: eigene Form, weil eine gedrungene Feldsteintrommel mit umlaufendem Holzgang und drehbarem
// Rohrbündel als einziges Bauwerk breit-niedrig mit „Stacheln“ nach oben wirkt – vom Geschützturm (liegende Läufe) klar getrennt.
// =====================================================================================================================
function hailTower(v: Variant): ModelGeo {
  const headY = 2.55;
  const k0 = new Kit(251);
  k0.add(lathe([[0, 0], [1.12, 0], [1.06, 0.7], [0.98, 1.38], [0, 1.38]], 16), 'stone', { uv: 'cyl', tint: '#ece2d4' });
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + k0.rnd() * 0.2;
    fieldstone(k0, Math.cos(a) * 1.12, 0.16, Math.sin(a) * 1.12, 0.6, 0.34, 0.36, -a + Math.PI / 2);
  }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.3; fieldstone(k0, Math.cos(a) * 1.04, 0.75 + (i % 2) * 0.3, Math.sin(a) * 1.04, 0.42, 0.26, 0.2, -a + Math.PI / 2, 'stone', '#fff6ea'); }
  // Stufe 1: Kragsteine + Holzgang, darüber Daubentrommel mit Eisenbändern
  const k1 = new Kit(252);
  const gy = 1.38;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    beam(k1, [Math.cos(a) * 0.9, gy - 0.35, Math.sin(a) * 0.9], [Math.cos(a) * 1.25, gy - 0.02, Math.sin(a) * 1.25], 0.1, 0.12, 'wood', { tint: T.dark });
  }
  const nb = 16;
  for (let i = 0; i < nb; i++) {
    const a = ((i + 0.5) / nb) * Math.PI * 2;
    k1.add(chamferBox(0.42, 0.05, 0.47, 0.01), 'wood', { pos: [Math.cos(a) * 1.07, gy + 0.02 + (i % 2) * 0.008, Math.sin(a) * 1.07], rot: [0, -a, 0], grain: 0, tint: i % 2 ? T.mid : T.light });
  }
  k1.add(lathe([[0.82, gy], [0.82, 2.3], [0.88, 2.36], [0.6, 2.4], [0, 2.4]], 14), 'wood', { uv: 'cyl', tint: T.mid, grain: 1 });
  for (const y of [1.65, 2.15]) k1.add(band(0.82, 0.07, 0.03, 14), 'iron', { pos: [0, y, 0], uv: 'cyl' });
  // Geländer aus Pfosten und Tau
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.2; beam(k1, [Math.cos(a) * 1.25, gy, Math.sin(a) * 1.25], [Math.cos(a) * 1.25, gy + 0.5, Math.sin(a) * 1.25], 0.05, 0.05, 'wood', { tint: T.dark, occlude: false }, true); }
  k1.add(band(1.24, 0.03, 0.02, 16), 'rope', { pos: [0, gy + 0.45, 0], uv: 'cyl', occlude: false });
  // Stufe 2: Drehkranz (Messing, Akzent)
  const k2 = new Kit(253);
  k2.add(lathe([[0, 2.36], [0.5, 2.36], [0.55, 2.42], [0.5, 2.5], [0, 2.5]], 16), 'brass', { uv: 'cyl' });
  k2.add(band(0.54, 0.04, 0.02, 16), 'glow', glowOpts(v, { pos: [0, 2.42, 0] }));
  // Kopf: Holzlafette, fünf Mörserrohre (aufgeweitete Mündung), Eisenband ums Bündel
  const kh = new Kit(254);
  kh.add(lathe([[0, -0.05], [0.42, -0.05], [0.44, 0.02], [0.4, 0.3], [0, 0.3]], 12), 'wood', { uv: 'cyl', tint: T.dark });
  for (const s of [-1, 1]) kh.add(chamferBox(0.1, 0.4, 0.6, 0.02), 'wood', { pos: [s * 0.4, 0.42, -0.05], tint: T.mid, grain: 2 });
  const tilt = -0.44;
  const tubes: [number, number][] = [[0, 0], [0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]];
  for (const [x, z] of tubes) {
    kh.add(lathe([[0, -0.47], [0.1, -0.47], [0.095, 0.36], [0.115, 0.42], [0.12, 0.48], [0.075, 0.48], [0.07, 0.4]], 9), 'brass', { pos: [x, 0.7, z - 0.15], rot: [tilt, 0, 0], uv: 'cyl' });
    kh.add(band(0.1, 0.04, 0.02, 9), 'glow', glowOpts(v, { pos: [x, 0.7 + Math.cos(tilt) * 0.3, z - 0.15 - Math.sin(-tilt) * 0.3], rot: [tilt, 0, 0] }));
  }
  kh.add(band(0.33, 0.12, 0.03, 12), 'iron', { pos: [0, 0.55, -0.08], rot: [tilt, 0, 0], uv: 'cyl' });
  const head = { matte: atl(kh, null), metal: emptyGeo() };
  const ghost = modelGeo('hailTower', v);
  const g: ModelGeo = { stages: [st(atl(k0)), st(atl(k1)), st(atl(k2)), EMPTY], head, headY, muzzle: [0, 1.2, -0.4], ghost: ghost.ghost, ghostEdges: ghost.ghostEdges };
  stats('hagelturm', g);
  return g;
}

// =====================================================================================================================
// Runde 9 – Blitzfänger „Wetterharfe“: Feldsteinfuß, Dreibein aus Kantholz mit Eisenbändern, Eisenmast mit Kupfermanschetten
// und Abspannseilen, Kupferfahne als Zickzack (Variantenfarbe), oben ein Korb aus fünf gebogenen Kupferzinken um die Glaskugel.
// Gleiche Kennwerte wie das alte Modell: orbY = H − 0,75, Mastkopf H − 1,5, tips = Zinkenspitzen.
// =====================================================================================================================
function lightningRod(v: Variant): ModelGeo {
  const H = TUNING.build.buildings.lightningRod.collider.height;
  const orbY = H - 0.75, mastTop = H - 1.5, collarY = 3.2;
  const lo = ART_RUNTIME.touch;
  // Stufe 0: Fundamentring aus Feldsteinen, drei Fußsteine
  const k0 = new Kit(271);
  k0.add(lathe([[0, 0], [0.75, 0], [0.7, 0.22], [0, 0.22]], 10), 'stone', { uv: 'cyl', tint: '#ece2d4' });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.2;
    fieldstone(k0, Math.cos(a) * 1.05, 0.14, Math.sin(a) * 1.05, 0.5, 0.3, 0.42, -a);
  }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.5; fieldstone(k0, Math.cos(a) * 0.62, 0.1, Math.sin(a) * 0.62, 0.3, 0.2, 0.26, -a, 'stone', '#fff6ea'); }
  // Stufe 1: Dreibein (Kantholz) mit Eisenbändern, zwei Kränze aus Querlatten, Eisenmanschette
  const k1 = new Kit(272);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.2;
    const foot: V3 = [Math.cos(a) * 1.05, 0.28, Math.sin(a) * 1.05], top: V3 = [Math.cos(a) * 0.16, collarY, Math.sin(a) * 0.16];
    beam(k1, foot, top, 0.15, 0.13, 'wood', { tint: T.mid });
    for (const t of [0.25, 0.6]) {
      const p: V3 = [foot[0] + (top[0] - foot[0]) * t, foot[1] + (top[1] - foot[1]) * t, foot[2] + (top[2] - foot[2]) * t];
      k1.add(chamferBox(0.2, 0.06, 0.18, 0.01), 'iron', { pos: p, rot: [0, -a, 0] });
    }
  }
  for (const y of [1.1, 2.2]) {
    const r = 1.05 - 0.89 * ((y - 0.28) / (collarY - 0.28));
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.2, b = ((i + 1) / 3) * Math.PI * 2 + 0.2;
      beam(k1, [Math.cos(a) * r, y, Math.sin(a) * r], [Math.cos(b) * r, y + 0.1, Math.sin(b) * r], 0.07, 0.05, 'wood', { tint: i % 2 ? T.light : T.dark }, true);
    }
  }
  k1.add(lathe([[0.16, collarY - 0.25], [0.26, collarY - 0.2], [0.26, collarY + 0.15], [0.16, collarY + 0.2]], 10), 'brass', { uv: 'cyl' });
  k1.add(lathe([[0.13, 0], [0.1, collarY], [0.09, collarY + 0.01]], 7), 'iron', { uv: 'cyl' });
  // Stufe 2: oberer Mast, Kupfermanschetten, Abspannseile, Zickzack-Fahne (Variantenfarbe – von fern als Blitz lesbar)
  const k2 = new Kit(273);
  k2.add(lathe([[0.1, collarY], [0.08, mastTop]], lo ? 6 : 8), 'iron', { uv: 'cyl' });
  for (const y of [4.6, 6.0]) k2.add(band(0.09, 0.14, 0.04, 10), 'brass', { pos: [0, y, 0], uv: 'cyl' });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.2 + Math.PI / 3;
    rodBetween(k2, [0, 5.2, 0], [Math.cos(a) * 1.15, 0.12, Math.sin(a) * 1.15], 0.014, 'rope', { occlude: false }, 3);
  }
  {
    const zy = 5.0, pts: [number, number][] = [[0.1, zy + 1.1], [0.95, zy + 0.78], [0.45, zy + 0.45], [1.2, zy - 0.08]];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1], len = Math.hypot(bx - ax, by - ay);
      k2.add(chamferBox(len + 0.1, 0.17, 0.05, 0.015), 'glow', glowOpts(v, { pos: [(ax + bx) / 2, (ay + by) / 2, 0], rot: [0, 0, Math.atan2(by - ay, bx - ax)] }));
    }
    k2.add(chamferBox(0.12, 1.2, 0.06, 0.02), 'brass', { pos: [0.12, zy + 0.55, 0] });
  }
  // Stufe 3: Mastkopf, Fassungsring (Variantenfarbe), fünf gebogene Kupferzinken (Kupfer = getöntes Messing)
  const k3 = new Kit(274);
  const tips: [number, number, number][] = [];
  k3.add(lathe([[0.1, mastTop], [0.22, mastTop + 0.05], [0.2, mastTop + 0.25], [0.12, mastTop + 0.3]], 10), 'brass', { uv: 'cyl' });
  k3.add(band(0.42, 0.05, 0.035, 14), 'glow', glowOpts(v, { pos: [0, orbY - 0.2, 0] }));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const P = (r: number, y: number) => new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    const p2: [number, number, number] = [Math.cos(a) * 0.36, orbY + 0.58, Math.sin(a) * 0.36];
    k3.add(taperTube([P(0.12, mastTop + 0.22), P(0.45, orbY - 0.45), P(0.58, orbY - 0.05), P(0.5, orbY + 0.35), P(0.36, orbY + 0.58)], [0.05, 0.045, 0.04, 0.032, 0.02], lo ? 4 : 5), 'brass', { tint: T.copper, uv: 'cyl' });
    k3.add(new THREE.OctahedronGeometry(0.06, 0), 'brass', { pos: p2, tint: '#fff2d0' });
    tips.push(p2);
  }
  const orb = new THREE.IcosahedronGeometry(0.42, lo ? 1 : 2);
  const ghost = modelGeo('lightningRod', v);
  const g: ModelGeo = { stages: [st(atl(k0)), st(atl(k1)), st(atl(k2)), st(atl(k3))], orb, orbY, tips, ghost: ghost.ghost, ghostEdges: ghost.ghostEdges };
  stats('blitzfänger', g);
  return g;
}

// =====================================================================================================================
// M9 Steigschlot: gedrungener Feldsteinschlot, der „nach oben atmet“ – breite Kehle, schräg aufklappende Messingklappe mit
// Gegengewicht; Eisenbänder, Glutfenster, Holzleiter, Ascheschütte. Gleiche Drehpunkte wie das einfache Modell.
// =====================================================================================================================
function vent(v: Variant): ModelGeo {
  const base = modelGeo('vent', v);
  const H = TUNING.build.buildings.vent.collider.height;
  const top = H - 0.35, rTop = 0.55, rBot = 1.05;
  const lo = ART_RUNTIME.touch;
  // Stufe 0: Fundament aus Feldsteinen, Ascheschütte mit Rußfleck
  const k0 = new Kit(281);
  k0.add(lathe([[0, 0], [1.55, 0], [1.45, 0.42], [0, 0.42]], 12), 'stone', { uv: 'cyl', tint: '#e6dccd' });
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2 + 0.3; fieldstone(k0, Math.cos(a) * 1.5, 0.2, Math.sin(a) * 1.5, 0.48, 0.34, 0.4, -a); }
  k0.add(chamferBox(0.62, 0.3, 0.72, 0.06), 'stoneRough', { pos: [0, 0.52, 1.22], rot: [-0.35, 0, 0], tint: T.soot });
  k0.add(chamferBox(0.5, 0.05, 0.56, 0.01), 'iron', { pos: [0, 0.66, 1.28], rot: [-0.35, 0, 0], tint: '#6a625c' });
  // Stufe 1: verjüngter Schlotkörper (Mauerwerk trägt die Textur), Glutfenster mit Messingrahmen
  const k1 = new Kit(282);
  const prof: [number, number][] = [[rBot, 0.42], [rBot * 0.98, 0.9], [(rBot + rTop) / 2, 0.42 + (top - 0.42) / 2], [rTop + 0.02, top - 0.2], [rTop, top]];
  k1.add(lathe(prof, lo ? 9 : 12), 'stone', { uv: 'cyl', tint: '#efe4d4' });
  const wy = 0.45 + (top - 0.45) * 0.35, wr = rBot + (rTop - rBot) * 0.35;
  k1.add(band(0.2, 0.08, 0.05, 12), 'brass', { pos: [wr + 0.02, wy, 0], rot: [0, 0, Math.PI / 2] });
  // Stufe 2: drei Eisenbänder mit Nieten, Messingkragen, Holzleiter
  const k2 = new Kit(283);
  for (const t of [0.2, 0.55, 0.9]) {
    const y = 0.45 + (top - 0.45) * t, r = rBot + (rTop - rBot) * t;
    k2.add(band(r + 0.01, 0.12, 0.04, lo ? 10 : 14), 'iron', { pos: [0, y, 0], uv: 'cyl' });
    if (!lo) for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; k2.add(rivet(0.035), 'iron', { pos: [Math.cos(a) * (r + 0.05), y, Math.sin(a) * (r + 0.05)], rot: [0, Math.PI / 2 - a, 0] }); }
  }
  k2.add(lathe([[rTop - 0.05, top - 0.12], [rTop + 0.14, top - 0.1], [rTop + 0.16, top + 0.1], [rTop - 0.02, top + 0.12]], 12), 'brass', { uv: 'cyl' });
  for (const x of [-0.22, 0.22]) beam(k2, [x, 0.42, -(rBot + 0.12)], [x, top - 0.2, -(rTop + 0.12)], 0.07, 0.06, 'wood', { tint: T.mid });
  for (let i = 1; i < 7; i++) {
    const t = i / 7, z = -((rBot + 0.12) + (rTop - rBot) * t), y = 0.42 + (top - 0.62) * t;
    k2.add(chamferBox(0.52, 0.05, 0.06, 0.01), 'wood', { pos: [0, y, z], tint: i % 2 ? T.light : T.dark });
  }
  // Stufe 3: Scharnierböcke, Achse, Gegengewicht (Stein an Kette)
  const k3 = new Kit(284);
  const hinge: V3 = [0, top + 0.12, rTop + 0.08];
  for (const x of [-0.45, 0.45]) k3.add(chamferBox(0.09, 0.32, 0.14, 0.02), 'brass', { pos: [x, top + 0.05, hinge[2]] });
  k3.add(lathe([[0.04, -0.52], [0.04, 0.52]], 6), 'brass', { pos: hinge, rot: [0, 0, Math.PI / 2], uv: 'cyl' });
  rodBetween(k3, [0.62, top + 0.1, hinge[2]], [0.62, top - 1.0, hinge[2] + 0.2], 0.02, 'iron', { occlude: false }, 3);
  fieldstone(k3, 0.62, top - 1.15, hinge[2] + 0.22, 0.32, 0.36, 0.3, 0.4);
  // Klappe (eigener Knoten am Scharnier): Messingplatte mit Rippen, Griffring in Variantenfarbe
  const kf = new Kit(285);
  const fr = rTop + 0.16, fz = -(rTop + 0.08);
  kf.add(lathe([[0, -0.03], [fr, -0.03], [fr, 0.04], [0, 0.06]], lo ? 10 : 14), 'brass', { pos: [0, 0.02, fz], uv: 'cyl' });
  for (const x of [-0.25, 0.25]) kf.add(chamferBox(0.06, 0.06, fr * 1.8, 0.01), 'iron', { pos: [x, 0.08, fz] });
  kf.add(band(0.1, 0.04, 0.03, 10), 'glow', glowOpts(v, { pos: [0, 0.09, fz * 2 + 0.06] }));
  const flap = { matte: null, metal: atl(kf, null) };
  const g: ModelGeo = {
    stages: [st(atl(k0)), st(atl(k1)), st(atl(k2)), st(atl(k3))],
    flap, flapAt: hinge, mouth: base.mouth, glowWindow: base.glowWindow,
    ghost: base.ghost, ghostEdges: base.ghostEdges,
  };
  stats('steigschlot', g);
  return g;
}

function emptyGeo() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
  return g;
}

const cache = new Map<string, ModelGeo>();
export function artModelGeo(type: Exclude<BuildingType, 'turret'>, variant: Variant): ModelGeo {
  const key = `${type}:${variant}`;
  let m = cache.get(key);
  if (!m) {
    m = type === 'windmill' ? windmill(variant) : type === 'generator' ? generator(variant) : type === 'vault' ? vault(variant) : type === 'hailTower' ? hailTower(variant) : type === 'lightningRod' ? lightningRod(variant) : type === 'vent' ? vent(variant) : type === 'hangar' ? hangarArt(variant, modelGeo('hangar', variant)) : pylon(variant);
    // Runde 5: Geister-Vorschau aus dem neuen Modell (Lage der Teile wie im BaseView), ohne Kantenlinien
    const gh = ghostGeo(type, m);
    m.ghost.dispose(); m.ghostEdges.dispose();
    m.ghost = gh; m.ghostEdges = EMPTY_EDGES;
    cache.set(key, m);
  }
  return m;
}

const EMPTY_EDGES = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([], 3));

/** alle Teile eines Modells in ihrer Endlage zu einer Geometrie (nur Lage und Normale) */
function ghostGeo(type: BuildingType, g: ModelGeo): THREE.BufferGeometry {
  const pos: number[] = [], nrm: number[] = [];
  const put = (geo: THREE.BufferGeometry | null | undefined, x = 0, y = 0, z = 0) => {
    if (!geo || geo.getAttribute('position').count === 0) return;
    const P = geo.getAttribute('position'), N = geo.getAttribute('normal');
    const idx = geo.index;
    const n = idx ? idx.count : P.count;
    for (let i = 0; i < n; i++) {
      const j = idx ? idx.getX(i) : i;
      pos.push(P.getX(j) + x, P.getY(j) + y, P.getZ(j) + z);
      nrm.push(N.getX(j), N.getY(j), N.getZ(j));
    }
  };
  const S = g.stages;
  put(S[0].matte); put(S[0].metal); put(S[1].matte); put(S[1].metal);
  const y2 = type === 'windmill' ? g.headY! : 0;
  put(S[2].matte, 0, y2); put(S[2].metal, 0, y2);
  if (type === 'windmill') {
    put(g.head!.matte, 0, g.headY!); put(g.head!.metal, 0, g.headY!);
    put(g.rotor, 0, g.headY!, -0.7); put(g.rotorCanvas, 0, g.headY!, -0.7);
  } else if (type === 'generator') put(g.flywheel, 0, g.flywheelY!);
  else if (type === 'hailTower') { put(g.head!.matte, 0, g.headY!); put(g.head!.metal, 0, g.headY!); }
  else if (type === 'pylon') put(g.crystal, 0, g.crystalY!);
  else { put(S[3].matte); put(S[3].metal); if (type === 'lightningRod') put(g.orb, 0, g.orbY!); if (g.flap && g.flapAt) put(g.flap.metal, ...g.flapAt); }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  out.computeBoundingSphere();
  return out;
}

/**
 * Geister-Material „Bauplan-Lichtbild“: durchscheinend in der Variantenfarbe, Kanten (Fresnel) hell, langsam steigende
 * Rasterlinien – liest sich als Vorschau, nicht als fertiges Gebäude.
 */
function ghostMaterial(accent: string) {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const ndv = normalView.dot(positionViewDirection).abs();
  const fres = pow(float(1).sub(ndv), float(2));
  const lines = smoothstep(float(0.82), float(1), fract(positionWorld.y.mul(4).sub(time.mul(0.6))));
  m.colorNode = color(accent).mul(float(1.1).add(fres.mul(1.4)).add(lines.mul(0.6)));
  m.opacityNode = float(TUNING.build.view.ghostOpacity * 0.35).add(fres.mul(0.55)).add(lines.mul(0.18)).min(0.9);
  m.name = 'art:geist';
  return m;
}

/** Materialsatz der Bauwerke: alles Feste im Atlas, Effekte (Glas, Dampf, Kuppel, Geister) wie bisher */
let mats: ReturnType<typeof buildingMaterials> | null = null;
export function artBuildingMats() {
  if (mats) return mats;
  const a = atlasMaterial() as unknown as THREE.MeshStandardMaterial;
  mats = { ...buildingMaterials(), matte: a, metal: a, canvas: a };
  mats.ghostCrystal = ghostMaterial(ACCENT.crystal) as unknown as THREE.MeshBasicMaterial;
  mats.ghostGlut = ghostMaterial(ACCENT.glut) as unknown as THREE.MeshBasicMaterial;
  mats.ghostEdge.opacity = 0.35;
  return mats;
}

// =====================================================================================================================
// Gerüst: geschälte Stangen mit Taubunden, Bohlenböden, Leiter, Rolle mit Eimer – je Typ passend zum Collider
// =====================================================================================================================
const scaffoldCache = new Map<BuildingType, THREE.BufferGeometry>();
export function artScaffoldGeo(type: BuildingType): THREE.BufferGeometry {
  let g = scaffoldCache.get(type);
  if (g) return g;
  const col = TUNING.build.buildings[type].collider;
  const r = col.radius + 0.32, h = Math.max(2.4, col.height * 0.9);
  const k = new Kit(260);
  const c: [number, number][] = [];
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2; c.push([Math.cos(a) * r, Math.sin(a) * r]); }
  for (const [x, z] of c) rodBetween(k, [x, 0, z], [x * 0.97, h, z * 0.97], 0.055, 'wood', { tint: T.light }, 6);
  for (let y = 1.0, lvl = 0; y < h; y += 1.2, lvl++) {
    for (let i = 0; i < 4; i++) {
      const a = c[i], b = c[(i + 1) % 4];
      rodBetween(k, [a[0], y, a[1]], [b[0], y + 0.04, b[1]], 0.035, 'wood', { tint: T.mid }, 5);
      k.add(band(0.06, 0.1, 0.02, 5), 'rope', { pos: [a[0], y, a[1]], occlude: false });
    }
    if (lvl % 2 === 0) for (let p = 0; p < 3; p++) k.add(new THREE.BoxGeometry(0.26, 0.04, r * 1.25), 'wood', { pos: [c[0][0] - 0.2 - p * 0.28, y + 0.06, 0], tint: p % 2 ? T.mid : T.light });
  }
  rodBetween(k, [c[0][0], 0.2, c[0][1]], [c[1][0], h * 0.6, c[1][1]], 0.03, 'wood', { tint: T.dark }, 5);
  rodBetween(k, [c[2][0], 0.2, c[2][1]], [c[3][0], h * 0.6, c[3][1]], 0.03, 'wood', { tint: T.dark }, 5);
  // Leiter an der Seite 2–3
  const lx = (c[2][0] + c[3][0]) / 2 - 0.15, lz = (c[2][1] + c[3][1]) / 2;
  for (const s of [-1, 1]) rodBetween(k, [lx, 0, lz + s * 0.2], [lx + 0.25, h * 0.85, lz + s * 0.2], 0.03, 'wood', { tint: T.mid }, 4);
  for (let y = 0.3; y < h * 0.85; y += 0.32) { const t = y / (h * 0.85); k.add(new THREE.BoxGeometry(0.035, 0.035, 0.4), 'wood', { pos: [lx + 0.25 * t, y, lz], tint: T.light, occlude: false }); }
  // Rolle mit Eimer
  const [ex, ez] = c[3];
  k.add(band(0.09, 0.05, 0.03, 8), 'iron', { pos: [ex * 1.04, h, ez * 1.04], rot: [Math.PI / 2, 0, 0] });
  rodBetween(k, [ex * 1.04, h - 0.05, ez * 1.04], [ex * 1.04, h * 0.45, ez * 1.04], 0.013, 'rope', { occlude: false }, 3);
  k.add(lathe([[0, -0.12], [0.11, -0.12], [0.15, 0.12], [0.13, 0.12], [0.1, -0.09], [0, -0.09]], 8), 'wood', { pos: [ex * 1.04, h * 0.45 - 0.14, ez * 1.04], tint: T.dark });
  g = atl(k);
  scaffoldCache.set(type, g);
  ART_STATS[`gerüst ${type}`] = tris(g);
  return g;
}

// =====================================================================================================================
// Bauplatz „Fundament“: eigene Form, weil ein geböschter Mauersockel mit behauener Deckplatte und Fußsteinen, die dem Gelände
// folgen, den Bauplatz sichtbar im Hang verankert (kein schwebender Teller, kein eingesunkener Rand).
// =====================================================================================================================
export function artSocketGeometry(x: number, z: number, bottomY: number, rotY: number, heightAt: (x: number, z: number) => number, power: boolean) {
  const B = TUNING.build;
  const r = B.socketRadius, h = B.socketHeight;
  // tiefster Geländepunkt rund um den Platz (lokal, relativ zur Unterkante)
  const ground = (a: number, rr: number) => heightAt(x + Math.cos(a) * rr, z + Math.sin(a) * rr) - bottomY;
  // Runde 13: Geometrie-Cache – Schlüssel aus Lage, Spielwerten, Stufe und Geländeproben rund um den Platz
  const probe: number[] = [];
  for (const rr of [r + 0.3, r + 0.6, r + 1.15, r + 2.5]) for (let i = 0; i < 24; i++) probe.push(ground((i / 24) * Math.PI * 2, rr));
  const geo = cachedGeo(geoKey('socket', x, z, bottomY, rotY, power, r, h, ART_RUNTIME.touch, ...probe), () => socketBuild(x, z, rotY, power, r, h, ground));
  ART_STATS['bauplatz'] = tris(geo);
  for (const rr of [r + 0.1, r + 1, r + 2.5]) {
    let lo = 9, hi = -9;
    for (let i = 0; i < 24; i++) { const gy = ground((i / 24) * Math.PI * 2, rr); lo = Math.min(lo, gy); hi = Math.max(hi, gy); }
    ART_STATS[`bauplatz ${x.toFixed(0)},${z.toFixed(0)} r${rr.toFixed(1)} (cm)`] = Math.round(lo * 100) * 1000 + Math.round(hi * 100);
  }
  return geo;
}

function socketBuild(x: number, z: number, rotY: number, power: boolean, r: number, h: number, ground: (a: number, rr: number) => number) {
  const k = new Kit(270 + Math.round(x * 7 + z * 13));
  let low = 0;
  for (let i = 0; i < 16; i++) low = Math.min(low, ground((i / 16) * Math.PI * 2, r + 0.4));
  const depth = Math.max(0.9, -low + 0.7);
  // Deckplatte: sechs behauene Segmente mit Fase, Messing in den Fugen
  for (let i = 0; i < 6; i++) {
    const a0 = (i / 6) * Math.PI * 2 + 0.025, len = (Math.PI * 2) / 6 - 0.05;
    const dh = ((i * 37) % 5) * 0.012;
    k.add(lathe([[0.2, 0], [r - 0.02, 0], [r + 0.02, h * 0.5], [r - 0.03, h + dh], [0.2, h + dh]], 4, a0, len), 'stone', { uv: 'box', tint: i % 2 ? '#f6eee2' : '#e6dccc', vary: 0.05 });
    const af = a0 - 0.025;
    k.add(chamferBox(r * 0.8, 0.035, 0.06, 0.01), 'brass', { pos: [Math.sin(af) * r * 0.55, h + 0.01, Math.cos(af) * r * 0.55], rot: [0, af - Math.PI / 2, 0], occlude: false });
  }
  k.add(bevelCyl(r - 0.06, 0.1, 0.01, 24), 'stone', { pos: [0, h * 0.55, 0], tint: '#8a7e72', occlude: false });
  k.add(lathe([[0, h - 0.01], [0.24, h - 0.01], [0.26, h + 0.03], [0, h + 0.04]], 12), 'brass', {});
  k.add(band(r + 0.0, 0.07, 0.03, 32), 'brass', { pos: [0, h - 0.04, 0], uv: 'cyl', occlude: false });
  if (power) for (const dz of [-0.45, 0, 0.45]) k.add(chamferBox(r * 1.2, 0.04, 0.09, 0.012), 'brass', { pos: [-r * 0.5, h + 0.015, dz], m: new THREE.Matrix4().makeRotationY(rotY), occlude: false });
  // geböschte Mauer nach unten (Mauerwerk aus der Textur), so tief wie der Hang verlangt
  k.add(lathe([[0.5, -depth], [r + 0.12 + depth * 0.12, -depth], [r + 0.04, -0.06], [r + 0.02, 0.0]], 24), 'stone', { uv: 'cyl', tint: '#d8ccbc' });
  // Fußsteine dort, wo das Gelände unter die Deckplatte fällt
  const nStones = ART_RUNTIME.touch ? 10 : 14;
  for (let i = 0; i < nStones; i++) {
    const a = (i / nStones) * Math.PI * 2 + k.rnd() * 0.2;
    const rr = r + 0.18 + k.rnd() * 0.12;
    const gy = ground(a, rr);
    if (gy > -0.15) continue;
    const s = 0.3 + Math.min(0.35, -gy * 0.25) + k.rnd() * 0.12;
    const lx = Math.cos(a) * rr, lz = Math.sin(a) * rr;
    // Geometrie liegt weltachsig (die Sockelgruppe wird im neuen Stil nicht gedreht)
    fieldstone(k, lx, gy + s * 0.32, lz, s * 1.3, s * 0.8, s, -a);
    if (gy < -0.7 && i % 2 === 0) fieldstone(k, lx * 0.97, gy + s * 0.95, lz * 0.97, s, s * 0.6, s * 0.8, -a + 0.4, 'stoneRough', '#f6eee2');
  }
  // Stützsteine: wo das Gelände hinter dem ebenen Platz ansteigt, fassen halb eingegrabene Steine die Böschung (Terrassenkante)
  const nRet = ART_RUNTIME.touch ? 8 : 12;
  for (let i = 0; i < nRet; i++) {
    const a = (i / nRet) * Math.PI * 2 + k.rnd() * 0.25;
    const rr = r + 1.0 + k.rnd() * 0.3;
    const gy = ground(a, rr);
    if (gy < h + 0.12) continue;
    const s = 0.32 + Math.min(0.3, (gy - h) * 0.5) + k.rnd() * 0.1;
    fieldstone(k, Math.cos(a) * rr, gy - s * 0.15, Math.sin(a) * rr, s * 1.4, s * 0.75, s * 0.9, -a + Math.PI / 2, 'stoneRough', '#e8e0d4');
  }
  return atl(k, null);
}
