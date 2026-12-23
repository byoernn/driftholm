import { makeNoise2D, rng } from '../core/math';

/**
 * M8 Wolken-Atlas (Runde 12, Runde 13 ausgelagert): 2×2 Haufenwolken je CELL² – RG = Normale (Bildebene, +z zur Kamera),
 * B = Dicke, A = Deckkraft. Ohne Three, läuft auch im Worker; Ergebnis wird in IndexedDB gehalten (cloudVersion).
 */
export const CLOUD_CELL = 128;

export function bakeCloudAtlas(): Uint8Array {
  const CELL = CLOUD_CELL;
  const W = CELL * 2;
  const data = new Uint8Array(W * W * 4);
  const H = new Float32Array(CELL * CELL), T = new Float32Array(CELL * CELL);
  for (let v = 0; v < 4; v++) {
    const r = rng(77 + v * 13), n = makeNoise2D(900 + v);
    const fb = (x: number, y: number) => n(x, y) * 0.5 + n(x * 2.1 + 5, y * 2.1) * 0.3 + n(x * 4.3 + 9, y * 4.3 + 2) * 0.2;
    // Kugeln einer Haufenwolke: unten breit und flach, oben zwei bis drei Kuppen
    const balls: { x: number; y: number; z: number; r: number }[] = [];
    const nb = 12 + Math.floor(r() * 5);
    for (let i = 0; i < nb; i++) {
      // 3 große Kuppen, 5 Grundballen, Rest kleine Quellwolken-Knöpfe auf den Kuppen (Blumenkohl)
      const top = i < 3, small = i >= 8;
      const x = (r() - 0.5) * (top ? 0.36 : small ? 0.5 : 0.62);
      const rad = top ? 0.18 + r() * 0.07 : small ? 0.06 + r() * 0.05 : 0.13 + r() * 0.07;
      const y = top ? 0.02 + r() * 0.1 : small ? 0.05 + r() * 0.2 : -0.1 + r() * 0.08;
      balls.push({ x, y, z: (r() - 0.5) * 0.15, r: rad });
    }
    H.fill(-9); T.fill(0);
    for (let j = 0; j < CELL; j++) for (let i = 0; i < CELL; i++) {
      const x = (i + 0.5) / CELL - 0.5, y = (j + 0.5) / CELL - 0.5;
      // Ränder ausfransen: Abtastpunkt mit Rauschen verschieben
      const wx = x + (fb(x * 7 + v * 3, y * 7) - 0.5) * 0.06, wy = y + (fb(x * 7 + 11, y * 7 + v) - 0.5) * 0.06;
      // Höhe als weiches Maximum der Ballen (log-sum-exp): keine Knicklinien, wo Ballen ineinander übergehen
      let e = 0, t = 0;
      for (const b of balls) {
        const d2 = (wx - b.x) ** 2 + ((wy - b.y) * 1.15) ** 2, r2 = b.r * b.r;
        if (d2 >= r2) continue;
        const s = Math.sqrt(r2 - d2);
        e += Math.exp((b.z + s) / 0.03); t += s;
      }
      const h = e > 0 ? 0.03 * Math.log(e) : -9;
      // flache Unterseite: unterhalb der Grundlinie abgeschnitten (weich)
      const base = -0.17 + (fb(x * 5, 3) - 0.5) * 0.03;
      const cut = Math.min(1, Math.max(0, (wy - base) / 0.07));
      H[j * CELL + i] = h + (fb(x * 16 + v, y * 16) - 0.5) * 0.035 + (n(x * 40 + v, y * 40) - 0.5) * 0.008; T[j * CELL + i] = t * cut;
    }
    const ox = (v & 1) * CELL, oy = (v >> 1) * CELL;
    for (let j = 0; j < CELL; j++) for (let i = 0; i < CELL; i++) {
      const k = j * CELL + i;
      const at = (a: number, b: number) => { const q = Math.min(CELL - 1, Math.max(0, b)) * CELL + Math.min(CELL - 1, Math.max(0, a)); return H[q] < -1 ? H[k] : H[q]; };
      const dx = (at(i + 1, j) - at(i - 1, j)) * CELL * 0.5, dy = (at(i, j + 1) - at(i, j - 1)) * CELL * 0.5;
      let nx = -dx * 0.6, ny = -dy * 0.6, nz = 1;
      const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      const thick = Math.min(1, T[k] / 0.45);
      const edge = Math.min(i, j, CELL - 1 - i, CELL - 1 - j) / 6;
      const a = Math.min(1, edge) * Math.min(1, Math.max(0, (thick - 0.03 - (fb(i * 0.09 + v, j * 0.09) - 0.5) * 0.12) / 0.55));
      const o = ((oy + j) * W + ox + i) * 4;
      data[o] = Math.round((nx * 0.5 + 0.5) * 255); data[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[o + 2] = Math.round(thick * 255); data[o + 3] = Math.round(a * a * (3 - 2 * a) * 255);
    }
  }
  return data;
}

/** Fingerabdruck des Generators: ändert er sich, verfällt der gespeicherte Atlas */
export function cloudVersion(): string {
  const src = bakeCloudAtlas.toString() + CLOUD_CELL;
  let h = 2166136261;
  for (let i = 0; i < src.length; i++) { h ^= src.charCodeAt(i); h = Math.imul(h, 16777619); }
  return 'cloud:' + (h >>> 0).toString(36) + src.length.toString(36);
}
