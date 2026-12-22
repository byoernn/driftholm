import * as THREE from 'three/webgpu';
import { ART } from './config';
import { bakeRaw, texSize, TEX_KEYS, type RawTex, type TexKey } from './bakeCore';

export type { TexKey } from './bakeCore';

/**
 * M8: gebackene Materialtexturen als DataTextures. Gebacken wird beim Start in Workern (parallel zum übrigen Start,
 * `prebakeTextures`); fehlt ein Worker, backt `tex()` beim ersten Zugriff im Hauptthread.
 */

export interface TexSet { map: THREE.DataTexture; normal: THREE.DataTexture; orm: THREE.DataTexture; size: number }

const cache: Partial<Record<TexKey, TexSet>> = {};
/** Zeit für das Backen (ms, Debug): Summe im Hauptthread bzw. Wandzeit der Worker */
export let bakeMs = 0;
/** Backzeit je Textur (ms, Debug) */
export const bakeEach: Record<string, number> = {};
export let bakeMode: 'worker' | 'main' = 'main';

function wrap(r: RawTex): TexSet {
  const tex = (data: Uint8Array, srgb: boolean) => {
    const t = new THREE.DataTexture(data, r.size, r.size, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = ART.anisotropy;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.name = r.key;
    t.needsUpdate = true;
    return t;
  };
  return { map: tex(r.alb, true), normal: tex(r.nrm, false), orm: tex(r.orm, false), size: r.size };
}

/** Textur holen (fehlt sie, wird sie jetzt im Hauptthread gebacken). */
export function tex(key: TexKey): TexSet {
  let t = cache[key];
  if (!t) {
    const t0 = performance.now();
    t = cache[key] = wrap(bakeRaw(key, texSize(key)));
    const dt = performance.now() - t0;
    bakeMs += dt; bakeEach[key] = Math.round(dt);
  }
  return t;
}

/**
 * Alle Texturen in Workern backen (große zuerst, auf bis zu 4 Worker verteilt). Löst auf, sobald alle da sind;
 * bei Fehlern fällt `tex()` auf das Backen im Hauptthread zurück.
 */
export async function prebakeTextures(): Promise<void> {
  if (typeof Worker === 'undefined') return;
  const t0 = performance.now();
  const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
  const keys = [...TEX_KEYS].sort((a, b) => texSize(b) - texSize(a));
  const lanes: TexKey[][] = Array.from({ length: n }, () => []);
  keys.forEach((k, i) => lanes[i % n].push(k));
  try {
    await Promise.all(lanes.map((lane) => new Promise<void>((resolve, reject) => {
      const w = new Worker(new URL('./bakeWorker.ts', import.meta.url), { type: 'module' });
      let left = lane.length;
      w.onmessage = (e: MessageEvent<RawTex & { ms: number }>) => {
        const r = e.data;
        cache[r.key] = wrap(r);
        bakeEach[r.key] = Math.round(r.ms);
        if (--left === 0) { w.terminate(); resolve(); }
      };
      w.onerror = (e) => { w.terminate(); reject(e); };
      w.postMessage(lane.map((key) => ({ key, size: texSize(key) })));
    })));
    bakeMode = 'worker';
  } catch (e) {
    console.warn('M8: Texturen im Worker nicht gebacken, Rückfall auf Hauptthread', e);
  }
  bakeMs = performance.now() - t0;
}
