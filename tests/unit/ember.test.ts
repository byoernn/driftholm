import { describe, expect, it } from 'vitest';
import { TUNING, type LegId, type NodeId } from '../../src/config/tuning';
import { DEG } from '../../src/core/math';
import { BaseSim } from '../../src/systems/base';
import { Ember, emberLevelFor, emberWind, estimateDock, legColumns, liftFrac, needleSpots, nodeColumns } from '../../src/systems/ember';
import { GliderSim, type CastHit, type GliderInput, type GliderWorld, type PadGeo } from '../../src/systems/glider';
import { createMoveState, stepMovement, type MoveInput } from '../../src/player/movement';
import { traderOffer, UpdraftState, updraftHeight, updraftPart, updraftTopTime } from '../../src/systems/travelEvents';
import { legDef, sheetUnlocked, legUnlocked, Voyage } from '../../src/systems/voyage';
import { windAt } from '../../src/systems/wind';

/**
 * M9 Stufe 1 (docs/specs/M9-glutriff.md 4, 5): Glutstufen je Region (A6), Riffsäulen (Lage aus dem Seed, nie über der Heimatinsel),
 * lift(r), Gleiter-Thermik (A7), Figur-Thermik (A8), Bomben-Fallfaktor, Flaute (A11), Steigfund (A17), Hochfunde (A18), Freigaben (A5).
 */
const H = TUNING.physics.fixedStep;
const E = TUNING.ember, T = E.thermal;
const steps = (sim: BaseSim, n: number) => { for (let i = 0; i < n; i++) { sim.beginStep(H); sim.endStep(H); } };
const GLUT: NodeId[] = ['I', 'J', 'K', 'L', 'M', 'N'];

describe('M9 Glutstufen (4.1, A6)', () => {
  it('Wolkenmeer/Sturmgürtel 0 ohne Säulen; Glutriff Ruhe 1, Kampf 2, Schlusswelle 3', () => {
    expect(emberLevelFor('cloud', true, 0)).toBe(0);
    expect(emberLevelFor('storm', false, 0)).toBe(0);
    expect(emberLevelFor('ember', false, 0)).toBe(1);
    expect(emberLevelFor('ember', true, 0)).toBe(2);
    expect(emberLevelFor('ember', false, 2)).toBe(2);
    expect(emberLevelFor('ember', true, 0, true)).toBe(3);
    const sim = new BaseSim();
    steps(sim, 2);
    expect(sim.ember.level).toBe(0);
    expect(sim.ember.onCount).toBe(0);
    sim.voyage.node = 'H';
    steps(sim, 2);
    expect(sim.ember.level).toBe(0);
    sim.voyage.node = 'I';
    steps(sim, 2);
    expect(sim.ember.level).toBe(1);
    expect(sim.ember.onCount).toBeGreaterThanOrEqual(3);
    sim.mission.phase = 'attack';
    steps(sim, 1);
    expect(sim.ember.level).toBe(2);
    sim.mission.phase = 'calm';
    sim.ember.forced = 0;
    steps(sim, 1);
    expect(sim.ember.level).toBe(0);
    expect(sim.ember.frac(0, 0, 0)).toBe(0);
    expect(sim.ember.bombGravMul(0, 0, 0)).toBe(1);
  });

  it('auf H–I: Stufe 1 ab der Abfahrt, Säulen von H gibt es nicht, Teilstück-Säulen weltfest', () => {
    const sim = new BaseSim();
    sim.missionsWon.push('m1', 'm2', 'm3', 'm4', 'm5');
    sim.voyage.node = 'H'; sim.voyage.visited.push('B', 'D', 'E', 'F', 'G', 'H');
    expect(sim.voyage.depart('I', 'calm')).toBe(true);
    steps(sim, 20 * 60);
    expect(sim.voyage.trip?.leg).toBe('H-I');
    expect(sim.ember.level).toBe(1);
    const legCols = sim.ember.columns.slice(0, sim.ember.count).filter((c) => c.kind === 'leg');
    expect(legCols.length).toBe(legColumns('H-I').length);
    // weltfest: Lage folgt rel = s − dist (Kurs 60°)
    const tr = sim.voyage.trip!, lc = legColumns('H-I');
    const a = 60 * DEG;
    expect(legCols[0].x).toBeCloseTo(Math.cos(a) * (lc[0].s - tr.dist) - Math.sin(a) * lc[0].lat, 6);
  });
});

