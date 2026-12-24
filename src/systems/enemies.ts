import { TUNING, type CarrierPart, type ForgePart } from '../config/tuning';
import { angleDelta, clamp, DEG, type Rng } from '../core/math';

/**
 * Gegner-KI der Himmelsräuber (M3 3) – rein logisch, ohne Three.js. Horizontaler Kurs als Polarwinkel `yaw`
 * (atan2(z, x)), horizontale Geschwindigkeit konstant (Typwert), Höhe über einen begrenzten Steig-/Sinkregler.
 * Die Kampf-Simulation (combat.ts) stellt Ziele, Gelände und Waffen über EnemyCtx bereit.
 */
/** M7 8.2: 'carrier' = Trefferteil des Sturmträgers (carrierPart gesetzt; Bewegung und Regeln in carrier.ts, keine KI hier) */
/** M9 7.2: 'soarer' = Aschesegler (KI in soarer.ts) */
/** M9 8.2: 'clamp' = Krampe (KI in clamp.ts) */
/** M9 10.2: 'forge' = Trefferteil der Glutesse (forgePart gesetzt; Lage und Regeln in forge.ts, keine KI hier) */
export type EnemyType = 'swarmer' | 'bomber' | 'carrier' | 'soarer' | 'clamp' | 'forge';
/** Segler (M9 7.2): approach = Gleitflug zur Säule, circle = Kreisen, dive = Sturz, pull = Abfangen, carry = trägt einen Kern davon */
export type EnemyState = 'approach' | 'circle' | 'bombRun' | 'leave' | 'dive' | 'pull' | 'carry';
/** Ziel: Herzstein, Gleiter oder Sockel-ID */
export type TargetRef = 'heart' | 'glider' | number;

export interface Enemy {
  id: number;
  alive: boolean;
  type: EnemyType;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  /** Kurs (Polarwinkel) und Blickrichtung (Schwärmer zielen beim Kreisen mit der Nase aufs Ziel) */
  yaw: number;
  facingYaw: number; facingPitch: number;
  hp: number; maxHp: number;
  state: EnemyState;
  target: TargetRef;
  /** Welle (1-basiert, 0 = Debug) und „zählt nicht mehr“ (nach Timeout abgedreht) */
  wave: number;
  countedOut: boolean;
  /** seitlicher Formationsversatz beim Anflug (m) */
  lateral: number;
  /** Schwärmer: Bahnradius, Höhe über Ziel, Drehsinn, Kursschwenk */
  orbitR: number; orbitUp: number; orbitDir: number;
  jink: number; jinkTimer: number;
  /** Ausweichen (M3 3.2): Anflug-Weben (Phase rad, Kreisfrequenz rad/s), Bedrohung (s, von Geschossen in der Nähe gesetzt), Sperre bis zum nächsten Ausweichschwenk (s) */
  weavePhase: number; weaveRate: number;
  threat: number; evadeCooldown: number;
  fireTimer: number;
  aggroTimer: number;
  /** Bodenstrahl (4 Hz, versetzt): zuletzt ermittelte Mindesthöhe; null = über dem Nichts */
  groundTimer: number; groundMin: number;
  /** Bomber */
  bombsLeft: number; passBombs: number; bombTimer: number; overshoot: number;
  /** Darstellung: Treffer-Aufblitzen (s), Bombenschacht glüht (s) */
  flash: number; bayGlow: number;
  /** Alter (s) – für Darstellung/Klang */
  age: number;
  /**
   * M7 Stufe 3 (Vorbereitung Sturmträger, 8.2): Trefferteil des Sturmträgers (Segelwerk, Luke, Kiel) oder null. Der Kettenblitz
   * trifft Teile × combat.rod.chain.carrierMul („Der Sturmträger zieht Blitze an – auch die eigenen“). Gesetzt ab Stufe 4.
   */
  carrierPart: CarrierPart | null;
  /** M9 10.2: Trefferteil der Glutesse (Balg, Kaltherd) oder null */
  forgePart: ForgePart | null;
  /** M7 8.2: Schadensfaktor (Sturmhülle am Kiel: hullMul, solange ein Segelwerk steht); sonst 1 */
  dmgMul: number;
  /**
   * M9 7.2 Aschesegler: Säule (Index in ember.columns, −1 = keine), Kipphöhe (Welt-y), Zeit ohne erreichbare Säule (s), Taumeln (s,
   * Sperre bis zum nächsten Stoß), Zustandszeit (s), Sturzziel (Welt), getragener Kern (Index, −1 = keiner), Säulen-Neuwahl (s)
   */
  col: number; tipY: number; noLift: number; tumble: number; tumbleLock: number; st: number;
  dx: number; dy: number; dz: number; core: number; repick: number;
  /** M9 9.2: Wächter am Siegelring i (−1 = kein Wächter) */
  guard: number;
  /** Korrekturrunde 4c: Krampe – so oft schon von einem zerstörten Gebäude weitergesprungen */
  hops: number;
}

