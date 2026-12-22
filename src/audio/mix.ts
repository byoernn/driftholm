import { TUNING } from '../config/tuning';

/**
 * M6 Stufe 3 (Spezifikation 5.3, 7.2): Stimmen-Prioritäten, Variantenwahl und Ducking-Ziele – DOM-frei, Unit-testbar.
 * Klassen: 0 Signal (nie verdrängt) · 1 eigene Handlung · 2 nahes Gefecht · 3 Fernes/Ambiente.
 */
export interface VSlot {
  /** belegt bis (Kontextzeit; Ausklingen inbegriffen) */
  end: number;
  /** Startzeit auf der Spieluhr (für das Zusammenfassen gleicher Klänge) */
  t0: number;
  cls: number;
  kind: string;
  /** geschätzter Pegel (Gain) – verdrängt wird die leiseste Stimme der niedrigsten Klasse */
  level: number;
  /** Zuschlag durch Zusammenfassen (dB) */
  boost: number;
  /** wird gerade verdrängt (klingt in cullFade aus) */
  culled: boolean;
}

/** Ergebnis von alloc: Platz ≥ 0, DROP = verworfen, MERGE = auf die Stimme `merged` aufschlagen */
export const DROP = -1, MERGE = -2;

export class VoicePool {
  readonly slots: VSlot[];
  /** zuletzt verdrängter Platz (−1 = keiner) bzw. zusammengefasster Platz */
  victim = -1;
  merged = -1;
  constructor(n: number = TUNING.audio.voices.pool) {
    this.slots = [];
    for (let i = 0; i < n; i++) this.slots.push({ end: 0, t0: -1, cls: 3, kind: '', level: 0, boost: 0, culled: false });
  }

  /** aktive (nicht verdrängte) Stimmen zur Zeit now; optional nur Klasse cls */
  count(now: number, cls = -1): number {
    let n = 0;
    for (const s of this.slots) if (s.end > now && !s.culled && (cls < 0 || s.cls === cls)) n++;
    return n;
  }

  /** Stimmen je Klasse (Debug) – schreibt in out */
  byClass(now: number, out: number[]): number[] {
    out[0] = out[1] = out[2] = out[3] = 0;
    for (const s of this.slots) if (s.end > now && !s.culled) out[s.cls]++;
    return out;
  }

  /**
   * Platz für eine neue Stimme (Spezifikation 5.3). Rückgabe Platzindex, DROP oder MERGE. Ist eine Stimme zu verdrängen, steht
   * sie in `victim` (sie ist danach als `culled` markiert und klingt in cullFade aus; der Aufrufer blendet sie aus).
   * `clock` = Spieluhr fürs Zusammenfassen (Standard: now) – so fasst ein angehaltener Kontext nicht alles zusammen.
   */
  alloc(now: number, cls: number, kind: string, level: number, dur: number, clock = now): number {
    const V = TUNING.audio.voices, S = this.slots;
    this.victim = -1; this.merged = -1;
    let total = 0, inCls = 0, inKind = 0, lowest = 0;
    for (let i = 0; i < S.length; i++) {
      const s = S[i];
      if (s.end <= now || s.culled) continue;
      if (s.kind === kind && clock - s.t0 <= V.mergeWindow && s.t0 <= clock) {
        if (s.boost + V.mergeDbStep <= V.mergeDbMax + 1e-9) { this.merged = i; return MERGE; }
      }
      total++;
      if (s.cls === cls) inCls++;
      if (s.kind === kind) inKind++;
      if (s.cls > lowest) lowest = s.cls;
    }
    const kindMax = V.perKind[kind] ?? Infinity;
    let pool: 'kind' | 'cls' | 'all' | '' = '';
    if (inKind >= kindMax) pool = 'kind';
    else if (cls > 0 && inCls >= V.perClass[cls]) pool = 'cls';
    else if (total >= V.max && cls > 0) {
      // niedriger eingestuft als alle laufenden → verwerfen
      if (cls > lowest) return DROP;
      pool = 'all';
    }
    let v = -1;
    if (pool) {
      for (let i = 0; i < S.length; i++) {
        const s = S[i];
        if (s.end <= now || s.culled || s.cls === 0) continue;
        if (pool === 'kind' ? s.kind !== kind : pool === 'cls' ? s.cls !== cls : s.cls < cls) continue;
        if (v < 0 || s.cls > S[v].cls || (s.cls === S[v].cls && s.level < S[v].level)) v = i;
      }
      if (v < 0) return DROP;
    }
    // Review R8: erst einen freien Platz suchen (das Opfer ausgenommen) – gibt es keinen, wird verworfen, ohne zu verdrängen
    let free = -1;
    for (let i = 0; i < S.length; i++) if (S[i].end <= now && i !== v) { free = i; break; }
    if (free < 0) return DROP;
    if (v >= 0) {
      const s = S[v];
      s.culled = true;
      s.end = Math.min(s.end, now + V.cullFade);
      this.victim = v;
    }
    const f = S[free];
    f.end = now + dur; f.t0 = clock; f.cls = cls; f.kind = kind; f.level = level; f.boost = 0; f.culled = false;
    return free;
  }
}

/** Variante 0..n−1, nie dieselbe wie `last` (Spezifikation 2.2, Z11) */
export function pickVariant(n: number, last: number, r: number): number {
  if (n <= 1) return 0;
  if (last < 0 || last >= n) return Math.min(n - 1, Math.floor(r * n));
  const v = Math.min(n - 2, Math.floor(r * (n - 1)));
  return v >= last ? v + 1 : v;
}

export interface DuckIn { attack: boolean; horn: boolean; impact: boolean; panel: boolean; pause: boolean; slow: boolean }
export interface DuckOut { music: number; amb: number; fx: number; musicIn: number; musicOut: number; ambIn: number; ambOut: number; fxIn: number; fxOut: number }

/**
 * Ducking-Ziele in dB (Spezifikation 7.2–7.4): die stärkste Absenkung aus Angriff/Horn/Treffer gilt, Pause (−6 dB) und
 * Zeitlupe (Musik −3 dB) kommen hinzu. Zeiten: Anstieg/Rückkehr der stärksten aktiven Quelle (der Aufrufer merkt sich die
 * Rückkehrzeit der zuletzt aktiven Quelle für den Weg zurück auf 0 dB).
 */
export function duckTargets(d: DuckIn, o: DuckOut): DuckOut {
  const D = TUNING.audio.duck, A = TUNING.audio;
  let m = 0, a = 0, mi: number = D.attack.in, mo: number = D.attack.out, ai: number = D.attack.in, ao: number = D.attack.out;
  if (d.attack) { m = D.attack.musicDb; a = D.attack.ambDb; }
  if (d.impact && D.impact.musicDb < m) { m = D.impact.musicDb; mi = D.impact.in; mo = D.impact.out; }
  if (d.horn) {
    if (D.horn.musicDb < m) { m = D.horn.musicDb; mi = D.horn.in; mo = D.horn.out; }
    if (D.horn.ambDb < a) { a = D.horn.ambDb; ai = D.horn.in; ao = D.horn.out; }
  }
  if (d.pause) { m += A.pauseDb; a += A.pauseDb; }
  if (d.slow) m += A.slowMusic.db;
  o.music = m; o.amb = a; o.fx = d.panel ? D.panel.fxDb : 0;
  o.musicIn = mi; o.musicOut = mo; o.ambIn = ai; o.ambOut = ao; o.fxIn = D.panel.in; o.fxOut = D.panel.out;
  return o;
}

export const dbToGain = (db: number) => Math.pow(10, db / 20);
