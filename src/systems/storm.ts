import { TUNING, type SheetId, type StormLevel } from '../config/tuning';
import { DEG } from '../core/math';
import { hashStr, mulberry32 } from './voyage';

/**
 * M7 4 – Sturm (docs/specs/M7-sturmguertel.md). DOM-frei, vom Spiel und vom Balance-Harness gemeinsam genutzt.
 * Stufe je Region/Phase (4.1), Böen-Zeitplan mit Vorwarnung (4.2) aus einem eigenen Zufallsstrom
 * `mulberry32(seed ^ hash(Ort) ^ Welle)`, Beschleunigungen für Gleiter, Figur in der Luft, Geschosse und Bomben, Windrad-Faktor,
 * Sicht-Zielwerte (4.4). Außerhalb des Sturmgürtels (Stufe 0) bleibt alles bitgleich: env = 0, keine Zufallszüge, Aufrufer
 * prüfen `active` bzw. `env > 0`, bevor sie etwas addieren.
 * Stufe 2 (4.3): Blitze nur im Kampf (Stufe ≥ 2) und in angekündigten Gewitterzellen auf Fahrt – eigener Zufallsstrom je Ort und
 * Welle, Ziel beim Beginn des Blitzmals (am Endziel nach dem Umlenken), Einschlag nach strike.warn s. Zielwahl und Wirkung liefert
 * der Kampf (CombatSim.pickStrike/strikeImpact) über die Rückrufe `pick`/`impact`.
 */
export type GustPhase = 'idle' | 'warn' | 'blow';

/** Ziel eines Blitzes: freier Boden, Gebäude (Sockel) oder ein Blitzfänger, der den Blitz umgelenkt hat */
export interface StrikeTarget {
  kind: 'ground' | 'building' | 'rod';
  /** Einschlagpunkt (Boden bzw. Sockel-Oberkante) */
  x: number; y: number; z: number;
  /** Sockel des getroffenen Gebäudes bzw. des fangenden Masts (−1 = Boden) */
  socket: number;
  /** ursprünglich gewähltes Gebäude (vor dem Umlenken; −1 = keins) */
  from: number;
}
export const newStrikeTarget = (): StrikeTarget => ({ kind: 'ground', x: 0, y: 0, z: 0, socket: -1, from: -1 });

/** Gebäude-Zielwahl (4.3 Schritt 1): gewichtet mit der Collider-Höhe; r ∈ [0, 1). −1 = kein Gebäude */
export function pickWeighted(heights: ArrayLike<number>, r: number): number {
  let sum = 0;
  for (let i = 0; i < heights.length; i++) sum += Math.max(0, heights[i]);
  if (sum <= 0) return -1;
  let x = r * sum;
  for (let i = 0; i < heights.length; i++) {
    const w = Math.max(0, heights[i]);
    if (w <= 0) continue;
    if (x < w) return i;
    x -= w;
  }
  for (let i = heights.length - 1; i >= 0; i--) if (heights[i] > 0) return i;
  return -1;
}

/**
 * Umlenken (4.3 Schritt 2): Ragt das Zielgebäude (Mitte x, z; Collider-Radius reach) in den Fangradius eines fertigen Blitzfängers,
 * schlägt der Blitz dort ein; bei mehreren der nächstgelegene. rods: Lage und Radius je Mast (r ≤ 0 = kein Mast). −1 = keiner.
 * M7 Stufe 3 (V5): gemessen bis zur Gebäudekante (reach), nicht bis zur Mitte – „was den Fangkreis berührt, ist geschützt“.
 */
export function redirectToRod(x: number, z: number, rods: readonly { x: number; z: number; r: number }[], reach = 0): number {
  let best = -1, bestD = Infinity;
  for (let i = 0; i < rods.length; i++) {
    const q = rods[i];
    if (q.r <= 0) continue;
    const d = Math.hypot(x - q.x, z - q.z);
    if (d - reach <= q.r + 1e-9 && d < bestD) { bestD = d; best = i; }
  }
  return best;
}