export function newEnemy(id: number): Enemy {
  return {
    id, alive: false, type: 'swarmer', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, facingYaw: 0, facingPitch: 0,
    hp: 0, maxHp: 0, state: 'approach', target: 'heart', wave: 0, countedOut: false, lateral: 0,
    orbitR: 18, orbitUp: 6, orbitDir: 1, jink: 0, jinkTimer: 0, weavePhase: 0, weaveRate: 0, threat: 0, evadeCooldown: 0, fireTimer: 0, aggroTimer: 0, groundTimer: 0, groundMin: -Infinity,
    bombsLeft: 0, passBombs: 0, bombTimer: 0, overshoot: 0, flash: 0, bayGlow: 0, age: 0, carrierPart: null, forgePart: null, dmgMul: 1,
    col: -1, tipY: 0, noLift: 0, tumble: 0, tumbleLock: 0, st: 0, dx: 0, dy: 0, dz: 0, core: -1, repick: 0, guard: -1, hops: 0,
  };
}

/** Zielgeometrie: senkrechter Zylinder (Unterkante y, Radius r, Höhe h). */
export interface TargetGeo { x: number; y: number; z: number; r: number; h: number }

/** Gleiter als Ziel (Schnittstelle für das Gleiter-Arbeitspaket). */
export interface GliderTarget {
  /** fliegt (Aggro, Verfolgen) */
  readonly airborne: boolean;
  /** existiert als trefferbares Objekt (fliegend oder am Steg) */
  readonly present: boolean;
  readonly x: number; readonly y: number; readonly z: number;
  readonly vx: number; readonly vy: number; readonly vz: number;
}

export interface EnemyCtx {
  rng: Rng;
  /** Ziel gültig? Schreibt die Geometrie nach out. */
  targetGeo(ref: TargetRef, out: TargetGeo): boolean;
  /** neues Ziel eines Schwärmers (Turm → Gebäude → Herzstein) */
  pickTarget(e: Enemy): TargetRef;
  glider: GliderTarget | null;
  /** Herzstein-Mitte am Boden und Oberkante */
  heartX: number; heartZ: number; heartBase: number; heartTop: number;
  groundAt(x: number, z: number): number | null;
  fireBolt(e: Enemy, tx: number, ty: number, tz: number): void;
  dropBomb(e: Enemy): void;
  /** Gegner ist entkommen (Abflug bis escapeRange) */
  escaped(e: Enemy): void;
}

const tg: TargetGeo = { x: 0, y: 0, z: 0, r: 0, h: 0 };

/** Kurs mit begrenzter Wenderate auf den Wunschkurs drehen. */
function turnTo(cur: number, want: number, maxTurn: number): number {
  return cur + clamp(angleDelta(cur, want), -maxTurn, maxTurn);
}

/** Bodenstrahl (4 Hz): Mindesthöhe unter und vor dem Gegner. */
function probeGround(e: Enemy, h: number, ctx: EnemyCtx) {
  const E = TUNING.enemies;
  e.groundTimer -= h;
  if (e.groundTimer > 0) return;
  e.groundTimer += 1 / E.groundProbeHz;
  const a = ctx.groundAt(e.x, e.z);
  const b = ctx.groundAt(e.x + e.vx * E.groundLookahead, e.z + e.vz * E.groundLookahead);
  const g = a === null ? b : b === null ? a : Math.max(a, b);
  e.groundMin = g === null ? -Infinity : g + E.minClearance;
}

/** Höhe regeln (begrenzte Steig-/Sinkrate), nie unter die Mindesthöhe über Gelände. */
function climbTo(e: Enemy, wantY: number, h: number) {
  const E = TUNING.enemies;
  const target = Math.max(wantY, e.groundMin + E.groundMargin);
  e.vy = clamp((target - e.y) * E.climbGain, -E.climbRate, E.climbRate);
  if (e.y < e.groundMin) e.vy = Math.max(e.vy, E.climbRate);
}