describe('M9 Riffsäulen (4.2)', () => {
  it('3–5 je Wegpunkt, 45–110 m von der Heimatinsel-Mitte, nicht im Sektor der Ankerinsel, reproduzierbar', () => {
    for (const id of GLUT) {
      const c = nodeColumns(id);
      expect(c.length).toBeGreaterThanOrEqual(3);
      expect(c.length).toBeLessThanOrEqual(5);
      expect(nodeColumns(id)).toEqual(c);
      for (const q of c) {
        const d = Math.hypot(q.x, q.z);
        expect(d).toBeGreaterThanOrEqual(T.riff.dist[0] - 1e-9);
        expect(d).toBeLessThanOrEqual(T.riff.dist[1] + 1e-9);
        const deg = Math.atan2(q.z, q.x) / DEG;
        const gap = Math.abs(((deg - TUNING.travel.dock.angleDeg) % 360 + 540) % 360 - 180);
        expect(gap).toBeGreaterThanOrEqual(T.riff.dockClearDeg - 1e-6);
      }
    }
    expect(nodeColumns('H')).toEqual([]);
  });

  it('Teilstücke: alle 120–200 m eine (Schlotgasse × 1,5), seitlich 40–90 m', () => {
    for (const l of TUNING.travel.legs.filter((q) => q.sheet === 'ember')) {
      const c = legColumns(l.id as LegId), mul = l.ember?.columnMul ?? 1;
      expect(c.length).toBeGreaterThan(0);
      for (let i = 1; i < c.length; i++) {
        expect(c[i].s - c[i - 1].s).toBeGreaterThanOrEqual(T.riff.legEvery[0] / mul - 1e-9);
        expect(c[i].s - c[i - 1].s).toBeLessThanOrEqual(T.riff.legEvery[1] / mul + 1e-9);
      }
      for (const q of c) { expect(Math.abs(q.lat)).toBeGreaterThanOrEqual(T.riff.legSide[0]); expect(Math.abs(q.lat)).toBeLessThanOrEqual(T.riff.legSide[1]); }
    }
    expect(legColumns('A-B')).toEqual([]);
  });

  it('lift(r): Kern 1, Rand 0, linear dazwischen; oben über topFade m auslaufend, unter der Unterkante 0', () => {
    expect(liftFrac(0, 12, 24)).toBe(1);
    expect(liftFrac(12, 12, 24)).toBe(1);
    expect(liftFrac(18, 12, 24)).toBeCloseTo(0.5, 9);
    expect(liftFrac(24, 12, 24)).toBe(0);
    const em = new Ember();
    const v = new Voyage();
    v.node = 'I';
    em.step(H, v, { fighting: false });
    const c = em.columns[0];
    expect(em.frac(c.x, 0, c.z)).toBe(1);
    expect(em.frac(c.x + 18, 0, c.z)).toBeCloseTo(0.5, 6);
    expect(em.frac(c.x, c.top - T.figure.topFade / 2, c.z)).toBeCloseTo(0.5, 6);
    expect(em.frac(c.x, c.top + 1, c.z)).toBe(0);
    expect(em.frac(c.x, c.bottom - 1, c.z)).toBe(0);
    expect(em.gliderLift(c.x, 0, c.z)).toBeCloseTo(T.glider.lift, 9);
    expect(em.figureLift(c.x, 0, c.z)).toBeCloseTo(T.figure.lift, 9);
    expect(em.bombGravMul(c.x + 20, 0, c.z)).toBe(T.bombGravMul);
    expect(em.bombGravMul(c.x + 30, 0, c.z)).toBe(1);
  });

  it('Hochfund-Nadeln I2 und K1 tragen je eine Säule auf der Ankerinsel', () => {
    expect(needleSpots('I').map((q) => q.id)).toEqual(['I2']);
    expect(needleSpots('K').map((q) => q.id)).toEqual(['K1']);
    const em = new Ember(), v = new Voyage();
    v.node = 'I';
    em.step(H, v, { fighting: false });
    const d = estimateDock('I'), n = needleSpots('I')[0];
    expect(em.frac(d.x + n.lx, n.height, d.z + n.lz)).toBe(1);
  });
});

