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