function integrate(e: Enemy, speed: number, h: number) {
  e.vx = Math.cos(e.yaw) * speed;
  e.vz = Math.sin(e.yaw) * speed;
  e.x += e.vx * h; e.y += e.vy * h; e.z += e.vz * h;
  // harte Grenze (Bodenstrahl an der aktuellen Stelle)
  if (e.y < e.groundMin) e.y = e.groundMin;
}

/** Abflug: vom Herzstein weg, steigen; bei escapeRange entkommen. */
function stepLeave(e: Enemy, h: number, ctx: EnemyCtx, speed: number, turn: number) {
  const out = Math.atan2(e.z - ctx.heartZ, e.x - ctx.heartX);
  e.yaw = turnTo(e.yaw, out, turn * h);
  climbTo(e, ctx.heartTop + TUNING.enemies.bomber.altitude + TUNING.enemies.leaveClimb, h);
  integrate(e, speed, h);
  e.facingYaw = e.yaw; e.facingPitch = 0;
  if (Math.hypot(e.x - ctx.heartX, e.z - ctx.heartZ) >= TUNING.enemies.bomber.escapeRange) ctx.escaped(e);
}

/**
 * Ausweichschwenk unter Feuer (M3 3.2): Ein Geschoss in der Nähe setzt `threat`; ist die Sperre abgelaufen, reagiert der Schwärmer
 * sofort – im Anflug kehrt er die Webrichtung um, beim Kreisen schlägt er einen neuen Kursschwenk und eine neue Bahnhöhe ein.
 * Gibt true zurück, wenn ausgewichen wurde.
 */
function evade(e: Enemy, h: number, ctx: EnemyCtx): boolean {
  const S = TUNING.enemies.swarmer;
  e.evadeCooldown = Math.max(0, e.evadeCooldown - h);
  e.threat = Math.max(0, e.threat - h);
  if (e.threat <= 0 || e.evadeCooldown > 0) return false;
  e.threat = 0;
  e.evadeCooldown = S.evadeInterval + ctx.rng.range(-S.evadeJitter, S.evadeJitter);
  return true;
}

