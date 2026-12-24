import { SEAL_NODE, sealSpot } from './seals';
import { TUNING, type EmberLevel, type LegId, type NodeId, type SheetId } from '../config/tuning';
import { DEG } from '../core/math';
import { clampDir, hashStr, legDef, mulberry32, nodeDef, tripHeading, voyageRegion } from './voyage';

/**
 * M9 4 – Glut (docs/specs/M9-glutriff.md). DOM-frei, vom Spiel und vom Balance-Harness gemeinsam genutzt (wie storm.ts).
 * Glutstufe je Region/Phase (4.1), Riffsäulen (4.2) mit fester Lage aus dem Wegpunkt- bzw. Teilstück-Seed, Wirkung auf Gleiter,
 * Figur in der Luft und Bomben über `lift(r)`, Flaute (4.5). Außerhalb des Glutriffs (Stufe 0) gibt es keine Säulen und keine
 * Wirkung: alle Rückgaben sind exakt 0 bzw. 1, Aufrufer addieren nichts (V1 bitgleich).
 *
 * Koordinaten wie die Simulation: Heimatinsel im Ursprung, Höhen relativ zum Herzstein-Fuß (≈ Inselkante, y 0). Säulen an einem
 * Wegpunkt liegen relativ zur Heimatinsel und ziehen beim Ab-/Anlegen mit der Ankerinsel mit (dieselbe Rechnung wie die
 * Ankerinsel, world/voyageView AnchorPlace); Säulen eines Teilstücks liegen weltfest entlang des Kurses (wie Sturmgut).
 */

export type EmberColumnKind = 'riff' | 'needle' | 'leg' | 'updraft' | 'vent';

export interface EmberColumn {
  id: string;
  kind: EmberColumnKind;
  /** aktuelle Lage (Simulation, m) und Radien */
  x: number; z: number; core: number; outer: number; bottom: number; top: number;
  /** in Benutzung (Pool) */
  on: boolean;
  /** Steigstoß (4.3): Phase, Zeit bis zum nächsten Stoß (idle) bzw. seit Beginn der Phase (pt), Faktor auf das Steigen */
  pulse: 'idle' | 'warn' | 'blow';
  next: number;
  pt: number;
  pmul: number;
  /** Stoß hat in diesem Schritt eingesetzt (Bomben-Kick, Klang) – gilt bis zum nächsten stepPulse */
  kick: boolean;
  /** Stärke 0..1 (Schlotsäule: Klappe baut die Säule in toggleTime s auf bzw. ab; sonst 1) */
  str: number;
  /**
   * M9 7.2: Insel unter der Säule (Nadelsäulen auf einer Ankerinsel): Versatz der Inselmitte zur Säulenmitte (m), Radius (0 = keine) und
   * Oberkante (relativ zum Herzstein-Fuß). Segler unterhalb der Oberkante kreisen um die Insel statt durch den Fels.
   */
  iox: number; ioz: number; ir: number; itop: number;
  /** M9 9.2: Oberkante ohne Steigstoß (Nordsiegel: der Ring liegt darüber; Infinity = wie top) */
  ptop: number;
}

/** M9 6.2: Steigschlot für die Glut (vom Spiel/Harness je Schritt gesetzt): Lage, Radien, Glocke, Stärke (Klappe) */
export interface VentSlot { on: boolean; x: number; z: number; core: number; outer: number; bell: number; str: number }
export const VENT_SLOTS = 2;
export const newVentSlots = (): VentSlot[] => Array.from({ length: VENT_SLOTS }, () => ({ on: false, x: 0, z: 0, core: 0, outer: 0, bell: 0, str: 0 }));

/** Lage einer Säule vor der Verschiebung durch die Fahrt: Wegpunkt-Säule (relativ zur Heimatinsel) bzw. Teilstück (s, seitlich) */
interface ColumnSrc { node: NodeId | null; bx: number; bz: number; s: number; lat: number }

