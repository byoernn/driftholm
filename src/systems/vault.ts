import { TUNING } from '../config/tuning';
import { SlotStore } from './belt';
import { parseRelicKey, type RelicKey } from './types';

/**
 * M4 4 – Truhenhaus: 8 ortsfeste Fächer (je eine Relikt-Art, Stapel bis zum Stapellimit des Gürtels). Rein logisch.
 * Überlauf-Funken (Relikt fliegt `vault.flightTime` s zur Truhe) belegen ihren Platz schon beim Abflug.
 */
export interface VaultFlight { key: RelicKey; t: number; x: number; y: number; z: number }

export class Vault extends SlotStore {
  flights: VaultFlight[] = [];

  constructor() { super(); this.reset(); }

  reset() {
    this.slots = new Array(TUNING.build.buildings.vault.slots).fill(null);
    this.flights = [];
  }

  /** Passt ein Relikt hinein – unter Berücksichtigung der Funken im Flug? */
  canAccept(key: RelicKey): boolean {
    let same = 0;
    const newKinds: RelicKey[] = [];
    for (const f of this.flights) {
      if (f.key === key) same++;
      else if (this.slotOf(f.key) < 0 && !newKinds.includes(f.key)) newKinds.push(f.key);
    }
    const i = this.slotOf(key);
    if (i >= 0) return this.slots[i]!.n + same < this.stackLimit;
    let free = 0;
    for (const s of this.slots) if (!s) free++;
    if (same > 0) return free - newKinds.length >= 1 && same < this.stackLimit;
    return free - newKinds.length >= 1;
  }

  /** Funke startet bei (x, y, z); landet nach flightTime. */
  launch(key: RelicKey, x: number, y: number, z: number) {
    this.flights.push({ key, t: 0, x, y, z });
  }

  /** Funken fortschreiben; gelandete werden eingelagert. Gibt die gelandeten Schlüssel zurück (passt nichts mehr: Überlauf). */
  stepFlights(h: number, landed: (key: RelicKey, ok: boolean) => void) {
    const T = TUNING.vault.flightTime;
    for (let i = this.flights.length - 1; i >= 0; i--) {
      const f = this.flights[i];
      f.t += h;
      if (f.t < T - 1e-9) continue;
      this.flights.splice(i, 1);
      landed(f.key, this.add(f.key, 1) === 1);
    }
  }

  /** Gespeicherte Fächer übernehmen (genau 8; Stapel über dem Limit bzw. doppelte Arten → Rückgabe zum Ablegen). */
  load(raw: unknown): RelicKey[] {
    this.reset();
    const spill: RelicKey[] = [];
    if (!Array.isArray(raw)) return spill;
    const maxStack = Math.max(...TUNING.belt.stackSteps);
    const maxSpill = TUNING.save.maxDropped;
    for (let i = 0; i < raw.length && spill.length < maxSpill; i++) {
      const s = raw[i] as { key?: unknown; n?: unknown } | null;
      if (!s || typeof s !== 'object' || typeof s.key !== 'string' || !parseRelicKey(s.key) || typeof s.n !== 'number' || !(s.n >= 1)) continue;
      const key = s.key as RelicKey;
      const n = Math.min(maxStack, Math.floor(s.n));
      if (i >= this.slots.length || this.slotOf(key) >= 0) { for (let k = 0; k < n && spill.length < maxSpill; k++) spill.push(key); continue; }
      const keep = Math.min(this.stackLimit, n);
      this.slots[i] = { key, n: keep };
      for (let k = keep; k < n && spill.length < maxSpill; k++) spill.push(key);
    }
    return spill;
  }

  /**
   * Fächer für den Speicher – Funken im Flug zählen als eingelagert (Review R2: sonst wäre ein Relikt, das beim Speichern
   * gerade fliegt, verloren, obwohl sein Fund schon gesammelt ist). `canAccept` hat ihren Platz beim Abflug reserviert;
   * passt trotzdem etwas nicht, hängt es hinter den 8 Fächern an – `load` legt solche Einträge ab statt sie zu verlieren.
   */
  snapshot(): ({ key: RelicKey; n: number } | null)[] {
    const out: ({ key: RelicKey; n: number } | null)[] = this.slots.map((s) => (s ? { key: s.key, n: s.n } : null));
    for (const f of this.flights) {
      const same = out.find((s) => s && s.key === f.key);
      if (same && same.n < this.stackLimit) { same.n++; continue; }
      const free = out.indexOf(null);
      if (!same && free >= 0) out[free] = { key: f.key, n: 1 };
      else out.push({ key: f.key, n: 1 });
    }
    return out;
  }
}
