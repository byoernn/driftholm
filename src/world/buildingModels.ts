import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import type { BuildingType, Variant } from '../systems/types';
import { hangarModel } from './hangarModel';

/**
 * Prozedurale Gebäude in eigener Formsprache „Werkstatt der Inselbewohner“ (Spezifikation 8.1):
 * Holz trägt, Segeltuch fängt, Messing verbindet, Stein gründet. Alle Teile werden je Typ/Variante
 * einmal zu wenigen Geometrien mit Vertex-Farben zusammengeführt und von allen Instanzen geteilt.
 */

export const COLORS = {
  wood: '#7b5434', woodDark: '#5a3a24', woodLight: '#9a6d44',
  brass: '#c9a24a', brassDark: '#9c7a32', copper: '#b06a3c',
  stone: '#a8988a', stoneDark: '#8a7a6c', stoneLight: '#bfb1a2',
  canvas: '#efe4cc', patch: '#8a4a32', rope: '#cdb88a',
  crystal: '#7fc3f0', glut: '#ff8a3c', ink: '#3a3026',
} as const;

/** Akzentfarbe je Variante (Fassungen, Nähte). */
export const variantColor = (v: Variant) => (v === 'glut' ? COLORS.glut : COLORS.crystal);

// ---------- Geometrie-Baukasten ----------

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const tmpS = new THREE.Vector3();
const tmpP = new THREE.Vector3();
const tmpC = new THREE.Color();

export class PartList {
  private parts: THREE.BufferGeometry[] = [];

  /** Fügt eine (danach nicht mehr verwendete) Geometrie mit Farbe und Transformation hinzu. */
  add(geo: THREE.BufferGeometry, color: string, pos: [number, number, number] = [0, 0, 0], rot: [number, number, number] = [0, 0, 0], scale: [number, number, number] = [1, 1, 1]) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    tmpE.set(rot[0], rot[1], rot[2]);
    tmpQ.setFromEuler(tmpE);
    tmpM.compose(tmpP.set(...pos), tmpQ, tmpS.set(...scale));
    g.applyMatrix4(tmpM);
    tmpC.set(color);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = tmpC.r; col[i * 3 + 1] = tmpC.g; col[i * 3 + 2] = tmpC.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.deleteAttribute('uv');
    this.parts.push(g);
    return this;
  }

  /** Fügt die Geometrie eines bestehenden Meshes (Kopie) in dessen Weltlage hinzu. */
  addMesh(mesh: THREE.Mesh, color: string) {
    const g = mesh.geometry.clone();
    g.applyMatrix4(mesh.matrixWorld);
    return this.add(g, color);
  }

  /** Stange zwischen zwei Punkten. */
  rod(a: [number, number, number], b: [number, number, number], r: number, color: string, sides = 6) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const len = Math.hypot(dx, dy, dz);
    const g = new THREE.CylinderGeometry(r, r, len, sides);
    g.translate(0, len / 2, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / len, dy / len, dz / len));
    g.applyQuaternion(q);
    g.translate(a[0], a[1], a[2]);
    return this.add(g, color);
  }

  get empty() { return this.parts.length === 0; }

  /** Alle Teile zu einer Geometrie zusammenführen (nicht indiziert, Flat Shading über das Material). */
  merge(): THREE.BufferGeometry {
    let count = 0;
    for (const p of this.parts) count += p.attributes.position.count;
    const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
    let o = 0;
    for (const p of this.parts) {
      pos.set(p.attributes.position.array as Float32Array, o * 3);
      col.set(p.attributes.color.array as Float32Array, o * 3);
      o += p.attributes.position.count;
      p.dispose();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    this.parts = [];
    return g;
  }
}

// ---------- geteilte Materialien ----------

let mats: ReturnType<typeof createMaterials> | null = null;
function createMaterials() {
  return {
    matte: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.88, metalness: 0 }),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.42, metalness: 0.55 }),
    glowCrystal: new THREE.MeshStandardMaterial({ color: COLORS.crystal, emissive: '#3f8fd0', emissiveIntensity: 0.9, flatShading: true, roughness: 0.3 }),
    glowGlut: new THREE.MeshStandardMaterial({ color: COLORS.glut, emissive: '#ff5a1c', emissiveIntensity: 1.1, flatShading: true, roughness: 0.5 }),
    porthole: new THREE.MeshBasicMaterial({ color: '#ffc46a' }),
    canvas: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, side: THREE.DoubleSide }),
    steam: new THREE.MeshBasicMaterial({ color: '#f6efe6', transparent: true, opacity: 0.55, depthWrite: false }),
    dome: new THREE.MeshBasicMaterial({ color: '#fff3dc', transparent: true, opacity: TUNING.build.buildings.pylon.domeOpacity, side: THREE.DoubleSide, depthWrite: false, fog: false }),
    domeSeam: new THREE.LineBasicMaterial({ color: '#ffe7b8', transparent: true, opacity: 0.45, depthWrite: false }),
    ghostCrystal: new THREE.MeshBasicMaterial({ color: COLORS.crystal, transparent: true, opacity: TUNING.build.view.ghostOpacity, depthWrite: false }),
    ghostGlut: new THREE.MeshBasicMaterial({ color: COLORS.glut, transparent: true, opacity: TUNING.build.view.ghostOpacity, depthWrite: false }),
    ghostEdge: new THREE.LineBasicMaterial({ color: '#2d2a33', transparent: true, opacity: 0.7, depthWrite: false }),
  };
}
export function buildingMaterials() { return (mats ??= createMaterials()); }

// ---------- Modelle ----------

