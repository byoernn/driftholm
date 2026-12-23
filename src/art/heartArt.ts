import * as THREE from 'three/webgpu';
import { Kit, bevelCyl, lathe, taperTube } from './kit';
import { atlasMaterial, toAtlas } from './atlas';
import { band, fieldstone } from './buildingArt';
import { ART_STATS, tris } from './config';
import { TUNING } from '../config/tuning';
import { attribute, cameraPosition, float, floor, fract, materialEmissive, mix, modelWorldMatrixInverse, normalize, normalLocal, positionLocal, pow, reflect, refract, sin, smoothstep, time, vec3, vec4 } from 'three/tsl';

/**
 * M8 Runde 4 – Herzstein „Krone im Steinring“ (eigener Entwurf). Eigene Form, weil ein gestufter Feldstein-Sockel, aus dem vier
 * geschmiedete Klauen wie eine offene Krone aufsteigen und einen großen, unregelmäßig facettierten Kristall über einer
 * Messingschale halten, die stärkste, höchste Silhouette der Insel ergibt – Mittelpunkt und Ziel aller Angriffe auf einen Blick.
 * Wurzeln greifen über den Sockel ins Gelände (das Herz gehört zur Insel). Maße lokal vor der Skalierung 0,82 der HeartView.
 */
export function heartArt() {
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
  k.add(bevelCyl(1.08, 0.18, 0.05, 24), 'stone', { pos: [0, 1.12, 0], tint: '#fff8ee', uv: 'box' });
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
  const base = new THREE.Mesh(g, atlasMaterial());
  base.castShadow = base.receiveShadow = true;

  // Kristall: großer, unregelmäßig facettierter Hauptkristall und drei kleine Nebenkristalle am Fuß
  const pos: number[] = [];
  const crystal = (prof: [number, number][], segs: number, seed: number, m: THREE.Matrix4) => {
    const lg = lathe(prof, segs).toNonIndexed();
    const P = lg.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i);
      // Zitterung je Ort (gleiche Ecken bleiben verbunden)
      const h = Math.sin(Math.round(v.x * 97) * 12.9898 + Math.round(v.y * 97) * 78.233 + Math.round(v.z * 97) * 37.719 + seed) * 43758.5453;
      const j = (h - Math.floor(h)) - 0.5;
      const rr = Math.hypot(v.x, v.z);
      if (rr > 1e-3) { v.x *= 1 + j * 0.22; v.z *= 1 + j * 0.22; }
      v.y += j * 0.08;
      v.applyMatrix4(m);
      pos.push(v.x, v.y, v.z);
    }
    lg.dispose();
  };
  crystal([[0, -1.02], [0.46, -0.66], [0.66, -0.3], [0.63, 0.18], [0.56, 0.66], [0.3, 1.04], [0, 1.32]], 8, 1, new THREE.Matrix4().makeRotationY(0.3));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.6;
    const m = new THREE.Matrix4().makeRotationY(-a).premultiply(new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.42, -0.62, Math.sin(a) * 0.42));
    m.multiply(new THREE.Matrix4().makeRotationZ(-0.55)).multiply(new THREE.Matrix4().makeScale(0.32, 0.36, 0.32));
    crystal([[0, -0.6], [0.5, -0.2], [0.45, 0.45], [0, 1.0]], 5, 7 + i, m);
  }
  const stone = new THREE.BufferGeometry();
  stone.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  stone.computeVertexNormals();
  crystalEdges(stone);
  ART_STATS['herzstein'] = tris(g) + tris(stone);
  return { base, stone, stoneY: 2.88 };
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
  // Runde 9/10: Edelstein mit Tiefe statt Papierfacetten. Drei Schichten (Runde 10: mehr Facettenkontrast, Eck-Glanzpunkte, lichterer Rand):
  //  1. Facettenton je Fläche (gerundete Normale): dunkle Innenflächen bis Honig – die Facetten bleiben unterscheidbar;
  //  2. Glut im Inneren, an jeder Facette gebrochen (refract) und weich – sanfte Farbvariation innerhalb der Fläche;
  //  3. transluzenter Rand (Fresnel) in warmem Gold, dazu ein leichter Glanz der Oberfläche. Keine hellen Kantenlinien.
  const m = new THREE.MeshStandardNodeMaterial({ color: '#2a0e03', roughness: 0.16, metalness: 0, flatShading: true });
  const life = materialEmissive;
  const nL = normalize(normalLocal);
  const q = floor(nL.mul(9.0).add(0.5));
  const seed = fract(sin(q.dot(vec3(12.9898, 78.233, 37.719))).mul(437.5453));
  const camL = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz;
  const dir = normalize(positionLocal.sub(camL));
  const ndv = nL.dot(dir.negate()).max(0);
  const up = nL.y.mul(0.5).add(0.5);
  // 1. Facettenton
  // zweigeteilt: etwa ein Drittel dunkle Innenflächen, der Rest hell – klarer Kontrast von Facette zu Facette
  const tone = mix(float(0.03), float(1.0), smoothstep(float(0.4), float(0.75), seed)).add(up.mul(0.1));
  const deep = life.mul(vec3(0.05, 0.008, 0.002));
  const honey = life.mul(vec3(1.0, 0.74, 0.42));
  // zugewandte Flächen dunkler (man sieht ins Innere), schräge Flächen heller (Randlicht) – Tiefe statt Lack
  const facetCol = mix(deep, honey, tone.mul(float(1.15).sub(ndv.mul(0.5))));
  // Himmelsspiegelung je Facette (Oberfläche, kühl-hell), nur an nach oben spiegelnden Flächen
  const refl = reflect(dir, nL);
  const sky = vec3(0.95, 0.9, 0.8).mul(pow(refl.y.max(0), float(8.0))).mul(0.3);
  // 2. Glut: Blickstrahl an der Facette gebrochen, 0,35 m ins Innere (Kristallradius ~0,65); weicher Abstand zur Achse
  const dirR = refract(dir, nL, float(0.66));
  const inner = positionLocal.add(dirR.mul(0.35));
  const r2 = inner.x.mul(inner.x).add(inner.z.mul(inner.z));
  const band = smoothstep(float(-1.0), float(-0.1), inner.y).mul(float(1).sub(smoothstep(float(0.4), float(1.4), inner.y)));
  const glow = pow(float(1).sub(r2.mul(7.0)).max(0), float(1.6)).mul(band);
  // je Facette anders stark gebrochen (Sitz der Glut wandert von Fläche zu Fläche) – sonst wirkt die Glut wie eine Lackschicht
  const hot = vec3(1.0, 0.86, 0.6).mul(life.x);
  const ember = mix(life.mul(vec3(1.0, 0.5, 0.12)), hot, glow).mul(glow).mul(seed.mul(0.8).add(0.35)).mul(0.45);
  // 3. transluzenter Rand
  const fres = pow(float(1).sub(ndv), float(2.0));
  const rim = life.mul(vec3(1.0, 0.8, 0.52)).mul(fres).mul(0.45);
  // Runde 10: klare Glanzpunkte an Facettenecken – nur wo die Facette das Oberlicht zur Kamera spiegelt (ein, zwei Punkte, keine Linien)
  const b = attribute('bary', 'vec3');
  const corner = smoothstep(float(0.84), float(0.97), b.x.max(b.y).max(b.z));
  const sel = pow(refl.dot(normalize(vec3(0.35, 0.85, 0.4))).max(0), float(10.0));
  const spark = vec3(1.0, 0.95, 0.85).mul(corner).mul(sel).mul(1.8);
  const glint = smoothstep(float(0.92), float(1.0), sin(time.mul(0.8).add(seed.mul(40.0))).mul(0.5).add(0.5));
  m.emissiveNode = facetCol.mul(0.62).add(sky).add(spark).add(ember).add(rim).add(life.mul(vec3(1.0, 0.8, 0.5)).mul(glint).mul(0.25));
  m.name = 'art:herzkristall';
  return m;
}