/** Ankerplatz-Lage einer Ankerinsel (Mitte, m) – vom Spiel aus der echten Inselform gesetzt, sonst Schätzung */
export interface DockPos { x: number; z: number }

/** Schätzung des Ankerplatzes ohne Inselform (Harness): Heimatkante ≈ 30 m + Kantenabstand + Ankerinsel-Radius, Richtung dock.angleDeg */
export function estimateDock(id: NodeId): DockPos {
  const A = nodeDef(id).anchor;
  const d = TUNING.ember.thermal.riff.homeEdgeEst + (A ? A.edgeGap + A.radius : 0);
  const a = TUNING.travel.dock.angleDeg * DEG;
  return { x: Math.cos(a) * d, z: Math.sin(a) * d };
}

/**
 * Riffsäulen eines Wegpunkts (4.2): perNode Säulen aus dem Ankerinsel-Seed, Abstand dist m von der Heimatinsel-Mitte, nicht im Sektor
 * ± dockClearDeg um den Ankerplatz (dort liegt die Ankerinsel); gleichmäßig verteilt mit Streuung. Reine Funktion (Tests).
 */
export function nodeColumns(id: NodeId): { x: number; z: number }[] {
  const R = TUNING.ember.thermal.riff, A = nodeDef(id).anchor;
  if (!A || nodeDef(id).sheet !== 'ember') return [];
  const r = mulberry32((A.seed ^ hashStr('riff')) >>> 0);
  const n = R.perNode[0] + Math.floor(r() * (R.perNode[1] - R.perNode[0] + 1));
  const clear = R.dockClearDeg, dock = TUNING.travel.dock.angleDeg;
  // freier Bogen (360 − 2·clear) gleichmäßig auf n Säulen, je ± 35 % des Abstands gestreut
  const span = 360 - 2 * clear, step = span / n, a0 = dock + clear;
  const out: { x: number; z: number }[] = [];
  for (let i = 0; i < n; i++) {
    const deg = a0 + step * (i + 0.5) + (r() - 0.5) * step * R.spread;
    const d = R.dist[0] + (R.dist[1] - R.dist[0]) * r();
    out.push({ x: Math.cos(deg * DEG) * d, z: Math.sin(deg * DEG) * d });
  }
  return out;
}

/** Hochfund-Nadeln eines Wegpunkts: Relikt-Fundorte mit `height` (lokal zur Ankerinsel-Mitte) */
export function needleSpots(id: NodeId): { id: string; lx: number; lz: number; height: number }[] {
  return TUNING.relics.spawns.filter((q) => q.island === id && (q.height ?? 0) > 0)
    .map((q) => ({ id: q.id, lx: Math.cos(q.angleDeg * DEG) * q.r, lz: Math.sin(q.angleDeg * DEG) * q.r, height: q.height! }));
}

/** M9 7.3: Glutkern-Nadeln eines Wegpunkts (Mission 7 am Basaltwald) – lokal zur Ankerinsel-Mitte, Höhe über dem Plateau */
export const CORE_NODE: NodeId = 'L';
export function coreSpots(id: NodeId): { id: string; lx: number; lz: number; height: number }[] {
  if (id !== CORE_NODE) return [];
  return TUNING.missions.m7.cores.map((c) => ({ id: c.id, lx: Math.cos(c.deg * DEG) * c.r, lz: Math.sin(c.deg * DEG) * c.r, height: c.h }));
}