/** Teile eines Gebäudemodells; `stages[k]` erscheint bei (k+1)/4 Baufortschritt. */
export interface ModelGeo {
  /** je Stufe: matte + metallische Teile */
  stages: { matte: THREE.BufferGeometry | null; metal: THREE.BufferGeometry | null }[];
  /** animierte Teile (lokale Geometrie, Ursprung = Drehpunkt) */
  rotor?: THREE.BufferGeometry;
  rotorCanvas?: THREE.BufferGeometry;
  head?: { matte: THREE.BufferGeometry; metal: THREE.BufferGeometry };
  banner?: THREE.BufferGeometry[];
  flywheel?: THREE.BufferGeometry;
  crystal?: THREE.BufferGeometry;
  /** Höhen der Drehpunkte */
  headY?: number;
  flywheelY?: number;
  crystalY?: number;
  porthole?: { geo: THREE.BufferGeometry; pos: [number, number, number]; rotY: number };
  steamFrom?: [number, number, number];
  /** M4: zweiter, kleinerer Flügelkranz (Windrad, Kniff) bzw. Druckkessel (Generator, Kniff) */
  rotor2?: THREE.BufferGeometry;
  boiler?: { matte: THREE.BufferGeometry; metal: THREE.BufferGeometry };
  /** M4 Truhenhaus: Lage der 8 Fächer-Glimmer im Gitterfenster */
  glimmers?: [number, number, number][];
  /** M4 Hagelturm: Mündung relativ zum Kopf (Funkenquelle) */
  muzzle?: [number, number, number];
  /** M7 Blitzfänger: Glaskugel (Mitte bei orbY) und Spitzen der Kupferzinken (Funkenquellen, relativ zum Sockel) */
  orb?: THREE.BufferGeometry;
  orbY?: number;
  tips?: [number, number, number][];
  /**
   * M9 Steigschlot: Messingklappe (lokal, Drehpunkt = Scharnier, Drehung um x: 0 = zu, −flapOpenDeg = offen), Scharnierhöhe/-lage,
   * Glutfenster (leuchtet nach Erzeugung) und Mündung (Mitte der Kehle; Funken, Wabern)
   */
  flap?: { matte: THREE.BufferGeometry | null; metal: THREE.BufferGeometry };
  flapAt?: [number, number, number];
  glowWindow?: { geo: THREE.BufferGeometry; pos: [number, number, number]; rotY: number };
  mouth?: [number, number, number];
  /** alles zusammen (Geister-Vorschau + Kanten) */
  ghost: THREE.BufferGeometry;
  ghostEdges: THREE.BufferGeometry;
}

const cache = new Map<string, ModelGeo>();

export function modelGeo(type: Exclude<BuildingType, 'turret'>, variant: Variant): ModelGeo {
  const k = `${type}:${variant}`;
  let m = cache.get(k);
  if (!m) {
    m = type === 'windmill' ? windmill(variant) : type === 'generator' ? generator(variant) : type === 'vault' ? vault(variant) : type === 'hailTower' ? hailTower(variant) : type === 'lightningRod' ? lightningRod(variant) : type === 'vent' ? vent(variant) : type === 'hangar' ? hangarModel(variant) : pylon(variant);
    cache.set(k, m);
  }
  return m;
}

export function finishGhost(lists: PartList[]): { ghost: THREE.BufferGeometry; ghostEdges: THREE.BufferGeometry } {
  // eigene Kopien zusammenführen (die Stufen-Geometrien bleiben unberührt)
  const all = new PartList();
  for (const l of lists) if (!l.empty) all.add(l.merge(), '#ffffff');
  const ghost = all.merge();
  const ghostEdges = new THREE.EdgesGeometry(ghost, 35);
  return { ghost, ghostEdges };
}

export function stage(matte: PartList, metal: PartList) {
  return { matte: matte.empty ? null : matte.merge(), metal: metal.empty ? null : metal.merge() };
}

/** Ghost-Kopien vorab anlegen (PartList.merge leert die Liste). */
export function cloneParts(src: THREE.BufferGeometry | null, into: PartList) {
  if (src) into.add(src.clone(), '#ffffff');
}

function windmill(v: Variant): ModelGeo {
  const C = COLORS, acc = variantColor(v);
  const H = TUNING.build.buildings.windmill.collider.height;
  const headY = H - 0.9;
  // Stufe 0: dreibeiniger Holzbock
  const s0m = new PartList(), s0x = new PartList();
  const legs: [number, number][] = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.3;
    legs.push([Math.cos(a), Math.sin(a)]);
    s0m.rod([Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95], [Math.cos(a) * 0.18, headY - 0.25, Math.sin(a) * 0.18], 0.09, C.wood);
    s0m.add(new THREE.BoxGeometry(0.32, 0.18, 0.32), C.stoneDark, [Math.cos(a) * 0.95, 0.09, Math.sin(a) * 0.95]);
  }
  // Stufe 1: Querlatten, Seilverspannung, Plattform
  const s1m = new PartList(), s1x = new PartList();
  for (const y of [1.4, 2.9]) {
    const t = y / (headY - 0.25);
    const r = 0.95 + (0.18 - 0.95) * t;
    for (let i = 0; i < 3; i++) {
      const a = legs[i], b = legs[(i + 1) % 3];
      s1m.rod([a[0] * r, y, a[1] * r], [b[0] * r, y + 0.15, b[1] * r], 0.05, C.woodLight, 5);
    }
  }
  for (let i = 0; i < 3; i++) {
    const a = legs[i];
    s1m.rod([a[0] * 1.6, 0.05, a[1] * 1.45], [a[0] * 0.3, headY - 0.9, a[1] * 0.3], 0.018, C.rope, 4);
    s1x.add(new THREE.CylinderGeometry(0.06, 0.06, 0.12, 6), C.brassDark, [a[0] * 1.55, 0.06, a[1] * 1.4]);
  }
  s1m.add(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 8), C.woodDark, [0, headY - 0.3, 0]);
  // Stufe 2: Kopf (eigener Knoten, dreht sich zum Wind) – Gehäuse, Messingnabe, Fahnenstange
  const hm = new PartList(), hx = new PartList();
  hm.add(new THREE.BoxGeometry(0.55, 0.5, 1.0), C.woodDark, [0, 0, 0.1]);
  hm.add(new THREE.ConeGeometry(0.4, 0.35, 4), C.patch, [0, 0.38, 0.1], [0, Math.PI / 4, 0]);
  hm.rod([0, 0, 0.5], [0, 0.05, 1.7], 0.035, C.woodLight, 5);
  hx.add(new THREE.CylinderGeometry(0.16, 0.2, 0.32, 8), C.brass, [0, 0, -0.52], [Math.PI / 2, 0, 0]);
  hx.add(new THREE.TorusGeometry(0.2, 0.04, 5, 10), acc, [0, 0, -0.6]);
  // Stufe 3: Rotor mit fünf Segeltuch-Flügeln auf Holzspieren (dreht um die Z-Achse des Kopfes)
  const rot = new PartList(), sails = new PartList();
  rot.add(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 10), C.brass, [0, 0, 0], [Math.PI / 2, 0, 0]);
  rot.add(new THREE.SphereGeometry(0.12, 8, 6), acc, [0, 0, -0.1]);
  const R = 2.35;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const cx = Math.cos(a), cy = Math.sin(a);
    rot.rod([cx * 0.15, cy * 0.15, 0], [cx * R, cy * R, 0], 0.035, C.wood, 5);
    // Segel neben der Spiere, leicht angestellt
    const mid = (R + 0.45) / 2;
    const px = -Math.sin(a) * 0.22, py = Math.cos(a) * 0.22;
    sails.add(new THREE.PlaneGeometry(R - 0.5, 0.42), C.canvas, [cx * mid + px, cy * mid + py, 0.02], [0, 0.18, a]);
    // Flickstreifen (rotbraun) bzw. Glut-Naht
    sails.add(new THREE.PlaneGeometry(0.16, 0.42), C.patch, [cx * (mid + 0.5) + px, cy * (mid + 0.5) + py, 0.03], [0, 0.18, a]);
    if (v === 'glut') sails.add(new THREE.PlaneGeometry(R - 0.6, 0.03), C.glut, [cx * mid + px * 1.9, cy * mid + py * 1.9, 0.035], [0, 0.18, a]);
  }
  // M4 Kniff „Zweiter Flügelkranz“: kleinerer Kranz aus fünf Segeltuchflügeln (dreht gegenläufig, vor dem ersten)
  const r2 = new PartList();
  r2.add(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 8), C.brassDark, [0, 0, 0], [Math.PI / 2, 0, 0]);
  const R2 = 1.45;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + Math.PI / 5;
    const cx = Math.cos(a), cy = Math.sin(a);
    r2.rod([cx * 0.1, cy * 0.1, 0], [cx * R2, cy * R2, 0], 0.025, C.woodLight, 5);
    const mid = (R2 + 0.3) / 2;
    const px = -Math.sin(a) * 0.15, py = Math.cos(a) * 0.15;
    r2.add(new THREE.PlaneGeometry(R2 - 0.35, 0.28), C.canvas, [cx * mid + px, cy * mid + py, 0.02], [0, -0.2, a]);
    r2.add(new THREE.PlaneGeometry(0.1, 0.28), acc, [cx * (mid + 0.35) + px, cy * (mid + 0.35) + py, 0.03], [0, -0.2, a]);
  }
  const rotor2 = r2.merge();
  // Stoff-Windfahne: drei Segmente, die einzeln flattern
  const banner: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const b = new PartList();
    b.add(new THREE.PlaneGeometry(0.42, 0.34 - i * 0.07), i === 1 ? C.patch : C.canvas, [0, 0, 0.21], [0, Math.PI / 2, 0]);
    banner.push(b.merge());
  }

  // Geister-Vorschau (alles zusammen, Rotor/Kopf an ihre Plätze)
  const s0 = stage(s0m, s0x), s1 = stage(s1m, s1x);
  const head = { matte: hm.merge(), metal: hx.merge() };
  const rotor = rot.merge(), rotorCanvas = sails.merge();
  const g = new PartList();
  for (const st of [s0, s1]) { cloneParts(st.matte, g); cloneParts(st.metal, g); }
  const gh = new PartList();
  gh.add(head.matte.clone(), '#fff'); gh.add(head.metal.clone(), '#fff');
  gh.add(rotor.clone(), '#fff', [0, 0, -0.7]); gh.add(rotorCanvas.clone(), '#fff', [0, 0, -0.7]);
  g.add(gh.merge(), '#fff', [0, headY, 0]);
  return {
    stages: [s0, s1, { matte: null, metal: null }, { matte: null, metal: null }],
    head, rotor, rotorCanvas, banner, headY, rotor2,
    ...finishGhost([g]),
  };
}