/**
 * Kettenblitz (5.3): erstes Ziel = nächster Gegner ≤ range m um (x, y, z), danach bis zu hops Sprünge zum jeweils nächsten noch
 * nicht getroffenen Gegner ≤ hopRange m. Schreibt die Indizes in `out` (Länge = Treffer) und gibt die Zahl zurück. Keine Allokation.
 */
export function chainTargets(x: number, y: number, z: number, enemies: readonly { alive: boolean; x: number; y: number; z: number }[], out: number[]): number {
  const C = TUNING.combat.rod.chain;
  let n = 0, cx = x, cy = y, cz = z, reach: number = C.range;
  for (let hop = 0; hop <= C.hops; hop++) {
    let best = -1, bestD = Infinity;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive) continue;
      let used = false;
      for (let k = 0; k < n; k++) if (out[k] === i) { used = true; break; }
      if (used) continue;
      const d = Math.hypot(e.x - cx, e.y - cy, e.z - cz);
      if (d <= reach && d < bestD) { bestD = d; best = i; }
    }
    if (best < 0) break;
    out[n++] = best;
    const e = enemies[best];
    cx = e.x; cy = e.y; cz = e.z; reach = C.hopRange;
  }
  return n;
}

/** Schaden des Sprungs k (0 = erstes Ziel): damage · falloff^k */
export const chainDamage = (k: number) => TUNING.combat.rod.chain.damage * Math.pow(TUNING.combat.rod.chain.falloff, k);
/**
 * M7 Stufe 3 (Vorbereitung 8.2): Schaden des Sprungs k an einem Ziel – Teile des Sturmträgers (carrierPart gesetzt) nehmen
 * × chain.carrierMul. Der Abfall je Sprung bleibt; der Bonus gilt je getroffenem Teil.
 */
export const chainHitDamage = (k: number, target: { carrierPart: unknown }) =>
  chainDamage(k) * (target.carrierPart ? TUNING.combat.rod.chain.carrierMul : 1);

/**
 * Lichtsicherheit (4.5, V17): höchstens maxFlashesPerSec Aufhellungen in jedem 1-s-Fenster (Echtzeit). Ring der letzten Zeitpunkte;
 * allow(t) trägt ein und gibt true zurück, wenn die Aufhellung gezeigt werden darf. Keine Allokation.
 */
export class FlashLimiter {
  private ring: number[];
  private i = 0;
  shown = 0; dropped = 0;
  private readonly max: number;
  constructor(max: number = TUNING.storm.strike.maxFlashesPerSec) {
    this.max = Math.max(0, Math.floor(max));
    this.ring = new Array<number>(Math.max(1, this.max)).fill(-Infinity);
  }
  allow(t: number): boolean {
    // max = 0: keine Aufhellung erlaubt (sonst Index % 0 = NaN)
    if (this.max === 0) { this.dropped++; return false; }
    // ältester der letzten max Einträge muss ≥ 1 s zurückliegen
    if (t - this.ring[this.i] < 1 - 1e-9) { this.dropped++; return false; }
    this.ring[this.i] = t; this.i = (this.i + 1) % this.max; this.shown++;
    return true;
  }
  /** Zeitpunkte (Debug) */
  times(): number[] { return this.ring.filter((x) => Number.isFinite(x)).sort((a, b) => a - b); }
  reset() { this.ring.fill(-Infinity); this.i = 0; this.shown = 0; this.dropped = 0; }
}

/** Lage der Insel für die Stufe: Region, Kampf (Vorwarnung/Angriff einer Mission oder eines Hinterhalts), Stufe des Teilstücks */
export interface StormContext {
  region: SheetId;
  fighting: boolean;
  /** Sturmstufe des befahrenen Teilstücks (G–H: 2), sonst 0 */
  legLevel: 0 | 1 | 2 | 3;
  /** Böen-Faktor des Teilstücks (Böenschneise ×1,5) */
  gustMul: number;
  /** Ort für den Zufallsstrom (Wegpunkt oder Teilstück) und Welle */
  place: string;
  wave: number;
  seed: number;
  /** Stufe 2: Gewitterzelle des Teilstücks gerade aktiv (Insel fährt durch den Abschnitt) */
  cell?: boolean;
  /** Schadensfaktor der Zelle (E–F 0,5) bzw. Härte der Welle; erste firstGround Einschläge der Zelle auf freien Boden */
  damageMul?: number;
  firstGround?: number;
  /** Blitze freigeschaltet (Blitzfänger-Relikt gefunden, 2: „nie ist der Gegenspieler zuerst da“) */
  strikeOk?: boolean;
  /** M7 9: nach dem Kampagnenende nur Böenzeit (Stufe 1, auch im Kampf; Zellen auf Fahrt bleiben) */
  calmOnly?: boolean;
}

