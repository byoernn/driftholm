import * as THREE from 'three/webgpu';
import {
  abs, attribute, cameraPosition, float, mx_noise_float, time, fract, instanceColor, instancedDynamicBufferAttribute, mix, normalView, normalWorld, normalize, positionViewDirection,
  positionWorld, pow, reflect, refract, sin, smoothstep, texture, uv, vec2, vec3,
} from 'three/tsl';
import { TUNING } from '../config/tuning';
import { ART } from './config';
import { fbm, smooth, vnoise } from './noise';

/**
 * Runde 17 – Effekte im neuen Stil (eigener Entwurf). Ersetzt die letzten flachen Grundformen:
 *  - Partikel als weiche, zur Kamera gedrehte Bildtafeln aus einem kleinen Textur-Atlas (Rauchballen, Flamme, Funkenstrich, Staub).
 *    Eine Zeichnung für alle Arten: vormultipliertes Alpha (Rauch/Staub deckend gemischt, Funken/Glut additiv über Alpha 0),
 *    Art/Deckkraft/Additiv-Anteil je Instanz; Nah-Ausblenden im Shader.
 *  - Feste Brocken (Holz, Trümmer) und Kristallsplitter in einer Zeichnung: je Instanz 0 = Fels/Holz (matt), 1 = Kristall
 *    (glänzend, Facetten verschieden hell, gebrochener Innenkern, Fresnel-Rand – Prinzip wie der Herzkristall, viel billiger).
 *  - Leuchtspur für Schüsse, Hagel und Bolzen (gekreuzte Bänder mit Verlauf statt Quader/Ikosaeder).
 *  - Edelstein-Geometrie und -Material für Sockel-Marker und Relikte.
 * Keine zusätzlichen Zeichnungen: alle Teile ersetzen Geometrie/Material bestehender Instanz-Netze.
 */

export const FX_CELLS = { smoke: 0, fire: 1, spark: 2, dust: 3 } as const;
const CELL = 128, NC = 4;

let atlasTex: THREE.DataTexture | null = null;
/** Partikel-Atlas 512 × 128: RGB = Schattierung/Helligkeit, A = Dichte */
function particleAtlas(): THREE.DataTexture {
  if (atlasTex) return atlasTex;
  const W = CELL * NC, data = new Uint8Array(W * CELL * 4);
  // Ballen für den Rauch: feste Kreise (Mitte x, y, Radius), lokal 0..1
  const puffs = [[0.5, 0.46, 0.27], [0.33, 0.55, 0.2], [0.66, 0.56, 0.21], [0.42, 0.33, 0.19], [0.6, 0.36, 0.18], [0.5, 0.64, 0.17]];
  for (let c = 0; c < NC; c++) for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
    const u = (x + 0.5) / CELL, v = (y + 0.5) / CELL; // v = 0 unten
    const dx = u - 0.5, dy = v - 0.5, r = Math.hypot(dx, dy) * 2;
    let a = 0, s = 1;
    if (c === 0 || c === 3) {
      // Rauch/Staub: Ballen mit Feinstruktur, von oben beleuchtet (obere Ballenränder hell, untere im Eigenschatten)
      let d = 0, lit = 0;
      for (const [px, py, pr] of puffs) {
        const q = Math.hypot(u - px, v - py) / pr;
        if (q < 1) { const w = (1 - q * q); d = Math.max(d, w); lit = Math.max(lit, w * (0.5 + 0.5 * ((v - py) / pr))); }
      }
      const n = fbm(u, v, c === 0 ? 4 : 7, 4, 301 + c);
      a = smooth(0.14, 0.5, d * (0.55 + 0.9 * n)) * smooth(1, 0.7, r);
      if (c === 3) a *= 0.85 + 0.3 * vnoise(u * 32, v * 32, 32, 305);
      s = 0.32 + 0.68 * Math.min(1, lit * 1.5 + (n - 0.5) * 0.3);
    } else if (c === 1) {
      // Flamme: heißer Kern, nach oben ausfransende Zungen
      const n = fbm(u, v * 0.7, 5, 4, 311);
      const stretch = Math.hypot(dx * 2.2, Math.max(0, dy) * 1.3 + Math.min(0, dy) * 2.4);
      a = smooth(1, 0.15, stretch + (n - 0.5) * 0.7) * smooth(1, 0.55, r);
      s = 0.3 + 0.7 * smooth(0.85, 0.05, stretch) * (0.55 + 0.7 * n);
    } else {
      // Funkenstrich (entlang u): helle Spitze rechts, Schweif nach links auslaufend
      const w = Math.exp(-((dy / 0.07) ** 2));
      const along = smooth(0.02, 0.85, u) * smooth(1.0, 0.9, u);
      a = w * along;
      s = 0.7 + 0.3 * smooth(0.5, 0.9, u);
    }
    const i = (y * W + c * CELL + x) * 4;
    const sc = Math.min(1, s);
    // Flamme: Kern heiß (hell, gelblich), Ränder dunkelrot – Grün/Blau fallen schneller ab als Rot
    data[i] = Math.round(255 * sc);
    data[i + 1] = Math.round(255 * (c === 1 ? sc ** 1.8 : sc));
    data[i + 2] = Math.round(255 * (c === 1 ? sc ** 3 : sc));
    data[i + 3] = Math.round(255 * Math.min(1, a));
  }
  const t = new THREE.DataTexture(data, W, CELL, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  t.name = 'art:fx-atlas';
  return (atlasTex = t);
}

