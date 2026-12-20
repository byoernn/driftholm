import { TUNING } from '../config/tuning';

/**
 * Zeitsteuerung (Spezifikation 6): Stufen Zeitlupe / Normal / Schnell, exponentielle Rampe in Echtzeit,
 * Simulationszeit = Echtzeit × Faktor, Begrenzung der Physikschritte pro Bild, Zeitreserve für die Zeitlupe (6.6). Rein logisch.
 */
export type TimeStep = 'slow' | 'normal' | 'fast';

export function stepFactor(step: TimeStep): number {
  const T = TUNING.time;
  return step === 'slow' ? T.slow : step === 'fast' ? T.fast : T.normal;
}

export class TimeControl {
  step: TimeStep = 'normal';
  /** momentaner (gerampter) Faktor */
  current: number = TUNING.time.normal;
  /** tatsächlich gelaufener Faktor (Schritt-Begrenzung), geglättet für die Anzeige */
  actual: number = TUNING.time.normal;
  /** Schritt-Begrenzung griff im letzten Bild */
  limited = false;
  /** Echtzeit seit dem letzten Wechsel (für Anzeige/Hinweis) */
  sinceChange = 0;
  /** Zeitreserve (s Echtzeit Zeitlupe), Kapazität und Aufladerate (Laufzeitwerte, Fortschritt) */
  reserve: number = TUNING.time.reserve.max;
  reserveMax: number = TUNING.time.reserve.max;
  regenPerSec: number = TUNING.time.reserve.regenPerSec;
  /** Echtzeit seit Ende der Zeitlupe (Aufladeverzögerung) */
  sinceSlow: number = Infinity;
  /** Reserve lief in diesem update() leer → automatisch Normal (Aufrufer spielt Klang, setzt zurück) */
  emptied = false;
  /** letzter Wechsel wurde verweigert (zu wenig Reserve / Schnell im Kampf) */
  denied = false;

  get target(): number { return stepFactor(this.step); }

  /**
   * Stufe setzen. `enemiesActive` (ab M3): Schnell ist dann gesperrt (fastOnlyWithoutEnemies) → false.
   */
  set(step: TimeStep, opts: { instant?: boolean; enemiesActive?: boolean } = {}): boolean {
    this.denied = false;
    if (step === 'fast' && opts.enemiesActive && TUNING.time.fastOnlyWithoutEnemies) { this.denied = true; return false; }
    // Zeitlupe nur mit Mindestreserve (6.6)
    if (step === 'slow' && this.step !== 'slow' && this.reserve < TUNING.time.reserve.minToActivate - 1e-9) { this.denied = true; return false; }
    if (step !== this.step) this.sinceChange = 0;
    this.step = step;
    if (opts.instant) { this.current = this.target; this.actual = this.current; }
    return true;
  }

  /** T / Steuerkreuz ↑: Zeitlupe an ↔ Normal. */
  toggleSlow(enemiesActive = false): boolean {
    return this.set(this.step === 'slow' ? 'normal' : 'slow', { enemiesActive });
  }

  /** G / Steuerkreuz ↓: Schnell an ↔ Normal (ab M3 im Kampf gesperrt). */
  toggleFast(enemiesActive = false): boolean {
    return this.set(this.step === 'fast' ? 'normal' : 'fast', { enemiesActive });
  }

  /** M3: Beginnt eine Welle bei Schnell → Normal. Gibt true zurück, wenn zurückgesetzt wurde. */
  enemiesStarted(): boolean {
    if (this.step === 'fast' && TUNING.time.fastOnlyWithoutEnemies) { this.set('normal'); return true; }
    return false;
  }

  /** Kapazität/Aufladerate setzen (Fortschritt, Laden); Reserve wird auf die Kapazität begrenzt. */
  configureReserve(max: number, regenPerSec: number, fill = false) {
    this.reserveMax = max;
    this.regenPerSec = regenPerSec;
    this.reserve = fill ? max : Math.min(this.reserve, max);
  }

  /**
   * Zeitreserve fortschreiben (Echtzeit). drain = false: Verbrauch ruht (Gebäudemenü). Pause: nicht aufrufen.
   * Zeitlupe verbraucht 1 s/s, auch während der Rampe; Aufladen nur außerhalb der Zeitlupe nach regenDelay, nicht bei Schnell.
   * Leer → automatisch Normal, `emptied` = true.
   */
  updateReserve(realDt: number, drain = true) {
    const R = TUNING.time.reserve;
    if (this.step === 'slow') {
      this.sinceSlow = 0;
      if (!drain) return;
      this.reserve -= realDt;
      if (this.reserve <= 1e-9) {
        this.reserve = 0;
        this.set('normal');
        this.emptied = true;
      }
      return;
    }
    this.sinceSlow += realDt;
    if (this.step === 'fast') return;
    // nur der Teil des Bilds nach Ablauf der Verzögerung lädt
    const t = Math.min(realDt, this.sinceSlow - R.regenDelay);
    if (t > 0) this.reserve = Math.min(this.reserveMax, this.reserve + this.regenPerSec * t);
  }

  /** Rampe in Echtzeit fortschreiben; gibt den Faktor für dieses Bild zurück. */
  update(realDt: number): number {
    this.sinceChange += realDt;
    const k = 1 - Math.exp(-realDt / TUNING.time.rampTime);
    this.current += (this.target - this.current) * k;
    if (Math.abs(this.target - this.current) < 1e-4) this.current = this.target;
    return this.current;
  }

  /** Nach dem Physikschritt: tatsächlichen Faktor (Schritt-Begrenzung) für die Anzeige glätten. */
  report(realDt: number, simDt: number, limited: boolean) {
    this.limited = limited;
    if (realDt <= 0) return;
    const f = simDt / realDt;
    this.actual += (f - this.actual) * TUNING.ui.actualFactorSmoothing;
    if (!limited && Math.abs(this.actual - this.current) < 0.02) this.actual = this.current;
  }

  /** Anzeige-Faktor: bei Begrenzung der tatsächliche Wert, sonst die Stufe. */
  get displayFactor(): number { return this.limited || Math.abs(this.actual - this.current) > 0.05 ? this.actual : this.target; }
}

/** Text der Zeit-Anzeige: „0,3×“, „1×“, „3×“ bzw. der tatsächliche Faktor „2,4×“. */
export function factorLabel(f: number): string {
  const r = Math.round(f * 10) / 10;
  const s = Number.isInteger(r) ? String(r) : r.toFixed(1).replace('.', ',');
  return `${s}×`;
}

/**
 * Akkumulator → Anzahl fester Schritte, höchstens maxSteps. Reicht das nicht, wird der Überschuss verworfen
 * (Spiel läuft langsamer statt zu stocken). Gibt Schritte, neuen Akkumulator und verworfene Zeit zurück.
 */
export function fixedSteps(acc: number, h: number, maxSteps: number = TUNING.time.maxStepsPerFrame): { steps: number; acc: number; discarded: number } {
  let steps = Math.floor((acc + 1e-9) / h);
  let rest = acc - steps * h;
  let discarded = 0;
  if (steps > maxSteps) {
    discarded = (steps - maxSteps) * h;
    steps = maxSteps;
  }
  if (rest < 0) rest = 0;
  return { steps, acc: rest, discarded };
}
