import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { DEG } from '../../src/core/math';
import { BaseSim } from '../../src/systems/base';
import { CombatSim } from '../../src/systems/combat';
import { aimError, anglesFromDir, autoTrack, createTurretState, rotateTurret } from '../../src/turret/turretLogic';
import { runScenario, type Scenario } from '../sim/harness';
import { M1, M5 } from '../sim/m31scenarios';

/**
 * M3 Balance (Spezifikation 9.5): kopfloses Harness mit denselben Logik-Modulen wie das Spiel (Insel-Gelände, Rapier-Sichtlinie,
 * Automatik-Schritt wie main.ts). Prüft die Absicht der Balance mit Abstand zu den Messwerten, nicht einzelne Zahlen.
 */
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
const runAll = (f: (seed: number) => Scenario) => Promise.all(SEEDS.map((s) => runScenario(f(s))));
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

describe('M3 Automatik: Vorsteuerung', () => {
  it('folgt einem Ziel, das den Turm in 18 m mit 16 m/s umkreist, unter der Feuerfreigabe; ohne Vorsteuerung nicht', () => {
    const errs: number[] = [];
    for (const ff of [true, false]) {
      const s = createTurretState(0);
      const h = 1 / 60, r = 18, w = 16 / r;
      let maxErr = 0;
      for (let i = 0; i < 240; i++) {
        const a = w * i * h;
        const dx = Math.cos(a) * r, dy = 6, dz = Math.sin(a) * r;
        const ang = anglesFromDir(dx, dy, dz);
        if (ff) autoTrack(s, h, 7, ang.yaw, ang.pitch);
        else { autoTrack(s, h, -1); s.aimYaw = s.yaw + ((ang.yaw - s.yaw + 3 * Math.PI) % (2 * Math.PI) - Math.PI); s.aimPitch = ang.pitch; }
        rotateTurret(s, h, ff);
        if (i > 120) maxErr = Math.max(maxErr, aimError(s, dx, dy, dz));
      }
      errs.push(maxErr / DEG);
    }
    expect(errs[0]).toBeLessThan(TUNING.combat.autoTurret.fireErrorDeg);
    expect(errs[1]).toBeGreaterThan(TUNING.combat.autoTurret.fireErrorDeg);
  });
  it('Zielwechsel erzeugt keinen Vorsteuerungs-Sprung; ohne Ziel ist die Vorsteuerung aus', () => {
    const s = createTurretState(0);
    autoTrack(s, 1 / 60, 1, 0.1, 0.1);
    autoTrack(s, 1 / 60, 2, 2.0, 0.3);
    expect(s.ffYaw).toBe(0);
    autoTrack(s, 1 / 60, 2, 2.01, 0.3);
    expect(s.ffYaw).toBeCloseTo(0.6, 6);
    autoTrack(s, 1 / 60, -1);
    expect(s.ffYaw).toBe(0);
  });
});

