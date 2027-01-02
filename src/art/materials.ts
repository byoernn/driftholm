import * as THREE from 'three/webgpu';
import { positionWorld, mix, normalWorld, smoothstep, texture, uv, vec2, vec3, float, positionLocal, attribute, time, sin, cos, fract, hash, floor, uniform, abs, normalMap, cameraPosition, normalLocal, transformNormalToView, vertexColor, pow, normalFlat } from 'three/tsl';
import { ART } from './config';
import { wetDark, wetRough } from './mood';
import { tex, usesPainted, type TexKey } from './textures';
import type { MatKey } from './kit';

/**
 * M8 Materialien: je Werkstoff genau ein Material (geteilt von allen Modellen), Texturen gebacken (textures.ts),
 * Farbe/Verdeckung aus Vertex-Farben. Fels bekommt Moos auf nach oben zeigenden Flächen (Shader, keine zweite Geometrie).
 */

const cache = new Map<string, THREE.Material>();

function standard(key: TexKey, o: { metal?: boolean; side?: THREE.Side; normalScale?: number; envBoost?: number; alphaTest?: number } = {}) {
  const t = tex(key);
  const m = new THREE.MeshStandardMaterial({
    map: t.map, normalMap: t.normal, roughnessMap: t.orm, metalnessMap: t.orm, aoMap: t.orm,
    vertexColors: true, roughness: 1, metalness: o.metal ? 1 : 0, side: o.side ?? THREE.FrontSide,
  });
  m.normalScale.setScalar(o.normalScale ?? 1);
  m.aoMapIntensity = 1;
  if (o.alphaTest) m.alphaTest = o.alphaTest;
  m.name = `art:${key}`;
  // Runde 24b: gemalte Kachel außerhalb des Atlas – Zielhelligkeit bei der Bezugs-Vertex-Farbe (linear, ohne Stauchung)
  const c = ART.painted.cells[key];
  if (usesPainted(key) && c) m.color.setScalar(c[1] / c[0]);
  return m;
}

/**
 * Runde 24b: Fels dreiseitig projiziert (Lage im Modellraum, drei Ebenen nach der Normalen gewichtet). Vorher lief die Kachel über
 * Zylinder-UVs (Umfangswinkel, Höhe): An flachen Kegelflanken und schmalen Zapfen wurde sie stark gestreckt bzw. gestaucht – das
 * gab die holzartigen waagerechten Striemen. Jetzt bleibt der gemalte Fels überall im Maßstab 1 : ART.tile.rock, die Lagen der
 * Kachel liegen waagerecht wie gemalt.
 */
function triRock(r: ReturnType<typeof tex>, nrm = true) {
  const RK = ART.painted.rock;
  const p = positionLocal.mul(1 / RK.scale), n = normalLocal;
  const w0 = pow(abs(n), vec3(4, 4, 4)), w = w0.div(w0.x.add(w0.y).add(w0.z));
  const ux = p.zy, uy = p.xz, uz = p.xy;
  // Runde 24c: feine Kachelstreifen zurücknehmen (Kontrast um den Kachelmittelwert), die groben Lagen kommen aus den Schichtfarben
  const c0 = texture(r.map, ux).rgb.mul(w.x).add(texture(r.map, uy).rgb.mul(w.y)).add(texture(r.map, uz).rgb.mul(w.z));
  const c = mix(vec3(0.171, 0.142, 0.122), c0, RK.fine);
  if (!nrm) return { c, n: null, orm: null };
  const t = (u: typeof ux) => texture(r.normal, u).xyz.mul(2).sub(1);
  const tx = t(ux), ty = t(uy), tz = t(uz);
  // Tangenten-Normale je Ebene in Modellachsen (Vorzeichen der Gegenseite vernachlässigt – Fels spiegelt unauffällig)
  const k = ART.painted.rock.normal;
  const d = vec3(0, tx.y, tx.x).mul(w.x).add(vec3(ty.x, 0, ty.y).mul(w.y)).add(vec3(tz.x, tz.y, 0).mul(w.z)).mul(k);
  const orm = texture(r.orm, ux).rgb.mul(w.x).add(texture(r.orm, uy).rgb.mul(w.y)).add(texture(r.orm, uz).rgb.mul(w.z));
  // Runde 24c: Bruchflächen – Anteil der Flächennormale der Geometrie (Facetten der Schichtblöcke lesbar)
  return { c, n: mix(transformNormalToView(n.add(d).normalize()), normalFlat, RK.facet).normalize(), orm };
}

