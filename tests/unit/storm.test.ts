import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { BaseSim } from '../../src/systems/base';
import { Storm, gustEnvelope, stormLevelFor, stormWind, type StormContext } from '../../src/systems/storm';
import { windAt } from '../../src/systems/wind';
import { createMoveState, stepMovement } from '../../src/player/movement';

/**
 * M7 4 Sturm, Stufe 1 (docs/specs/M7-sturmguertel.md 20.1 storm.test.ts – Böen): Stufen je Region/Phase (A9), Böen-Zeitplan aus dem
 * Seed, Vorwarnung/Dauer/Beschleunigungen (A10), Geschoss- und Bombenversatz (A11), Bomber-gustLead, Windräder, Wolkenmeer bitgleich.
 */
const H = TUNING.physics.fixedStep;
const S = TUNING.storm, G = S.gust;
const ctx = (over: Partial<StormContext> = {}): StormContext => ({ region: 'storm', fighting: false, legLevel: 0, gustMul: 1, place: 'F', wave: 0, seed: 7, ...over });
const run = (st: Storm, sec: number, c: StormContext = ctx()) => { for (let i = 0, n = Math.round(sec / H); i < n; i++) st.step(H, c); };

describe('M7 Sturmstufen (4.1, A9)', () => {
  it('Wolkenmeer 0; Sturmgürtel in Ruhe 1, im Kampf 2; Teilstück G–H 2; Kampf auf Stufe-2-Teilstück bleibt 2', () => {
    expect(stormLevelFor({ region: 'cloud', fighting: false, legLevel: 0 })).toBe(0);
    expect(stormLevelFor({ region: 'cloud', fighting: true, legLevel: 0 })).toBe(0);
    expect(stormLevelFor({ region: 'storm', fighting: false, legLevel: 0 })).toBe(1);
    expect(stormLevelFor({ region: 'storm', fighting: true, legLevel: 0 })).toBe(2);
    expect(stormLevelFor({ region: 'storm', fighting: false, legLevel: 2 })).toBe(2);
    expect(stormLevelFor({ region: 'storm', fighting: true, legLevel: 2 })).toBe(2);
  });

  it('Wolkenmeer: keine Böe, auch nicht erzwungen; alle Zugriffe neutral', () => {
    const st = new Storm();
    st.force(250, 2);
    run(st, 60, ctx({ region: 'cloud' }));
    expect(st.level).toBe(0);
    expect(st.phase).toBe('idle');
    expect(st.gusts).toBe(0);
    expect([st.gliderAccel, st.projectileAccel, st.bombAccel, st.airAccel, st.env]).toEqual([0, 0, 0, 0, 0]);
    expect(st.millMul).toBe(1);
  });

  it('BaseSim: Region aus der Reise – A (Wolkenmeer) 0, an F 1, Vorwarnung an F 2; Fahrt E–F zählt zum Sturmblatt', () => {
    const sim = new BaseSim();
    sim.beginStep(H); sim.endStep(H);
    expect(sim.storm.level).toBe(0);
    expect(sim.storm.region).toBe('cloud');
    sim.missionsWon.push('m1', 'm2', 'm3');
    sim.voyage.node = 'E';
    sim.beginStep(H); sim.endStep(H);
    expect(sim.storm.level).toBe(0);
    sim.mission.phase = 'won';
    expect(sim.voyage.depart('F', 'calm')).toBe(true);
    sim.beginStep(H); sim.endStep(H);
    expect(sim.storm.region).toBe('storm');
    expect(sim.storm.level).toBe(1);
    sim.voyage.trip = null; sim.voyage.node = 'F';
    sim.mission.phase = 'warning';
    sim.beginStep(H); sim.endStep(H);
    expect(sim.storm.level).toBe(2);
  });
});

