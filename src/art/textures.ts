import { geoCacheLoad } from './geoCache';
import * as THREE from 'three/webgpu';
import { ART } from './config';
import { bakeRaw, isPainted, texSize, texVersion, TEX_KEYS, type RawTex, type TexKey } from './bakeCore';
import { cloudVersion } from './cloudBake';

export type { TexKey } from './bakeCore';

/**
 * M8: gebackene Materialtexturen als DataTextures. Gebacken wird beim Start in Workern (parallel zum übrigen Start,
 * `prebakeTextures`); fehlt ein Worker, backt `tex()` beim ersten Zugriff im Hauptthread.
 */

export interface TexSet { map: THREE.DataTexture; normal: THREE.DataTexture; orm: THREE.DataTexture; size: number }

const cache: Partial<Record<TexKey, TexSet>> = {};

/**
 * Runde 24: gemalte Materialkacheln (Auftrag 014; Dateien aus `scripts/materialkacheln.py`). `?mat=proc` schaltet sie ab
 * (Vergleichsbilder, Rückfall). Ohne Worker bleibt es prozedural.
 */
const PAINT_URL: Partial<Record<TexKey, string>> = {
  grass: new URL('./material/grass.webp', import.meta.url).href,
  rock: new URL('./material/rock.webp', import.meta.url).href,
  wood: new URL('./material/wood.webp', import.meta.url).href,
  stone: new URL('./material/stone.webp', import.meta.url).href,
  brass: new URL('./material/brass.webp', import.meta.url).href,
  canvas: new URL('./material/canvas.webp', import.meta.url).href,
  // Runde 24c: zweite Lieferung (Einzelstein, Nahbereichs-Gras, Laub)
  block: new URL('./material/block.webp', import.meta.url).href,
  grassNear: new URL('./material/grassNear.webp', import.meta.url).href,
  leaves: new URL('./material/leaves.webp', import.meta.url).href,
};
/** Runde 24b: `?aniso=n` (Debug, Messung der Unschärfe) überschreibt die anisotrope Filterung */
export const anisoLevel = () => (typeof location === 'undefined' ? 0 : Number(new URLSearchParams(location.search).get('aniso'))) || ART.anisotropy;
export const paintedOn = () => typeof location === 'undefined' || new URLSearchParams(location.search).get('mat') !== 'proc';
/** Werkstoff zeigt die gemalte Kachel (Shader: Tönung, Aufhellung und Moos neutraler) */
export const usesPainted = (k: TexKey) => paintedOn() && isPainted(k) && typeof Worker !== 'undefined';
/** Cache-Fingerabdruck: Generatoren, Ableitung, Kachelfassung und Modus */
const cacheVersion = () => texVersion() + (paintedOn() ? ':p' : ':g');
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
    t.generateMipmaps = true; t.anisotropy = anisoLevel();
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.name = r.key;
    t.needsUpdate = true;
    return t;
  };
  return { map: tex(r.alb, true), normal: tex(r.nrm, false), orm: tex(r.orm, false), size: r.size };
}

/**
 * Runde 14 (Startzeit): Texturen, die noch im Worker gebacken werden, bekommen sofort einen leeren Platzhalter (gleiche Größe);
 * die Welt wird parallel zum Backen gebaut, die Daten werden beim Eintreffen eingesetzt (vor dem ersten Bild, siehe bakeDone).
 */
const pending = new Set<TexKey>();
function fill(set: TexSet, r: RawTex) {
  for (const [t, d] of [[set.map, r.alb], [set.normal, r.nrm], [set.orm, r.orm]] as const) { t.image.data = d; t.needsUpdate = true; }
}
/** Runde 15: Abnehmer, die Texturdaten kopieren (Atlas), erfahren vom Eintreffen (Vorschau und volle Auflösung) */
const landListeners: ((key: TexKey) => void)[] = [];
export const onTexLand = (f: (key: TexKey) => void) => { landListeners.push(f); };
function land(r: RawTex) {
  pending.delete(r.key);
  const have = cache[r.key];
  if (have) fill(have, r); else cache[r.key] = wrap(r);
  for (const f of landListeners) f(r.key);
}

/** Runde 24e: alle Werkstoff-Texturen (für die Messung des Texturspeichers im Debug) */
export const texList = () => Object.values(cache).flatMap((t) => (t ? [t.map, t.normal, t.orm] : []));