describe('M3 Schwärmer: Ausweichen', () => {
  const flat = () => new CombatSim(new BaseSim(), { groundAt: (x, z) => (Math.hypot(x, z) <= 30 ? 0 : null), heartBase: 0, socketBase: () => 0 });
  it('Anflug webt um den Formationskurs (± weaveDeg)', () => {
    const c = flat();
    for (const s of (c as unknown as { sim: BaseSim }).sim.sockets) { s.state = 'empty'; s.type = null; }
    const id = c.spawn('swarmer', 200, 30, 0, { target: 'heart' });
    let minYaw = Infinity, maxYaw = -Infinity;
    for (let i = 0; i < 4 * 60; i++) {
      c.step(1 / 60);
      const e = c.get(id)!;
      const course = Math.atan2(-e.z, -e.x);
      const d = ((e.yaw - course + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
      if (i > 60) { minYaw = Math.min(minYaw, d); maxYaw = Math.max(maxYaw, d); }
    }
    const S = TUNING.enemies.swarmer;
    expect(maxYaw / DEG).toBeGreaterThan(S.weaveDeg * 0.6);
    expect(minYaw / DEG).toBeLessThan(-S.weaveDeg * 0.6);
    expect(maxYaw / DEG).toBeLessThan(S.weaveDeg + 5);
  });
  it('Geschoss in der Nähe → Ausweichschwenk (Webrichtung umgekehrt), dann Sperre', () => {
    const c = flat();
    const id = c.spawn('swarmer', 100, 30, 0, { target: 'heart' });
    c.step(1 / 60);
    const e = c.get(id)!;
    // Geschoss 3 m über dem Schwärmer vorbei (quer zur Flugrichtung)
    c.fireShot(e.x, e.y + 3, e.z - 20, 0, 0, 1, { source: 'auto', gravity: 0 });
    let reacted = false;
    for (let i = 0; i < 30 && !reacted; i++) {
      const p = e.weavePhase;
      c.step(1 / 60);
      if (e.evadeCooldown > 0) { reacted = true; expect(e.weavePhase).toBeCloseTo(-p + e.weaveRate / 60, 9); }
    }
    expect(reacted).toBe(true);
    expect(e.state).toBe('approach');
    // weiteres Geschoss während der Sperre: keine neue Reaktion
    const cd = e.evadeCooldown;
    c.fireShot(e.x, e.y + 3, e.z - 20, 0, 0, 1, { source: 'auto', gravity: 0 });
    for (let i = 0; i < 12; i++) c.step(1 / 60);
    expect(e.evadeCooldown).toBeCloseTo(cd - 12 / 60, 6);
  });
});

describe('M3 Balance (Harness, Seeds 1–8)', () => {
  it('Welle 1: die zwei Start-Türme schaffen sie allein, Herzstein unversehrt (C21)', async () => {
    const r = await runAll((seed) => ({ wave: 1, seed }));
    for (const q of r) { expect(q.phase).toBe('calm'); expect(q.heartDmg).toBe(0); expect(q.turretsLost).toBe(0); }
  });
  it('ein einzelner Turm verteidigt sich in Welle 1 selbst (Vorsteuerung)', async () => {
    const r = await runAll((seed) => ({ wave: 1, seed, remove: [1] }));
    for (const q of r) expect(q.heartDmg).toBe(0);
  });
  it('Welle 5 passiv: schwer beschädigt; Kuppel ≤ 45 %; 4 Türme bzw. bemannter Turm deutlich besser', async () => {
    const p2 = await runAll((seed) => ({ wave: 5, seed }));
    const p2k = await runAll((seed) => ({ wave: 5, seed, infiniteEnergy: true, builds: [{ socket: 3, type: 'pylon', variant: 'crystal' }] }));
    const p4 = await runAll((seed) => ({ wave: 5, seed, builds: [{ socket: 2, type: 'turret', variant: 'crystal' }, { socket: 5, type: 'turret', variant: 'crystal' }] }));
    const m2 = await runAll((seed) => ({ wave: 5, seed, manned: 0 }));
    p2.forEach((q, i) => {
      expect(q.heartDmg).toBeGreaterThanOrEqual(250);
      expect(p2k[i].heartDmg).toBeLessThanOrEqual(0.45 * q.heartDmg + 1);
    });
    const d = mean(p2.map((q) => q.heartDmg));
    expect(d).toBeGreaterThanOrEqual(320);
    expect(d).toBeLessThanOrEqual(640);
    expect(mean(p4.map((q) => q.heartDmg))).toBeLessThanOrEqual(0.25 * d);
    expect(mean(m2.map((q) => q.heartDmg))).toBeLessThanOrEqual(0.7 * d);
  });
  it('Wellen 3 und 4 passiv: Herzstein nimmt Schaden, aber kein Verlust', async () => {
    for (const wave of [3, 4]) {
      const r = await runAll((seed) => ({ wave, seed }));
      for (const q of r) { expect(q.heartDmg).toBeGreaterThan(0); expect(q.phase).toBe('calm'); }
    }
  });
  it('Harness respektiert den Automatik-Schalter: Turm 1 aus → feuert nicht, Turm 0 allein verteidigt', async () => {
    const off = await runScenario({ wave: 1, seed: 1, autoOff: [1] });
    const both = await runScenario({ wave: 1, seed: 1 });
    const none = await runScenario({ wave: 1, seed: 1, autoOff: [0, 1], maxTime: 20 });
    expect(none.shots.auto).toBe(0);
    expect(off.shots.auto).toBeGreaterThan(0);
    expect(off.shots.auto).not.toBe(both.shots.auto);
  });
  it('Automatik trifft Schwärmer nicht zuverlässig (25–60 %)', async () => {
    const r = await runAll((seed) => ({ wave: 5, seed }));
    const hits = r.reduce((a, q) => a + q.hits.auto.swarmer, 0), shots = r.reduce((a, q) => a + q.shotsAt.auto.swarmer, 0);
    expect(hits / shots).toBeGreaterThan(0.25);
    expect(hits / shots).toBeLessThan(0.6);
  });
});

describe('M3.1 Energie-Vorrang: Regression (Spezifikation M3-1 6.3)', () => {
  it('M2: Abwehr vor = altes Verhalten – passive Einzelwellen bitgleich zu M3 9.5 (Herzschaden je Seed)', async () => {
    const want: Record<number, number[]> = {
      3: [292, 292, 242, 292, 292, 292, 292, 292],
      4: [292, 292, 292, 292, 292, 292, 292, 292],
      5: [434, 434, 434, 434, 434, 434, 434, 434],
    };
    for (const wave of [3, 4, 5]) expect((await runAll((seed) => ({ wave, seed }))).map((q) => q.heartDmg)).toEqual(want[wave]);
    expect((await runAll((seed) => ({ wave: 5, seed, manned: 0 }))).map((q) => q.heartDmg)).toEqual([44, 289, 189, 145, 189, 145, 145, 144]);
  });
  it('M1: passive Kampagne W1–5 (Ruhe, Auto-Wartung, keine Herz-Reparatur) – W1–4 überstanden, verloren in Welle 5', async () => {
    const r = await runAll(M1);
    for (const q of r) expect(q.lostWave).toBe(5);
  });
  it('M5: aktive Kampagne (Turm 0 bemannt, 1 Kuppel, Herz in jeder Ruhe repariert, Schild bei Bomber ≤ 60 m) – gewonnen, Herz ≥ 40 %', async () => {
    const r = await runAll(M5);
    for (const q of r) { expect(q.phase).toBe('won'); expect(q.heartEnd).toBeGreaterThanOrEqual(0.4 * TUNING.heart.hp); }
  });
});
