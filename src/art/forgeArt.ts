import * as THREE from 'three/webgpu';
import { abs, attribute, atan, float, materialColor, mix, mx_noise_float, normalize, normalView, positionLocal, positionViewDirection, pow, sin, smoothstep, time, uniform, vec3 } from 'three/tsl';
import { TUNING } from '../config/tuning';
import { forgeProfile } from '../world/forgeModel';
import { Kit, chamferBox, lathe, rodBetween } from './kit';
import { atlasMaterial } from './atlas';
import { chuteArt, finishFoe, spike } from './enemyArt';

/**
 * M9 12.4 – Glutesse im neuen Stil (eigener Entwurf): Glocke aus gegossenem Basalt (Atlas „Fels“/„Eisen“, Kantenabnutzung), Gussrippen
 * als gefaste Leisten, Randwulst mit Krallengürtel aus Schiefer, drei schräge Schlote mit Zackenkragen, Faltenbälge aus geschupptem
 * Blech. Gleiche Drehpunkte wie der einfache Stil (forgeModel.ts). Desktop ≤ 14 k Dreiecke, Touch (lo) ≤ 9 k; Leuchtteile als eigene
 * Geometrie (Signalfarbe nie texturiert). Keine Öffnungen mit Gestalten.
 */
const FG = { cast: '#4e4c56', castDark: '#34323a', rivet: '#7a7680', slag: '#2c2a30', basalt: '#5a5660', basaltDark: '#3c3a42', rib: '#4a4650', claw: '#5d6779', blech: '#6a6470', blechDark: '#433f48' };
const F = () => TUNING.enemies.forge;
let mat: THREE.Material | null = null, chuteMat: THREE.Material | null = null, glowMat: THREE.MeshBasicNodeMaterial | null = null;
let coreMat: THREE.MeshBasicNodeMaterial | null = null, memMat: THREE.MeshBasicNodeMaterial | null = null;
const cache: Record<string, THREE.BufferGeometry> = {};

/** Drechselkörper mit eigenen, großen UV-Kacheln (Gussform) */
function castLathe(profile: [number, number][], segs: number, tu: number, tv: number): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), segs);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * tu, uv.getY(i) * tv);
  return g;
}

