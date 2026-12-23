import { TUNING } from '../config/tuning';
import { angleDelta, clamp, DEG } from '../core/math';
import type { Ember, EmberColumn } from './ember';
import type { Enemy, TargetGeo } from './enemies';

/**
 * M9 7.2 – Aschesegler (docs/specs/M9-glutriff.md): antriebslose Flugmaschine, die dieselbe Luft nutzt wie der Spieler. Rein logisch,
 * ohne Three.js, deterministisch (keine Zufallszüge je Schritt), keine Allokation je Schritt.
 *
 * Ablauf: Gleitflug (13 m/s, Sinken 2,5 m/s) zur Säule mit der kürzesten Zeit bis zur Kipphöhe → Kreisen (Radius 10 m, 7 m/s, Steigen =
 * lift(r) wie der Gleiter, × Glutstufe und Steigstoß) → ab der Kipphöhe Sturz (32 m/s) auf das Ziel, Glutpfeil 10 m darüber → Abfangen
 * und Gleiten zur nächsten Säule. Im Kern einer stoßenden Säule taumelt der Segler 2 s (kein Steigen, Trefferkugel × 1,3). Mission 7:
 * kippt er in einer Nadelsäule mit ungeborgenem Kern, stößt er auf den Kern, packt ihn und trägt ihn coreCarry s davon. Ohne erreichbare
 * Säule (giveUp s) dreht er ab. Ziel nie Herzstein, Figur oder Gleiter.
 *
 * Koordinaten: Welt (wie combat.ts); die Glut rechnet relativ zum Herzstein-Fuß (ctx.base).
 */

/** M7: Glutkerne auf den Nadeln (von der Mission gestellt) */
export interface CoreHook {
  /** Kern an der Nadelsäule mit dieser ID, der gerade auf seiner Nadel liegt (−1 = keiner) */
  atColumn(colId: string): number;
  /** liegt der Kern i noch auf seiner Nadel? */
  available(i: number): boolean;
  /** Lage des Kerns i (Welt) */
  pos(i: number, out: { x: number; y: number; z: number }): void;
  /** Segler packt den Kern (true = gepackt) */
  grab(i: number, enemyId: number): boolean;
  /** Segler mit Kern abgeschossen: Kern sinkt an einem Schirm ab (x, y, z) */
  dropped(i: number, x: number, y: number, z: number): void;
  /** Segler mit Kern entkommen: Kern verloren (wächst nach) */
  lost(i: number): void;
}

/** M9 9.2: Siegelringe der Mission 9 (von der Mission gestellt) */
export interface SealHook {
  /** Mitte des Rings i (Welt); false = Siegel geschlossen (Wächter gibt auf) */
  ring(i: number, out: { x: number; y: number; z: number }): boolean;
}

export interface SoarerCtx {
  ember: Ember;
  /** Herzstein-Fuß (Welt-y): Glut-Höhen sind relativ dazu */
  base: number;
  heartTop: number;
  groundAt(x: number, z: number): number | null;
  /** Sturzziel (Gebäude nach targetOrder, sonst nächstes Gebäude); −1 = keins */
  pickTarget(e: Enemy): number;
  targetGeo(socket: number, out: TargetGeo): boolean;
  cores: CoreHook | null;
  seals: SealHook | null;
  dropDart(e: Enemy, tx: number, ty: number, tz: number): void;
  escaped(e: Enemy): void;
}

const tg: TargetGeo = { x: 0, y: 0, z: 0, r: 0, h: 0 };
const cp = { x: 0, y: 0, z: 0 };

const S = () => TUNING.enemies.soarer;

function turnTo(cur: number, want: number, maxTurn: number): number {
  return cur + clamp(angleDelta(cur, want), -maxTurn, maxTurn);
}

/** Steigrate (m/s) einer Säule im Abstand r vom Mittelpunkt (Kern voll, zum Rand linear auf 0), × Stufe und Klappe, ohne Stoß */
export function columnClimb(c: EmberColumn, r: number, levelMul: number): number {
  if (r >= c.outer) return 0;
  const f = r <= c.core ? 1 : (c.outer - r) / (c.outer - c.core);
  return f * c.str * TUNING.ember.thermal.glider.lift * levelMul;
}

/** Kreisbahn in der Säule: Mittelpunkt und Radius. Unter der Oberkante einer Ankerinsel kreist der Segler um die Insel herum. */
function orbitOf(c: EmberColumn, yRel: number, out: { x: number; z: number; r: number }) {
  if (c.ir > 0 && yRel < c.itop) {
    out.x = c.x + c.iox; out.z = c.z + c.ioz; out.r = c.ir + S().captureBand;
  } else { out.x = c.x; out.z = c.z; out.r = S().circleR; }
  return out;
}
const orb = { x: 0, z: 0, r: 0 };

