import { TUNING } from '../config/tuning';

/** Rissstufe 0..3 aus dem HP-Anteil (M3 2: < 66 %, < 33 %, < 15 %). */
export function crackStage(ratio: number): number {
  let n = 0;
  for (const t of TUNING.heart.crackStages) if (ratio < t) n++;
  return n;
}

/** Anzeige „74 %“ des Herz-Medaillons. */
export function heartPercent(hp: number): string {
  return `${Math.round((Math.max(0, hp) / TUNING.heart.hp) * 100)} %`;
}

/** Zeit als m:ss (Wellen-Zeile). */
export function mss(t: number): string {
  const s = Math.max(0, Math.ceil(t - 1e-9));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