/** Ein Simulationsschritt eines Schwärmers. */
export function stepSwarmer(e: Enemy, h: number, ctx: EnemyCtx) {
  const S = TUNING.enemies.swarmer;
  const turn = S.turnDeg * DEG;
  probeGround(e, h, ctx);
  if (e.state === 'leave') { stepLeave(e, h, ctx, S.speed, turn); return; }

  // Gleiter-Aggro (einmal je gliderAggroCheck s)
  const gl = ctx.glider;
  e.aggroTimer -= h;
  if (e.aggroTimer <= 0) {
    e.aggroTimer += S.gliderAggroCheck;
    if (e.target !== 'glider' && gl && gl.airborne && Math.hypot(gl.x - e.x, gl.y - e.y, gl.z - e.z) <= S.gliderAggroRange && ctx.rng.next() < S.gliderAggroChance) {
      e.target = 'glider';
      e.state = 'circle';
    }
  }
  // Ziel weg (zerstört / Gleiter gelandet) → neu wählen
  if (!ctx.targetGeo(e.target, tg) || (e.target === 'glider' && !(gl && gl.airborne))) {
    e.target = ctx.pickTarget(e);
    if (e.target === 'glider' || !ctx.targetGeo(e.target, tg)) { e.target = 'heart'; ctx.targetGeo('heart', tg); }
  }
  const top = tg.y + tg.h;
  const aimY = tg.y + tg.h * 0.5;
  const dx = e.x - tg.x, dz = e.z - tg.z;
  const r = Math.hypot(dx, dz);

  const evading = evade(e, h, ctx);
  if (e.state === 'approach') {
    // Anflug in Formation: seitlicher Versatz quer zur Anflugrichtung; Weben (Kurs pendelt um den Formationskurs),
    // unter Feuer Webrichtung umkehren
    const ux = r > 1e-6 ? dx / r : 1, uz = r > 1e-6 ? dz / r : 0;
    const px = tg.x + ux * 0 - uz * e.lateral, pz = tg.z + uz * 0 + ux * e.lateral;
    if (evading) e.weavePhase = -e.weavePhase;
    e.weavePhase += e.weaveRate * h;
    const weave = Math.sin(e.weavePhase) * S.weaveDeg * DEG;
    e.yaw = turnTo(e.yaw, Math.atan2(pz - e.z, px - e.x) + weave, turn * h);
    climbTo(e, top + e.orbitUp, h);
    integrate(e, S.speed, h);
    e.facingYaw = e.yaw;
    e.facingPitch = Math.atan2(e.vy, S.speed);
    if (r <= S.circleStart) e.state = 'circle';
    return;
  }

  // Kreisen (bzw. Gleiter verfolgen)
  if (e.target === 'glider') {
    e.yaw = turnTo(e.yaw, Math.atan2(tg.z - e.z, tg.x - e.x), turn * h);
    climbTo(e, aimY, h);
  } else {
    const ux = r > 1e-6 ? dx / r : 1, uz = r > 1e-6 ? dz / r : 0;
    const err = r - e.orbitR;
    // Tangente im Drehsinn, um atan(gain·err) zur Bahn geneigt
    const tangent = Math.atan2(ux * e.orbitDir, -uz * e.orbitDir);
    const inward = Math.atan(S.circleGain * err) * e.orbitDir;
    e.jinkTimer -= h;
    if (evading) {
      // Ausweichschwenk: sofort neuer Schwenk (zur anderen Seite) und neue Bahnhöhe
      e.jinkTimer = S.jinkInterval + ctx.rng.range(-S.jinkJitter, S.jinkJitter);
      e.jink = (e.jink > 0 ? -1 : 1) * ctx.rng.range(S.jinkDeg * 0.5, S.jinkDeg) * DEG;
      e.orbitUp = ctx.rng.range(S.circleUpMin, S.circleUpMax);
    } else if (e.jinkTimer <= 0) {
      e.jinkTimer += S.jinkInterval + ctx.rng.range(-S.jinkJitter, S.jinkJitter);
      e.jink = ctx.rng.range(-S.jinkDeg, S.jinkDeg) * DEG;
    }
    const jink = Math.abs(err) < S.jinkBand ? e.jink : 0;
    e.yaw = turnTo(e.yaw, tangent + inward + jink, turn * h);
    climbTo(e, top + e.orbitUp, h);
  }
  integrate(e, S.speed, h);

  // Nase aufs Ziel (gleiche Wenderate), Feuern im 20°-Kegel bis fireRange
  const tx = tg.x - e.x, ty = aimY - e.y, tz = tg.z - e.z;
  const dist = Math.hypot(tx, ty, tz);
  const wantYaw = Math.atan2(tz, tx), wantPitch = Math.atan2(ty, Math.hypot(tx, tz));
  e.facingYaw = turnTo(e.facingYaw, wantYaw, turn * h);
  e.facingPitch += clamp(wantPitch - e.facingPitch, -turn * h, turn * h);
  e.fireTimer -= h;
  if (e.fireTimer <= 0) {
    const fx = Math.cos(e.facingYaw) * Math.cos(e.facingPitch), fy = Math.sin(e.facingPitch), fz = Math.sin(e.facingYaw) * Math.cos(e.facingPitch);
    const cos = dist > 1e-6 ? (fx * tx + fy * ty + fz * tz) / dist : 1;
    if (dist <= S.fireRange && cos >= Math.cos(S.fireConeDeg * DEG)) {
      // M10: auf den Gleiter mit eigenem Takt (gliderLead.interval) – der Gleiter fliegt in Reise nur noch so schnell wie Schwärmer
      if (e.target === 'glider' && gl) { aimAtGlider(e, gl, dist, ctx); e.fireTimer += S.gliderLead.interval; }
      else { ctx.fireBolt(e, tg.x, aimY, tg.z); e.fireTimer += S.boltInterval; }
    } else e.fireTimer = 0;
  }
}

/**
 * Bolzen auf den Gleiter (Nachbesserung M3): Vorhalt mit leadFactor (Anteil des vollen Vorhalts) und Zielfehler – zufälliger
 * Versatz quer zur Schussrichtung, gleichverteilt in einem Kegel scatterDeg. Fliegt der Gleiter geradeaus, trifft ein Teil;
 * Kurven und Tempowechsel lassen den Vorhalt ins Leere gehen.
 */