/**
 * Säulenwahl (7.2): unter den wirkenden Säulen ≤ seekRange m die mit der kürzesten Zeit bis zur Kipphöhe – Gleitzeit bis zur Kreisbahn
 * (Sinken unterwegs) plus Steigzeit bei lift(circleR). Nicht erreichbar: Ankunft unter der Unterkante, über der Oberkante oder (Säule
 * über der Heimatinsel) unter dem Gelände. −1 = keine.
 */
export function pickColumn(e: Enemy, ctx: SoarerCtx, exclude = -1): number {
  const em = ctx.ember, Q = S();
  if (em.level === 0) return -1;
  const mul = em.mul;
  let best = -1, bestT = Infinity;
  for (let i = 0; i < em.count; i++) {
    const c = em.columns[i];
    if (!c.on || c.kind === 'updraft' || i === exclude || c.str < TUNING.ember.thermal.minStr) continue;
    const d = Math.hypot(c.x - e.x, c.z - e.z);
    if (d > Q.seekRange) continue;
    const tGl = Math.max(0, d - Q.circleR) / Q.glide;
    const yArr = e.y - Q.sink * tGl;
    const yRel = yArr - ctx.base;
    if (yRel < c.bottom || yRel > c.top - Q.topMargin) continue;
    const g = ctx.groundAt(c.x, c.z);
    if (g !== null && yArr < g + TUNING.enemies.minClearance + Q.clearExtra) continue;
    const rate = columnClimb(c, Q.circleR, mul);
    if (rate < Q.minClimb) continue;
    const tAll = tGl + Math.max(0, e.tipY - yArr) / rate;
    if (tAll < bestT) { bestT = tAll; best = i; }
  }
  return best;
}

/** Gleitflug-Geschwindigkeit: waagrecht glide m/s auf dem Kurs yaw, Sinken plus Auftrieb (wie der Gleiter, τ 0,8 s) */
function glide(e: Enemy, h: number, speed: number, wantVy: number) {
  const tau = TUNING.ember.thermal.glider.tau;
  e.vy += (wantVy - e.vy) * Math.min(1, h / tau);
  e.vx = Math.cos(e.yaw) * speed;
  e.vz = Math.sin(e.yaw) * speed;
  e.x += e.vx * h; e.y += e.vy * h; e.z += e.vz * h;
}

/** Auftrieb (m/s) an der Lage des Seglers aus allen Säulen (mit Steigstoß), höchstens maxClimb */
function liftHere(e: Enemy, ctx: SoarerCtx): number {
  const em = ctx.ember;
  if (em.level === 0) return 0;
  const f = em.frac(e.x, e.y - ctx.base, e.z, true);
  return Math.min(TUNING.ember.thermal.glider.maxClimb, f * TUNING.ember.thermal.glider.lift * em.mul);
}

function startLeave(e: Enemy) { e.state = 'leave'; e.col = -1; e.st = 0; }

const rp = { x: 0, y: 0, z: 0 };
/**
 * M9 9.2: Wächter – fliegt zu seinem Siegelring und kreist darin (Radius guardR m, im Ring auf und ab um guardBob m), stößt nie auf die
 * Insel. Siegel geschlossen ⇒ wird ein gewöhnlicher Segler (sucht eine Säule).
 */
function stepGuard(e: Enemy, h: number, seals: SealHook, turn: number) {
  const Q = S(), G = Q.guard;
  if (!seals.ring(e.guard, rp)) { e.guard = -1; e.state = 'approach'; e.col = -1; e.st = 0; return; }
  const dx = e.x - rp.x, dz = e.z - rp.z, r = Math.hypot(dx, dz) || 1e-6;
  const ty = rp.y + Math.sin(e.st * G.bobHz * Math.PI * 2 + e.id) * G.bob;
  let want: number;
  if (r > G.r + Q.captureBand) {
    want = Math.atan2(-dz, -dx);
    e.state = 'approach';
  } else {
    want = Math.atan2(dx / r * e.orbitDir, -dz / r * e.orbitDir) + Math.atan(Q.circleInward * (r - G.r)) * e.orbitDir;
    e.state = 'circle';
  }
  e.yaw = turnTo(e.yaw, want, turn * Q.circleTurnMul);
  const sp = e.state === 'circle' ? Q.circleSpeed : Q.glide;
  e.vy = clamp((ty - e.y) * G.gain, -G.climb, G.climb);
  e.vx = Math.cos(e.yaw) * sp; e.vz = Math.sin(e.yaw) * sp;
  e.x += e.vx * h; e.y += e.vy * h; e.z += e.vz * h;
}

