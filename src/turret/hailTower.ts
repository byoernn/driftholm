import { TUNING } from '../config/tuning';
import type { BaseSim, SocketSim } from '../systems/base';
import { leadPoint, type Bomb, type CombatSim } from '../systems/combat';
import type { Enemy } from '../systems/enemies';

/**
 * M4 5: Hagelturm – Splittersalven mit Zeitzünder gegen Schwärmer-Gruppen und fallende Bomben. Nur Automatik.
 * Gemeinsam für das Spiel (main.ts) und das Balance-Harness (tests/sim/harness.ts): Zielwahl im 4-Hz-Takt, Richtzeit,
 * Vorhalt (eine Iteration), Energie aus dem Kreis Abwehr (Notbetrieb: doppelter Abstand, kostenlos), Vorwarnungs-Prognose.
 * Simulationszeit, fester Schritt, keine Allokation je Schritt.
 */
export type HailTargetKind = 'bomb' | 'group' | 'swarmer' | 'bomber' | null;

export interface HailRun {
  /** Nachladen (s) bis zur nächsten Salve */
  reload: number;
  /** verbleibende Richtzeit (s); < 0 = nicht am Richten */
  aim: number;
  /** Zielwahl-Takt (s) */
  timer: number;
  kind: HailTargetKind;
  /** Ziel: Gegner-ID bzw. Bomben-Serial */
  targetId: number;
  /** Bombenwache: Bomber nahe am Herzstein → keine Salven auf Schwärmer */
  watch: boolean;
  /** Richtung der Rohre (nur Darstellung): Zielpunkt */
  aimX: number; aimY: number; aimZ: number;
  bursts: number;
  bombsDowned: number;
  starved: boolean;
  /** Vorwarnung: geschätzte Zeit bis ein Gegner in Reichweite ist */
  arrive: number;
}

export const newHailRuns = (n: number): HailRun[] =>
  Array.from({ length: n }, (_, i) => ({
    reload: 0, aim: -1, timer: (i / n) / TUNING.combat.hail.retargetHz, kind: null, targetId: -1, watch: false,
    aimX: 0, aimY: 0, aimZ: 0, bursts: 0, bombsDowned: 0, starved: false, arrive: Infinity,
  }));

/** Abstand Salve → Salve (s) je Variante (ohne Notbetrieb). */
export function hailReload(s: Pick<SocketSim, 'variant'>): number {
  const H = TUNING.combat.hail;
  return s.variant === 'glut' ? H.glutReload : H.reload;
}

/** Drehpunkt (Mündung) eines Hagelturms. */
export function hailPivot(combat: CombatSim, id: number, out: { x: number; y: number; z: number }) {
  const s = combat.sim.sockets[id];
  out.x = s.x; out.z = s.z;
  out.y = combat.world.socketBase(id) + TUNING.build.socketHeight + TUNING.combat.hail.muzzleHeight;
  return out;
}

const piv = { x: 0, y: 0, z: 0 };
const lp = { x: 0, y: 0, z: 0, t: 0 };
const bp = { x: 0, y: 0, z: 0, t: 0 };
const geo = { x: 0, y: 0, z: 0, r: 0, h: 0 };

/** Position einer Bombe nach t s (ballistisch). */
function bombAt(b: Bomb, t: number, out: { x: number; y: number; z: number }) {
  const g = TUNING.enemies.bomb.gravity;
  out.x = b.x + b.vx * t; out.y = b.y + b.vy * t - 0.5 * g * t * t; out.z = b.z + b.vz * t;
}

/** Zeit bis die Bombe die Höhe y0 erreicht (s). */
function bombFallTime(b: Bomb, y0: number): number {
  const g = TUNING.enemies.bomb.gravity;
  const dy = b.y - y0;
  if (dy <= 0) return 0;
  return (b.vy + Math.sqrt(b.vy * b.vy + 2 * g * dy)) / g;
}

/** Bedroht die Bombe Herzstein oder ein Gebäude (vorhergesagter Aufschlag ≤ bombThreatRadius)? */
export function bombThreat(combat: CombatSim, b: Bomb): boolean {
  const H = TUNING.combat.hail;
  const t = bombFallTime(b, combat.world.heartBase);
  const ix = b.x + b.vx * t, iz = b.z + b.vz * t;
  if (combat.targetGeo('heart', geo) && Math.hypot(ix - geo.x, iz - geo.z) - geo.r <= H.bombThreatRadius) return true;
  for (const s of combat.sim.sockets) {
    if (!combat.targetGeo(s.id, geo)) continue;
    if (Math.hypot(ix - geo.x, iz - geo.z) - geo.r <= H.bombThreatRadius) return true;
  }
  return false;
}

