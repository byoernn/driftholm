import { cachedGeos, geoKey } from './geoCache';
import * as THREE from 'three/webgpu';
import { Kit, bevelCyl, lathe, taperTube } from './kit';
import { atlasMaterial, toAtlas } from './atlas';
import { band, fieldstone } from './buildingArt';
import { ART_RUNTIME, ART_STATS, tris } from './config';
import { TUNING } from '../config/tuning';
import { attribute, cameraPosition, float, floor, fract, fwidth, materialEmissive, mix, mx_noise_float, modelWorldMatrixInverse, normalize, normalLocal, positionLocal, pow, reflect, refract, sin, smoothstep, time, vec3, vec4 } from 'three/tsl';

/**
 * M8 Runde 4 – Herzstein „Krone im Steinring“ (eigener Entwurf). Eigene Form, weil ein gestufter Feldstein-Sockel, aus dem vier
 * geschmiedete Klauen wie eine offene Krone aufsteigen und einen großen, unregelmäßig facettierten Kristall über einer
 * Messingschale halten, die stärkste, höchste Silhouette der Insel ergibt – Mittelpunkt und Ziel aller Angriffe auf einen Blick.
 * Wurzeln greifen über den Sockel ins Gelände (das Herz gehört zur Insel). Maße lokal vor der Skalierung 0,82 der HeartView.
 */
export function heartArt() {
  // Runde 13: Geometrie-Cache (IndexedDB)
  const g = cachedGeos(geoKey('heart', ART_RUNTIME.touch), ['base', 'stone'] as const, heartBuild);
  const base = new THREE.Mesh(g.base, atlasMaterial());
  base.castShadow = base.receiveShadow = true;
  ART_STATS['herzstein'] = tris(g.base) + tris(g.stone);
  return { base, stone: g.stone, stoneY: 2.88 };
}