/** Stufe aus der Lage (4.1): Wolkenmeer 0; Sturmgürtel in Ruhe 1 (bzw. Stufe des Teilstücks), im Kampf mindestens 2 */
export function stormLevelFor(c: Pick<StormContext, 'region' | 'fighting' | 'legLevel' | 'calmOnly'>): StormLevel {
  if (c.region !== 'storm') return 0;
  if (c.calmOnly) return 1;
  const base = Math.max(1, c.legLevel) as StormLevel;
  return c.fighting ? (Math.max(2, base) as StormLevel) : base;
}

/** Hüllkurve einer Böe (t s seit Beginn der Böe): Anstieg/Abfall je `ramp` s, dazwischen 1 */
export function gustEnvelope(t: number): number {
  const G = TUNING.storm.gust;
  if (t <= 0 || t >= G.duration) return 0;
  if (t < G.ramp) return t / G.ramp;
  if (t > G.duration - G.ramp) return (G.duration - t) / G.ramp;
  return 1;
}

export class Storm {
  /** wirksame Stufe (forced überschreibt die Region, Debug setStorm) */
  level: StormLevel = 0;
  region: SheetId = 'cloud';
  forced: StormLevel | null = null;
  /** Böe: Phase, Zeit in der Phase, Zeit bis zur nächsten Vorwarnung, Richtung (Grad, AUS der sie weht), Stufe der Böe */
  phase: GustPhase = 'idle';
  t = 0;
  next = 0;
  dir = 0;
  gustLevel: 1 | 2 | 3 = 1;
  /** Böen-Faktor des Teilstücks zur Zeit der Böe */
  mul = 1;
  /** Hüllkurve 0..1 (nur in der Böe > 0) und Schubrichtung (Einheitsvektor xz, nach Lee) */
  env = 0;
  ux = 0;
  uz = 0;
  /** Zähler (Harness, Tests): Böen, Vorwarnungen (Darstellung/Ton vergleichen ihn je Bild – mehrere Schritte je Bild) */
  gusts = 0;
  warns = 0;
  /** Beginn einer Böe/Vorwarnung in diesem Schritt (Ton, Wimpel, Schlierenwand, Gleiter-Rollimpuls) */
  warnedNow = false;
  blewNow = false;
  /** Schlüssel des Zeitplans (Ort, Welle, Stufe, Seed) – verglichen ohne Zeichenketten-Bau je Schritt */
  private kPlace = '';
  private kWave = -1;
  private kLevel = -1;
  private kSeed = -1;
  private rng: () => number = mulberry32(1);

  // ----- Blitze (Stufe 2) -----
  /** Blitzmal läuft ('warn') oder nicht; Zeit im Blitzmal; Zeit bis zum nächsten Blitzmal */
  strikePhase: 'idle' | 'warn' = 'idle';
  strikeT = 0;
  strikeNext = 0;
  /** Ziel des laufenden Blitzmals (Endziel nach dem Umlenken) und letzter Einschlag */
  readonly target: StrikeTarget = newStrikeTarget();
  readonly last: StrikeTarget = newStrikeTarget();
  lastT = -1;
  /** Blitze erlaubt (Kampf mit Stufe ≥ 2 bzw. Zelle; freigeschaltet) */
  strikeLive = false;
  /** Zähler: Blitzmale, Einschläge; Einschläge im aktuellen Ort (erste firstGround auf Boden) */
  strikeWarns = 0;
  strikes = 0;
  private strikesHere = 0;
  /** Schaden dieses Einschlags: Faktor (Zelle/Härte) */
  damageMul = 1;
  private firstGround = 0;
  private sKey = '';
  private sWave = -1;
  private sSeed = -1;
  private srng: () => number = mulberry32(2);
  /** Rückrufe des Kampfs: Ziel wählen (false = kein Ziel – Blitz fällt aus) und Einschlag ausführen */
  pick: ((out: StrikeTarget, groundOnly: boolean, r: () => number) => boolean) | null = null;
  impact: ((t: StrikeTarget, damageMul: number) => void) | null = null;
  /** Beginn eines Blitzmals in diesem Schritt (Ton, Darstellung) */
  strikeWarnedNow = false;
  struckNow = false;

