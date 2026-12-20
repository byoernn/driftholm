import { TUNING } from '../config/tuning';
import { BaseSim, type CrystalReturn, type SocketSim } from './base';
import { buildingStats, isBuildingType, isVariant, parseRelicKey, type RelicKey } from './types';

/** Spielstand (Spezifikation 8). */
export interface SaveSocket {
  id: number;
  state: SocketSim['state'];
  type?: string; variant?: string;
  progress?: number; drawn?: number; hp?: number; on?: boolean; free?: boolean;
  next?: { type: string; variant: string; free?: boolean } | null;
}
export interface SaveData {
  version: number;
  savedAt: number;
  time: number;
  energy: number;
  inventory: Record<string, number>;
  collected: string[];
  crystalReturns: CrystalReturn[];
  sockets: SaveSocket[];
}

export function serialize(sim: BaseSim, savedAt: number): SaveData {
  return {
    version: TUNING.save.version,
    savedAt,
    time: sim.time,
    energy: sim.stored,
    inventory: { ...sim.inventory } as Record<string, number>,
    collected: [...sim.collected],
    crystalReturns: sim.crystalReturns.map((r) => ({ ...r })),
    sockets: sim.sockets.map((s) => {
      if (s.state === 'empty') return { id: s.id, state: 'empty' as const };
      const o: SaveSocket = { id: s.id, state: s.state, type: s.type!, variant: s.variant! };
      if (s.state === 'building' || s.state === 'demolishing') o.progress = s.progress;
      if (s.state === 'building') o.drawn = s.drawn;
      if (s.state === 'ready' || s.state === 'demolishing') o.hp = s.hp;
      if (s.type === 'pylon') o.on = s.on;
      if (s.free) o.free = true;
      if (s.next) o.next = { ...s.next };
      return o;
    }),
  };
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * Prüft und übernimmt einen Spielstand. Gibt false zurück (Sim bleibt frisch), wenn der Stand
 * unlesbar ist oder eine andere Version hat.
 */
export function applySave(sim: BaseSim, raw: unknown): boolean {
  const d = raw as Partial<SaveData> | null;
  if (!d || typeof d !== 'object' || d.version !== TUNING.save.version) return false;
  if (!num(d.time) || !num(d.energy) || !d.inventory || typeof d.inventory !== 'object' || !Array.isArray(d.collected) || !Array.isArray(d.sockets)) return false;
  const fresh = new BaseSim();
  // Sockel
  for (const so of d.sockets) {
    if (!so || !num(so.id)) return false;
    const s = fresh.sockets[so.id];
    if (!s) return false;
    if (so.state === 'empty') { Object.assign(s, { state: 'empty', type: null, variant: null, progress: 0, drawn: 0, hp: 0, on: false, powered: false, free: false, next: null }); continue; }
    if (!['building', 'ready', 'demolishing'].includes(so.state) || !isBuildingType(so.type) || !isVariant(so.variant)) return false;
    const st = buildingStats(so.type, so.variant);
    s.state = so.state; s.type = so.type; s.variant = so.variant;
    s.free = !!so.free;
    s.progress = num(so.progress) ? Math.min(1, Math.max(0, so.progress)) : so.state === 'ready' ? 1 : 0;
    s.drawn = so.state === 'building' ? (num(so.drawn) ? Math.min(st.cost, Math.max(0, so.drawn)) : s.progress * st.cost) : so.state === 'ready' ? st.cost : 0;
    s.hp = num(so.hp) ? Math.min(st.hp, Math.max(0, so.hp)) : so.state === 'building' ? 0 : st.hp;
    s.on = so.type === 'pylon' && so.state !== 'building' ? so.on !== false : false;
    s.powered = s.on;
    s.next = so.next && isBuildingType(so.next.type) && isVariant(so.next.variant) ? { type: so.next.type, variant: so.next.variant, free: !!so.next.free } : null;
    s.waiting = false;
  }
  // Inventar
  const inv: Partial<Record<RelicKey, number>> = {};
  for (const [k, v] of Object.entries(d.inventory)) {
    if (!parseRelicKey(k) || !num(v)) return false;
    if (v > 0) inv[k as RelicKey] = Math.floor(v);
  }
  fresh.inventory = inv;
  const ids = new Set<string>(TUNING.relics.spawns.map((r) => r.id));
  fresh.collected = new Set(d.collected.filter((c): c is string => typeof c === 'string' && ids.has(c)));
  fresh.crystalReturns = (Array.isArray(d.crystalReturns) ? d.crystalReturns : [])
    .filter((r) => r && parseRelicKey(r.key) && num(r.remaining))
    .map((r) => ({ key: r.key, remaining: r.remaining }));
  fresh.time = Math.max(0, d.time);
  fresh.stored = Math.max(0, Math.min(fresh.capacity, d.energy));
  // Abriss im Gange wird beim Laden sofort abgeschlossen
  fresh.completeDemolitions();
  fresh.events = [];

  sim.sockets = fresh.sockets;
  sim.inventory = fresh.inventory;
  sim.collected = fresh.collected;
  sim.crystalReturns = fresh.crystalReturns;
  sim.time = fresh.time;
  sim.stored = fresh.stored;
  sim.windOverride = null;
  sim.events = [];
  return true;
}

/** Minimal-Schnittstelle von localStorage (für Tests ersetzbar). */
export interface KeyValueStore { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

/** Lädt aus dem Speicher. Ergebnis: 'loaded' | 'none' | 'invalid' (unlesbar/andere Version → frisch, Warnung). */
export function loadFrom(store: KeyValueStore, sim: BaseSim, warn: (msg: string) => void = () => {}): 'loaded' | 'none' | 'invalid' {
  let text: string | null = null;
  try { text = store.getItem(TUNING.save.key); } catch { return 'none'; }
  if (text == null) return 'none';
  try {
    const ok = applySave(sim, JSON.parse(text));
    if (ok) return 'loaded';
  } catch { /* unten */ }
  sim.reset();
  warn('Driftholm: Spielstand unlesbar oder andere Version – frischer Start.');
  return 'invalid';
}

export function saveTo(store: KeyValueStore, sim: BaseSim, now: number): boolean {
  try { store.setItem(TUNING.save.key, JSON.stringify(serialize(sim, now))); return true; } catch { return false; }
}
