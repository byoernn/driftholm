import * as THREE from 'three/webgpu';

/**
 * M8 Runde 13 (Startzeit): Geometrie-Cache für Bauwerke/Modelle in IndexedDB (gleiche Datenbank wie der Textur-Cache).
 * Versioniert über die URL des Stil-Pakets (Vite hängt einen Inhalts-Hash an: jede Änderung am Stil-Code ergibt einen neuen
 * Schlüssel) plus die Eingaben des Aufrufs (Maße, Geländeproben, Spielwerte) im Schlüssel. Im Entwicklungsserver (kein Hash)
 * bleibt der Cache aus. Lesen: alles einmal vor dem Weltbau (asynchron), danach synchron aus dem Speicher; neue Einträge werden
 * nach dem Start gesammelt geschrieben.
 */
interface RawAttr { name: string; array: ArrayLike<number>; itemSize: number; normalized: boolean }
interface RawGeo { attrs: RawAttr[]; index: ArrayLike<number> | null; groups: { start: number; count: number; materialIndex?: number }[] }

const PREFIX = 'geo:';
const mem = new Map<string, unknown>();
const pending = new Map<string, unknown>();
let db: IDBDatabase | null = null, store = '', flushTimer = 0;
export let geoHits = 0, geoMisses = 0;

/** Code-Fassung: Pfad des gebauten Stil-Pakets (mit Inhalts-Hash), sonst null (Cache aus) */
function codeVersion(): string | null {
  try {
    const p = new URL(import.meta.url).pathname;
    return /-[A-Za-z0-9_-]{6,}\.js$/.test(p) ? p : null;
  } catch { return null; }
}

function req<T>(r: IDBRequest<T>): Promise<T | undefined> {
  return new Promise((resolve) => { r.onsuccess = () => resolve(r.result); r.onerror = () => resolve(undefined); });
}

/** Einträge laden (vor dem Weltbau). Andere Code-Fassung: alte Geometrien löschen. */
export async function geoCacheLoad(d: IDBDatabase | null, storeName: string): Promise<void> {
  const ver = codeVersion();
  if (!d || !ver) return;
  db = d; store = storeName;
  try {
    const range = IDBKeyRange.bound(PREFIX, PREFIX + '\uffff');
    const v = await req(d.transaction(store, 'readonly').objectStore(store).get('geover'));
    if (v !== ver) {
      const st = d.transaction(store, 'readwrite').objectStore(store);
      await req(st.delete(range));
      await req(st.put(ver, 'geover'));
      return;
    }
    const st = d.transaction(store, 'readonly').objectStore(store);
    const [keys, vals] = await Promise.all([req(st.getAllKeys(range)), req(st.getAll(range))]);
    if (keys && vals) keys.forEach((k, i) => mem.set(String(k), vals[i]));
  } catch { mem.clear(); }
}

function pack(g: THREE.BufferGeometry): RawGeo {
  const attrs: RawAttr[] = [];
  for (const [name, a] of Object.entries(g.attributes)) {
    const b = a as THREE.BufferAttribute;
    if (!(b as unknown as { isBufferAttribute?: boolean }).isBufferAttribute || (b as unknown as { isInterleavedBufferAttribute?: boolean }).isInterleavedBufferAttribute) throw new Error('geoCache: Attributtyp');
    attrs.push({ name, array: (b.array as Float32Array).slice(), itemSize: b.itemSize, normalized: b.normalized });
  }
  return { attrs, index: g.index ? (g.index.array as Uint32Array).slice() : null, groups: g.groups.map((q) => ({ ...q })) };
}

function unpack(r: RawGeo): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const a of r.attrs) g.setAttribute(a.name, new THREE.BufferAttribute(a.array as Float32Array, a.itemSize, a.normalized));
  if (r.index) g.setIndex(new THREE.BufferAttribute(r.index as Uint32Array, 1));
  for (const q of r.groups) g.addGroup(q.start, q.count, q.materialIndex);
  g.computeBoundingSphere();
  return g;
}

