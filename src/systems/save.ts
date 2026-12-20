import { TUNING } from '../config/tuning';
import { BaseSim, type CrystalReturn, type SocketSim } from './base';
import { buildingStats, isBuildingType, isVariant, parseRelicKey, type RelicKey } from './types';

/** Spielstand (Spezifikation 9), Format-Version 2. */
export interface SaveSocket {
  id: number;
  state: SocketSim['state'];
  type?: string; variant?: string;
  progress?: number; drawn?: number; hp?: number; on?: boolean; free?: boolean; repairing?: boolean;
}
export interface SaveData {
  version: number;
  savedAt: number;
  time: number;
  energy: number;
  belt: ({ key: string; n: number } | null)[];
  beltSelected: number;
  /** Fortschritt: Platzzahl und Stapellimit des Gürtels */
  beltSlots?: number;
  beltStack?: number;
  /** Fortschritt: Zeitreserve-Kapazität (s) und Aufladerate (s/s) */
  timeReserve?: { max: number; regenPerSec: number };
  dropped: { key: string; x: number; y: number; z: number }[];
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
    belt: sim.belt.slots.map((s) => (s ? { key: s.key, n: s.n } : null)),
    beltSelected: sim.belt.selected,
    beltSlots: sim.belt.slotCount,
    beltStack: sim.belt.stackLimit,
    timeReserve: { max: sim.reserveMax, regenPerSec: sim.reserveRegen },
    dropped: sim.dropped.map((d) => ({ key: d.key, x: d.x, y: d.y, z: d.z })),
    collected: [...sim.collected],
    crystalReturns: sim.crystalReturns.map((r) => ({ ...r })),
    sockets: sim.sockets.map((s) => {
      if (s.state === 'empty') return { id: s.id, state: 'empty' as const };
      const o: SaveSocket = { id: s.id, state: s.state, type: s.type!, variant: s.variant! };
      if (s.state === 'building' || s.state === 'demolishing') o.progress = s.progress;
      if (s.state === 'building') o.drawn = s.drawn;
      if (s.state === 'ready' || s.state === 'demolishing') o.hp = s.hp;
      if (s.type === 'pylon') o.on = s.on;
      if (s.repairing) o.repairing = true;
      if (s.free) o.free = true;
      return o;
    }),
  };
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * Migration Version 1 → 2 (Spezifikation 9): `inventory` in Schlüsselreihenfolge in die Gürtelplätze,
 * Stapel über dem Start-Stapellimit und überzählige Arten als abgelegte Relikte im Kreis um den Spawnpunkt.
 */
export function migrateV1(raw: Record<string, unknown>, groundAt: (x: number, z: number) => number): Record<string, unknown> | null {
  const inv = raw.inventory;
  if (!inv || typeof inv !== 'object') return null;
  const B = TUNING.belt;
  const belt: ({ key: string; n: number } | null)[] = new Array(B.slotsStart).fill(null);
  const extra: string[] = [];
  let slot = 0;
  for (const [k, v] of Object.entries(inv as Record<string, unknown>)) {
    if (!parseRelicKey(k) || !num(v)) return null;
    // unplausible Mengen kappen (QA F1): v1 kannte kein Stapellimit, deshalb erst bei save.maxDropped
    let n = Math.min(TUNING.save.maxDropped, Math.floor(v));
    if (n <= 0) continue;
    if (slot < B.slotsStart) {
      const take = Math.min(n, B.stackStart);
      belt[slot++] = { key: k, n: take };
      n -= take;
    }
    for (let i = 0; i < n && extra.length < TUNING.save.maxDropped; i++) extra.push(k);
  }
  const P = TUNING.player, R = TUNING.save.migrateDropRadius;
  const dropped = extra.map((key, i) => {
    const a = (i / Math.max(1, extra.length)) * Math.PI * 2;
    const x = P.spawnX + Math.cos(a) * R, z = P.spawnZ + Math.sin(a) * R;
    return { key, x, y: groundAt(x, z) + TUNING.relics.floatHeight, z };
  });
  const sockets = Array.isArray(raw.sockets) ? (raw.sockets as SaveSocket[]).map((s) => {
    if (!s || typeof s !== 'object') return s;
    // v1 kannte Umbau (`next`); entfällt in v2
    const { next: _next, ...rest } = s as SaveSocket & { next?: unknown };
    return rest;
  }) : raw.sockets;
  return { ...raw, version: 2, belt, beltSelected: 0, beltSlots: B.slotsStart, beltStack: B.stackStart, dropped, sockets, inventory: undefined };
}

/**
 * Prüft und übernimmt einen Spielstand (Version 2). Gibt false zurück (Sim bleibt unverändert), wenn der Stand
 * unlesbar ist oder eine andere Version hat.
 */