/** Ein fester Schritt eines Seglers. */
export function stepSoarer(e: Enemy, h: number, ctx: SoarerCtx) {
  const Q = S(), em = ctx.ember;
  const turn = Q.turnDeg * DEG * h;
  e.st += h;
  e.tumble = Math.max(0, e.tumble - h);
  e.tumbleLock = Math.max(0, e.tumbleLock - h);
  e.facingPitch = 0;
  // M9 9.2: Wächter (ohne Siegel-Haken – z. B. vor dem ersten Missionsschritt – fliegt er wie ein Segler, bleibt aber Wächter)
  if (e.guard >= 0 && e.state !== 'leave' && ctx.seals) { stepGuard(e, h, ctx.seals, turn); return; }
  switch (e.state) {
    case 'leave': {
      // vom Herzstein weg, leicht sinkend; bei escapeRange entkommen
      e.yaw = turnTo(e.yaw, Math.atan2(e.z, e.x), turn);
      glide(e, h, Q.glide, -Q.sink + liftHere(e, ctx));
      if (Math.hypot(e.x, e.z) >= Q.escapeRange) ctx.escaped(e);
      break;
    }
    case 'carry': {
      // trägt den Kern davon (vom Herzstein weg), sinkt langsam; nach coreCarry s ist er fort
      e.yaw = turnTo(e.yaw, Math.atan2(e.z, e.x), turn);
      glide(e, h, Q.carryAway, -Q.coreCarrySink);
      e.facingPitch = Q.carryPitch;
      if (e.st >= Q.coreCarry) {
        if (e.core >= 0) ctx.cores?.lost(e.core);
        e.core = -1;
        ctx.escaped(e);
      }
      break;
    }
    case 'dive': {
      // Ziel weg (Gebäude zerstört, Kern geborgen) → abfangen
      if (e.core >= 0) {
        if (!ctx.cores || !ctx.cores.available(e.core)) { e.core = -1; e.state = 'pull'; e.st = 0; break; }
        ctx.cores.pos(e.core, cp); e.dx = cp.x; e.dy = cp.y; e.dz = cp.z;
      } else if (!ctx.targetGeo(e.target as number, tg)) { e.state = 'pull'; e.st = 0; break; }
      const dx = e.dx - e.x, dy = e.dy - e.y, dz = e.dz - e.z, d = Math.hypot(dx, dy, dz) || 1;
      e.vx = dx / d * Q.dive; e.vy = dy / d * Q.dive; e.vz = dz / d * Q.dive;
      // Schraube um die Sturzlinie (Pfeilform, V10): Querversatz bleibt in ±diveSpiral m
      {
        const hx = Math.hypot(dx, dz) || 1, ax = -dz / hx, az = dx / hx;
        const bx = -dy / d * dx / hx, by = hx / d, bz = -dy / d * dz / hx;
        const w = Q.diveSpin * DEG, ph = e.st * w * e.orbitDir, v = Q.diveSpiral * w;
        const c = Math.cos(ph) * v, sn = Math.sin(ph) * v;
        e.vx += ax * c + bx * sn; e.vy += by * sn; e.vz += az * c + bz * sn;
      }
      e.yaw = Math.atan2(dz, dx);
      e.facingPitch = Math.atan2(dy, Math.hypot(dx, dz));
      const step = Q.dive * h;
      if (e.core >= 0) {
        if (d <= Q.coreGrab + step) {
          if (ctx.cores!.grab(e.core, e.id)) { e.state = 'carry'; e.st = 0; e.vy = 0; }
          else { e.core = -1; e.state = 'pull'; e.st = 0; }
          break;
        }
      } else if (e.y - e.dy <= Q.dropAt) {
        ctx.dropDart(e, e.dx, e.dy, e.dz);
        e.state = 'pull'; e.st = 0;
        break;
      }
      e.x += e.vx * h; e.y += e.vy * h; e.z += e.vz * h;
      break;
    }
    case 'pull': {
      // Abfangen: Tempo bleibt, Nase hoch (steigen pullUp m/s), dann zur nächsten Säule
      glide(e, h, Q.glide, Q.pullUp);
      if (e.st >= Q.pullTime) { e.state = 'approach'; e.st = 0; e.col = pickColumn(e, ctx); e.repick = Q.repick; }
      break;
    }
    case 'circle': {
      const c = e.col >= 0 ? em.columns[e.col] : null;
      if (!c || !c.on || c.str < TUNING.ember.thermal.minStr || em.level === 0) { e.state = 'approach'; e.col = -1; e.st = 0; break; }
      const yRel = e.y - ctx.base;
      orbitOf(c, yRel, orb);
      const dx = e.x - orb.x, dz = e.z - orb.z, r = Math.hypot(dx, dz) || 1e-6;
      const tangent = Math.atan2(dx / r * e.orbitDir, -dz / r * e.orbitDir);
      const inward = Math.atan(Q.circleInward * (r - orb.r)) * e.orbitDir;
      e.yaw = turnTo(e.yaw, tangent + inward, turn * Q.circleTurnMul);
      // 4.3: Steigstoß im Kern ⇒ Taumeln (einmal je Stoß)
      const rc = Math.hypot(e.x - c.x, e.z - c.z);
      if (c.pulse === 'blow' && rc <= c.core && e.tumbleLock <= 0) { e.tumble = TUNING.ember.pulse.soarerTumble; e.tumbleLock = TUNING.ember.pulse.duration + Q.tumbleLockExtra; }
      // unter der Oberkante einer Ankerinsel: Hangaufwind rund um die Insel (Steigen wie im Kern der Säule)
      const slope = c.ir > 0 && yRel < c.itop ? Math.min(TUNING.ember.thermal.glider.maxClimb, columnClimb(c, 0, em.mul) * c.pmul) : 0;
      const want = e.tumble > 0 ? -Q.sink : Math.max(slope, liftHere(e, ctx));
      glide(e, h, Q.circleSpeed, want);
      if (e.y >= e.tipY && e.tumble <= 0) tip(e, ctx, c);
      break;
    }
    default: {
      // approach = Gleitflug zur gewählten Säule
      e.repick -= h;
      if (e.col < 0 || e.repick <= 0 || !em.columns[e.col]?.on) { e.col = pickColumn(e, ctx); e.repick = Q.repick; }
      if (e.col < 0) {
        e.noLift += h;
        if (e.noLift >= Q.giveUp) { startLeave(e); break; }
        glide(e, h, Q.glide, -Q.sink + liftHere(e, ctx));
        break;
      }
      e.noLift = 0;
      const c = em.columns[e.col];
      orbitOf(c, e.y - ctx.base, orb);
      const dx = orb.x - e.x, dz = orb.z - e.z, d = Math.hypot(dx, dz);
      e.yaw = turnTo(e.yaw, Math.atan2(dz, dx), turn);
      glide(e, h, Q.glide, -Q.sink + liftHere(e, ctx));
      if (d <= orb.r + Q.captureBand) { e.state = 'circle'; e.st = 0; }
    }
  }
}