function body(lo: boolean): THREE.BufferGeometry {
  const C = F(), k = new Kit(911), segs = lo ? 14 : 22;
  const { outer, inner } = forgeProfile();
  // Gussform: grobe Eisen-Textur in großen Kacheln (u × castU um den Umfang, v × castV längs des Profils) statt feiner Fels-Kacheln
  k.add(castLathe(outer, segs, 12, 4), 'iron', { tint: FG.cast, uv: 'keep', vary: 0.05, wear: 0.25 });
  // Schale innen bis zum geschlossenen Grund (Profil oben → unten ⇒ Normalen zur Achse)
  k.add(castLathe(inner, segs, 10, 3), 'iron', { tint: FG.castDark, uv: 'keep', occlude: false, wear: 0.15 });
  // Nietreihen unter dem Rand und auf halber Höhe, Schlackekruste am Fuß
  for (const [y, n] of [[-3.2, lo ? 16 : 28], [-C.height * 0.45, lo ? 12 : 22]] as const) {
    const R = C.hullTop + (C.hullBottom - C.hullTop) * (-y / C.height) + 0.35;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      k.add(new THREE.SphereGeometry(0.42, 5, 3), 'iron', { pos: [Math.cos(a) * R, y, Math.sin(a) * R], scale: [1, 1, 0.7], tint: FG.rivet, occlude: false });
    }
  }
  for (let i = 0; i < (lo ? 7 : 12); i++) {
    const a = i * 2.39, y = -C.height + 2 + (i % 4) * 2.2, R = C.hullBottom + (C.hullTop - C.hullBottom) * ((y + C.height) / C.height) + 0.2;
    k.add(new THREE.DodecahedronGeometry(1.3 + (i % 3) * 0.4, 0), 'stoneRough', { pos: [Math.cos(a) * R, y, Math.sin(a) * R], scale: [1.4, 0.7, 1.1], rot: [0.4 * i, a, 0], tint: FG.slag, occlude: false });
  }
  const ribs = lo ? 8 : 12;
  for (let i = 0; i < ribs; i++) {
    const a = (i / ribs) * Math.PI * 2 + Math.PI / ribs;
    const r0 = C.hullTop + 0.9, r1 = C.hullBottom + 0.6;
    rodBetween(k, [Math.cos(a) * r0, -1.5, Math.sin(a) * r0], [Math.cos(a) * r1, -C.height + 1, Math.sin(a) * r1], 0.6, 'iron', { tint: FG.rib }, lo ? 4 : 5);
  }
  // Runde 18: Randwulst mit eigenen, gestreckten UV (vorher Würfel-UV → Streifen-Moiré aus der Ferne)
  const rim = new THREE.TorusGeometry(C.hullTop + 1.2, 1.0, lo ? 5 : 6, segs * 2);
  const ruv = rim.attributes.uv;
  for (let i = 0; i < ruv.count; i++) ruv.setXY(i, ruv.getX(i) * 36, ruv.getY(i) * 1.5);
  k.add(rim, 'iron', { pos: [0, -0.4, 0], rot: [Math.PI / 2, 0, 0], tint: FG.rib, uv: 'keep' });
  // Runde 18: Schlackekruste – herabgelaufene Schlackezungen unter dem Rand und Krustenbuckel am Bauch (dunkel, rau)
  for (let i = 0; i < (lo ? 9 : 16); i++) {
    const a = i * 2.17 + 0.3, len = 3 + (i % 4) * 2.2, y0 = -1.8 - (i % 3) * 0.8;
    const R0 = C.hullTop + (C.hullBottom - C.hullTop) * (-y0 / C.height) + 1.05, y1 = y0 - len, R1 = C.hullTop + (C.hullBottom - C.hullTop) * (-y1 / C.height) + 0.75;
    spike(k, [Math.cos(a) * R0, y0, Math.sin(a) * R0], [Math.cos(a) * R1, y1, Math.sin(a) * R1], 0.55 + (i % 3) * 0.2, { sides: 5, tint: FG.slag, mat: 'stoneRough' });
  }
  const claws = lo ? 10 : 16;
  for (let i = 0; i < claws; i++) {
    const a = (i / claws) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), R = C.hullTop + 2.2;
    spike(k, [c * (R - 0.8), -0.6, s * (R - 0.8)], [c * (R + 1.4), -3.6, s * (R + 1.4)], 0.45, { sides: 4, tint: FG.claw });
  }
  for (let i = 0; i < 3; i++) {
    const a = (i - 1) * (2 * Math.PI / 3) + Math.PI, c = Math.cos(a), s = Math.sin(a), R = C.chimneyRing;
    rodBetween(k, [c * (R - 2), -4, s * (R - 2)], [c * R, C.chimneyUp, s * R], 2.1, 'rock', { tint: FG.basaltDark }, lo ? 7 : 9);
    for (let z = 0; z < (lo ? 5 : 7); z++) {
      const b = (z / (lo ? 5 : 7)) * Math.PI * 2;
      spike(k, [c * R + Math.cos(b) * 1.9, C.chimneyUp - 0.2, s * R + Math.sin(b) * 1.9], [c * R + Math.cos(b) * 2.6, C.chimneyUp + 1.5, s * R + Math.sin(b) * 2.6], 0.4, { sides: 3, tint: FG.claw });
    }
  }
  // Schlacke-Brocken am Grund der Schale (dunkel, schließen die Kristall-Fassung ein)
  for (let i = 0; i < (lo ? 5 : 9); i++) {
    const a = i * 2.4, r = 4 + (i % 3) * 1.6;
    k.add(chamferBox(2.2, 1.2, 1.8, 0.2), 'stoneRough', { pos: [Math.cos(a) * r, -C.height * 0.64, Math.sin(a) * r], rot: [0.3 * i, a, 0.2], tint: FG.basaltDark });
  }
  return finishFoe(k, lo ? 'feind:esse-touch' : 'feind:esse');
}

