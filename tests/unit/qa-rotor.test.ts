/**
 * QA (B36): Rotor-Drehzahl des Windrads = rotorSpeed · wind (rad/s Simulationszeit) – über die echte BaseView
 * (Three.js-Szenengraph ohne Renderer, Rapier-Welt in Node). Die Debug-API liefert den Rotorwinkel nicht.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import RAPIER from '@dimforge/rapier3d-compat';
import { TUNING } from '../../src/config/tuning';
import { BaseSim } from '../../src/systems/base';
import { BaseView } from '../../src/world/baseView';

const H = TUNING.physics.fixedStep;

describe('QA B36: Windrad-Rotor', () => {
  let view: BaseView, sim: BaseSim;
  beforeAll(async () => {
    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    view = new BaseView(new THREE.Scene(), RAPIER, world, () => 0);
    sim = new BaseSim();
    expect(sim.build(2, 'windmill', 'crystal', { instant: true, free: true, player: { x: 0, z: 0 } })).toBe(true);
    // ersten Abgleich: Gebäude anlegen, alle Baustufen zeigen
    for (let i = 0; i < 120; i++) { sim.step(H); view.sync(sim, H, H, new THREE.Vector3(0, 0, 0), -1); }
  });

  for (const [w, scale] of [[1, 1], [0.4, 1], [0.7, 0.3], [0.7, 3]] as const) {
    it(`Wind ${w}, Zeitfaktor ${scale}: Rotor ${2.4 * w} rad/s Simulationszeit ± 5 %`, () => {
      sim.windOverride = w;
      const rotor = (view.sockets[2] as unknown as { building: { rotor: THREE.Group } }).building.rotor;
      expect(rotor).toBeTruthy();
      const a0 = rotor.rotation.z;
      const realDt = 1 / 60;
      const simDt = realDt * scale;
      const frames = 120;
      for (let i = 0; i < frames; i++) { sim.step(simDt); view.sync(sim, simDt, realDt, new THREE.Vector3(0, 0, 0), -1); }
      const rate = (rotor.rotation.z - a0) / (frames * simDt);
      console.log(`[MESS] B36 Rotor bei Wind ${w}, Faktor ${scale}: ${rate.toFixed(4)} rad/s (Soll ${(TUNING.build.buildings.windmill.rotorSpeed * w).toFixed(2)})`);
      expect(Math.abs(rate - 2.4 * w) / (2.4 * w)).toBeLessThanOrEqual(0.05);
    });
  }
});
