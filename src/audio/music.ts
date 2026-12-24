import { TUNING } from '../config/tuning';
import { rng } from '../core/math';

/**
 * M6 Stufe 3 (Spezifikation 6): prozeduraler Musik-Sequenzer – DOM-frei, deterministisch je Seed.
 * Achtel-Raster (96 BPM, 8 Achtel je Takt). Zustände Drift (Ruhe/Fahrt, D-Dorisch), Sturm (Kampf, D-Äolisch), Stille,
 * Sieg, Niederlage. Wechsel geschehen am Taktanfang. Ausgabe über `emit` ohne Allokation:
 * emit(t, inst, a, b, c) – Noten: a = Halbtöne über D4, b = Stärke 0..1, c = Länge in Achteln (0 = ausklingen lassen);
 * Teppich (PAD): a = Akkord-Tonstufe (Dreiklang über semis()), b = Pegel 0/1, c = 1 im Sturm (dunkler); Perkussion: a = Variante.
 */
export type MusicState = 'drift' | 'storm' | 'silence' | 'victory' | 'defeat';
export const PLUCK = 0, FLUTE = 1, DRUM = 2, BLOCK = 3, SHAKER = 4, CHIME = 5, BELL = 6, PAD = 7, HEART = 8, GLASS = 9, PULSE = 10, REED = 11;
export type Emit = (t: number, inst: number, a: number, b: number, c: number) => void;

const M = TUNING.music;
/** Dauer einer Achtel (s) */
export const STEP = 60 / M.bpm / 2;

/** alternative Rhythmen des Kernmotivs (Achtel; Summe ≤ 16) */
const RHYTHMS: readonly (readonly number[])[] = [M.motifLen, [2, 2, 2, 2, 8], [4, 2, 2, 4, 4], [1, 1, 2, 4, 8], [3, 3, 2, 4, 4]];

export class Sequencer {
  state: MusicState = 'silence';
  /** abgeschlossene Takte */
  bar = 0;
  /** Achtel im Takt 0..7 */
  step = 0;
  /** Zeitlupe: Zupf nur auf Halben; Herzstein schwach: Herzschlag im Sturm; Fahrt: längere Phrasen */
  slow = false;
  heartLow = false;
  travel = false;
  /** M7 10: Region (Lead-Stimme: Flöte bzw. Glas-Lead; Sturm-Puls im Sturmgürtel) und Endkampf (Phase 3: Ostinato in Sechzehnteln im letzten Takt jeder Phrase) */
  region = 'cloud';
  boss = false;
  /** M9 10.3: Atemfenster der Esse – Trommeln aus (Ostinato und Teppich bleiben, „einatmen“) */
  breath = false;
  private r: () => number;
  private next = -1;
  private want: 'storm' | 'motif' | 'victory' | 'epilog' | null = null;
  /** Sturm: Takte seit Beginn; Ausklang endet bei fadeEnd (Kontextzeit, 0 = keiner) */
  private stormBars = 0;
  private fadeEnd = 0;
  private until = 0;
  private leadRest = 0;
  private chord = 0;
  private blk: readonly number[] = M.blocks[0];
  private mask = M.pluckMasks[0];
  /** Lead-Zeile über 2 Takte (16 Achtel): Halbtöne (NaN = Pause) und Länge in Achteln */
  private line = new Float64Array(16);
  private lineLen = new Uint8Array(16);
  private lineBar = -1;
  /** Motiv-Einwurf (Heimkehr, Sieg): Achtel seit Beginn, −1 = keiner */
  private motifPos = -1;
  private motifBell = false;
  /** M7 9: Epilog – Motiv mit Glocke und Glas-Lead, danach Stille (s) */
  private motifGlass = false;
  /** M9 11: Epilog 2 – zusätzlich das Rohrblatt (alle drei Region-Leads einmal zusammen) */
  private motifReed = false;
  private epilogSilence = 0;

  constructor(seed = 1) { this.r = rng(seed); this.line.fill(NaN); }

  get mode(): 'dorian' | 'aeolian' { return this.state === 'storm' ? 'aeolian' : 'dorian'; }