export function applySave(sim: BaseSim, raw: unknown): boolean {
  const d = raw as Partial<SaveData> | null;
  if (!d || typeof d !== 'object' || d.version !== TUNING.save.version) return false;
  if (!num(d.time) || !num(d.energy) || !Array.isArray(d.belt) || !Array.isArray(d.collected) || !Array.isArray(d.sockets)) return false;
  const fresh = new BaseSim();
  fresh.groundAt = sim.groundAt;
  // Sockel
  for (const so of d.sockets) {
    if (!so || !num(so.id)) return false;
    const s = fresh.sockets[so.id];
    if (!s) return false;
    if (so.state === 'empty') { Object.assign(s, { state: 'empty', type: null, variant: null, progress: 0, drawn: 0, hp: 0, repairing: false, on: false, powered: false, free: false }); continue; }
    if (!['building', 'ready', 'demolishing'].includes(so.state) || !isBuildingType(so.type) || !isVariant(so.variant)) return false;
    const st = buildingStats(so.type, so.variant);
    s.state = so.state; s.type = so.type; s.variant = so.variant;
    s.free = !!so.free;
    s.progress = num(so.progress) ? Math.min(1, Math.max(0, so.progress)) : so.state === 'ready' ? 1 : 0;
    s.drawn = so.state === 'building' ? (num(so.drawn) ? Math.min(st.cost, Math.max(0, so.drawn)) : s.progress * st.cost) : so.state === 'ready' ? st.cost : 0;
    s.hp = num(so.hp) ? Math.min(st.hp, Math.max(0, so.hp)) : so.state === 'building' ? 0 : st.hp;
    s.repairing = so.state === 'ready' && !!so.repairing && s.hp < st.hp;
    s.on = so.type === 'pylon' && so.state !== 'building' ? so.on !== false : false;
    s.powered = s.on;
    s.waiting = false;
  }
  const spill = fresh.belt.load(d.belt, d.beltSelected, d.beltSlots, d.beltStack);
  // Abgelegte Relikte: höchstens save.maxDropped insgesamt (QA F1); Überlauf aus dem Gürtel nur bis dahin
  const maxDropped = TUNING.save.maxDropped;
  fresh.dropped = [];
  if (Array.isArray(d.dropped)) {
    for (const r of d.dropped) {
      if (fresh.dropped.length >= maxDropped) break;
      if (r && typeof r === 'object' && parseRelicKey(r.key) && num(r.x) && num(r.y) && num(r.z)) {
        fresh.dropped.push({ key: r.key as RelicKey, x: r.x, y: r.y, z: r.z, age: TUNING.belt.dropPickupDelay, left: true });
      }
    }
  }
  // Was nicht mehr in den Gürtel passt, liegt nahe dem Spawn (nie verloren)
  fresh.dropAround(spill.slice(0, Math.max(0, maxDropped - fresh.dropped.length)), TUNING.player.spawnX, TUNING.player.spawnZ, TUNING.save.migrateDropRadius);
  // Zeitreserve-Fortschritt nur in erlaubten Grenzen (Review R2)
  const tr = d.timeReserve as { max?: unknown; regenPerSec?: unknown } | undefined;
  const R = TUNING.time.reserve;
  if (tr && typeof tr === 'object' && num(tr.max) && tr.max > 0 && num(tr.regenPerSec) && tr.regenPerSec >= 0) {
    fresh.reserveMax = Math.max(R.minToActivate, Math.min(R.maxCap, tr.max));
    fresh.reserveRegen = Math.min(R.regenCap, tr.regenPerSec);
  }
  const ids = new Set<string>(TUNING.relics.spawns.map((r) => r.id));
  fresh.collected = new Set(d.collected.filter((c): c is string => typeof c === 'string' && ids.has(c)));
  // Rückkehr zerstörter Kristall-Gebäude: Restzeit in [0, crystalReturnTime], ungültiger Sockel → verworfen (Review R2)
  fresh.crystalReturns = [];
  if (Array.isArray(d.crystalReturns)) {
    for (const r of d.crystalReturns) {
      if (fresh.crystalReturns.length >= maxDropped) break;
      if (!r || typeof r !== 'object' || !parseRelicKey(r.key) || !num(r.remaining)) continue;
      if (!num(r.socket) || !Number.isInteger(r.socket) || !fresh.sockets[r.socket]) continue;
      fresh.crystalReturns.push({ key: r.key, remaining: Math.max(0, Math.min(TUNING.build.crystalReturnTime, r.remaining)), socket: r.socket });
    }
  }
  fresh.time = Math.max(0, d.time);
  fresh.stored = Math.max(0, Math.min(fresh.capacity, d.energy));
  // Abriss im Gange wird beim Laden sofort abgeschlossen
  fresh.completeDemolitions();
  fresh.events = [];

  sim.sockets = fresh.sockets;
  sim.belt.slots = fresh.belt.slots;
  sim.belt.selected = fresh.belt.selected;
  sim.belt.stackLimit = fresh.belt.stackLimit;
  sim.reserveMax = fresh.reserveMax;
  sim.reserveRegen = fresh.reserveRegen;
  sim.dropped = fresh.dropped;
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

export type LoadResult = 'loaded' | 'migrated' | 'none' | 'invalid';

/**
 * Lädt aus dem Speicher. 'migrated' = Version 1 übernommen (Aufrufer speichert als Version 2).
 * Unlesbar/andere Version → frischer Start, Warnung.
 */
export function loadFrom(store: KeyValueStore, sim: BaseSim, warn: (msg: string) => void = () => {}): LoadResult {
  let text: string | null = null;
  try { text = store.getItem(TUNING.save.key); } catch { return 'none'; }
  if (text == null) return 'none';
  try {
    const raw = JSON.parse(text) as Record<string, unknown> | null;
    if (raw && typeof raw === 'object' && raw.version === 1) {
      const m = migrateV1(raw, sim.groundAt);
      if (m && applySave(sim, m)) return 'migrated';
    } else if (applySave(sim, raw)) return 'loaded';
  } catch { /* unten */ }
  sim.reset();
  warn('Driftholm: Spielstand unlesbar oder andere Version – frischer Start.');
  return 'invalid';
}

export function saveTo(store: KeyValueStore, sim: BaseSim, now: number): boolean {
  try { store.setItem(TUNING.save.key, JSON.stringify(serialize(sim, now))); return true; } catch { return false; }
}