function bellows(): THREE.BufferGeometry {
  const k = new Kit(912);
  for (let i = 0; i < 4; i++) k.add(new THREE.CylinderGeometry(3.1 - i * 0.35, 3.3 - i * 0.35, 0.9, 10), 'iron', { pos: [-0.6 + i * 0.75, 0, 0], rot: [0, 0, Math.PI / 2], tint: i & 1 ? FG.blechDark : FG.blech, uv: 'cyl' });
  k.add(new THREE.CylinderGeometry(1.0, 2.6, 1.6, 10), 'iron', { pos: [-1.6, 0, 0], rot: [0, 0, Math.PI / 2], tint: FG.rib, uv: 'cyl' });
  for (let i = 0; i < 6; i++) {
    const b = (i / 6) * Math.PI * 2;
    k.add(chamferBox(2.6, 0.12, 0.9, 0.03), 'iron', { pos: [0.4, Math.cos(b) * 3.2, Math.sin(b) * 3.2], rot: [b, 0, 0], tint: FG.blechDark });
  }
  return finishFoe(k, 'feind:esse-balg');
}

/**
 * Runde 18 – Leuchtteile als weiches, additives Licht statt harter Leuchtstäbe (Farbe = Material-Farbe, Phase/Erkalten wie bisher):
 * Glutsaum innen am Rand (läuft nach unten aus), glühender Schalengrund, Schlotmündungen und Hitzeflimmern (Säulen über Schloten
 * und Herd, Rauschen steigt). Vertex-Farbe r = Helligkeit, g = Flimmern (1 = Säule).
 */
function glowSoft(lo: boolean): THREE.BufferGeometry {
  // gleiche Teilung wie der Rumpf (sonst schneidet das Band die Schalenwand im Zickzack)
  const C = F(), segs = lo ? 14 : 22, pos: number[] = [], col: number[] = [];
  const { inner } = forgeProfile();
  const rIn = (y: number) => {
    for (let i = 0; i < inner.length - 1; i++) {
      const [r0, y0] = inner[i], [r1, y1] = inner[i + 1];
      if (y <= y0 && y >= y1) return r0 + (r1 - r0) * ((y - y0) / (y1 - y0 || 1));
    }
    return inner[inner.length - 1][0];
  };
  const v = (x: number, y: number, z: number, k: number, h: number) => { pos.push(x, y, z); col.push(k, h, 0); };
  // Ring-Band: Höhen ys, Radien rs, Helligkeiten ks (je Höhe), um Achse (Mitte c, Achse ax), h = Flimmern
  const band = (ys: number[], rs: number[], ks: number[], h: number, c = new THREE.Vector3(), ax = new THREE.Vector3(0, 1, 0), n = segs) => {
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), ax.clone().normalize());
    const P = (i: number, j: number) => { const a = (j / n) * Math.PI * 2; return new THREE.Vector3(Math.cos(a) * rs[i], ys[i], Math.sin(a) * rs[i]).applyQuaternion(q).add(c); };
    for (let i = 0; i < ys.length - 1; i++) for (let j = 0; j < n; j++) {
      const a = P(i, j), b = P(i, j + 1), d = P(i + 1, j + 1), e = P(i + 1, j);
      for (const [p, k] of [[a, ks[i]], [b, ks[i]], [d, ks[i + 1]], [a, ks[i]], [d, ks[i + 1]], [e, ks[i + 1]]] as const) v(p.x, p.y, p.z, k, h);
    }
  };
  // Glutsaum innen am Rand
  const ys = [0.15, -0.8, -2.2, -4.5, -7.5];
  band(ys, ys.map((y) => (y > 0 ? C.hullTop - 0.9 : rIn(y) - 0.6)), [0.85, 0.6, 0.3, 0.1, 0], 0);
  // glühender Schalengrund (Scheibe, Mitte hell)
  const yb = -C.height * C.bowlDepth + 0.35, rb = rIn(-C.height * 0.55) - 0.4;
  band([yb, yb, yb], [0.01, rb * 0.55, rb], [1, 0.7, 0], 0);
  // Hitzeflimmern über dem Herd (Säule vom Grund bis über den Rand)
  band([yb + 1, -C.height * 0.3, 0, 7], [4.5, 6.5, 8, 9.5], [0.22, 0.16, 0.08, 0], 1);
  for (let i = 0; i < 3; i++) {
    const a = (i - 1) * (2 * Math.PI / 3) + Math.PI, c = Math.cos(a), s = Math.sin(a), R = C.chimneyRing;
    const base = new THREE.Vector3(c * (R - 2), -4, s * (R - 2)), top = new THREE.Vector3(c * R, C.chimneyUp, s * R), ax = top.clone().sub(base).normalize();
    // Mündung: Glutscheibe knapp unter der Öffnung, darüber flimmernde Säule (weitet sich)
    band([-0.25, -0.25, -0.25], [0.01, 1.2, 1.85], [1, 0.8, 0.25], 0, top, ax, lo ? 10 : 14);
    band([0, 2.5, 6, 9], [1.7, 2.1, 2.8, 3.4], [0.3, 0.2, 0.08, 0], 1, top, ax, lo ? 10 : 14);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}