  /** Tonstufe → Halbtöne über D4 im aktuellen Modus */
  semis(deg: number): number {
    const sc = this.state === 'storm' ? M.aeolian : M.dorian;
    const o = Math.floor(deg / 7);
    return sc[deg - o * 7] + 12 * o;
  }

  /** Vorwarnung/Angriff: Sturm am nächsten Taktanfang; aus: Ausklang drumFadeOut s, dann Drift mit Lead-Pause */
  storm(on: boolean, now: number) {
    // Review R7: nach der Niederlage schweigt der Sequenzer bis reset() – auch eine späte Seitenwelle weckt ihn nicht
    if (this.state === 'defeat') return;
    if (on) { if (this.state === 'storm') this.fadeEnd = 0; else this.want = 'storm'; }
    else if (this.state === 'storm' && this.fadeEnd === 0) this.fadeEnd = Math.max(now, this.next) + TUNING.audio.drumFadeOut;
    else if (this.want === 'storm') this.want = null;
  }
  /** Heimkehr-Motiv (Ankunft, erster Start) am nächsten Taktanfang */
  motif() { if (this.state !== 'defeat' && this.want === null) this.want = 'motif'; }
  victory() { if (this.state !== 'defeat') { this.want = 'victory'; this.fadeEnd = 0; } }
  /** M7 9: Epilog – Heimkehr-Motiv voll mit Zupf, Glocke und Glas-Lead, danach campaign.silenceAfter s Stille, dann Drift */
  epilog(reed = false) { if (this.state !== 'defeat') { this.want = 'epilog'; this.fadeEnd = 0; this.motifReedWant = reed; } }
  private motifReedWant = false;
  /**
   * M9 10.3 (V23): Takt-Raster neu ausrichten – der nächste Takt beginnt bei t (Kontextzeit). Die Esse ruft das zu Beginn jedes Zyklus;
   * ihr Atmen fällt so bei Zeit 1× auf einen Taktanfang.
   */
  align(t: number) { if (this.next < 0) return; this.next = t; if (this.step !== 0) { this.step = 0; this.bar++; } }
  /** Lead-Stimme der Region */
  private get lead(): number { const l = M.regionLead[this.region]; return l === 'glass' ? GLASS : l === 'reed' ? REED : FLUTE; }
  /** M9 13.1: Name der Lead-Stimme (Debug state().music.lead) */
  get leadName(): string { return M.regionLead[this.region] ?? 'flute'; }
  /** Niederlage: Sequenzer schweigt bis reset() (der Abbruch der klingenden Noten ist Sache des Abspielers) */
  defeat() { this.state = 'defeat'; this.want = null; this.motifPos = -1; this.fadeEnd = 0; }
  /** neuer Zeitbezug (anderer Kontext): Raster beginnt beim nächsten advance() neu */
  resync() { this.next = -1; }
  /** Neubeginn: Drift-Phrase ab dem nächsten Takt */
  reset() { this.state = 'silence'; this.until = 0; this.want = null; this.fadeEnd = 0; this.motifPos = -1; }

  /** Zufall in [a, b] */
  private span(v: readonly number[], hi = 1, lo = 0): number { return v[0] + (v[1] - v[0]) * (lo + (hi - lo) * this.r()); }

  /**
   * Plant alle Achtel bis now + ahead. Hing die Planung zurück (Pause, angehaltener Kontext), werden verpasste Achtel ohne Klang
   * übersprungen – der Taktzähler läuft weiter (Raster reißt nicht).
   */
  advance(now: number, ahead: number, emit: Emit) {
    if (this.next < 0) this.next = now + 0.05;
    if (this.next < now - 0.5) {
      const k = Math.ceil((now - this.next) / STEP);
      for (let i = 0; i < k; i++) { this.next += STEP; if (++this.step === 8) { this.step = 0; this.bar++; } }
    }
    while (this.next < now + ahead) {
      this.tick(this.next, emit);
      this.next += STEP;
      if (++this.step === 8) { this.step = 0; this.bar++; }
    }
  }