/**
 * Runde 24b: Schichtfarbe der Vertex-Farben auf die gemalte Kachel abgestimmt (ersetzt die pauschale Aufhellung ×1,7):
 * Farbton nur mit Anteil tintKeep, Helligkeit relativ zu ref und mit Exponent lumK gestaucht – die Lagen bleiben lesbar,
 * dunkle Lagen drücken die Kachel nicht mehr ins Schwarze.
 */
function bandNorm(vc: any) {
  const R = ART.painted.rock;
  const l = vc.dot(vec3(0.2126, 0.7152, 0.0722)).max(0.02);
  const hue = mix(vec3(l, l, l), vc, R.tintKeep).div(l);
  return hue.mul(pow(l.div(R.ref), float(R.lumK)));
}

/** Fels der Inselunterseite: Schichtfels, auf Absätzen (Normale nach oben) Moos/Gras. */
function rockMaterial(debris = false) {
  const r = tex('rock'), g = tex('grass');
  const pr = usesPainted('rock'), pg = usesPainted('grass');
  const m = new THREE.MeshStandardNodeMaterial({ vertexColors: !pr, roughness: 1, metalness: 0 });
  // Trümmer/Felsblöcke: `rocky` (0..1) dämpft das Moos (Blöcke sollen als Stein lesbar bleiben)
  // Runde 5: Moos fleckig und schon auf schrägen Flächen (aus der Ferne als grüne Kappen lesbar), satter als das Gras
  const pw = positionWorld;
  const patch = sin(pw.x.mul(0.9).add(sin(pw.z.mul(0.7)).mul(1.8))).mul(sin(pw.z.mul(0.8).add(pw.y.mul(1.7)))).mul(0.5).add(0.5);
  const up = smoothstep(float(0.28), float(0.7), normalWorld.y.add(patch.mul(0.25)));
  const moss = up.mul(debris ? float(1).sub(attribute('rocky', 'float')) : float(1));
  if (pr) {
    // Runde 24b: gemalter Fels dreiseitig, Schichtfarbe abgestimmt; helle Bruchkanten: Lippen der Lagen (leicht nach oben zeigend)
    const T = triRock(r);
    const vc = vertexColor().rgb;
    const lip = smoothstep(float(0.02), float(0.2), normalWorld.y).mul(float(1).sub(up)).mul(ART.painted.rock.lip);
    const rockC = T.c.mul(bandNorm(vc)).mul(lip.add(1));
    const grassC = texture(g.map, positionLocal.xz.mul(1 / 3.2)).rgb.mul(pg ? mix(vec3(0.78, 0.9, 0.66), vec3(0.95, 1.0, 0.85), patch) : mix(vec3(0.62, 0.82, 0.5), vec3(0.85, 0.95, 0.7), patch)).mul(vc);
    m.colorNode = mix(rockC, grassC, moss).mul(wetDark);
    m.normalNode = T.n!;
    m.roughnessNode = T.orm!.g;
    m.aoNode = T.orm!.r;
  } else {
    const rockC = texture(r.map, uv());
    const grassC = texture(g.map, positionLocal.xz.mul(1 / 3.2)).rgb.mul(pg ? mix(vec3(0.78, 0.9, 0.66), vec3(0.95, 1.0, 0.85), patch) : mix(vec3(0.62, 0.82, 0.5), vec3(0.85, 0.95, 0.7), patch));
    m.colorNode = mix(rockC.rgb, grassC, moss).mul(wetDark);
    m.normalMap = r.normal;
    m.roughnessMap = r.orm;
    m.aoMap = r.orm;
  }
  m.name = 'art:rock';
  return m;
}