/** Material der Leuchtteile: additiv, Farbe = .color (die Ansicht setzt Phase und Erkalten), Flimmern als steigendes Rauschen */
function glowMaterial(): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial({ color: '#ff7a2e', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
  const vc = attribute('color', 'vec3'), pl = positionLocal;
  const rise = pl.mul(vec3(0.35, 0.22, 0.35)).sub(vec3(0, time.mul(0.9), 0));
  const n1 = mx_noise_float(rise), n2 = mx_noise_float(rise.mul(2.3).add(4.1));
  const shimmer = smoothstep(float(-0.15), float(0.7), n1.mul(0.7).add(n2.mul(0.5))).mul(1.6);
  // Glut atmet leicht (langsames Wogen entlang des Saums)
  const breathe = sin(time.mul(1.3).add(atan(pl.z, pl.x).mul(3)).add(n2.mul(2))).mul(0.12).add(0.95);
  const k = vc.x.mul(mix(breathe, shimmer, vc.y));
  m.colorNode = materialColor.rgb.mul(k);
  m.name = 'art:esse-glut';
  return m;
}

/** Kaltherd: Kristallgruppe aus spitzen Sechskant-Prismen (kalt), Mitte im alten Drehpunkt; flache Facetten (nicht indiziert) */
function core(): THREE.BufferGeometry {
  const R = F().parts.core.r * 0.9, parts: THREE.BufferGeometry[] = [];
  const spec: [number, number, number, number, number][] = [[0, 0, 0.36, 1.0, 0], [0.55, 0.2, 0.22, 0.68, 0.5], [-0.5, 0.35, 0.2, 0.6, 2.1], [0.1, -0.6, 0.2, 0.62, 3.9], [-0.2, 0.55, 0.15, 0.45, 5.1], [0.6, -0.35, 0.14, 0.42, 1.2]];
  for (const [ox, oz, r, h, sp] of spec) {
    const H = h * R * 2.1, rr = r * R;
    const g = new THREE.CylinderGeometry(rr * 0.85, rr, H * 0.78, 6, 1, true);
    g.translate(0, H * 0.39, 0);
    const tip = new THREE.ConeGeometry(rr * 0.85, H * 0.28, 6, 1, true);
    tip.translate(0, H * 0.78 + H * 0.14, 0);
    for (const x of [g, tip]) {
      x.rotateY(sp);
      x.rotateX(oz * 0.55); x.rotateZ(-ox * 0.55);
      x.translate(ox * R * 0.55, -R * 0.95, oz * R * 0.55);
      parts.push(x.toNonIndexed());
    }
  }
  const pos: number[] = [];
  for (const x of parts) pos.push(...(x.attributes.position.array as Float32Array));
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.computeVertexNormals();
  out.computeBoundingSphere();
  return out;
}

/** Kaltherd-Material: Farbe/Deckkraft setzt die Ansicht; Facetten verschieden hell, heller Kern unten, Fresnel-Rand, Glanzlinien */
function coreMaterial(): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial({ color: '#7fd8e8', transparent: true, opacity: 0.9, toneMapped: false });
  const nV = normalize(normalView), ndv = abs(nV.dot(positionViewDirection));
  const facet = sin(normalize(positionLocal).dot(vec3(12.9, 78.2, 37.7)).mul(4.0)).mul(0.5).add(0.5);
  const fres = pow(float(1).sub(ndv), float(2.5));
  const coreGlow = smoothstep(float(F().parts.core.r * 1.2), float(-F().parts.core.r * 0.6), positionLocal.y).mul(0.45);
  const shade = facet.mul(0.3).add(0.6).add(coreGlow).add(fres.mul(0.7));
  m.colorNode = materialColor.rgb.mul(shade).add(vec3(fres.mul(fres).mul(0.35)));
  m.name = 'art:esse-kaltherd';
  return m;
}