function generator(v: Variant): ModelGeo {
  const C = COLORS, acc = variantColor(v);
  const s0m = new PartList(), s0x = new PartList();
  // gedrungene Steintrommel aus Lagen
  s0m.add(new THREE.CylinderGeometry(1.15, 1.25, 0.7, 9), C.stone, [0, 0.35, 0]);
  s0m.add(new THREE.CylinderGeometry(1.08, 1.15, 0.6, 9), C.stoneLight, [0, 1.0, 0], [0, 0.35, 0]);
  const s1m = new PartList(), s1x = new PartList();
  s1m.add(new THREE.CylinderGeometry(1.0, 1.08, 0.35, 9), C.stoneDark, [0, 1.47, 0]);
  for (const y of [0.7, 1.3]) s1m.add(new THREE.TorusGeometry(1.13, 0.05, 4, 18), C.woodDark, [0, y, 0], [Math.PI / 2, 0, 0]);
  // Bullauge mit Messingrand, Kupferrohr
  s1x.add(new THREE.TorusGeometry(0.26, 0.06, 6, 12), C.brass, [0, 0.9, 1.15]);
  s1x.rod([0.75, 1.3, -0.75], [0.75, 2.6, -0.75], 0.08, C.copper, 7);
  s1x.add(new THREE.TorusGeometry(0.1, 0.03, 5, 8), acc, [0.75, 2.6, -0.75], [Math.PI / 2, 0, 0]);
  // Stufe 2: Lagerböcke für das Schwungrad
  const s2m = new PartList(), s2x = new PartList();
  for (const x of [-0.75, 0.75]) {
    s2m.rod([x, 1.65, -0.15], [x * 0.25, 2.25, 0], 0.07, C.wood, 5);
    s2m.rod([x, 1.65, 0.15], [x * 0.25, 2.25, 0], 0.07, C.wood, 5);
  }
  s2x.add(new THREE.CylinderGeometry(0.07, 0.07, 0.9, 6), C.brassDark, [0, 2.25, 0], [0, 0, Math.PI / 2]);
  // Stufe 3: offenes Messing-Schwungrad (dreht um x)
  const fw = new PartList();
  fw.add(new THREE.TorusGeometry(0.62, 0.07, 6, 18), C.brass, [0, 0, 0], [0, Math.PI / 2, 0]);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    fw.rod([0, 0, 0], [0, Math.sin(a) * 0.6, Math.cos(a) * 0.6], 0.03, C.brassDark, 4);
  }
  fw.add(new THREE.CylinderGeometry(0.11, 0.11, 0.22, 8), acc, [0, 0, 0], [0, 0, Math.PI / 2]);
  // M4 Kniff „Druckkessel“: kupferner Kessel mit Manometer neben der Trommel
  const bm = new PartList(), bx = new PartList();
  bm.add(new THREE.BoxGeometry(0.5, 0.25, 0.5), C.stoneDark, [-1.45, 0.12, 0.35]);
  bx.add(new THREE.CylinderGeometry(0.36, 0.36, 0.95, 10), C.copper, [-1.45, 0.72, 0.35]);
  bx.add(new THREE.SphereGeometry(0.36, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), C.copper, [-1.45, 1.2, 0.35]);
  for (const y of [0.42, 1.0]) bx.add(new THREE.TorusGeometry(0.37, 0.03, 4, 12), C.brassDark, [-1.45, y, 0.35], [Math.PI / 2, 0, 0]);
  bx.add(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 10), C.brass, [-1.45, 0.85, 0.72], [Math.PI / 2, 0, 0]);
  bm.add(new THREE.CircleGeometry(0.09, 10), C.canvas, [-1.45, 0.85, 0.75]);
  bx.rod([-1.45, 1.45, 0.35], [-1.0, 1.45, 0.0], 0.05, C.copper, 6);
  const boiler = { matte: bm.merge(), metal: bx.merge() };
  const s0 = stage(s0m, s0x), s1 = stage(s1m, s1x), s2 = stage(s2m, s2x);
  const flywheel = fw.merge();
  const porthole = new THREE.CircleGeometry(0.22, 12);
  const g = new PartList();
  for (const st of [s0, s1, s2]) { cloneParts(st.matte, g); cloneParts(st.metal, g); }
  g.add(flywheel.clone(), '#fff', [0, 2.25, 0]);
  return {
    stages: [s0, s1, s2, { matte: null, metal: null }],
    flywheel, flywheelY: 2.25,
    porthole: { geo: porthole, pos: [0, 0.9, 1.16], rotY: 0 },
    steamFrom: [0.75, 2.7, -0.75], boiler,
    ...finishGhost([g]),
  };
}