/** Säulen eines Teilstücks (weltfest): Strecke s ab Fahrtbeginn und seitlicher Abstand (abwechselnde Seite aus dem Seed) */
export function legColumns(id: LegId): { s: number; lat: number }[] {
  const l = legDef(id), R = TUNING.ember.thermal.riff;
  if (!l.ember) return [];
  const mul = l.ember.columnMul ?? 1;
  // M9 8.3: Teilstück mit eigenen Abständen (Aschestrom)
  const ev = l.ember.every ?? R.legEvery, sd = l.ember.side ?? R.legSide;
  const r = mulberry32((hashStr(id) ^ hashStr('riff')) >>> 0);
  const out: { s: number; lat: number }[] = [];
  let s = (ev[0] + (ev[1] - ev[0]) * r()) / mul * R.legFirst;
  while (s < l.length) {
    const side = r() < 0.5 ? -1 : 1;
    out.push({ s, lat: side * (sd[0] + (sd[1] - sd[0]) * r()) });
    s += (ev[0] + (ev[1] - ev[0]) * r()) / mul;
  }
  return out;
}

/** lift-Anteil 0..1 einer Säule bei Abstand r (Kern voll, zum Rand linear auf 0) – 4.2 */
export function liftFrac(r: number, core: number, outer: number): number {
  if (r >= outer) return 0;
  if (r <= core) return 1;
  return (outer - r) / (outer - core);
}

/** Lage der Insel für die Glutstufe */
export interface EmberContext {
  fighting: boolean;
  /** Schlusswelle/Ausbruch (Stufe 3; ab Stufe 2 der Umsetzung) */
  final?: boolean;
  /** Steigfund-Säule (vom Ereignis gesetzt): an, Lage */
  extra?: { on: boolean; x: number; z: number };
  /** M9 6.2: Steigschlote der Heimatinsel (höchstens VENT_SLOTS) */
  vents?: VentSlot[];
  /** 4.1: Zufallsstrom der Steigstöße – Spielstand-Seed und Welle (emberRng) */
  seed?: number;
  wave?: number;
  /** M9 6.4: Flaute der Mission (windMean je Welle) – fehlt: ember.windMean */
  windMean?: number;
  /** M9 10.4: Unterkante der Schlotsäulen (m, relativ zum Herzstein-Fuß) – fehlt: vent.column.bottom */
  ventBottom?: number;
}

/** M9 6.4: Schlotfeuer – Flaute je Welle (windMean der Ruhe vor und der Welle i, 0-basiert), Schlusswelle mit Glutstufe 3 */
export const isVentMission = (id: string) => id === 'm6';
export function m6WindMean(wavesDone: number): number {
  const W = TUNING.missions.m6.windByWave;
  return W[Math.max(0, Math.min(W.length - 1, wavesDone))];
}

/** Glut-Wind (4.5): gleiche Schwankung um ember.windMean, Grenzen windMin…windMax */
export function emberWind(t: number, mean: number = TUNING.ember.windMean): number {
  const W = TUNING.wind, E = TUNING.ember;
  const v = mean + W.slowAmp * Math.sin((2 * Math.PI * t) / W.slowPeriod) + W.fastAmp * Math.sin((2 * Math.PI * t) / W.fastPeriod + W.fastPhase);
  return Math.max(E.windMin, Math.min(E.windMax, v));
}

/** Stufe aus der Lage (4.1): außerhalb 0; Glutriff in Ruhe 1 (bzw. Stufe des Teilstücks), im Kampf mindestens 2, Schlusswelle 3 */
export function emberLevelFor(region: SheetId, fighting: boolean, legLevel: number, final = false): EmberLevel {
  if (region !== 'ember') return 0;
  const base = Math.max(1, legLevel);
  if (final) return 3;
  return (fighting ? Math.max(2, base) : base) as EmberLevel;
}

const POOL = 32;

export class Ember {
  /** wirksame Stufe (forced überschreibt die Region, Debug setEmber) */
  level: EmberLevel = 0;
  region: SheetId = 'cloud';
  forced: EmberLevel | null = null;
  /** Säulen (Pool, `count` belegt; nur `on` wirken) */
  readonly columns: EmberColumn[] = [];
  count = 0;
  private src: ColumnSrc[] = [];
  /** Ankerplätze (Spiel: aus der echten Inselform) */
  private docks = new Map<NodeId, DockPos>();
  /** Schlüssel der Säulen-Belegung (Wegpunkt bzw. Teilstück + Richtung) – Neuaufbau nur beim Wechsel */
  private key = '';
  private keyLeg: LegId | null = null;
  private keyNode: NodeId | null = null;
  private extraIdx = -1;
  /** Zähler (Tests): Neuaufbauten der Belegung */
  rebuilds = 0;

