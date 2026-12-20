/** Reine Hilfsfunktionen ohne Three.js-Abhängigkeit – unit-testbar. */

export const DEG = Math.PI / 180;

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Bildratenunabhängiger Glättungsfaktor für exponentielles Annähern. */
export function damp(sharpness: number, dt: number): number {
  return 1 - Math.exp(-sharpness * dt);
}

/** Bewegt `current` um höchstens `maxDelta` auf `target` zu. */
export function approach(current: number, target: number, maxDelta: number): number {
  const d = target - current;
  if (Math.abs(d) <= maxDelta) return target;
  return current + Math.sign(d) * maxDelta;
}

/** Kürzeste Winkeldifferenz b - a im Bereich (-PI, PI]. */
export function angleDelta(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

export function easeInOutCubic(t: number): number {
  t = clamp(t, 0, 1);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** Anfangsgeschwindigkeit für eine gewünschte Sprunghöhe. */
export function jumpVelocity(height: number, gravity: number): number {
  return Math.sqrt(2 * Math.abs(gravity) * height);
}

/** Deterministischer Pseudozufall (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Einfaches 2D-Value-Noise mit glatter Interpolation, Werte in [0,1]. */
export function makeNoise2D(seed: number): (x: number, y: number) => number {
  const r = rng(seed);
  const perm = new Uint8Array(512);
  const vals = new Float32Array(256);
  for (let i = 0; i < 256; i++) { perm[i] = i; vals[i] = r(); }
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    const t = perm[i]; perm[i] = perm[j]; perm[j] = t;
  }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];
  const s = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const X = xi & 255, Y = yi & 255;
    const v00 = vals[perm[X + perm[Y]]], v10 = vals[perm[X + 1 + perm[Y]]];
    const v01 = vals[perm[X + perm[Y + 1]]], v11 = vals[perm[X + 1 + perm[Y + 1]]];
    const u = s(xf), v = s(yf);
    return lerp(lerp(v00, v10, u), lerp(v01, v11, u), v);
  };
}

export function fbm(noise: (x: number, y: number) => number, x: number, y: number, octaves = 4): number {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise(x * freq, y * freq) * amp;
    norm += amp; amp *= 0.5; freq *= 2;
  }
  return sum / norm;
}

type P3 = { x: number; y: number; z: number };

/** Abstand eines Punkts p zur Strecke a–b (3D). */
export function pointSegmentDistance(p: P3, a: P3, b: P3): number {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const len2 = abx * abx + aby * aby + abz * abz;
  let t = len2 > 0 ? ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / len2 : 0;
  t = clamp(t, 0, 1);
  return Math.hypot(a.x + abx * t - p.x, a.y + aby * t - p.y, a.z + abz * t - p.z);
}

/**
 * Verdeckt eine Kugel (Baumkrone, Mitte c, Radius r) die Sicht der Kamera auf die Figur? Ja, wenn sie die Sichtlinie
 * Kamera → Ziel bis auf `margin` berührt oder der Kamera näher als r + `near` ist (füllt sonst das halbe Bild).
 */
export function sphereOccludes(cam: P3, target: P3, c: P3, r: number, margin: number, near: number): boolean {
  if (Math.hypot(cam.x - c.x, cam.y - c.y, cam.z - c.z) < r + near) return true;
  return pointSegmentDistance(c, cam, target) < r + margin;
}

/** Seedbarer Zufallsgenerator (mulberry32) mit neu setzbarem Seed – für Mission/Gegner (deterministische Tests). */
export class Rng {
  private a = 0;
  constructor(seed = 1) { this.seed(seed); }
  seed(n: number) { this.a = n >>> 0; }
  next(): number {
    this.a = (this.a + 0x6d2b79f5) >>> 0;
    let t = this.a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(lo: number, hi: number): number { return lo + (hi - lo) * this.next(); }
  /** −1 oder +1 */
  sign(): number { return this.next() < 0.5 ? -1 : 1; }
}
