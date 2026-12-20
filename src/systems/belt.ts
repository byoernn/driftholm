import { TUNING } from '../config/tuning';
import { parseRelicKey, type RelicKey } from './types';

/**
 * Relikt-Gürtel (Spezifikation 5.2): 5 ortsfeste Plätze, je Platz eine Relikt-Art, gestapelt bis stackMax.
 * Ist das einzige Inventar. Rein logisch.
 */
export interface BeltSlot { key: RelicKey; n: number }

export class Belt {
  slots: (BeltSlot | null)[] = [];
  /** gewählter Platz (zuletzt benutzt), 0-basiert */
  selected = 0;

  constructor() { this.reset(); }

  reset() {
    this.slots = new Array(TUNING.belt.slots).fill(null);
    this.selected = 0;
    for (const [k, n] of Object.entries(TUNING.relics.startInventory)) this.add(k as RelicKey, n as number);
  }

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
    if (i >= 0) return this.slots[i]!.n < TUNING.belt.stackMax;
    return this.slots.indexOf(null) >= 0;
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
      if (s.n >= TUNING.belt.stackMax) break;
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

  /** Nächster belegter Platz in Richtung dir (±1) ab `from` (zyklisch); −1, wenn der Gürtel leer ist. */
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

  /** Übernimmt einen gespeicherten Gürtel; ungültige Einträge werden zu leeren Plätzen. */
  load(slots: unknown[], selected: unknown) {
    this.slots = new Array(TUNING.belt.slots).fill(null);
    for (let i = 0; i < this.slots.length && i < slots.length; i++) {
      const s = slots[i] as { key?: unknown; n?: unknown } | null;
      if (!s || typeof s.key !== 'string' || !parseRelicKey(s.key) || typeof s.n !== 'number' || !(s.n >= 1)) continue;
      if (this.slotOf(s.key as RelicKey) >= 0) continue;
      this.slots[i] = { key: s.key as RelicKey, n: Math.min(TUNING.belt.stackMax, Math.floor(s.n)) };
    }
    this.selected = typeof selected === 'number' && selected >= 0 && selected < this.slots.length ? Math.floor(selected) : 0;
  }

  snapshot() {
    return { slots: this.slots.map((s) => (s ? { key: s.key, n: s.n } : null)), selected: this.selected };
  }
}