function aimAtGlider(e: Enemy, gl: GliderTarget, dist: number, ctx: EnemyCtx) {
  const L = TUNING.enemies.swarmer.gliderLead, v = TUNING.enemies.bolt.speed;
  // Abfangzeit (eine Iteration wie leadPoint), davon leadFactor
  let t = dist / v;
  const px = gl.x + gl.vx * t, py = gl.y + gl.vy * t, pz = gl.z + gl.vz * t;
  t = Math.hypot(px - e.x, py - e.y, pz - e.z) / v * L.leadFactor;
  let ax = gl.x + gl.vx * t, ay = gl.y + gl.vy * t, az = gl.z + gl.vz * t;
  // Zielfehler: Kreisscheibe senkrecht zur Schusslinie, Radius = Entfernung · tan(scatterDeg)
  const dx = ax - e.x, dy = ay - e.y, dz = az - e.z, d = Math.hypot(dx, dy, dz) || 1;
  const rr = d * Math.tan(L.scatterDeg * DEG) * Math.sqrt(ctx.rng.next()), ph = ctx.rng.next() * Math.PI * 2;
  // Basis senkrecht zur Schusslinie: u = waagerecht quer, w = u × Richtung
  let ux = -dz, uz = dx;
  const ul = Math.hypot(ux, uz);
  if (ul > 1e-6) { ux /= ul; uz /= ul; } else { ux = 1; uz = 0; }
  const fx = dx / d, fy = dy / d, fz = dz / d;
  const wx = -uz * fy, wy = uz * fx - ux * fz, wz = ux * fy;
  const c = Math.cos(ph) * rr, s = Math.sin(ph) * rr;
  ax += ux * c + wx * s; ay += wy * s; az += uz * c + wz * s;
  ctx.fireBolt(e, ax, ay, az);
}

/** Vorhergesagter Aufschlagpunkt einer jetzt abgeworfenen Bombe (Bodenhöhe am Herzstein). */
export interface Impact { x: number; z: number; t: number }
/** Schreibt in out (keine Allokation pro Schritt) und gibt out zurück. */
export function predictImpact(x: number, y: number, z: number, vx: number, vz: number, groundY: number, out: Impact): Impact {
  const g = TUNING.enemies.bomb.gravity;
  const t = Math.sqrt(Math.max(0, 2 * (y - groundY) / g));
  out.x = x + vx * t; out.z = z + vz * t; out.t = t;
  return out;
}
const impactTmp: Impact = { x: 0, z: 0, t: 0 };

/** Ein Simulationsschritt eines Bombers. */
export function stepBomber(e: Enemy, h: number, ctx: EnemyCtx) {
  const B = TUNING.enemies.bomber;
  const turn = B.turnDeg * DEG;
  probeGround(e, h, ctx);
  e.bayGlow = Math.max(0, e.bayGlow - h);
  if (e.state === 'leave') { stepLeave(e, h, ctx, B.speed, turn); return; }
  const hx = ctx.heartX, hz = ctx.heartZ;
  const r = Math.hypot(e.x - hx, e.z - hz);
  const cruise = ctx.heartTop + B.altitude;
  if (e.state === 'approach' && r <= B.runStart) e.state = 'bombRun';

  // Nach einem vollständigen Überflug geradeaus weiter (overshoot), dann wenden
  const passDone = e.passBombs >= B.bombsPerPass;
  if (passDone) {
    e.overshoot += B.speed * h;
    if (e.overshoot >= B.overshoot) { e.passBombs = 0; e.overshoot = 0; }
  } else if (e.passBombs === 0) {
    e.yaw = turnTo(e.yaw, Math.atan2(hz - e.z, hx - e.x), turn * h);
  }
  climbTo(e, cruise, h);
  integrate(e, B.speed, h);
  e.facingYaw = e.yaw; e.facingPitch = 0;

  if (e.state !== 'bombRun' || passDone) return;
  e.bombTimer -= h;
  if (e.passBombs === 0) {
    const p = predictImpact(e.x, e.y, e.z, e.vx, e.vz, ctx.heartBase, impactTmp);
    if (Math.hypot(p.x - hx, p.z - hz) > B.dropWindow || e.bombTimer > 0) return;
  } else if (e.bombTimer > 0) return;
  ctx.dropBomb(e);
  e.bayGlow = B.bombSpacing * B.bayGlowFactor;
  e.passBombs++;
  e.bombsLeft--;
  e.bombTimer = B.bombSpacing;
  if (e.bombsLeft <= 0) e.state = 'leave';
}