function heartBuild() {
  const k = new Kit(301);
  // Sockel: Kern (Mauerwerk aus der Textur), Lage 1 grobe Feldsteine, Lage 2 behauene Steine, Deckplatte
  k.add(lathe([[0, -0.3], [1.58, -0.3], [1.52, 0.45], [1.28, 0.55], [1.22, 0.95], [1.05, 1.05], [0, 1.05]], 18), 'stone', { uv: 'cyl', tint: '#d8ccbc' });
  const n1 = 10;
  for (let i = 0; i < n1; i++) {
    const a = (i / n1) * Math.PI * 2 + k.rnd() * 0.15;
    fieldstone(k, Math.cos(a) * 1.5, 0.2, Math.sin(a) * 1.5, 0.82 + k.rnd() * 0.2, 0.55, 0.55, -a + Math.PI / 2);
  }
  const n2 = 8;
  for (let i = 0; i < n2; i++) {
    const a = ((i + 0.5) / n2) * Math.PI * 2;
    fieldstone(k, Math.cos(a) * 1.2, 0.76, Math.sin(a) * 1.2, 0.86, 0.42, 0.4, -a + Math.PI / 2, 'stone', '#fff4e6');
  }
  k.add(bevelCyl(1.08, 0.18, 0.05, 24), 'stoneBlock', { pos: [0, 1.12, 0], tint: '#fff8ee', uv: 'box' });
  k.add(band(1.07, 0.05, 0.025, 32), 'brass', { pos: [0, 1.17, 0], uv: 'cyl' });
  // Glimmfugen in der Deckplatte (warmer Akzent, fest)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    k.add(new THREE.BoxGeometry(0.05, 0.03, 0.32), 'glow', { pos: [Math.cos(a) * 0.86, 1.215, Math.sin(a) * 0.86], rot: [0, -a + Math.PI / 2, 0], tint: '#ffb44a', vary: 0, occlude: false });
  }
  // Fassung: Messingschale
  k.add(lathe([[0, 1.2], [0.55, 1.2], [0.72, 1.42], [0.8, 1.6], [0.72, 1.63], [0.56, 1.46], [0, 1.4]], 18), 'brass', { uv: 'cyl' });
  // Krone: vier geschmiedete Klauen (Eisen), Messingbünde, oberer Ring
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const c = Math.cos(a), s = Math.sin(a);
    const pr: [number, number][] = [[0.95, 1.18], [1.26, 1.95], [1.32, 2.78], [1.12, 3.58], [0.74, 4.22], [0.44, 4.56]];
    const path = pr.map(([r, y]) => new THREE.Vector3(c * r, y, s * r));
    k.add(taperTube(path, [0.14, 0.13, 0.12, 0.1, 0.07, 0.035], 6), 'brass', { uv: 'keep', tint: '#fff4e0' });
    k.add(lathe([[0, -0.08], [0.09, -0.02], [0.05, 0.1], [0, 0.16]], 6), 'brass', { pos: [c * 0.44, 4.56, s * 0.44], occlude: false });
    for (const [rr, yy] of [[1.29, 2.3], [1.13, 3.55]] as const) k.add(band(0.12, 0.12, 0.035, 8), 'iron', { pos: [c * rr, yy, s * rr], uv: 'cyl', occlude: false });
    // Fuß der Klaue: Eisenschuh auf der Deckplatte
    k.add(lathe([[0, 0], [0.2, 0], [0.16, 0.14], [0, 0.16]], 6), 'iron', { pos: [c * 0.95, 1.17, s * 0.95] });
  }
  k.add(band(1.08, 0.06, 0.03, 28), 'brass', { pos: [0, 3.6, 0], uv: 'cyl', occlude: false });
  // Wurzeln: greifen über den Sockel ins Gelände (nicht zum Steuerpult hin)
  const helmA = Math.atan2(TUNING.travel.helm.z, TUNING.travel.helm.x);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.1;
    const d = Math.atan2(Math.sin(a - helmA), Math.cos(a - helmA));
    if (Math.abs(d) < 0.55) continue;
    const pts: THREE.Vector3[] = [];
    for (let j = 0; j <= 5; j++) {
      const t = j / 5;
      const r = 1.45 + t * 0.95, y = 0.32 - t * 0.5 + Math.sin(t * 3.1) * 0.06;
      const aa = a + Math.sin(t * 2.3 + i) * 0.18;
      pts.push(new THREE.Vector3(Math.cos(aa) * r, y, Math.sin(aa) * r));
    }
    k.add(taperTube(pts, [0.2, 0.18, 0.15, 0.11, 0.08, 0.04], 5), 'bark', { uv: 'keep', tint: '#e8d4bc' });
  }
  const g = toAtlas(k.finish({ ground: 0 }));

  // Runde 11: geschliffener Kristall mit wenigen großen, ebenen Facetten (Citrin/Topas): unregelmäßiges Sechseck als Säule
  // (obere Ringe gleichmäßig skaliert ⇒ jede Seitenfläche bleibt eben), oben schiefe Spitze, unten kurze Gegenspitze.
  // Keine Zitterung je Ecke mehr – geteilte Dreiecke liegen in einer Ebene und haben dieselbe Normale (keine Papierfalten).
  const pos: number[] = [];
  const tri = (m: THREE.Matrix4, ...p: THREE.Vector3[]) => { for (const v of p) { const w = v.clone().applyMatrix4(m); pos.push(w.x, w.y, w.z); } };
  const gem = (radii: number[], rings: [number, number][], apexTop: THREE.Vector3, apexBot: THREE.Vector3, m: THREE.Matrix4) => {
    const n = radii.length;
    const ring = (k: number) => radii.map((r, i) => { const a = (i / n) * Math.PI * 2; return new THREE.Vector3(Math.cos(a) * r * rings[k][1], rings[k][0], Math.sin(a) * r * rings[k][1]); });
    const R = rings.map((_, k) => ring(k));
    for (let k = 0; k < R.length - 1; k++) for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a0 = R[k][i], a1 = R[k][j], b0 = R[k + 1][i], b1 = R[k + 1][j];
      tri(m, a0, b1, a1); tri(m, a0, b0, b1);
    }
    const top = R[R.length - 1], bot = R[0];
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(m, top[i], apexTop, top[j]); tri(m, bot[i], bot[j], apexBot); }
  };
  gem([0.62, 0.56, 0.66, 0.58, 0.64, 0.55], [[-0.5, 0.9], [0.62, 0.82]], new THREE.Vector3(0.05, 1.34, -0.03), new THREE.Vector3(-0.02, -1.02, 0.02), new THREE.Matrix4().makeRotationY(0.3));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.6;
    const m = new THREE.Matrix4().makeRotationY(-a).premultiply(new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.42, -0.62, Math.sin(a) * 0.42));
    m.multiply(new THREE.Matrix4().makeRotationZ(-0.55)).multiply(new THREE.Matrix4().makeScale(0.32, 0.36, 0.32));
    gem([0.5, 0.45, 0.52, 0.47, 0.5, 0.44], [[-0.3, 1], [0.45, 0.92]], new THREE.Vector3(0.03, 1.0, 0), new THREE.Vector3(0, -0.6, 0), m);
  }
  const stone = new THREE.BufferGeometry();
  stone.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  stone.computeVertexNormals();
  crystalEdges(stone);
  return { base: g, stone };
}