  constructor() {
    for (let i = 0; i < POOL; i++) {
      this.columns.push({ id: '', kind: 'riff', x: 0, z: 0, core: 0, outer: 0, bottom: 0, top: 0, on: false, pulse: 'idle', next: 0, pt: 0, pmul: 1, kick: false, str: 1, iox: 0, ioz: 0, ir: 0, itop: 0, ptop: Infinity });
      this.src.push({ node: null, bx: 0, bz: 0, s: 0, lat: 0 });
    }
  }

  /** Glut aktiv (Stufe ≥ 1)? */
  get active(): boolean { return this.level > 0; }

  setDock(id: NodeId, x: number, z: number) { this.docks.set(id, { x, z }); this.key = ''; }
  dockOf(id: NodeId): DockPos { return this.docks.get(id) ?? estimateDock(id); }

  reset() {
    this.level = 0; this.region = 'cloud'; this.count = 0; this.key = ''; this.extraIdx = -1; this.pulseKey = null; this.pulses = 0;
    for (const c of this.columns) { c.on = false; c.pulse = 'idle'; c.pmul = 1; c.kick = false; }
    for (const b of this.bells) b.on = false;
  }

  private add(id: string, kind: EmberColumnKind, node: NodeId | null, bx: number, bz: number, s = 0, lat = 0) {
    if (this.count >= POOL) return -1;
    const i = this.count++;
    const R = TUNING.ember.thermal.riff, c = this.columns[i], q = this.src[i];
    c.id = id; c.kind = kind; c.core = R.core; c.outer = R.outer; c.bottom = R.bottom; c.top = R.top; c.on = false; c.pulse = 'idle'; c.next = 0;
    c.pt = 0; c.pmul = 1; c.kick = false; c.str = 1; c.iox = 0; c.ioz = 0; c.ir = 0; c.itop = 0; c.ptop = Infinity;
    q.node = node; q.bx = bx; q.bz = bz; q.s = s; q.lat = lat;
    return i;
  }

  private addNode(id: NodeId) {
    if (nodeDef(id).sheet !== 'ember') return;
    const cols = nodeColumns(id);
    for (let k = 0; k < cols.length; k++) this.add(`${id}${k + 1}`, 'riff', id, cols[k].x, cols[k].z);
    const d = this.dockOf(id);
    const A = nodeDef(id).anchor!;
    const isl = (i: number, lx: number, lz: number) => { if (i < 0) return; const c = this.columns[i]; c.iox = -lx; c.ioz = -lz; c.ir = A.radius; c.itop = A.yOffset + TUNING.ember.thermal.riff.itopAbove; };
    for (const n of needleSpots(id)) isl(this.add(`${id}:${n.id}`, 'needle', id, d.x + n.lx, d.z + n.lz), n.lx, n.lz);
    // M9 7.3: Basaltnadeln mit Glutkern – je eine eigene Säule (Kern/Rand missions.m7.column)
    const MC = TUNING.missions.m7.column;
    for (const n of coreSpots(id)) {
      const i = this.add(`${id}:${n.id}`, 'needle', id, d.x + n.lx, d.z + n.lz);
      isl(i, n.lx, n.lz);
      if (i >= 0) { this.columns[i].core = MC.core; this.columns[i].outer = MC.outer; }
    }
    // M9 9.2: Siegelsäulen am Siegelriff (Lage vom Heimat-Mittelpunkt, solange die Insel dort liegt; unterwegs mit dem Ankerplatz)
    if (id === SEAL_NODE) {
      const M9 = TUNING.missions.m9;
      M9.seals.forEach((q, k) => {
        sealSpot(k, sp);
        const i = this.add(`${id}:seal-${q.id}`, 'riff', id, sp.x, sp.z);
        if (i < 0) return;
        const c = this.columns[i];
        c.core = q.core; c.outer = q.outer; c.bottom = M9.column.bottom; c.top = q.h + M9.column.topAbove;
        if (q.pulseOnly) c.ptop = q.h - M9.column.pulseShort;
      });
    }
  }