function pylon(v: Variant): ModelGeo {
  const C = COLORS, acc = variantColor(v);
  const hoopY = TUNING.build.buildings.pylon.collider.height - 0.6;
  const s0m = new PartList(), s0x = new PartList();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    s0m.rod([Math.cos(a) * 0.8, 0, Math.sin(a) * 0.8], [Math.cos(a + 0.5) * 0.45, hoopY + 0.15, Math.sin(a + 0.5) * 0.45], 0.08, C.wood);
    s0m.add(new THREE.DodecahedronGeometry(0.22, 0), C.stoneDark, [Math.cos(a) * 0.85, 0.1, Math.sin(a) * 0.85]);
  }
  const s1m = new PartList(), s1x = new PartList();
  // Tau-Bindungen
  for (const y of [1.2, 2.4]) {
    const t = y / (hoopY + 0.15);
    s1m.add(new THREE.TorusGeometry(0.8 + (0.45 - 0.8) * t + 0.02, 0.04, 4, 14), C.rope, [0, y, 0], [Math.PI / 2, 0, t * 0.5]);
  }
  s1x.add(new THREE.CylinderGeometry(0.25, 0.32, 0.2, 8), C.brassDark, [0, 0.1, 0]);
  const s2m = new PartList(), s2x = new PartList();
  s2x.add(new THREE.TorusGeometry(0.58, 0.06, 6, 20), C.brass, [0, hoopY, 0], [Math.PI / 2, 0, 0]);
  s2x.add(new THREE.TorusGeometry(0.5, 0.025, 4, 20), acc, [0, hoopY + 0.03, 0], [Math.PI / 2, 0, 0]);
  const crystal = new THREE.OctahedronGeometry(0.3, 0);
  crystal.scale(1, 1.5, 1);
  const s0 = stage(s0m, s0x), s1 = stage(s1m, s1x), s2 = stage(s2m, s2x);
  const g = new PartList();
  for (const st of [s0, s1, s2]) { cloneParts(st.matte, g); cloneParts(st.metal, g); }
  g.add(crystal.clone(), '#fff', [0, hoopY, 0]);
  return {
    stages: [s0, s1, s2, { matte: null, metal: null }],
    crystal, crystalY: hoopY,
    ...finishGhost([g]),
  };
}

/**
 * M4 Truhenhaus: Bohlenhaus mit Satteldach aus Segeltuch, vorn eine große beschlagene Truhe mit Messingschloss, seitlich ein
 * Flaschenzug mit Korb; Gitterfenster mit 8 Fächer-Glimmern (vom Spiel ein-/ausgeblendet).
 */
function vault(v: Variant): ModelGeo {
  const C = COLORS, acc = variantColor(v);
  // Stufe 0: Bohlenboden und Eckpfosten
  const s0m = new PartList(), s0x = new PartList();
  s0m.add(new THREE.BoxGeometry(2.3, 0.2, 1.9), C.woodDark, [0, 0.1, 0]);
  for (const [x, z] of [[-1.05, -0.85], [1.05, -0.85], [-1.05, 0.85], [1.05, 0.85]] as const) s0m.add(new THREE.BoxGeometry(0.18, 1.8, 0.18), C.wood, [x, 1.0, z]);
  // Stufe 1: Bohlenwände (versetzte Bretter), Gitterfenster
  const s1m = new PartList(), s1x = new PartList();
  for (let i = 0; i < 6; i++) {
    const y = 0.35 + i * 0.27;
    const col = i % 2 ? C.woodLight : C.wood;
    s1m.add(new THREE.BoxGeometry(2.05, 0.25, 0.06), col, [0.02 * (i % 2), y, 0.86]);
    if (i < 1 || i > 3) s1m.add(new THREE.BoxGeometry(2.05, 0.25, 0.06), col, [0, y, -0.86]);
    s1m.add(new THREE.BoxGeometry(0.06, 0.25, 1.65), col, [-1.02, y, 0]);
    s1m.add(new THREE.BoxGeometry(0.06, 0.25, 1.65), col, [1.02, y, 0]);
  }
  // Gitterfenster hinten (Glimmer dahinter)
  for (let i = 0; i < 5; i++) s1x.add(new THREE.BoxGeometry(0.04, 0.62, 0.04), C.brassDark, [-0.6 + i * 0.3, 1.05, -0.9]);
  for (const y of [0.78, 1.32]) s1x.add(new THREE.BoxGeometry(1.25, 0.04, 0.04), C.brassDark, [0, y, -0.9]);
  // Stufe 2: Satteldach aus Segeltuch mit Firstbalken
  const s2m = new PartList(), s2x = new PartList();
  s2m.add(new THREE.BoxGeometry(0.12, 0.12, 2.3), C.woodDark, [0, 2.6, 0], [0, 0, 0]);
  s2m.add(new THREE.BoxGeometry(1.45, 0.04, 2.35), C.canvas, [-0.58, 2.27, 0], [0, 0, 0.62]);
  s2m.add(new THREE.BoxGeometry(1.45, 0.04, 2.35), C.canvas, [0.58, 2.27, 0], [0, 0, -0.62]);
  s2m.add(new THREE.BoxGeometry(0.2, 0.05, 2.36), C.patch, [-0.35, 2.43, 0], [0, 0, 0.62]);
  // Stufe 3: Truhe vorn, Flaschenzug mit Korb seitlich
  const s3m = new PartList(), s3x = new PartList();
  s3m.add(new THREE.BoxGeometry(1.1, 0.55, 0.6), C.wood, [0, 0.48, 1.25]);
  s3m.add(new THREE.CylinderGeometry(0.3, 0.3, 1.1, 8, 1, false, 0, Math.PI), C.woodLight, [0, 0.75, 1.25], [0, 0, Math.PI / 2]);
  for (const x of [-0.42, 0.42]) s3x.add(new THREE.BoxGeometry(0.06, 0.6, 0.64), C.brassDark, [x, 0.55, 1.25]);
  s3x.add(new THREE.BoxGeometry(0.16, 0.2, 0.06), C.brass, [0, 0.66, 1.57]);
  s3x.add(new THREE.TorusGeometry(0.05, 0.015, 4, 8), acc, [0, 0.58, 1.6]);
  s3m.rod([1.15, 0.2, 0.6], [1.6, 2.4, 0.6], 0.05, C.wood, 5);
  s3m.rod([1.6, 2.4, 0.6], [1.6, 1.0, 0.6], 0.015, C.rope, 3);
  s3x.add(new THREE.TorusGeometry(0.12, 0.03, 5, 10), C.brassDark, [1.6, 2.4, 0.6]);
  s3m.add(new THREE.CylinderGeometry(0.22, 0.16, 0.3, 8), C.rope, [1.6, 0.85, 0.6]);
  const st = [stage(s0m, s0x), stage(s1m, s1x), stage(s2m, s2x), stage(s3m, s3x)];
  const g = new PartList();
  for (const x of st) { cloneParts(x.matte, g); cloneParts(x.metal, g); }
  const glimmers: [number, number, number][] = [];
  for (let i = 0; i < 8; i++) glimmers.push([-0.52 + (i % 4) * 0.35, 1.18 - Math.floor(i / 4) * 0.28, -0.8]);
  return { stages: st, glimmers, ...finishGhost([g]) };
}

