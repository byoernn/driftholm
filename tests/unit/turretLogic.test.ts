import { describe, it, expect } from 'vitest';
import { createTurretState, stepTurret, aimTurret, dirFromAngles, turretReach, turretExitPoint } from '../../src/turret/turretLogic';
import { TUNING } from '../../src/config/tuning';
import { DEG } from '../../src/core/math';

const DT = 1 / 60;
const T = TUNING.turret;

describe('turret/turretLogic', () => {
  it('A12: Seitendrehung ≤ 110°/s, auch bei großem Zielsprung', () => {
    const s = createTurretState(0);
    aimTurret(s, -3, 0); // aimYaw = +3 rad
    let maxRate = 0, prev = s.yaw;
    for (let i = 0; i < 240; i++) {
      stepTurret(s, DT, false);
      maxRate = Math.max(maxRate, Math.abs(s.yaw - prev) / DT);
      prev = s.yaw;
    }
    expect(maxRate / DEG).toBeLessThanOrEqual(T.maxYawSpeedDeg + 1e-6);
    expect(maxRate / DEG).toBeGreaterThan(T.maxYawSpeedDeg * 0.95); // wird auch erreicht
    expect(s.yaw).toBeCloseTo(3, 2);
  });

  it('A12: Höhendrehung ≤ 80°/s', () => {
    const s = createTurretState(0);
    s.pitch = s.aimPitch = T.minPitchDeg * DEG;
    aimTurret(s, 0, -10); // ganz nach oben (geklemmt)
    expect(s.aimPitch).toBeCloseTo(T.maxPitchDeg * DEG, 9);
    let maxRate = 0, prev = s.pitch;
    for (let i = 0; i < 240; i++) {
      stepTurret(s, DT, false);
      maxRate = Math.max(maxRate, Math.abs(s.pitch - prev) / DT);
      prev = s.pitch;
    }
    expect(maxRate / DEG).toBeLessThanOrEqual(T.maxPitchSpeedDeg + 1e-6);
    expect(maxRate / DEG).toBeGreaterThan(T.maxPitchSpeedDeg * 0.95);
  });

  it('A12: Pitch-Grenzen werden eingehalten', () => {
    const s = createTurretState(0);
    aimTurret(s, 0, 10);
    expect(s.aimPitch).toBeCloseTo(T.minPitchDeg * DEG, 9);
  });

  it('R3: Turm folgt der Mausrichtung über ±180° (ungewrappt, kein Sprung)', () => {
    const s = createTurretState(170 * DEG);
    aimTurret(s, -20 * DEG, 0); // Maus 20° weiter → aimYaw = 190°
    for (let i = 0; i < 90; i++) stepTurret(s, DT, false);
    expect(s.yaw).toBeGreaterThan(170 * DEG);
    expect(s.yaw).toBeCloseTo(190 * DEG, 2);
  });

  it('R3: Mausriss > 180° → Turm dreht in Mausrichtung, nicht den kürzeren Rückweg', () => {
    const s = createTurretState(0);
    aimTurret(s, -200 * DEG, 0); // +200° in einem Frame
    let minYaw = 0;
    for (let i = 0; i < 300; i++) { stepTurret(s, DT, false); minYaw = Math.min(minYaw, s.yaw); }
    expect(minYaw).toBeGreaterThanOrEqual(0); // nie in Gegenrichtung
    expect(s.yaw).toBeCloseTo(200 * DEG, 2);
  });

  it('R8: Sprungantwort auf 10° Korrektur überschwingt < 3 % (Yaw und Pitch)', () => {
    const step = 10 * DEG;
    const y = createTurretState(0);
    aimTurret(y, -step, 0);
    const p = createTurretState(0);
    aimTurret(p, 0, -step);
    const p0 = p.pitch;
    let maxY = 0, maxP = 0;
    for (let i = 0; i < 300; i++) {
      stepTurret(y, DT, false); stepTurret(p, DT, false);
      maxY = Math.max(maxY, y.yaw); maxP = Math.max(maxP, p.pitch - p0);
    }
    expect(maxY / step - 1).toBeLessThan(0.03);
    expect(maxP / step - 1).toBeLessThan(0.03);
    expect(y.yaw).toBeCloseTo(step, 4);
    // Auslegung: ζ = 1 / (2·√(aimGain·inertia)) ≈ 0,8
    const zeta = 1 / (2 * Math.sqrt(T.aimGain * T.inertia));
    expect(zeta).toBeGreaterThan(0.75);
    expect(zeta).toBeLessThan(0.85);
  });

  it('R8: Pitch bleibt nach der Integration in den Grenzen', () => {
    const s = createTurretState(0);
    s.pitch = s.aimPitch = (T.maxPitchDeg - 1) * DEG;
    s.pitchVel = 10; // künstlich großer Schwung nach oben
    stepTurret(s, DT, false);
    expect(s.pitch).toBeLessThanOrEqual(T.maxPitchDeg * DEG + 1e-12);
    expect(s.pitchVel).toBe(0);
  });

  it('Feuerrate: im Mittel 1/fireInterval Schuss/s, nicht auf 60-Hz-Schritte gerundet', () => {
    const s = createTurretState(0);
    const shotFrames: number[] = [];
    for (let i = 0; i < 60 * 3; i++) { if (stepTurret(s, DT, true)) shotFrames.push(i); s.heat = 0; }
    const n = shotFrames.length - 1;
    const meanInterval = (shotFrames[n] - shotFrames[0]) * DT / n;
    expect(meanInterval).toBeCloseTo(T.fireInterval, 2);
    const gaps = new Set(shotFrames.slice(1).map((f, i) => f - shotFrames[i]));
    for (const g of gaps) expect([Math.floor(T.fireInterval / DT), Math.ceil(T.fireInterval / DT)]).toContain(g);
  });

  it('Feuerrate: nach Pause keine Schuss-Salve (kein angesammelter Vorrat)', () => {
    const s = createTurretState(0);
    for (let i = 0; i < 120; i++) stepTurret(s, DT, false);
    let shots = 0;
    for (let i = 0; i < 6; i++) if (stepTurret(s, DT, true)) shots++;
    expect(shots).toBe(1);
  });

  it('A13: Überhitzung nach 4,0 s ± 0,5 s Dauerfeuer', () => {
    const s = createTurretState(0);
    let frames = 0;
    while (!s.overheated && frames < 60 * 30) { stepTurret(s, DT, true); frames++; }
    expect(s.overheated).toBe(true);
    // erster Schuss in Frame 1 (t = 0) → Dauer bis Überhitzung = (frames - 1) · dt
    const secs = (frames - 1) * DT;
    // eslint-disable-next-line no-console
    console.log(`[A13] Zeit bis Überhitzung bei Dauerfeuer: ${secs.toFixed(2)} s`);
    expect(Math.abs(secs - 4.0)).toBeLessThanOrEqual(0.5);
  });

  it('A13: Nach Überhitzung kein Schuss über 35 % Hitze; feuerbereit spätestens 1,5 s nach Loslassen', () => {
    for (const keepHolding of [false, true]) {
      const s = createTurretState(0);
      while (!s.overheated) stepTurret(s, DT, true);
      let frames = 0, fired = false;
      while (frames < 60 * 5) {
        const heatBefore = s.heat;
        frames++;
        if (stepTurret(s, DT, keepHolding)) {
          fired = true;
          // Hitze vor dem Schuss (nach Abkühlung in diesem Schritt) ≤ Grenze
          expect(heatBefore - T.coolPerSec * DT).toBeLessThanOrEqual(T.overheatRecover + 1e-9);
          break;
        }
        if (!keepHolding && !s.overheated) break; // feuerbereit
      }
      if (keepHolding) expect(fired).toBe(true);
      expect(frames * DT).toBeLessThanOrEqual(1.5);
    }
  });

  it('Hitze kühlt erst nach coolDelay ohne Schuss ab', () => {
    const s = createTurretState(0);
    stepTurret(s, DT, true);
    const h0 = s.heat;
    const delayFrames = Math.floor(T.coolDelay / DT) - 1;
    for (let i = 0; i < delayFrames; i++) stepTurret(s, DT, false);
    expect(s.heat).toBe(h0);
    for (let i = 0; i < 30; i++) stepTurret(s, DT, false);
    expect(s.heat).toBeLessThan(h0);
    const s2 = createTurretState(0);
    s2.heat = 0.8; // nie gefeuert → kühlt sofort
    for (let i = 0; i < 60; i++) stepTurret(s2, DT, false);
    expect(s2.heat).toBeCloseTo(0.8 - T.coolPerSec, 5);
  });

  it('R10: Reichweite – horizontal vom Sockelrand und Höhendifferenz begrenzt', () => {
    const r = T.baseRadius + T.interactRange;
    expect(turretReach(r - 0.01, 0, 0, 0, 0, 0)).toBeGreaterThanOrEqual(0);
    expect(turretReach(r + 0.01, 0, 0, 0, 0, 0)).toBe(-1);
    expect(turretReach(2, T.interactMaxHeight - 0.01, 0, 0, 0, 0)).toBeGreaterThanOrEqual(0);
    expect(turretReach(2, T.interactMaxHeight + 0.01, 0, 0, 0, 0)).toBe(-1);
    expect(turretReach(2, -T.interactMaxHeight - 0.01, 0, 0, 0, 0)).toBe(-1);
    expect(turretReach(0.5, 0, 0, 0, 0, 0)).toBe(0);
  });

  it('R9: Ausstiegspunkt liegt hinter dem Turm auf Geländehöhe + Kapsel + Abstand', () => {
    const P = TUNING.player;
    const heightAt = (x: number, z: number) => 3 + 0.1 * x - 0.2 * z;
    const e = turretExitPoint(10, -5, 0, heightAt); // yaw 0 = Blick nach -Z → hinten = +Z
    expect(e.x).toBeCloseTo(10, 9);
    expect(e.z).toBeCloseTo(-5 + T.exitDistance, 9);
    expect(e.y).toBeCloseTo(heightAt(e.x, e.z) + P.halfHeight + P.radius + T.exitClearance, 9);
  });

  it('dirFromAngles: Einheitsvektor, yaw 0 = -Z', () => {
    expect(dirFromAngles(0, 0)).toEqual([-0, 0, -1]);
    const [x, y, z] = dirFromAngles(0.7, 0.3);
    expect(Math.hypot(x, y, z)).toBeCloseTo(1, 12);
  });
});
