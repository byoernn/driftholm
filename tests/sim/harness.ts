/**
 * Kopfloses Balance-Harness (M3): gleiche Logik-Module wie das Spiel (BaseSim, CombatSim, Mission, Turm-Logik, Insel-Gelände,
 * Rapier-Sichtlinie), Automatik-Turm-Schritt wie main.ts (stepAutoTurret). Kein Rendering.
 */
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three/webgpu';
import { TUNING } from '../../src/config/tuning';
import { DEG, Rng } from '../../src/core/math';
import { BaseSim } from '../../src/systems/base';
import { CombatSim, leadPoint } from '../../src/systems/combat';
import { Mission } from '../../src/systems/mission';
import { neighborPlacement } from '../../src/systems/geometry';
import { buildingStats, type BuildingType, type Variant } from '../../src/systems/types';
import { createIsland } from '../../src/world/island';
import { Turret } from '../../src/turret/turret';
import * as TL from '../../src/turret/turretLogic';
import { aimError, anglesFromDir, autoTarget, rotateTurret, spreadDir, type TurretState } from '../../src/turret/turretLogic';

// Vergleichsläufe gegen ältere Stände ohne Vorsteuerung: dann wie damals nur setAimAngles
const autoTrack = (s: TurretState, h: number, id: number, yaw = 0, pitch = 0) => {
  const f = (TL as Record<string, unknown>).autoTrack as ((s: TurretState, h: number, id: number, yaw?: number, pitch?: number) => void) | undefined;
  if (f) f(s, h, id, yaw, pitch); else if (id >= 0) TL.setAimAngles(s, yaw, pitch);
};

let rapierReady: Promise<void> | null = null;
export const initRapier = () => (rapierReady ??= RAPIER.init());

export interface Scenario {
  wave: number;
  seed: number;
  /** zusätzliche Bauten (sofort, gratis) */
  builds?: { socket: number; type: BuildingType; variant: Variant }[];
  /** Energie vor dem Start */
  energy?: number;
  /** Energie dauerhaft auffüllen */
  infiniteEnergy?: boolean;
  /** bemannter Turm (Sockel-ID) mit Bot-Zielen */
  manned?: number;
  /** Bot-Zielfehler (Grad, langsam wandernd) */
  mannedNoiseDeg?: number;
  maxTime?: number;
  /** Sockel vor dem Start leeren (Abriss) */
  remove?: number[];
  trace?: string[];
}

export interface Result {
  phase: string; heartDmg: number; time: number; kills: number; escaped: number;
  shots: { auto: number; manned: number };
  /** Schüsse je Zieltyp zum Schusszeitpunkt */
  shotsAt: { auto: { swarmer: number; bomber: number }; manned: { swarmer: number; bomber: number } };
  hits: { auto: { swarmer: number; bomber: number }; manned: { swarmer: number; bomber: number } };
  bySt: { approach: { shots: number; hits: number }; circle: { shots: number; hits: number } };
  turretsLost: number; buildingDmg: number; energyEnd: number; minEnergy: number;
}

let island: ReturnType<typeof createIsland> | null = null;
let nb: ReturnType<typeof createIsland> | null = null;