/**
 * Runde 5 – Kristall-Material: inneres Leuchten (Kern hell, Rand dunkler und farbig), Farbverlauf von tiefer Glut unten zu
 * hellem Licht oben, Facettenreflexe (einzelne Flächen blitzen nacheinander auf). Die Lebensfarbe kommt unverändert über
 * `emissive`/`emissiveIntensity` der HeartView (materialEmissive) und bleibt das Signal.
 */
/**
 * Runde 6 – Facettenkanten für das Kantenlicht: je Dreieck Baryzentrik (`bary`) und Maske (`emask`, 1 = echte Kante gegenüber
 * der Ecke, 0 = Diagonale in einer fast ebenen Facette). Nachbarn über gerundete Eckpunkte.
 */
function crystalEdges(g: THREE.BufferGeometry) {
  const P = g.attributes.position, n = P.count / 3;
  const key = (i: number) => `${Math.round(P.getX(i) * 1e3)},${Math.round(P.getY(i) * 1e3)},${Math.round(P.getZ(i) * 1e3)}`;
  const nrm: THREE.Vector3[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const edges = new Map<string, number[]>();
  for (let t = 0; t < n; t++) {
    a.fromBufferAttribute(P, 3 * t); b.fromBufferAttribute(P, 3 * t + 1); c.fromBufferAttribute(P, 3 * t + 2);
    nrm.push(b.clone().sub(a).cross(c.clone().sub(a)).normalize());
    for (let e = 0; e < 3; e++) {
      const k1 = key(3 * t + (e + 1) % 3), k2 = key(3 * t + (e + 2) % 3);
      const k = k1 < k2 ? k1 + '|' + k2 : k2 + '|' + k1;
      (edges.get(k) ?? edges.set(k, []).get(k)!).push(t);
    }
  }
  const bary = new Float32Array(P.count * 3), mask = new Float32Array(P.count * 3);
  for (let t = 0; t < n; t++) {
    for (let e = 0; e < 3; e++) {
      bary[(3 * t + e) * 3 + e] = 1;
      const k1 = key(3 * t + (e + 1) % 3), k2 = key(3 * t + (e + 2) % 3);
      const nb = edges.get(k1 < k2 ? k1 + '|' + k2 : k2 + '|' + k1)!.find((q) => q !== t);
      const real = nb === undefined || nrm[nb].dot(nrm[t]) < Math.cos(0.2) ? 1 : 0;
      for (let v = 0; v < 3; v++) mask[(3 * t + v) * 3 + e] = real;
    }
  }
  g.setAttribute('bary', new THREE.BufferAttribute(bary, 3));
  g.setAttribute('emask', new THREE.BufferAttribute(mask, 3));
}

/**
 * Kristall-Material (Runde 5, Runde 6 vertieft): Facetten deutlich unterschiedlich hell (Brechung), innerer Kern mit Parallaxe
 * (leuchtende Säule im Inneren, verschiebt sich beim Umschauen), Kantenlicht an echten Facettenkanten, Verlauf von tiefer Glut unten
 * zu hellem Licht oben, einzelne Facetten blitzen auf. Die Lebensfarbe kommt über `emissive`/`emissiveIntensity` der HeartView
 * (materialEmissive) und färbt Kern, Kanten und Körper – sie bleibt das Signal.
 */
export function heartStoneMaterial() {
  // Runde 11: geschliffener Edelstein (Citrin/Topas) statt Facetten-Farbspiel. Runde 12: Kern kleiner und gedämpft, an den
  // Facetten gebrochen (springt an den Kanten), mit Rissflächen und Einschlüssen; Facettenkanten als feine Glanzlinien nur dort,
  // wo die Sonne spiegelt. Licht entsteht im Shader:
  //  1. Körper: Lebensfarbe, gedämpft, sanfter Verlauf innerhalb jeder Facette (Höhe, Achsabstand) und Helligkeit je Facette;
  //  2. Glutkern mit Parallaxe: der an der Facette gebrochene Blickstrahl wird mit einem inneren Ellipsoid geschnitten (nächster
  //     Abstand), dazu ein kleiner Versatz je Facette – der Kern zerfällt an den Kanten in versetzte Stücke wie in echtem Schliff;
  //  3. Risse und Einschlüsse: Nullflächen eines 3D-Rauschens entlang des gebrochenen Strahls (hell, wo sie den Kern schneiden),
  //     dunkle Punkte als Einschlüsse;
  //  4. Fresnel-Rand, Umgebungsglanz je Facette, Kanten-Glanzlinien (Baryzentrik + Kantenmaske aus crystalEdges, Breite in Pixeln).
  // Kosten: vier Rauschabfragen je Pixel auf einer kleinen Fläche, kein Zusatz-Durchgang (Touch-tauglich).
  const m = new THREE.MeshStandardNodeMaterial({ color: '#1a0802', roughness: 0.12, metalness: 0, flatShading: true });
  // Himmels-Spiegelung des Standardlichts gedämpft: sonst wirken schräge Facetten pastellig statt farbig
  m.envMapIntensity = 0.25;
  const life = materialEmissive;
  const nL = normalize(normalLocal);
  const q = floor(nL.mul(5.0).add(0.5));
  const seed = fract(sin(q.dot(vec3(12.9898, 78.233, 37.719))).mul(437.5453));
  const seed2 = fract(seed.mul(17.31));
  const camL = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz;
  const dir = normalize(positionLocal.sub(camL));
  const ndv = nL.dot(dir.negate()).max(0);
  // 1. Körper mit Verlauf in der Facette
  const y01 = smoothstep(float(-1.0), float(1.3), positionLocal.y);
  const rad = positionLocal.x.mul(positionLocal.x).add(positionLocal.z.mul(positionLocal.z)).sqrt();
  const grad = y01.mul(0.5).add(rad.mul(0.45)).add(seed.mul(0.35)).sub(ndv.mul(0.3));
  const body0 = mix(life.mul(vec3(0.3, 0.08, 0.012)), life.mul(vec3(1.0, 0.62, 0.22)), grad.clamp(0, 1)).mul(0.5);
  // 2. Glutkern (Parallaxe): Ellipsoid a = 0,17 (quer), b = 0,48 (hoch) um y = 0,12, je Facette versetzt
  const dirR = refract(dir, nL, float(0.6));
  const off = vec3(seed.sub(0.5).mul(0.5), seed2.sub(0.5).mul(0.35), seed2.sub(seed).mul(0.4));
  const P = vec3(positionLocal.x.div(0.17), positionLocal.y.sub(0.12).div(0.48), positionLocal.z.div(0.17)).add(off);
  const D = vec3(dirR.x.div(0.17), dirR.y.div(0.48), dirR.z.div(0.17));
  const tc = P.dot(D).negate().div(D.dot(D)).max(0);
  const c = P.add(D.mul(tc));
  const m2 = c.dot(c);
  // Rauschen entlang des gebrochenen Strahls: formt den Kern unregelmäßig (Glutsplitter statt Lichtfleck) und liefert die Risse
  const Q = positionLocal.add(dirR.mul(0.3));
  const nz = mx_noise_float(Q.mul(2.6));
  const nz2 = mx_noise_float(Q.mul(4.3).add(1.3));
  const mm = m2.add(nz2.mul(0.35));
  const core = float(1).sub(smoothstep(float(-0.1), float(0.9), mm));
  const halo = float(1).sub(smoothstep(float(0.0), float(3.0), m2)).mul(0.12);
  const coreCol = mix(life.mul(vec3(1.0, 0.4, 0.05)), life.mul(vec3(1.0, 0.66, 0.25)), core.mul(core)).mul(core.mul(core).mul(0.42).add(halo));
  // 3. Risse: Nullflächen des Rauschens, nur in Bruchstücken (drittes Rauschen blendet Teile aus) – einzelne Risse statt Marmor;
  //    Einschlüsse als dunkle Punkte
  const speck = smoothstep(float(0.5), float(0.62), mx_noise_float(Q.mul(8.5).add(3.7)));
  const crack = float(1).sub(smoothstep(float(0.0), float(0.035), nz.abs())).mul(smoothstep(float(0.1), float(0.4), mx_noise_float(Q.mul(2.3).add(9.1))));
  const crackCol = life.mul(vec3(1.0, 0.72, 0.38)).mul(crack).mul(core.mul(0.8).add(halo.mul(4)).add(0.12));
  const body = body0.mul(float(1).sub(speck.mul(0.4)));
  // 4. Fresnel-Rand, Umgebungsglanz, Kanten-Glanzlinien
  const fres = pow(float(1).sub(ndv), float(3.0));
  const refl = reflect(dir, nL);
  const env = mix(vec3(1.0, 0.82, 0.58), vec3(0.8, 0.86, 1.0), smoothstep(float(-0.1), float(0.8), refl.y));
  const sky = smoothstep(float(-0.3), float(0.9), refl.y);
  const rim = life.mul(vec3(1.0, 0.75, 0.4)).mul(fres).mul(0.3).add(env.mul(fres).mul(0.1));
  const be = attribute('bary', 'vec3').add(float(1).sub(attribute('emask', 'vec3')));
  const ed = be.x.min(be.y).min(be.z);
  const line = float(1).sub(smoothstep(float(0.0), fwidth(ed).mul(0.9), ed));
  const sunL = normalize(modelWorldMatrixInverse.mul(vec4(-0.55, 0.42, -0.72, 0)).xyz);
  const hv = normalize(sunL.sub(dir));
  // Kante fängt das Licht nur stückweise: Glanz wandert langsam an der Kante entlang (Funkeln statt Umriss)
  const travel = smoothstep(float(0.55), float(0.95), sin(positionLocal.dot(vec3(6.1, 9.3, 4.7)).add(time.mul(0.7))));
  const glint = pow(nL.dot(hv).max(0), float(48)).mul(travel);
  const edgeCol = vec3(1.0, 0.94, 0.82).mul(line.mul(glint).mul(1.4));
  m.emissiveNode = body.mul(sky.mul(0.8).add(0.55)).add(coreCol).add(crackCol).add(rim).add(edgeCol);
  m.name = 'art:herzkristall';
  return m;
}
