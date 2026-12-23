import { TUNING } from '../config/tuning';
import type { CoreHook } from './soarer';

/**
 * M9 7.3 – Glutkerne der Mission 7 „Hohe Kerne“ (docs/specs/M9-glutriff.md). DOM-frei, für Spiel und Harness.
 *
 * Gespeichert (MissionData.cores, 15.1): geborgene Kerne (`got`), Restzeit bis zum Nachwachsen (`regrow`), Schlusswelle fällig/läuft.
 * Laufzeit (nicht gespeichert, 15.1 „Segler, geraubte Kerne im Flug“): Kern auf der Nadel, vom Segler getragen, am Schirm fallend, am
 * Boden liegend, am Fanghaken. Beim Speichern gilt ein Kern unterwegs als „wächst nach“ mit voller Zeit.
 *
 * Koordinaten: Welt (wie combat.ts). Die Nadel-Spitzen setzt das Spiel aus der echten Ankerinsel (setSpot); der Harness schätzt sie.
 */
export interface CoreData {
  got: string[];
  regrow: Record<string, number>;
  /** need Kerne geborgen: Schlusswelle folgt nach der laufenden Welle bzw. Ruhe; final = Schlusswelle läuft */
  finalDue: boolean;
  final: boolean;
}
export const freshCores = (): CoreData => ({ got: [], regrow: {}, finalDue: false, final: false });

export type CoreState = 'needle' | 'carried' | 'falling' | 'ground' | 'hooked' | 'got' | 'regrow';

export interface CoreRun { id: string; st: CoreState; x: number; y: number; z: number; by: number; t: number; sx: number; sy: number; sz: number }

export type CoreEvent =
  | { kind: 'coreGot'; core: number; id: string; got: number; how: 'figure' | 'hook' }
  | { kind: 'coreHooked'; core: number; id: string }
  | { kind: 'coreStolen'; core: number; id: string; by: number }
  | { kind: 'coreDropped'; core: number; id: string; x: number; y: number; z: number }
  | { kind: 'coreLost'; core: number; id: string }
  | { kind: 'coreRegrown'; core: number; id: string }
  | { kind: 'coresFull' };

/** Glutkerne einer laufenden Mission 7 (Laufzeit) */
export class Cores implements CoreHook {
  readonly list: CoreRun[] = TUNING.missions.m7.cores.map((c) => ({ id: c.id, st: 'needle' as CoreState, x: 0, y: 0, z: 0, by: -1, t: 0, sx: 0, sy: 0, sz: 0 }));
  events: CoreEvent[] = [];
  /** Herzstein-Fuß (Welt-y) und Gelände (für fallende Kerne) – vom Besitzer gesetzt */
  base = 0;
  groundAt: (x: number, z: number) => number | null = () => null;
  /** in der Ruhe geborgen (7.3: die Segler der nächsten Welle erscheinen dann schon mit der Vorwarnung an den Nadeln) */
  calmTaken = false;
  /** Zähler (Messung): geraubt, abgeschossen (Schirm), verloren */
  readonly stats = { stolen: 0, dropped: 0, lost: 0 };

  /** Nadel-Spitze des Kerns i (Welt) */
  setSpot(i: number, x: number, y: number, z: number) {
    const c = this.list[i];
    c.sx = x; c.sy = y; c.sz = z;
    if (c.st === 'needle') { c.x = x; c.y = y; c.z = z; }
  }

  /** Laufzeit aus dem gespeicherten Stand (geborgen / wächst nach / auf der Nadel) */
  load(d: CoreData) {
    for (const c of this.list) {
      c.by = -1;
      if (d.got.includes(c.id)) { c.st = 'got'; c.t = 0; }
      else if (d.regrow[c.id] !== undefined) { c.st = 'regrow'; c.t = d.regrow[c.id]; }
      else { c.st = 'needle'; c.t = 0; c.x = c.sx; c.y = c.sy; c.z = c.sz; }
    }
    this.calmTaken = false;
  }

  /** Stand zum Speichern: Kerne unterwegs (getragen, fallend, am Boden, am Haken) gelten als „wächst nach“ mit voller Zeit */
  save(d: CoreData) {
    for (const c of this.list) {
      if (c.st === 'got' || c.st === 'needle') { if (d.regrow[c.id] !== undefined) delete d.regrow[c.id]; continue; }
      d.regrow[c.id] = c.st === 'regrow' ? c.t : TUNING.missions.m7.regrow;
    }
  }

  get got(): number { let n = 0; for (const c of this.list) if (c.st === 'got') n++; return n; }
  /** Kerne, die gerade bergbar sind (Nadel, fallend, am Boden) */
  open(i: number): boolean { const s = this.list[i].st; return s === 'needle' || s === 'falling' || s === 'ground'; }

  // ---------- CoreHook (Segler) ----------
  atColumn(colId: string): number {
    for (let i = 0; i < this.list.length; i++) if (this.list[i].st === 'needle' && colId.endsWith(`:${this.list[i].id}`)) return i;
    return -1;
  }
  available(i: number): boolean { return this.list[i]?.st === 'needle'; }
  pos(i: number, out: { x: number; y: number; z: number }) { const c = this.list[i]; out.x = c.x; out.y = c.y; out.z = c.z; }
  grab(i: number, enemyId: number): boolean {
    const c = this.list[i];
    if (!c || c.st !== 'needle') return false;
    c.st = 'carried'; c.by = enemyId;
    this.stats.stolen++;
    this.events.push({ kind: 'coreStolen', core: i, id: c.id, by: enemyId });
    return true;
  }
  dropped(i: number, x: number, y: number, z: number) {
    const c = this.list[i];
    if (!c || c.st !== 'carried') return;
    c.st = 'falling'; c.by = -1; c.x = x; c.y = y; c.z = z;
    this.stats.dropped++;
    this.events.push({ kind: 'coreDropped', core: i, id: c.id, x, y, z });
  }
  lost(i: number) {
    const c = this.list[i];
    if (!c || c.st === 'got' || c.st === 'regrow' || c.st === 'needle') return;
    c.st = 'regrow'; c.by = -1; c.t = TUNING.missions.m7.regrow;
    this.stats.lost++;
    this.events.push({ kind: 'coreLost', core: i, id: c.id });
  }