/**
 * M4 Hagelturm: gedrungene Steintrommel mit Weidengeflecht-Haube, darauf ein Bündel aus fünf kurzen Messingrohren, die steil
 * nach oben zeigen (Kopf dreht sich zur Zielrichtung, lokal −z = vorn).
 */
function hailTower(v: Variant): ModelGeo {
  const C = COLORS, acc = variantColor(v);
  const headY = 2.55;
  const s0m = new PartList(), s0x = new PartList();
  s0m.add(new THREE.CylinderGeometry(1.05, 1.15, 0.8, 9), C.stone, [0, 0.4, 0]);
  s0m.add(new THREE.CylinderGeometry(0.98, 1.05, 0.7, 9), C.stoneLight, [0, 1.15, 0], [0, 0.35, 0]);
  const s1m = new PartList(), s1x = new PartList();
  // Weidengeflecht-Haube: schräge Ruten im Wechsel
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    s1m.rod([Math.cos(a) * 0.98, 1.5, Math.sin(a) * 0.98], [Math.cos(a + 0.35) * 0.72, 2.25, Math.sin(a + 0.35) * 0.72], 0.045, i % 2 ? C.woodLight : C.rope, 4);
  }
  s1m.add(new THREE.TorusGeometry(0.72, 0.06, 4, 14), C.woodDark, [0, 2.25, 0], [Math.PI / 2, 0, 0]);
  s1x.add(new THREE.TorusGeometry(1.0, 0.05, 4, 18), C.brassDark, [0, 1.5, 0], [Math.PI / 2, 0, 0]);
  const s2m = new PartList(), s2x = new PartList();
  s2x.add(new THREE.CylinderGeometry(0.42, 0.5, 0.25, 10), C.brassDark, [0, 2.4, 0]);
  // Kopf: Rohrbündel (5 kurze Messingrohre), um 25° nach vorn (−z) geneigt
  const hm = new PartList(), hx = new PartList();
  hm.add(new THREE.CylinderGeometry(0.36, 0.4, 0.3, 8), C.woodDark, [0, 0.12, 0]);
  const tilt = -0.44;
  const tubes: [number, number][] = [[0, 0], [0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]];
  for (const [x, z] of tubes) {
    hx.add(new THREE.CylinderGeometry(0.085, 0.095, 0.95, 8), C.brass, [x, 0.7, z - 0.15], [tilt, 0, 0]);
    hx.add(new THREE.TorusGeometry(0.09, 0.02, 4, 8), acc, [x, 1.14, z - 0.36], [Math.PI / 2 + tilt, 0, 0]);
  }
  hx.add(new THREE.TorusGeometry(0.34, 0.035, 4, 12), C.brassDark, [0, 0.45, -0.05], [Math.PI / 2 + tilt, 0, 0]);
  const head = { matte: hm.merge(), metal: hx.merge() };
  const st = [stage(s0m, s0x), stage(s1m, s1x), stage(s2m, s2x), { matte: null, metal: null }];
  const g = new PartList();
  for (const x of st) { cloneParts(x.matte, g); cloneParts(x.metal, g); }
  g.add(head.matte.clone(), '#fff', [0, headY, 0]); g.add(head.metal.clone(), '#fff', [0, headY, 0]);
  return { stages: st, head, headY, muzzle: [0, 1.2, -0.4], ...finishGhost([g]) };
}

/**
 * M7 Blitzfänger: Dreibein aus vernietetem Messing mit Holzstreben, schlanker Mast, oben eine Krone aus gebogenen Kupferzinken,
 * die eine Glaskugel halten (Kugel eigenes Mesh: leuchtet mit der Ladung). Glut: Glutfaden in der Kugel (Akzentfarbe).
 */
