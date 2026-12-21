import { TUNING } from '../config/tuning';
import { parseRelicKey, type RelicKey } from './types';

/**
 * Relikt-Gürtel (Spezifikation 5.2): ortsfeste Plätze, je Platz eine Relikt-Art, gestapelt bis zum Stapellimit.
 * M4: Platzzahl und Stapellimit kommen aus den Kniffen (progress, abgeleitet); die Truhe (vault.ts) nutzt dieselbe Fächer-Logik.
 */
export interface BeltSlot { key: RelicKey; n: number }

/** Ortsfeste Fächer mit je einer Relikt-Art (gemeinsam für Gürtel und Truhe). */
export class SlotStore {
  slots: (BeltSlot | null)[] = [];
  /** Stapellimit je Fach */
  stackLimit: number = TUNING.belt.stackStart;

  /** Anzahl Plätze */
  get slotCount(): number { return this.slots.length; }

  slotOf(key: RelicKey): number {
    for (let i = 0; i < this.slots.length; i++) if (this.slots[i]?.key === key) return i;
    return -1;
  }

  count(key: RelicKey): number {
    const i = this.slotOf(key);
    return i >= 0 ? this.slots[i]!.n : 0;
  }

  /** Passt ein Relikt dieser Art noch hinein? */
  canAdd(key: RelicKey): boolean {
    const i = this.slotOf(key);
    if (i >= 0) return this.slots[i]!.n < this.stackLimit;
    return this.slots.indexOf(null) >= 0;
  }

  /** Warum passt ein Relikt nicht? 'stack' = eigener Stapel voll, 'slots' = kein freier Platz, null = passt. */
  fullReason(key: RelicKey): 'stack' | 'slots' | null {
    if (this.canAdd(key)) return null;
    return this.slotOf(key) >= 0 ? 'stack' : 'slots';
  }

  /** Nimmt bis zu n Relikte auf; gibt die Anzahl zurück, die Platz fand. Neue Art → erster freier Platz (links zuerst). */
  add(key: RelicKey, n = 1): number {
    let added = 0;
    for (let k = 0; k < n; k++) {
      let i = this.slotOf(key);
      if (i < 0) {
        i = this.slots.indexOf(null);
        if (i < 0) break;
        this.slots[i] = { key, n: 0 };
      }
      const s = this.slots[i]!;
      if (s.n >= this.stackLimit) break;
      s.n++;
      added++;
    }
    return added;
  }

  /** Entfernt bis zu n Relikte einer Art; leerer Stapel → Platz frei, die anderen rutschen nicht nach. */
  remove(key: RelicKey, n = 1): number {
    const i = this.slotOf(key);
    return i < 0 ? 0 : this.removeAt(i, n);
  }

  removeAt(slot: number, n = 1): number {
    const s = this.slots[slot];
    if (!s) return 0;
    const r = Math.min(n, s.n);
    s.n -= r;
    if (s.n <= 0) this.slots[slot] = null;
    return r;
  }

  firstOccupied(): number {
    return this.slots.findIndex((s) => s !== null);
  }

  /** Nächster belegter Platz in Richtung dir (±1) ab `from` (zyklisch); −1, wenn leer. */
  nextOccupied(from: number, dir: 1 | -1): number {
    const n = this.slots.length;
    for (let k = 1; k <= n; k++) {
      const i = (((from + dir * k) % n) + n) % n;
      if (this.slots[i]) return i;
    }
    return -1;
  }

  get empty(): boolean { return this.firstOccupied() < 0; }

  /** Summe je Art (abgeleitetes „Inventar“ für Debug/Tests). */
  totals(): Record<string, number> {
    const o: Record<string, number> = {};
    for (const s of this.slots) if (s) o[s.key] = (o[s.key] ?? 0) + s.n;
    return o;
  }

  /** Gesamtzahl der Relikte */
  get total(): number { let n = 0; for (const s of this.slots) if (s) n += s.n; return n; }

  /** Alle Relikte als Schlüsselliste und leeren (Truhe zerstört). */
  takeAll(): RelicKey[] {
    const out: RelicKey[] = [];
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (s) for (let k = 0; k < s.n; k++) out.push(s.key);
      this.slots[i] = null;
    }
    return out;
  }

  /** Stapellimit ändern; Überschuss (Stapel über dem Limit) als Schlüsselliste zurück. */
  setStackLimit(limit: number): RelicKey[] {
    this.stackLimit = limit;
    const spill: RelicKey[] = [];
    for (const s of this.slots) if (s && s.n > limit) { for (let k = limit; k < s.n; k++) spill.push(s.key); s.n = limit; }
    return spill;
  }
}