/**
 * Runde 18: weicher Dunst als Bildtafel (Sprite, Atlas-Zelle Rauch), z. B. Gischt am Wasserfall. Dreht sich langsam (je Tafel versetzt
 * über die Weltlage), Farbe/Deckkraft fest.
 */
export function mistMaterial(color: string, opacity: number): THREE.SpriteNodeMaterial {
  const m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, fog: true });
  const c = uv().sub(0.5), a = time.mul(0.05);
  const r = vec2(c.x.mul(a.cos()).sub(c.y.mul(a.sin())), c.x.mul(a.sin()).add(c.y.mul(a.cos()))).mul(0.92).add(0.5).clamp(0.02, 0.98);
  const t = texture(particleAtlas(), vec2(r.x.mul(1 / NC), r.y));
  const col = new THREE.Color(color);
  m.colorNode = vec3(col.r, col.g, col.b).mul(t.r.mul(0.35).add(0.75));
  m.opacityNode = t.a.mul(opacity);
  m.name = 'art:dunst';
  return m;
}

/** Bildtafel 1 × 1 (Mitte im Ursprung, Ebene xy) */
function quad(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1, 1);
  g.deleteAttribute('normal');
  return g;
}

/**
 * Partikel-Netz: Material + Instanz-Attribut `pfx` (Zelle, Deckkraft, Additiv-Anteil) für n Instanzen. Der Aufrufer schreibt pfx je
 * Bild (setXYZ) und setzt needsUpdate. Farbe kommt aus instanceColor.
 */
export function particleSprites(n: number) {
  const attr = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
  attr.setUsage(THREE.DynamicDrawUsage);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pf = instancedDynamicBufferAttribute(attr, 'vec3') as any;
  const inset = 2 / CELL;
  const cu = uv().x.clamp(inset, 1 - inset).add(pf.x).mul(1 / NC);
  const t = texture(particleAtlas(), vec2(cu, uv().y.clamp(inset, 1 - inset)));
  const near = TUNING.feedback.fx.nearCull;
  const fadeNear = smoothstep(float(near), float(near + ART.fx.nearFade), positionWorld.sub(cameraPosition).length());
  const dens = t.a.mul(pf.y).mul(fadeNear);
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
  m.colorNode = vec3(t.r, t.g, t.b).mul(dens);
  m.opacityNode = dens.mul(float(1).sub(pf.z));
  m.blending = THREE.CustomBlending;
  m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendEquation = THREE.AddEquation;
  m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  m.name = 'art:fx-partikel';
  return { geometry: quad(), material: m, attr };
}