/** Balg-Membran: gewölbte Haut (nach außen, +X) mit Falten; Signalfarbe je Instanz bleibt, Muster nur in der Helligkeit */
function membrane(): THREE.BufferGeometry {
  const prof: [number, number][] = [[0.001, 0.6], [0.7, 0.56], [1.3, 0.44], [1.8, 0.26], [2.15, 0.02], [2.3, -0.2]];
  const g = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 18);
  g.rotateZ(-Math.PI / 2);
  g.translate(2.4, 0, 0);
  return g;
}

function membraneMaterial(): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial({ color: '#ffffff', toneMapped: false, side: THREE.DoubleSide });
  const p = positionLocal, rad = p.y.mul(p.y).add(p.z.mul(p.z)).sqrt(), ang = atan(p.z, p.y);
  // Falten (radial) und Adern (Rauschen), Mitte durchscheinend heller, Rand dunkler (Haut über Blech)
  const fold = sin(ang.mul(9)).mul(0.5).add(0.5);
  const vein = float(1).sub(smoothstep(float(0.0), float(0.08), abs(mx_noise_float(vec3(p.y.mul(1.4), p.z.mul(1.4), 0.5)))));
  const k = smoothstep(float(2.4), float(0.0), rad).mul(0.45).add(0.55).sub(fold.mul(0.12)).add(vein.mul(0.3));
  m.colorNode = vec3(k);
  m.name = 'art:esse-membran';
  return m;
}