  private phrase(t: number) {
    // Fahrt: eher lange Phrasen, auf der Insel (Bauen) eher kurze
    this.state = 'drift';
    this.until = t + (this.travel ? this.span(M.phrase, 1, 0.5) : this.span(M.phrase, 0.5));
    this.mask = M.pluckMasks[Math.floor(this.r() * M.pluckMasks.length)];
  }

  private barStart(t: number, emit: Emit) {
    const w = this.want;
    if (w === 'storm') { this.state = 'storm'; this.stormBars = 0; this.want = null; this.lineBar = -1; }
    else if (w === 'victory') { this.state = 'victory'; this.until = t + M.victoryTime; this.motifPos = 0; this.motifBell = true; this.want = null; }
    else if (w === 'epilog') {
      this.state = 'victory'; this.until = t + M.victoryTime; this.motifPos = 0; this.motifBell = true; this.motifGlass = true; this.motifReed = this.motifReedWant; this.want = null;
      this.epilogSilence = TUNING.campaign.silenceAfter;
    } else if (w === 'motif') { this.motifPos = 0; this.motifBell = false; this.want = null; this.leadRest = Math.max(this.leadRest, t + 16 * STEP); }
    if (this.state === 'storm') {
      if (this.fadeEnd > 0 && t >= this.fadeEnd - 1e-6) { this.fadeEnd = 0; this.phrase(t); this.leadRest = t + M.calmLeadRest; }
      else this.stormBars++;
    } else if (this.state === 'victory') {
      if (t >= this.until) {
        if (this.epilogSilence > 0) { this.state = 'silence'; this.until = t + this.epilogSilence; this.epilogSilence = 0; this.motifGlass = false; this.motifReed = false; emit(t, PAD, 0, 0, 0); return; }
        this.phrase(t);
      }
    }
    else if (this.state === 'silence') { if (t >= this.until) this.phrase(t); }
    else if (this.state === 'drift' && t >= this.until) {
      this.state = 'silence';
      this.until = t + this.span(M.silence);
      emit(t, PAD, 0, 0, 0);
      return;
    }
    if (this.state === 'silence' || this.state === 'defeat') return;
    // Akkord: Zweitakt-Bausteine, per Zufall verkettet
    if ((this.bar & 1) === 0) this.blk = M.blocks[Math.floor(this.r() * M.blocks.length)];
    this.chord = this.state === 'victory' ? 0 : this.blk[this.bar & 1];
    emit(t, PAD, this.chord, 1, this.state === 'storm' ? 1 : 0);
    // Lead: je 4 Takte eine Zeile über 2 Takte aus dem Kernmotiv (Umkehrung, Krebs, Verschiebung, Rhythmus)
    if (this.state === 'drift' && (this.bar & 3) === 1) {
      this.line.fill(NaN);
      this.lineBar = -1;
      if (t >= this.leadRest && this.r() < M.leadChance) {
        const tr = Math.floor(this.r() * 4), rh = RHYTHMS[Math.floor(this.r() * RHYTHMS.length)];
        let sum = 0;
        for (const d of rh) sum += d;
        let pos = Math.floor(this.r() * (17 - sum) / 2) * 2;
        const m = M.motif, n = m.length;
        for (let i = 0; i < n && pos < 16; i++) {
          const src = tr === 2 ? m[n - 1 - i] : m[i];
          const deg = tr === 1 ? 2 * m[0] - src + 4 : tr === 3 ? src + this.chord : src;
          this.line[pos] = this.semis(deg + 7);
          this.lineLen[pos] = rh[i];
          pos += rh[i];
        }
        this.lineBar = this.bar;
      }
    }
  }