/** Oberseite der Insel: Wiese, an steilen Hängen und Rippen tritt der Fels hervor (Steigung aus der Normalen, Felsrücken über das Attribut `rocky`). */
function terrainMaterial() {
  const g = tex('grass'), r = tex('rock');
  const pg = usesPainted('grass'), pr = usesPainted('rock');
  const m = new THREE.MeshStandardNodeMaterial({ vertexColors: !pr, roughness: 1, metalness: 0 });
  const steep = float(1).sub(smoothstep(float(0.82), float(0.93), normalWorld.y)).max(attribute('rocky', 'float'));
  // Runde 16: Mit der weiteren Kamera (M10) sieht man mehr Boden. Eine einzige Abtastung zeigte die gerichteten Pinselstriche überall
  // gleich ausgerichtet (wirkte wie Bewegungsunschärfe) und große Flächen gleichförmig. Darum zwei Abtastungen (zweite gedreht
  // und skaliert), überblendet nach einem großräumigen Muster, dazu Großflecken (trockener / satter) aus derselben Textur
  // weit vergrößert. Vier Texturzugriffe, kein Rauschen im Shader.
  const u0 = uv();
  const u1 = vec2(u0.x.mul(0.62).sub(u0.y.mul(0.79)), u0.x.mul(0.79).add(u0.y.mul(0.62))).mul(0.71).add(vec2(0.31, 0.57));
  // Runde 24: Schwellen der Großflecken auf die mittlere Leuchtdichte der Wiese bezogen (gemalt 0,234, alt 0,216)
  const LUM = vec3(0.3, 0.5, 0.2).mul(pg ? 0.216 / ART.painted.grassLum : 1);
  const macroA = texture(g.map, u0.mul(0.043).add(vec2(0.2, 0.7))).rgb.dot(LUM);
  const macroB = texture(g.map, u1.mul(0.061).add(vec2(0.5, 0.1))).rgb.dot(LUM);
  const wAB = smoothstep(float(0.17), float(0.26), macroA);
  const grassC0 = mix(texture(g.map, u0).rgb, texture(g.map, u1).rgb, wAB);
  const dry = smoothstep(float(0.215), float(0.29), macroB), lush = smoothstep(float(0.2), float(0.15), macroB);
  // gemalt: trockene/satte Großflecken halb so stark (die Kachel hat eigene Stroh- und Erdflecken)
  const GT = ART.painted.grassTint, NR = ART.painted.near;
  const dryC = pg ? vec3(1.04, 1.02, 0.96) : vec3(1.12, 1.04, 0.78), lushC = pg ? vec3(0.92, 0.99, 0.92) : vec3(0.82, 0.95, 0.8);
  /*
   * Runde 24b: Nahbereichs-Detailschicht (Slot `grassNear`, später die Kachel `gras-nah`): eigene Halmkachel in Weltmaß
   * (ART.tile.grassNear), relativ zu ihrem Mittelwert als Farbmodulation der Makro-Wiese (die 4,5-m-Kachel bleibt die Makrofarbe);
   * bis NR.fade[0] m voll, bis NR.fade[1] m ausgeblendet. Messung: Die Unschärfe im Nahbereich kommt von der Texeldichte der
   * Makrokachel (114 px/m gegen 270–600 Bildpunkte/m bei 1,5–3 m Abstand im Hochformat), nicht von WebP oder der Filterung.
   */
  const gn = tex('grassNear');
  const dist = positionWorld.sub(cameraPosition).length();
  const near = smoothstep(float(NR.fade[1]), float(NR.fade[0]), dist);
  const un = u0.mul(ART.tile.grass / ART.tile.grassNear);
  const NM = usesPainted('grassNear') ? NR.mean : NR.meanProc;
  const dC = texture(gn.map, un).rgb.div(vec3(NM[0], NM[1], NM[2]));
  const detail = mix(vec3(1, 1, 1), mix(vec3(1, 1, 1), dC, NR.k).max(0.2), near);
  const grassC = grassC0.mul(mix(mix(vec3(1, 1, 1), dryC, dry), lushC, lush)).mul(detail).mul(pg ? vec3(GT[0], GT[1], GT[2]) : vec3(1, 1, 1));
  const p = positionLocal;
  let rockC;
  if (pr) {
    // Runde 24b: Fels dreiseitig projiziert, Schichtfarbe abgestimmt (wie die Unterseite); ART.painted.rock.top als Faktor
    rockC = triRock(r, false).c.mul(bandNorm(vertexColor().rgb)).mul(ART.painted.rock.top);
  } else {
    // Fels: an Wänden seitlich projiziert, auf flachen Rücken von oben (zwei Abtastungen statt verzerrter Streifen)
    const rockSide = texture(r.map, vec2(p.x.add(p.z).mul(1 / ART.tile.rock), p.y.mul(1 / ART.tile.rock))).rgb;
    const rockTop = texture(r.map, p.xz.mul(1 / ART.tile.rock)).rgb;
    rockC = mix(rockSide, rockTop, smoothstep(float(0.7), float(0.92), normalWorld.y)).mul(vec3(0.98, 0.9, 0.8));
  }
  const gC = pr ? grassC.mul(vertexColor().rgb) : grassC;
  // Grundstimmung: nasser Boden (Wiese etwas, Fels deutlicher dunkler; Fels glänzt; mood.ts – neutral 1)
  m.colorNode = mix(gC.mul(wetDark.add(0.06).min(1)), rockC.mul(wetDark), steep);
  m.roughnessNode = texture(g.orm, u0).g.mul(mix(float(1), wetRough, steep));
  // Normale ebenso aus beiden Abtastungen (die gedrehte zurück in den Tangentenraum der ersten gedreht), dazu die Halme im Nahbereich
  const nA = texture(g.normal, u0).xyz.mul(2).sub(1), nB0 = texture(g.normal, u1).xyz.mul(2).sub(1);
  const nB = vec3(nB0.x.mul(0.62).add(nB0.y.mul(0.79)), nB0.x.mul(-0.79).add(nB0.y.mul(0.62)), nB0.z);
  const nN = texture(gn.normal, un).xyz.mul(2).sub(1);
  const nT = mix(nA, nB, wAB).add(vec3(nN.x, nN.y, 0).mul(near.mul(NR.normal).mul(float(1).sub(steep))));
  m.normalNode = normalMap(nT.normalize().mul(0.5).add(0.5));
  m.roughnessMap = g.orm;
  m.aoMap = g.orm;
  m.name = 'art:terrain';
  return m;
}