/**
 * Abfangpunkt einer Bombe (eine Vorhalt-Iteration): Flugzeit des Geschosses zur aktuellen Lage, Bombe dorthin vorrücken, noch
 * einmal. false, wenn der Punkt außer Reichweite liegt oder die Bombe vorher aufschlägt.
 */
function interceptBomb(combat: CombatSim, b: Bomb, delay: number, out: { x: number; y: number; z: number; t: number }): boolean {
  const H = TUNING.combat.hail;
  const v = H.shellSpeed;
  bombAt(b, delay, out);
  let t = Math.hypot(out.x - piv.x, out.y - piv.y, out.z - piv.z) / v;
  bombAt(b, delay + t, out);
  t = Math.hypot(out.x - piv.x, out.y - piv.y, out.z - piv.z) / v;
  bombAt(b, delay + t, out);
  out.t = t;
  const land = bombFallTime(b, combat.world.heartBase);
  if (delay + t >= land) return false;
  const d = Math.hypot(out.x - piv.x, out.y - piv.y, out.z - piv.z);
  return d >= H.rangeMin && d <= H.rangeMax;
}

/** Abfangpunkt eines Gegners (geradlinig, eine Iteration über leadPoint) inkl. Richtzeit-Vorlauf. */
function interceptEnemy(e: Enemy, delay: number, out: { x: number; y: number; z: number; t: number }): boolean {
  const H = TUNING.combat.hail;
  const x = e.x + e.vx * delay, y = e.y + e.vy * delay, z = e.z + e.vz * delay;
  leadPoint(piv.x, piv.y, piv.z, x, y, z, e.vx, e.vy, e.vz, H.shellSpeed, out);
  const d = Math.hypot(out.x - piv.x, out.y - piv.y, out.z - piv.z);
  return d >= H.rangeMin && d <= H.rangeMax;
}

/** Zielwahl M4 5.3 (Bombe → Bombenwache → Gruppe → einzelner Schwärmer → Bomber). Setzt run.kind/targetId/watch. */
function pickTarget(run: HailRun, combat: CombatSim, delay: number) {
  const H = TUNING.combat.hail;
  run.kind = null; run.targetId = -1; run.watch = false;
  // 1. bedrohliche Bombe, die sich abfangen lässt (früheste zuerst)
  let best: Bomb | null = null, bestT = Infinity;
  for (const b of combat.bombs) {
    if (!b.alive || (b.slag && combat.hailIgnoresSlag) || !bombThreat(combat, b)) continue;
    if (!interceptBomb(combat, b, delay, bp)) continue;
    if (bp.t < bestT) { bestT = bp.t; best = b; }
  }
  if (best) { run.kind = 'bomb'; run.targetId = best.serial; return; }
  // 2. Bombenwache (abgedrehte Bomber – Welle vorbei, countedOut – werfen nicht mehr: Review R6)
  for (const e of combat.enemies) {
    if (e.alive && e.type === 'bomber' && !e.countedOut && Math.hypot(e.x, e.z) <= H.bombWatchRange) { run.watch = true; return; }
  }
  // 3. Schwärmer-Gruppe (meiste Nachbarn im Splitterradius; Gleichstand: der nächste)
  let bestE: Enemy | null = null, bestN = 0, bestD = Infinity;
  for (const e of combat.enemies) {
    if (!e.alive || (e.type !== 'swarmer' && e.type !== 'soarer' && e.type !== 'clamp') || e.countedOut) continue;
    if (!interceptEnemy(e, delay, lp)) continue;
    let n = 0;
    for (const o of combat.enemies) {
      if (!o.alive || (o.type !== 'swarmer' && o.type !== 'soarer' && o.type !== 'clamp') || o.countedOut) continue;
      if (Math.hypot(o.x - e.x, o.y - e.y, o.z - e.z) <= H.burstRadius) n++;
    }
    const d = Math.hypot(e.x - piv.x, e.y - piv.y, e.z - piv.z);
    if (n > bestN || (n === bestN && d < bestD)) { bestN = n; bestD = d; bestE = e; }
  }
  if (bestE) { run.kind = bestN >= H.groupMin ? 'group' : 'swarmer'; run.targetId = bestE.id; return; }
  // 4. Bomber nur, wenn sonst nichts in Reichweite ist
  bestD = Infinity;
  for (const e of combat.enemies) {
    if (!e.alive || e.type !== 'bomber' || e.countedOut) continue;
    if (!interceptEnemy(e, delay, lp)) continue;
    const d = Math.hypot(e.x - piv.x, e.y - piv.y, e.z - piv.z);
    if (d < bestD) { bestD = d; bestE = e; }
  }
  if (bestE) { run.kind = 'bomber'; run.targetId = bestE.id; }
}

