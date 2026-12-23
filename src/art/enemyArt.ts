import * as THREE from 'three/webgpu';
import { float, normalView, positionViewDirection, pow, uniform } from 'three/tsl';
import { PartList } from '../world/buildingModels';
import { Kit, chamferBox, lathe, taperTube, type MatKey, type PartOpts, type V3 } from './kit';
import { atlasMaterial, toAtlas } from './atlas';
import { ART_STATS, tris } from './config';

/**
 * M8 Runde 5 – Gegner-Bausatz. Formensprache der Feindseite: kalt, fremd, mechanisch – Schieferblech mit Nietnähten, gewölbte
 * Panzerschuppen, Sichelklingen, leuchtende Nähte in einer Akzentfarbe je Typ. Keine Kanzel, keine Piloten (USK 6).
 *
 * Jeder Gegnertyp = zwei Geometrien für je ein InstancedMesh: `body` (Atlas-Material mit kaltem Randglanz) und `glow`
 * (Leuchtteile, weiße bzw. Akzent-Vertexfarbe × Instanzfarbe für das Treffer-Aufblitzen). Die Teile-Funktionen sind
 * exportiert, damit größere Feindmaschinen (z. B. der Boss aus M7) aus denselben Bausteinen gebaut werden können.
 * Achsen: Nase in +X, oben +Y.
 */

/** Feind-Palette (Tönung auf den Atlas-Zellen) */
export const FOE = {
  slate: '#4a5468', slateDark: '#30374a', slateLight: '#6c7890', plate: '#56447e', plateDark: '#3a2e5c',
  membrane: '#3a3058', glass: '#141a26', rim: '#7fd8ff',
  /** Leuchtakzente je Typ */
  turquoise: '#5ff0e0', violet: '#d49cff', white: '#ffffff',
};

const R = (deg: number) => (deg * Math.PI) / 180;
const toX = new THREE.Matrix4().makeRotationZ(-Math.PI / 2);

/** Spindelrumpf: Drehkörper um die Längsachse (Profil von hinten nach vorn als [Radius, x]), Querschnitt `sides`-eckig */
export function spindle(k: Kit, profile: [number, number][], o: { sides?: number; mat?: MatKey; tint?: string; squash?: number; at?: V3; m?: THREE.Matrix4 } = {}) {
  const m = new THREE.Matrix4().makeTranslation(...(o.at ?? [0, 0, 0])).multiply(toX);
  if (o.m) m.premultiply(o.m);
  k.add(lathe(profile, o.sides ?? 6, Math.PI / (o.sides ?? 6)), o.mat ?? 'iron', { scale: [o.squash ?? 1, 1, 1], m, tint: o.tint ?? FOE.slate, uv: 'cyl', grain: 1 });
}

/** Spant/Nietband um den Rumpf bei x (Radius r), Querschnitt wie der Rumpf */
export function rib(k: Kit, x: number, r: number, o: { sides?: number; w?: number; t?: number; squash?: number; tint?: string; m?: THREE.Matrix4 } = {}) {
  const w = o.w ?? 0.16, t = o.t ?? 0.06, s = o.sides ?? 6;
  const m = new THREE.Matrix4().makeTranslation(x, 0, 0).multiply(toX);
  if (o.m) m.premultiply(o.m);
  k.add(lathe([[r - 0.02, -w / 2], [r + t, -w / 2], [r + t, w / 2], [r - 0.02, w / 2]], s, Math.PI / s), 'iron', { scale: [o.squash ?? 1, 1, 1], m, tint: o.tint ?? FOE.slateDark, uv: 'cyl', wear: 1 });
}

/** gewölbte Panzerschuppe (halbe Kuppel), Mitte at, Größe [Länge, Höhe, Breite], nach hinten gekippt um tilt */
export function scale(k: Kit, at: V3, size: V3, o: { tilt?: number; tint?: string; m?: THREE.Matrix4; segs?: number } = {}) {
  const n = o.segs ?? 6;
  const g = new THREE.SphereGeometry(1, n, 3, 0, Math.PI * 2, 0, Math.PI / 2);
  k.add(g, 'iron', { pos: at, rot: [0, 0, o.tilt ?? 0], scale: size, m: o.m, tint: o.tint ?? FOE.plate, uv: 'box', wear: 0.9 });
}