/**
 * Schwebende Trümmer: Wippen und langsames Drehen um den eigenen Drehpunkt im Vertex-Shader. Attribut `bob` = (Drehpunkt x, z,
 * Phase 0..1, Hub in m). Normalen werden nicht mitgedreht (Winkel < 5°).
 */
function bobbing(m: THREE.NodeMaterial) {
  const b = attribute('bob', 'vec4');
  const t = time.add(b.z.mul(6.283));
  const ang = sin(t.mul(0.31)).mul(b.w.mul(0.35));
  const p = positionLocal;
  const dx = p.x.sub(b.x), dz = p.z.sub(b.y);
  const c = cos(ang), s = sin(ang);
  m.positionNode = vec3(b.x.add(dx.mul(c).sub(dz.mul(s))), p.y.add(sin(t.mul(0.57)).mul(b.w)), b.y.add(dx.mul(s).add(dz.mul(c))));
  m.name += ':bob';
  return m;
}

export function artMaterial(key: MatKey, variant: 'crystal' | 'glut' = 'crystal', bob = false): THREE.Material {
  const id = (key === 'glow' ? `glow:${variant}` : key) + (bob ? ':bob' : '');
  let m = cache.get(id);
  if (m) return m;
  if (bob) {
    m = bobbing((key === 'rock' ? rockMaterial(true) : terrainMaterial()) as THREE.NodeMaterial);
    cache.set(id, m);
    return m;
  }
  switch (key) {
    case 'brass': m = standard('brass', { metal: true, normalScale: 0.8 }); break;
    case 'iron': m = standard('iron', { metal: true }); break;
    case 'canvas': m = standard('canvas', { side: THREE.DoubleSide, normalScale: 0.7 }); break;
    case 'leaves': m = standard('leaves', { normalScale: 0.5, side: THREE.DoubleSide, alphaTest: 0.5 }); break; // Runde 24b: Normalen zurückhaltend
    case 'rock': m = rockMaterial(); break;
    case 'terrain': m = terrainMaterial(); break;
    case 'stoneRough': m = standard('rock'); break;
    case 'stoneBlock': m = standard('block'); break;
    case 'glow': m = variant === 'glut'
      ? new THREE.MeshStandardMaterial({ color: '#ff8a3c', emissive: '#ff5a1c', emissiveIntensity: 1.2, roughness: 0.4 })
      : new THREE.MeshStandardMaterial({ color: '#8fd0f6', emissive: '#3f8fd0', emissiveIntensity: 0.9, roughness: 0.25 });
      break;
    default: m = standard(key as TexKey);
  }
  cache.set(id, m);
  return m;
}