  /** Sturm aktiv (Stufe ≥ 1)? */
  get active(): boolean { return this.level > 0; }

  /** Zustand neu (Spielstand laden, Neustart) */
  reset() {
    this.strikePhase = 'idle'; this.strikeT = 0; this.strikeNext = 0; this.strikeLive = false; this.strikes = 0; this.strikeWarns = 0; this.strikesHere = 0;
    this.sKey = ''; this.lastT = -1; this.strikeWarnedNow = false; this.struckNow = false;
    this.level = 0; this.region = 'cloud'; this.phase = 'idle'; this.t = 0; this.next = 0; this.dir = 0; this.gustLevel = 1; this.mul = 1;
    this.env = 0; this.ux = 0; this.uz = 0; this.gusts = 0; this.warnedNow = false; this.blewNow = false; this.kPlace = ''; this.kLevel = -1;
  }

  private interval(lv: 1 | 2 | 3): number {
    const e = TUNING.storm.levels[lv].gustEvery;
    return e[0] + (e[1] - e[0]) * this.rng();
  }

  /** Ein fester Schritt. Wechselt Ort/Welle/Stufe, beginnt der Zeitplan neu (reproduzierbar je Ort und Welle). */
  step(h: number, c: StormContext) {
    this.warnedNow = false; this.blewNow = false;
    this.region = c.region;
    const lv = this.forced ?? stormLevelFor(c);
    this.stepStrikes(h, c, lv);
    if (lv === 0) {
      if (this.level !== 0 || this.phase !== 'idle' || this.env !== 0) { this.phase = 'idle'; this.env = 0; this.t = 0; }
      this.level = 0;
      this.kPlace = ''; this.kLevel = -1;
      return;
    }
    const G = TUNING.storm.gust;
    if (c.place !== this.kPlace || c.wave !== this.kWave || lv !== this.kLevel || c.seed !== this.kSeed) {
      // neuer Ort, neue Welle oder neue Stufe: Zeitplan neu aus dem eigenen Strom; eine laufende Böe weht zu Ende
      this.kPlace = c.place; this.kWave = c.wave; this.kLevel = lv; this.kSeed = c.seed;
      this.rng = mulberry32((c.seed ^ hashStr(c.place) ^ Math.imul(c.wave + 1, 0x9e3779b1)) >>> 0);
      if (this.phase === 'idle') {
        const e = TUNING.storm.levels[lv as 1 | 2 | 3].gustEvery;
        this.next = G.firstMin + (e[0] - G.firstMin) * this.rng();
      }
    }
    this.level = lv;
    this.mul = c.gustMul;
    if (this.phase === 'idle') {
      this.env = 0;
      this.next -= h;
      if (this.next <= 0) {
        this.phase = 'warn'; this.t = 0;
        this.gustLevel = lv as 1 | 2 | 3;
        this.dir = TUNING.storm.fromDeg + (this.rng() * 2 - 1) * G.spreadDeg;
        const a = (this.dir + 180) * DEG;
        this.ux = Math.cos(a); this.uz = Math.sin(a);
        this.warnedNow = true; this.warns++;
      }
    } else if (this.phase === 'warn') {
      this.t += h;
      if (this.t >= G.warn - 1e-9) { this.phase = 'blow'; this.t = 0; this.gusts++; this.blewNow = true; }
    } else {
      this.t += h;
      this.env = gustEnvelope(this.t);
      if (this.t >= G.duration - 1e-9) {
        this.phase = 'idle'; this.t = 0; this.env = 0;
        // Abstand Beginn zu Beginn (gustEvery) – Vorwarnung und Böe liegen darin
        this.next = Math.max(0, this.interval(this.gustLevel) - G.warn - G.duration);
      }
    }
  }