/** Sichelklinge entlang eines Pfads (flacher Rautenquerschnitt), Dicke = Breite × flat */
export function blade(k: Kit, path: V3[], widths: number[], o: { flat?: number; tint?: string; mat?: MatKey; m?: THREE.Matrix4 } = {}) {
  const pts = path.map((p) => new THREE.Vector3(p[0], p[1] / (o.flat ?? 0.22), p[2]));
  k.add(taperTube(pts, widths, 4), o.mat ?? 'iron', { scale: [1, o.flat ?? 0.22, 1], m: o.m, tint: o.tint ?? FOE.slateLight, uv: 'box', wear: 1 });
}

/** Stachel/Dorn: Kegel von a nach b (Fuß a, Spitze b) */
export function spike(k: Kit, a: V3, b: V3, r: number, o: { sides?: number; tint?: string; m?: THREE.Matrix4 } = {}) {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const len = va.distanceTo(vb);
  const g = new THREE.ConeGeometry(r, len, o.sides ?? 4);
  g.translate(0, len / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
  const m = new THREE.Matrix4().compose(va, q, new THREE.Vector3(1, 1, 1));
  if (o.m) m.premultiply(o.m);
  k.add(g, 'iron', { m, tint: o.tint ?? FOE.slateDark, uv: 'box', wear: 1 });
}

/** gespannte Segelhaut (Fächer aus Punkten, erster Punkt = Mitte), doppelseitig durch zwei Lagen */
export function membrane(k: Kit, pts: V3[], o: { tint?: string; m?: THREE.Matrix4 } = {}) {
  const pos: number[] = [];
  const c = pts[0];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    pos.push(...c, ...a, ...b, ...c, ...b, ...a);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  k.add(g, 'canvas', { m: o.m, tint: o.tint ?? FOE.membrane, uv: 'box', occlude: false });
}

/** Plattenteil (gefaste Kiste), z. B. Stummelflügel, Leitwerk */
export function plate(k: Kit, size: V3, o: PartOpts = {}) {
  k.add(chamferBox(size[0], size[1], size[2], Math.min(0.06, Math.min(...size) * 0.3)), 'iron', { tint: FOE.slate, ...o });
}

/** flaches Prisma aus einem sternförmigen Umriss (x, z), Dicke t um y = 0 – Fächer von der Mitte aus, ohne Shape/Earcut */
export function flatPrism(P: [number, number][], t: number): THREE.BufferGeometry {
  const cx = P.reduce((a, p) => a + p[0], 0) / P.length, cz = P.reduce((a, p) => a + p[1], 0) / P.length;
  const pos: number[] = [];
  const area = P.reduce((a, p, i) => { const q = P[(i + 1) % P.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0);
  const ccw = area > 0; // in (x, z) gegen den Uhrzeigersinn → von oben (+y) gesehen im Uhrzeigersinn
  const h = t / 2;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    const [A, B] = ccw ? [b, a] : [a, b];
    pos.push(cx, h, cz, A[0], h, A[1], B[0], h, B[1]); // oben
    pos.push(cx, -h, cz, B[0], -h, B[1], A[0], -h, A[1]); // unten
    pos.push(A[0], h, A[1], A[0], -h, A[1], B[0], -h, B[1], A[0], h, A[1], B[0], -h, B[1], B[0], h, B[1]); // Seite
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Bausatz-Ergebnis → Atlas-Geometrie (ohne Bodenschatten) */
export function finishFoe(k: Kit, name: string): THREE.BufferGeometry {
  const g = toAtlas(k.finish({ ground: null, aoScale: 0.8 }));
  g.computeBoundingSphere();
  ART_STATS[name] = tris(g);
  return g;
}

/** Leuchtteile: Rod entlang einer Linie, Kugel/Oktaeder als Auge */
export class GlowParts {
  readonly p = new PartList();
  seam(a: V3, b: V3, r = 0.03, c = FOE.white) { this.p.rod(a, b, r, c, 3); return this; }
  eye(at: V3, r: number, c = FOE.white, sc: V3 = [1, 1, 1]) { this.p.add(new THREE.OctahedronGeometry(r, 0), c, at, [0, 0, 0], sc); return this; }
  ring(at: V3, r: number, t: number, c = FOE.white, rot: V3 = [0, Math.PI / 2, 0]) { this.p.add(new THREE.TorusGeometry(r, t, 3, 10), c, at, rot); return this; }
  box(at: V3, size: V3, c = FOE.white) { this.p.add(new THREE.BoxGeometry(...size), c, at); return this; }
  finish(name: string) { const g = this.p.merge(); g.computeBoundingSphere(); ART_STATS[name] = tris(g); return g; }
}

/** Material der Feindkörper: Atlas mit kaltem Randglanz (Silhouette vor hellem Himmel und dunkler Insel) */
export const foeMaterial = () => atlasMaterial({ rim: FOE.rim, rimPow: 4, rimK: 0.7, lift: 1.0, metal: 0.2 });

// ---------------------------------------------------------------------------------------------------------------
// Schwärmer – „Sichelspindel“: schlanke Sechskant-Spindel mit zwei nach hinten geschwungenen Sichelklingen, Rückendorn
// und Heckstachel. Aus der Ferne: Halbmond mit Punkt (Auge) in Türkis.
// ---------------------------------------------------------------------------------------------------------------
function swarmerBody() {
  const k = new Kit(41);
  spindle(k, [[0, -1.25], [0.13, -1.0], [0.26, -0.35], [0.28, 0.25], [0.18, 0.85], [0, 1.25]], { sides: 5, squash: 0.62 });
  rib(k, 0.15, 0.27, { sides: 5, squash: 0.62, w: 0.1, t: 0.04 });
  for (const s of [-1, 1]) {
    blade(k, [[0.35, 0, s * 0.12], [0.05, 0.06, s * 0.75], [-0.45, 0.16, s * 1.3], [-1.15, 0.34, s * 1.62], [-1.75, 0.62, s * 1.48]], [0.36, 0.34, 0.27, 0.15, 0.02], { flat: 0.2 });
    // Segelhaut zwischen Klinge und Rumpf (füllt die Sichel zur Halbmond-Fläche)
    membrane(k, [[0.0, 0.02, s * 0.25], [-0.45, 0.12, s * 1.2], [-1.15, 0.3, s * 1.5], [-1.6, 0.52, s * 1.32], [-1.2, 0.05, s * 0.15]]);
    // Rückenflosse je Seite (Zacken über der Klinge)
    spike(k, [-0.45, 0.14, s * 1.28], [-0.95, 0.62, s * 1.45], 0.08, { sides: 3, tint: FOE.slateLight });
  }
  spike(k, [0.1, 0.12, 0], [-0.75, 0.62, 0], 0.13, { sides: 3 });
  spike(k, [-1.0, 0, 0], [-1.85, -0.02, 0], 0.1, { sides: 4 });
  // Kinnkiel
  spike(k, [0.45, -0.1, 0], [-0.4, -0.42, 0], 0.07, { sides: 3, tint: FOE.slate });
  return finishFoe(k, 'feind:schwärmer');
}
function swarmerGlow() {
  const g = new GlowParts();
  g.eye([1.04, 0.03, 0], 0.24, FOE.white, [1.3, 0.75, 1]);
  for (const s of [-1, 1]) {
    // Leuchtnaht entlang der Klingenvorderkante
    g.seam([0.2, 0.06, s * 0.5], [-0.45, 0.19, s * 1.33], 0.06);
    g.seam([-0.45, 0.19, s * 1.33], [-1.15, 0.37, s * 1.66], 0.055);
    g.seam([-1.15, 0.37, s * 1.66], [-1.72, 0.64, s * 1.52], 0.04);
  }
  g.eye([-1.9, -0.02, 0], 0.11);
  return g.finish('feind:schwärmer-glimmen');
}

// ---------------------------------------------------------------------------------------------------------------
// Bomber – „Schuppenträger“: gedrungener Sechskantrumpf mit Spanten, drei überlappende violette Panzerschuppen auf dem
// Rücken (Buckel-Silhouette), hängende Stummelflügel mit senkrechten Endscheiben, Heck-Schubkragen, zwei Bugzangen.
// Akzent: violette Nähte, Bombenschacht türkis (gleiche Farbe wie die Bomben).
// ---------------------------------------------------------------------------------------------------------------
/** Lage eines Stummelflügels (hängt leicht nach außen ab) – gemeinsam für Körper und Leuchtnaht */
const bomberWing = (s: number) => new THREE.Matrix4().makeTranslation(-0.6, -0.25, s * 1.0).multiply(new THREE.Matrix4().makeRotationX(s * R(13)));
const onWing = (s: number, p: V3): V3 => { const v = new THREE.Vector3(...p).applyMatrix4(bomberWing(s)); return [v.x, v.y, v.z]; };

/** Runde 7: Bomber-eigene, hellere Töne – der große Körper soff im Gegenlicht zur schwarzen Fläche ab */
const BOM = { hull: '#5e6a84', hullDark: '#46506a', wing: '#7e8aa4', plate: '#6c54a2', plateDark: '#52407e' };

function bomberBody() {
  const k = new Kit(77);
  const sq = 0.82;
  spindle(k, [[0, -3.9], [0.55, -3.6], [0.95, -2.4], [1.12, -0.6], [1.08, 1.4], [0.86, 2.9], [0.42, 3.75], [0, 3.95]], { sides: 6, squash: sq, tint: BOM.hull });
  for (const x of [-2.5, -1.2, 0.1, 1.4, 2.6]) rib(k, x, x > 2 ? 0.9 : 1.1, { squash: sq, w: 0.2, t: 0.07, tint: BOM.hullDark });
  // Panzerschuppen (vorn klein, hinten groß, überlappend)
  scale(k, [1.55, 0.62, 0], [1.55, 0.72, 1.05], { tilt: R(6), tint: BOM.plate });
  scale(k, [0.0, 0.72, 0], [1.9, 0.95, 1.3], { tilt: R(8), tint: BOM.plateDark });
  scale(k, [-1.8, 0.66, 0], [2.0, 1.05, 1.25], { tilt: R(10), tint: BOM.plate });
  for (const s of [-1, 1]) {
    // Runde 7: gepfeilter Stummelflügel statt Kiste – flache Grundplatte, Spanten-Rippen unten, Schuppenreihe oben, Endflosse
    const wm = bomberWing(s);
    const P: [number, number][] = [[1.35, 0.25], [0.55, 2.2], [0.05, 3.05], [-0.75, 3.1], [-0.95, 2.3], [-1.45, 1.6], [-1.25, 0.9], [-1.7, 0.25]];
    const wg = flatPrism(P.map(([x, z]) => [x, z * s] as [number, number]), 0.16);
    k.add(wg, 'iron', { m: wm, tint: BOM.wing, uv: 'box', wear: 1 });
    // Spanten unter dem Flügel: fächern von der Wurzel zur Hinterkante (von der Seite als Rippen lesbar)
    for (const [ex, ez] of [[0.5, 2.3], [-0.2, 3.0], [-0.95, 2.35], [-1.4, 1.5]] as [number, number][]) {
      blade(k, [[0.35, -0.08, s * 0.35], [(0.35 + ex) / 2, -0.16, s * (0.35 + ez) / 2], [ex, -0.1, s * ez]], [0.16, 0.12, 0.04], { flat: 0.7, tint: BOM.hull, m: wm });
    }
    // Bauchschuppen unter der Flügelwurzel (hängende Kuppeln, violett) – Fläche statt schwarzer Platte
    scale(k, [0.1, -0.06, s * 0.9], [1.1, 0.32, 0.6], { tilt: Math.PI, tint: BOM.plate, m: wm, segs: 5 });
    scale(k, [-0.3, -0.06, s * 1.75], [0.9, 0.26, 0.5], { tilt: Math.PI, tint: BOM.plate, m: wm, segs: 5 });
    // Schuppenreihe oben entlang der Spannweite (hinten überlappend)
    for (let i = 0; i < 3; i++) scale(k, [0.45 - i * 0.35, 0.08, s * (0.8 + i * 0.75)], [0.8 - i * 0.12, 0.22, 0.55], { tilt: R(8), tint: i === 1 ? BOM.plateDark : BOM.plate, m: wm, segs: 5 });
    // Endflosse: Sichel statt Brett
    blade(k, [[0.2, -0.55, s * 3.05], [-0.2, 0.05, s * 3.08], [-0.75, 0.55, s * 3.08], [-1.35, 0.75, s * 3.0]], [0.36, 0.42, 0.3, 0.02], { flat: 0.18, tint: BOM.wing, m: wm });
    spike(k, [0.5, 0, s * 2.8], [1.7, -0.1, s * 2.75], 0.1, { m: wm, tint: BOM.hullDark });
    // Bugzangen
    blade(k, [[2.7, -0.55, s * 0.35], [3.6, -0.7, s * 0.55], [4.5, -0.6, s * 0.38], [4.95, -0.35, s * 0.12]], [0.2, 0.16, 0.1, 0.02], { flat: 0.5, tint: BOM.wing });
  }
  // Heck-Schubkragen mit drei Leitdornen
  k.add(new THREE.TorusGeometry(0.85, 0.2, 4, 10), 'iron', { pos: [-3.7, 0, 0], rot: [0, Math.PI / 2, 0], scale: [1, sq, 1], tint: BOM.hullDark, uv: 'cyl', wear: 1 });
  for (let i = 0; i < 3; i++) {
    const a = R(90 + i * 120);
    spike(k, [-3.6, Math.sin(a) * 0.9 * sq, Math.cos(a) * 0.9], [-4.9, Math.sin(a) * 1.5 * sq, Math.cos(a) * 1.5], 0.14, { sides: 3, tint: BOM.hullDark });
  }
  // Runde 7: Bauchkiel statt Schacht-Kiste – flache Spindel mit Spanten, der Schacht ist ein Leuchtschlitz in ihrer Unterseite
  spindle(k, [[0, -1.6], [0.32, -1.2], [0.5, -0.2], [0.48, 0.9], [0.3, 1.7], [0, 2.1]], { sides: 6, squash: 0.55, at: [0.3, -0.92, 0], tint: BOM.hull });
  for (const x of [-0.6, 0.3, 1.2]) rib(k, x, 0.48, { squash: 0.55, w: 0.14, t: 0.05, m: new THREE.Matrix4().makeTranslation(0.3, -0.92, 0) });
  scale(k, [-1.0, -1.02, 0], [0.9, 0.28, 0.75], { tilt: Math.PI - R(6), tint: BOM.plate, segs: 5 });
  return finishFoe(k, 'feind:bomber');
}
function bomberGlow() {
  const g = new GlowParts();
  // Schacht (türkis, wie die Bomben), Auge und Rückennähte (violett), Glut im Schubkragen
  g.box([0.55, -1.2, 0], [1.6, 0.08, 0.36], FOE.turquoise);
  g.eye([3.9, 0.05, 0], 0.36, FOE.violet, [1.2, 0.75, 1.1]);
  for (const s of [-1, 1]) {
    g.seam([2.2, 0.6, s * 0.95], [-3.0, 0.68, s * 1.22], 0.1, FOE.violet);
    // Leuchtnaht an der Flügelvorderkante (folgt dem Flügel)
    g.seam(onWing(s, [1.32, 0.12, s * 0.3]), onWing(s, [0.55, 0.12, s * 2.2]), 0.08, FOE.violet);
    g.seam(onWing(s, [0.55, 0.12, s * 2.2]), onWing(s, [0.05, 0.12, s * 3.0]), 0.07, FOE.violet);
  }
  g.ring([-3.75, 0, 0], 0.66, 0.14, FOE.violet);
  // Runde 6: leuchtender Rückenkamm über den Panzerschuppen (violetter Akzent auch auf Distanz)
  g.seam([2.6, 1.3, 0], [1.0, 1.4, 0], 0.12, FOE.violet);
  g.seam([1.0, 1.7, 0], [-0.9, 1.72, 0], 0.13, FOE.violet);
  g.seam([-0.8, 1.75, 0], [-2.9, 1.62, 0], 0.13, FOE.violet);
  // Kiemen: drei schräge Leuchtschlitze je Flanke
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const x = 1.6 - i * 0.55;
    g.seam([x, 0.3, s * 1.06], [x - 0.4, -0.35, s * 1.02], 0.09, FOE.violet);
  }
  return g.finish('feind:bomber-glimmen');
}

export interface FoeSet { body: THREE.BufferGeometry; glow: THREE.BufferGeometry }
export function enemyArt() {
  // M7 4.4 Sturm-Glanz: eigenes Material (der Atlas-Speicher teilt Materialien nach Parametern), Glanz als Uniform zum Randglanz addiert
  const base = foeMaterial();
  const material = base.clone();
  const storm = uniform(new THREE.Color(0, 0, 0));
  const ndv = normalView.dot(positionViewDirection).abs();
  material.emissiveNode = (base.emissiveNode as ReturnType<typeof float>).add(storm.mul(pow(float(1).sub(ndv), 2).mul(1.4).add(0.6)));
  return {
    swarmer: { body: swarmerBody(), glow: swarmerGlow() } as FoeSet,
    bomber: { body: bomberBody(), glow: bomberGlow() } as FoeSet,
    material,
    /** Sturm-Glanz setzen (Farbe × Stärke; 0 = aus) – nur Uniform, keine Neuübersetzung des Shaders */
    setStormRim: (c: THREE.Color, k: number) => { storm.value.copy(c).multiplyScalar(k); },
    /** Debug/Tests: wirksamer Glanz (Summe RGB) */
    stormRimLevel: () => storm.value.r + storm.value.g + storm.value.b,
    /** Instanzfarben: Schwärmer türkis über weißen Leuchtteilen; Bomber trägt die Akzente in den Vertexfarben */
    accent: { swarmer: FOE.turquoise, bomber: FOE.white, bomberDim: '#6c6a80' },
  };
}