describe('M7 Böen (4.2, A10)', () => {
  it('Zeitplan reproduzierbar je Seed/Ort/Welle, verschieden zwischen Orten; Abstände im Bereich gustEvery', () => {
    const times = (c: StormContext) => {
      const st = new Storm(), out: number[] = [];
      let t = 0, last = st.warns;
      for (let i = 0; i < 300 * 60; i++) { st.step(H, c); t += H; if (st.warns !== last) { last = st.warns; out.push(t); } }
      return out;
    };
    const a = times(ctx()), b = times(ctx()), c = times(ctx({ place: 'G' })), w = times(ctx({ wave: 3, fighting: true }));
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    expect(a.length).toBeGreaterThan(10);
    expect(a[0]).toBeGreaterThanOrEqual(G.firstMin - H);
    const [lo, hi] = S.levels[1].gustEvery;
    for (let i = 1; i < a.length; i++) {
      const d = a[i] - a[i - 1];
      expect(d).toBeGreaterThanOrEqual(lo - 2 * H);
      expect(d).toBeLessThanOrEqual(hi + 2 * H);
    }
    const [lo2, hi2] = S.levels[2].gustEvery;
    for (let i = 1; i < w.length; i++) { const d = w[i] - w[i - 1]; expect(d).toBeGreaterThanOrEqual(lo2 - 2 * H); expect(d).toBeLessThanOrEqual(hi2 + 2 * H); }
    // Richtung 250° ± 50° (AUS der es weht), Schub nach Lee als Einheitsvektor
    const st = new Storm();
    for (let i = 0; i < 400 * 60; i++) {
      st.step(H, ctx());
      if (st.warnedNow) {
        expect(Math.abs(st.dir - S.fromDeg)).toBeLessThanOrEqual(G.spreadDeg + 1e-9);
        expect(Math.hypot(st.ux, st.uz)).toBeCloseTo(1, 9);
      }
    }
  });

  it('Vorwarnung 2,5 s ± 1 Frame, Böe 3 s (Anstieg/Abfall 0,5 s); Stufe 2: Gleiter 6, Figur in der Luft 2, Geschosse 6, Bomben 3,6', () => {
    const st = new Storm();
    st.step(H, ctx({ fighting: true }));
    st.force(250, 2);
    expect(st.phase).toBe('warn');
    let n = 0;
    while (st.phase === 'warn') { st.step(H, ctx({ fighting: true })); n++; }
    expect(Math.abs(n - G.warn / H)).toBeLessThanOrEqual(1);
    expect(st.blewNow).toBe(true);
    run(st, 1.5, ctx({ fighting: true }));
    expect(st.env).toBe(1);
    expect(st.gliderAccel).toBeCloseTo(6, 9);
    expect(st.airAccel).toBeCloseTo(2, 9);
    expect(st.projectileAccel).toBeCloseTo(6, 9);
    expect(st.bombAccel).toBeCloseTo(3.6, 9);
    expect(st.millMul).toBeCloseTo(S.levels[2].millMul, 9);
    let m = Math.round(1.5 / H);
    while (st.phase === 'blow') { st.step(H, ctx({ fighting: true })); m++; }
    expect(Math.abs(m - G.duration / H)).toBeLessThanOrEqual(1);
    expect(st.env).toBe(0);
    // Hüllkurve
    expect(gustEnvelope(0.25)).toBeCloseTo(0.5, 9);
    expect(gustEnvelope(1.5)).toBe(1);
    expect(gustEnvelope(G.duration - 0.25)).toBeCloseTo(0.5, 9);
    expect(gustEnvelope(G.duration + 0.1)).toBe(0);
  });

  it('Stufe 1: Gleiter 4, Figur 1,5; Böenschneise × 1,5', () => {
    const st = new Storm();
    const c = ctx({ gustMul: 1.5 });
    st.step(H, c);
    st.force(250, 1);
    run(st, G.warn + 1.5, c);
    expect(st.gliderAccel).toBeCloseTo(4 * 1.5, 9);
    expect(st.airAccel).toBeCloseTo(1.5 * 1.5, 9);
  });

  it('Figur: am Boden keine Wirkung, in der Luft 2 ± 0,05 m/s² (Stufe 2); Luftkontrolle steuert dagegen', () => {
    const air = createMoveState();
    const inp = { dirX: 0, dirZ: 0, sprint: false, jumpPressed: false, jumpHeld: false, gustX: 2, gustZ: 0 };
    const ground = createMoveState();
    stepMovement(ground, inp, H, true);
    expect(ground.gustAccel).toBe(0);
    expect(ground.vx).toBe(0);
    stepMovement(air, inp, H, false);
    expect(Math.abs(air.gustAccel - 2)).toBeLessThanOrEqual(0.05);
    // ohne Eingabe bremst die Luftsteuerung – über 1 s bleibt dennoch ein spürbarer Versatz in Böenrichtung
    for (let i = 1; i < 60; i++) stepMovement(air, inp, H, false);
    expect(air.vx).toBeGreaterThan(0);
    // ohne Böe: exakt wie vorher (kein gustX)
    const a = createMoveState(), b = createMoveState();
    const plain = { dirX: 0.3, dirZ: -0.7, sprint: false, jumpPressed: false, jumpHeld: false };
    for (let i = 0; i < 60; i++) { stepMovement(a, plain, H, false); stepMovement(b, { ...plain, gustX: 0, gustZ: 0 }, H, false); }
    expect([a.vx, a.vy, a.vz]).toEqual([b.vx, b.vy, b.vz]);
  });
});

