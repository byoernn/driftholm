import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { bakeRaw, derivePainted, isPainted, PAINTED_KEYS, texVersion, TEX_KEYS } from '../../src/art/bakeCore';
import { ART } from '../../src/art/config';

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
  test('neun gemalte Werkstoffe (Runde 24c: + Einzelstein, Nahbereichs-Gras, Laub), Eisen/Tau/Rinde bleiben prozedural', () => {
    expect([...PAINTED_KEYS].sort()).toEqual(['block', 'brass', 'canvas', 'grass', 'grassNear', 'leaves', 'rock', 'stone', 'wood']);
    for (const k of ['iron', 'rope', 'bark', 'soil', 'basalt', 'ash'] as const) expect(isPainted(k)).toBe(false);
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
      expect(e.px).toBe(k === 'grass' || k === 'rock' || k === 'grassNear' ? 512 : 256);
      expect(e.sha256).toMatch(/^[0-9a-f]{16}$/);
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

  test('Runde 24c – Einzelstein: keine Fugen, Haarriss als feine Rille, kein Metall', () => {
    const n = 64, p = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const k = (y * n + x) * 4, crack = x === 32 && y > 10 && y < 50;
      p[k] = crack ? 80 : 150; p[k + 1] = crack ? 75 : 138; p[k + 2] = crack ? 70 : 126; p[k + 3] = 255;
    }
    const r = derivePainted('block', n, p);
    const at = (a: Uint8Array, x: number, y: number, c: number) => a[(y * n + x) * 4 + c];
    expect(at(r.orm, 32, 30, 0)).toBeLessThan(at(r.orm, 10, 30, 0) - 20);
    expect(Math.abs(at(r.nrm, 10, 30, 0) - 128)).toBeLessThan(4);
    expect(at(r.orm, 10, 30, 2)).toBe(0);
  });

  test('Runde 24c – Laub: dunkle Lücken zwischen den Büscheln werden durchsichtig, Büschel bleiben deckend, matt', () => {
    const n = 64, p = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const k = (y * n + x) * 4, gap = (x % 16) < 3 && (y % 16) < 3;
      p[k] = gap ? 30 : 110; p[k + 1] = gap ? 40 : 120; p[k + 2] = gap ? 20 : 60; p[k + 3] = 255;
    }
    const r = derivePainted('leaves', n, p);
    expect(r.alb[(1 * n + 1) * 4 + 3]).toBeLessThan(128);
    expect(r.alb[(8 * n + 8) * 4 + 3]).toBe(255);
    expect(r.orm[(8 * n + 8) * 4 + 1]).toBeGreaterThan(230);
  });

  test('Runde 24d – Laub: Farbführung auf die Salbei-Oliv-Rampe, gedämpfter Kontrast, kein Gelbstich', () => {
    const n = 64, p = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const k = (y * n + x) * 4, v = ((x * 7 + y * 13) % 64) / 63; // gelblich, starker Kontrast
      p[k] = 60 + v * 140; p[k + 1] = 60 + v * 130; p[k + 2] = 20 + v * 50; p[k + 3] = 255;
    }
    const r = derivePainted('leaves', n, p);
    let mr = 0, mg = 0, mb = 0, lo = 255, hi = 0;
    for (let i = 0; i < n * n; i++) {
      const k = i * 4; mr += r.alb[k]; mg += r.alb[k + 1]; mb += r.alb[k + 2];
      lo = Math.min(lo, r.alb[k + 1]); hi = Math.max(hi, r.alb[k + 1]);
    }
    mr /= n * n; mg /= n * n; mb /= n * n;
    expect(mg).toBeGreaterThan(mr); // grünlich statt gelb
    expect(mb / mg).toBeGreaterThan(0.6); // nicht so blau-arm wie das Original
    expect(hi - lo).toBeLessThan(130 * 0.75); // Kontrast gedämpft
  });

  test('Runde 24e – Einzelstein: Albedo-Kontrast um den Kachelmittelwert um ART.painted.blockContrast erhöht', () => {
    const n = 16, p = new Uint8Array(n * n * 4);
    for (let i = 0; i < n * n; i++) { p[i * 4] = 100 + (i % 2) * 40; p[i * 4 + 1] = 100; p[i * 4 + 2] = 100; p[i * 4 + 3] = 255; }
    const r = derivePainted('block', n, p);
    expect(Math.abs(r.alb[4] - r.alb[0] - 40 * ART.painted.blockContrast)).toBeLessThanOrEqual(1);
    expect(r.alb[1]).toBe(100);
  });

  test('Runde 24c – Bezug der Nahbereichs-Modulation passt zur Kachel gras-nah (Manifest)', () => {
    const man = JSON.parse(readFileSync(new URL('../../src/art/material/manifest.json', import.meta.url), 'utf8'));
    man.kacheln.grassNear.mittelLinear.forEach((v: number, c: number) => expect(Math.abs(ART.painted.near.mean[c] - v) / v).toBeLessThan(0.03));
  });

  test('Runde 24b – Nahbereichs-Gras: Mittelwert der Kachel passt zu ART.painted.near.mean (Bezug der Farbmodulation)', () => {
    const r = bakeRaw('grassNear', ART.texSmall);
    const lin = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    const m = [0, 0, 0], N = r.size * r.size;
    for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) m[c] += lin(r.alb[i * 4 + c]) / N;
    ART.painted.near.meanProc.forEach((v, c) => expect(Math.abs(m[c] - v) / v).toBeLessThan(0.05));
    // Weltmaß des Slots wie für `gras-nah` vorgesehen (0,8–1,2 m)
    expect(ART.tile.grassNear).toBeGreaterThanOrEqual(0.8);
    expect(ART.tile.grassNear).toBeLessThanOrEqual(1.2);
  });

  test('Cache-Fingerabdruck hängt an der Kachelfassung', () => {
    expect(texVersion()).toMatch(/^[0-9a-z]+$/);
  });
});