function lightningRod(v: Variant): ModelGeo {
  const C = COLORS, acc = variantColor(v);
  const H = TUNING.build.buildings.lightningRod.collider.height;
  const orbY = H - 0.75, mastTop = H - 1.5;
  // Stufe 0: Steinfüße, drei Messingbeine (Dreibein) bis zur Mastmanschette
  const s0m = new PartList(), s0x = new PartList();
  const collarY = 3.2;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.2;
    s0m.add(new THREE.DodecahedronGeometry(0.24, 0), C.stoneDark, [Math.cos(a) * 1.05, 0.1, Math.sin(a) * 1.05]);
    s0x.rod([Math.cos(a) * 1.05, 0.12, Math.sin(a) * 1.05], [Math.cos(a) * 0.14, collarY, Math.sin(a) * 0.14], 0.07, C.brassDark, 6);
    // Nieten entlang des Beins
    for (const t of [0.3, 0.6]) s0x.add(new THREE.SphereGeometry(0.06, 5, 3), C.brass, [Math.cos(a) * (1.05 - 0.91 * t), 0.12 + (collarY - 0.12) * t, Math.sin(a) * (1.05 - 0.91 * t)]);
  }
  // Stufe 1: Holzstreben (Dreieck) und Mast bis zur Mitte
  const s1m = new PartList(), s1x = new PartList();
  for (const y of [1.1, 2.2]) {
    const r = 1.05 - 0.91 * ((y - 0.12) / (collarY - 0.12));
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.2, b = ((i + 1) / 3) * Math.PI * 2 + 0.2;
      s1m.rod([Math.cos(a) * r, y, Math.sin(a) * r], [Math.cos(b) * r, y + 0.12, Math.sin(b) * r], 0.05, i % 2 ? C.woodLight : C.wood, 5);
    }
  }
  s1x.add(new THREE.CylinderGeometry(0.2, 0.24, 0.35, 8), C.brass, [0, collarY, 0]);
  s1x.add(new THREE.CylinderGeometry(0.09, 0.12, collarY, 7), C.copper, [0, collarY / 2, 0]);
  // Stufe 2: oberer Mast mit Ringen und Seilabspannung
  const s2m = new PartList(), s2x = new PartList();
  s2x.add(new THREE.CylinderGeometry(0.1, 0.12, mastTop - collarY, 7), C.copper, [0, (mastTop + collarY) / 2, 0]);
  // Stufe 3 (Lesbarkeit): Zickzack-Fahne aus Kupferblech seitlich am Mast – erkennbar an der Umrisslinie, auch von fern
  {
    const zy = 5.0, zw = 0.16, pts: [number, number][] = [[0.12, zy + 1.1], [0.95, zy + 0.75], [0.45, zy + 0.45], [1.15, zy - 0.05]];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      const len = Math.hypot(bx - ax, by - ay);
      s2x.add(new THREE.BoxGeometry(len + zw * 0.6, zw, 0.05), acc, [(ax + bx) / 2, (ay + by) / 2, 0], [0, 0, Math.atan2(by - ay, bx - ax)]);
    }
  }
  for (const y of [4.6, 6.0]) s2x.add(new THREE.TorusGeometry(0.12, 0.03, 4, 10), C.brassDark, [0, y, 0], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.2 + Math.PI / 3;
    s2m.rod([0, 5.2, 0], [Math.cos(a) * 1.15, 0.1, Math.sin(a) * 1.15], 0.012, C.rope, 3);
  }
  // Stufe 3: Krone aus 5 gebogenen Kupferzinken (je zwei Stücke), Fassungsring
  const s3m = new PartList(), s3x = new PartList();
  const tips: [number, number, number][] = [];
  s3x.add(new THREE.CylinderGeometry(0.2, 0.12, 0.25, 8), C.brass, [0, mastTop + 0.1, 0]);
  s3x.add(new THREE.TorusGeometry(0.42, 0.035, 4, 14), acc, [0, orbY - 0.2, 0], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const p0: [number, number, number] = [Math.cos(a) * 0.12, mastTop + 0.2, Math.sin(a) * 0.12];
    const p1: [number, number, number] = [Math.cos(a) * 0.55, orbY - 0.25, Math.sin(a) * 0.55];
    const p2: [number, number, number] = [Math.cos(a) * 0.38, orbY + 0.55, Math.sin(a) * 0.38];
    s3x.rod(p0, p1, 0.035, C.copper, 5);
    s3x.rod(p1, p2, 0.03, C.copper, 5);
    s3x.add(new THREE.SphereGeometry(0.05, 5, 3), C.brass, p2);
    tips.push(p2);
  }
  const orb = new THREE.IcosahedronGeometry(0.42, 1);
  const st = [stage(s0m, s0x), stage(s1m, s1x), stage(s2m, s2x), stage(s3m, s3x)];
  const g = new PartList();
  for (const x of st) { cloneParts(x.matte, g); cloneParts(x.metal, g); }
  g.add(orb.clone(), '#fff', [0, orbY, 0]);
  return { stages: st, orb, orbY, tips, ...finishGhost([g]) };
}

/**
 * M9 Steigschlot (Kap. 17): gedrungener, nach oben verjüngter Feldsteinschlot auf breitem Fundament, drei Eisenbänder, oben eine
 * schräg aufklappende Messingklappe an Scharnieren mit Gegengewicht (Stein an Kette), seitlich ein Glutfenster (Variantenfarbe),
 * Holzleiter, Ascheschütte am Fuß. Offen/zu ist an der Klappe von weitem lesbar.
 */
function vent(v: Variant): ModelGeo {
  const C = COLORS, acc = variantColor(v);
  const H = TUNING.build.buildings.vent.collider.height;
  const top = H - 0.35, rTop = 0.55, rBot = 1.05;
  // Stufe 0: breites Fundament aus Feldsteinen, Ascheschütte
  const s0m = new PartList(), s0x = new PartList();
  s0m.add(new THREE.CylinderGeometry(1.45, 1.6, 0.45, 9), C.stoneDark, [0, 0.22, 0]);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.2;
    s0m.add(new THREE.DodecahedronGeometry(0.26, 0), i % 2 ? C.stone : C.stoneDark, [Math.cos(a) * 1.5, 0.18, Math.sin(a) * 1.5]);
  }
  s0m.add(new THREE.BoxGeometry(0.6, 0.35, 0.7), C.stoneDark, [0, 0.5, 1.2], [-0.35, 0, 0]);
  s0m.add(new THREE.BoxGeometry(0.5, 0.06, 0.55), C.ink, [0, 0.6, 1.3], [-0.35, 0, 0]);
  // Stufe 1: verjüngter Schlotkörper in zwei Lagen
  const s1m = new PartList(), s1x = new PartList();
  const mid = rBot + (rTop - rBot) * 0.5;
  s1m.add(new THREE.CylinderGeometry(mid, rBot, (top - 0.45) / 2, 8), C.stone, [0, 0.45 + (top - 0.45) / 4, 0]);
  s1m.add(new THREE.CylinderGeometry(rTop, mid, (top - 0.45) / 2, 8), C.stoneLight, [0, 0.45 + (top - 0.45) * 3 / 4, 0], [0, 0.39, 0]);
  // Stufe 2: drei Eisenbänder, Kragen, Holzleiter
  const s2m = new PartList(), s2x = new PartList();
  for (const t of [0.2, 0.55, 0.9]) {
    const y = 0.45 + (top - 0.45) * t, r = rBot + (rTop - rBot) * t;
    s2x.add(new THREE.TorusGeometry(r + 0.03, 0.05, 4, 16), C.ink, [0, y, 0], [Math.PI / 2, 0, 0]);
  }
  s2x.add(new THREE.CylinderGeometry(rTop + 0.12, rTop + 0.08, 0.22, 10), C.brassDark, [0, top, 0]);
  for (const x of [-0.22, 0.22]) s2m.rod([x, 0.45, -(rBot + 0.12)], [x, top - 0.2, -(rTop + 0.12)], 0.04, C.wood, 4);
  for (let i = 1; i < 7; i++) {
    const t = i / 7, z = -((rBot + 0.12) + (rTop - rBot) * t), y = 0.45 + (top - 0.65) * t;
    s2m.add(new THREE.BoxGeometry(0.5, 0.05, 0.05), C.woodLight, [0, y, z]);
  }
  // Stufe 3: Scharnierbock und Gegengewicht (Stein an Kette) – die Klappe selbst ist ein eigenes Teil
  const s3m = new PartList(), s3x = new PartList();
  const hinge: [number, number, number] = [0, top + 0.12, rTop + 0.08];
  for (const x of [-0.45, 0.45]) s3x.add(new THREE.BoxGeometry(0.08, 0.3, 0.12), C.brassDark, [x, top + 0.05, hinge[2]]);
  s3x.add(new THREE.CylinderGeometry(0.04, 0.04, 1.0, 6), C.brass, hinge, [0, 0, Math.PI / 2]);
  s3x.rod([0.62, top + 0.1, hinge[2]], [0.62, top - 1.0, hinge[2] + 0.2], 0.018, C.ink, 3);
  s3m.add(new THREE.DodecahedronGeometry(0.2, 0), C.stoneDark, [0.62, top - 1.15, hinge[2] + 0.22]);
  // Klappe: Messingplatte (Drehpunkt am hinteren Rand, Platte nach −z über der Kehle), Rippen, Griffring in Variantenfarbe
  const fm = new PartList(), fx = new PartList();
  fx.add(new THREE.CylinderGeometry(rTop + 0.16, rTop + 0.16, 0.07, 12), C.brass, [0, 0.02, -(rTop + 0.08)]);
  for (const x of [-0.25, 0.25]) fx.add(new THREE.BoxGeometry(0.06, 0.06, (rTop + 0.16) * 1.8), C.brassDark, [x, 0.07, -(rTop + 0.08)]);
  fx.add(new THREE.TorusGeometry(0.12, 0.03, 4, 10), acc, [0, 0.08, -(rTop * 2 + 0.1)], [Math.PI / 2, 0, 0]);
  const flap = { matte: fm.empty ? null : fm.merge(), metal: fx.merge() };
  // Glutfenster seitlich (Variantenfarbe, leuchtet)
  const win = new THREE.CircleGeometry(0.2, 10);
  const wy = 0.45 + (top - 0.45) * 0.35, wr = rBot + (rTop - rBot) * 0.35;
  s1x.add(new THREE.TorusGeometry(0.24, 0.05, 5, 12), C.brass, [wr + 0.02, wy, 0], [0, Math.PI / 2, 0]);
  const st = [stage(s0m, s0x), stage(s1m, s1x), stage(s2m, s2x), stage(s3m, s3x)];
  const g = new PartList();
  for (const x of st) { cloneParts(x.matte, g); cloneParts(x.metal, g); }
  g.add(flap.metal.clone(), '#fff', hinge);
  return {
    stages: st, flap, flapAt: hinge, mouth: [0, top + 0.1, 0],
    glowWindow: { geo: win, pos: [wr + 0.04, wy, 0], rotY: Math.PI / 2 },
    ...finishGhost([g]),
  };
}

