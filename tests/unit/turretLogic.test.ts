import { describe, it, expect } from 'vitest';
import { createTurretState, stepTurret, aimTurret, dirFromAngles } from '../../src/turret/turretLogic';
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

  it('A12: Drehung nimmt den kürzesten Weg über ±180°', () => {
    const s = createTurretState(170 * DEG);
    s.aimYaw = -170 * DEG;
    for (let i = 0; i < 60; i++) stepTurret(s, DT, false);
    // kürzester Weg: +20°, also yaw wächst über 180° hinaus
    expect(Math.cos(s.yaw - (-170 * DEG))).toBeCloseTo(1, 3);
    expect(s.yaw).toBeGreaterThan(170 * DEG);
  });

  it('Feuerrate: ein Schuss alle ceil(fireInterval/dt) Schritte', () => {
    const s = createTurretState(0);
    const shotFrames: number[] = [];
    for (let i = 0; i < 60; i++) if (stepTurret(s, DT, true)) shotFrames.push(i);
    const gaps = shotFrames.slice(1).map((f, i) => f - shotFrames[i]);
    expect(new Set(gaps).size).toBe(1);
    expect(gaps[0]).toBe(Math.ceil(T.fireInterval / DT - 1e-9));
  });

  it('A13: Dauerfeuer → Überhitzung; danach erst unter 35 % Hitze wieder feuerbereit', () => {
    const s = createTurretState(0);
    let frames = 0;
    while (!s.overheated && frames < 60 * 300) { stepTurret(s, DT, true); frames++; }
    expect(s.overheated).toBe(true);
    const secsToOverheat = frames * DT;
    // eslint-disable-next-line no-console
    console.log(`[A13] Zeit bis Überhitzung bei Dauerfeuer: ${secsToOverheat.toFixed(2)} s`);
    // weiter Feuer halten: kein Schuss solange heat > overheatRecover
    let firedWhileHot = false, resumeHeat = -1;
    for (let i = 0; i < 60 * 10; i++) {
      const heatBefore = s.heat;
      const fired = stepTurret(s, DT, true);
      if (fired) { resumeHeat = Math.max(0, heatBefore - T.coolPerSec * DT); break; }
      if (s.heat > T.overheatRecover) firedWhileHot ||= fired;
    }
    expect(firedWhileHot).toBe(false);
    expect(resumeHeat).toBeGreaterThanOrEqual(0);
    expect(resumeHeat).toBeLessThanOrEqual(T.overheatRecover + 1e-9);
  });

  it('Hitze kühlt ab, ohne zu feuern', () => {
    const s = createTurretState(0);
    s.heat = 0.8;
    for (let i = 0; i < 60; i++) stepTurret(s, DT, false);
    expect(s.heat).toBeCloseTo(0.8 - T.coolPerSec, 5);
  });

  it('dirFromAngles: Einheitsvektor, yaw 0 = -Z', () => {
    expect(dirFromAngles(0, 0)).toEqual([-0, 0, -1]);
    const [x, y, z] = dirFromAngles(0.7, 0.3);
    expect(Math.hypot(x, y, z)).toBeCloseTo(1, 12);
  });
});