  /** Belegung neu (Ort gewechselt): Säulen des Wegpunkts bzw. beider Wegpunkte und des Teilstücks, dazu der Steigfund-Platz */
  private rebuild(v: { node: NodeId; trip: { leg: LegId; from: NodeId; to: NodeId } | null }) {
    this.count = 0; this.rebuilds++;
    for (const c of this.columns) c.on = false;
    const tr = v.trip;
    if (!tr) this.addNode(v.node);
    else {
      this.addNode(tr.from); this.addNode(tr.to);
      const lc = legColumns(tr.leg);
      for (let k = 0; k < lc.length; k++) this.add(`${tr.leg}:${k + 1}`, 'leg', null, 0, 0, lc[k].s, lc[k].lat);
    }
    this.extraIdx = this.add('updraft', 'updraft', null, 0, 0);
    // M9 6.2: Schlotsäulen der Heimatinsel (Lage = Sockel, fährt mit der Insel)
    this.ventIdx = this.count;
    const VC = TUNING.build.buildings.vent.column;
    for (let k = 0; k < VENT_SLOTS; k++) {
      const i = this.add(`vent${k}`, 'vent', null, 0, 0);
      if (i >= 0) { const c = this.columns[i]; c.bottom = VC.bottom; c.top = VC.top; }
    }
    this.pulseKey = null;
  }
  private ventIdx = -1;
  /** M9 6.2: warme Glocken der offenen Schlote (Bomben-Fall × bombGravMul im Radius, ab der Inselkante) */
  readonly bells: { on: boolean; x: number; z: number; r: number }[] = Array.from({ length: VENT_SLOTS }, () => ({ on: false, x: 0, z: 0, r: 0 }));
  /** Zufallsstrom der Steigstöße (emberRng), Schlüssel Ort|Welle */
  private rng: () => number = () => 0;
  /** Takt-Schlüssel (Säulensatz, Welle, Stufe 2/3): ändert er sich, beginnt ein neuer Zufallstakt – ohne Zeichenketten je Schritt */
  private pulseKey: string | null = null; private pulseWave = -1; private pulseLvl = 0;
  /** Zähler: begonnene Steigstöße (Ergebnis `ember.pulses`) */
  pulses = 0;