// ---------- Gerüst, Kuppel, Sockel, Symbole ----------

const scaffoldCache = new Map<BuildingType, THREE.BufferGeometry>();

/** Gerüst: Holzstangen, Querlatten, Diagonalen, Seil mit Eimer – passend zum Collider des Typs. */
export function scaffoldGeo(type: BuildingType): THREE.BufferGeometry {
  let g = scaffoldCache.get(type);
  if (g) return g;
  const C = COLORS;
  const col = TUNING.build.buildings[type].collider;
  const r = col.radius + 0.3, h = Math.max(2.4, col.height * 0.9);
  const p = new PartList();
  const corners: [number, number][] = [];
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2; corners.push([Math.cos(a) * r, Math.sin(a) * r]); }
  for (const [x, z] of corners) p.rod([x, 0, z], [x * 0.96, h, z * 0.96], 0.06, C.woodLight, 5);
  for (let y = 0.9; y < h; y += 1.15) {
    for (let i = 0; i < 4; i++) {
      const a = corners[i], b = corners[(i + 1) % 4];
      p.rod([a[0], y, a[1]], [b[0], y + 0.06, b[1]], 0.04, C.wood, 4);
    }
  }
  p.rod([corners[0][0], 0.2, corners[0][1]], [corners[1][0], h * 0.6, corners[1][1]], 0.035, C.woodDark, 4);
  p.rod([corners[2][0], 0.2, corners[2][1]], [corners[3][0], h * 0.6, corners[3][1]], 0.035, C.woodDark, 4);
  // Seil mit Eimer
  const [ex, ez] = corners[3];
  p.rod([ex * 1.05, h, ez * 1.05], [ex * 1.05, h * 0.45, ez * 1.05], 0.015, C.rope, 3);
  p.add(new THREE.CylinderGeometry(0.15, 0.11, 0.24, 7), C.woodDark, [ex * 1.05, h * 0.45 - 0.12, ez * 1.05]);
  p.add(new THREE.TorusGeometry(0.14, 0.015, 3, 8), C.brassDark, [ex * 1.05, h * 0.45, ez * 1.05], [Math.PI / 2, 0, 0]);
  g = p.merge();
  scaffoldCache.set(type, g);
  return g;
}

let domeGeo: { shell: THREE.BufferGeometry; seams: THREE.BufferGeometry } | null = null;
/** Schildkuppel (Radius 1): Halbkugel + Nahtlinien wie genähte Stoffbahnen (Meridiane, kein Wabenmuster). */
export function domeGeometry() {
  if (domeGeo) return domeGeo;
  const shell = new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  const pts: number[] = [];
  const M = 14, N = 14;
  for (let m = 0; m < M; m++) {
    const a = (m / M) * Math.PI * 2;
    for (let i = 0; i < N; i++) {
      const t0 = (i / N) * (Math.PI / 2), t1 = ((i + 1) / N) * (Math.PI / 2);
      pts.push(Math.cos(a) * Math.cos(t0), Math.sin(t0), Math.sin(a) * Math.cos(t0), Math.cos(a) * Math.cos(t1), Math.sin(t1), Math.sin(a) * Math.cos(t1));
    }
  }
  // Saum unten
  for (let i = 0; i < 40; i++) {
    const a0 = (i / 40) * Math.PI * 2, a1 = ((i + 1) / 40) * Math.PI * 2;
    pts.push(Math.cos(a0), 0.02, Math.sin(a0), Math.cos(a1), 0.02, Math.sin(a1));
  }
  const seams = new THREE.BufferGeometry();
  seams.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  domeGeo = { shell, seams };
  return domeGeo;
}

let socketGeos: { plate: THREE.BufferGeometry; powerPlate: THREE.BufferGeometry; brass: THREE.BufferGeometry; powerBrass: THREE.BufferGeometry; groove: THREE.BufferGeometry } | null = null;

/**
 * Sockel: runde, leicht unebene Steinplatte aus 6 Segmenten, Messing in den Fugen, eingeritzte Wellenlinien.
 * Kraftlinien-Sockel tragen drei Messingbänder (lokale −X-Achse zeigt zur Inselmitte). Ursprung = Unterkante.
 */