function scheduleFlush() {
  if (flushTimer || !db) return;
  // nach dem Start schreiben (Strukturkopie in IndexedDB kostet ein paar ms, nicht im Weltbau)
  flushTimer = window.setTimeout(() => {
    flushTimer = 0;
    if (!db || !pending.size) return;
    try {
      const st = db.transaction(store, 'readwrite').objectStore(store);
      for (const [k, v] of pending) st.put(v, k);
    } catch { /* Cache ist optional */ }
    pending.clear();
  }, 4000);
}

/** Schlüssel aus Zahlen (gerundet) und Text: kurz und stabil */
export function geoKey(name: string, ...parts: (number | string | boolean)[]): string {
  let h = 0x811c9dc5;
  const s = parts.map((p) => (typeof p === 'number' ? p.toFixed(4) : String(p))).join('|');
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return `${PREFIX}${name}:${(h >>> 0).toString(36)}:${s.length}`;
}

/** Geometrie aus dem Cache oder bauen (und zum Schreiben vormerken) */
export function cachedGeo(key: string, build: () => THREE.BufferGeometry): THREE.BufferGeometry {
  const hit = mem.get(key);
  if (hit) { geoHits++; return unpack(hit as RawGeo); }
  const g = build();
  geoMisses++;
  if (db) {
    try { const p = pack(g); mem.set(key, p); pending.set(key, p); scheduleFlush(); } catch { /* nicht cachebar */ }
  }
  return g;
}

/** Mehrere Geometrien eines Aufrufs gemeinsam (z. B. Gleiter: Tuch, Rahmen, Propeller) */
export function cachedGeos<K extends string>(key: string, names: readonly K[], build: () => Record<K, THREE.BufferGeometry>): Record<K, THREE.BufferGeometry> {
  const keys = names.map((n) => `${key}/${n}`);
  if (keys.every((k) => mem.has(k))) {
    geoHits++;
    return Object.fromEntries(names.map((n, i) => [n, unpack(mem.get(keys[i]) as RawGeo)])) as Record<K, THREE.BufferGeometry>;
  }
  const out = build();
  geoMisses++;
  if (db) {
    try {
      names.forEach((n, i) => { const p = pack(out[n]); mem.set(keys[i], p); pending.set(keys[i], p); });
      scheduleFlush();
    } catch { /* nicht cachebar */ }
  }
  return out;
}

type Num = Float32Array | Float64Array | Uint32Array;
interface RawBundle { geos: Record<string, RawGeo>; data: Record<string, Num> }
/** Runde 15: Bündel aus Geometrien und Zahlenfeldern eines Aufrufs (z. B. eine ganze Insel: Netze, Collider, Gelände-Tabellen) */
export interface GeoBundle { geos: Record<string, THREE.BufferGeometry>; data: Record<string, Num> }

/** Bündel aus dem Cache (oder null) */
export function bundleGet(key: string): GeoBundle | null {
  const hit = mem.get(key) as RawBundle | undefined;
  if (!hit || !hit.geos || !hit.data) return null;
  geoHits++;
  return { geos: Object.fromEntries(Object.entries(hit.geos).map(([k, g]) => [k, unpack(g)])), data: hit.data };
}
/** Bündel zum Schreiben vormerken (Felder werden kopiert: spätere Änderungen am Aufrufer bleiben außen vor) */
export function bundlePut(key: string, b: GeoBundle) {
  geoMisses++;
  if (!db) return;
  try {
    const p: RawBundle = { geos: Object.fromEntries(Object.entries(b.geos).map(([k, g]) => [k, pack(g)])), data: Object.fromEntries(Object.entries(b.data).map(([k, a]) => [k, a.slice()])) };
    mem.set(key, p); pending.set(key, p); scheduleFlush();
  } catch { /* nicht cachebar */ }
}
