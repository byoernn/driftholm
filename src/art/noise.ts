/**
 * Kachelbares Rauschen für gebackene Texturen (M8). Alles periodisch in ganzzahligen Gitterperioden, damit Texturen nahtlos
 * kacheln. Keine Allokation pro Aufruf (Rückgabe über wiederverwendete Objekte).
 */

/** Ganzzahl-Hash → [0, 1) */
export function hash2(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const mod = (a: number, p: number) => ((a % p) + p) % p;
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** Wertrauschen mit Periode p (x) bzw. py (y) in Gitterzellen, Ergebnis [0, 1]; die Koordinaten müssen u·p bzw. v·py sein */
const lattices = new Map<number, Float32Array>();
/** Gitterwerte je (Periode, Seed) einmal vorberechnen – Rauschen braucht dann nur noch vier Tabellenzugriffe */
let lastKey = -1, lastT: Float32Array | null = null;
function lattice(p: number, py: number, seed: number): Float32Array {
  const key = (p * 1024 + py) * 4096 + (seed & 4095);
  if (key === lastKey) return lastT!;
  let t = lattices.get(key);
  if (!t) {
    t = new Float32Array(p * py);
    for (let y = 0; y < py; y++) for (let x = 0; x < p; x++) t[y * p + x] = hash2(x, y, seed);
    lattices.set(key, t);
  }
  lastKey = key; lastT = t;
  return t;
}
/** Tabellen nach dem Backen freigeben */
export function clearNoiseCache() { lattices.clear(); lastKey = -1; lastT = null; }

export function vnoise(x: number, y: number, p: number, seed: number, py = p): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const x0 = mod(xi, p), x1 = x0 + 1 === p ? 0 : x0 + 1, y0 = mod(yi, py), y1 = y0 + 1 === py ? 0 : y0 + 1;
  const u = fade(xf), v = fade(yf);
  const t = lattice(p, py, seed);
  const a = t[y0 * p + x0], b = t[y0 * p + x1], c = t[y1 * p + x0], d = t[y1 * p + x1];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** fbm: u, v in [0,1), Grundperiode p, Oktaven */
export function fbm(u: number, v: number, p: number, oct: number, seed: number, gain = 0.5): number {
  let sum = 0, amp = 0.5, norm = 0, per = p;
  for (let o = 0; o < oct; o++) {
    sum += amp * vnoise(u * per, v * per, per, seed + o * 31);
    norm += amp; amp *= gain; per *= 2;
  }
  return sum / norm;
}

/** Zellrauschen: Abstand zum nächsten (f1) und zweitnächsten (f2) Punkt, Zellkennung id ∈ [0,1) */
export const cell = { f1: 0, f2: 0, id: 0, cx: 0, cy: 0 };
export function worley(u: number, v: number, px: number, py: number, seed: number, jitter = 0.85): typeof cell {
  const x = u * px, y = v * py;
  const xi = Math.floor(x), yi = Math.floor(y);
  let f1 = 9, f2 = 9, id = 0, cx = 0, cy = 0;
  const JX = lattice(px, py, seed), JY = lattice(px, py, seed + 7), ID = lattice(px, py, seed + 13);
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const gx = xi + i, gy = yi + j;
    const k = mod(gy, py) * px + mod(gx, px);
    const ox = gx + 0.5 + (JX[k] - 0.5) * jitter;
    const oy = gy + 0.5 + (JY[k] - 0.5) * jitter;
    const dx = ox - x, dy = oy - y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < f1) { f2 = f1; f1 = d; id = ID[k]; cx = ox; cy = oy; } else if (d < f2) f2 = d;
  }
  cell.f1 = f1; cell.f2 = f2; cell.id = id; cell.cx = cx; cell.cy = cy;
  return cell;
}

export const sat = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smooth = (a: number, b: number, x: number) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mixn = (a: number, b: number, t: number) => a + (b - a) * t;