describe('M7 Versatz von Geschossen und Bomben (A11)', () => {
  it('Geschoss 140 m/s über 75 m in Stufe-2-Böe: 0,85 ± 0,1 m quer; Bombe aus 28 m (bombMul 0,6): 4,2 ± 0,4 m', () => {
    const st = new Storm();
    st.step(H, ctx({ fighting: true }));
    st.force(340, 2); // Schub nach 160° – quer zur Flugrichtung x
    run(st, G.warn + 1, ctx({ fighting: true }));
    expect(st.env).toBe(1);
    // gleiche Integration wie combat.stepShots/stepBombs: v += u·a·h, dann x += v·h
    let x = 0, side = 0, vs = 0;
    const a = st.projectileAccel;
    while (x < 75) { vs += a * H; side += vs * H; x += 140 * H; }
    expect(Math.abs(side - 0.85)).toBeLessThanOrEqual(0.1);
    const B = TUNING.enemies.bomb;
    let y = 28, vy = 0, sb = 0, vb = 0;
    const ab = st.bombAccel;
    while (y > 0) { vy -= B.gravity * H; vb += ab * H; sb += vb * H; y += vy * H; }
    expect(Math.abs(sb - 4.2)).toBeLessThanOrEqual(0.4);
  });

  it('Bomber gleicht eine beim Abwurf wehende Böe zu gustLead aus (Rest 30 % nach Lee)', () => {
    const lead = TUNING.enemies.bomber.gustLead;
    expect(lead).toBe(0.7);
    const B = TUNING.enemies.bomb, a = 3.6;
    const T = Math.sqrt(2 * 28 / B.gravity);
    let y = 28, vy = 0, sb = 0, vb = -lead * 0.5 * a * T;
    while (y > 0) { vy -= B.gravity * H; vb += a * H; sb += vb * H; y += vy * H; }
    const free = 0.5 * a * T * T;
    expect(sb / free).toBeGreaterThan(0.2);
    expect(sb / free).toBeLessThan(0.4);
  });
});

describe('M7 Wind und Windräder im Sturmgürtel (4.1, 4.2)', () => {
  it('Wind: Mittel 0,9, Grenzen 0,6–1,2; im Wolkenmeer unverändert windAt', () => {
    let sum = 0, lo = Infinity, hi = -Infinity;
    const n = 20000;
    for (let i = 0; i < n; i++) { const w = stormWind(i * 0.37); sum += w; lo = Math.min(lo, w); hi = Math.max(hi, w); }
    expect(sum / n).toBeCloseTo(S.windMean, 1);
    expect(lo).toBeGreaterThanOrEqual(S.windMin);
    expect(hi).toBeLessThanOrEqual(S.windMax);
    const sim = new BaseSim();
    sim.beginStep(H); sim.endStep(H);
    expect(sim.wind).toBe(windAt(sim.time));
  });

  it('Windrad-Erzeugung: × millMul in der Böe (gewichtet mit der Hüllkurve), sonst × 1', () => {
    const st = new Storm();
    st.step(H, ctx());
    expect(st.millMul).toBe(1);
    st.force(250, 1);
    run(st, G.warn + 1, ctx());
    expect(st.millMul).toBeCloseTo(S.levels[1].millMul, 9);
  });
});