  /** Lage eines getragenen Kerns folgt dem Segler (vom Besitzer je Schritt) */
  follow(i: number, x: number, y: number, z: number) { const c = this.list[i]; if (c && c.st === 'carried') { c.x = x; c.y = y - TUNING.missions.m7.carryHang; c.z = z; } }

  /**
   * Bergen: Figur berührt den Kern ⇒ sofort geborgen (fliegt in die Wiege); Fanghaken ⇒ am Haken, geborgen bei der Landung (deliver).
   * false = nicht bergbar.
   */
  take(i: number, how: 'figure' | 'hook', d: CoreData): boolean {
    const c = this.list[i];
    if (!c || !this.open(i)) return false;
    if (how === 'hook') { c.st = 'hooked'; this.events.push({ kind: 'coreHooked', core: i, id: c.id }); return true; }
    this.gotOne(i, d, 'figure');
    return true;
  }
  /** Landung: Kerne am Haken abliefern (Zahl) */
  deliver(d: CoreData): number {
    let n = 0;
    for (let i = 0; i < this.list.length; i++) if (this.list[i].st === 'hooked') { this.gotOne(i, d, 'hook'); n++; }
    return n;
  }
  /** Gleiter verloren: Kerne am Haken sinken an der Lage (x, y, z) am Schirm ab */
  hookLost(x: number, y: number, z: number) {
    for (const c of this.list) if (c.st === 'hooked') { c.st = 'falling'; c.x = x; c.y = y; c.z = z; }
  }
  /** Lage eines Kerns am Haken (folgt dem Gleiter) */
  carryHooked(x: number, y: number, z: number) {
    let k = 0;
    const H = TUNING.missions.m7.hookHang;
    for (const c of this.list) if (c.st === 'hooked') { c.x = x; c.y = y - H[0] - k * H[1]; c.z = z; k++; }
  }
  get hooked(): number { let n = 0; for (const c of this.list) if (c.st === 'hooked') n++; return n; }

  private gotOne(i: number, d: CoreData, how: 'figure' | 'hook') {
    const c = this.list[i];
    c.st = 'got'; c.by = -1;
    if (!d.got.includes(c.id)) d.got.push(c.id);
    delete d.regrow[c.id];
    this.events.push({ kind: 'coreGot', core: i, id: c.id, got: d.got.length, how });
    if (d.got.length >= TUNING.missions.m7.need && !d.finalDue && !d.final) { d.finalDue = true; this.events.push({ kind: 'coresFull' }); }
  }

  /**
   * Lead-Entscheidung V8 (Kerne wachsen in den Ruhen nach): ein Kern, der erst nach Welle k reif wird (cores[i].ripe = k), liegt bis dahin
   * als „wächst nach“ mit dormant s (zählt nicht herunter). Gespeichert wie jedes Nachwachsen – kein neues Feld im Speicherstand.
   */
  dormant(d: CoreData) {
    const M = TUNING.missions.m7;
    M.cores.forEach((c, i) => { if (c.ripe > 0 && !d.got.includes(c.id) && this.list[i].st !== 'got') { d.regrow[c.id] = M.dormant; } });
    this.load(d);
  }
  /**
   * Welle `waves` ist vorbei: Kerne mit ripe ≤ waves, die noch schlummern, wachsen in ripeDelay s nach (in der Ruhe). Rückgabe: Anzahl.
   */
  ripen(waves: number): number {
    const M = TUNING.missions.m7;
    let n = 0;
    M.cores.forEach((c, i) => {
      const r = this.list[i];
      if (c.ripe > 0 && c.ripe <= waves && r.st === 'regrow' && r.t > M.regrow) { r.t = M.ripeDelay; n++; }
    });
    return n;
  }

  /** Ein fester Schritt: Nachwachsen, fallende Kerne (am Schirm), am Boden liegend, unter fallBottom verloren */
  step(h: number, d: CoreData) {
    const M = TUNING.missions.m7;
    for (let i = 0; i < this.list.length; i++) {
      const c = this.list[i];
      if (c.st === 'regrow') {
        if (c.t > M.regrow) continue; // schlummert (V8): reift erst nach seiner Welle (ripen)
        c.t -= h;
        if (c.t <= 1e-9) { c.st = 'needle'; c.t = 0; c.x = c.sx; c.y = c.sy; c.z = c.sz; this.events.push({ kind: 'coreRegrown', core: i, id: c.id }); }
      } else if (c.st === 'falling') {
        c.y -= M.fall * h;
        const g = this.groundAt(c.x, c.z);
        if (g !== null && c.y <= g + M.groundLift) { c.y = g + M.groundLift; c.st = 'ground'; }
        else if (c.y < this.base + M.fallBottom) this.lost(i);
      }
    }
    this.save(d);
  }
}