/** Facettierter Brocken (verformter Ikosaeder) – je Instanz gestreckt: Kristall schlank, Holz flach */
function chunk(seed: number, sx = 1, sy = 1, sz = 1): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.3, 0);
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const h = Math.sin(Math.round(P.getX(i) * 50) * 12.9898 + Math.round(P.getY(i) * 50) * 78.233 + Math.round(P.getZ(i) * 50) * 37.719 + seed) * 43758.5453;
    const f = 0.7 + 0.6 * (h - Math.floor(h));
    P.setXYZ(i, P.getX(i) * f * sx, P.getY(i) * f * sy, P.getZ(i) * f * sz);
  }
  g.computeVertexNormals();
  return g;
}

/** Kristall-Glanz (wie Herzkristall, vereinfacht): Facetten verschieden hell, gebrochener Innenkern, Fresnel-Rand, Himmelsspiegel */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function crystalEmissive(tint: any, k: any) {
  const nW = normalize(normalWorld);
  const facet = fract(sin(nW.mul(5).add(0.5).floor().dot(vec3(12.9898, 78.233, 37.719))).mul(437.5453));
  const ndv = normalView.dot(positionViewDirection).abs();
  const fres = pow(float(1).sub(ndv), float(3.0));
  const dr = refract(normalize(positionWorld.sub(cameraPosition)), nW, float(0.65));
  const core = smoothstep(float(0.2), float(0.95), sin(dr.dot(vec3(1.9, 2.6, 1.3)).add(facet.mul(6))).mul(0.5).add(0.5));
  const sky = smoothstep(float(-0.2), float(0.9), reflect(normalize(positionWorld.sub(cameraPosition)), nW).y);
  // tiefer Körper, Facetten sehr verschieden hell, einzelne blitzen fast weiß auf (Brechung); Rand vom Himmel gefärbt
  const flash = pow(facet, float(6)).mul(1.4);
  const body = tint.mul(tint).mul(facet.mul(0.25).add(0.04).add(core.mul(0.42))).add(tint.mul(flash).mul(0.6)).add(vec3(flash.mul(0.25)));
  const rim = mix(tint.mul(0.8), mix(vec3(1, 0.9, 0.75), vec3(0.85, 0.95, 1), sky), 0.4).mul(fres.mul(0.4));
  return body.add(rim).mul(k);
}

/** Feste Brocken + Kristallsplitter: Geometrie, Material, Instanz-Attribut `ck` (0 Fels/Holz, 1 Kristall) */
export function chunkPieces(n: number) {
  const attr = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
  attr.setUsage(THREE.DynamicDrawUsage);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ck = instancedDynamicBufferAttribute(attr, 'float') as any;
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, metalness: 0 });
  // ck: 0 Fels/Holz, 1 Kristall, 2 glühende Schlacke (Runde 18)
  const isC = float(1).sub(abs(ck.sub(1))).clamp(0, 1), isM = ck.sub(1).clamp(0, 1);
  m.roughnessNode = mix(mix(float(0.85), float(0.12), isC), float(0.95), isM);
  // Kristall: dunkler Grundton (Licht kommt aus dem Glanz), Fels/Holz/Schlacke: Instanzfarbe
  m.colorNode = mix(vec3(1), vec3(0.12), isC);
  m.envMapIntensity = 0.3;
  // Schlacke: Glut in Rissen (Nulllinien des Rauschens auf der Geometrie, wandert nicht mit), dazu glimmende Grundfläche
  const gp = attribute('position', 'vec3');
  const cr = float(1).sub(smoothstep(float(0), float(0.09), abs(mx_noise_float(gp.mul(9))))).max(float(1).sub(smoothstep(float(0), float(0.07), abs(mx_noise_float(gp.mul(17).add(3.1))))).mul(0.6));
  const molten = vec3(1, 0.36, 0.07).mul(cr.mul(2.4).add(0.14)).mul(sin(time.mul(5).add(gp.x.mul(20))).mul(0.15).add(0.9));
  m.emissiveNode = crystalEmissive(instanceColor, isC).add(molten.mul(isM));
  m.name = 'art:fx-brocken';
  return { geometry: chunk(3.1, 0.75, 1.6, 0.6), material: m, attr };
}