/** Gleiter-Testwelt: offene Luft (kein Boden, keine Wand) */
const AIR: GliderWorld = { heartBase: 0, groundAt: () => null, onHome: () => false, cast: (_x, _y, _z, _dx, _dy, _dz, _r, _o: CastHit) => false };
const PAD: PadGeo = { fx: 27, fz: 0, deckY: 0.25, ux: 1, uz: 0, length: TUNING.glider.padLength };
const level = (): GliderInput => ({ steerX: 0, steerY: 0, throttle: 0, boost: false, brake: false, fire: false });
function flyer() {
  const sim = new BaseSim();
  const g = new GliderSim(() => sim.glider, PAD, AIR);
  g.board(); g.state = 'flying';
  Object.assign(g.f, { x: 0, y: 40, z: 0, yaw: 0, pitch: 0, bank: 0, speed: TUNING.glider.speedCruise, targetSpeed: TUNING.glider.speedCruise });
  return g;
}

describe('M9 Gleiter-Thermik (A7)', () => {
  it('Kern: Steigrate nähert sich 9 m/s (τ playerTau, M10 2 s), Geschwindigkeit unverändert; ohne Säule bitgleich', () => {
    const a = flyer(), b = flyer();
    Object.assign(a.input, level()); Object.assign(b.input, level());
    let y0a = 0, y0b = 0;
    const n = Math.round(Math.max(6, 6 * T.glider.playerTau) * 60);
    for (let i = 0; i < n; i++) {
      a.liftTarget = T.glider.lift;
      if (i === n - 1) { y0a = a.f.y; y0b = b.f.y; }
      a.step(H); b.step(H);
    }
    const climb = ((a.f.y - y0a) - (b.f.y - y0b)) / H;
    expect(Math.abs(climb - 9)).toBeLessThanOrEqual(0.1);
    expect(a.f.speed).toBe(b.f.speed);
    // τ: nach playerTau s ≈ 63 %
    const c = flyer(); Object.assign(c.input, level());
    for (let i = 0; i < Math.round(T.glider.playerTau / H); i++) { c.liftTarget = 9; c.step(H); }
    expect(c.liftV / 9).toBeGreaterThan(0.6);
    expect(c.liftV / 9).toBeLessThan(0.66);
    // Rand 0: kein Zusatz, bitgleich zum Flug ohne Glut
    const d = flyer(), e = flyer(); Object.assign(d.input, level()); Object.assign(e.input, level());
    for (let i = 0; i < 120; i++) { d.liftTarget = 0; d.step(H); e.step(H); }
    expect(d.liftV).toBe(0);
    expect(d.f.y).toBe(e.f.y);
    expect(d.f.x).toBe(e.f.x);
  });

  it('Boost lädt in der Säule × 3', () => {
    const a = flyer(), b = flyer();
    a.f.boost = 0; b.f.boost = 0; a.f.boostIdle = 99; b.f.boostIdle = 99;
    Object.assign(a.input, level()); Object.assign(b.input, level());
    for (let i = 0; i < 60; i++) { a.liftTarget = 9; a.step(H); b.step(H); }
    expect(a.f.boost / b.f.boost).toBeCloseTo(T.glider.boostRegenMul, 6);
  });
});

describe('M9 Figur-Thermik (A8)', () => {
  const air: MoveInput = { dirX: 0, dirZ: 0, sprint: false, jumpPressed: false, jumpHeld: false };
  it('in der Luft im Kern: Ziel +4 m/s (τ 0,5 s); am Boden keine Wirkung', () => {
    const s = createMoveState();
    stepMovement(s, air, H, true);
    s.vy = -6;
    for (let i = 0; i < 5 * 60; i++) stepMovement(s, { ...air, liftFrac: 1, liftMul: 1 }, H, false);
    expect(Math.abs(s.vy - T.figure.lift)).toBeLessThanOrEqual(0.05);
    expect(s.lift).toBeCloseTo(T.figure.lift, 9);
    const g = createMoveState();
    const r = stepMovement(g, { ...air, liftFrac: 1 }, H, true);
    expect(g.lift).toBe(0);
    expect(r.dy).toBeLessThanOrEqual(0);
  });
  it('Jetpack-Verbrauch im Kern × 0,35; Steigen bis maxRiseSpeed + 4', () => {
    const J = TUNING.jetpack;
    const a = createMoveState(), b = createMoveState();
    for (const s of [a, b]) { stepMovement(s, air, H, true); s.jetLatched = true; s.fuel = J.fuelMax; }
    const fa = a.fuel, fb = b.fuel;
    for (let i = 0; i < 60; i++) {
      stepMovement(a, { ...air, jumpHeld: true, liftFrac: 1, liftMul: 1 }, H, false);
      stepMovement(b, { ...air, jumpHeld: true }, H, false);
    }
    expect((fa - a.fuel) / (fb - b.fuel)).toBeCloseTo(T.figure.jetBurnMul, 6);
    expect(a.vy).toBeGreaterThan(b.vy);
    expect(a.vy).toBeLessThanOrEqual(J.maxRiseSpeed + T.figure.lift + 1e-9);
  });
});

