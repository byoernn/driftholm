import type * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import { DEG } from '../core/math';
import type { BaseSim } from '../systems/base';
import { leadPoint, type CombatSim } from '../systems/combat';
import type { Enemy } from '../systems/enemies';
import { buildingStats, type Variant } from '../systems/types';
import type { Turret } from './turret';
import { aimError, anglesFromDir, approachTime, autoTarget, autoTrack, rotateTurret, spreadDir } from './turretLogic';

/**
 * Automatikbetrieb eines unbemannten Turms im festen Schritt (Simulationszeit, M3 5.1) – gemeinsam für das Spiel (main.ts)
 * und das Balance-Harness (tests/sim/harness.ts), damit beide garantiert dieselbe Logik messen.
 */
export interface AutoTurretRun {
  target: number; timer: number; firing: boolean; shotsFired: number;
  /** Vorwarnung: geschätzte Zeit (s), bis ein Gegner in Reichweite ist (0 = Ziel vorhanden, Infinity = keiner) */
  arrive: number;
}

/** Laufzustand je Sockel; Zielwahl-Takt je Turm versetzt, damit nicht alle im selben Schritt wählen. */
export const newAutoRuns = (n: number): AutoTurretRun[] =>
  Array.from({ length: n }, (_, i) => ({ target: -1, timer: (i / n) * TUNING.combat.autoTurret.retarget, firing: false, shotsFired: 0, arrive: Infinity }));

export interface AutoTurretCtx {
  combat: CombatSim;
  sim: BaseSim;
  /** Sichtlinie vom Drehpunkt (ctx.pivot, vor dem Aufruf gesetzt) zum Punkt */
  los: (x: number, y: number, z: number) => boolean;
  /** Zufall [0, 1) für die Streuung */
  rnd: () => number;
  /** Arbeitsvektor: Drehpunkt des Turms (wird hier gesetzt, los liest ihn) */
  pivot: THREE.Vector3;
}

/** Ergebnis eines Schritts (wiederverwendet, keine Allokation): Schuss abgegeben, Ziel zum Schusszeitpunkt, Mündung. */
export interface AutoTurretShot { fired: boolean; target: Enemy | null; x: number; y: number; z: number; starved: boolean }
export const newAutoShot = (): AutoTurretShot => ({ fired: false, target: null, x: 0, y: 0, z: 0, starved: false });

const lead = { x: 0, y: 0, z: 0, t: 0 };
const dir = { x: 0, y: 0, z: 0 };

/** Ein Schritt: Zielwahl (Takt retarget), Vorhalt mit Fallausgleich, Vorsteuerung, Feuerfreigabe, Schuss mit Streuung. */
export function stepAutoTurret(run: AutoTurretRun, t: Pick<Turret, 'state' | 'getPivot' | 'step'>, variant: Variant, auto: boolean, h: number, ctx: AutoTurretCtx, out: AutoTurretShot): AutoTurretShot {
  const A = TUNING.combat.autoTurret, T = TUNING.turret, { combat, sim } = ctx;
  out.fired = false; out.target = null; out.starved = false;
  let want = false, starved = false;
  let e = run.target >= 0 ? combat.get(run.target) : null;
  if (!e) run.target = -1;
  if (auto) {
    run.timer -= h;
    if (run.timer <= 0) {
      run.timer += A.retarget;
      const p = t.getPivot(ctx.pivot);
      run.target = autoTarget(p.x, p.y, p.z, combat.enemies, 0, 0, ctx.los);
      e = run.target >= 0 ? combat.get(run.target) : null;
      // Vorwarnung: ohne Ziel schätzen, wann der nächste Gegner in Reichweite kommt (im Zielwahl-Takt)
      run.arrive = e ? 0 : approachTime(p.x, p.y, p.z, combat.enemies);
    } else run.arrive = Math.max(0, run.arrive - h);
    // erwarteter Schussbedarf im vollen Takt ab Ankunft (Prognose der Vorwarnung, M3.1 Nachbesserung)
    if (!e && run.arrive < Infinity) sim.expectShots(A.energyPerShot / (TUNING.turret.fireInterval * A.intervalMul), run.arrive);
    if (e) {
      const o = t.getPivot(ctx.pivot);
      leadPoint(o.x, o.y, o.z, e.x, e.y, e.z, e.vx, e.vy, e.vz, T.projectileSpeed, lead);
      // Fallausgleich der Geschosse
      const dx = lead.x - o.x, dy = lead.y - o.y + 0.5 * T.projectileGravity * lead.t * lead.t, dz = lead.z - o.z;
      const ang = anglesFromDir(dx, dy, dz);
      autoTrack(t.state, h, e.id, ang.yaw, ang.pitch);
      // Feuerfreigabe bei Zielfehler; darf der Kreis Abwehr nicht zahlen → Notbetrieb (M3.1 4.3: langsamer, kostenlos, nie stumm)
      want = aimError(t.state, dx, dy, dz) < A.fireErrorDeg * DEG;
      starved = sim.shotStarved(h, TUNING.turret.fireInterval * A.intervalMul, want, A.energyPerShot, true);
    } else autoTrack(t.state, h, -1);
  } else { run.target = -1; run.timer = 0; run.arrive = Infinity; autoTrack(t.state, h, -1); }
  rotateTurret(t.state, h, true);
  run.firing = want;
  const shot = t.step(h, want, { intervalMul: A.intervalMul * (starved ? A.starvedIntervalMul : 1), heatMul: buildingStats('turret', variant).heatMul });
  out.starved = starved;
  if (!shot) return out;
  if (!starved) sim.payShot(A.energyPerShot);
  dir.x = shot.dir.x; dir.y = shot.dir.y; dir.z = shot.dir.z;
  spreadDir(dir, A.spreadDeg, ctx.rnd);
  combat.fireShot(shot.origin.x, shot.origin.y, shot.origin.z, dir.x, dir.y, dir.z, { source: 'auto' });
  run.shotsFired++;
  out.fired = true; out.target = e; out.x = shot.origin.x; out.y = shot.origin.y; out.z = shot.origin.z;
  return out;
}

/** Ergebnis eines bemannten Schritts: Schuss (Mündung, Richtung) oder null, Notbetrieb. */
export interface MannedShot { shot: { origin: THREE.Vector3; dir: THREE.Vector3 } | null; starved: boolean }
const mannedOut: MannedShot = { shot: null, starved: false };

/**
 * Bemannter Turm (M3.1 4.3), gemeinsam für Spiel und Harness: darf der Kreis Abwehr nicht zahlen → Notbetrieb (verlängerter
 * Abstand, kostenlos), will der Spieler feuern, meldet der Turm seinen Bedarf (Einnahme-Teilung, Vorwarnung). Ein bezahlter
 * Schuss wird abgebucht. Das Ergebnis-Objekt wird wiederverwendet.
 */
export function stepMannedTurret(t: Pick<Turret, 'step'>, variant: Variant, h: number, firing: boolean, sim: BaseSim): MannedShot {
  const T = TUNING.turret;
  const starved = sim.shotStarved(h, T.fireInterval, firing);
  const shot = t.step(h, firing, { intervalMul: starved ? TUNING.build.buildings.turret.starvedIntervalMul : 1, heatMul: buildingStats('turret', variant).heatMul });
  if (shot && !starved) sim.payShot();
  mannedOut.shot = shot; mannedOut.starved = starved;
  return mannedOut;
}