  /**
   * Ein fester Schritt: Stufe aus Region/Kampf, Säulen-Lagen aus dem Reisezustand. Keine Zufallszüge, keine Allokation je Schritt
   * (Neuaufbau der Belegung nur beim Ortswechsel).
   */
  step(_h: number, v: { node: NodeId; trip: { leg: LegId; dir: 1 | -1; from: NodeId; to: NodeId; dist: number; away: number } | null; remaining(): number }, c: EmberContext) {
    this.region = voyageRegion(v);
    const tr = v.trip;
    const legLevel = tr ? (legDef(tr.leg).ember?.level ?? 0) : 0;
    const lv = this.forced ?? emberLevelFor(this.region, c.fighting, legLevel, c.final);
    this.level = lv;
    if (lv === 0) {
      if (this.count > 0) { this.count = 0; this.key = ''; for (const col of this.columns) { col.on = false; col.pulse = 'idle'; col.pmul = 1; col.kick = false; } }
      for (const b of this.bells) b.on = false;
      return;
    }
    // R6: Ortswechsel ohne Zeichenkette je Schritt prüfen (Schlüssel nur beim Wechsel bauen – er speist den Stoß-Zufallsstrom)
    const kLeg = tr ? tr.leg : null, kNode = tr ? tr.from : v.node;
    if (this.key === '' || kLeg !== this.keyLeg || kNode !== this.keyNode) {
      this.keyLeg = kLeg; this.keyNode = kNode;
      this.key = tr ? `${tr.leg}:${tr.from}` : v.node;
      this.rebuild(v);
    }
    // Verschiebung der Wegpunkt-Säulen wie die Ankerinsel (AnchorPlace.update)
    const K = TUNING.travel.dock;
    let hOut = 0, hIn = 0, hd = 0;
    if (tr) { hd = tripHeading(v); hOut = clampDir(hd + 180) * DEG; hIn = clampDir(hd) * DEG; }
    const fx = Math.cos(hd * DEG), fz = Math.sin(hd * DEG);
    const rem = tr ? v.remaining() : 0;
    for (let i = 0; i < this.count; i++) {
      const col = this.columns[i], q = this.src[i];
      if (col.kind === 'updraft') {
        const e = c.extra;
        col.on = !!e && e.on;
        if (e) { col.x = e.x; col.z = e.z; }
        continue;
      }
      if (col.kind === 'vent') {
        const vs = c.vents?.[i - this.ventIdx];
        col.on = !!vs && vs.on && vs.str > 0;
        if (vs) { col.x = vs.x; col.z = vs.z; col.core = vs.core; col.outer = vs.outer; col.str = vs.str; col.bottom = c.ventBottom ?? TUNING.build.buildings.vent.column.bottom; }
        continue;
      }
      if (q.node) {
        let off = -1, dir = 0;
        if (!tr) { if (q.node === v.node) off = 0; }
        else if (q.node === tr.from && tr.away < K.spawnDistance) { off = tr.away; dir = hOut; }
        else if (q.node === tr.to && rem < K.spawnDistance) { off = rem; dir = hIn; }
        col.on = off >= 0;
        if (col.on) { col.x = q.bx + Math.cos(dir) * off; col.z = q.bz + Math.sin(dir) * off; }
      } else if (tr) {
        // Teilstück: weltfest, die Insel fährt vorbei (rel = s − dist entlang des Kurses)
        const rel = q.s - tr.dist;
        col.on = rel > -K.spawnDistance && rel < K.spawnDistance;
        col.x = fx * rel - fz * q.lat; col.z = fz * rel + fx * q.lat;
      } else col.on = false;
    }
    // Glocken: offene (aufgebaute) Schlote; Zu-Klappe ⇒ keine Glocke (6.3)
    for (let k = 0; k < VENT_SLOTS; k++) {
      const vs = c.vents?.[k], b = this.bells[k];
      b.on = !!vs && vs.on && vs.str >= TUNING.ember.thermal.minStr && vs.bell > 0;
      if (vs) { b.x = vs.x; b.z = vs.z; b.r = vs.bell; }
    }
  }

  /** Darf diese Säule stoßen? Riff-, Teilstück- und Nadelsäulen ab Stufe 2, Schlotsäulen erst in Stufe 3 (6.4 W4), Steigfund nie */
  private pulsable(c: EmberColumn): boolean {
    if (!c.on || c.kind === 'updraft') return false;
    return c.kind === 'vent' ? this.level >= 3 : this.level >= 2;
  }
  private pauseOf(): number {
    const P = TUNING.ember.pulse, ev = P.every[this.level >= 3 ? 3 : 2];
    return ev[0] + (ev[1] - ev[0]) * this.rng();
  }

