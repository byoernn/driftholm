import { TUNING } from '../config/tuning';
import { clamp, DEG } from '../core/math';

/** Globaler, deterministischer Wind (Spezifikation 3.2). t = Spielzeit in s. */
export function windAt(t: number): number {
  const W = TUNING.wind;
  const v = W.mean + W.slowAmp * Math.sin((2 * Math.PI * t) / W.slowPeriod) + W.fastAmp * Math.sin((2 * Math.PI * t) / W.fastPeriod + W.fastPhase);
  return clamp(v, W.min, W.max);
}

/** Richtung, AUS der der Wind weht, als Einheitsvektor in xz (atan2(z, x)). */
export function windFrom(): { x: number; z: number } {
  const a = TUNING.wind.fromDeg * DEG;
  return { x: Math.cos(a), z: Math.sin(a) };
}
