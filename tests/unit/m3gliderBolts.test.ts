import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { Rng } from '../../src/core/math';
import { BaseSim } from '../../src/systems/base';
import { CombatSim } from '../../src/systems/combat';
import { GliderSim, yawToward, type CastHit, type GliderWorld, type PadGeo } from '../../src/systems/glider';

/**
 * Nachbesserung M3 (QA H1): Schwärmer-Bolzen mit Vorhalt auf den Gleiter (TUNING.enemies.swarmer.gliderLead).
 * Messung mit echtem Flugmodell (GliderSim) und echter Gegner-KI (CombatSim): 6 Schwärmer verfolgen den Gleiter (120 HP),
 * Seeds 1–20 (Startlage, Kurs und Verfolger-Positionen zufällig). Zeit bis zur Zerstörung (Obergrenze 180 s).
 *  - „geradeaus“: Patrouille über der Insel – geradeaus mit Reisegeschwindigkeit, erst 120 m von der Mitte voll wenden
 *  - „kurvend“: dieselbe Patrouille, auf den Geraden alle 1,5 s Kurvenwechsel (steerX ±0,8)
 *  - „kurvend + Boost“: zusätzlich Boost, wann immer Vorrat da ist
 *  - „voll“ (M10): geradeaus wie oben, aber mit vollem Schub (speedMax 23 m/s, schneller als Schwärmer mit 16 m/s)
 * M10: In Reise (16 m/s) fliegt der Gleiter so schnell wie die Schwärmer – Kurven schütteln Verfolger nicht mehr ab, nur Schub
 * (voll/Boost) schafft Abstand. Gegenseitig ausgeglichen über den eigenen Feuertakt auf den Gleiter (gliderLead.interval).
 */
const H = 1 / 60, G = TUNING.glider;
const world: GliderWorld = {
  heartBase: 0, groundAt: (x, z) => (Math.hypot(x, z) <= 30 ? 0 : null), onHome: (x, z) => Math.hypot(x, z) <= 30,
  cast(x, y, z, _dx, dy, dz, r, out: CastHit) {
    if (dy < 0 && y - r >= 0 && y + dy - r < 0 && Math.hypot(x + _dx, z + dz) <= 30) { out.toi = (y - r) / -dy; out.nx = 0; out.ny = 1; out.nz = 0; return true; }
    return false;
  },
};
const PAD: PadGeo = { fx: 27, fz: 0, deckY: 0.25, ux: 1, uz: 0, length: G.padLength };
type Profile = 'straight' | 'weave' | 'weaveBoost' | 'full';

function timeToKill(profile: Profile, seed: number, maxT = 180): number {
  const sim = new BaseSim();
  for (const s of sim.sockets) { s.state = 'empty'; s.type = null; }
  const combat = new CombatSim(sim, { groundAt: world.groundAt, heartBase: 0, socketBase: () => 0 });
  combat.rng.seed(seed);
  const g = new GliderSim(() => sim.glider, PAD, world);
  combat.glider = g;
  combat.onGliderHit = (a) => { g.damage(a); };
  g.board(); g.state = 'flying';
  const rr = new Rng(seed * 7919);
  const yaw = rr.range(-Math.PI, Math.PI), x0 = rr.range(-60, 60), z0 = rr.range(-60, 60);
  Object.assign(g.f, { x: x0, y: 40, z: z0, yaw, pitch: 0, bank: 0, speed: G.speedCruise, targetSpeed: G.speedCruise });
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  for (let i = 0; i < 6; i++) {
    const back = rr.range(30, 50), side = rr.range(-15, 15);
    const id = combat.spawn('swarmer', x0 - fx * back - fz * side, 40 + rr.range(-4, 4), z0 - fz * back + fx * side, { target: 'glider', yaw: Math.atan2(fz, fx) });
    combat.get(id)!.state = 'circle';
  }
  let t = 0, turning = false;
  while (t < maxT && g.present) {
    const inp = g.input, f = g.f;
    inp.steerX = 0; inp.boost = profile === 'weaveBoost'; inp.throttle = profile === 'full' ? 1 : 0;
    let e = yawToward(-f.x, -f.z) - f.yaw;
    while (e > Math.PI) e -= 2 * Math.PI;
    while (e < -Math.PI) e += 2 * Math.PI;
    if (Math.hypot(f.x, f.z) > 120 && Math.abs(e) > 0.2) turning = true;
    if (turning && Math.abs(e) < 0.15) turning = false;
    if (turning) inp.steerX = e > 0 ? -1 : 1;
    else if (profile === 'weave' || profile === 'weaveBoost') inp.steerX = Math.sin((2 * Math.PI * t) / 3) > 0 ? 0.8 : -0.8;
    inp.steerY = Math.max(-1, Math.min(1, (40 - f.y) * 0.05 - f.pitch * 2)); // Höhe halten
    g.step(H); combat.step(H);
    combat.events.length = 0; g.events.length = 0;
    t += H;
  }
  return t;
}
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2; };
const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);