  /**
   * 4.3 Steigstoß, ein fester Schritt (nach step): je Säule Pause → Vorwarnung warn s → Stoß duration s (Anstieg rampIn, Abfall rampOut),
   * Pausen aus emberRng = mulberry32(seed ^ hash(Ort) ^ Welle) – je Spielstand und Welle reproduzierbar. Höchstens maxVisible Säulen
   * zugleich in Vorwarnung/Stoß (die übrigen warten). Unter Stufe 2 ruhen alle Säulen (Faktor 1). Keine Allokation je Schritt.
   */
  stepPulse(h: number, c: EmberContext) {
    const P = TUNING.ember.pulse;
    for (let i = 0; i < this.count; i++) this.columns[i].kick = false;
    if (this.level < 2 && this.forcedPulses === 0) {
      for (let i = 0; i < this.count; i++) { const col = this.columns[i]; col.pulse = 'idle'; col.pmul = 1; col.next = 0; }
      this.pulseKey = null;
      return;
    }
    const wave = c.wave ?? 0, lvl = this.level >= 3 ? 3 : 2;
    if (this.key !== this.pulseKey || wave !== this.pulseWave || lvl !== this.pulseLvl) {
      this.pulseKey = this.key; this.pulseWave = wave; this.pulseLvl = lvl;
      this.rng = mulberry32(((c.seed ?? 0) ^ hashStr(this.key) ^ (c.wave ?? 0)) >>> 0);
      // versetzter Takt: erste Vorwarnung irgendwo in der ersten Pause
      for (let i = 0; i < this.count; i++) { const col = this.columns[i]; if (col.pulse === 'idle') col.next = this.pauseOf() * this.rng(); }
    }
    let busy = 0;
    for (let i = 0; i < this.count; i++) if (this.columns[i].on && this.columns[i].pulse !== 'idle') busy++;
    for (let i = 0; i < this.count; i++) {
      const col = this.columns[i];
      if (col.pulse === 'idle') {
        col.pmul = 1;
        if (!this.pulsable(col)) continue;
        col.next -= h;
        if (col.next <= 0 && busy < P.maxVisible) { col.pulse = 'warn'; col.pt = 0; busy++; }
        continue;
      }
      if (!col.on) { col.pulse = 'idle'; col.pmul = 1; col.next = this.pauseOf(); busy--; continue; }
      col.pt += h;
      if (col.pulse === 'warn') {
        col.pmul = 1;
        if (col.pt >= P.warn - 1e-9) { col.pulse = 'blow'; col.pt = 0; col.kick = true; this.pulses++; }
      } else if (col.pt >= P.duration - 1e-9) {
        col.pulse = 'idle'; col.pmul = 1; col.next = this.pauseOf(); busy--;
        if (this.forcedPulses > 0) this.forcedPulses--;
      }
      if (col.pulse === 'blow') {
        const e = Math.min(1, col.pt / P.rampIn, (P.duration - col.pt) / P.rampOut);
        col.pmul = 1 + (P.mul - 1) * Math.max(0, e);
      }
    }
  }
  /** Debug forcePulse: Steigstoß jetzt (Vorwarnung läuft) an Säule id bzw. der ersten ruhenden – auch unter Stufe 2 */
  private forcedPulses = 0;
  forcePulse(id?: string): string {
    for (let i = 0; i < this.count; i++) {
      const col = this.columns[i];
      if (!col.on || col.kind === 'updraft' || (id ? col.id !== id : col.pulse !== 'idle')) continue;
      col.pulse = 'warn'; col.pt = 0; col.pmul = 1;
      if (this.level < 2) this.forcedPulses++;
      return col.id;
    }
    return '';
  }

