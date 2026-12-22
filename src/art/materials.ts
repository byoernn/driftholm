import * as THREE from 'three/webgpu';
import { mix, normalWorld, smoothstep, texture, uv, vec2, vec3, float, positionLocal } from 'three/tsl';
import { ART } from './config';
import { tex, type TexKey } from './textures';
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
  return m;
}

/** Fels der Inselunterseite: Schichtfels, auf Absätzen (Normale nach oben) Moos/Gras. */
function rockMaterial() {
  const r = tex('rock'), g = tex('grass');
  const m = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  const moss = smoothstep(float(0.5), float(0.82), normalWorld.y);
  const rockC = texture(r.map, uv());
  const grassC = texture(g.map, positionLocal.xz.mul(1 / 3.2)).rgb.mul(vec3(0.85, 0.95, 0.8));
  m.colorNode = mix(rockC.rgb, grassC, moss);
  m.normalMap = r.normal;
  m.roughnessMap = r.orm;
  m.aoMap = r.orm;
  m.name = 'art:rock';
  return m;
}

/** Oberseite der Insel: Wiese, an steilen Hängen und Rippen tritt der Fels hervor (Steigung aus der Normalen). */
function terrainMaterial() {
  const g = tex('grass'), r = tex('rock');
  const m = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  const steep = float(1).sub(smoothstep(float(0.82), float(0.93), normalWorld.y));
  const grassC = texture(g.map, uv()).rgb;
  const p = positionLocal;
  const rockC = texture(r.map, vec2(p.x.add(p.z).mul(1 / ART.tile.rock), p.y.mul(1 / ART.tile.rock))).rgb.mul(vec3(1.05, 0.92, 0.78));
  m.colorNode = mix(grassC, rockC, steep);
  m.normalMap = g.normal;
  m.roughnessMap = g.orm;
  m.aoMap = g.orm;
  m.name = 'art:terrain';
  return m;
}

export function artMaterial(key: MatKey, variant: 'crystal' | 'glut' = 'crystal'): THREE.Material {
  const id = key === 'glow' ? `glow:${variant}` : key;
  let m = cache.get(id);
  if (m) return m;
  switch (key) {
    case 'brass': m = standard('brass', { metal: true, normalScale: 0.8 }); break;
    case 'iron': m = standard('iron', { metal: true }); break;
    case 'canvas': m = standard('canvas', { side: THREE.DoubleSide, normalScale: 0.7 }); break;
    case 'leaves': m = standard('leaves', { normalScale: 1.0, side: THREE.DoubleSide, alphaTest: 0.5 }); break;
    case 'rock': m = rockMaterial(); break;
    case 'terrain': m = terrainMaterial(); break;
    case 'stoneRough': m = standard('rock'); break;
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