export function socketGeometry() {
  if (socketGeos) return socketGeos;
  const B = TUNING.build, C = COLORS;
  const r = B.socketRadius, h = B.socketHeight;
  const make = (power: boolean) => {
    const stone = new PartList(), brass = new PartList();
    // Schürze nach unten: gleicht Hanglage aus
    stone.add(new THREE.CylinderGeometry(r * 0.97, r * 0.9, 1.4, 12, 1, true), C.stoneDark, [0, -0.7, 0]);
    for (let i = 0; i < 6; i++) {
      const a0 = (i / 6) * Math.PI * 2 + 0.03, len = (Math.PI * 2) / 6 - 0.06;
      const dh = ((i * 37) % 5) * 0.012;
      stone.add(new THREE.CylinderGeometry(r - 0.03, r, h + dh, 4, 1, false, a0, len), i % 2 ? C.stone : C.stoneLight, [0, (h + dh) / 2, 0]);
      // Messing in der Fuge
      const af = a0 - 0.03;
      brass.add(new THREE.BoxGeometry(r * 0.92, 0.04, 0.06), C.brass, [Math.sin(af) * r * 0.48, h + 0.005, Math.cos(af) * r * 0.48], [0, af - Math.PI / 2, 0]);
      // Wellenlinie (Wind-Ornament) als flache Bogenrille
      stone.add(new THREE.TorusGeometry(0.32, 0.018, 3, 8, Math.PI * 0.8), C.stoneDark, [Math.sin(a0 + len / 2) * r * 0.62, h + 0.02, Math.cos(a0 + len / 2) * r * 0.62], [-Math.PI / 2, 0, a0 + len / 2]);
    }
    brass.add(new THREE.TorusGeometry(r * 0.98, 0.05, 4, 32), C.brass, [0, h - 0.01, 0], [Math.PI / 2, 0, 0]);
    brass.add(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 10), C.brassDark, [0, h + 0.01, 0]);
    if (power) {
      for (const dz of [-0.45, 0, 0.45]) brass.add(new THREE.BoxGeometry(r * 1.25, 0.05, 0.1), C.brass, [-r * 0.55 + (dz === 0 ? -0.15 : 0), h + 0.02, dz], [0, 0, 0]);
      brass.add(new THREE.TorusGeometry(0.55, 0.035, 4, 20), C.brass, [0, h + 0.02, 0], [Math.PI / 2, 0, 0]);
    }
    return { stone: stone.merge(), brass: brass.merge() };
  };
  const a = make(false), b = make(true);
  const groove = new THREE.RingGeometry(r * 0.78, r * 0.86, 36);
  groove.rotateX(-Math.PI / 2);
  socketGeos = { plate: a.stone, brass: a.brass, powerPlate: b.stone, powerBrass: b.brass, groove };
  return socketGeos;
}

const symbolCache = new Map<BuildingType, THREE.BufferGeometry>();
/** Kleines Prägesymbol des Gebäudetyps (Relikte, Belegt-Markierung), Höhe ≈ 1, liegt in der XY-Ebene. */
export function symbolGeo(type: BuildingType): THREE.BufferGeometry {
  let g = symbolCache.get(type);
  if (g) return g;
  const p = new PartList(), c = COLORS.brass;
  switch (type) {
    case 'windmill':
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; p.add(new THREE.BoxGeometry(0.12, 0.5, 0.08), c, [Math.sin(a) * 0.25, Math.cos(a) * 0.25, 0], [0, 0, -a]); }
      p.add(new THREE.CylinderGeometry(0.1, 0.1, 0.1, 8), c, [0, 0, 0], [Math.PI / 2, 0, 0]);
      break;
    case 'generator':
      p.add(new THREE.TorusGeometry(0.36, 0.07, 4, 14), c);
      for (let i = 0; i < 3; i++) p.add(new THREE.BoxGeometry(0.06, 0.72, 0.06), c, [0, 0, 0], [0, 0, (i * Math.PI) / 3]);
      break;
    case 'turret':
      p.add(new THREE.BoxGeometry(0.5, 0.3, 0.1), c, [0, -0.22, 0]);
      for (const x of [-0.12, 0.12]) p.add(new THREE.BoxGeometry(0.09, 0.55, 0.09), c, [x, 0.18, 0]);
      break;
    case 'pylon':
      p.add(new THREE.TorusGeometry(0.4, 0.06, 4, 16, Math.PI), c, [0, -0.25, 0]);
      p.add(new THREE.OctahedronGeometry(0.18, 0), c, [0, 0.05, 0]);
      break;
    case 'vault':
      p.add(new THREE.BoxGeometry(0.6, 0.36, 0.1), c, [0, -0.12, 0]);
      p.add(new THREE.ConeGeometry(0.42, 0.3, 4), c, [0, 0.24, 0], [0, Math.PI / 4, 0]);
      break;
    case 'hailTower':
      p.add(new THREE.BoxGeometry(0.5, 0.26, 0.1), c, [0, -0.25, 0]);
      for (const x of [-0.16, 0, 0.16]) p.add(new THREE.BoxGeometry(0.08, 0.5, 0.08), c, [x, 0.12, 0]);
      break;
    case 'lightningRod':
      p.add(new THREE.BoxGeometry(0.08, 0.7, 0.08), c, [0, -0.1, 0]);
      for (const s of [-1, 1]) p.add(new THREE.BoxGeometry(0.07, 0.45, 0.07), c, [s * 0.14, -0.32, 0], [0, 0, s * 0.5]);
      p.add(new THREE.OctahedronGeometry(0.17, 0), c, [0, 0.36, 0]);
      break;
    case 'hangar':
      // M9: Schwingenhalle – umgedrehter Rumpf (Bogen) mit Schiene
      p.add(new THREE.TorusGeometry(0.32, 0.06, 4, 10, Math.PI), c, [0, -0.15, 0]);
      p.add(new THREE.BoxGeometry(0.7, 0.06, 0.1), c, [0, -0.2, 0]);
      p.add(new THREE.BoxGeometry(0.1, 0.24, 0.1), c, [0, 0.27, 0]);
      break;
    case 'vent':
      // M9: Steigschlot – nach oben verjüngter Schlot, schräge Klappe, zwei Aufwind-Bögen
      p.add(new THREE.CylinderGeometry(0.16, 0.28, 0.55, 6), c, [0, -0.2, 0]);
      p.add(new THREE.BoxGeometry(0.34, 0.06, 0.1), c, [0.1, 0.14, 0], [0, 0, 0.6]);
      for (const x of [-0.2, 0.2]) p.add(new THREE.TorusGeometry(0.1, 0.035, 4, 8, Math.PI), c, [x, 0.34, 0]);
      break;
  }
  g = p.merge();
  symbolCache.set(type, g);
  return g;
}
