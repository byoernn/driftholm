import * as THREE from 'three/webgpu';
import {
  Fn, cameraPosition, cameraViewMatrix, cameraWorldMatrix, float, modelWorldMatrix, positionView, instanceIndex, instancedBufferAttribute, max, mix, pow, sin, smoothstep, texture, time, uniform, uv, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { CLOUD_CELL, bakeCloudAtlas } from './cloudBake';
import { cloudPending, cloudRaw, setOnCloudRaw } from './textures';
import { CLOUD_ART } from './config';

/**
 * M8 Runde 12 – Wolken als Impostor-Puffs: je Puff ein zur Kamera gedrehtes Viereck (2 Dreiecke statt 42–80) mit einer
 * vorgebackenen Dichte-/Normalen-Textur (4 Varianten, Haufenwolken mit flacherer Unterseite und ausgefransten Rändern).
 * Licht im Shader: Sonnenseite warm-hell, abgewandte Seite kühl-lavendel, dünne Ränder leuchten im Gegenlicht (Silberrand),
 * leichtes Atmen der Größe. Gleiche Instanzen, gleiche Lage und Bewegung wie bisher (Matrix je Instanz), ein Zeichenaufruf.
 */

let atlas: THREE.DataTexture | null = null;

/** Atlas aus dem Vorab-Backen (Worker/IndexedDB, prebakeTextures) oder jetzt im Hauptthread */
/** Zeitpunkt, ab dem die Wolken einblenden (performance.now; 0 = sofort sichtbar, −1 = Atlas fehlt noch) */
let cloudShownAt = 0;
/** Runde 14: Wolken ab jetzt weich einblenden (nach dem ersten Bild) */
export function restartCloudFade() { if (cloudShownAt >= 0) cloudShownAt = performance.now(); }
function cloudAtlas(): THREE.DataTexture {
  if (atlas) return atlas;
  const W = CLOUD_CELL * 2;
  // Runde 14: backt der Atlas noch im Worker, leer anlegen und beim Eintreffen füllen; die Wolken blenden dann weich ein
  const late = !cloudRaw && cloudPending;
  const data = cloudRaw ?? (late ? new Uint8Array(W * W * 4) : bakeCloudAtlas());
  if (late) {
    cloudShownAt = -1;
    setOnCloudRaw((d) => { if (!atlas) return; atlas.image.data = d; atlas.needsUpdate = true; cloudShownAt = performance.now(); });
  }
  atlas = new THREE.DataTexture(data, W, W, THREE.RGBAFormat);
  atlas.generateMipmaps = true;
  atlas.minFilter = THREE.LinearMipmapLinearFilter;
  atlas.magFilter = THREE.LinearFilter;
  atlas.needsUpdate = true;
  return atlas;
}

export function cloudArt(sunDir?: THREE.Vector3) {
  const C = CLOUD_ART;
  const g = new THREE.PlaneGeometry(1, 1);
  const m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false });
  // Instanzmatrix selbst lesen: Mitte und Größe des Puffs (die Matrix trägt Lage, Drehung um y und Maßstab wie bisher)
  const colCache = new WeakMap<object, any[]>();
  const col = (builder: any, k: number) => {
    const im = builder.object.instanceMatrix as THREE.InstancedBufferAttribute;
    let c = colCache.get(im);
    if (!c) { c = [0, 4, 8, 12].map((o) => instancedBufferAttribute(new THREE.InterleavedBufferAttribute(im as any, 4, o) as any)); colCache.set(im, c); }
    return c[k];
  };
  const tint = uniform(new THREE.Color(1, 1, 1)), tintK = uniform(0), banks = uniform(0);
  const sun = uniform(new THREE.Vector3().copy(sunDir ?? new THREE.Vector3(-0.55, 0.42, -0.72)).normalize());
  m.positionNode = Fn((_: unknown, b: any) => col(b, 3).xyz)();
  const idx = float(instanceIndex);
  const breathe = sin(time.mul(C.breatheSpeed).add(idx.mul(1.7))).mul(C.breathe).add(1);
  m.scaleNode = Fn((_: unknown, b: any) => vec2(col(b, 0).xyz.length().mul(C.width), col(b, 1).xyz.length().mul(C.height)).mul(breathe))();
  // Variante je Instanz (Atlas-Zelle) und Spiegelung – im Vertex bestimmt, als Varying weitergereicht
  const cell = varying(vec3(idx.mod(2).mul(0.5), idx.div(2).floor().mod(2).mul(0.5), idx.div(4).floor().mod(2)));
  const u0 = uv();
  const uu = mix(u0.x, float(1).sub(u0.x), cell.z);
  const tx = texture(cloudAtlas(), vec2(uu.mul(0.5).add(cell.x), u0.y.mul(0.5).add(cell.y)));
  // Normale nur im dichten Inneren: an dünnen Rändern zeigt sie zur Kamera – sonst entsteht beim Überlagern je Puff ein Lichtsaum
  const dense = smoothstep(float(0.03), float(0.35), tx.b);
  const nrm = vec3(tx.r.mul(2).sub(1).mul(mix(float(1), float(-1), cell.z)).mul(dense), tx.g.mul(2).sub(1).mul(dense), float(0.9)).normalize();
  const sv = cameraViewMatrix.mul(vec4(sun, 0)).xyz.normalize();
  const diff = nrm.dot(sv).mul(0.5).add(0.5);
  const thin = float(1).sub(tx.b);
  const lit = vec3(...C.lit), shade = vec3(...C.shade);
  // Licht überwiegend aus der WELTLAGE des Bildpunkts statt aus Puff-Koordinaten: überlappende Puffs bekommen an derselben
  // Stelle dieselbe Helligkeit – keine gestempelten Innenkonturen. Höhe im Puff (gegen dessen Mitte, weich), großräumiges
  // 3D-Rauschen (Wolkenballen über Puff-Grenzen hinweg); Normalen nur als feines Relief im dichten Inneren.
  const wp = cameraWorldMatrix.mul(vec4(positionView.xyz, 1)).xyz;
  const cy = varying(Fn((_: unknown, b: any) => modelWorldMatrix.mul(vec4(col(b, 3).xyz, 1)).y)());
  const ch = varying(Fn((_: unknown, b: any) => col(b, 1).xyz.length().mul(C.height))());
  const yRel = wp.y.sub(cy as any).div(ch as any);
  // Runde 14 (Startzeit): verschachtelte Sinuswellen statt 3D-Gradientenrauschen – gleiche Ballengröße, ein Bruchteil des
  // Shader-Codes (das Rauschen kostete beim ersten Zeichnen spürbar Übersetzungszeit)
  const vp = wp.mul(C.volScale * 2.2);
  const vol = sin(vp.x.add(sin(vp.z.mul(0.8).add(vp.y.mul(0.6))).mul(1.6))).mul(sin(vp.z.mul(0.9).add(sin(vp.x.mul(0.7)).mul(1.4)).add(vp.y.mul(0.5)))).mul(0.8);
  const relief = diff.sub(0.5).mul(dense);
  // Runde 13: Volumen aus der Weltlage (Unterseite dunkler, große Ballen aus 3D-Rauschen) – ohne Kanten je Puff
  const k = smoothstep(float(-0.5), float(0.4), yRel).mul(0.58).add(vol.mul(0.26)).add(relief.mul(0.5)).add(0.3);
  const base = mix(shade, lit, k.clamp(0, 1));
  const back = pow(max(sv.z.negate(), 0), 2);
  // Gegenlicht: im dichten Inneren etwas dunkler; schwacher Silberrand, mit der Deckkraft gewichtet
  const core = float(1).sub(back.mul(smoothstep(float(0.0), float(1.0), tx.b)).mul(C.backCore));
  const silver = vec3(1.0, 0.9, 0.75).mul(back.mul(thin.mul(thin)).mul(tx.a).mul(C.silver));
  // Tönung (Himmel/Region, z. B. warmes Glutriff): setTint(Farbe, Anteil)
  // Grundstimmung: dunklere Wolkenbänke (großräumig nach Puffmitte, zum Rand hin mehr), dazwischen helle Lücken; banks = 0 aus
  const cw = varying(Fn((_: unknown, b: any) => modelWorldMatrix.mul(vec4(col(b, 3).xyz, 1)).xz)());
  // Runde 21: wenige breite Bänke (größere Wellenlänge)
  const bn = sin((cw as any).x.mul(0.0065).add(1.3)).mul(sin((cw as any).y.mul(0.0075).add(0.4)));
  const dark = max(smoothstep(float(0.05), float(0.55), bn), smoothstep(float(380), float(780), (cw as any).length())).mul(banks);
  m.colorNode = base.mul(core).add(silver).mul(mix(vec3(1, 1, 1), tint, tintK)).mul(float(1).sub(dark.mul(0.55)));
  // nahe Puffs sanft ausblenden (Abstand Kamera – Puffmitte, je Puff gleichmäßig)
  const dist = varying(Fn((_: unknown, b: any) => modelWorldMatrix.mul(vec4(col(b, 3).xyz, 1)).xyz.sub(cameraPosition).length())());
  // Ausblend-Strecke als Uniform: Regionen (M9 Glutriff) dürfen sie verlängern – nahe Bänke verdecken dort sonst das Motiv
  const nearA = uniform(C.nearFade[0]), nearB = uniform(C.nearFade[1]);
  const nearK = smoothstep(nearA, nearB, dist);
  // weiches Einblenden, wenn der Atlas erst nach dem Start eintrifft (Runde 14)
  const fadeIn = uniform(1).onRenderUpdate(() => (cloudShownAt === 0 ? 1 : cloudShownAt < 0 ? 0 : Math.min(1, (performance.now() - cloudShownAt) / C.fadeInMs)));
  m.opacityNode = tx.a.mul(C.opacity).mul(nearK).mul(fadeIn);
  m.name = 'art:cloud';
  /** Tönung der Wolken (Himmel/Region): Farbe multipliziert, k = 0 aus … 1 voll; für M9 (Glutriff warm) */
  const setTint = (c: THREE.ColorRepresentation, k: number) => { (tint.value as THREE.Color).set(c); tintK.value = Math.max(0, Math.min(1, k)); };
  /** Nah-Ausblenden (m, Kamera – Puffmitte): a = unsichtbar, b = voll, Anteil k (0 = CLOUD_ART.nearFade … 1 = a, b) */
  const setNearFade = (a: number, b: number, k = 1) => {
    const w = Math.max(0, Math.min(1, k)), a0 = C.nearFade[0], b0 = C.nearFade[1];
    nearA.value = a0 + (a - a0) * w; nearB.value = Math.max(nearA.value + 1, b0 + (b - b0) * w);
  };
  /** Grundstimmung: Anteil dunkler Wolkenbänke 0 … 1 */
  const setBanks = (k: number) => { banks.value = Math.max(0, Math.min(1, k)); };
  return { geometry: g, material: m, setTint, setNearFade, setBanks };
}