  private tick(t: number, emit: Emit) {
    const s = this.step;
    if (s === 0) this.barStart(t, emit);
    const st = this.state;
    if (st === 'silence' || st === 'defeat') { this.motifTick(t, emit); return; }
    const r = this.r();
    const root = this.semis(this.chord);
    const half = !this.slow || (s & 3) === 0;
    if (st === 'storm') {
      const fade = this.fadeEnd > 0 ? Math.max(0, (this.fadeEnd - t) / TUNING.audio.drumFadeOut) : 1;
      const v = Math.min(1, (this.stormBars * 8 + s + 1) / (M.stormBarsIn * 8)) * fade;
      if (half) emit(t, PLUCK, root - 12 + M.ostinato[s], 0.3 * (0.4 + 0.6 * fade), 1);
      // M7 10: Endkampf – im letzten Takt jeder Phrase (8 Takte) das Ostinato in Sechzehnteln
      if (this.boss && half && (this.bar & 7) === 7) emit(t + STEP / 2, PLUCK, root - 12 + M.ostinato[(s + 1) & 7], 0.24 * fade, 1);
      if (this.region === 'storm' && this.isPulse(s)) emit(t, PULSE, 0, M.stormPulse.gain * v, 0);
      if (!this.breath && (s === 0 || s === 3 || s === 4 || s === 6)) emit(t, DRUM, s === 0 ? 0 : 1 + Math.floor(r * 2), (s === 0 ? 1 : s === 4 ? 0.8 : 0.6) * v, 0);
      if (!this.breath && (s === 2 || s === 7) && r < M.blockChance) emit(t, BLOCK, s === 7 ? 1 : 0, 0.7 * v, 0);
      if (s & 1) emit(t, SHAKER, s & 2 ? 1 : 0, 0.5 * v, 0);
      if (s === 0 && this.heartLow) emit(t, HEART, 0, 0.8, 0);
      // Kernmotiv in Halben alle 8 Takte (nach dem Einblenden)
      const b8 = this.bar & 7;
      if (this.stormBars >= M.stormBarsIn && (b8 === 4 || b8 === 5) && (s & 3) === 0 && fade === 1) {
        const k = (b8 - 4) * 2 + (s >> 2);
        emit(t, this.lead, this.semis(M.motif[k] + 7), 0.55, 4);
      }
    } else if (st === 'drift') {
      if (this.motifPos < 0) {
        if (half && (this.mask >> (7 - s)) & 1) {
          const tone = this.semis(this.chord + 2 * Math.floor(this.r() * 3)) + (this.r() < 0.4 ? 12 : 0);
          emit(t, PLUCK, tone, 0.45 + 0.3 * r, 0);
        }
        if (this.lineBar >= 0) {
          const p = (this.bar - this.lineBar) * 8 + s;
          if (p < 16 && !Number.isNaN(this.line[p])) emit(t, this.lead, this.line[p], 0.8, this.lineLen[p]);
        }
      }
      if (r < M.chimeChance) emit(t, CHIME, this.semis(this.chord + 2 * Math.floor(this.r() * 3)) + 24, 0.5, 0);
    }
    this.motifTick(t, emit);
  }

  /** Zählzeit-Achtel (1-basiert, Viertel = 2 Achtel) des Sturm-Pulses */
  private isPulse(s: number): boolean {
    if (s & 1) return false;
    for (const b of M.stormPulse.beats) if ((b - 1) * 2 === s) return true;
    return false;
  }

  /** Kernmotiv als Zupf (Heimkehr, Sieg mit Glocke auf erstem und letztem Ton) */
  private motifTick(t: number, emit: Emit) {
    if (this.motifPos < 0) return;
    const m = M.motif, L = M.motifLen;
    let at = 0;
    for (let i = 0; i < m.length; i++) {
      if (at === this.motifPos) {
        const note = this.semis(m[i] + 7);
        emit(t, PLUCK, note, 0.85, 0);
        emit(t, PLUCK, note - 12, 0.45, 0);
        if (this.motifBell && (i === 0 || i === m.length - 1)) emit(t, BELL, note, 0.7, 0);
        if (this.motifGlass) emit(t, GLASS, note, 0.7, L[i]);
        if (this.motifReed) emit(t, REED, note - 12, 0.5, L[i]);
      }
      at += L[i];
    }
    if (++this.motifPos >= at) this.motifPos = -1;
  }
}