  /**
   * Blitze (4.3): erlaubt bei Stufe ≥ 2 im Kampf (erzwungene Stufe ≥ 2 zählt als Kampf) oder in einer Gewitterzelle, wenn
   * freigeschaltet. Zeitplan aus eigenem Strom je Ort/Welle; Blitzmal warn s, dann Einschlag. Ein laufendes Blitzmal schlägt
   * immer ein (auch wenn der Kampf gerade endet – es war 2 s angekündigt).
   */
  private stepStrikes(h: number, c: StormContext, lv: StormLevel) {
    this.strikeWarnedNow = false; this.struckNow = false;
    const S = TUNING.storm.strike;
    const fight = lv >= 2 && (c.fighting || (this.forced ?? 0) >= 2);
    const live = (c.strikeOk ?? false) && (fight || !!c.cell);
    this.strikeLive = live;
    if (this.strikePhase === 'warn') {
      this.strikeT += h;
      if (this.strikeT >= S.warn - 1e-9) {
        this.strikePhase = 'idle'; this.strikeT = 0;
        Object.assign(this.last, this.target);
        this.strikes++; this.strikesHere++; this.struckNow = true; this.lastT = 0;
        this.impact?.(this.target, this.damageMul);
      }
    }
    if (this.lastT >= 0) this.lastT += h;
    if (!live) { this.sKey = ''; return; }
    const key = c.place, wave = c.fighting ? c.wave : -1;
    if (key !== this.sKey || wave !== this.sWave || c.seed !== this.sSeed) {
      this.sKey = key; this.sWave = wave; this.sSeed = c.seed;
      this.srng = mulberry32((c.seed ^ hashStr(c.place) ^ Math.imul(wave + 2, 0x85ebca6b) ^ 0x5bd1e995) >>> 0);
      this.strikeNext = S.firstMin + (this.every(lv, !!c.cell && !fight)[0] - S.firstMin) * this.srng();
      this.strikesHere = 0;
    }
    this.damageMul = c.damageMul ?? 1;
    this.firstGround = c.firstGround ?? 0;
    // Abstand Beginn zu Beginn (das laufende Blitzmal zählt mit); nie zwei Blitzmale zugleich
    this.strikeNext -= h;
    if (this.strikeNext > 0 || this.strikePhase !== 'idle') return;
    const e = this.every(lv, !!c.cell && !fight);
    this.strikeNext = e[0] + (e[1] - e[0]) * this.srng();
    this.begin(this.strikesHere < this.firstGround);
  }

  /** Abstand der Blitze (Beginn zu Beginn): Stufe 2/3 laut Tabelle; Zellen storm.strike.cellEvery */
  private every(lv: StormLevel, cell: boolean): readonly number[] {
    const L = TUNING.storm.levels;
    return cell ? TUNING.storm.strike.cellEvery : L[Math.max(2, lv) as 2 | 3].strikeEvery ?? L[2].strikeEvery!;
  }

  /** Blitzmal beginnen: Ziel über den Kampf wählen; ohne Ziel fällt der Blitz aus. */
  private begin(groundOnly: boolean): boolean {
    if (!this.pick || !this.pick(this.target, groundOnly, this.srng)) return false;
    this.strikePhase = 'warn'; this.strikeT = 0; this.strikeWarns++; this.strikeWarnedNow = true;
    return true;
  }

  /** Debug forceStrike: Blitzmal jetzt auf ein gegebenes Ziel (bereits umgelenkt) bzw. über die Zielwahl */
  forceStrike(t?: StrikeTarget): boolean {
    if (this.strikePhase === 'warn') return false;
    if (t) { Object.assign(this.target, t); this.strikePhase = 'warn'; this.strikeT = 0; this.strikeWarns++; this.strikeWarnedNow = true; return true; }
    return this.begin(false);
  }

