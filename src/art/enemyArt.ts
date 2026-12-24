import * as THREE from 'three/webgpu';
import { float, normalView, positionViewDirection, pow, uniform } from 'three/tsl';
import { PartList } from '../world/buildingModels';
import { Kit, chamferBox, lathe, rodBetween, taperTube, type MatKey, type PartOpts, type V3 } from './kit';
import { band } from './buildingArt';
import { atlasMaterial, toAtlas } from './atlas';
import { ART_RUNTIME, ART_STATS, tris } from './config';
import { TUNING } from '../config/tuning';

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
export function spike(k: Kit, a: V3, b: V3, r: number, o: { sides?: number; tint?: string; m?: THREE.Matrix4; mat?: MatKey } = {}) {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const len = va.distanceTo(vb);
  const g = new THREE.ConeGeometry(r, len, o.sides ?? 4);
  g.translate(0, len / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
  const m = new THREE.Matrix4().compose(va, q, new THREE.Vector3(1, 1, 1));
  if (o.m) m.premultiply(o.m);
  k.add(g, o.mat ?? 'iron', { m, tint: o.tint ?? FOE.slateDark, uv: 'box', wear: 1 });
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
// Runde 16: moss 0 – Gegnerteile aus Schiefer (Fels-Zelle, Krampe) sollen kein Moos ansetzen
export const foeMaterial = () => atlasMaterial({ rim: FOE.rim, rimPow: 4, rimK: 0.7, lift: 1.0, metal: 0.2, moss: 0 });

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

// ---------------------------------------------------------------------------------------------------------------
// M9 12.4 Aschesegler – „Fächerschwinge“: kein Antrieb, breite gespannte Schwinge (Spannweite 7 m) aus türkiser Segelhaut auf
// gebogenen Schieferspanten, kurzer Kielrumpf mit Pfeilspitze, Fächerschwanz. Unter dem Kiel der Glutpfeil-Köcher (warm).
// Im Sturz legt er die Schwinge an (Instanz-Skala quer, combatView) – Silhouette Pfeil statt Fächer.
// ---------------------------------------------------------------------------------------------------------------
// Runde 15: Segelhaut aschegrau mit kaltem Schimmer (vorher hell-türkis); Leuchtnähte bleiben Feindfarbe
const SOA = { skin: '#5d6366', skinDark: '#3a3d42', spar: '#2f3138' };
function soarerBody() {
  const k = new Kit(77);
  // Q7 Lesbarkeit: dickerer Kielrumpf (von der Seite kein Strich) und Rückenfinne aus dunkler Segelhaut als Seitenprofil
  spindle(k, [[0, -1.5], [0.22, -1.15], [0.42, -0.4], [0.46, 0.3], [0.3, 1.0], [0, 1.6]], { sides: 6, squash: 0.85 });
  rib(k, -0.1, 0.46, { sides: 6, squash: 0.85, w: 0.12, t: 0.05 });
  membrane(k, [[-1.3, 0.25, 0], [0.3, 0.3, 0], [-0.3, 1.05, 0], [-1.1, 0.85, 0]], { tint: SOA.skinDark });
  spike(k, [0.3, 0.3, 0], [-0.3, 1.05, 0], 0.05, { sides: 3, tint: SOA.spar });
  for (const s of [-1, 1]) {
    // drei Spanten je Seite, nach hinten geschwungen, leicht nach oben (V-Stellung)
    blade(k, [[0.4, 0.05, s * 0.2], [0.25, 0.25, s * 1.4], [-0.15, 0.42, s * 2.6], [-0.75, 0.55, s * 3.5]], [0.2, 0.17, 0.12, 0.03], { flat: 0.25, tint: SOA.spar });
    blade(k, [[0.0, 0.05, s * 0.25], [-0.6, 0.2, s * 1.3], [-1.25, 0.32, s * 2.3]], [0.16, 0.12, 0.03], { flat: 0.25, tint: SOA.spar });
    blade(k, [[-0.5, 0.03, s * 0.2], [-1.25, 0.1, s * 0.9], [-1.75, 0.15, s * 1.3]], [0.13, 0.1, 0.03], { flat: 0.25, tint: SOA.spar });
    // Segelhaut zwischen den Spanten (Fächer vom Rumpf aus)
    membrane(k, [[-0.2, 0.05, s * 0.22], [0.4, 0.05, s * 0.2], [0.25, 0.25, s * 1.4], [-0.15, 0.42, s * 2.6], [-0.75, 0.55, s * 3.5], [-1.25, 0.32, s * 2.3], [-1.75, 0.15, s * 1.3], [-1.6, 0.03, s * 0.3]], { tint: SOA.skin });
  }
  // Fächerschwanz
  membrane(k, [[-1.3, 0.05, 0], [-1.4, 0.05, 0.25], [-2.3, 0.12, 0.6], [-2.5, 0.12, 0], [-2.3, 0.12, -0.6], [-1.4, 0.05, -0.25]], { tint: SOA.skinDark });
  spike(k, [-1.4, 0, 0], [-2.5, 0.08, 0], 0.08, { sides: 3 });
  // Köcher unter dem Kiel
  spike(k, [0.4, -0.25, 0], [-0.6, -0.42, 0], 0.13, { sides: 5, tint: FOE.slateDark });
  return finishFoe(k, 'feind:segler');
}
function soarerGlow() {
  const g = new GlowParts();
  g.eye([1.55, 0.04, 0], 0.24, FOE.white, [1.4, 0.8, 1]);
  for (const s of [-1, 1]) {
    // Leuchtnaht an der Schwingen-Vorderkante (türkis über Instanzfarbe) – Q7: kräftiger (helle Kante auch von weitem)
    g.seam([0.4, 0.1, s * 0.3], [0.25, 0.3, s * 1.4], 0.08);
    g.seam([0.25, 0.3, s * 1.4], [-0.15, 0.47, s * 2.6], 0.07);
    g.seam([-0.15, 0.47, s * 2.6], [-0.75, 0.6, s * 3.45], 0.055);
    // Q7: Leuchtnaht an der Rumpfflanke – von der Seite lesbar (Instanzfarbe wie die Kanten)
    g.seam([0.95, 0.08, s * 0.3], [-0.9, 0.1, s * 0.36], 0.06);
  }
  // Q7: helle Kante der Rückenfinne
  g.seam([0.3, 0.32, 0], [-0.3, 1.08, 0], 0.06);
  g.seam([-0.3, 1.08, 0], [-1.1, 0.88, 0], 0.05);
  // glimmende Pfeilspitzen im Köcher (warm, feste Vertexfarbe)
  g.eye([-0.6, -0.44, 0], 0.12, '#ffb35c');
  return g.finish('feind:segler-glimmen');
}

export interface FoeSet { body: THREE.BufferGeometry; glow: THREE.BufferGeometry }
let stormMat: { material: THREE.MeshStandardNodeMaterial; storm: { value: THREE.Color } } | null = null;
/** M7 4.4 Sturm-Glanz: eigenes Material (der Atlas-Speicher teilt Materialien nach Parametern), Glanz als Uniform zum Randglanz
 * addiert. Runde 9: einmal gebaut (der Sturmträger nutzt das Material ohne Sturm-Glanz – auf der großen Fläche wäre er zu stark). */
function foeStormMaterial() {
  if (stormMat) return stormMat;
  // Runde 14: der Sturm-Glanz ist Teil des gemeinsamen Atlas-Shaders (Uniform), hier nur ein eigenes Material mit eigener Uniform
  const material = atlasMaterial({ rim: FOE.rim, rimPow: 4, rimK: 0.7, lift: 1.0, metal: 0.2, own: 'sturm' });
  stormMat = { material, storm: { value: (material.userData.atlas as { storm: THREE.Color }).storm } };
  return stormMat;
}

export function enemyArt() {
  const { material, storm } = foeStormMaterial();
  return {
    swarmer: { body: swarmerBody(), glow: swarmerGlow() } as FoeSet,
    bomber: { body: bomberBody(), glow: bomberGlow() } as FoeSet,
    /** M9 Stufe 3: Aschesegler */
    // Runde 15: eigener Atlas-Parametersatz (gleicher Shader): warmer, schwacher Randglanz statt türkisem Leuchten der dünnen Segelhaut
    soarer: { body: soarerBody(), glow: soarerGlow(), material: atlasMaterial({ rim: '#e0a080', rimPow: 3, rimK: 0.2, lift: 0.35, metal: 0.2, own: 'segler' }) } as FoeSet & { material: THREE.Material },
    /** Runde 11: Bombe aus dem Bausatz (beleuchtet statt einfarbig flach) */
    bomb: bombArt(),
    /** Bombe: Grund-Material ohne Sturm-Glanz (der Glanz färbt nur die Rümpfe, Review 2 M7) */
    bombMaterial: foeMaterial(),
    material,
    /** Sturm-Glanz setzen (Farbe × Stärke; 0 = aus) – nur Uniform, keine Neuübersetzung des Shaders */
    setStormRim: (c: THREE.Color, k: number) => { storm.value.copy(c).multiplyScalar(k); },
    /** Debug/Tests: wirksamer Glanz (Summe RGB) */
    stormRimLevel: () => storm.value.r + storm.value.g + storm.value.b,
    /** Instanzfarben: Schwärmer türkis über weißen Leuchtteilen; Bomber trägt die Akzente in den Vertexfarben */
    accent: { swarmer: FOE.turquoise, bomber: FOE.white, bomberDim: '#6c6a80' },
  };
}

/**
 * Runde 11 – Bombe: gerippter Eisenkörper (Spindel, senkrecht), vier Leitflossen, Glimmring in Türkis (wie die Bomber-Akzente)
 * und Zündkappe. Vorher einfarbig flaches Ikosaeder ohne Licht. Maße wie bombGeo (Radius ~0,55, Spitze +Y).
 */
function bombArt(): THREE.BufferGeometry {
  const k = new Kit(241), lo = ART_RUNTIME.touch;
  const up = new THREE.Matrix4().makeRotationZ(Math.PI / 2);
  spindle(k, [[0, -0.7], [0.32, -0.55], [0.55, -0.15], [0.52, 0.3], [0.3, 0.62], [0, 0.75]], { sides: lo ? 6 : 8, tint: BOM.hullDark, m: up });
  rib(k, -0.05, 0.57, { sides: lo ? 6 : 8, w: 0.12, t: 0.05, tint: '#2e3244', m: up });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    plate(k, [0.3, 0.42, 0.04], { pos: [Math.cos(a) * 0.4, -0.6, Math.sin(a) * 0.4], rot: [0, -a, 0], tint: '#7c84a8' });
  }
  k.add(new THREE.TorusGeometry(0.47, 0.06, 4, lo ? 8 : 12), 'glow', { rot: [Math.PI / 2, 0, 0], pos: [0, 0.22, 0], tint: FOE.turquoise, vary: 0, occlude: false });
  k.add(new THREE.OctahedronGeometry(0.11, 0), 'glow', { pos: [0, 0.8, 0], tint: FOE.violet, vary: 0, occlude: false });
  return finishFoe(k, 'feind:bombe');
}

// ---------------------------------------------------------------------------------------------------------------
// Runde 9 – Sturmträger „Kielwal“: langer, achtkantiger Schieferrumpf, Rückenreihe aus violetten Panzerschuppen mit Dornenkamm,
// durchgehender Bauchkiel (vor und hinter der Luke), Heck mit Schubkragen und drei Sichelflossen. Vorn umgreifen drei
// Fangzangen das Kernglas im Kielring. Zwei Segelwerke an gebogenen Auslegern: Spindelgondeln mit Ansaugring und Mast,
// gespannte Sturmsegel als Häute. Keine Kanzel, keine Besatzung. Achsen wie carrierModel.ts (+X vorn, +Y oben, +Z rechts);
// Teil-Lagen aus TUNING.enemies.carrier.parts. Gleiche Teile und Drehpunkte wie das alte Modell (austauschbar).
// ---------------------------------------------------------------------------------------------------------------
const CAR = { hull: '#7a8cbc', hullDark: '#56648e', light: '#a6b8dc', plate: '#8a6cd0', plateDark: '#664ea6' };

function carrierHull(): THREE.BufferGeometry {
  const P = TUNING.enemies.carrier.parts, lo = ART_RUNTIME.touch;
  const k = new Kit(311);
  const sides = lo ? 6 : 8, sq = 0.88;
  // Rumpf von hinten (−16) bis zum Kielring (+11,5)
  spindle(k, [[0, -16.5], [0.9, -16], [2.2, -12.5], [3.3, -7], [3.6, -1], [3.45, 5], [2.9, 9], [2.4, 11.6], [0, 11.7]], { sides, squash: sq, tint: CAR.hull });
  for (const x of [-11, -6.5, -2, 2.5, 7]) rib(k, x, x < -9 ? 2.8 : x > 6 ? 3.25 : 3.55, { sides, squash: sq, w: 0.5, t: 0.14, tint: CAR.hullDark });
  // Rückenreihe: überlappende Panzerschuppen, hinten groß; Dornenkamm
  const nS = lo ? 4 : 5;
  for (let i = 0; i < nS; i++) {
    const x = 8 - i * (19 / (nS - 1)), w = 3.1 + i * 0.35;
    scale(k, [x, 2.55 + Math.sin(i) * 0.1, 0], [w, 1.5, 2.7], { tilt: R(7), tint: i % 2 ? CAR.plateDark : CAR.plate, segs: lo ? 5 : 7 });
    spike(k, [x - 0.4, 3.7, 0], [x - 2.0, 5.3 - i * 0.12, 0], 0.32, { sides: 3, tint: CAR.hullDark });
  }
  // Bauchkiel vor und hinter der Luke (Luke bleibt frei)
  const h = P.hatch;
  blade(k, [[h.fwd + 2.8, -2.6, 0], [h.fwd + 6, -3.6, 0], [h.fwd + 9.5, -3.1, 0], [12.2, -1.6, 0]], [0.5, 0.55, 0.4, 0.1], { flat: 0.35, tint: CAR.hullDark });
  blade(k, [[h.fwd - 2.8, -2.6, 0], [h.fwd - 7, -3.9, 0], [-12, -3.2, 0], [-15.5, -1.4, 0]], [0.5, 0.6, 0.45, 0.1], { flat: 0.35, tint: CAR.hullDark });
  // Lukenrahmen (Kasten um die Öffnung)
  plate(k, [4.4, 0.5, 3.9], { pos: [h.fwd, h.up + 0.75, 0], tint: CAR.hullDark });
  for (const s of [-1, 1]) plate(k, [4.4, 0.9, 0.3], { pos: [h.fwd, h.up + 0.4, s * 1.95], tint: CAR.light });
  // Heck: Schubkragen und drei Sichelflossen
  k.add(new THREE.TorusGeometry(1.5, 0.35, 4, lo ? 8 : 12), 'iron', { pos: [-15.6, 0, 0], rot: [0, Math.PI / 2, 0], tint: CAR.hullDark, uv: 'cyl', wear: 1 });
  for (let i = 0; i < 3; i++) {
    const a = R(90 + i * 120), cy = Math.sin(a), cz = Math.cos(a);
    blade(k, [[-11, cy * 2.2, cz * 2.2], [-14, cy * 4.2, cz * 4.2], [-17.5, cy * 5.4, cz * 5.4], [-19.5, cy * 5.0, cz * 5.0]], [1.5, 1.3, 0.8, 0.05], { flat: 0.16, tint: CAR.light });
  }
  // Ausleger zu den Segelwerken: gebogene Streben (Rippen wie Knochen)
  for (const s of [-1, 1]) {
    const o = s < 0 ? P.podL : P.podR;
    for (const [dx, y0] of [[1.6, 1.4], [-2.4, 0.9]] as [number, number][]) {
      const path = [new THREE.Vector3(o.fwd + dx, y0, s * 2.9), new THREE.Vector3(o.fwd + dx * 0.7, o.up + 0.6, s * 4.4), new THREE.Vector3(o.fwd + dx * 0.4, o.up - 0.2, o.side - s * 1.2)];
      k.add(taperTube(path, [0.42, 0.32, 0.26], lo ? 4 : 6), 'iron', { tint: CAR.light, uv: 'cyl', wear: 1 });
    }
  }
  // Kielring um das Kernglas und drei Fangzangen
  const c = P.core;
  k.add(new THREE.TorusGeometry(2.7, 0.45, 4, lo ? 8 : 12), 'iron', { pos: [c.fwd - 1.0, c.up, 0], rot: [0, Math.PI / 2, 0], tint: CAR.hullDark, uv: 'cyl', wear: 1 });
  for (let i = 0; i < 3; i++) {
    const a = R(90 + i * 120), cy = Math.sin(a), cz = Math.cos(a);
    blade(k, [[c.fwd - 1.6, cy * 2.6, cz * 2.6], [c.fwd + 1.2, cy * 3.3, cz * 3.3], [c.fwd + 3.6, cy * 2.4, cz * 2.4], [c.fwd + 4.8, cy * 0.9, cz * 0.9]], [0.7, 0.6, 0.35, 0.03], { flat: 0.45, tint: CAR.light });
  }
  return finishFoe(k, 'sturmträger:rumpf');
}

function carrierSeams(): THREE.BufferGeometry {
  const g = new GlowParts(), lo = ART_RUNTIME.touch;
  // Flankennähte, Rückennaht über dem Schuppenkamm, Ring um den Kiel
  for (const s of [-1, 1]) {
    g.seam([-12, 0.9, s * 3.0], [9, 0.9, s * 3.15], 0.16);
    g.seam([-10, -1.7, s * 2.85], [8, -1.7, s * 2.95], 0.12);
  }
  g.seam([9.5, 4.0, 0], [-11, 4.1, 0], 0.15);
  const c = TUNING.enemies.carrier.parts.core;
  g.ring([c.fwd - 1.0, c.up, 0], 2.25, 0.12, FOE.white);
  g.ring([-15.9, 0, 0], 1.05, 0.12, FOE.white);
  if (!lo) for (const x of [-6.5, -2, 2.5]) for (const s of [-1, 1]) g.seam([x + 0.5, 0.4, s * 3.55], [x - 0.5, -0.8, s * 3.45], 0.1);
  return g.finish('sturmträger:nähte');
}

function carrierPod(): THREE.BufferGeometry {
  const k = new Kit(313), lo = ART_RUNTIME.touch;
  spindle(k, [[0, -2.8], [0.9, -2.3], [1.45, -0.8], [1.4, 1.2], [1.0, 2.6], [0, 3.4]], { sides: lo ? 6 : 8, tint: CAR.hull });
  rib(k, 0.2, 1.45, { sides: lo ? 6 : 8, w: 0.3, t: 0.1, tint: CAR.hullDark });
  k.add(new THREE.TorusGeometry(1.75, 0.22, 4, lo ? 8 : 12), 'iron', { pos: [-1.9, 0, 0], rot: [0, Math.PI / 2, 0], tint: CAR.hullDark, uv: 'cyl', wear: 1 });
  scale(k, [0.4, 1.2, 0], [2.4, 0.6, 1.3], { tilt: R(6), tint: CAR.plate, segs: 5 });
  // Mast und Rah für die Segel, Fuß mit Dornen
  k.add(taperTube([new THREE.Vector3(0, 1.0, 0), new THREE.Vector3(0.1, 3.2, 0), new THREE.Vector3(0, 5.4, 0)], [0.24, 0.17, 0.1], 5), 'iron', { tint: CAR.light, uv: 'cyl', wear: 1 });
  blade(k, [[-3.1, 2.6, 0], [0, 2.5, 0], [3.1, 2.6, 0]], [0.08, 0.14, 0.08], { flat: 1, tint: CAR.light });
  for (const s of [-1, 1]) spike(k, [-2.2, 0, s * 0.9], [-3.6, -0.3, s * 1.8], 0.16, { sides: 3, tint: CAR.hullDark });
  return finishFoe(k, 'sturmträger:gondel');
}

/** Sturmsegel: zwei gespannte Häute (leicht gewölbt) zwischen Mast und Rah, Auge an der Mastspitze – reine Leuchtgeometrie */
function carrierSail(): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [];
  const quad = (pts: V3[], bulge: number) => {
    // 3×2 Felder, Mitte nach außen gewölbt (Wind)
    const N = 3, M = 2, P = (u: number, v: number): V3 => {
      const a = pts[0], b = pts[1], c = pts[2], d = pts[3];
      const x = (1 - v) * ((1 - u) * a[0] + u * b[0]) + v * ((1 - u) * d[0] + u * c[0]);
      const y = (1 - v) * ((1 - u) * a[1] + u * b[1]) + v * ((1 - u) * d[1] + u * c[1]);
      return [x, y, Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * bulge];
    };
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
      const A = P(i / N, j / M), B = P((i + 1) / N, j / M), C = P((i + 1) / N, (j + 1) / M), D = P(i / N, (j + 1) / M);
      for (const p of [A, B, C, A, C, D]) { pos.push(...p); col.push(1, 1, 1); }
    }
  };
  // Haut zwischen Rah und Mast: oberer Rand als Bogen (gespannt), untere Haut mit gezackter Hinterkante
  const skin = (base: [number, number], tip: [number, number], y0: number, y1: number, bulge: number, ragged: boolean) => {
    const N = 6;
    for (let i = 0; i < N; i++) {
      const u0 = i / N, u1 = (i + 1) / N;
      const x0 = base[0] + (base[1] - base[0]) * u0, x1 = base[0] + (base[1] - base[0]) * u1;
      const t0 = tip[0] + (tip[1] - tip[0]) * u0, t1 = tip[0] + (tip[1] - tip[0]) * u1;
      const h0 = y1 + Math.sin(u0 * Math.PI) * 0.7 - (ragged && i % 2 ? 0.35 : 0), h1 = y1 + Math.sin(u1 * Math.PI) * 0.7 - (ragged && i % 2 === 0 ? 0.35 : 0);
      const z0 = Math.sin(u0 * Math.PI) * bulge, z1 = Math.sin(u1 * Math.PI) * bulge;
      const A: V3 = [x0, y0, z0 * 0.4], B: V3 = [x1, y0, z1 * 0.4], C: V3 = [t1, h1, z1], D: V3 = [t0, h0, z0];
      for (const p of [A, B, C, A, C, D]) { pos.push(...p); col.push(1, 1, 1); }
    }
  };
  skin([-3.0, 3.1], [-2.2, 2.6], 2.6, 4.6, 0.6, false);
  skin([-2.3, 2.1], [-2.8, 2.7], 0.95, 1.9, 0.4, true);
  void quad;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const eye = new THREE.OctahedronGeometry(0.5, 0).toNonIndexed();
  eye.translate(0, 5.7, 0);
  const merged = new GlowParts();
  merged.p.add(g, FOE.white, [0, 0, 0]);
  merged.p.add(eye, FOE.white, [0, 0, 0]);
  return merged.finish('sturmträger:segel');
}

