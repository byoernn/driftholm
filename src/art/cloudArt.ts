import * as THREE from 'three/webgpu';
import {
  Fn, cameraViewMatrix, float, instanceIndex, instancedBufferAttribute, max, mix, pow, sin, smoothstep, texture, time, uniform, uv, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { makeNoise2D, rng } from '../core/math';
import { CLOUD_ART } from './config';

/**
 * M8 Runde 12 – Wolken als Impostor-Puffs: je Puff ein zur Kamera gedrehtes Viereck (2 Dreiecke statt 42–80) mit einer
 * vorgebackenen Dichte-/Normalen-Textur (4 Varianten, Haufenwolken mit flacherer Unterseite und ausgefransten Rändern).
 * Licht im Shader: Sonnenseite warm-hell, abgewandte Seite kühl-lavendel, dünne Ränder leuchten im Gegenlicht (Silberrand),
 * leichtes Atmen der Größe. Gleiche Instanzen, gleiche Lage und Bewegung wie bisher (Matrix je Instanz), ein Zeichenaufruf.
 */

const CELL = 128;
let atlas: THREE.DataTexture | null = null;

/** 2×2-Atlas: RG = Normale (Bildebene, Blick zur Kamera = +z), B = Dicke, A = Deckkraft */
function cloudAtlas(): THREE.DataTexture {
  if (atlas) return atlas;
  const W = CELL * 2;
  const data = new Uint8Array(W * W * 4);
  const H = new Float32Array(CELL * CELL), T = new Float32Array(CELL * CELL);
  for (let v = 0; v < 4; v++) {
    const r = rng(77 + v * 13), n = makeNoise2D(900 + v);
    const fb = (x: number, y: number) => n(x, y) * 0.5 + n(x * 2.1 + 5, y * 2.1) * 0.3 + n(x * 4.3 + 9, y * 4.3 + 2) * 0.2;
    // Kugeln einer Haufenwolke: unten breit und flach, oben zwei bis drei Kuppen
    const balls: { x: number; y: number; z: number; r: number }[] = [];
    const nb = 12 + Math.floor(r() * 5);
    for (let i = 0; i < nb; i++) {
      // 3 große Kuppen, 5 Grundballen, Rest kleine Quellwolken-Knöpfe auf den Kuppen (Blumenkohl)
      const top = i < 3, small = i >= 8;
      const x = (r() - 0.5) * (top ? 0.36 : small ? 0.5 : 0.62);
      const rad = top ? 0.18 + r() * 0.07 : small ? 0.06 + r() * 0.05 : 0.13 + r() * 0.07;
      const y = top ? 0.02 + r() * 0.1 : small ? 0.05 + r() * 0.2 : -0.1 + r() * 0.08;
      balls.push({ x, y, z: (r() - 0.5) * 0.15, r: rad });
    }
    H.fill(-9); T.fill(0);
    for (let j = 0; j < CELL; j++) for (let i = 0; i < CELL; i++) {
      const x = (i + 0.5) / CELL - 0.5, y = (j + 0.5) / CELL - 0.5;
      // Ränder ausfransen: Abtastpunkt mit Rauschen verschieben
      const wx = x + (fb(x * 7 + v * 3, y * 7) - 0.5) * 0.06, wy = y + (fb(x * 7 + 11, y * 7 + v) - 0.5) * 0.06;
      let h = -9, t = 0;
      for (const b of balls) {
        const d2 = (wx - b.x) ** 2 + ((wy - b.y) * 1.15) ** 2, r2 = b.r * b.r;
        if (d2 >= r2) continue;
        const s = Math.sqrt(r2 - d2);
        h = Math.max(h, b.z + s); t += s;
      }
      // flache Unterseite: unterhalb der Grundlinie abgeschnitten (weich)
      const base = -0.17 + (fb(x * 5, 3) - 0.5) * 0.03;
      const cut = Math.min(1, Math.max(0, (wy - base) / 0.07));
      H[j * CELL + i] = h + (fb(x * 16 + v, y * 16) - 0.5) * 0.05 + (n(x * 40 + v, y * 40) - 0.5) * 0.012; T[j * CELL + i] = t * cut;
    }
    const ox = (v & 1) * CELL, oy = (v >> 1) * CELL;
    for (let j = 0; j < CELL; j++) for (let i = 0; i < CELL; i++) {
      const k = j * CELL + i;
      const at = (a: number, b: number) => { const q = Math.min(CELL - 1, Math.max(0, b)) * CELL + Math.min(CELL - 1, Math.max(0, a)); return H[q] < -1 ? H[k] - 0.04 : H[q]; };
      const dx = (at(i + 1, j) - at(i - 1, j)) * CELL * 0.5, dy = (at(i, j + 1) - at(i, j - 1)) * CELL * 0.5;
      let nx = -dx * 0.6, ny = -dy * 0.6, nz = 1;
      const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      const thick = Math.min(1, T[k] / 0.45);
      const edge = Math.min(i, j, CELL - 1 - i, CELL - 1 - j) / 6;
      const a = Math.min(1, edge) * Math.min(1, Math.max(0, (thick - 0.03 - (fb(i * 0.09 + v, j * 0.09) - 0.5) * 0.12) / 0.55));
      const o = ((oy + j) * W + ox + i) * 4;
      data[o] = Math.round((nx * 0.5 + 0.5) * 255); data[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[o + 2] = Math.round(thick * 255); data[o + 3] = Math.round(a * a * (3 - 2 * a) * 255);
    }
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
  const nrm = vec3(tx.r.mul(2).sub(1).mul(mix(float(1), float(-1), cell.z)), tx.g.mul(2).sub(1), float(0.9)).normalize();
  const sv = cameraViewMatrix.mul(vec4(sun, 0)).xyz.normalize();
  const diff = nrm.dot(sv).mul(0.5).add(0.5);
  const thin = float(1).sub(tx.b);
  const lit = vec3(...C.lit), shade = vec3(...C.shade);
  // Unterseite kühler (Bild-v), Sonnenseite warm; Silberrand: dünne Ränder, wenn die Sonne hinter der Wolke steht
  const base = mix(shade, lit, smoothstep(float(0.25), float(0.9), diff).mul(0.5).add(smoothstep(float(0.15), float(0.75), u0.y).mul(0.5)));
  const back = pow(max(sv.z.negate(), 0), 2);
  // Gegenlicht: dicker Kern dunkler (Licht muss durch), dünne Ränder leuchten (Silberrand)
  const core = float(1).sub(back.mul(tx.b).mul(C.backCore));
  m.colorNode = base.mul(core).add(vec3(1.0, 0.9, 0.75).mul(back.mul(thin.mul(thin)).mul(C.silver)));
  m.opacityNode = tx.a.mul(C.opacity);
  m.name = 'art:cloud';
  return { geometry: g, material: m };
}