const crystalMats = new Map<string, THREE.Material>();
/** Kristall-Material mit fester Tönung (Kuppelscherben, Sockel-Marker, Relikte): dunkler Körper, Glanz aus dem Shader */
export function crystalMaterial(tint: string, glow = 1): THREE.Material {
  const key = tint + glow;
  let m = crystalMats.get(key);
  if (m) return m;
  const n = new THREE.MeshStandardNodeMaterial({ color: '#0c0f14', roughness: 0.25, metalness: 0.05 });
  n.envMapIntensity = 0.3;
  n.emissiveNode = crystalEmissive(vec3(new THREE.Color(tint).r, new THREE.Color(tint).g, new THREE.Color(tint).b), float(glow));
  n.name = 'art:fx-kristall';
  crystalMats.set(key, (m = n));
  return m;
}
/** Kuppel-Scherbe: dünner, splittriger Brocken */
export const shardGeometry = () => chunk(7.7, 1.4, 0.18, 1.0);

/**
 * Geschliffener Edelstein (Achse y, Höhe h): Krone mit Tafel, Rundiste, spitzer Pavillon – mehr Facetten als ein Oktaeder,
 * wirkt mit dem Kristall-Material geschliffen statt als flache Raute.
 */
export function gemGeometry(h = 0.7, r = 0.24, sides = 8): THREE.BufferGeometry {
  const prof: [number, number][] = [[0.0001, -h * 0.62], [r, -h * 0.02], [r, h * 0.06], [r * 0.62, h * 0.32], [0.0001, h * 0.34]];
  const g = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), sides).toNonIndexed();
  g.computeVertexNormals();
  return g;
}