/** Lukenklappe (Drehachse am Ursprung, zeigt nach +Z): Panzerplatte mit Rippen und türkiser Kante */
function carrierHatch(): THREE.BufferGeometry {
  const k = new Kit(317);
  plate(k, [3.6, 0.24, 1.6], { pos: [0, 0, 0.8], tint: CAR.hullDark });
  for (const x of [-1.1, 0, 1.1]) plate(k, [0.22, 0.16, 1.4], { pos: [x, -0.18, 0.8], tint: CAR.light });
  k.add(chamferBox(3.4, 0.08, 0.14, 0.02), 'glow', { pos: [0, -0.16, 1.5], tint: FOE.turquoise, vary: 0, occlude: false });
  return finishFoe(k, 'sturmträger:luke');
}

/** Kernglas: länglicher, facettierter Kristall (Achse +X) */
function carrierCore(): THREE.BufferGeometry {
  const g = lathe([[0, -2.0], [0.9, -1.2], [1.35, 0], [1.1, 1.3], [0, 2.4]], 6, 0.3);
  g.rotateZ(-Math.PI / 2);
  g.scale(1, 1.05, 0.9);
  const n = g.toNonIndexed();
  n.computeVertexNormals();
  return n;
}

/**
 * Runde 11 – Fracht-Schirm: Kappe aus acht Bahnen Segeltuch (abwechselnd Sandgelb/Rostrot, gewölbt, mit Scheitelöffnung und
 * Saum), Fangleinen aus Seil, darunter eine genagelte Bretterkiste mit Eisenecken. Vorher Kegelstücke und Klötze in Flachfarben.
 * Maße wie cargoChuteGeo (Kappe um y 3, Kiste um y 0,1).
 */