/** Materialliste passend zu den Gruppen einer Kit-Geometrie */
export function artMaterials(keys: readonly MatKey[], variant: 'crystal' | 'glut' = 'crystal'): THREE.Material[] {
  return keys.map((k) => artMaterial(k, variant));
}

let stream: THREE.Material | null = null;
/** Rinnsal: helles, durchscheinendes Band, Streifen laufen nach unten, Rand und Ende blenden aus (keine Textur) */
export function streamMaterial() {
  if (stream) return stream;
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const u = uv();
  const streak = smoothstep(float(0.55), float(0.95), fract(u.y.mul(9).sub(time.mul(1.6)).add(hash(floor(u.x.mul(7))))));
  m.colorNode = mix(vec3(0.62, 0.8, 0.9), vec3(1, 1, 1), streak);
  const edge = smoothstep(float(0), float(0.3), u.x).mul(smoothstep(float(1), float(0.7), u.x));
  m.opacityNode = float(0.45).add(streak.mul(0.4)).mul(edge).mul(smoothstep(float(1), float(0.7), u.y)).mul(smoothstep(float(0), float(0.04), u.y));
  m.name = 'art:stream';
  stream = m;
  return m;
}

// ---------- M9 12.2: Glutriff ----------
const emberCache = new Map<string, THREE.Material>();
/** Glut-Leuchten der Adern (0..1, vom Spiel je Bild aus der Glutstufe gesetzt; Stufe 3 pulsiert) */
export const emberGlow = uniform(0.6);


