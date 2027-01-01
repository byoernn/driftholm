import * as THREE from 'three/webgpu';
import { Fn, acesFilmicToneMapping, float, max, mix, smoothstep, uniform, vec3 } from 'three/tsl';
import { ART, type MoodPreset } from './config';

/**
 * Stimmung (Licht, Himmel, Nebel, Wolken, Farbabstufung, Nässe) aus ART.mood – getrennt vom Stil (Materialien, Eigenfarben, Texturen).
 * Runde 23 (PO 1.1.2027): Standard ist `tag` – Tageslicht und Himmel wie vor Runde 19, keine Nässe, keine Entsättigung; behalten
 * werden Lesbarkeit (angehobene Tiefen, Figur im Glutriff) und der warm-rauchige Glutriff. `?mood=nass` = Runde 22 (raues Wetter,
 * später für Sturm oder ein einzelnes Level), `?mood=alt` = Stand vor Runde 19 ohne jede Anpassung (nur Vergleichsbilder).
 * Gilt in beiden Stilen.
 * Die Farbabstufung hängt an der Tonabbildung jedes Materials (eigene Tonabbildung statt ACES allein): kein zusätzlicher
 * Bilddurchgang, nur einige Rechenschritte je Bildpunkt.
 */

/** Farbabstufung: Sättigung, Oliv-Verschiebung des Grüns, Tönung der Schatten (neutral: 1, 0, weiß) */
export const gradeSat = uniform(1), gradeOlive = uniform(0), gradeShadow = uniform(new THREE.Color(1, 1, 1));
/** Nässe (nur neuer Stil, Materialien in materials.ts/atlas.ts): Abdunklung Boden/Stein, Faktor Rauigkeit Stein (neutral 1, 1) */
export const wetDark = uniform(1), wetRough = uniform(1);
/**
 * Runde 21: fleckige Nässe auf waagerechtem Stein (atlas.ts): an/aus, Rauheit trocken/nass, Fake-Spiegelung der Wolkendecke (Farbe,
 * Stärke), bernsteinfarbener Reflex am Herzstein (Lage, Farbe, Stärke). Neutral: wetOn 0, amberK 0.
 */
export const wetOn = uniform(0), wetRoughDry = uniform(0.75), wetRoughWet = uniform(0.3), wetSheen = uniform(new THREE.Color(0, 0, 0)), wetSheenK = uniform(0);
/** Runde 22: Abdunklung nasser Flecken (Anteil), Schärfe der Fresnel-Kurve der Spiegelung */
export const wetDim = uniform(0.18), wetSheenPow = uniform(3);
export const heartPos = uniform(new THREE.Vector3(0, -1e4, 0)), amberC = uniform(new THREE.Color(1, 0.6, 0.25)), amberK = uniform(0);
/** Runde 21: Anhebung der dunklen Töne (linear, wirkt unterhalb ~40 % Helligkeit; neutral 0) */
export const gradeLift = uniform(0);

const LUM = vec3(0.2126, 0.7152, 0.0722);
/**
 * ACES wie bisher, danach die Abstufung: entsättigen (warme, helle Töne – Herzstein, Kristalle, Glut – bleiben satt), Grün Richtung
 * Oliv, Schatten leicht kühl.
 */
const gradedAces = Fn(([color, exposure]: [any, any]) => {
  const c = acesFilmicToneMapping(color, exposure) as any;
  const lum = c.dot(LUM);
  const warm = smoothstep(float(0.06), float(0.3), c.r.sub(c.b)).mul(smoothstep(float(0.3), float(0.75), max(c.r, c.g)));
  const g = mix(vec3(lum, lum, lum), c, mix(gradeSat, float(1), warm)) as any;
  const gd = g.g.sub(max(g.r, g.b)).max(0);
  const o = vec3(g.r.add(gd.mul(gradeOlive)), g.g.sub(gd.mul(gradeOlive).mul(0.15)), g.b.sub(gd.mul(gradeOlive).mul(0.3)));
  const sh = o.mul(mix(vec3(gradeShadow as any), vec3(1, 1, 1), smoothstep(float(0.02), float(0.5), lum)));
  return sh.add(float(1).sub(smoothstep(float(0.0), float(0.4), lum)).mul(gradeLift)).clamp(0, 1);
}, { color: 'vec3', exposure: 'float', return: 'vec3' } as any);

