import * as THREE from 'three/webgpu';
import {
  Fn, cameraPosition, cameraViewMatrix, cameraWorldMatrix, float, modelWorldMatrix, mx_noise_float, positionView, instanceIndex, instancedBufferAttribute, max, mix, pow, sin, smoothstep, texture, time, uniform, uv, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { CLOUD_CELL, bakeCloudAtlas } from './cloudBake';
import { cloudRaw } from './textures';
import { CLOUD_ART } from './config';

/**
 * M8 Runde 12 – Wolken als Impostor-Puffs: je Puff ein zur Kamera gedrehtes Viereck (2 Dreiecke statt 42–80) mit einer
 * vorgebackenen Dichte-/Normalen-Textur (4 Varianten, Haufenwolken mit flacherer Unterseite und ausgefransten Rändern).
 * Licht im Shader: Sonnenseite warm-hell, abgewandte Seite kühl-lavendel, dünne Ränder leuchten im Gegenlicht (Silberrand),
 * leichtes Atmen der Größe. Gleiche Instanzen, gleiche Lage und Bewegung wie bisher (Matrix je Instanz), ein Zeichenaufruf.
 */

let atlas: THREE.DataTexture | null = null;

/** Atlas aus dem Vorab-Backen (Worker/IndexedDB, prebakeTextures) oder jetzt im Hauptthread */
function cloudAtlas(): THREE.DataTexture {
  if (atlas) return atlas;
  const W = CLOUD_CELL * 2;
  const data = cloudRaw ?? bakeCloudAtlas();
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
  const tint = uniform(new THREE.Color(1, 1, 1)), tintK = uniform(0);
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
  const vol = mx_noise_float(wp.mul(C.volScale));
  const relief = diff.sub(0.5).mul(dense);
  // Runde 13: Volumen aus der Weltlage (Unterseite dunkler, große Ballen aus 3D-Rauschen) – ohne Kanten je Puff
  const k = smoothstep(float(-0.5), float(0.4), yRel).mul(0.58).add(vol.mul(0.26)).add(relief.mul(0.5)).add(0.3);
  const base = mix(shade, lit, k.clamp(0, 1));
  const back = pow(max(sv.z.negate(), 0), 2);
  // Gegenlicht: im dichten Inneren etwas dunkler; schwacher Silberrand, mit der Deckkraft gewichtet
  const core = float(1).sub(back.mul(smoothstep(float(0.0), float(1.0), tx.b)).mul(C.backCore));
  const silver = vec3(1.0, 0.9, 0.75).mul(back.mul(thin.mul(thin)).mul(tx.a).mul(C.silver));
  // Tönung (Himmel/Region, z. B. warmes Glutriff): setTint(Farbe, Anteil)
  m.colorNode = base.mul(core).add(silver).mul(mix(vec3(1, 1, 1), tint, tintK));
  // nahe Puffs sanft ausblenden (Abstand Kamera – Puffmitte, je Puff gleichmäßig)
  const dist = varying(Fn((_: unknown, b: any) => modelWorldMatrix.mul(vec4(col(b, 3).xyz, 1)).xyz.sub(cameraPosition).length())());
  // Ausblend-Strecke als Uniform: Regionen (M9 Glutriff) dürfen sie verlängern – nahe Bänke verdecken dort sonst das Motiv
  const nearA = uniform(C.nearFade[0]), nearB = uniform(C.nearFade[1]);
  const nearK = smoothstep(nearA, nearB, dist);
  m.opacityNode = tx.a.mul(C.opacity).mul(nearK);
  m.name = 'art:cloud';
  /** Tönung der Wolken (Himmel/Region): Farbe multipliziert, k = 0 aus … 1 voll; für M9 (Glutriff warm) */
  const setTint = (c: THREE.ColorRepresentation, k: number) => { (tint.value as THREE.Color).set(c); tintK.value = Math.max(0, Math.min(1, k)); };
  /** Nah-Ausblenden (m, Kamera – Puffmitte): a = unsichtbar, b = voll, Anteil k (0 = CLOUD_ART.nearFade … 1 = a, b) */
  const setNearFade = (a: number, b: number, k = 1) => {
    const w = Math.max(0, Math.min(1, k)), a0 = C.nearFade[0], b0 = C.nearFade[1];
    nearA.value = a0 + (a - a0) * w; nearB.value = Math.max(nearA.value + 1, b0 + (b - b0) * w);
  };
  return { geometry: g, material: m, setTint, setNearFade };
}