describe('M9 Bomben über warmer Luft (4.2)', () => {
  it('Fallzeit aus 28 m: 1,53 s → 2,28 s (× 0,45 Schwerkraft)', () => {
    const g = TUNING.enemies.bomb.gravity;
    const t0 = Math.sqrt(2 * 28 / g), t1 = Math.sqrt(2 * 28 / (g * T.bombGravMul));
    expect(t0).toBeCloseTo(1.53, 1);
    expect(Math.abs(t1 - 2.28)).toBeLessThanOrEqual(0.05);
  });
});

describe('M9 Flaute (4.5, A11, V5)', () => {
  it('Glut-Wind: Mittel 0,45, Grenzen 0,3–0,65; Windräder ≈ 35 % weniger', () => {
    let s = 0, sc = 0, n = 0, lo = 1, hi = 0;
    for (let t = 0; t < 3600; t += 0.5) { const w = emberWind(t); s += w; sc += windAt(t); n++; lo = Math.min(lo, w); hi = Math.max(hi, w); }
    expect(Math.abs(s / n - E.windMean)).toBeLessThanOrEqual(0.02);
    expect(lo).toBeGreaterThanOrEqual(E.windMin);
    expect(hi).toBeLessThanOrEqual(E.windMax);
    const ratio = s / sc;
    console.log(`[M9 V5] Windrad Glutriff/Wolkenmeer ${ratio.toFixed(3)}`);
    expect(ratio).toBeGreaterThanOrEqual(0.6);
    expect(ratio).toBeLessThanOrEqual(0.7);
    const sim = new BaseSim();
    sim.voyage.node = 'I';
    steps(sim, 1);
    expect(sim.wind).toBe(emberWind(sim.time));
  });
});

describe('M9 Steigfund (5.1, A17)', () => {
  const U = TUNING.travel.updraft;
  it('Säule 220 m voraus, seitlich 50–80 m; 2 verschiedene Relikte aus dem Pool (ab Stufe 4b mit Schwingenhalle); erster mit vent:crystal', () => {
    let hangar = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const p = updraftPart(seed, false, 100, true);
      expect(p.s).toBe(100 + U.ahead);
      expect(Math.abs(p.lat)).toBeGreaterThanOrEqual(U.lateral[0]);
      expect(Math.abs(p.lat)).toBeLessThanOrEqual(U.lateral[1]);
      expect(p.keys.length).toBe(U.items);
      expect(new Set(p.keys).size).toBe(U.items);
      for (const k of p.keys) { expect(U.pool).toContain(k); if (k.startsWith('hangar')) hangar++; }
      const f = updraftPart(seed, true, 100, true);
      expect(f.keys[0]).toBe(U.firstKey);
      expect(f.keys[1]).not.toBe(U.firstKey);
      expect(updraftPart(seed, true, 100, false).keys).not.toContain(U.firstKey);
    }
    expect(hangar).toBeGreaterThan(0);
  });
  it('steigt von start (M10 −55 m) mit 2,5 m/s, weg bei +120 m (70 s); Fanghaken, Abliefern, Rückweg', () => {
    expect(updraftHeight(0)).toBe(U.start);
    expect(updraftTopTime()).toBeCloseTo((U.top - U.start) / U.rise, 9);
    const top = updraftTopTime();
    const u = new UpdraftState();
    u.setup(1, updraftPart(1, false, 0, false), [], [], []);
    let t = 0, gone = false;
    while (!gone && t < top + 6) { t += H; gone = u.step(H, 0, 60, t); }
    expect(Math.abs(t - top)).toBeLessThanOrEqual(H * 1.5);
    expect(u.gone).toEqual(['u0']);
    // Fanghaken
    const v = new UpdraftState();
    v.setup(2, updraftPart(2, false, 0, false), [], [], []);
    v.step(H, 0, 0, 10);
    expect(v.pos.y).toBeCloseTo(updraftHeight(10), 0);
    expect(v.snag(v.pos.x + 10, v.pos.y, v.pos.z, 0)).toBe(false);
    expect(v.snag(v.pos.x + 2, v.pos.y, v.pos.z, 0)).toBe(true);
    v.release();
    expect(v.hooked).toEqual([]);
    expect(v.back.t).toBeGreaterThan(0);
    v.hooked.push('u0');
    expect(v.deliver().length).toBe(2);
    expect(v.taken).toEqual(['u0']);
  });
  it('Händler im Glutriff: Angebot aus buyPoolEmber (ab Stufe 4b mit Schwingenhalle); Wolkenmeer/Sturm unverändert', () => {
    let hangar = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const k = traderOffer(seed, 'ember');
      expect(TUNING.travel.trader.buyPoolEmber).toContain(k);
      if (k.startsWith('hangar')) hangar++;
      expect(traderOffer(seed, 'storm')).toBe(traderOffer(seed, true));
      expect(traderOffer(seed, 'cloud')).toBe(traderOffer(seed));
    }
    expect(hangar).toBeGreaterThan(0);
  });
});

