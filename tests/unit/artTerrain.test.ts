import { describe, expect, it } from 'vitest';
import { createIsland } from '../../src/world/island';
import { buildTerrain, terrainCollider, terrainRes, terrainSpec } from '../../src/art/terrain';
import { TUNING } from '../../src/config/tuning';

/** M8 Runde 2: neue Inselform (`?art=neu`) – Gameplay-Flächen bleiben eben und begehbar. */
const islands = [
  { name: 'Heimatinsel', seed: 3, radius: 30, plateau: 1.6, depth: 34 },
  { name: 'Mooszahn', ...TUNING.neighborIsland },
  ...TUNING.travel.nodes.filter((n) => n.anchor && n.id !== 'A').map((n) => ({ name: n.id, ...n.anchor! })),
];

function make(i: { seed: number; radius: number; plateau: number; depth: number }) {
  const old = createIsland(i.seed, i.radius, { plateau: i.plateau, depth: i.depth });
  const t = buildTerrain(i.seed, i.radius, old.edge, old.heightAt, terrainRes(i.seed, i.radius));
  return { old, t };
}

/** größte Steigung (Grad) auf dem Netz innerhalb des Rands (Dreiecksnormalen) */
function maxSlope(t: ReturnType<typeof buildTerrain>, exclude?: (x: number, z: number) => boolean) {
  const { vertices: v, indices: ix } = terrainCollider(t);
  let worst = 0;
  for (let k = 0; k < ix.length; k += 3) {
    const [a, b, c] = [ix[k] * 3, ix[k + 1] * 3, ix[k + 2] * 3];
    const ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2];
    const wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    const cx = (v[a] + v[b] + v[c]) / 3, cz = (v[a + 2] + v[b + 2] + v[c + 2]) / 3;
    if (exclude?.(cx, cz)) continue;
    worst = Math.max(worst, (Math.acos(Math.abs(ny) / Math.hypot(nx, ny, nz)) * 180) / Math.PI);
  }
  return worst;
}

describe('M8 Inselform (art=neu)', () => {
  it.each(islands)('$name: Rand innerhalb des alten Rands, begehbare Steigungen', (i) => {
    const { old, t } = make(i);
    for (let k = 0; k < 360; k++) {
      const a = (k / 360) * Math.PI * 2;
      expect(t.edge(a)).toBeLessThanOrEqual(old.edge(a) + 1e-3);
      expect(t.edge(a)).toBeGreaterThan(old.edge(a) * 0.7);
    }
    // Figur klettert bis maxSlopeClimbDeg; Reserve 8°
    expect(maxSlope(t)).toBeLessThan(TUNING.player.controller.maxSlopeClimbDeg - 8);
  });

  it('Heimatinsel: Bauplätze, Herzstein und Startpunkt bleiben auf alter Höhe und eben', () => {
    const { old, t } = make(islands[0]);
    const B = TUNING.build;
    for (const s of B.sockets) {
      expect(Math.abs(t.heightAt(s.x, s.z) - old.heightAt(s.x, s.z))).toBeLessThan(0.05);
      // so eben wie bisher (Höhenspanne über der Sockelscheibe höchstens 5 cm mehr als im alten Stil)
      const span = (f: (x: number, z: number) => number) => {
        let lo = Infinity, hi = -Infinity;
        for (let k = 0; k < 16; k++) for (const rr of [0.5, 1.0, B.socketRadius]) {
          const a = (k / 16) * Math.PI * 2, h = f(s.x + Math.cos(a) * rr, s.z + Math.sin(a) * rr);
          lo = Math.min(lo, h); hi = Math.max(hi, h);
        }
        return hi - lo;
      };
      expect(span(t.heightAt)).toBeLessThan(span(old.heightAt) + 0.05);
    }
    expect(Math.abs(t.heightAt(0, 0) - old.heightAt(0, 0))).toBeLessThan(0.02);
    const P = TUNING.player;
    expect(Math.abs(t.heightAt(P.spawnX, P.spawnZ) - old.heightAt(P.spawnX, P.spawnZ))).toBeLessThan(0.05);
    // Schutzzonen liegen ganz innerhalb des Rands
    for (const p of terrainSpec(3, 30).protect) {
      const a = Math.atan2(p.z, p.x), d = Math.hypot(p.x, p.z);
      const pad = (TUNING.glider.padAngleDeg * Math.PI) / 180;
      if (Math.abs(Math.atan2(Math.sin(a - pad), Math.cos(a - pad))) < 0.02) continue; // Steg-Achse reicht über den Rand hinaus
      expect(d + p.rIn).toBeLessThan(t.edge(a));
    }
  });

  it('Heimatinsel: echtes Relief statt Scheibe', () => {
    const { t } = make(islands[0]);
    let lo = Infinity, hi = -Infinity;
    for (let k = 0; k < t.H.length; k++) { lo = Math.min(lo, t.H[k]); hi = Math.max(hi, t.H[k]); }
    expect(hi - lo).toBeGreaterThan(2.5);
  });

  it('heightAt stimmt mit dem Collider-Netz überein', () => {
    const { t } = make(islands[0]);
    const { vertices: v } = terrainCollider(t);
    for (let k = 0; k < v.length; k += 3 * 37) expect(Math.abs(t.heightAt(v[k], v[k + 2]) - v[k + 1])).toBeLessThan(0.02);
  });
});