/** Zielpunkt des aktuellen Ziels (mit Vorhalt) nach out; false, wenn das Ziel weg/außer Reichweite ist. */
function solveAim(run: HailRun, combat: CombatSim, delay: number, out: { x: number; y: number; z: number; t: number }): boolean {
  if (run.kind === 'bomb') {
    for (const b of combat.bombs) if (b.alive && b.serial === run.targetId) return interceptBomb(combat, b, delay, out);
    return false;
  }
  if (run.kind === null) return false;
  const e = combat.get(run.targetId);
  return !!e && interceptEnemy(e, delay, out);
}

/** Geschätzte Zeit, bis ein Gegner in Reichweite ist (Vorwarnung). */
function approach(combat: CombatSim): number {
  const H = TUNING.combat.hail;
  let best = Infinity;
  for (const e of combat.enemies) {
    if (!e.alive || e.countedOut) continue;
    const d = Math.hypot(e.x - piv.x, e.y - piv.y, e.z - piv.z) - H.rangeMax;
    if (d <= 0) return 0;
    const v = Math.hypot(e.vx, e.vy, e.vz);
    if (v > 1e-3) best = Math.min(best, d / v);
  }
  return best;
}

/** Ergebnis eines Schritts (wiederverwendet). */
export interface HailShot { fired: boolean; x: number; y: number; z: number }
export const newHailShot = (): HailShot => ({ fired: false, x: 0, y: 0, z: 0 });

/**
 * Ein Schritt eines Hagelturms (s fertig, Typ hailTower). auto = Schalter „Automatik“ – aus = stumm.
 * Zielwahl im retargetHz-Takt, Richten (aimTime), dann Salve mit Zeitzünder; Energie wie Automatik-Türme (shotStarved/payShot).
 */
export function stepHail(run: HailRun, s: SocketSim, h: number, combat: CombatSim, sim: BaseSim, out: HailShot): HailShot {
  const H = TUNING.combat.hail;
  out.fired = false;
  hailPivot(combat, s.id, piv);
  const interval = hailReload(s);
  run.reload = Math.max(0, run.reload - h);
  if (!s.auto || s.clamps > 0) { run.kind = null; run.targetId = -1; run.watch = false; run.aim = -1; run.arrive = Infinity; run.starved = false; return out; }
  run.timer -= h;
  if (run.timer <= 0) {
    run.timer += 1 / H.retargetHz;
    // während des Richtens bleibt das Ziel (sonst zappelt das Bündel)
    if (run.aim < 0) pickTarget(run, combat, H.aimTime);
    run.arrive = run.kind ? 0 : approach(combat);
  } else run.arrive = Math.max(0, run.arrive - h);
  if (run.kind === null && run.arrive < Infinity) sim.expectShots(H.energyPerBurst / interval, run.arrive);
  const has = run.kind !== null && solveAim(run, combat, Math.max(0, run.aim), lp);
  if (!has) { run.aim = -1; if (run.kind !== null) { run.kind = null; run.targetId = -1; } }
  else { run.aimX = lp.x; run.aimY = lp.y; run.aimZ = lp.z; }
  if (run.watch && !has) {
    // Bombenwache: Bündel steil über dem Herzstein
    run.aimX = 0; run.aimZ = 0; run.aimY = combat.heartTop + H.watchAimHeight;
  }
  const want = has && run.reload <= 0;
  const starved = sim.shotStarved(h, interval, want, H.energyPerBurst, has);
  run.starved = starved;
  if (!want) return out;
  if (run.aim < 0) { run.aim = H.aimTime; return out; }
  run.aim -= h;
  if (run.aim > 1e-9) return out;
  // Salve
  run.aim = -1;
  if (!solveAim(run, combat, 0, lp)) return out;
  if (!starved) sim.payShot(H.energyPerBurst);
  combat.fireHail(s.id, piv.x, piv.y, piv.z, lp.x, lp.y, lp.z);
  run.reload = interval * (starved ? H.starvedIntervalMul : 1);
  run.bursts++;
  out.fired = true; out.x = piv.x; out.y = piv.y; out.z = piv.z;
  return out;
}