export class Belt extends SlotStore {
  /** gewählter Platz (zuletzt benutzt), 0-basiert */
  selected = 0;

  constructor() { super(); this.reset(); }

  reset() {
    this.stackLimit = TUNING.belt.stackStart;
    this.slots = new Array(TUNING.belt.slotsStart).fill(null);
    this.selected = 0;
    for (const [k, n] of Object.entries(TUNING.relics.startInventory)) this.add(k as RelicKey, n as number);
  }

  /**
   * Platzzahl/Stapellimit ändern (Fortschritt, Debug setBelt). Was nicht mehr passt (Plätze hinter der neuen Zahl,
   * Stapel über dem Limit), wird als Liste von Relikt-Schlüsseln zurückgegeben (Aufrufer legt sie ab).
   */
  setCapacity(slots: number, stackLimit: number): RelicKey[] {
    const n = Math.max(1, Math.min(TUNING.belt.slotsMax, Math.floor(slots) || 1));
    this.stackLimit = Math.max(1, Math.min(Math.max(...TUNING.belt.stackSteps), Math.floor(stackLimit) || 1));
    const spill: RelicKey[] = [];
    const old = this.slots;
    this.slots = new Array(n).fill(null);
    old.forEach((s, i) => {
      if (!s) return;
      if (i >= n) { for (let k = 0; k < s.n; k++) spill.push(s.key); return; }
      const keep = Math.min(s.n, this.stackLimit);
      this.slots[i] = { key: s.key, n: keep };
      for (let k = keep; k < s.n; k++) spill.push(s.key);
    });
    if (this.selected >= n) this.selected = 0;
    return spill;
  }

  /**
   * Übernimmt einen gespeicherten Gürtel (Platzzahl/Stapellimit optional, sonst Startwerte); ungültige Einträge werden
   * zu leeren Plätzen. Gibt Relikte zurück, die nicht mehr passen (Stapel über dem Limit, doppelte Arten) – Aufrufer legt sie ab.
   */
  load(slots: unknown[], selected: unknown, slotCount?: unknown, stackLimit?: unknown): RelicKey[] {
    const B = TUNING.belt;
    const maxStack = Math.max(...B.stackSteps);
    const maxSpill = TUNING.save.maxDropped;
    const count = typeof slotCount === 'number' && Number.isInteger(slotCount) && slotCount >= 1 && slotCount <= B.slotsMax ? slotCount : B.slotsStart;
    // Stapellimit nur aus den erlaubten Stufen (Review R2)
    this.stackLimit = typeof stackLimit === 'number' && B.stackSteps.includes(stackLimit) ? stackLimit : B.stackStart;
    this.slots = new Array(count).fill(null);
    const spill: RelicKey[] = [];
    const pushSpill = (key: RelicKey, n: number) => { for (let k = 0; k < n && spill.length < maxSpill; k++) spill.push(key); };
    for (let i = 0; i < slots.length; i++) {
      if (i >= count && spill.length >= maxSpill) break;
      const s = slots[i] as { key?: unknown; n?: unknown } | null;
      if (!s || typeof s !== 'object' || typeof s.key !== 'string' || !parseRelicKey(s.key) || typeof s.n !== 'number' || !(s.n >= 1)) continue;
      const key = s.key as RelicKey;
      // unplausible Stapel kappen (QA F1): mehr als die größte Stapelstufe gibt es nie
      const n = Math.min(maxStack, Math.floor(s.n));
      if (i >= count || this.slotOf(key) >= 0) { pushSpill(key, n); continue; }
      const keep = Math.min(this.stackLimit, n);
      this.slots[i] = { key, n: keep };
      pushSpill(key, n - keep);
    }
    this.selected = typeof selected === 'number' && Number.isInteger(selected) && selected >= 0 && selected < this.slots.length ? selected : 0;
    return spill;
  }

  snapshot() {
    return { slots: this.slots.map((s) => (s ? { key: s.key, n: s.n } : null)), selected: this.selected, slotCount: this.slots.length, stackLimit: this.stackLimit };
  }
}