  /**
   * Stärkster lift-Anteil 0..1 an (x, y, z) über alle Säulen (Kern 1, Rand 0), oben über topFade m auslaufend, unter der Unterkante 0.
   * Stufe 0: 0.
   */
  frac(x: number, y: number, z: number, pulsed = false): number {
    if (this.level === 0) return 0;
    const fade = TUNING.ember.thermal.figure.topFade;
    let best = 0;
    for (let i = 0; i < this.count; i++) {
      const c = this.columns[i];
      // M9 9.2: Nordsiegel – ohne Steigstoß endet die Säule unter dem Ring
      const top = c.pulse === 'blow' ? c.top : Math.min(c.top, c.ptop);
      if (!c.on || y < c.bottom || y > top) continue;
      const dx = x - c.x, dz = z - c.z;
      if (dx * dx + dz * dz >= c.outer * c.outer) continue;
      let f = liftFrac(Math.sqrt(dx * dx + dz * dz), c.core, c.outer) * c.str;
      if (y > top - fade) f *= (top - y) / fade;
      if (pulsed) f *= c.pmul;
      if (f > best) best = f;
    }
    return best;
  }

  /** 4.3: Liegt (x, y, z) in einer Säule, deren Steigstoß in diesem Schritt einsetzt? (Bomben-Kick) */
  kicked(x: number, y: number, z: number): boolean {
    if (this.level === 0) return false;
    for (let i = 0; i < this.count; i++) {
      const c = this.columns[i];
      if (!c.kick || !c.on || y < c.bottom || y > c.top) continue;
      if ((x - c.x) ** 2 + (z - c.z) ** 2 < c.outer * c.outer) return true;
    }
    return false;
  }
  /** Index der Säule, in deren Rand (x, z) liegt (−1 = keine) – Debug, Hinweise */
  columnAt(x: number, z: number, y = 0): number {
    if (this.level === 0) return -1;
    for (let i = 0; i < this.count; i++) {
      const c = this.columns[i];
      if (!c.on || y < c.bottom || y > c.top) continue;
      if ((x - c.x) ** 2 + (z - c.z) ** 2 < c.outer * c.outer) return i;
    }
    return -1;
  }

  /** Stufenfaktor 1,0 / 1,1 / 1,2 */
  get mul(): number { return TUNING.ember.levelMul[this.level] ?? 0; }
  /** Ziel-Steigrate des Gleiters (m/s) an (x, y, z) */
  gliderLift(x: number, y: number, z: number): number {
    // 4.3: im Steigstoß × pulse.mul; oberhalb boundsMaxY − ceilingDamp auf × 1 gedämpft (nie über den Flugraum)
    const ceil = TUNING.glider.boundsMaxY - TUNING.ember.pulse.ceilingDamp;
    const f = this.frac(x, y, z, y < ceil);
    return f > 0 ? f * TUNING.ember.thermal.glider.lift * this.mul : 0;
  }
  /** Ziel-Steigrate der Figur in der Luft (m/s) */
  figureLift(x: number, y: number, z: number): number { const f = this.frac(x, y, z); return f > 0 ? f * TUNING.ember.thermal.figure.lift * this.mul : 0; }
  /** Fallbeschleunigungs-Faktor einer Bombe an (x, y, z): × bombGravMul innerhalb des Rands, sonst 1 */
  bombGravMul(x: number, y: number, z: number): number {
    if (this.level === 0) return 1;
    // 6.2 warme Glocke: horizontal im Radius eines offenen Schlots, oberhalb der Säulen-Unterkante (Faktor gilt einmal)
    for (const b of this.bells) if (b.on && y >= TUNING.build.buildings.vent.column.bottom && (x - b.x) ** 2 + (z - b.z) ** 2 < b.r * b.r) return TUNING.ember.thermal.bombGravMul;
    for (let i = 0; i < this.count; i++) {
      const c = this.columns[i];
      if (!c.on || y < c.bottom || y > c.top || c.str < TUNING.ember.thermal.minStr) continue;
      if ((x - c.x) ** 2 + (z - c.z) ** 2 < c.outer * c.outer) return TUNING.ember.thermal.bombGravMul;
    }
    return 1;
  }
  /** Zahl der wirkenden Säulen (Debug) */
  get onCount(): number { let n = 0; for (let i = 0; i < this.count; i++) if (this.columns[i].on) n++; return n; }
}

const sp = { x: 0, y: 0, z: 0 };
