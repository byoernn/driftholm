import { TUNING } from '../config/tuning';

/**
 * M6 12.1 – Kamerawackeln mit Obergrenze (DOM-frei). Alle Stöße laufen hier durch:
 * × Kamerawackeln-% × (Bewegung reduzieren → 0) × (Zeitlupe → slowMul) × (Schuss im Dauerfeuer → sustainMul),
 * danach Summe je windowSec ≤ maxSum – Überschuss verfällt. Ringpuffer fester Größe, keine Allokation pro Stoß.
 */
export class ShakeLimiter {
  /** Faktor aus den Einstellungen (0..1; Bewegung reduzieren = 0) */
  scale = 1;
  private readonly t: Float64Array;
  private readonly a: Float64Array;
  private head = 0;
  private sustainStart = -1;
  private lastShot = -Infinity;

  constructor(size: number = TUNING.feedback.shake.ring) {
    this.t = new Float64Array(size).fill(-Infinity);
    this.a = new Float64Array(size);
  }

  /** Summe der zugelassenen Stöße im Fenster bis now (Echtzeit s) */
  sum(now: number): number {
    const w = TUNING.feedback.shake.windowSec;
    let s = 0;
    for (let i = 0; i < this.t.length; i++) if (now - this.t[i] < w) s += this.a[i];
    return s;
  }

  /** Stoß anmelden; Rückgabe: zugelassene Stärke (0 = verfällt) */
  add(amount: number, now: number, shot = false, slow = false): number {
    const F = TUNING.feedback.shake;
    let v = amount * this.scale;
    if (slow) v *= F.slowMul;
    if (shot) {
      if (now - this.lastShot > F.sustainGap) this.sustainStart = now;
      this.lastShot = now;
      if (now - this.sustainStart >= F.sustainAfter) v *= F.sustainMul;
    }
    if (v <= 0) return 0;
    v = Math.min(v, Math.max(0, F.maxSum - this.sum(now)));
    if (v <= 1e-9) return 0;
    this.t[this.head] = now; this.a[this.head] = v;
    this.head = (this.head + 1) % this.t.length;
    return v;
  }
}

export type HapticEvent = 'bomberKill' | 'heartHit' | 'buildingLost' | 'gliderBump' | 'built' | 'shot' | 'strikeNear' | 'pulse' | 'clampLand';
export type TouchVibrate = 'off' | 'light' | 'strong';
export interface HapticLogEntry { t: number; pattern: string }

/**
 * M6 12.2 (Stufe 2): Vibration am Handy und Gamepad-Rumble (DOM-frei; Geräte-Aufrufe werden eingereicht).
 * Touch: Muster aus `feedback.vibrate.patterns` („Stark“ = Vibrationsdauern × strongMul), höchstens eine je touchGap s.
 * Gamepad: [schwach, stark, ms] × Gamepad-Vibration %, höchstens eins je padGap s; Schüsse zählen getrennt (Review R5) und
 * ersetzen nie ein noch laufendes Ereignis-Rumble. Jeder zugelassene Aufruf wird protokolliert –
 * auch wenn das Gerät nichts kann (Debug `state().feedback`). Feste Ringpuffer, keine Allokation je Ereignis.
 */
export class Haptics {
  touchMode: TouchVibrate = 'light';
  /** 0..1 */
  padScale = 0.6;
  /** Handy-Vibration möglich (Touch-Gerät mit navigator.vibrate, sichtbar, kein fremdes iframe) */
  touchOn = false;
  /** Gamepad wird gerade benutzt */
  padOn = false;
  private lastTouch = -Infinity;
  /** letztes Rumble außer Schüssen: Zeit, Ende (s); Schüsse eigener Zeitstempel (Review R5) */
  private lastPad = -Infinity;
  private lastPadEnd = -Infinity;
  private lastShot = -Infinity;
  readonly vibrateLog: HapticLogEntry[];
  readonly rumbleLog: HapticLogEntry[];
  private vHead = 0;
  private rHead = 0;
  vibrateCount = 0;
  rumbleCount = 0;
  private readonly buf: number[] = [];

  constructor(
    private vibrate: ((ms: readonly number[]) => void) | null,
    private rumble: ((weak: number, strong: number, ms: number) => void) | null,
  ) {
    const n = TUNING.feedback.vibrate.logSize;
    this.vibrateLog = Array.from({ length: n }, () => ({ t: -1, pattern: '' }));
    this.rumbleLog = Array.from({ length: n }, () => ({ t: -1, pattern: '' }));
  }

  /** Ereignis melden (now = Echtzeit s). Rückgabe: Touch-Vibration bzw. Rumble ausgelöst */
  emit(ev: HapticEvent, now: number): { touch: boolean; pad: boolean } {
    const V = TUNING.feedback.vibrate;
    let touch = false, pad = false;
    const pat = V.patterns[ev];
    if (pat && this.touchOn && this.touchMode !== 'off' && now - this.lastTouch >= V.touchGap) {
      this.lastTouch = now;
      const mul = this.touchMode === 'strong' ? V.strongMul : 1;
      const b = this.buf;
      b.length = 0;
      for (let i = 0; i < pat.length; i++) b.push(i % 2 === 0 ? Math.round(pat[i] * mul) : pat[i]);
      this.vibrate?.(b);
      const e = this.vibrateLog[this.vHead];
      e.t = now; e.pattern = ev;
      this.vHead = (this.vHead + 1) % this.vibrateLog.length;
      this.vibrateCount++;
      touch = true;
    }
    const r = TUNING.feedback.rumble[ev];
    const padOk = ev === 'shot'
      ? now - this.lastShot >= V.padGap && now >= this.lastPadEnd
      : now - this.lastPad >= V.padGap;
    if (r && this.padOn && this.padScale > 0 && padOk) {
      if (ev === 'shot') this.lastShot = now;
      else { this.lastPad = now; this.lastPadEnd = now + r[2] / 1000; }
      this.rumble?.(r[0] * this.padScale, r[1] * this.padScale, r[2]);
      const e = this.rumbleLog[this.rHead];
      e.t = now; e.pattern = ev;
      this.rHead = (this.rHead + 1) % this.rumbleLog.length;
      this.rumbleCount++;
      pad = true;
    }
    return { touch, pad };
  }

  /** Protokoll in zeitlicher Reihenfolge (Debug) */
  log(which: 'vibrate' | 'rumble'): HapticLogEntry[] {
    const L = which === 'vibrate' ? this.vibrateLog : this.rumbleLog, h = which === 'vibrate' ? this.vHead : this.rHead;
    const out: HapticLogEntry[] = [];
    for (let i = 0; i < L.length; i++) { const e = L[(h + i) % L.length]; if (e.t >= 0) out.push({ t: e.t, pattern: e.pattern }); }
    return out;
  }
}