/** Schlackenmal: ausgefranster Spritzring (gleiche Radien 0,72–1 im Mittel), Signalfarbe bleibt untexturiert */
function slagRing(): THREE.BufferGeometry {
  const n = 40, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2, j = Math.sin(a * 7 + 1.3) * 0.05 + Math.sin(a * 13) * 0.035;
    const ri = 0.72 + j * 0.6, ro = 1 + j + (i % 5 === 0 && i < n ? 0.12 : 0);
    pos.push(Math.cos(a) * ri, 0, Math.sin(a) * ri, Math.cos(a) * ro, 0, Math.sin(a) * ro);
  }
  for (let i = 0; i < n; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/**
 * Runde 18 – Rumpf-Material: Atlas (Gusseisen) mit Schlackekruste (Rauschen, dunkel, rau) und Glut in Rissen. Die Risse leuchten in
 * der Farbe der Leuchtteile (gleiches Farbobjekt): Phase, Atem und Erkalten wirken mit, kalt (grau) erlischt die Glut ganz.
 * Unten in der Glocke und innen in der Schale heißer; die Glut wogt langsam.
 */
function hullMaterial(glow: THREE.Color): THREE.MeshStandardNodeMaterial {
  const m = atlasMaterial({ rim: '#ff9a5c', rimPow: 3.5, rimK: 0.3, lift: 0.55, metal: 0.35, own: 'esse', moss: 0 });
  if (m.userData.esse) return m;
  const gc = uniform(glow), C = F();
  const p = attribute('position', 'vec3');
  const heat = smoothstep(float(0.25), float(0.7), gc.r.max(gc.g));
  // Risse: Nulllinien eines verzerrten Rauschens (gezackt statt Höhenlinien), dazu feine Seitenrisse; nur in Feldern (Maske)
  const warp = mx_noise_float(p.mul(0.05).add(11.7)).mul(2.2);
  const n1 = mx_noise_float(p.mul(0.13).add(warp)), n2 = mx_noise_float(p.mul(0.5).add(7.3).add(warp));
  const low = smoothstep(float(-4), float(-C.height), p.y);
  const w = float(0.04).add(low.mul(0.05));
  const crack = float(1).sub(smoothstep(float(0), w, abs(n1))).max(float(1).sub(smoothstep(float(0), w.mul(0.5), abs(n2))).mul(0.45));
  // nur der Rumpf (Achsabstand > 6 m) – die Bälge (eigene, kleine Geometrie im selben Material) bleiben ohne Risse
  const onHull = smoothstep(float(5), float(7), p.x.mul(p.x).add(p.z.mul(p.z)).sqrt());
  const mask = smoothstep(float(0.05), float(0.4), mx_noise_float(p.mul(0.06).add(2.1)).add(low.mul(0.2))).mul(onHull);
  // Kruste: Schlacke in Flecken, unten mehr
  const crust = smoothstep(float(-0.05), float(0.28), mx_noise_float(p.mul(0.11).add(3.3)).add(low.mul(0.25)));
  // Gussnähte (waagrechte Absätze alle ~4,5 m, leicht verzogen), Ruß- und Rostläufer senkrecht nach unten
  const seam = smoothstep(float(0.9), float(0.97), sin(p.y.mul(1.4).add(warp.mul(0.6))));
  const streak = mx_noise_float(vec3(p.x.mul(0.5), p.y.mul(0.035), p.z.mul(0.5)));
  const soot = smoothstep(float(0.0), float(0.35), streak).mul(0.55);
  const rust = smoothstep(float(0.05), float(-0.3), streak).mul(low.mul(0.6).add(0.2));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const base = m.colorNode as any, rough = m.roughnessNode as any, em0 = m.emissiveNode as any;
  const cast = mix(mix(base, base.mul(0.45), soot), base.mul(vec3(1.25, 0.82, 0.6)), rust).mul(float(1).sub(seam.mul(0.55)));
  m.colorNode = mix(cast, base.mul(vec3(0.42, 0.38, 0.36)).add(vec3(0.02, 0.018, 0.016)), crust);
  m.roughnessNode = mix(rough, float(1), crust);
  const pulse = sin(time.mul(1.1).add(n1.mul(9)).add(p.y.mul(0.2))).mul(0.25).add(0.85);
  const glowK = crack.mul(mask).mul(heat).mul(low.mul(0.8).add(0.4)).mul(pulse);
  // Rissfarbe: Mitte hell (Farbe der Leuchtteile), Rand dunkles Glutrot; schwaches Nachglühen der Kruste daneben
  const centre = float(1).sub(smoothstep(float(0), w.mul(0.45), abs(n1)));
  const crackCol = mix(vec3(0.9, 0.16, 0.02), gc.mul(1.6), centre);
  const halo = smoothstep(float(0.2), float(0), abs(n1)).mul(mask).mul(heat).mul(low).mul(0.12);
  // Glockenspitze glüht schwach durch (dort sitzt die Hitze)
  const tip = smoothstep(float(-C.height * 0.72), float(-C.height - 1), p.y).mul(heat).mul(0.35);
  m.emissiveNode = em0.add(crackCol.mul(glowK.mul(2))).add(vec3(0.7, 0.12, 0.02).mul(halo.add(tip)));
  m.userData.esse = true;
  m.needsUpdate = true;
  return m;
}

export function forgeArt(lo: boolean) {
  const key = lo ? 'lo' : 'hi';
  cache[key + 'b'] ??= body(lo);
  cache[key + 'g'] ??= glowSoft(lo);
  cache.slag ??= slagRing();
  glowMat ??= glowMaterial();
  cache.bel ??= bellows();
  cache.core ??= core();
  cache.mem ??= membrane();
  cache.chute ??= chuteArt();
  return {
    body: cache[key + 'b'], glow: cache[key + 'g'], bellows: cache.bel, membrane: cache.mem, core: cache.core,
    material: (mat ??= hullMaterial(glowMat.color)),
    glowMaterial: glowMat, coreMaterial: (coreMat ??= coreMaterial()), membraneMaterial: (memMat ??= membraneMaterial()), slagRing: cache.slag,
    chute: cache.chute, chuteMaterial: (chuteMat ??= atlasMaterial({ side: THREE.DoubleSide, lift: 0.45 })),
  };
}