/** Runde 18: Edelstein mit eingebrannter Facetten-Helligkeit (Vertex-Farbe) – für unbeleuchtete Leuchtmaterialien (Signalfarbe bleibt) */
export function shadedGem(h: number, r: number, sides = 6): THREE.BufferGeometry {
  const g = gemGeometry(h, r, sides), n = g.attributes.normal, col = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i += 3) {
    // Licht von oben links, Facetten deutlich verschieden; Krone hell, Pavillon dunkler
    const k = 0.62 + 0.3 * Math.max(0, n.getY(i) * 0.7 - n.getX(i) * 0.5 + n.getZ(i) * 0.2) + 0.12 * Math.sin(i * 1.7);
    for (let j = 0; j < 3; j++) col.set([k, k, k], (i + j) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/**
 * Runde 18: kleine Laterne statt Oktaeder – Glaskolben (Mitte hell, Rand dunkler), Messingkappe oben und Fuß unten (dunkel über die
 * Vertex-Farbe; Material bleibt unbeleuchtet in der Lampenfarbe). Höhe ≈ 2,6 r, Mitte im Ursprung.
 */
export function lampGeometry(r: number): THREE.BufferGeometry {
  const parts: [THREE.BufferGeometry, number | ((y: number, x: number) => number)][] = [];
  const bulb = new THREE.LatheGeometry([[0.001, -0.9], [0.55, -0.75], [0.8, -0.3], [0.82, 0.2], [0.6, 0.65], [0.35, 0.85]].map(([x, y]) => new THREE.Vector2(x * r, y * r)), 10);
  parts.push([bulb, (y, x) => 1.15 - 0.45 * Math.min(1, Math.abs(x) / (0.82 * r)) - 0.1 * (y / r)]);
  const cap = new THREE.CylinderGeometry(0.42 * r, 0.6 * r, 0.4 * r, 8); cap.translate(0, 1.0 * r, 0); parts.push([cap, 0.22]);
  const knob = new THREE.SphereGeometry(0.16 * r, 6, 4); knob.translate(0, 1.32 * r, 0); parts.push([knob, 0.3]);
  const foot = new THREE.CylinderGeometry(0.5 * r, 0.38 * r, 0.25 * r, 8); foot.translate(0, -1.0 * r, 0); parts.push([foot, 0.2]);
  const pos: number[] = [], col: number[] = [];
  for (const [g0, k] of parts) {
    const g = g0.index ? g0.toNonIndexed() : g0, P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), v = typeof k === 'number' ? k : k(y, Math.hypot(x, z));
      pos.push(x, y, z); col.push(v, v, v);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.computeVertexNormals();
  return out;
}

/** Runde 18: Ballon der Übungsziele – Tropfenform mit Bahnen (glatt schattiert), Mitte im Ursprung, Radius r */
export function balloonGeometry(r: number): THREE.BufferGeometry {
  const prof: [number, number][] = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14, a = -Math.PI / 2 + t * Math.PI;
    const rr = Math.cos(a) * (1 - 0.32 * Math.max(0, -Math.sin(a))) + 0.0001;
    prof.push([rr * r, Math.sin(a) * r * 1.12]);
  }
  const g = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 16);
  // Bahnen: jede zweite Bahn etwas dunkler (Vertex-Farbe)
  const P = g.attributes.position, col = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) {
    const a = Math.atan2(P.getZ(i), P.getX(i)), k = Math.floor(((a + Math.PI) / (Math.PI * 2)) * 8 + 0.0001) % 2 ? 0.86 : 1;
    col.set([k, k, k], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** Leuchtspur entlang +X (Kopf bei x = head, Schweif bis x = −tail): zwei gekreuzte Bänder, Vertex-Farbe = Helligkeit */
export function tracerGeometry(tail: number, head: number, w: number, bright: readonly number[] = [0, 0.45, 1, 0.9]): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [];
  const xs = [-tail, -tail * 0.4, head * 0.3, head];
  for (const rot of [0, Math.PI / 2]) {
    const c = Math.cos(rot), s = Math.sin(rot);
    for (let i = 0; i < xs.length - 1; i++) for (const [a, b] of [[-1, 0], [0, 1]]) {
      // Streifen quer: Rand (Helligkeit 0) → Mitte (voll)
      const wa = a * w * (i === xs.length - 2 ? 0.7 : 1), wb = b * w * (i === xs.length - 2 ? 0.7 : 1);
      const P = (x: number, q: number) => [x, q * c, q * s];
      const ka = a === 0 ? 1 : 0, kb = b === 0 ? 1 : 0;
      const v = [[P(xs[i], wa), bright[i] * ka], [P(xs[i], wb), bright[i] * kb], [P(xs[i + 1], wb), bright[i + 1] * kb], [P(xs[i + 1], wa), bright[i + 1] * ka]] as const;
      for (const t of [0, 1, 2, 0, 2, 3]) { pos.push(...v[t][0]); const k = v[t][1]; col.push(k, k, k); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
/** Lichtstern: drei gekreuzte, beidseitig auslaufende Bänder (Durchmesser d) – kleine Funken und Glutstücke ohne Grundform */
export function sparkStar(d: number): THREE.BufferGeometry {
  const a = tracerGeometry(d * 0.5, d * 0.5, d * 0.12, [0, 0.8, 0.8, 0]), b = a.clone().rotateZ(Math.PI / 2), c = a.clone().rotateY(Math.PI / 2);
  const pos: number[] = [], col: number[] = [];
  for (const g of [a, b, c]) { pos.push(...(g.attributes.position.array as Float32Array)); col.push(...(g.attributes.color.array as Float32Array)); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
export const tracerMaterial = (c: string) => new THREE.MeshBasicMaterial({ color: c, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });

export function fxArt() {
  return { cfg: ART.fx, particleSprites, chunkPieces, crystalMaterial, mistMaterial, shardGeometry, gemGeometry, shadedGem, lampGeometry, balloonGeometry, tracerGeometry, sparkStar, tracerMaterial, cells: FX_CELLS };
}