describe('M9 Hochfunde (5.2, A18)', () => {
  it('ohne Säule: Sprung + voller Jetpack erreicht die Nadelhöhe nicht; mit Säule schon', () => {
    const J = TUNING.jetpack;
    /** Sprung, Taste gehalten (Jetpack rastet ein), bis zur Landung bzw. 40 s; Höhe der Füße über dem Boden */
    const climb = (lift: boolean) => {
      const s = createMoveState();
      const idle = { dirX: 0, dirZ: 0, sprint: false, jumpPressed: false, jumpHeld: false };
      stepMovement(s, idle, H, true);
      let y = 0, maxY = 0, grounded = true, fuelAt25 = -1;
      for (let i = 0; i < 60 * 40; i++) {
        const r = stepMovement(s, { ...idle, jumpPressed: i === 0, jumpHeld: true, liftFrac: lift ? 1 : 0, liftMul: 1 }, H, grounded);
        y += r.dy;
        if (y <= 0) { y = 0; grounded = true; if (i > 10) break; } else grounded = false;
        if (y >= 25 && fuelAt25 < 0) fuelAt25 = J.fuelMax - s.fuel;
        maxY = Math.max(maxY, y);
      }
      return { maxY, fuelAt25 };
    };
    const p0 = climb(false), p1 = climb(true), plain = p0.maxY, col = Math.min(p1.maxY, T.riff.top);
    const minNeedle = Math.min(...TUNING.relics.spawns.filter((q) => (q.height ?? 0) > 0).map((q) => q.height!));
    console.log(`[M9 A18/V3] höchste Höhe ohne Säule ${plain.toFixed(1)} m, mit Säule ${col.toFixed(1)} m, niedrigste Nadel ${minNeedle} m; Jetpack ${J.maxRiseSpeed} m/s`);
    expect(plain).toBeLessThan(minNeedle);
    expect(col).toBeGreaterThanOrEqual(minNeedle);
    expect(col / plain).toBeGreaterThanOrEqual(2.5);
    // V3: 25 m über dem Boden mit ≤ 60 % Treibstoff
    console.log(`[M9 V3] Treibstoff bis 25 m in der Säule ${(p1.fuelAt25 * 100).toFixed(0)} %`);
    expect(p1.fuelAt25).toBeGreaterThan(0);
    expect(p1.fuelAt25).toBeLessThanOrEqual(0.6 * J.fuelMax);
  });
});

describe('M9 Freigaben (A5) und Blatt', () => {
  it('Blatt Glutriff frei mit m5; H–I, I–J mit m5; J–K/I–K/K–L nach m6, L–M nach m7, K–M nach m8, M–N nach m9', () => {
    expect(sheetUnlocked('ember', ['m1', 'm2', 'm3', 'm4'])).toBe(false);
    expect(sheetUnlocked('ember', ['m1', 'm2', 'm3', 'm4', 'm5'])).toBe(true);
    const won = ['m1', 'm2', 'm3', 'm4', 'm5'];
    const exp: Record<string, string> = { 'H-I': 'm5', 'I-J': 'm5', 'J-K': 'm6', 'I-K': 'm6', 'K-L': 'm6', 'L-M': 'm7', 'K-M': 'm8', 'M-N': 'm9' };
    for (const [id, m] of Object.entries(exp)) {
      expect(legDef(id as LegId).unlock).toBe(m);
      expect(legUnlocked(legDef(id as LegId), won)).toBe(m === 'm5');
    }
  });
});
