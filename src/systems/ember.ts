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

export type EmberColumnKind = 'riff' | 'needle' | 'leg' | 'updraft';

export interface EmberColumn {
  id: string;
  kind: EmberColumnKind;
  /** aktuelle Lage (Simulation, m) und Radien */
  x: number; z: number; core: number; outer: number; bottom: number; top: number;
  /** in Benutzung (Pool) */
  on: boolean;
  /** Steigstoß (Stufe 2 der Umsetzung): Phase und Zeit bis zum nächsten Stoß */
  pulse: 'idle' | 'warn' | 'blow';
  next: number;
}

/** Lage einer Säule vor der Verschiebung durch die Fahrt: Wegpunkt-Säule (relativ zur Heimatinsel) bzw. Teilstück (s, seitlich) */
interface ColumnSrc { node: NodeId | null; bx: number; bz: number; s: number; lat: number }

/** Ankerplatz-Lage einer Ankerinsel (Mitte, m) – vom Spiel aus der echten Inselform gesetzt, sonst Schätzung */
export interface DockPos { x: number; z: number }

/** Schätzung des Ankerplatzes ohne Inselform (Harness): Heimatkante ≈ 30 m + Kantenabstand + Ankerinsel-Radius, Richtung dock.angleDeg */
export function estimateDock(id: NodeId): DockPos {
  const A = nodeDef(id).anchor;
  const d = 30 + (A ? A.edgeGap + A.radius : 0);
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
    const deg = a0 + step * (i + 0.5) + (r() - 0.5) * step * 0.7;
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

/** Säulen eines Teilstücks (weltfest): Strecke s ab Fahrtbeginn und seitlicher Abstand (abwechselnde Seite aus dem Seed) */
export function legColumns(id: LegId): { s: number; lat: number }[] {
  const l = legDef(id), R = TUNING.ember.thermal.riff;
  if (!l.ember) return [];
  const mul = l.ember.columnMul ?? 1;
  const r = mulberry32((hashStr(id) ^ hashStr('riff')) >>> 0);
  const out: { s: number; lat: number }[] = [];
  let s = (R.legEvery[0] + (R.legEvery[1] - R.legEvery[0]) * r()) / mul * 0.5;
  while (s < l.length) {
    const side = r() < 0.5 ? -1 : 1;
    out.push({ s, lat: side * (R.legSide[0] + (R.legSide[1] - R.legSide[0]) * r()) });
    s += (R.legEvery[0] + (R.legEvery[1] - R.legEvery[0]) * r()) / mul;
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
}

/** Glut-Wind (4.5): gleiche Schwankung um ember.windMean, Grenzen windMin…windMax */
export function emberWind(t: number): number {
  const W = TUNING.wind, E = TUNING.ember;
  const v = E.windMean + W.slowAmp * Math.sin((2 * Math.PI * t) / W.slowPeriod) + W.fastAmp * Math.sin((2 * Math.PI * t) / W.fastPeriod + W.fastPhase);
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
  private extraIdx = -1;
  /** Zähler (Tests): Neuaufbauten der Belegung */
  rebuilds = 0;

  constructor() {
    for (let i = 0; i < POOL; i++) {
      this.columns.push({ id: '', kind: 'riff', x: 0, z: 0, core: 0, outer: 0, bottom: 0, top: 0, on: false, pulse: 'idle', next: 0 });
      this.src.push({ node: null, bx: 0, bz: 0, s: 0, lat: 0 });
    }
  }

  /** Glut aktiv (Stufe ≥ 1)? */
  get active(): boolean { return this.level > 0; }

  setDock(id: NodeId, x: number, z: number) { this.docks.set(id, { x, z }); this.key = ''; }
  dockOf(id: NodeId): DockPos { return this.docks.get(id) ?? estimateDock(id); }

  reset() {
    this.level = 0; this.region = 'cloud'; this.count = 0; this.key = ''; this.extraIdx = -1;
    for (const c of this.columns) c.on = false;
  }

  private add(id: string, kind: EmberColumnKind, node: NodeId | null, bx: number, bz: number, s = 0, lat = 0) {
    if (this.count >= POOL) return -1;
    const i = this.count++;
    const R = TUNING.ember.thermal.riff, c = this.columns[i], q = this.src[i];
    c.id = id; c.kind = kind; c.core = R.core; c.outer = R.outer; c.bottom = R.bottom; c.top = R.top; c.on = false; c.pulse = 'idle'; c.next = 0;
    q.node = node; q.bx = bx; q.bz = bz; q.s = s; q.lat = lat;
    return i;
  }

  private addNode(id: NodeId) {
    if (nodeDef(id).sheet !== 'ember') return;
    const cols = nodeColumns(id);
    for (let k = 0; k < cols.length; k++) this.add(`${id}${k + 1}`, 'riff', id, cols[k].x, cols[k].z);
    const d = this.dockOf(id);
    for (const n of needleSpots(id)) this.add(`${id}:${n.id}`, 'needle', id, d.x + n.lx, d.z + n.lz);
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
  }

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
      if (this.count > 0) { this.count = 0; this.key = ''; for (const col of this.columns) col.on = false; }
      return;
    }
    const key = tr ? `${tr.leg}:${tr.from}` : v.node;
    if (key !== this.key) { this.key = key; this.rebuild(v); }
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
  }

  /**
   * Stärkster lift-Anteil 0..1 an (x, y, z) über alle Säulen (Kern 1, Rand 0), oben über topFade m auslaufend, unter der Unterkante 0.
   * Stufe 0: 0.
   */
  frac(x: number, y: number, z: number): number {
    if (this.level === 0) return 0;
    const fade = TUNING.ember.thermal.figure.topFade;
    let best = 0;
    for (let i = 0; i < this.count; i++) {
      const c = this.columns[i];
      if (!c.on || y < c.bottom || y > c.top) continue;
      const dx = x - c.x, dz = z - c.z;
      if (dx * dx + dz * dz >= c.outer * c.outer) continue;
      let f = liftFrac(Math.sqrt(dx * dx + dz * dz), c.core, c.outer);
      if (y > c.top - fade) f *= (c.top - y) / fade;
      if (f > best) best = f;
    }
    return best;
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
  gliderLift(x: number, y: number, z: number): number { const f = this.frac(x, y, z); return f > 0 ? f * TUNING.ember.thermal.glider.lift * this.mul : 0; }
  /** Ziel-Steigrate der Figur in der Luft (m/s) */
  figureLift(x: number, y: number, z: number): number { const f = this.frac(x, y, z); return f > 0 ? f * TUNING.ember.thermal.figure.lift * this.mul : 0; }
  /** Fallbeschleunigungs-Faktor einer Bombe an (x, y, z): × bombGravMul innerhalb des Rands, sonst 1 */
  bombGravMul(x: number, y: number, z: number): number {
    if (this.level === 0) return 1;
    for (let i = 0; i < this.count; i++) {
      const c = this.columns[i];
      if (!c.on || y < c.bottom || y > c.top) continue;
      if ((x - c.x) ** 2 + (z - c.z) ** 2 < c.outer * c.outer) return TUNING.ember.thermal.bombGravMul;
    }
    return 1;
  }
  /** Zahl der wirkenden Säulen (Debug) */
  get onCount(): number { let n = 0; for (let i = 0; i < this.count; i++) if (this.columns[i].on) n++; return n; }
}
