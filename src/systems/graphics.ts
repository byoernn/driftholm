import { TUNING } from '../config/tuning';

/**
 * M6 10.4 – sanfte Auto-Anpassung der Auflösung (nur bei Qualität „Auto“), DOM-frei.
 * Liegt die geglättete Bildrate lowFor s unter lowFps (Begrenzung 30: lowFps30) → −step bis minScale;
 * liegt sie highFor s über highFps → +step bis zur Obergrenze der Stufe. Nie im Kampf hochstufen (die ruhige Zeit zählt erst nach dem Kampf), runter jederzeit.
 */
export class AutoScaler {
  /** wirksamer Anteil (0..1) */
  scale = 1;
  /** Anzahl der Anpassungen seit dem letzten Zurücksetzen (Debug) */
  adapted = 0;
  private low = 0;
  private high = 0;

  /** Neue Obergrenze (Stufe gewechselt): Anpassung beginnt von vorn */
  reset(max: number) { this.scale = max; this.low = 0; this.high = 0; this.adapted = 0; }

  /** realDt Echtzeit, fps geglättet, cap = Bildratenbegrenzung (0 = aus); Rückgabe: Anteil geändert? */
  update(realDt: number, fps: number, max: number, cap: number, combat: boolean): boolean {
    const A = TUNING.graphics.adapt;
    const lowFps = cap === 30 ? A.lowFps30 : A.lowFps;
    const highFps = cap === 30 ? Infinity : A.highFps;
    if (this.scale > max) { this.scale = max; return true; }
    if (fps < lowFps) { this.low += realDt; this.high = 0; } else if (fps > highFps && !combat) { this.high += realDt; this.low = 0; } else { this.low = 0; this.high = 0; }
    if (this.low >= A.lowFor && this.scale > A.minScale + 1e-6) {
      this.scale = Math.max(A.minScale, Math.round((this.scale - A.step) * 100) / 100);
      this.low = 0; this.adapted++;
      return true;
    }
    if (this.high >= A.highFor && this.scale < max - 1e-6) {
      this.scale = Math.min(max, Math.round((this.scale + A.step) * 100) / 100);
      this.high = 0; this.adapted++;
      return true;
    }
    return false;
  }
}

/**
 * M6 10.4 / Review R1 – Bildratenbegrenzung (DOM-frei). Der Zeitpunkt des nächsten Bilds wird aufsummiert (lastDrawn + 1000/cap),
 * nicht am vsync eingerastet: auf 90-Hz-Bildschirmen zeichnet Begrenzung 60 so 2 von 3 Bildern (≈ 60 FPS statt 45), bei 120/144 Hz
 * ebenfalls ≈ 60. Liegt ein Bild mehr als ein Intervall zurück (Ruckler, Tab im Hintergrund), wird nicht nachgeholt.
 */
export class FrameCap {
  private last = -Infinity;
  /** now in ms (requestAnimationFrame), cap = FPS-Grenze (0 = aus); Rückgabe: dieses Bild zeichnen? */
  shouldDraw(now: number, cap: number): boolean {
    if (cap <= 0) { this.last = now; return true; }
    const iv = 1000 / cap;
    if (now - this.last < iv - TUNING.graphics.capSlackMs) return false;
    this.last = Math.max(this.last + iv, now - iv);
    return true;
  }
}