/** Kipphöhe erreicht: Kern auf dieser Nadel (M7) ⇒ Sturz auf den Kern; sonst Gebäude nach Reihenfolge; nichts ⇒ Abflug */
function tip(e: Enemy, ctx: SoarerCtx, c: EmberColumn) {
  const k = ctx.cores ? ctx.cores.atColumn(c.id) : -1;
  if (k >= 0) {
    ctx.cores!.pos(k, cp);
    e.core = k; e.dx = cp.x; e.dy = cp.y; e.dz = cp.z;
    e.state = 'dive'; e.st = 0;
    return;
  }
  const t = ctx.pickTarget(e);
  if (t < 0 || !ctx.targetGeo(t, tg)) { startLeave(e); return; }
  e.target = t; e.core = -1;
  e.dx = tg.x; e.dy = tg.y + tg.h; e.dz = tg.z;
  e.state = 'dive'; e.st = 0;
}

/**
 * Trägt der Segler einen geraubten Kern? Auch nach dem Abdrehen (allLeave setzt 'leave'): ein Segler mit Kern bleibt Träger, bis er
 * entkommt (Kern verloren) oder abgeschossen wird (Kern am Schirm). allLeave löst Sturzziele ohne Kern (e.core auf der Nadel).
 */
export function carriesCore(e: Enemy): boolean { return e.type === 'soarer' && e.core >= 0 && (e.state === 'carry' || e.state === 'leave'); }

/** Zustand für Debug/HUD: glide/circle/dive/tumble/carry/leave */
export function soarerPhase(e: Enemy): 'glide' | 'circle' | 'dive' | 'tumble' | 'carry' | 'leave' | 'pull' {
  if (e.tumble > 0) return 'tumble';
  switch (e.state) {
    case 'circle': return 'circle';
    case 'dive': return 'dive';
    case 'carry': return 'carry';
    case 'leave': return 'leave';
    case 'pull': return 'pull';
    default: return 'glide';
  }
}