/** Oberseite der Glutfels-Inseln: Asche (grau-ocker, feine Rippen) statt Gras, an steilen Stellen Basalt */
export function glutTerrainMaterial(): THREE.Material {
  let m = emberCache.get('terrain');
  if (m) return m;
  const s = tex('ash'), r = tex('basalt');
  const n = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  const steep = float(1).sub(smoothstep(float(0.8), float(0.93), normalWorld.y)).max(attribute('rocky', 'float'));
  const p = positionLocal;
  // Runde 15: Asche ruhiger (Kieselmuster der Erdtextur nur schwach), großflächig dunklere Schlacke-Flecken
  const sl = texture(s.map, uv()).rgb.dot(vec3(0.33, 0.33, 0.33));
  const patch = sin(p.x.mul(0.21).add(sin(p.z.mul(0.17)).mul(2.2))).mul(sin(p.z.mul(0.19).add(p.x.mul(0.07)))).mul(0.5).add(0.5);
  const ash = mix(vec3(0.86, 0.82, 0.76), vec3(0.6, 0.55, 0.52), smoothstep(float(0.55), float(0.85), patch)).mul(sl);
  // feine Rippen (vom Wind gezogene Asche)
  const rib = sin(p.x.mul(2.1).add(p.z.mul(0.7)).add(sin(p.z.mul(0.5)).mul(2))).mul(0.05).add(1);
  const bl = texture(r.map, vec2(p.x.add(p.z).mul(1 / ART.tile.rock), p.y.mul(1 / ART.tile.rock))).rgb.dot(vec3(0.3, 0.33, 0.37));
  const basalt = vec3(bl, bl, bl).mul(vec3(0.82, 0.8, 0.84));
  n.colorNode = mix(ash.mul(rib), basalt, steep);
  // Glut in den dunklen Rissen des Felses (aus der Textur), nur an Felsstellen
  n.emissiveNode = vec3(1.0, 0.36, 0.1).mul(smoothstep(float(0.16), float(0.08), bl).mul(steep).mul(emberGlow).mul(0.9));
  n.normalMap = s.normal;
  n.roughnessMap = s.orm;
  n.aoMap = s.orm;
  n.name = 'art:glutTerrain';
  emberCache.set('terrain', n);
  return n;
}

/** Unterseite/Säulen der Glutfels-Inseln: Basalt (kühl-dunkel) mit Glutadern in den Fugen; unten wärmer (Licht von unten) */
export function glutRockMaterial(): THREE.Material {
  let m = emberCache.get('rock');
  if (m) return m;
  const r = tex('basalt');
  const n = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  const c = texture(r.map, uv()).rgb;
  const g = c.dot(vec3(0.3, 0.33, 0.37));
  // Runde 15: Ton aus der vulkanischen Lagenfolge (Vertex-Farben), Textur als Struktur
  n.colorNode = vec3(g, g, g).mul(1.5);
  const under = smoothstep(float(0.1), float(-0.7), normalWorld.y);
  // Glut in Rissen/Lagerfugen der Geometrie (Attribut `glow`), in den dunklen Stellen der Textur stärker; dazu warmes Licht von unten
  const crack = smoothstep(float(0.2), float(0.09), g);
  n.emissiveNode = vec3(1.0, 0.36, 0.1).mul(attribute('glow', 'float').mul(crack.mul(1.1).add(0.12)).mul(emberGlow).add(under.mul(0.05)));
  n.normalMap = r.normal;
  n.roughnessMap = r.orm;
  n.aoMap = r.orm;
  n.name = 'art:glutRock';
  emberCache.set('rock', n);
  return n;
}

/**
 * Basaltnadeln (Runde 15): Säulenbündel mit UV je Säulenfläche – Felstextur mit Normalen, Farbe aus den Vertex-Farben (Säulenton,
 * Aschekopf, dunkle Fugen). Glut nur in den Fugen (Attribut `glow`), in den dunklen Rissen der Textur stärker – keine Konturlinien.
 */
export function glutRockNeedle(): THREE.Material {
  let m = emberCache.get('needle');
  if (m) return m;
  const r = tex('basalt');
  const n = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  const c = texture(r.map, uv()).rgb;
  const l = c.dot(vec3(0.3, 0.33, 0.37));
  // Textur nur als Struktur (Helligkeit, leicht kontrastverstärkt), Ton aus den Vertex-Farben
  n.colorNode = vec3(l, l, l).mul(1.4).mul(vec3(0.84, 0.9, 1.02));
  const crack = smoothstep(float(0.2), float(0.09), l);
  n.emissiveNode = vec3(1.0, 0.36, 0.1).mul(attribute('glow', 'float').mul(crack.mul(0.8).add(0.35)).mul(emberGlow).mul(1.6));
  n.normalMap = r.normal;
  n.roughnessMap = r.orm;
  n.aoMap = r.orm;
  n.name = 'art:glutNeedle';
  emberCache.set('needle', n);
  return n;
}