/** Eigene Tonabbildung anmelden (einmal je Renderer) und einschalten */
export function installGrade(renderer: THREE.WebGPURenderer) {
  const lib = (renderer as unknown as { library: { addToneMapping(fn: unknown, t: number): void; getToneMappingFunction(t: number): unknown } }).library;
  if (!lib.getToneMappingFunction(THREE.CustomToneMapping)) lib.addToneMapping(gradedAces, THREE.CustomToneMapping);
  renderer.toneMapping = THREE.CustomToneMapping;
}

export interface MoodSky {
  sun: THREE.DirectionalLight;
  parts: { dome: THREE.Mesh; sunDisc: THREE.Mesh; halo: THREE.Mesh; hemi: THREE.HemisphereLight; fog: THREE.Fog };
  setMoodBase(o: { emberDome: Float32Array | null; emberSun: string | null; clouds: [string, number, number] | null; emberFog: string[]; emberSky: string[]; emberClouds: string; sat: number; emberSat: number }): void;
}

/** `?mood=…`: ohne Angabe `tag`, `alt` = vor Runde 19 (null) */
export function moodPreset(id: string | null): MoodPreset | null {
  if (id === 'alt') return null;
  return ART.mood[id && id in ART.mood ? id : 'tag'];
}

/** Licht und Himmel einer Stimmung (fehlt bei `tag`: Tageslicht aus sky.ts bleibt) */
function applyLight(M: NonNullable<MoodPreset['light']>, sky: MoodSky, renderer: { toneMappingExposure: number }) {
  const { dome, sunDisc, halo, hemi, fog } = sky.parts;
  const col = (dome.geometry as THREE.BufferGeometry).attributes.color as THREE.BufferAttribute;
  domeColors(dome, M.sky, M.skyBands, col.array as Float32Array);
  col.needsUpdate = true;
  fog.color.set(M.fog);
  sky.sun.color.set(M.sun[0]); sky.sun.intensity = M.sun[1];
  (sky.sun.shadow as THREE.LightShadow & { intensity: number }).intensity = M.sun[2];
  const dm = sunDisc.material as THREE.MeshBasicMaterial, hm = halo.material as THREE.MeshBasicMaterial;
  dm.color.set(M.disc[0]); sunDisc.visible = M.disc[1] > 0;
  hm.color.set(M.halo[0]); hm.opacity = M.halo[1]; halo.visible = M.halo[1] > 0;
  hemi.color.set(M.hemi[0]); hemi.groundColor.set(M.hemi[1]); hemi.intensity = M.hemi[2];
  renderer.toneMappingExposure = M.exposure;
}

/** Farben der Himmelskuppel (gleicher Verlauf wie sky.ts): Zenit, Mitte, Horizont, unter dem Horizont, Abgrund; Bänder (Farbe, Anteil) */
function domeColors(dome: THREE.Mesh, sky: string[], bands: [string, number], out: Float32Array) {
  const [zen, mid, hor, below, abyss] = sky.map((c) => new THREE.Color(c));
  const g = dome.geometry as THREE.BufferGeometry, p = g.attributes.position, c = new THREE.Color();
  if (!g.boundingSphere) g.computeBoundingSphere();
  const R = g.boundingSphere!.radius, bandC = new THREE.Color(bands[0]);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / R;
    if (y > 0.35) c.copy(mid).lerp(zen, (y - 0.35) / 0.65);
    else if (y > 0) c.copy(hor).lerp(mid, Math.pow(y / 0.35, 0.7));
    else if (y > -0.25) c.copy(hor).lerp(below, -y / 0.25);
    else c.copy(below).lerp(abyss, Math.min(1, (-y - 0.25) / 0.5));
    // Runde 21: wenige breite, dunklere Wolkenbänke in der Kuppel (nach Höhe und Richtung), der Horizont bleibt hell
    if (bands[1] > 0 && y > 0.12) {
      const az = Math.atan2(p.getZ(i), p.getX(i));
      const k = Math.min(1, (y - 0.12) / 0.3) * Math.max(0, Math.sin(az * 2 + y * 7 + 0.6) * 0.6 + Math.sin(az * 3 - y * 4 + 2.1) * 0.4);
      c.lerp(bandC, k * bands[1]);
    }
    out[i * 3] = c.r; out[i * 3 + 1] = c.g; out[i * 3 + 2] = c.b;
  }
}