describe('Nachbesserung M3: Schwärmer-Bolzen mit Vorhalt auf den Gleiter', () => {
  it('6 Verfolger: geradeaus ≈ 25–40 s (Median), mit vollem Schub deutlich länger; Kurven ohne Schub kaum (M10)', () => {
    const straight = SEEDS.map((s) => timeToKill('straight', s));
    const weave = SEEDS.map((s) => timeToKill('weave', s));
    const weaveBoost = SEEDS.map((s) => timeToKill('weaveBoost', s));
    const full = SEEDS.map((s) => timeToKill('full', s));
    const m = { straight: median(straight), weave: median(weave), weaveBoost: median(weaveBoost), full: median(full) };
    console.log('[Gleiter-TTK] Median s', JSON.stringify(m), 'geradeaus', straight.map((x) => x.toFixed(0)).join(','));
    expect(m.straight).toBeGreaterThanOrEqual(25);
    expect(m.straight).toBeLessThanOrEqual(40);
    expect(straight.filter((x) => x >= 20 && x <= 45).length).toBeGreaterThanOrEqual(18);
    // M10: Kurven allein schütteln gleich schnelle Verfolger nicht ab (vorher ≥ 1,5 ×), Schub schon
    expect(m.weave).toBeGreaterThanOrEqual(0.8 * m.straight);
    expect(m.weaveBoost).toBeGreaterThanOrEqual(0.9 * m.straight);
    expect(m.full).toBeGreaterThanOrEqual(1.5 * m.straight);
  });
  it('querender Gleiter (Reise, 25 m): Bolzen ohne Vorhalt verfehlt, mit vollem Vorhalt trifft', () => {
    const L = TUNING.enemies.swarmer.gliderLead as { leadFactor: number; scatterDeg: number };
    const keep = { ...L };
    const hitWith = (lf: number) => {
      L.leadFactor = lf; L.scatterDeg = 0;
      const sim = new BaseSim();
      for (const s of sim.sockets) { s.state = 'empty'; s.type = null; }
      const combat = new CombatSim(sim, { groundAt: () => null, heartBase: -100, socketBase: () => -100 });
      const gl = { airborne: true, present: true, x: 0, y: 40, z: 0, vx: G.speedCruise, vy: 0, vz: 0 };
      combat.glider = gl;
      let hit = 0;
      combat.onGliderHit = (a) => { hit += a; };
      const id = combat.spawn('swarmer', 0, 40, 25, { target: 'glider' });
      const e = combat.get(id)!;
      e.state = 'circle'; e.facingYaw = Math.atan2(-25, 0); e.facingPitch = 0; e.fireTimer = 0;
      for (let i = 0; i < 60; i++) { combat.step(H); gl.x += gl.vx * H; if (combat.boltCount > 0) combat.aiEnabled = false; }
      return hit;
    };
    try {
      expect(hitWith(0)).toBe(0);
      expect(hitWith(1)).toBeGreaterThan(0);
    } finally { Object.assign(L, keep); }
  });
});