/** Textur holen (fehlt sie, wird sie jetzt im Hauptthread gebacken; backt sie noch im Worker: Platzhalter, später gefüllt). */
export function tex(key: TexKey): TexSet {
  let t = cache[key];
  if (!t && pending.has(key)) {
    const n = texSize(key) * texSize(key) * 4;
    return (cache[key] = wrap({ key, size: texSize(key), alb: new Uint8Array(n), nrm: new Uint8Array(n), orm: new Uint8Array(n) }));
  }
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
let doneP: Promise<void> = Promise.resolve();
let fullP: Promise<void> = Promise.resolve();
/** Runde 14: Zeit bis alle Texturen in voller Auflösung da sind (kalter Start; ms) */
export let bakeFullMs = 0;
/** alle Texturen in voller Auflösung eingesetzt (nach Vorschauen beim allerersten Start) */
export const bakeFull = () => fullP;
/** alle Backaufträge fertig (Texturen, Wolken-Atlas) – vor dem ersten Bild abwarten */
export const bakeDone = () => doneP;
/** Wolken-Atlas eingetroffen (Rückruf; cloudArt setzt die Daten ein) */
export let onCloudRaw: ((d: Uint8Array) => void) | null = null;
export const setOnCloudRaw = (f: ((d: Uint8Array) => void) | null) => { onCloudRaw = f; };
export let cloudPending = false;

/**
 * Runde 14: löst auf, sobald der Weltbau beginnen kann (Cache gelesen, Geometrie-Cache geladen); das Backen in Workern läuft
 * weiter (`bakeDone`).
 */
export async function prebakeTextures(): Promise<void> {
  let ready!: () => void;
  const readyP = new Promise<void>((r) => { ready = r; });
  doneP = prebakeAll(ready).finally(() => ready());
  return readyP;
}

async function prebakeAll(ready: () => void): Promise<void> {
  const t0 = performance.now();
  const db = await openDb();
  let keys = [...TEX_KEYS].sort((a, b) => texSize(b) - texSize(a));
  if (db) {
    try {
      const hits = await cacheLoad(db, cacheVersion(), keys);
      for (const [k, r] of hits) { cache[k] = wrap(r); bakeEach[k] = 0; }
      cacheHits = hits.size;
      keys = keys.filter((k) => !hits.has(k));
    } catch { /* ohne Cache weiter */ }
  }
  // Runde 13: Geometrie-Cache (Bauwerke/Modelle) parallel in den Speicher holen
  const geoJob = geoCacheLoad(db, STORE);
  // Runde 14: was jetzt noch fehlt, wird im Worker gebacken – der Weltbau darf schon beginnen (Platzhalter in tex())
  if (typeof Worker !== 'undefined') for (const k of keys) pending.add(k);
  cloudPending = typeof Worker !== 'undefined';
  // Wolken-Atlas parallel: aus dem Cache oder in einem eigenen Worker (nach dem Cache-Abgleich, der den Speicher ggf. leert)
  const cloudJob = (async () => {
    const ck = cloudVersion();
    if (db) {
      try {
        const r = await req(db.transaction(STORE, 'readonly').objectStore(STORE).get(ck) as IDBRequest<Uint8Array | undefined>);
        if (r instanceof Uint8Array && r.length > 0) { cloudRaw = r; cloudPending = false; onCloudRaw?.(r); bakeEach.cloud = 0; return; }
      } catch { /* weiter ohne Cache */ }
    }
    if (typeof Worker === 'undefined') return;
    await geoJob; ready();
    await new Promise<void>((resolve) => {
      try {
        const w = new Worker(new URL('./cloudWorker.ts', import.meta.url), { type: 'module' });
        w.onmessage = (e: MessageEvent<{ data: Uint8Array; ms: number }>) => {
          cloudRaw = e.data.data; cloudPending = false; onCloudRaw?.(cloudRaw); bakeEach.cloud = Math.round(e.data.ms);
          if (db) { try { db.transaction(STORE, 'readwrite').objectStore(STORE).put(cloudRaw, ck); } catch { /* optional */ } }
          w.terminate(); resolve();
        };
        w.onerror = () => { w.terminate(); cloudPending = false; resolve(); };
        w.postMessage(0);
      } catch { cloudPending = false; resolve(); }
    });
  })();
  if (!keys.length) { await geoJob; ready(); await cloudJob; bakeMode = 'cache'; bakeMs = performance.now() - t0; return; }
  if (typeof Worker === 'undefined') { await geoJob; return; }
  await geoJob; ready();
  const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1, keys.length));
  const lanes: TexKey[][] = Array.from({ length: n }, () => []);
  keys.forEach((k, i) => lanes[i % n].push(k));
  // Runde 14: erst Vorschauen (¼ Kantenlänge, hochgerechnet) – sie reichen für das erste Bild –, dann volle Auflösung im
  // Hintergrund (eingesetzt, sobald da; nur sie kommen in den Cache)
  let previewsLeft = keys.length, fullLeft = keys.length;
  let previewsDone!: () => void, fullDone!: () => void;
  const previewP = new Promise<void>((r) => { previewsDone = r; });
  fullP = new Promise<void>((r) => { fullDone = r; });
  const fullHave = new Set<TexKey>();
  const fallback = () => { for (const k of keys) if (!fullHave.has(k)) { fullHave.add(k); land(bakeRaw(k, texSize(k))); } previewsDone(); fullDone(); };
  try {
    for (const lane of lanes) {
      const w = new Worker(new URL('./bakeWorker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<RawTex & { ms: number; stage: 'preview' | 'full' }>) => {
        const r = e.data;
        if (r.stage === 'preview') {
          if (!fullHave.has(r.key)) land(r);
          if (--previewsLeft === 0) previewsDone();
          return;
        }
        if (db) cachePut(db, { key: r.key, size: r.size, alb: r.alb, nrm: r.nrm, orm: r.orm });
        fullHave.add(r.key);
        land(r);
        bakeEach[r.key] = Math.round(r.ms);
        if (--fullLeft === 0) { bakeFullMs = performance.now() - t0; fullDone(); }
        if (fullHave.size === keys.length || lane.every((k) => fullHave.has(k))) w.terminate();
      };
      w.onerror = (e) => { w.terminate(); console.warn('M8: Texturen im Worker nicht gebacken, Rückfall auf Hauptthread', e); fallback(); };
      w.postMessage({ jobs: lane.map((key) => ({ key, size: texSize(key), url: usesPainted(key) ? PAINT_URL[key] : undefined })), preview: ART.texPreview });
    }
    await previewP;
    await cloudJob; await geoJob;
    bakeMode = cacheHits ? 'cache+worker' : 'worker';
  } catch (e) {
    console.warn('M8: Texturen im Worker nicht gebacken, Rückfall auf Hauptthread', e);
    fallback();
  }
  bakeMs = performance.now() - t0;
}