/** Stimmung anwenden (vor sky.rebase()); null = alte Stimmung, nichts geändert */
export function applyMood(id: string | null, sky: MoodSky, renderer: { toneMappingExposure: number }): MoodPreset | null {
  const M = moodPreset(id);
  if (!M) return null;
  if (M.light) applyLight(M.light, sky, renderer);
  gradeSat.value = M.grade.sat; gradeOlive.value = M.grade.olive; (gradeShadow.value as THREE.Color).set(M.grade.shadow);
  gradeLift.value = M.grade.lift;
  const W = M.wet;
  if (W) {
    wetDark.value = W.dark; wetRough.value = W.rough;
    wetOn.value = 1; wetRoughDry.value = W.roughDry; wetRoughWet.value = W.roughWet;
    (wetSheen.value as THREE.Color).set(W.sheen[0]); wetSheenK.value = W.sheen[1]; wetSheenPow.value = W.sheen[2]; wetDim.value = W.dim;
    (amberC.value as THREE.Color).set(W.amber[0]); amberK.value = W.amber[1];
  }
  // Runde 23: eigene Kuppel im Glutriff (warm-rauchig auch bei hellem Tageshimmel), Überblendung in sky.ts
  let emberDome: Float32Array | null = null;
  if (M.ember.dome) {
    const n = ((sky.parts.dome.geometry as THREE.BufferGeometry).attributes.color as THREE.BufferAttribute).count;
    emberDome = new Float32Array(n * 3);
    domeColors(sky.parts.dome, M.ember.dome.sky, M.ember.dome.bands, emberDome);
  }
  sky.setMoodBase({ emberDome, emberSun: M.ember.sun ?? null, clouds: M.light?.clouds ?? null, emberFog: M.ember.fog, emberSky: M.ember.sky, emberClouds: M.ember.clouds, sat: M.grade.sat, emberSat: M.ember.sat });
  return M;
}

const figParams: { rim: THREE.Color; rimPow: number; rimK: number; lift: number; edge: number }[] = [];
const figBase: { rim: THREE.Color; rimPow: number; rimK: number; lift: number; edge: number }[] = [];
let figEmber: MoodPreset['figureEmber'] | null = null;
const tmpRim = new THREE.Color();
/** Runde 21: Glutriff-Gewicht 0..1 (von sky.ts bei Änderung): warmer Fresnel-Rand und aufgehellter Rumpf nur im Glutriff */
export function setFigureEmber(em: number) {
  if (!figEmber) return;
  const E = figEmber;
  for (let i = 0; i < figParams.length; i++) {
    const p = figParams[i], b = figBase[i];
    p.rim.copy(b.rim).lerp(tmpRim.set(E.rim), em);
    p.rimK = b.rimK + (E.rimK - b.rimK) * em; p.rimPow = b.rimPow + (E.rimPow - b.rimPow) * em; p.lift = b.lift + (E.lift - b.lift) * em; p.edge = b.edge + (E.edge - b.edge) * em;
  }
}

/** Fülllicht der Spielfigur (Lesbarkeit auf dunklerem, nassem Boden): Atlas-Materialien der Figur */
export function moodFigure(M: MoodPreset | null, figure: THREE.Object3D) {
  if (!M) return;
  figEmber = M.figureEmber;
  figure.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | undefined;
    const a = m?.userData?.atlas as { rim: THREE.Color; rimPow: number; rimK: number; lift: number; edge: number } | undefined;
    if (a && !figParams.includes(a)) {
      if (M.figureLift !== undefined) a.lift = M.figureLift;
      figParams.push(a); figBase.push({ rim: a.rim.clone(), rimPow: a.rimPow, rimK: a.rimK, lift: a.lift, edge: a.edge ?? 0 });
    }
  });
}