export function chuteArt(): THREE.BufferGeometry {
  const k = new Kit(331), lo = ART_RUNTIME.touch;
  const prof: [number, number][] = [[0.22, 3.62], [0.7, 3.55], [1.15, 3.35], [1.45, 3.02], [1.55, 2.7]];
  const n = 8, seg = lo ? 2 : 3;
  for (let i = 0; i < n; i++) {
    k.add(lathe(prof, seg, (i / n) * Math.PI * 2, (Math.PI * 2) / n), 'canvas', { uv: 'cyl', tint: i % 2 ? '#c8553f' : '#e9c98a', vary: 0.05 });
  }
  k.add(band(1.55, 0.06, 0.03, lo ? 12 : 16), 'rope', { pos: [0, 2.68, 0], uv: 'cyl' });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    rodBetween(k, [Math.cos(a) * 0.45, 0.52, Math.sin(a) * 0.45], [Math.cos(a) * 1.5, 2.7, Math.sin(a) * 1.5], 0.025, 'rope', { occlude: false }, 3);
  }
  // Kiste: Bretter (drei je Seite angedeutet über Fugenleisten), Eisenecken
  k.add(chamferBox(1.0, 0.8, 1.0, 0.04), 'wood', { pos: [0, 0.1, 0], tint: '#d9b88f' });
  for (const z of [-0.17, 0.17]) for (const sd of [-1, 1]) {
    k.add(chamferBox(1.02, 0.04, 0.03, 0.005), 'wood', { pos: [0, 0.1 + z, sd * 0.5], tint: '#8f6a45', occlude: false });
    k.add(chamferBox(0.03, 0.04, 1.02, 0.005), 'wood', { pos: [sd * 0.5, 0.1 + z, 0], tint: '#8f6a45', occlude: false });
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.add(chamferBox(0.12, 0.84, 0.12, 0.01), 'iron', { pos: [x * 0.47, 0.1, z * 0.47] });
  const g = toAtlas(k.finish({ ground: null }));
  g.computeBoundingSphere();
  ART_STATS['sturmträger:schirm'] = tris(g);
  return g;
}

/** Runde 9 – Sturmträger im Bausatz: Geometrien je Teil (gleiche Drehpunkte wie carrierModel.ts) und das Feindmaterial */
export function carrierArt() {
  return { hull: carrierHull(), seams: carrierSeams(), pod: carrierPod(), sail: carrierSail(), hatch: carrierHatch(), core: carrierCore(), chute: chuteArt(), chuteMaterial: atlasMaterial({ side: THREE.DoubleSide, lift: 0.45 }), material: atlasMaterial({ rim: FOE.rim, rimPow: 3, rimK: 0.8, lift: 2.6, metal: 0.1 }) };
}
