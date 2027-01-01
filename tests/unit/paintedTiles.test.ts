import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { derivePainted, isPainted, PAINTED_KEYS, texVersion, TEX_KEYS } from '../../src/art/bakeCore';

/** M8 Runde 24: gemalte Materialkacheln – Ableitung von Normalen und ORM aus der Albedo */

/** Mauerwerk zum Testen: helle Quader (Grau 150) mit dunklen Fugen (Grau 60) alle 32 px, 3 px breit */
function masonry(n: number) {
  const px = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const joint = x % 32 < 3 || y % 32 < 3;
    const v = joint ? 60 : 150 + ((x * 7 + y * 13) % 9);
    const k = (y * n + x) * 4;
    px[k] = v; px[k + 1] = v; px[k + 2] = v - 10; px[k + 3] = 255;
  }
  return px;
}

describe('M8 Runde 24 – gemalte Kacheln', () => {
  test('nur die sechs gemalten Werkstoffe, Eisen/Tau/Rinde/Laub bleiben prozedural', () => {
    expect([...PAINTED_KEYS].sort()).toEqual(['brass', 'canvas', 'grass', 'rock', 'stone', 'wood']);
    for (const k of ['iron', 'rope', 'bark', 'leaves', 'soil', 'basalt', 'ash'] as const) expect(isPainted(k)).toBe(false);
    for (const k of PAINTED_KEYS) expect(TEX_KEYS).toContain(k);
  });

  test('Fugen: dunkler in der Verdeckung, Normalen kippen an der Fugenkante, Fläche bleibt flach', () => {
    const n = 256, r = derivePainted('stone', n, masonry(n));
    const at = (a: Uint8Array, x: number, y: number, c: number) => a[(y * n + x) * 4 + c];
    // Albedo unverändert übernommen
    expect(at(r.alb, 16, 16, 0)).toBeGreaterThanOrEqual(150);
    expect(at(r.alb, 1, 16, 0)).toBe(60);
    // Verdeckung: Fuge < Quaderfläche
    expect(at(r.orm, 1, 16, 0)).toBeLessThan(at(r.orm, 16, 16, 0) - 40);
    // Normale: Quadermitte fast senkrecht (z nahe 255), an der Fugenkante deutlich gekippt in x
    expect(at(r.nrm, 16, 16, 2)).toBeGreaterThan(245);
    expect(Math.abs(at(r.nrm, 4, 16, 0) - 128)).toBeGreaterThan(20);
    // kein Metall im Stein
    expect(at(r.orm, 16, 16, 2)).toBe(0);
  });

  test('alle gelieferten Kacheln: richtige Größe, Normalen normiert, Messing metallisch, Patina nicht', async () => {
    // Die WebP-Dateien dekodiert Node nicht; die Ableitung wird an einer Fläche je Werkstoff geprüft (Farbwerte aus den Kacheln).
    const man = JSON.parse(readFileSync(new URL('../../src/art/material/manifest.json', import.meta.url), 'utf8'));
    for (const k of PAINTED_KEYS) {
      const e = man.kacheln[k];
      expect(e.px).toBe(k === 'grass' || k === 'rock' ? 512 : 256);
      expect(e.datei).toMatch(/\.(webp|png)$/);
    }
    expect(man.summe).toBeLessThan(1.5e6);
    const n = 64, flat = (r: number, g: number, b: number) => {
      const p = new Uint8Array(n * n * 4);
      for (let i = 0; i < n * n; i++) { p[i * 4] = r; p[i * 4 + 1] = g; p[i * 4 + 2] = b; p[i * 4 + 3] = 255; }
      return p;
    };
    const brass = derivePainted('brass', n, flat(150, 110, 50)), patina = derivePainted('brass', n, flat(90, 120, 95));
    expect(brass.orm[2]).toBeGreaterThan(80);
    expect(patina.orm[2]).toBeLessThan(10);
    expect(patina.orm[1]).toBeGreaterThan(brass.orm[1]);
    for (const k of PAINTED_KEYS) {
      const r = derivePainted(k, n, flat(120, 110, 90));
      const nx = r.nrm[0] / 127.5 - 1, ny = r.nrm[1] / 127.5 - 1, nz = r.nrm[2] / 127.5 - 1;
      expect(Math.hypot(nx, ny, nz)).toBeGreaterThan(0.97);
      expect(Math.hypot(nx, ny, nz)).toBeLessThan(1.03);
    }
  });

  test('Cache-Fingerabdruck hängt an der Kachelfassung', () => {
    expect(texVersion()).toMatch(/^[0-9a-z]+$/);
  });
});