  /** Debug forceGust: Vorwarnung jetzt (Richtung = AUS der es weht, Grad; Stufe der Böe) */
  force(dirDeg?: number, level?: 1 | 2 | 3) {
    this.phase = 'warn'; this.t = 0; this.env = 0;
    this.gustLevel = level ?? (this.level > 0 ? (this.level as 1 | 2 | 3) : 1);
    this.dir = dirDeg ?? TUNING.storm.fromDeg;
    const a = (this.dir + 180) * DEG;
    this.ux = Math.cos(a); this.uz = Math.sin(a);
    this.warnedNow = true; this.warns++;
  }

  /**
   * Review M7 (5): Versatz (m, längs ux/uz) einer jetzt geworfenen Bombe nach T s Fall – aus dem festen Ablauf der laufenden Böe
   * (Vorwarnung → Böe mit Hüllkurve). Eine neue Böe weht frühestens nach ihrer Vorwarnung (warn s): bei T ≤ warn ist der Versatz
   * aus dem jetzigen Stand vollständig bestimmt. Gleiche Schrittweite wie die Simulation (v += a·h; x += v·h), keine Allokation.
   */
  bombDrift(T: number, h: number): number {
    if (this.level === 0 || this.phase === 'idle' || T <= 0) return 0;
    const G = TUNING.storm.gust;
    const A = TUNING.storm.levels[this.gustLevel].gustAccel * G.bombMul * this.mul;
    // Zeit seit Beginn der Böe beim ersten Schritt (Vorwarnung: negativ bis zum Beginn)
    let tb = this.phase === 'warn' ? this.t - G.warn : this.t;
    let v = 0, d = 0;
    for (let s = h; s <= T + 1e-9; s += h) {
      tb += h;
      v += A * gustEnvelope(tb) * h;
      d += v * h;
    }
    return d;
  }

  /** Querbeschleunigung der Böe für Gleiter und Geschosse (m/s², Betrag; Richtung ux/uz) */
  get gliderAccel(): number { return this.env > 0 ? TUNING.storm.levels[this.gustLevel].gustAccel * this.mul * this.env : 0; }
  get projectileAccel(): number { return this.env > 0 ? TUNING.storm.levels[this.gustLevel].gustAccel * TUNING.storm.gust.projectileMul * this.mul * this.env : 0; }
  /** Geschosse der eigenen Türme (bemannt, Automatik): zusätzlich × turretShotMul (Lead-Entscheidung V2) */
  get turretShotAccel(): number { return this.env > 0 ? TUNING.storm.levels[this.gustLevel].gustAccel * TUNING.storm.gust.projectileMul * TUNING.storm.gust.turretShotMul * this.mul * this.env : 0; }
  get bombAccel(): number { return this.env > 0 ? TUNING.storm.levels[this.gustLevel].gustAccel * TUNING.storm.gust.bombMul * this.mul * this.env : 0; }
  /** Figur in der Luft (am Boden keine Wirkung – entscheidet der Aufrufer) */
  get airAccel(): number { return this.env > 0 ? TUNING.storm.levels[this.gustLevel].airAccel * this.mul * this.env : 0; }
  /** Windräder: × millMul in der Böe (gewichtet mit der Hüllkurve) */
  get millMul(): number { return this.env > 0 ? 1 + (TUNING.storm.levels[this.gustLevel].millMul - 1) * this.env : 1; }
}

/** M7 4.1: Wind im Sturmgürtel – gleiche Schwankung um storm.windMean, Grenzen windMin…windMax */
export function stormWind(t: number): number {
  const W = TUNING.wind, S = TUNING.storm;
  const v = S.windMean + W.slowAmp * Math.sin((2 * Math.PI * t) / W.slowPeriod) + W.fastAmp * Math.sin((2 * Math.PI * t) / W.fastPeriod + W.fastPhase);
  return Math.max(S.windMin, Math.min(S.windMax, v));
}
