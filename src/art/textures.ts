import { geoCacheLoad } from './geoCache';
import * as THREE from 'three/webgpu';
import { ART } from './config';
import { bakeRaw, texSize, texVersion, TEX_KEYS, type RawTex, type TexKey } from './bakeCore';
import { cloudVersion } from './cloudBake';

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
export let bakeMode: 'worker' | 'main' | 'cache' | 'cache+worker' = 'main';
/** M8 Runde 13: vorab gebackener Wolken-Atlas (Worker oder IndexedDB), null = noch nicht da */
export let cloudRaw: Uint8Array | null = null;
/** Texturen aus dem Cache (IndexedDB) beim letzten Start */
export let cacheHits = 0;

// ---------- Textur-Cache (IndexedDB): der zweite Start backt nichts ----------
const DB = 'driftholm-art', STORE = 'tex';
function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined' || new URLSearchParams(location.search).get('artcache') === '0') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => resolve(null);
      r.onblocked = () => resolve(null);
    } catch { resolve(null); }
  });
}
function req<T>(r: IDBRequest<T>): Promise<T | undefined> {
  return new Promise((resolve) => { r.onsuccess = () => resolve(r.result); r.onerror = () => resolve(undefined); });
}
/** Cache lesen; bei neuem Generator-Fingerabdruck wird er geleert */
async function cacheLoad(db: IDBDatabase, version: string, keys: TexKey[]): Promise<Map<TexKey, RawTex>> {
  const out = new Map<TexKey, RawTex>();
  const st = db.transaction(STORE, 'readwrite').objectStore(STORE);
  const v = await req(st.get('version'));
  if (v !== version) {
    const st2 = db.transaction(STORE, 'readwrite').objectStore(STORE);
    await req(st2.clear());
    await req(st2.put(version, 'version'));
    return out;
  }
  const st3 = db.transaction(STORE, 'readonly').objectStore(STORE);
  const all = await Promise.all(keys.map((k) => req(st3.get(`${k}:${texSize(k)}`) as IDBRequest<RawTex | undefined>)));
  keys.forEach((k, i) => { const r = all[i]; if (r && r.alb?.length === texSize(k) * texSize(k) * 4) out.set(k, r); });
  return out;
}
function cachePut(db: IDBDatabase, r: RawTex) {
  try { db.transaction(STORE, 'readwrite').objectStore(STORE).put(r, `${r.key}:${r.size}`); } catch { /* Cache ist optional */ }
}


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
  const t0 = performance.now();
  const db = await openDb();
  let keys = [...TEX_KEYS].sort((a, b) => texSize(b) - texSize(a));
  if (db) {
    try {
      const hits = await cacheLoad(db, texVersion(), keys);
      for (const [k, r] of hits) { cache[k] = wrap(r); bakeEach[k] = 0; }
      cacheHits = hits.size;
      keys = keys.filter((k) => !hits.has(k));
    } catch { /* ohne Cache weiter */ }
  }
  // Runde 13: Geometrie-Cache (Bauwerke/Modelle) parallel in den Speicher holen
  const geoJob = geoCacheLoad(db, STORE);
  // Wolken-Atlas parallel: aus dem Cache oder in einem eigenen Worker (nach dem Cache-Abgleich, der den Speicher ggf. leert)
  const cloudJob = (async () => {
    const ck = cloudVersion();
    if (db) {
      try {
        const r = await req(db.transaction(STORE, 'readonly').objectStore(STORE).get(ck) as IDBRequest<Uint8Array | undefined>);
        if (r instanceof Uint8Array && r.length > 0) { cloudRaw = r; bakeEach.cloud = 0; return; }
      } catch { /* weiter ohne Cache */ }
    }
    if (typeof Worker === 'undefined') return;
    await new Promise<void>((resolve) => {
      try {
        const w = new Worker(new URL('./cloudWorker.ts', import.meta.url), { type: 'module' });
        w.onmessage = (e: MessageEvent<{ data: Uint8Array; ms: number }>) => {
          cloudRaw = e.data.data; bakeEach.cloud = Math.round(e.data.ms);
          if (db) { try { db.transaction(STORE, 'readwrite').objectStore(STORE).put(cloudRaw, ck); } catch { /* optional */ } }
          w.terminate(); resolve();
        };
        w.onerror = () => { w.terminate(); resolve(); };
        w.postMessage(0);
      } catch { resolve(); }
    });
  })();
  if (!keys.length) { await cloudJob; await geoJob; bakeMode = 'cache'; bakeMs = performance.now() - t0; return; }
  if (typeof Worker === 'undefined') return;
  const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1, keys.length));
  const lanes: TexKey[][] = Array.from({ length: n }, () => []);
  keys.forEach((k, i) => lanes[i % n].push(k));
  try {
    await Promise.all(lanes.map((lane) => new Promise<void>((resolve, reject) => {
      const w = new Worker(new URL('./bakeWorker.ts', import.meta.url), { type: 'module' });
      let left = lane.length;
      w.onmessage = (e: MessageEvent<RawTex & { ms: number }>) => {
        const r = e.data;
        if (db) cachePut(db, { key: r.key, size: r.size, alb: r.alb, nrm: r.nrm, orm: r.orm });
        cache[r.key] = wrap(r);
        bakeEach[r.key] = Math.round(r.ms);
        if (--left === 0) { w.terminate(); resolve(); }
      };
      w.onerror = (e) => { w.terminate(); reject(e); };
      w.postMessage(lane.map((key) => ({ key, size: texSize(key) })));
    })));
    await cloudJob; await geoJob;
    bakeMode = cacheHits ? 'cache+worker' : 'worker';
  } catch (e) {
    console.warn('M8: Texturen im Worker nicht gebacken, Rückfall auf Hauptthread', e);
  }
  bakeMs = performance.now() - t0;
}
