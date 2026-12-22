import { TUNING, type SheetId, type StormLevel } from '../config/tuning';
import { DEG } from '../core/math';
import { hashStr, mulberry32 } from './voyage';

/**
 * M7 4 – Sturm (docs/specs/M7-sturmguertel.md). DOM-frei, vom Spiel und vom Balance-Harness gemeinsam genutzt.
 * Stufe je Region/Phase (4.1), Böen-Zeitplan mit Vorwarnung (4.2) aus einem eigenen Zufallsstrom
 * `mulberry32(seed ^ hash(Ort) ^ Welle)`, Beschleunigungen für Gleiter, Figur in der Luft, Geschosse und Bomben, Windrad-Faktor,
 * Sicht-Zielwerte (4.4). Außerhalb des Sturmgürtels (Stufe 0) bleibt alles bitgleich: env = 0, keine Zufallszüge, Aufrufer
 * prüfen `active` bzw. `env > 0`, bevor sie etwas addieren. Blitze folgen in Stufe 2.
 */
export type GustPhase = 'idle' | 'warn' | 'blow';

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
}

/** Stufe aus der Lage (4.1): Wolkenmeer 0; Sturmgürtel in Ruhe 1 (bzw. Stufe des Teilstücks), im Kampf mindestens 2 */
export function stormLevelFor(c: Pick<StormContext, 'region' | 'fighting' | 'legLevel'>): StormLevel {
  if (c.region !== 'storm') return 0;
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

  /** Sturm aktiv (Stufe ≥ 1)? */
  get active(): boolean { return this.level > 0; }

  /** Zustand neu (Spielstand laden, Neustart) */
  reset() {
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

  /** Debug forceGust: Vorwarnung jetzt (Richtung = AUS der es weht, Grad; Stufe der Böe) */
  force(dirDeg?: number, level?: 1 | 2 | 3) {
    this.phase = 'warn'; this.t = 0; this.env = 0;
    this.gustLevel = level ?? (this.level > 0 ? (this.level as 1 | 2 | 3) : 1);
    this.dir = dirDeg ?? TUNING.storm.fromDeg;
    const a = (this.dir + 180) * DEG;
    this.ux = Math.cos(a); this.uz = Math.sin(a);
    this.warnedNow = true; this.warns++;
  }

  /** Querbeschleunigung der Böe für Gleiter und Geschosse (m/s², Betrag; Richtung ux/uz) */
  get gliderAccel(): number { return this.env > 0 ? TUNING.storm.levels[this.gustLevel].gustAccel * this.mul * this.env : 0; }
  get projectileAccel(): number { return this.env > 0 ? TUNING.storm.levels[this.gustLevel].gustAccel * TUNING.storm.gust.projectileMul * this.mul * this.env : 0; }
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