export async function runScenario(sc: Scenario): Promise<Result> {
  await initRapier();
  island ??= createIsland(3, 30, { plateau: 1.6, depth: 34 });
  const NI = TUNING.neighborIsland;
  nb ??= createIsland(NI.seed, NI.radius, { plateau: NI.plateau, depth: NI.depth });
  const place = neighborPlacement(island.edge, nb.edge, NI.angleDeg, NI.edgeGap);
  const nbPos = { x: place.x, y: NI.yOffset, z: place.z };
  const nbHeightAt = (x: number, z: number) => nb!.heightAt(x - nbPos.x, z - nbPos.z) + nbPos.y;
  const world = new RAPIER.World({ x: 0, y: TUNING.physics.gravity, z: 0 });
  const islandCollider = world.createCollider(RAPIER.ColliderDesc.trimesh(island.colliderVertices, island.colliderIndices));
  const heartBase = island.heightAt(0, 0);
  const sim = new BaseSim();
  sim.groundAt = island.heightAt;
  const insideEdge = (x: number, z: number, edge: (a: number) => number) => Math.hypot(x, z) <= edge(Math.atan2(z, x));
  const bottoms = TUNING.build.sockets.map((s) => new THREE.Vector3(s.x, island!.heightAt(s.x, s.z) - 0.15, s.z));
  const combat = new CombatSim(sim, {
    groundAt: (x, z) => insideEdge(x, z, island!.edge) ? island!.heightAt(x, z) : insideEdge(x - nbPos.x, z - nbPos.z, nb!.edge) ? nbHeightAt(x, z) : null,
    heartBase,
    socketBase: (id) => bottoms[id].y,
  });
  const mission = new Mission(sim, combat);
  mission.paused = true;
  for (const id of sc.remove ?? []) sim.demolish(id, { instant: true });
  for (const b of sc.builds ?? []) sim.build(b.socket, b.type, b.variant, { instant: true, free: true });
  if (sc.energy !== undefined) sim.setEnergy(sc.energy);

  const turrets = new Map<number, Turret>();
  const getTurret = (id: number) => {
    let t = turrets.get(id);
    if (!t) { t = new Turret(bottoms[id], Math.atan2(-bottoms[id].x, -bottoms[id].z), sim.sockets[id].variant === 'glut'); t.group.updateMatrixWorld(true); turrets.set(id, t); }
    return t;
  };
  const C = TUNING.combat;
  const runs = sim.sockets.map((_, i) => ({ target: -1, timer: (i / sim.sockets.length) * C.autoTurret.retarget }));
  const spreadRng = new Rng(sc.seed + 101);
  const spreadRnd = () => spreadRng.next();
  combat.rng.seed(sc.seed);
  const botRng = new Rng(sc.seed + 977);
  let botErrYaw = 0, botErrPitch = 0, botErrTimer = 0;
  const pivot = new THREE.Vector3();
  const losRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
  const losFrom = (x: number, y: number, z: number) => {
    const o = pivot;
    const dx = x - o.x, dy = y - o.y, dz = z - o.z, d = Math.hypot(dx, dy, dz);
    if (d < 1e-3) return true;
    losRay.origin.x = o.x; losRay.origin.y = o.y; losRay.origin.z = o.z;
    losRay.dir.x = dx / d; losRay.dir.y = dy / d; losRay.dir.z = dz / d;
    return islandCollider.castRay(losRay, d, true) < 0;
  };
  const lead = { x: 0, y: 0, z: 0, t: 0 };
  const shotDir = { x: 0, y: 0, z: 0 };
  const res: Result = {
    phase: '', heartDmg: 0, time: 0, kills: 0, escaped: 0, shots: { auto: 0, manned: 0 }, shotsAt: { auto: { swarmer: 0, bomber: 0 }, manned: { swarmer: 0, bomber: 0 } },
    hits: { auto: { swarmer: 0, bomber: 0 }, manned: { swarmer: 0, bomber: 0 } }, bySt: { approach: { shots: 0, hits: 0 }, circle: { shots: 0, hits: 0 } }, turretsLost: 0, buildingDmg: 0, energyEnd: 0, minEnergy: Infinity,
  };

  const stepTurret = (id: number, h: number) => {
    const A = C.autoTurret, T = TUNING.turret;
    const t = getTurret(id);
    const run = runs[id];
    const manned = sc.manned === id;
    let want = false;
    let e = run.target >= 0 ? combat.get(run.target) : null;
    if (!e) run.target = -1;
    run.timer -= h;
    if (run.timer <= 0) {
      run.timer += A.retarget;
      t.getPivot(pivot);
      run.target = autoTarget(pivot.x, pivot.y, pivot.z, combat.enemies, 0, 0, losFrom);
      e = run.target >= 0 ? combat.get(run.target) : null;
    }
    if (manned) {
      // Bot-Spieler: Zielfehler wandert langsam (menschliches Nachführen)
      botErrTimer -= h;
      if (botErrTimer <= 0) { botErrTimer = 0.4; const n = (sc.mannedNoiseDeg ?? 1.0) * DEG; botErrYaw = botRng.range(-n, n); botErrPitch = botRng.range(-n, n) * 0.6; }
    }
    if (e) {
      const o = t.getPivot(pivot);
      leadPoint(o.x, o.y, o.z, e.x, e.y, e.z, e.vx, e.vy, e.vz, T.projectileSpeed, lead);
      const dx = lead.x - o.x, dy = lead.y - o.y + 0.5 * T.projectileGravity * lead.t * lead.t, dz = lead.z - o.z;
      const ang = anglesFromDir(dx, dy, dz);
      // Bot: führt wie ein Mensch mit (Vorsteuerung), aber mit wanderndem Zielfehler
      if (manned) autoTrack(t.state, h, e.id, ang.yaw + botErrYaw, ang.pitch + botErrPitch);
      else autoTrack(t.state, h, e.id, ang.yaw, ang.pitch);
      want = aimError(t.state, dx, dy, dz) < (manned ? 3 : A.fireErrorDeg) * DEG && (manned || sim.canPayShot());
    }
    else autoTrack(t.state, h, -1);
    rotateTurret(t.state, h, true);
    const starved = !sim.canPayShot();
    const shot = t.step(h, want, manned
      ? { intervalMul: starved ? TUNING.build.buildings.turret.starvedIntervalMul : 1, heatMul: buildingStats('turret', sim.sockets[id].variant!).heatMul }
      : { intervalMul: A.intervalMul, heatMul: buildingStats('turret', sim.sockets[id].variant!).heatMul });
    if (shot) {
      if (e) res.shotsAt[manned ? 'manned' : 'auto'][e.type]++;
      if (e && !manned && e.type === 'swarmer') { const k = e.state === 'approach' ? 'approach' : 'circle'; res.bySt[k].shots++; }
      if (!manned || !starved) sim.payShot();
      shotDir.x = shot.dir.x; shotDir.y = shot.dir.y; shotDir.z = shot.dir.z;
      if (manned) {
        combat.aimAssist(shot.origin.x, shot.origin.y, shot.origin.z, shotDir, T.aimAssistDeg);
        combat.fireShot(shot.origin.x, shot.origin.y, shot.origin.z, shotDir.x, shotDir.y, shotDir.z, { source: 'manned' });
        res.shots.manned++;
      } else {
        spreadDir(shotDir, A.spreadDeg, spreadRnd);
        combat.fireShot(shot.origin.x, shot.origin.y, shot.origin.z, shotDir.x, shotDir.y, shotDir.z, { source: 'auto' });
        res.shots.auto++;
      }
    }
  };

  // wie der E2E-Ablauf: 1 s vorlaufen, dann Welle ohne Vorwarnung
  const h = TUNING.physics.fixedStep;
  let simT = 0;
  const step = () => {
    simT += h;
    sim.beginStep(h);
    for (const s of sim.sockets) {
      if (s.state !== 'ready' || s.type !== 'turret') { turrets.delete(s.id); continue; }
      stepTurret(s.id, h);
    }
    combat.step(h);
    mission.step(h);
    sim.endStep(h);
    sim.events.length = 0;
    for (const ev of combat.events) {
      if (sc.trace && (ev.kind === 'bombDropped' || (ev.kind === 'kill' && ev.type === 'bomber') || (ev.kind === 'damage' && ev.target.kind !== 'socket') )) sc.trace.push(`${(simT).toFixed(1)} ${ev.kind} ${'x' in ev ? `${ev.x.toFixed(0)},${ev.z.toFixed(0)}` : ''} ${ev.kind === 'damage' ? ev.amount.toFixed(0) : ''}`);
      if (ev.kind === 'kill') mission.countKill();
      else if (ev.kind === 'escaped') mission.countEscaped();
      else if (ev.kind === 'enemyHit' && (ev.source === 'auto' || ev.source === 'manned')) {
        res.hits[ev.source][ev.type]++;
        const en = combat.enemies.find((q) => q.id === ev.id);
        if (ev.source === 'auto' && ev.type === 'swarmer' && en) res.bySt[en.state === 'approach' ? 'approach' : 'circle'].hits++;
      }
      else if (ev.kind === 'damage' && ev.target.kind === 'socket') res.buildingDmg += ev.amount;
    }
    combat.events = [];
    mission.events = [];
    if (sc.infiniteEnergy) sim.setEnergy(sim.capacity);
    res.minEnergy = Math.min(res.minEnergy, sim.stored);
  };
  for (let i = 0; i < 60; i++) step();
  const towers0 = sim.sockets.filter((s) => s.state === 'ready' && s.type === 'turret').length;
  const hp0 = sim.heartHp;
  mission.startWave(sc.wave, { skipWarning: true });
  let t = 0;
  const maxT = sc.maxTime ?? 200;
  while (mission.phase === 'attack' && t < maxT) { step(); t += h; }
  res.phase = mission.phase;
  res.heartDmg = Math.round(hp0 - sim.heartHp);
  res.time = Math.round(t);
  res.kills = sim.mission.stats.kills;
  res.escaped = sim.mission.stats.escaped;
  res.turretsLost = towers0 - sim.sockets.filter((s) => s.state === 'ready' && s.type === 'turret').length;
  res.buildingDmg = Math.round(res.buildingDmg);
  res.energyEnd = Math.round(sim.stored);
  res.minEnergy = Math.round(res.minEnergy);
  world.free();
  return res;
}
